#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { storage } from '../src/store.js';
import { reader, markdown } from '../src/core.js';
import { start, catalog, grade, scores, measurements } from '../src/benchmark.js';
import { digest, preview, submit } from '../community/protocol.js';
import { serve } from '../src/server.js';
import { launch } from '../src/desktop.js';
import { rules } from '../src/rules.js';

const help = `QuotaTruth 1.0.0-rc.2  ·  Local AI usage diagnostics
  scan [--save]              Read available usage or save aggregate totals
  history                    List saved snapshots
  audit                      Review repeated work and supporting evidence
  compare [--window MIN]     Quota Radar, model comparison and task scores
  optimize                   Review suggestions. Optional --rules FILE or --rollback FILE
  report                     Export a Markdown audit to stdout
  doctor                     Check parser coverage and skipped files
  watch [--interval SEC]     Refresh usage (default 30s)
  desktop | dashboard        Open app window or print local dashboard URL
  benchmark                  List offline tasks and graded results
  benchmark --task ID --budget N
  benchmark --grade ATTEMPT [--tokens N --quota PERCENT --workflow codex]
  benchmark --grade ATTEMPT --log PATH [--rates FRESH,CACHED,OUTPUT]
  community --preview        Inspect latest eligible contribution
  community --submit ORIGIN --confirm DIGEST
  clear --yes                Delete saved metrics and generated task folders
Options: --root PATH (exclusive import), --demo (synthetic), --json,
  --provider NAME (Radar only), --confounder (external usage or plan change).
See README for data assumptions, rollback and optional benchmark measurements.`;
const spec={};
for(const name of 'root interval port task budget grade tokens quota failures equivalent charged fee workflow window provider rules rollback submit confirm log rates'.split(' ')) spec[name]={type:'string'};
for(const name of 'json demo save yes preview help version confounder'.split(' ')) spec[name]={type:'boolean'};
function check(ok,message){if(!ok) throw Error(message);}
async function main(){
  const {values:v,positionals}=parseArgs({options:spec,allowPositionals:true});
  const [cmd]=positionals;
  const print=value=>console.log(JSON.stringify(value,null,cmd==='watch'?0:2));
  if(v.version) return console.log('1.0.0-rc.2');
  if(!cmd || v.help || cmd==='help') return console.log(help);
  check(positionals.length===1,'Unexpected argument. See --help.');
  const flags={
    scan:'save',audit:'',compare:'',report:'',watch:'interval',doctor:'',dashboard:'port',desktop:'port',
    optimize:'rules rollback confirm',clear:'yes',history:'',benchmark:'task budget grade tokens quota failures equivalent charged fee workflow log rates',
    community:'preview submit confirm'
  };
  check(Object.hasOwn(flags,cmd),'Unknown command. See --help.');
  const reads=['scan','audit','compare','report','watch','doctor','dashboard','desktop','optimize'].includes(cmd);
  const allow=new Set(('json '+flags[cmd]+(reads?' root demo provider window confounder':'')).split(' '));
  for(const name of Object.keys(v)) check(allow.has(name),'Unsupported flag --'+name+' for '+cmd+'.');
  for(const [name,max] of [['interval',86400],['port',65535],['window',525600]]) if(v[name]!==undefined)
    check(/^\d+$/.test(v[name]) && +v[name]>=1 && +v[name]<=max,'Invalid --'+name+'.');
  check(!(v.demo && (v.root||v.save||v.rules||v.rollback)),'Demo is isolated. Remove conflicting flags.');
  const store=storage();
  if(cmd==='clear'){
    check(v.yes,'Deletes saved history, grades and task folders including answers. Re-run with --yes.');
    store.clear();return print({cleared:true});
  }
  if(cmd==='history')return print(store.list('history'));
  if(cmd==='benchmark'){
    if(v.task){
      check(Object.keys(v).every(k=>['json','task','budget'].includes(k)),'Grade separately from task creation.');
      return print(start(store,v.task,v.budget));
    }
    if(v.grade){check(v.budget===undefined,'Budget is set at task creation.');return print(grade(store,v.grade,await measurements(v)));}
    check(Object.keys(v).every(k=>k==='json'),'Choose --task or --grade.');
    const results=store.list('results');
    return print({tasks:catalog,results,scores:scores(results)});
  }
  if(cmd==='community'){
    const data=preview(store.list('results'));
    check(data,'No eligible latest result. Grade with a supported workflow and 1–100000 tokens.');
    if(v.preview) return print({payload:data,digest:digest(data),notice:'Only submit to a trusted HTTPS operator. Your network address will be visible.'});
    check(v.submit && v.confirm,'Use --preview before submitting.');
    return print(await submit(data,v.submit,v.confirm));
  }
  if(cmd==='dashboard'||cmd==='desktop'){
    const {url}=await serve(store,v);
    console.log('Private local URL (keep this terminal open, Ctrl+C to stop)\n'+url);
    if(cmd==='desktop') launch(url);
    return;
  }
  if(cmd==='optimize'){
    check(!(v.rules && v.rollback) && (!v.confirm || v.rules || v.rollback),'Choose a single project rules file.');
    if(v.rollback) return print(rules(v.rollback,[],v.confirm,true));
  }
  const read=reader(store,v);
  do {
    const data=await read();
    const {generated,demo,totals,sessions,diagnostics,provenance,quotas,findings,models,radar,scores}=data;
    const base={schema:1,generated,demo};
    if(cmd==='optimize' && v.rules) return print(rules(v.rules,findings,v.confirm));
    if(cmd==='doctor') return print({...base,node:process.version,platform:process.platform,diagnostics,provenance,sessions:sessions.length});
    if(cmd==='compare') return print({...base,models,radar,scores,diagnostics});
    if(cmd==='report'||cmd==='audit'||cmd==='optimize') {
      if(v.json)return print(cmd==='report'?data:{...base,findings,diagnostics});
      return process.stdout.write(markdown(data));
    }
    if(v.json) print(cmd==='scan'?data:{...base,totals,quotas,diagnostics});
    else {
      console.log((demo?'[DEMO] ':'')+generated+' · '+sessions.length+' sessions · '+(totals.total?.toLocaleString('en-US')??'unknown')+' tokens · '+findings.length+' findings');
      console.log(totals.coverage.complete+'/'+totals.turns+' complete turns · '+diagnostics.skipped+' skipped · '+diagnostics.malformed+' malformed · '+diagnostics.duplicates+' duplicates');
      for(const q of quotas) console.log(q.provider+' · '+q.window+' min · '+q.used+'% used at '+q.time);
      for(const warning of diagnostics.warnings) console.log(warning);
      if(!sessions.length) console.log('No supported events. Try --root PATH or --demo.');
      else console.log('Quota Radar · '+radar.status+' · '+radar.reason);
    }
    if(cmd==='watch') await sleep(1000*Number(v.interval||30));
  }while(cmd==='watch');
}
main().catch(error=>{
  const message=error.code==='EADDRINUSE'?'Port already in use. Choose another --port.':
    error.code || error instanceof TypeError || error instanceof SyntaxError ? 'Check command flags, file access and local data. See --help.' : error.message;
  console.error('QuotaTruth: '+message);
  process.exitCode=1;
});
