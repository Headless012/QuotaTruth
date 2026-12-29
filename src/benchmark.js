import fs from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readSmall } from './store.js';
import { scan } from './providers.js';
import { analyze } from './analytics.js';

const schema = 'events(id INTEGER PRIMARY KEY, team INTEGER, points INTEGER, ok INTEGER). All values are non-null. ok is 0 or 1. Team IDs are positive. Points are nonnegative.';
const sql = 'Return one SQLite SELECT over events. One FROM, no joins or subqueries. Use plain identifiers, integer literals and count, sum, min, max, avg, coalesce or abs. No comments or strings. Use the specified column order.';
const tasks = [
  ['fix','Bug fix','Correct a misleading success total',
    'Fix SELECT team, count(*) FROM events GROUP BY team. Return team and number of successful events for every team with at least one success. Sort by ascending team.'],
  ['feature','Feature','Build a team leaderboard',
    'For teams with at least two successful events return team and sum of successful points, highest sum first. Break ties by ascending team.'],
  ['refactor','Refactoring','Simplify an aggregation',
    'Replace SELECT team, sum(CASE WHEN ok=1 THEN points ELSE 0 END) FROM events GROUP BY team ORDER BY team with a query without CASE. Preserve teams with zero successes.'],
  ['debug','Debugging','Resolve a boundary error',
    'SELECT id FROM events WHERE points > 10 OR ok=1 is wrong. Return only successful IDs with at least ten points, in ascending id order.'],
  ['tests','Test generation','Cover three failure modes',
    'Return JSON array of 3 to 8 cases {"points":integer 0..100,"ok":0 or 1,"expected":boolean}. Eligibility requires ok=1 AND points>=10. Kill three mutants: > instead of >=, ignoring ok, ignoring points.'],
  ['docs','Documentation','Write a structured query reference',
    'Document SELECT team, max(points) AS peak FROM events WHERE ok=1 GROUP BY team ORDER BY peak DESC, team ASC. Return JSON {"columns":[exact output names],"filter":"ok=0 or ok=1","order":["name DESC","name ASC"],"description":"one sentence in English"}. State that peak is the maximum points per team among successes.'],
  ['analysis','Codebase analysis','Trace a dependency graph',
    'Modules import these dependencies: cli→report, cli→args, report→stats, report→parser, parser→schema, stats→schema, args→flags. Return JSON array of module names that directly or transitively depend on schema, in alphabetical order. Exclude schema itself.']
];
export const catalog = tasks.map(([id,title,description,prompt],i)=>({id,title,description,prompt,format:i<4?'sql':'json',version:1}));
export const workflows = ['codex','claude','gemini','opencode','copilot','cursor','manual','other'];
function number(value,max=1e9,integer=false) {
  if(value == null) return null;
  const n = Number(value);
  if(!String(value).trim() || !Number.isFinite(n) || n<0 || n>max || (integer && !Number.isInteger(n))) throw Error('Invalid measurement or budget.');
  return n;
}
export function start(store,id,budget) {
  const task = catalog.find(t=>t.id===id);
  if(!task || !number(budget,1e8,true)) throw Error('Choose a listed --task and supply a positive --budget in tokens.');
  const attempt = 'run-'+randomBytes(8).toString('hex');
  const path = store.workspace(attempt,true);
  const meta = {attempt,id,version:1,budget:Number(budget),start:Date.now()};
  const write = (name,data)=>fs.writeFileSync(join(path,name),data,{flag:'wx',mode:0o600});
  write('meta.json',JSON.stringify(meta));
  write('TASK.md',['# QuotaTruth 1 · '+task.title,'Token budget: '+budget+'. Use only this folder. Edit only answer.'+task.format+'.',schema,task.prompt,task.format==='sql'?sql:'Write valid JSON without Markdown.'].join('\n\n'));
  write('answer.'+task.format,'');
  return {...meta,path,notice:'Offline task prepared. No credits spent. Authorize your agent separately and enforce the cap there. Run quotatruth benchmark --grade '+attempt+' after completion.'};
}

function gradeData(id,raw) {
  try {
    const a=JSON.parse(raw);
    const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
    if(id==='analysis') return eq(a,['cli','parser','report','stats']);
    if(id==='docs') return eq(a.columns,['team','peak']) && a.filter==='ok=1' && eq(a.order,['peak DESC','team ASC']) &&
      typeof a.description==='string' && ['max','point','team','success'].every(t=>a.description.toLowerCase().includes(t));
    return id==='tests' && Array.isArray(a) && a.length>=3 && a.length<=8 &&
      a.every(c=>[0,1].includes(c.ok) && Number.isInteger(c.points) && c.points>=0 && c.points<=100 && c.expected===(c.ok===1 && c.points>=10)) &&
      a.some(c=>c.ok && c.points===10) && a.some(c=>!c.ok && c.points>=10) && a.some(c=>c.ok && c.points<10);
  } catch { return false; }
}

export function evaluate(task,raw) {
  if(!raw?.trim() || raw.length>4096) return false;
  if(task.format==='json') return gradeData(task.id,raw);
  const res = spawnSync(process.execPath,['--no-warnings',fileURLToPath(new URL('./grade-sql.js',import.meta.url)),task.id],
    {input:raw,encoding:'utf8',timeout:3000,maxBuffer:16384,windowsHide:true,env:{SystemRoot:process.env.SystemRoot||''}});
  if(res.error || res.status!==0) throw Error('Isolated SQL checker unavailable. Check your Node version.');
  return res.stdout==='pass';
}

export async function measurements(values) {
  if(values.log===undefined){
    if(values.rates!==undefined) throw Error('A rate calculation needs an isolated --log.');
    return values;
  }
  if(!values.log.trim() || values.tokens!==undefined) throw Error('Use an isolated --log or --tokens.');
  const {events,diagnostics}=await scan({root:values.log});
  const {totals:s,sessions,models}=analyze(events);
  if(diagnostics.skipped || diagnostics.malformed || sessions.length!==1 || !s.total || s.coverage.complete!==s.turns)
    throw Error('Use one complete task-only session with measured token counts.');
  const workflow=sessions[0].provider;
  if(values.workflow && values.workflow!==workflow) throw Error('Workflow differs from log provider.');
  let equivalent=values.equivalent;
  if(values.rates!==undefined){
    const rates=values.rates.split(',').map(r=>number(r,1e6));
    if(rates.length!==3 || models.length!==1 || !models[0].model || values.equivalent!==undefined || s.coverage.cached!==s.turns)
      throw Error('Rates need one known model, complete cache splits and three USD-per-million prices.');
    equivalent=((s.input-s.cached)*rates[0]+s.cached*rates[1]+s.output*rates[2])/1e6;
  }
  return {...values,workflow,tokens:s.total,equivalent,measured:true};
}

export function grade(store,attempt,values) {
  const path=store.workspace(attempt);
  const meta=JSON.parse(readSmall(join(path,'meta.json'),1024));
  const task=catalog.find(t=>t.id===meta?.id);
  if(!task || meta.attempt!==attempt || meta.version!==1 || !number(meta.budget,1e8,true) || !number(meta.start,Date.now(),true))
    throw Error('Invalid benchmark metadata.');
  const tokens=number(values.tokens,1e9,true), quota=number(values.quota,100);
  const workflow=values.workflow??'manual';
  if(!workflows.includes(workflow)) throw Error('Unknown workflow.');
  const raw=readSmall(join(path,'answer.'+task.format),4096);
  if(!raw?.trim()) throw Error('Complete the answer file before grading.');
  const seconds=(Date.now()-meta.start)/1000;
  const correct=evaluate(task,raw), withinBudget=tokens===null?null:tokens<=meta.budget;
  const result={id:task.id,version:1,attempt,workflow,seconds,tokens,quota,correct,budget:meta.budget,withinBudget,
    passed:correct && withinBudget!==false,failedAttempts:number(values.failures,1e6,true),
    apiEquivalentUSD:number(values.equivalent),chargedUSD:number(values.charged),subscriptionUSD:number(values.fee),
    provenance:{seconds:'wall clock',tokens:values.measured?'isolated log':'manual if supplied',quota:'manual if supplied',
      apiEquivalentUSD:values.rates?'log with manual rates':'manual if supplied',correct:'local checks'}};
  store.append('results',result);
  return result;
}
export function scores(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = r.workflow+'/'+r.id;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(r);
  }
  return [...groups].map(([key,group])=>{
    const passed = group.filter(r=>r.passed).length;
    const efficiency = (metric,scale)=>{
      if(group.some(r=>!(r[metric]>0))) return null;
      return passed*scale/group.reduce((a,r)=>a+r[metric],0);
    };
    return {key,attempts:group.length,passed,completion:passed/group.length,
      successesPer1000Tokens:efficiency('tokens',1000),successesPerQuotaPoint:efficiency('quota',1)};
  });
}
