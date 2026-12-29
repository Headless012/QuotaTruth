const ABSENT = 'Insufficient evidence';
const MISMATCH = 'Incomparable measurement periods';
const MIN_PAIRS = 6;
const MAX_WINDOWS = 60;
const MIN_DELTA = 10;
const MAX_GAP = 20 * 60_000;
const ambiguous = v => !v || ['unknown','mixed','other','unavailable','auto'].includes(v);
const failure = (reason, mismatch = false) => ({reason, mismatch});
const similar = (x, y, ratio) => Math.max(x,y) <= Math.min(x,y) * ratio;

// Each observation is a segment WITHIN one reset epoch. The first reading is
// a post-turn baseline. No extrapolation to the unobserved part of the window.
function measure(group) {
  const {points, reset} = group;
  const first = points[0], last = points.at(-1);
  const delta = last.q.used - first.q.used;
  const turns = points.length - 1;
  if (points.some(({e,q,ms},i) => !reset || ms >= reset || ms < reset - q.window * 60_000 ||
      q.used >= 100 || (i > 0 && !e.turn) || !['high','medium'].includes(e.confidence))) {
    return failure('A meter is expired, saturated, detached from a turn or unreliable.');
  }
  if (group.unmetered) return failure('A token turn between readings has no matching meter.');
  if (points.some(({e,q}) => [q.plan,e.model,e.effort,e.project].some(ambiguous))) {
    return failure('A plan, model, effort or project label is missing or ambiguous.');
  }
  if (points.some(({e,q}) => e.session !== first.e.session || q.plan !== first.q.plan ||
      e.model !== first.e.model || e.effort !== first.e.effort || e.project !== first.e.project)) {
    return failure('Multiple sessions, settings or plans share a reset window.', true);
  }
  let total = 0, cached = 0, input = 0, reasoning = 0, observed = 0, plateau = 0;
  for (let i=1; i<=turns; ++i) {
    const {e,q,ms} = points[i], prev = points[i-1];
    if (ms <= prev.ms || ms - prev.ms > MAX_GAP || q.used < prev.q.used) {
      return failure('Meter readings are separated by gaps, tied or decreasing.');
    }
    plateau = q.used === prev.q.used ? plateau + 1 : 0;
    if (plateau >= 3 || (i === turns && plateau)) {
      return failure('A stalled or delayed meter could misalign usage and readings.');
    }
    if (e.input === null || e.output === null || e.cached === null || e.input + e.output === 0) {
      return failure('A turn lacks positive work or the cache split.');
    }
    total += e.input + e.output;
    input += e.input;
    cached += e.cached;
    if (e.reasoning !== null) { reasoning += e.reasoning; observed++; }
  }
  if (!input || turns < 3 || delta < MIN_DELTA) return failure('Need at least three measured turns and ten percentage points per window.');
  if (observed && observed !== turns) return failure('Reasoning coverage changes within a window.');
  return {start:first.ms, end:last.ms, session:first.e.session, turns, total, delta, size: total / turns,
    outputShare: (total - input)/total, cacheShare: cached / input,
    reasoningShare: observed ? reasoning/total : null,
    scope: JSON.stringify([first.q.plan, first.e.project, first.e.model, first.e.effort, !!observed])};
}

function matched(a, b) {
  return a.scope === b.scope && similar(a.turns,b.turns,2) && similar(a.size,b.size,1.5) &&
    Math.abs(a.outputShare - b.outputShare) <= 0.05 && Math.abs(a.cacheShare - b.cacheShare) <= 0.10 &&
    (a.reasoningShare === null || Math.abs(a.reasoningShare - b.reasoningShare) <= 0.05);
}

// Largest zero-based k with 2*P(Binomial(n, 1/2) <= k) <= .05.
// n = 6..30, so terms are exactly representable here.
function tailIndex(n) {
  let mass = 2 ** -n, cumulative = mass, k = 0;
  while (k < n / 2) {
    mass *= (n-k)/(k+1);
    if (2 * (cumulative + mass) > .05) break;
    cumulative += mass;
    k++;
  }
  return k;
}

function estimate(pairs) {
  const n = pairs.length, k = tailIndex(n);
  // ±0.5 pp per rounded endpoint gives ±1 pp per segment.
  const sorted = adjust => pairs.map(([a,b]) =>
    100 * ((b.total / a.total) * ((a.delta + adjust) / (b.delta - adjust)) - 1)).sort((x,y) => x-y);
  const observed = sorted(0);
  const change = (observed[Math.floor((n-1)/2)] + observed[Math.floor(n/2)]) / 2;
  const interval = [sorted(-1)[k],sorted(1)[n-1-k]];
  return {change, interval};
}

/** Compare disjoint epochs, never several adjacent observations from one shared meter. */
export function compareWindows(rows, quotas, options) {
  const provider = options.provider ?? quotas[0]?.provider ?? null;
  const windows = quotas.filter(q => q.provider === provider).map(q => q.window);
  const window = options.window ?? (windows.length ? windows.reduce((a,b) => Math.min(a,b)) : null);
  const base = {provider, window, change:null, interval:null, samples:0, windows:0};
  const stop = (reason,status = ABSENT) => ({...base, status, reason});
  if (options.confounders?.length) {
    return stop('Incomplete records or a reported external factor could affect this comparison.');
  }
  if (!window || !provider) return stop('No dated quota readings. Token counts alone cannot establish an allowance.');
  const epochs = [];
  let pending = false;
  for (const e of rows) {
    if (e.provider !== provider) continue;
    if (!e.time && (e.turn || e.quota.length)) return stop('Some usage or quota readings have no timestamp.');
    const qs = e.quota.filter(q => q.window === window);
    if (!qs.length) {
      pending ||= e.turn;
      continue;
    }
    if (qs.length > 1 || !qs[0].reset) return stop('Ambiguous meter identity or missing reset time.');
    const q = qs[0], reset = Date.parse(q.reset);
    if (epochs.at(-1)?.reset !== reset) epochs.push({reset, points:[], unmetered:false});
    const epoch = epochs.at(-1);
    const prev = epoch.points.at(-1);
    // Codex can emit unchanged, quota-only snapshots between token turns.
    // Never use them to shorten a gap or multiply the sample count.
    if (!e.turn && prev?.e.session === e.session && prev.q.used === q.used && prev.q.plan === q.plan) continue;
    if (pending && epoch.points.length) epoch.unmetered = true;
    pending = false;
    epoch.points.push({e,q,ms:Date.parse(e.time)});
  }
  const groups = epochs.slice(-MAX_WINDOWS);
  base.windows = groups.length;
  if (groups.length < 2) return stop('Need separate reset windows. Repeated readings in one window are correlated.');
  for (let i=1; i<groups.length; i++) {
    if (groups[i].reset - groups[i-1].reset < window * 60_000) {
      return stop('Reset windows overlap or their timestamps moved backwards.', MISMATCH);
    }
  }
  // Equal halves, omitting only the middle epoch of an odd sequence. Reject
  // incomplete pairs instead of cherry-picking the strongest apparent shift.
  const n = Math.floor(groups.length/2), pairs = [];
  const sessions = new Set();
  for (let i=0; i<n; i++) {
    const a = measure(groups[i]), b = measure(groups[groups.length-n+i]);
    const problem = a.reason ? a : b.reason ? b : null;
    if (problem) return stop(problem.reason, problem.mismatch ? MISMATCH : ABSENT);
    if (!matched(a,b) || (i && a.scope !== pairs[0][0].scope)) {
      return stop('Plan, model, project, effort, token mix, average size or turn count differs too much.', MISMATCH);
    }
    if (a.session === b.session || sessions.has(a.session) || sessions.has(b.session)) {
      return stop('One session spans multiple samples. Measurements may be dependent.', MISMATCH);
    }
    sessions.add(a.session);
    sessions.add(b.session);
    pairs.push([a,b]);
  }
  base.samples = n;
  if (n < MIN_PAIRS) return stop('Need at least 12 matched reset windows (six pairs) for an interval.');
  const {change,interval} = estimate(pairs);
  const [lo,hi] = interval;
  const status = lo > 10 ? 'Possible efficiency increase'
    : hi < -10 ? 'Possible efficiency decrease'
    : lo >= -10 && hi <= 10 ? 'No significant change detected' : ABSENT;
  const explanation = status === ABSENT ? 'Interval crosses a ±10% decision boundary. ' : '';
  return {...base, status, change, interval,
    pairs:pairs.map(pair => pair.map(({turns,total,delta}) => ({turns,total,delta}))),
    before:[pairs[0][0].start, pairs.at(-1)[0].end].map(ms => new Date(ms).toISOString()),
    after:[pairs[0][1].start, pairs.at(-1)[1].end].map(ms => new Date(ms).toISOString()),
    reason: explanation + 'Median paired change in tokens per quota point, with a rounding-adjusted 95% interval. External usage, promotions and meter lag remain unobserved.'};
}
