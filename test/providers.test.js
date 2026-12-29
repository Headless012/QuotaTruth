import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan } from '../src/providers.js';

const path = fileURLToPath(new URL('../fixtures/providers/', import.meta.url));
const sample = name => readFile(join(path, name), 'utf8');
const when = '2026-03-20T13:00:00Z';
const lines = rows => rows.map(x => JSON.stringify(x)).join('\n');
const id = value => ({ type: 'session_meta', payload: { id: value } });
function token(input, output, timestamp = when) {
  return { timestamp, type: 'event_msg', payload: { type: 'token_count',
    info: { total_token_usage: { input_tokens: input, output_tokens: output } } } };
}

async function folder(t, files) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'qt-test-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  await Promise.all(Object.entries(files).map(([name, text]) => writeFile(join(root, name), text)));
  return root;
}

test('Codex deltas and updated quota survive unchanged cumulative usage', async () => {
  const { events, diagnostics } = await scan({ root: join(path, 'codex.jsonl') });
  assert.equal(diagnostics.duplicates, 1);
  assert.deepEqual(events.map(e => e.input), [null, 800, null, 400]);
  assert.deepEqual(events.map(e => e.cached), [null, 120, null, 110]);
  assert.deepEqual(events.map(e => e.output), [null, 170, null, 100]);
  assert.deepEqual(events.map(e => e.reasoning), [null, 30, null, 20]);
  assert.equal(events[0].tools[0].failed, true);
  assert.equal(events[0].tools[0].bytes, Buffer.byteLength('Process exited with code 1\nprivate'));
  assert.equal(events[1].effort, 'high');
  assert.equal(events[1].context, 800);
  assert.equal(events[3].context, null);
  assert.deepEqual(events[2].quota[0], { used: 10.4, reset: '2026-03-20T20:00:00.000Z', plan: 'plus', window: 300 });
});

test('Claude streamed response reconciles separate cache writes and reads once', async () => {
  const { events, diagnostics } = await scan({ root: join(path, 'claude.jsonl') });
  assert.equal(diagnostics.duplicates, 1);
  assert.equal(events.length, 2);
  assert.equal(events[1].input, 74);
  assert.equal(events[1].output, 10);
  assert.equal(events[1].cached, 26);
  assert.equal(events[1].reasoning, null);
  assert.equal(events[0].tools[0].bytes, 7);
  assert.equal(events[0].tools[0].failed, false);
});

test('six adapters normalize additive vs inclusive metrics, never disclose content', async () => {
  const result = await scan({ root: path, salt: 'same' });
  assert.equal(result.diagnostics.malformed, 0);
  assert.equal(result.events.length, 10);
  assert.doesNotMatch(JSON.stringify(result), /secret|private|C:\/|exec_command/);
  const known = { gemini: [104, 34, 43, 9], opencode: [28, 5, 13, 3], copilot: [90, 11, 8, 6], cursor: [25, 9, 7, null] };
  for (const [provider, values] of Object.entries(known)) {
    const { input, output, cached, reasoning } = result.events.find(e => e.provider === provider);
    assert.deepEqual([input, output, cached, reasoning], values);
  }
  assert.deepEqual(result, await scan({ root: path, salt: 'same' }));
  assert.notEqual(result.events[0].session, (await scan({ root: path })).events[0].session);
});

test('forked history and mirrored logs deduplicate while independent sessions survive', async t => {
  const codex = await sample('codex.jsonl');
  const claude = await sample('claude.jsonl');
  const root = await folder(t, {
    'base.jsonl': codex,
    'fork.jsonl': codex.replace('"id":"session-private"', '"id":"child","forked_from_id":"session-private"'),
    'other.jsonl': codex.replace('session-private', 'other-session').replaceAll('call-private', 'call-other'),
    'stream.jsonl': claude,
    'replay.jsonl': claude.replaceAll('sid-private', 'sid-copy'),
  });
  const { events } = await scan({ root });
  assert.equal(events.filter(e => e.input !== null).length, 5);
  assert.equal(events.filter(e => e.tools.length).length, 3);
  assert.equal(events.reduce((n, e) => n + e.input, 0), 2474);
});

test('isolates malformed rows, stale resets, partial lines and missing logs', async t => {
  const first = token(100, 25);
  first.payload.rate_limits = { primary: { window_minutes: 300, used_percent: 181 } };
  const root = await folder(t, {
    'usage.jsonl': 'null\n{\n' + lines([id('A'), first, token(1, 0), token(6, 3), token(-1, 10), token(10, 4, 'broken')]) + '\n{"x":',
    'wrong.csv': 'IP,Key\n1,private',
  });
  const { events, diagnostics } = await scan({ root });
  assert.equal(events.length, 2);
  assert.equal(events[1].input, 5);
  assert.deepEqual(events[0].quota, []);
  assert.ok(diagnostics.malformed >= 5);
  assert.ok(diagnostics.skipped > 0);
  assert.equal((await scan({ root: join(root, 'missing') })).diagnostics.skipped, 1);
  await assert.rejects(scan({ root: '' }));
});

test('oversized UTF-8 lines cannot swallow the following record', async t => {
  const root = await folder(t, { 'huge.jsonl': '€'.repeat(1_500_000) + '\n' + lines([id('A'), token(12, 3)]) });
  const { events, diagnostics } = await scan({ root });
  assert.equal(diagnostics.skipped, 1);
  assert.equal(events[0].input, 12);
});

test('rejects links as import roots and in subdirectories', async t => {
  const root = await folder(t, {});
  const link = join(root, 'link');
  try {
    await symlink(path, link, process.platform === 'win32' ? 'junction' : 'dir');
  } catch (error) {
    if (error.code !== 'EPERM') throw error;
    // Managed Windows sandboxes may deny junction creation. Exercise all three
    // real traversal paths with only the link's lstat response substituted.
    t.diagnostic('Junction creation denied. Using a simulated link attribute.');
    await fs.mkdir(link);
    await fs.writeFile(join(link, 'codex.jsonl'), await sample('codex.jsonl'));
    const original = fs.lstat;
    const mock = t.mock.method(fs, 'lstat', async p => {
      const info = await original(p);
      if (p === link) info.isSymbolicLink = () => true;
      return info;
    });
    syncBuiltinESMExports();
    t.after(() => { mock.mock.restore(); syncBuiltinESMExports(); });
  }
  for (const p of [link, root, join(link, 'codex.jsonl')]) {
    const { events, diagnostics } = await scan({ root: p });
    assert.equal(events.length, 0);
    assert.equal(diagnostics.skipped, 1);
  }
});

test('untrusted metadata cannot escape the adapter boundary', async t => {
  const secret = '<script>private</script>';
  const reading = token(200, 3);
  reading.payload.rate_limits = { primary: { used_percent: 12, window_minutes: 300 }, plan_type: secret };
  const root = await folder(t, { 'untrusted.jsonl': lines([id(secret),
    { type: 'turn_context', payload: { cwd: secret, model: secret, effort: secret } }, reading]) });
  const result = await scan({ root });
  assert.doesNotMatch(JSON.stringify(result), /private/);
  assert.equal(result.events[0].model, null);
  assert.equal(result.events[0].quota[0].plan, null);
});

test('large history streams across chunk boundaries', async t => {
  const history = [id('large')];
  for (let i = 1; i <= 20_000; i++) history.push(token(i * 5, i));
  const root = await folder(t, { 'history.jsonl': lines(history) });
  const { events, diagnostics } = await scan({ root });
  assert.equal(diagnostics.malformed, 0);
  assert.equal(events.length, 20_000);
  assert.equal(events.reduce((n,e) => n + e.input, 0), 100_000);
});

test('default discovery stays within provider histories and ignores unrelated configuration', async t => {
  const home = await folder(t, {});
  const locations = [
    ['.codex/sessions/2026/03', 'codex.jsonl'],
    ['.claude/projects/project/session/subagents', 'claude.jsonl'],
    ['.gemini/tmp/project/chats', 'gemini.jsonl'],
    ['.local/share/opencode/storage/message/id', 'opencode.json'],
  ];
  for (const [dir, name] of locations) {
    await fs.mkdir(join(home, dir), {recursive: true});
    await writeFile(join(home, dir, name), await sample(name));
  }
  await writeFile(join(home, '.codex/auth.json'), 'invalid and private');
  await writeFile(join(home, '.gemini/tmp/unrelated.jsonl'), 'invalid and private');
  const code = `
    import { homedir } from 'node:os';
    import { scan } from './src/providers.js';
    if (homedir() !== process.env.HOME) throw new Error('Temporary home required');
    console.log(JSON.stringify(await scan()));
  `;
  const serialized = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8',
    env: { HOME: home, USERPROFILE: home, SystemRoot: process.env.SystemRoot ?? '' },
    windowsHide: true, timeout: 15_000,
  });
  const { events, diagnostics } = JSON.parse(serialized);
  assert.equal(diagnostics.files, 4);
  assert.equal(diagnostics.malformed, 0);
  assert.deepEqual([...new Set(events.map(e => e.provider))].sort(), ['claude', 'codex', 'gemini', 'opencode']);
  assert.doesNotMatch(serialized, /private|unrelated|secret/);
});
