const repeat = {
  read: ['Repeated file read', 'Reuse the last excerpt or read just the changed lines.', 'The file may have changed between reads.'],
  command: ['Repeated command', 'Check the previous result and rerun after an input changes.', 'Builds, test runs and polling may need identical commands.'],
  search: ['Repeated search', 'Save the first match list and narrow the next query.', 'New files or edits can change the matches.'],
  other: ['Repeated tool call', 'Reuse the prior result if the underlying state is unchanged.', 'Live data may require refreshing.']
};
const cacheRatio = rows => rows.reduce((a,e) => a + e.cached, 0) / rows.reduce((a,e) => a + e.input, 0);

/** At most one finding per rule per session. Evidence refers to observed actions, never to inferred intent. */
export function inspect(rows) {
  const {session, provider} = rows[0], findings = [];
  function add(code, title, evidence, advice, limitation, confidence = 'medium') {
    findings.push({code, title, session, provider, evidence, confidence, advice, limitation});
  }
  const repeats = new Map(), signatureHistory = [], cache = [], contexts = [];
  let largest = 0, oversized = 0, cycle = null, calls = 0;
  for (const e of rows) {
    if (e.input > 0) cache.push(e);
    if (e.context !== null) contexts.push(e.context);
    for (const tool of e.tools) {
      calls++;
      if (Number.isSafeInteger(tool.bytes) && tool.bytes >= 65536) {
        oversized++;
        largest = Math.max(largest, tool.bytes);
      }
      if (typeof tool.signature !== 'string' || !tool.signature) {
        signatureHistory.length = 0;
        continue;
      }
      const kind = Object.hasOwn(repeat, tool.kind) ? tool.kind : 'other';
      const key = JSON.stringify([kind,tool.signature]);
      if (!repeats.has(key)) repeats.set(key, {kind, n:0, failed:0});
      const group = repeats.get(key);
      group.n++;
      if (tool.failed === true) group.failed++;
      signatureHistory.push(key);
      if (signatureHistory.length > 12) signatureHistory.shift();
      for (let k = 1; !cycle && k <= 4 && signatureHistory.length >= 3*k; k++) {
        const tail = signatureHistory.slice(-3*k);
        if (tail.every((v,i) => v === tail[i % k])) cycle = {k, calls};
      }
    }
  }
  let failed = 0;
  const counts = new Map();
  for (const g of repeats.values()) {
    failed = Math.max(failed, g.failed);
    counts.set(g.kind, Math.max(g.n, counts.get(g.kind) ?? 0));
  }
  if (failed >= 2) add('retry', 'Identical operation failed repeatedly', failed + ' failures with the same tool and arguments.',
    'Inspect the first error and change one precondition before retrying.', 'Temporary outages may warrant a retry.', 'high');
  if (cycle) add('loop', 'Possible tool loop', (cycle.k===1?'One call':'A sequence of ' + cycle.k + ' calls') + ' repeated three times through call ' + cycle.calls + '.',
    'Set a stop condition and compare the latest result with the previous one.', 'Polling can be intentional. Missing calls can hide intervening work.');
  if (oversized) add('large-output', 'Large tool response', oversized + (oversized===1?' response was':' responses were') + ' at least 64 KiB. Largest observed: ' + largest + ' bytes.',
    'Filter columns, page the output or request only matching lines.', 'Recorded bytes do not establish how many tokens reached the model.', 'high');
  for (const [kind,n] of counts) if (n >= 2) {
    const [title,advice,limitation] = repeat[kind];
    add('repeat-' + kind, title, 'The same tool and arguments appeared ' + n + ' times.', advice, limitation, 'high');
  }
  if (contexts.length >= 3) {
    const first = contexts[0], last = contexts.at(-1);
    if (last >= 32768 && last >= 2 * first && last - first >= 16384) {
      add('context', 'Growing context', 'Observed context grew from ' + first + ' to ' + last + ' tokens.',
        'At the next task boundary, summarize decisions and continue in a fresh session.',
        'An input-size proxy may include retrieved text. Long tasks may need the full context.');
    }
  }
  if (cache.length >= 6) {
    const sample = cache.slice(-6);
    if (sample.every(e => e.input >= 1000 && e.cached !== null && e.model && e.model === sample[0].model)) {
      const a = cacheRatio(sample.slice(0,3)), b = cacheRatio(sample.slice(3));
      if (a - b >= 0.3 - 1e-12) add('cache', 'Lower cache reuse',
        'Cached share fell from ' + Math.round(100*a) + '% to ' + Math.round(100*b) + '% across the last two groups of three input turns.',
        'Keep reusable instructions stable and put changing details later.',
        'Expirations, task changes or provider routing can reduce reuse.', 'low');
    }
  }
  return findings;
}
