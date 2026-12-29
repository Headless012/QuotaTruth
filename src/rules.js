import fs from 'node:fs';
import { resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { atomic, readSmall } from './store.js';

const hash=text=>createHash('sha256').update(text).digest('hex');
export function rules(path,findings,confirm,rollback=false) {
  const file=resolve(path);
  if(!['AGENTS.md','CLAUDE.md'].includes(basename(file))) throw Error('Choose an existing AGENTS.md or CLAUDE.md.');
  const old=readSmall(file);
  if(old===null || old.includes('\uFFFD') || old.includes('\0')) throw Error('Expected existing UTF-8 project instructions.');
  const backup=file+'.quotatruth.bak';
  let after,benefit;
  if(rollback) {
    const saved=JSON.parse(readSmall(backup,8*1024*1024)||'{}');
    if(saved.applied!==hash(old) || typeof saved.original!=='string' || saved.originalHash!==hash(saved.original))
      throw Error('Backup missing or files changed. No overwrite.');
    after=saved.original;
    benefit='Restore the previous instructions and remove the backup.';
  } else {
    if(readSmall(backup,8*1024*1024)!==null || old.includes('## QuotaTruth workflow')) throw Error('Existing backup or rules found. Review before changing.');
    const recommendations=[...new Set(findings.map(f=>f.advice))];
    if(Buffer.byteLength(old)>=32768) recommendations.push('Review the long instructions file and move task-specific details into references loaded on demand.');
    if(!recommendations.length) throw Error('No evidence-based recommendations available.');
    after=old+'\n\n## QuotaTruth workflow\n\n'+recommendations.map(x=>'- '+x).join('\n')+'\n';
    benefit='Append guidance based on detected patterns. This may reduce repetition. No savings guaranteed.'+
      (Buffer.byteLength(old)>=32768?' The instructions already occupy '+Buffer.byteLength(old)+' UTF-8 bytes. Review before appending.':'');
  }
  const digest=hash(JSON.stringify([file,old,after,rollback])).slice(0,20);
  if(!confirm) return {file,benefit,change:rollback?'Restore backup '+backup+' (SHA-256 '+hash(after)+')':after.slice(old.length),digest};
  if(confirm!==digest || readSmall(file)!==old) throw Error('Preview changed. Review again before confirming.');
  const mode=fs.statSync(file).mode&0o777;
  if(!rollback) fs.writeFileSync(backup,JSON.stringify({original:old,originalHash:hash(old),applied:hash(after)}),{flag:'wx',mode:0o600,flush:true});
  atomic(file,after);
  if(process.platform!=='win32') fs.chmodSync(file,mode);
  if(rollback) fs.unlinkSync(backup);
  return {file,applied:true,rollback};
}
