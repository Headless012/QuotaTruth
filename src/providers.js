import { constants } from 'node:fs';
import { lstat, open, opendir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { createHmac, randomBytes } from 'node:crypto';
import { adapter } from './providers/adapter.js';

const MiB = 1024 ** 2;
const limits = Object.freeze({ entries: 100_000, depth: 24, events: 500_000, bytes: 2 * 1024 * MiB });

function homes() {
  const home = homedir();
  const codex = process.env.CODEX_HOME || join(home, '.codex');
  return [
    [join(codex, 'sessions'), 'codex'], [join(codex, 'archived_sessions'), 'codex'],
    [join(process.env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'projects'), 'claude'],
    [join(home, '.gemini', 'tmp'), 'gemini'],
    [join(process.env.XDG_DATA_HOME || join(home, '.local', 'share'), 'opencode', 'storage', 'message'), 'opencode'],
  ];
}

// Refuse links in any supplied path component, including the root itself.
async function inspect(path) {
  const parent = dirname(path);
  if (parent !== path) await inspect(parent);
  const info = await lstat(path);
  if (info.isSymbolicLink()) throw new Error('Link');
  return info;
}

async function* walk(path, state, depth = 0, optional = false) {
  if (depth > limits.depth) return state.skip('Nested directory limit reached.');
  if (++state.entries > limits.entries) throw state.limit;
  try {
    const info = depth ? await lstat(path) : await inspect(path);
    if (info.isSymbolicLink()) return state.skip('Links skipped.');
    if (info.isDirectory()) {
      for await (const item of await opendir(path)) {
        if (['.git', 'node_modules', '.ssh', '.aws'].includes(item.name)) continue;
        yield* walk(join(path, item.name), state, depth + 1);
      }
    } else if (info.isFile() && ['.jsonl', '.json', '.csv'].includes(extname(path).toLowerCase())) {
      if (info.nlink !== 1) return state.skip('Hard links skipped.');
      yield { path, info };
    }
  } catch (error) {
    if (error === state.limit) throw error;
    if (!optional || error.code !== 'ENOENT') state.skip('A source path was unavailable or unsafe.');
  }
}

// Never buffer an entire JSONL file or allow readline to grow without a bound.
async function lines(file, size, consume, state) {
  if (!size) return;
  let pieces = [], length = 0;
  function flush() {
    if (length > 4 * MiB) state.skip('Oversized records skipped.');
    else if (length) consume(Buffer.concat(pieces, length).toString('utf8'));
    pieces = [];
    length = 0;
  }
  for await (const block of file.createReadStream({ end: size - 1, autoClose: false })) {
    let start = 0;
    while (start < block.length) {
      const stop = block.indexOf(10, start);
      const slice = block.subarray(start, stop < 0 ? block.length : stop);
      if ((length += slice.length) <= 4 * MiB) pieces.push(slice);
      if (stop < 0) break;
      flush();
      start = stop + 1;
    }
  }
  flush();
}

async function readFile({ path, info }, state) {
  const ext = extname(path).toLowerCase();
  if (ext === '.json' && info.size > 16 * MiB) return state.skip('Large JSON documents skipped.');
  if (state.bytes + info.size > limits.bytes) throw state.limit;
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const current = await file.stat();
    if (!current.isFile() || current.ino !== info.ino || current.dev !== info.dev || current.nlink !== 1) {
      return state.skip('Changed file skipped.');
    }
    state.bytes += info.size;
    state.diagnostics.files++;
    const parse = adapter(state, path);
    function consume(line) {
      line = line.trim();
      if (!line) return;
      try {
        if (ext === '.csv') parse.csv(line);
        else parse.record(JSON.parse(line));
      } catch (error) {
        if (error === state.limit) throw error;
        state.diagnostics.malformed++;
      }
    }
    if (ext === '.json') {
      const data = Buffer.alloc(info.size);
      let offset = 0;
      while (offset < data.length) {
        const { bytesRead } = await file.read(data, offset, data.length - offset, offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      consume(data.toString('utf8', 0, offset));
    } else await lines(file, info.size, consume, state);
  } finally {
    await file.close();
  }
}

export async function scan({ root, salt = randomBytes(32) } = {}) {
  const diagnostics = { files: 0, skipped: 0, malformed: 0, duplicates: 0, warnings: [] };
  const events = new Map();
  const state = {
    diagnostics, events, entries: 0, bytes: 0, maxEvents: limits.events, limit: new Error('Limit'),
    hash: (...parts) => createHmac('sha256', salt).update(JSON.stringify(parts)).digest('hex').slice(0, 20),
    skip(warning) {
      diagnostics.skipped++;
      if (!diagnostics.warnings.includes(warning)) diagnostics.warnings.push(warning);
    },
  };
  if (root !== undefined && (typeof root !== 'string' || !root.trim())) throw new TypeError('Expected a source path.');
  try {
    for (const [dir, provider] of root === undefined ? homes() : [[root]]) {
      const path = resolve(dir);
      if (process.platform === 'win32' && (path.startsWith('\\\\') || path.slice(2).includes(':'))) {
        state.skip('Network and alternate stream paths are unsupported.');
        continue;
      }
      for await (const source of walk(path, state, 0, root === undefined)) {
        if (provider === 'gemini' && !source.path.slice(path.length).includes(sep + 'chats' + sep)) continue;
        if (provider === 'opencode' && !source.path.endsWith('.json')) continue;
        if ((provider === 'codex' || provider === 'claude') && !source.path.endsWith('.jsonl')) continue;
        try {
          await readFile(source, state);
        } catch (error) {
          if (error === state.limit) throw error;
          state.skip('A usage file could not be read.');
        }
      }
    }
  } catch (error) {
    if (error !== state.limit) throw error;
    state.skip('Scan limit reached. Select a smaller source folder.');
  }
  return {
    events: Array.from(events.values()).sort((a, b) => a.time < b.time ? -1 : a.time > b.time ? 1 : 0),
    diagnostics,
  };
}
