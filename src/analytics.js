import { inspect } from './analytics/findings.js';
import { compareWindows } from './analytics/radar.js';

const fields = ['input', 'cached', 'output', 'reasoning'];
const count = n => Number.isSafeInteger(n) && n >= 0;
const label = value => typeof value === 'string' && value.trim() ? value : null;
const stamp = value => {
  const ms = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

function normalize(row) {
  const e = { provider: label(row.provider), session: label(row.session), project: label(row.project),
    model: label(row.model), effort: label(row.effort), time: stamp(row.time),
    source: label(row.source), confidence: label(row.confidence), context: count(row.context) ? row.context : null };
  for (const f of fields) e[f] = count(row[f]) ? row[f] : null;
  if (e.input !== null && e.cached > e.input) e.cached = null;
  if (e.output !== null && e.reasoning > e.output) e.reasoning = null;
  e.turn = fields.some(k => e[k] !== null);
  e.tools = Array.isArray(row.tools) ? row.tools.filter(t => t && typeof t === 'object') : [];
  e.quota = [];
  if (Array.isArray(row.quota)) for (const q of row.quota) {
    if (!q || !count(q.window) || q.window === 0 || !Number.isFinite(q.used) || q.used < 0 || q.used > 100) continue;
    e.quota.push({window: q.window, used: q.used, reset: stamp(q.reset), plan: label(q.plan)});
  }
  return e;
}

function stats() {
  return {input: null, cached: null, output: null, reasoning: null, total: null, calls: 0, turns: 0,
    coverage: {input: 0, cached: 0, reasoning: 0, output: 0, complete: 0},
    cacheEligibleInput: null, cacheRead: null, cacheShare: null};
}

function plus(n, delta) {
  const sum = (n ?? 0) + delta;
  if (!Number.isSafeInteger(sum)) throw new RangeError('Token aggregate exceeds safe integer precision.');
  return sum;
}

function accumulate(s, e) {
  s.calls += e.tools.length;
  if (!e.turn) return;
  s.turns++;
  for (const f of fields) if (e[f] !== null) {
    s[f] = plus(s[f], e[f]);
    s.coverage[f]++;
  }
  if (e.input !== null && e.output !== null) {
    s.total = plus(s.total, e.input + e.output);
    s.coverage.complete++;
  }
  if (e.input !== null && e.cached !== null) {
    s.cacheEligibleInput = plus(s.cacheEligibleInput, e.input);
    s.cacheRead = plus(s.cacheRead, e.cached);
    s.cacheShare = s.cacheEligibleInput ? s.cacheRead / s.cacheEligibleInput : null;
  }
}

function group(map, key, props) {
  if (!map.has(key)) map.set(key, {...stats(), ...props});
  return map.get(key);
}

function distinct(rows, field) {
  const values = new Set(rows.map(r => r[field]).filter(Boolean));
  return values.size > 1 ? 'mixed' : values.values().next().value ?? null;
}

/** Pure computation. Unknown times still contribute to observed totals, never to daily bins or Radar. */
export function analyze(events, options = {}) {
  const ids = new Set(), ordered = [];
  let duplicateEvents = 0, undated = 0;
  for (const row of events) {
    if (!row || !label(row.provider) || !label(row.session)) continue;
    if (label(row.id)) {
      const key = JSON.stringify([row.provider, row.id]);
      if (ids.has(key)) { duplicateEvents++; continue; }
      ids.add(key);
    }
    const e = normalize(row);
    if (!e.time) undated++;
    ordered.push(e);
  }
  ordered.sort((a,b) => a.time === b.time ? 0 : (a.time ?? '') < (b.time ?? '') ? -1 : 1);
  const totals = stats(), bySession = new Map(), byModel = new Map(), byDate = new Map();
  const latest = new Map(), origins = new Map(), byProject = new Map();
  for (const e of ordered) {
    const {provider, session, model, time, source, confidence} = e;
    accumulate(totals, e);
    const key = JSON.stringify([provider, session]);
    if (!bySession.has(key)) bySession.set(key, []);
    bySession.get(key).push(e);
    const origin = group(origins, JSON.stringify([provider, source, confidence]), {provider, source, confidence});
    accumulate(origin, e);
    if (e.turn || e.tools.length) {
      accumulate(group(byModel, JSON.stringify([provider, model]), {provider, model}), e);
      accumulate(group(byProject, JSON.stringify([provider, e.project]), {provider, project:e.project}), e);
      if (time) {
        const date = time.slice(0, 10);
        accumulate(group(byDate, date, {date}), e);
      }
    }
    if (time) for (const q of e.quota) latest.set(JSON.stringify([provider,q.window]), {provider, time, ...q});
  }
  const sessions = [], findings = [];
  for (const rows of bySession.values()) {
    const {provider, session} = rows[0], start = rows.find(e => e.time)?.time ?? null, end = rows.at(-1).time;
    const s = {...stats(), provider, session, start, end, project: distinct(rows, 'project'),
      duration: start ? (Date.parse(end) - Date.parse(start)) / 1000 : null,
      model: distinct(rows, 'model'), effort: distinct(rows, 'effort')};
    for (const e of rows) accumulate(s, e);
    sessions.push(s);
  }
  sessions.sort((a,b) => (b.end ?? '').localeCompare(a.end ?? ''));
  for (const {provider,session} of sessions) {
    findings.push(...inspect(bySession.get(JSON.stringify([provider,session]))));
  }
  const models = [...byModel.values()].sort((a,b) => (b.total ?? -1) - (a.total ?? -1));
  const quotas = [...latest.values()].sort((a,b) => b.time.localeCompare(a.time) || a.window - b.window);
  const provenance = {origins: [...origins.values()], duplicateEvents, undated};
  return {totals, sessions, models, projects:[...byProject.values()], daily: [...byDate.values()], findings, quotas, provenance,
    radar: compareWindows(ordered, quotas, options)};
}
