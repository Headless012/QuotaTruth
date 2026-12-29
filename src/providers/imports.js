export function extraRecords({ emit, malformed, count, label, call, result }) {
  const gemini = { provider: 'gemini', source: 'gemini.chat' };
  const copilot = { provider: 'copilot', source: 'copilot.sdk' };

  function geminiMessage(row) {
    if (row?.type !== 'gemini' || !label(row.id)) return;
    const meta = { ...gemini, time: row.timestamp, model: row.model };
    const t = row.tokens;
    if (t) {
      if (count(t.input) === null || count(t.output) === null) return malformed();
      const input = t.input + (count(t.tool) ?? 0);
      const output = t.output + (count(t.thoughts) ?? 0);
      if (count(t.total) !== null && t.total !== input + output) return malformed();
      emit(meta, row.id, { input, output, cached: t.cached, reasoning: t.thoughts, context: input }, 'medium');
    }
    if (Array.isArray(row.toolCalls)) {
      for (const part of row.toolCalls) {
        if (!part || !label(part.id)) continue;
        call(meta, part.id, part.name, part.args);
        const failed = ['error', 'success'].includes(part.status) ? part.status === 'error' : null;
        result(part.id, part.result, failed);
      }
    }
  }

  function openCode(row) {
    if (row?.role !== 'assistant' || !label(row.sessionID) || !label(row.id) || !row.tokens) return;
    const t = row.tokens;
    if ([t.input, t.output, t.reasoning, t.cache?.read, t.cache?.write].some(n => count(n) === null)) return malformed();
    const input = t.input + t.cache.read + t.cache.write;
    const output = t.output + t.reasoning;
    if (count(t.total) !== null && t.total !== input + output) return malformed();
    if (input + output === 0) return;
    emit({ provider: 'opencode', source: 'opencode.message', session: row.sessionID,
      time: row.time?.completed ?? row.time?.created, model: row.modelID, project: row.path?.cwd },
    row.id, { input, output, cached: t.cache.read, reasoning: t.reasoning }, 'medium');
  }

  return function record(row) {
    const meta = row.$set ?? row;
    if (label(meta.sessionId) && label(meta.projectHash)) {
      gemini.session = meta.sessionId;
      gemini.project = meta.projectHash;
    }
    if (Array.isArray(meta.messages)) {
      for (const part of meta.messages) {
        geminiMessage(part);
        openCode(part?.info);
      }
    }
    geminiMessage(row);
    openCode(row);
    if (row.type === 'session.start' && row.data) {
      copilot.session = label(row.data.sessionId);
      copilot.project = row.data.context?.cwd;
    }
    if (row.type === 'assistant.usage' && row.data) {
      const t = row.data;
      if (!label(row.id) || count(t.inputTokens) === null || count(t.outputTokens) === null) return malformed();
      const session = label(row.agentId) ?? label(row.sessionId) ?? copilot.session;
      emit({ ...copilot, session, time: row.timestamp, model: t.model }, row.id,
        { input: t.inputTokens, output: t.outputTokens, cached: t.cacheReadTokens, reasoning: t.reasoningTokens }, 'medium');
    }
  };
}

// A restricted single-line dialect. Reject free-form records with ambiguous columns.
function split(line) {
  const fields = [];
  let quoted = false, field = '';
  for (let i = 0; i < line.length; i++) {
    if (!quoted && line[i] === ',') {
      fields.push(field.trim());
      field = '';
    } else if (line[i] === '"') {
      if (quoted && line[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else field += line[i];
  }
  return quoted ? [] : [...fields, field.trim()];
}

const columns = ['Date', 'Model', 'Input (w/ Cache Write)', 'Input (w/o Cache Write)', 'Cache Read', 'Output Tokens', 'Total Tokens'];
export function csvReader({ emit, malformed, hash }) {
  let index;
  return line => {
    if (line.length > 4096) return malformed();
    const cells = split(line);
    if (!index) {
      index = columns.map(header => cells.indexOf(header));
      if (index.includes(-1)) malformed();
      return;
    }
    if (index.includes(-1)) return;
    const [time, model, ...values] = index.map(i => cells[i]);
    if (values.some(n => !/^\d{1,12}$/.test(n))) return malformed();
    const [withWrite, withoutWrite, cached, output, total] = values.map(Number);
    const input = withWrite + withoutWrite + cached;
    if (total !== input + output) return malformed();
    // Cursor exports have no conversation IDs. Each distinct row stands alone.
    const key = hash('cursor-row', time, model, values);
    emit({ provider: 'cursor', source: 'cursor.csv', session: key, time, model },
      key, { input, output, cached }, 'medium');
  };
}
