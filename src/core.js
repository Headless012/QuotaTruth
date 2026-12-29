import { randomBytes } from 'node:crypto';
import { scan } from './providers.js';
import { analyze } from './analytics.js';
import { demoEvents } from './demo.js';
import { catalog, scores } from './benchmark.js';
import { preview } from '../community/protocol.js';

export function reader(store,opts={}) {
  const salt=randomBytes(32);
  const demo=!!opts.demo;
  const sample=demo?demoEvents():null;
  return async()=>{
    const {events,diagnostics}=demo
      ? {events:sample,diagnostics:{files:0,skipped:0,malformed:0,duplicates:0,warnings:[]}}
      : await scan({root:opts.root,salt});
    const confounders=[];
    if(diagnostics.skipped || diagnostics.malformed) confounders.push('incomplete');
    if(opts.confounder) confounders.push('external');
    const report=analyze(events,{window:opts.window?Number(opts.window):undefined,provider:opts.provider,confounders});
    const generated=new Date().toISOString();
    if(opts.save && !demo) store.append('history',{generated,totals:report.totals,
      sessions:report.sessions.length,findings:report.findings.length,files:diagnostics.files});
    const results=demo?[]:store.list('results');
    return {schema:1,generated,demo,diagnostics,...report,benchmarks:catalog,results,
      scores:scores(results),sharing:preview(results),history:!demo && !!store.list('history').length};
  };
}

const show=n=>n==null?'unavailable':n.toLocaleString('en-US',{maximumFractionDigits:2});
export function markdown(data) {
  const {generated,demo,totals:t,diagnostics:d,radar:r}=data;
  const lines=['# QuotaTruth · usage audit', '',(demo?'**Synthetic demo data** · ':'')+generated,'',
    '## Observed usage','',show(t.total)+' tokens across '+show(t.coverage.complete)+' complete turns of '+show(t.turns)+'.',
    '', 'Input '+show(t.input)+' (cached '+show(t.cached)+'). Output '+show(t.output)+' (reasoning '+show(t.reasoning)+').',
    '','| Source | Complete turns | Tokens | Confidence |','|---|---:|---:|---|'];
  for(const s of data.provenance.origins) lines.push('| '+[s.provider+' / '+s.source,s.coverage.complete,show(s.total),s.confidence].join(' | ')+' |');
  lines.push('', '## Quota Radar','',r.status+'. '+r.reason,'');
  if(r.interval) lines.push('Change '+show(r.change)+'% (95% interval '+r.interval.map(show).join(' to ')+'%, '+r.samples+' pairs).','');
  for(const q of data.quotas) lines.push('- '+q.provider+' · '+q.window+' min · '+show(q.used)+'% used at '+q.time);
  lines.push('','## Review queue','');
  if(!data.findings.length) lines.push('No supported patterns found. Missing telemetry can hide repeated work.');
  const seen=new Set();
  for(const f of data.findings) {
    if(seen.has(f.code)) continue;
    seen.add(f.code);
    lines.push('### '+f.title+' · '+f.confidence+' confidence','',f.provider+' · '+f.session+' · '+f.evidence,'',f.advice+' '+f.limitation,'');
  }
  lines.push('', 'First example per pattern. '+data.findings.length+' findings in '+data.sessions.length+' sessions.',
    '',d.files+' files, '+d.duplicates+' duplicates, '+d.skipped+' skipped, '+d.malformed+' malformed.',
    ...d.warnings.map(x=>'- '+x),'','Repeated actions may be necessary. Token counts are not charges. Review timing and pseudonyms before sharing.');
  return lines.join('\n')+'\n';
}
