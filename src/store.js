import fs from 'node:fs';
import { homedir } from 'node:os';
import { resolve, join, dirname, parse } from 'node:path';
import { randomBytes } from 'node:crypto';

export function checkPath(file, directory = false) {
  const full = resolve(file);
  if (process.platform==='win32' && (full.startsWith('\\\\') || full.slice(2).includes(':')))
    throw Error('A local filesystem path is required.');
  const chain = [];
  for (let p = full; p !== parse(p).root; p = dirname(p)) chain.push(p);
  for (const p of chain.reverse()) {
    const st = fs.lstatSync(p, { throwIfNoEntry: false });
    if (!st) return false;
    if (st.isSymbolicLink() || (p === full && !directory ? !st.isFile() || st.nlink !== 1 : !st.isDirectory()))
      throw Error('Refusing a linked, shared or non-regular path.');
  }
  return true;
}

export function readSmall(file, limit = 1048576) {
  if (!checkPath(file)) return null;
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.size > limit || st.nlink !== 1) throw Error('Invalid or oversized local file.');
    const buf = Buffer.alloc(st.size);
    if (fs.readSync(fd, buf) !== st.size) throw Error('Local file changed. Retry.');
    return buf.toString('utf8');
  } finally { fs.closeSync(fd); }
}

export function atomic(file, data) {
  checkPath(file);
  const tmp = file + '.' + randomBytes(8).toString('hex') + '.tmp';
  fs.writeFileSync(tmp, data, { mode: 0o600, flag: 'wx', flush: true });
  try { fs.renameSync(tmp, file); }
  catch (err) { fs.unlinkSync(tmp); throw err; }
}

const attempt = /^run-[a-f0-9]{16}$/;
const known = /^(?:history\.json|results\.json)(?:\.[a-f0-9]{16}\.tmp)?$/;
const runFile = /^(?:TASK\.md|answer\.(?:json|sql)|meta\.json)$/;

export function storage(base = process.env.QUOTATRUTH_HOME || join(homedir(), '.quotatruth')) {
  const dir = resolve(base);
  if (dir === parse(dir).root || dir === resolve(homedir())) throw Error('Choose a dedicated data directory.');
  const marker = join(dir,'.quotatruth-v1');
  function ready(create = false) {
    if (!checkPath(dir,true)) {
      if (!create) return false;
      fs.mkdirSync(dir,{recursive:true, mode:0o700});
    }
    if (readSmall(marker,64) === 'QuotaTruth 1\n') return true;
    if (fs.readdirSync(dir).length) throw Error('Unrecognized data directory. Select an empty QUOTATRUTH_HOME.');
    if (create) fs.writeFileSync(marker,'QuotaTruth 1\n',{mode:0o600,flag:'wx'});
    return create;
  }
  function list(key) {
    if (!ready()) return [];
    const raw = readSmall(join(dir,key+'.json'),8*1024*1024);
    if (raw===null) return [];
    try {
      const rows = JSON.parse(raw);
      if (Array.isArray(rows) && rows.every(r=>r && typeof r === 'object')) return rows;
    } catch {}
    throw Error('Local history unreadable. Back up the data directory and run clear --yes to reset.');
  }
  function append(key,row) {
    ready(true);
    const lock = join(dir,'.lock');
    const fd = fs.openSync(lock,'wx',0o600);
    try {
      const rows = list(key);
      if (key==='results' && rows.some(r=>r.attempt===row.attempt)) throw Error('Attempt already graded. Start a fresh task for another trial.');
      atomic(join(dir,key+'.json'),JSON.stringify([...rows,row].slice(-2000)));
    } finally { fs.closeSync(fd); fs.unlinkSync(lock); }
  }
  function workspace(id,create=false) {
    if (!attempt.test(id) || !ready(create)) throw Error('Unknown attempt.');
    const path = join(dir,id);
    if (create) fs.mkdirSync(path,{mode:0o700});
    if (!checkPath(path,true)) throw Error('Attempt missing.');
    return path;
  }
  function clear() {
    if (!ready()) return;
    const entries = fs.readdirSync(dir);
    if (entries.includes('.lock')) throw Error('Storage locked. Finish current writes before clearing.');
    const files = [], dirs = [];
    for (const name of entries) {
      const path = join(dir,name);
      if (known.test(name)) { checkPath(path); files.push(path); }
      if (attempt.test(name)) {
        checkPath(path,true);
        for (const f of fs.readdirSync(path)) {
          if (!runFile.test(f)) throw Error('Extra files in a task workspace. Move them to a safe place before clearing.');
          checkPath(join(path,f)); files.push(join(path,f));
        }
        dirs.push(path);
      }
    }
    for (const f of files) fs.unlinkSync(f);
    for (const d of dirs) fs.rmdirSync(d);
    fs.unlinkSync(marker);
    if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
  }
  return {list,append,workspace,clear,dir};
}
