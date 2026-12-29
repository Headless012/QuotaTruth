import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan } from '../src/providers.js';
import { analyze } from '../src/analytics.js';

test('Codex rollout to Radar handles cumulative counters, repeated snapshots and two meters', async t => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'qt-analytics-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const origin = Date.UTC(2026,0,1);
  const logs = [];
  for (let i=0; i<12; ++i) {
    const time = origin + i*300*60_000;
    logs.push({type:'session_meta',payload:{id:'session-'+i,cwd:'/secret/project'}});
    logs.push({type:'turn_context',payload:{model:'gpt-5.2-codex',effort:'medium'}});
    for (let j=0; j<4; ++j) {
      const tokens = n => ({input_tokens:3000*n,cached_input_tokens:1000*n,output_tokens:500*n,reasoning_output_tokens:200*n});
      const record = {
        type:'event_msg',timestamp:new Date(time+j*60_000).toISOString(),
        payload:{type:'token_count',
          info:{last_token_usage:tokens(1),total_token_usage:tokens(j+1)},
          rate_limits:{
            plan_type:'plus',
            primary:{window_minutes:300,used_percent:1+j*(i<6 ? 10 : 20),resets_at:time/1000+18000},
            secondary:{window_minutes:10080,used_percent:i*4+j,resets_at:origin/1000+604800}
          }}
      };
      logs.push(record,{...record,timestamp:new Date(time+j*60_000+250).toISOString()});
    }
  }
  await writeFile(join(root,'rollout.jsonl'),logs.map(r=>JSON.stringify(r)).join('\n'));
  const {events,diagnostics} = await scan({root});
  assert.equal(diagnostics.malformed,0);
  assert.equal(diagnostics.skipped,0);
  const report = analyze(events);
  assert.equal(report.totals.turns,48);
  assert.equal(report.totals.total,48*3500);
  assert.equal(report.quotas.length,2);
  assert.equal(report.radar.status,'Possible efficiency decrease');
  assert.equal(report.radar.change,-50);
  assert.equal(report.radar.samples,6);
  assert.equal(analyze(events,{window:10080}).radar.status,'Insufficient evidence');
  assert.doesNotMatch(JSON.stringify(report), /secret|session-/);
});
