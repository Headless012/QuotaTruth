import { createHash } from 'node:crypto';

const tasks=['fix','feature','refactor','debug','tests','docs','analysis'];
const workflows=['codex','claude','opencode','gemini','cursor','copilot'];
export function validate(data) {
  if(!data || typeof data!=='object' || Object.keys(data).sort().join(',')!=='passed,schema,task,tokenBand,workflow' ||
    data.schema!==1 || !tasks.includes(data.task) || !workflows.includes(data.workflow) ||
    !Number.isInteger(data.tokenBand) || data.tokenBand<1 || data.tokenBand>100 ||
    typeof data.passed!=='boolean') return null;
  const {schema,task,workflow,passed,tokenBand}=data;
  return {schema,task,workflow,passed,tokenBand};
}
export function preview(rows) {
  const r=rows.at(-1);
  if(!r || r.version!==1 || !Number.isSafeInteger(r.tokens) || r.tokens<=0) return null;
  return validate({schema:1,task:r.id,workflow:r.workflow,passed:r.passed,tokenBand:Math.ceil(r.tokens/1000)});
}
export const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0,20);
export async function submit(data,url,confirmation) {
  if(!validate(data) || digest(data)!==confirmation) throw Error('Review the exact payload with community --preview and confirm its digest.');
  const endpoint=new URL(url);
  if(endpoint.protocol!=='https:' || endpoint.username || endpoint.password || endpoint.pathname!=='/' || endpoint.search || endpoint.hash)
    throw Error('Supply an HTTPS service origin with no credentials, query or path.');
  const res=await fetch(new URL('/v1/reports',endpoint),{method:'POST',body:JSON.stringify(data),
    headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
  await res.body?.cancel();
  if(res.status!==201) throw Error('Community service rejected submission (HTTP '+res.status+').');
  return {submitted:true};
}
