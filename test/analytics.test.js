import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { analyze } from '../src/analytics.js';

const start = Date.UTC(2025, 0, 1);
const stamp = m => new Date(start + m * 60_000).toISOString();
const row = (i, overrides = {}) => ({id:'id'+i, session:'s', provider:'codex', project:'p', model:'m',
  effort:'high', time:stamp(i), input:1000, output:250, reasoning:140, cached:250,
  source:'fixture', confidence:'high', ...overrides});
const tool = (signature, kind='read', bytes=500) => ({signature,kind,bytes,failed:false});

test('empty logs, missing splits and invalid rows leave unknown values null', () => {
  const empty = analyze([null, 'broken', {}]);
  assert.equal(empty.totals.total,null);
  assert.equal(empty.radar.status,'Insufficient evidence');
  assert.deepEqual(empty.sessions,[]);
  const a = analyze([row(0,{cached:1001, reasoning:251, time:null, tools:[null]}),
    row(1,{input:-2, cached:null, output:0, reasoning:null}), row(2,{input:NaN, output:Infinity, cached:null, reasoning:null})]);
  assert.equal(a.totals.total,1250);
  assert.equal(a.totals.coverage.complete,1);
  assert.equal(a.totals.cached,null);
  assert.equal(a.totals.reasoning,null);
  assert.equal(a.provenance.undated,1);
  assert.equal(a.daily[0].total,null);
  assert.equal(a.sessions[0].duration,60);
  assert.throws(() => analyze([row(9,{input:Number.MAX_SAFE_INTEGER})]), RangeError);
});

test('provider-scoped duplicate identities, stable ordering, project scope and model changes', () => {
  const rows = [row(3,{model:'n',cached:null}),row(0),row(0),row(0,{provider:'claude'}),row(1440,{session:'q'})];
  const before = structuredClone(rows);
  const {totals,models,daily,sessions,provenance} = analyze(rows);
  assert.deepEqual(rows,before);
  assert.equal(totals.total,5000);
  assert.equal(totals.turns,4);
  assert.equal(totals.cacheShare,0.25);
  assert.equal(totals.coverage.cached,3);
  assert.equal(models.length,3);
  assert.equal(sessions.length,3);
  assert.equal(sessions[0].session,'q');
  assert.equal(sessions[1].model,'mixed');
  assert.equal(sessions[1].duration,180);
  assert.equal(provenance.duplicateEvents,1);
  assert.equal(provenance.origins.length,2);
  assert.deepEqual(daily.map(d=>d.total),[3750,1250]);
});

test('tools without tokens, detached readings, invalid meters, aliases and silence', () => {
  const q = {window:300,used:40,reset:stamp(300),plan:'plus'};
  const t = {input:null,output:null,cached:null,reasoning:null};
  const a = analyze([row(0,{...t,quota:[q]}),row(1,{...t,tools:[tool(null)]}),
    row(2,{...t,quota:[{...q,used:43},{...q,used:101},{...q,window:0}]}),row(3,{...t,tools:[tool(null)]})]);
  assert.equal(a.totals.turns,0);
  assert.equal(a.totals.calls,2);
  assert.equal(a.totals.total,null);
  assert.equal(a.quotas.length,1);
  assert.equal(a.quotas[0].used,43);
  assert.equal(a.findings.length,0);
});

test('evidence includes limitations, never fingerprints or raw input', () => {
  const rows = Array.from({length:6}, (_,i) => row(i, {context:10000*i, cached:i<3 ? 900 : 300,
    tools:[i%2 ? tool('xyz-secret','command',65536) : {...tool('private_args'), failed:true}],
    untrusted:'SECRET LOG'}));
  const a = analyze(rows);
  assert.deepEqual(a.findings.map(f => f.code).sort(), ['cache','context','large-output','loop','repeat-command','repeat-read','retry']);
  assert.ok(a.findings.every(f => f.session === 's' && f.advice && f.confidence && f.evidence && f.limitation));
  assert.doesNotMatch(JSON.stringify(a), /xyz-secret|private_args|SECRET LOG/);
  const separate = rows.map((r,i) => ({...r,session:'s'+i,tools:[tool('same')]}));
  assert.deepEqual(analyze(separate).findings,[]);
});

function periods(afterDelta = 30, length = 12) {
  const data = [];
  for (let i=0; i<length; i++) {
    const delta = i < length/2 ? 30 : afterDelta;
    for (let j=0; j<4; j++) {
      data.push(row(i*300+j*3, {session:'s'+i, quota:[{window:300,used:10+j*delta/3,
        plan:'plus', reset:stamp(i*300+300)}]}));
    }
  }
  return data;
}

test('Radar exact paired median, sign bounds and ±1 pp rounding', () => {
  const increase = analyze(periods(15)).radar;
  assert.equal(increase.status,'Possible efficiency increase');
  assert.equal(increase.change,100);
  assert.equal(increase.samples,6);
  assert.equal(increase.interval[0],100*(29/16-1));
  assert.equal(increase.interval[1],100*(31/14-1));
  assert.equal(analyze(periods(60)).radar.status,'Possible efficiency decrease');
  assert.equal(analyze(periods(30)).radar.status,'No significant change detected');
  assert.equal(analyze(periods(28)).radar.status,'Insufficient evidence');
  assert.equal(analyze(periods(30,10)).radar.change,null);
  const long = periods(30,60);
  long.at(-1).quota[0].used = 42;
  const robust = analyze(long).radar;
  assert.equal(robust.samples,30);
  assert.deepEqual(robust.interval,analyze(periods(30)).radar.interval);
});

test('Radar stops on mismatched conditions and overlapping reset windows', () => {
  for (const patch of [{effort:'low'},{project:'z'},{model:'x'},{session:'parallel'},{cached:950}]) {
    const rows = periods();
    for (const r of rows.slice(-3)) Object.assign(r,patch);
    assert.equal(analyze(rows).radar.status,'Incomparable measurement periods');
  }
  const rows = periods();
  rows.at(-1).quota[0].plan = 'pro';
  assert.equal(analyze(rows).radar.status,'Incomparable measurement periods');
  rows.at(-1).quota[0].reset = stamp(3599);
  assert.match(analyze(rows).radar.reason,/overlap/);
});

test('Radar rejects partial observations, meter gaps, unmetered usage and declared confounders', () => {
  for (const patch of [{cached:null},{confidence:'low'},{quota:[]},{time:null},{time:stamp(28)},{effort:null}]) {
    const rows = periods();
    Object.assign(rows[2],patch);
    assert.equal(analyze(rows).radar.change,null);
  }
  const rows = periods();
  assert.equal(analyze(rows,{confounders:['external']}).radar.change,null);
  assert.equal(analyze(rows,{window:10080}).radar.change,null);
  assert.equal(analyze(rows,{provider:'claude'}).radar.change,null);
  rows[2].quota[0].used = 0;
  assert.equal(analyze(rows).radar.change,null);
  rows[2].quota[0].used = 100;
  assert.equal(analyze(rows).radar.change,null);
});

test('Radar ignores unchanged snapshots and excludes work before baseline', () => {
  const rows = periods();
  rows[0].input = 100_000;
  rows.push(row(1,{input:null,output:null,cached:null,reasoning:null,session:'s0',quota:rows[0].quota}));
  assert.equal(analyze(rows).radar.change,0);
});

test('Radar rejects delayed meters, stale timestamps, automatic routing and reused sessions', () => {
  const rows = periods();
  rows[3].quota[0].used = rows[2].quota[0].used;
  assert.match(analyze(rows).radar.reason,/delayed/);
  const before = periods();
  before[0].time = stamp(-1);
  assert.equal(analyze(before).radar.change,null);
  assert.equal(analyze(periods().map(r => ({...r,model:'auto'}))).radar.change,null);
  assert.match(analyze(periods().map(r => ({...r,session:'reuse'}))).radar.reason,/dependent/);
  assert.deepEqual(analyze(periods()).radar.pairs[0][0], {turns:3,total:3750,delta:30});
});

test('project rollups preserve mixed-session attribution, including unknown projects', () => {
  const result = analyze([row(0),row(1,{project:'q'}),row(2,{project:null})]);
  assert.equal(result.projects.length,3);
  assert.equal(result.projects[2].project,null);
  assert.equal(result.sessions[0].project,'mixed');
  assert.equal(result.projects.reduce((a,b) => a+b.total,0),result.totals.total);
});

test('large history aggregation retains counts and date range', t => {
  const rows = Array.from({length:25_000}, (_,i) => row(i,{session:'s'+Math.floor(i/50)}));
  const begin = performance.now();
  const a = analyze(rows);
  t.diagnostic('25,000 normalized events: '+ Math.round(performance.now()-begin)+' ms');
  assert.equal(a.totals.total,31_250_000);
  assert.equal(a.sessions.length,500);
  assert.equal(a.daily.length,18);
});
