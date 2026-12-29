import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { catalog,start,grade,scores,evaluate,measurements } from '../src/benchmark.js';
import { storage } from '../src/store.js';
import { serve } from '../src/server.js';
import { rules } from '../src/rules.js';
import { preview,validate,submit,digest } from '../community/protocol.js';
import { observatory } from '../community/server.js';

function setup(t){
  const temp=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'qt-test-')));
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  return {temp,store:storage(join(temp,'data'))};
}
const answers=[
  'select team, count(*) from events where ok=1 group by team order by team',
  'select team,sum(points) from events where ok=1 group by team having count(*)>=2 order by 2 desc, 1',
  'select team,sum(points*ok) from events group by team order by team',
  'select id from events where ok=1 and points>=10 order by id',
  '[{"points":10,"ok":1,"expected":true},{"points":11,"ok":0,"expected":false},{"points":8,"ok":1,"expected":false}]',
  '{"columns":["team","peak"],"filter":"ok=1","order":["peak DESC","team ASC"],"description":"Maximum points per team among successes."}',
  '["cli","parser","report","stats"]'
];
test('one isolated log can measure a trial and compute a manual rate estimate',async()=>{
  const log=resolve('fixtures/providers/codex.jsonl');
  const m=await measurements({log,rates:'2,1,10'});
  assert.equal(m.workflow,'codex');
  assert.equal(m.tokens,1470);
  assert.equal(m.equivalent,(970*2+230+2700)/1e6);
  await assert.rejects(measurements({log,tokens:50}));
  await assert.rejects(measurements({log,rates:'2,4'}));
  await assert.rejects(measurements({log:resolve('fixtures/providers')}));
});
test('all seven versioned tasks reject wrong answers and accept references',t=>{
  const {store}=setup(t);
  for(const [i,task] of catalog.entries()){
    const run=start(store,task.id,5000);
    assert.equal(evaluate(task,'{}'),false);
    fs.writeFileSync(join(run.path,'answer.'+task.format),answers[i]);
    const row=grade(store,run.attempt,{workflow:'codex',tokens:1000,quota:2,charged:0,fee:10,equivalent:3});
    assert.equal(row.passed,true,task.id);
    assert.equal(row.chargedUSD,0);
    assert.equal(row.apiEquivalentUSD,3);
  }
  assert.equal(scores(store.list('results'))[0].successesPer1000Tokens,1);
  assert.throws(()=>start(store,'fix',-5));
  assert.throws(()=>grade(store,'../other',{}));
  store.clear();
  assert(!fs.existsSync(store.dir));
});
test('untrusted SQL is bounded and limited to the fixture table',()=>{
  for(const sql of ['select 1 from events; delete from events','SELECT load_extension(1) from events',
    'select id from events,events','select randomblob(1024) from events','select * from sqlite_master','select id from events where ok=1'])
    assert.equal(evaluate(catalog[3],sql),false);
});
test('budget and missing metrics, duplicate attempt, manual cost separation',t=>{
  const {store}=setup(t);
  const a=start(store,'analysis',500);
  fs.writeFileSync(join(a.path,'answer.json'),answers[6]);
  const result=grade(store,a.attempt,{tokens:510,workflow:'codex'});
  assert.equal(result.correct,true);assert.equal(result.passed,false);
  assert.equal(result.chargedUSD,null);assert.equal(scores([result])[0].successesPerQuotaPoint,null);
  assert.throws(()=>grade(store,a.attempt,{tokens:20}),/already graded/);
  const data=preview([result]);
  assert.deepEqual(data,{schema:1,workflow:'codex',task:'analysis',passed:false,tokenBand:1});
  assert.equal(preview([{...result,tokens:null}]),null);
});
test('project instruction preview, backup, conflict detection and exact rollback',t=>{
  const {temp}=setup(t);
  const path=join(temp,'AGENTS.md'), old='# Notes\r\nHello 👋\r\n';
  fs.writeFileSync(path,old);
  const advice=[{advice:'Page large outputs.'}];
  const p=rules(path,advice);
  assert.equal(fs.readFileSync(path,'utf8'),old);
  assert.throws(()=>rules(path,advice,'wrong'));
  rules(path,advice,p.digest);
  const updated=fs.readFileSync(path,'utf8');
  assert.match(updated,/Page large/);
  fs.appendFileSync(path,'other user change');
  assert.throws(()=>rules(path,[],null,true));
  fs.writeFileSync(path,updated);
  const undo=rules(path,[],null,true);
  rules(path,[],undo.digest,true);
  assert.equal(fs.readFileSync(path,'utf8'),old);
  assert.equal(fs.existsSync(path+'.quotatruth.bak'),false);
});
test('corrupt local state can be cleared without deleting unexpected files',t=>{
  const {store,temp}=setup(t);
  store.append('history',{test:true});
  fs.writeFileSync(join(store.dir,'history.json'),'{');
  assert.throws(()=>store.list('history'));
  fs.writeFileSync(join(store.dir,'keep'),'important');
  store.clear();
  assert.equal(fs.readFileSync(join(store.dir,'keep'),'utf8'),'important');
  assert.throws(()=>storage(temp).clear());
});
test('CLI round trip with real artifacts in a disposable directory',t=>{
  const {store,temp}=setup(t);
  function cli(...args){
    const res=spawnSync(process.execPath,['bin/quotatruth.js',...args],{env:{...process.env,QUOTATRUTH_HOME:store.dir},encoding:'utf8'});
    assert.equal(res.status,0,res.stderr);
    return res.stdout;
  }
  const root=resolve('fixtures/providers');
  const data=JSON.parse(cli('scan','--root',root,'--save','--json'));
  assert.equal(data.totals.total,1860);
  assert(!JSON.stringify(data).includes(root));
  assert.equal(JSON.parse(cli('history')).length,1);
  assert.match(cli('audit','--demo'),/Synthetic demo/);
  assert.match(cli('report','--root',root),/Quota Radar/);
  assert.equal(JSON.parse(cli('compare','--root',root)).radar.status,'Insufficient evidence');
  assert.equal(JSON.parse(cli('doctor','--root',join(temp,'missing'))).sessions,0);
  assert.equal(JSON.parse(cli('clear','--yes')).cleared,true);
});
test('loopback API checks session, origin, methods, demo isolation and traversal',async t=>{
  const {store}=setup(t);
  const {server,url}=await serve(store,{demo:true});
  t.after(()=>{server.close();server.closeAllConnections();});
  const base=new URL(url).origin;
  const auth={authorization:'Bearer '+new URL(url).hash.slice(1)};
  const get=(route,headers=auth)=>fetch(base+route,{headers});
  assert.equal((await get('/api/data',{})).status,401);
  assert.equal((await get('/api/data',{...auth,origin:'https://example.org'})).status,403);
  assert.equal((await get('/src/store.js')).status,404);
  assert.equal((await get('/api/clear')).status,404);
  assert.equal((await fetch(base+'/api/clear',{method:'POST',headers:{...auth,'content-type':'application/json'},body:'{}'})).status,403);
  const data=await (await get('/api/data')).json();
  assert.equal(data.demo,true);assert.equal(data.sharing,null);
  assert(!JSON.stringify(data).includes('signature'));
  assert.match(await (await get('/api/report')).text(),/Synthetic/);
  assert.match((await get('/')).headers.get('content-security-policy'),/frame-ancestors 'none'/);
});
test('community protocol rejects extra fields, unknown IDs, redirects to insecure origins and unconfirmed submissions',async()=>{
  const data={schema:1,workflow:'codex',task:'fix',passed:true,tokenBand:4};
  for(const extra of [{prompt:'private'},{task:'custom'},{tokenBand:-1},{passed:'true'},{workflow:'user-name'}])
    assert.equal(validate({...data,...extra}),null);
  await assert.rejects(submit(data,'https://example.org','no'));
  await assert.rejects(submit(data,'http://example.org',digest(data)));
  await assert.rejects(submit(data,'https://user@example.org',digest(data)));
});
test('observatory suppresses small samples, deduplicates, limits and reports Wilson uncertainty',async t=>{
  const server=observatory({proxy:true,clock:()=>new Date('2026-01-01T10:00:00Z')});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();});
  const base='http://127.0.0.1:'+server.address().port+'/v1/';
  const post=async(i,extra={})=>(await fetch(base+'reports',{method:'POST',headers:{'x-real-ip':'192.0.2.'+i,'content-type':'application/json'},
    body:JSON.stringify({schema:1,task:'fix',workflow:'codex',tokenBand:2,passed:i%2===0,...extra})})).status;
  const summary=async()=>await (await fetch(base+'summary',{headers:{'x-real-ip':'192.0.2.111'}})).json();
  for(let i=1;i<20;i++) assert.equal(await post(i),201);
  assert.deepEqual((await summary()).groups,[]);
  assert.equal(await post(1),409);
  assert.equal(await post(20,{secret:'sensitive'}),400);
  assert.equal(await post(20),201);
  const output=await summary();
  assert.equal(output.groups[0].completion,.5);
  assert(output.groups[0].interval95[0]<.5);
  assert(!JSON.stringify(output).includes('192.0.2'));
  for(let i=0;i<18;i++) assert.equal(await post(1),409);
  assert.equal(await post(1),429);
});
