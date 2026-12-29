import { csvReader, extraRecords } from './imports.js';

const efforts = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'auto']);
const plans = new Set(['free', 'go', 'plus', 'pro', 'team', 'business', 'enterprise', 'edu', 'max', 'prolite']);
const modelName = /^(?:(?:gpt-\d(?:\.\d{1,2})?|o[134]|codex|claude-(?:haiku|opus|sonnet|[1-9])|gemini-[1-9](?:\.\d)?)(?:-(?:codex|mini|nano|max|high|flash|lite|pro|preview|astra|fast|opus|sonnet|haiku|latest|thinking|low|medium|xhigh|\d{1,2}|\d{8})){0,6}|auto)$/;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const label = value => typeof value === 'string' && value.length && value.length <= 2048 ? value : null;
const count = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e12 ? n : null;
const iso = value => {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.length < 50 &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value))) return null;
  const date = new Date(value);
  return date.getUTCFullYear() >= 2000 && date.getUTCFullYear() < 2200 ? date.toISOString() : null;
};

function quotaReadings(rate) {
  const values = [];
  if (rate?.limit_id && rate.limit_id !== 'codex') return values;
  for (const window of [rate?.primary, rate?.secondary]) {
    if (!window || !count(window.window_minutes) || window.window_minutes > 525600 ||
        !Number.isFinite(window.used_percent) || window.used_percent < 0 || window.used_percent > 100) continue;
    const reset = count(window.resets_at);
    values.push({
      window: window.window_minutes, used: window.used_percent,
      reset: reset ? iso(reset * 1000) : null,
      plan: plans.has(rate.plan_type) ? rate.plan_type : null,
    });
  }
  return values;
}

function kind(name) {
  if (['Read', 'read_file', 'read_many_files'].includes(name)) return 'read';
  if (['Bash', 'PowerShell', 'shell', 'shell_command', 'exec_command', 'run_shell_command'].includes(name)) return 'command';
  if (['Glob', 'Grep', 'WebSearch', 'search_file_content', 'list_directory', 'web_search'].includes(name)) return 'search';
  return 'other';
}

function resultBytes(value) {
  if (typeof value === 'string') return Buffer.byteLength(value);
  if (Array.isArray(value) && value.every(x => typeof x?.text === 'string')) {
    return value.reduce((n, part) => n + Buffer.byteLength(part.text), 0);
  }
  return null;
}

function codexUsage(usage) {
  if (!object(usage) || count(usage.input_tokens) === null || count(usage.output_tokens) === null) return null;
  return { input: usage.input_tokens, cached: count(usage.cached_input_tokens ?? usage.cache_read_input_tokens),
    output: usage.output_tokens, reasoning: count(usage.reasoning_output_tokens) };
}

export function adapter(state, file) {
  const { events, hash, diagnostics } = state;
  const malformed = () => { diagnostics.malformed++; };
  const pathID = hash('path', file);
  const codex = { provider: 'codex', source: 'codex.rollout', session: null };
  let previous = null;
  let lineage = null;
  let forked = false;
  const tools = new Map();
  // Keep the most recent pair only. A transcript usually has a single project
  // and session, while the number of untrusted labels is otherwise unbounded.
  let lastSession, lastProject, lastProvider, session, project;

  function emit(meta, key, values = {}, confidence = 'high') {
    const { provider, source } = meta;
    const id = hash('event', provider, key);
    const time = iso(meta.time);
    if (!time) return malformed();
    const rawSession = label(meta.session) ?? pathID;
    if (provider !== lastProvider || rawSession !== lastSession) {
      session = hash('session', provider, rawSession);
      lastProvider = provider;
      lastSession = rawSession;
    }
    const model = label(meta.model) && modelName.test(meta.model) ? meta.model : null;
    const rawProject = label(meta.project);
    if (rawProject !== lastProject) {
      project = rawProject ? hash('project', rawProject) : null;
      lastProject = rawProject;
    }
    const effort = efforts.has(meta.effort) ? meta.effort : null;
    const input = count(values.input), output = count(values.output);
    const cached = count(values.cached), reasoning = count(values.reasoning);
    if ((cached !== null && (input === null || cached > input)) ||
        (reasoning !== null && (output === null || reasoning > output))) return malformed();
    const item = { id, provider, session, project, time, model, effort, input, output, cached, reasoning,
      context: count(values.context), tools: values.tools ?? [], quota: values.quota ?? [], source,
      confidence: meta.session ? confidence : 'low' };
    if (input === null && output === null && !item.tools.length && !item.quota.length) return malformed();
    const old = events.get(id);
    if (old) {
      diagnostics.duplicates++;
      // A Claude stream may emit several parts of one response with progressively updated usage.
      if (provider === 'claude' && (old.output ?? -1) < (output ?? -1)) events.set(id, item);
      if (provider === 'codex' && !forked && old.session !== session) events.set(id, item);
      return;
    }
    if (events.size >= state.maxEvents) throw state.limit;
    events.set(id, item);
    return item;
  }

  function call(meta, id, name, args) {
    if (!label(name) || !label(id)) return;
    if (typeof args === 'string') {
      try { args = JSON.parse(args); } catch { /* opaque arguments */ }
    }
    const signature = hash('tool', meta.provider, name, args ?? id);
    const item = emit(meta, ['tool', id], { tools: [{ kind: kind(name), signature, bytes: null, failed: null }] });
    if (item) {
      if (tools.size >= 4096) tools.delete(tools.keys().next().value);
      tools.set(id, item.tools[0]);
    }
  }

  function result(id, output, failed) {
    const tool = tools.get(id);
    if (!tool) return;
    tool.bytes = resultBytes(output);
    tool.failed = typeof failed === 'boolean' ? failed : null;
    tools.delete(id);
  }

  function counts(p) {
    const quota = quotaReadings(p.rate_limits);
    const total = codexUsage(p.info?.total_token_usage);
    const last = codexUsage(p.info?.last_token_usage);
    const snapshot = () => {
      if (quota.length) emit(codex, ['quota', lineage, codex.time, quota], { quota });
    };
    if (!total && !last) {
      if (p.info) malformed();
      return snapshot();
    }
    let use = last ?? total;
    let confidence = total && last ? 'high' : 'medium';
    if (!previous && total && last && (last.input !== total.input || last.output !== total.output)) {
      state.skip('Missing initial counter baseline. Only the last confirmed turn counted.');
      confidence = 'low';
    }
    if (previous && total) {
      if (total.input === previous.input && total.output === previous.output) {
        diagnostics.duplicates++;
        return snapshot();
      }
      if (total.input >= previous.input && total.output >= previous.output) {
        use = {};
        for (const key of Object.keys(total)) {
          use[key] = total[key] !== null && previous[key] !== null && total[key] >= previous[key]
            ? total[key] - previous[key] : null;
        }
        // A missing span must not be assigned to the current model or effort.
        if (last && (use.input !== last.input || use.output !== last.output)) {
          state.skip('Gaps in cumulative counters. Only confirmed turns counted.');
          use = last;
          confidence = 'low';
        }
      } else {
        state.skip('Counter reset detected. Unattributed usage omitted.');
        use = last;
        confidence = 'low';
      }
    }
    previous = total;
    if (!use || !(use.input || use.output)) return snapshot();
    // Copied fork history retains original timestamps and counters.
    const key = ['tokens', lineage, codex.time, total ?? last];
    emit(codex, key, { ...use, context: last?.input, quota }, confidence);
  }

  function claude(row) {
    const msg = row.message;
    const meta = { provider: 'claude', source: 'claude.transcript', session: label(row.agentId) ?? label(row.sessionId),
      project: row.cwd, time: row.timestamp, model: msg.model, effort: row.effort };
    if (row.type === 'assistant' && object(msg.usage) && msg.model !== '<synthetic>') {
      const usage = msg.usage;
      const read = count(usage.cache_read_input_tokens), write = count(usage.cache_creation_input_tokens);
      const base = count(usage.input_tokens), output = count(usage.output_tokens);
      if (base === null || output === null || (usage.cache_read_input_tokens != null && read === null) ||
        (usage.cache_creation_input_tokens != null && write === null)) malformed();
      else {
        const input = base + (read ?? 0) + (write ?? 0);
        const identity = label(msg.id) ?? label(row.requestId) ?? label(row.uuid);
        emit(meta, ['response', identity ?? [row.timestamp, usage]], {
          input, cached: read, output, reasoning: usage.reasoning_output_tokens, context: input,
        }, identity && read !== null && write !== null ? 'high' : 'medium');
      }
    }
    if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (part?.type === 'tool_use' && row.type === 'assistant') call(meta, part.id, part.name, part.input);
        if (part?.type === 'tool_result' && row.type === 'user') result(part.tool_use_id, part.content, part.is_error);
      }
    }
  }

  const other = extraRecords({ emit, malformed, count, label, call, result });
  function record(row) {
    if (!object(row)) return malformed();
    const p = row.payload;
    if (row.type === 'session_meta' && object(p)) {
      const id = label(p.id);
      if (id !== codex.session) {
        previous = null;
        codex.model = codex.effort = null;
      }
      codex.session = id;
      codex.project = p.cwd;
      forked = !!label(p.forked_from_id);
      lineage = label(p.forked_from_id) ?? id;
    } else if (row.type === 'turn_context' && object(p)) {
      codex.model = p.model ?? p.collaboration_mode?.settings?.model;
      codex.effort = p.effort ?? p.collaboration_mode?.settings?.reasoning_effort;
      codex.project = p.cwd ?? codex.project;
    } else if (row.type === 'event_msg' && p?.type === 'token_count') {
      codex.time = row.timestamp;
      counts(p);
    } else if (row.type === 'response_item' && object(p)) {
      codex.time = row.timestamp;
      if (p.type === 'function_call' || p.type === 'custom_tool_call') call(codex, p.call_id, p.name, p.arguments ?? p.input);
      if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
        const match = typeof p.output === 'string' && /(?:^|\n)(?:Process exited with code|Exit code:)\s*(-?\d+)/.exec(p.output.slice(0, 512));
        result(p.call_id, p.output, match ? Number(match[1]) !== 0 : undefined);
      }
    } else if (['assistant', 'user'].includes(row.type) && object(row.message)) claude(row);
    else other(row);
  }
  return { record, csv: csvReader({ emit, malformed, pathID, hash }) };
}
