'use strict'

// Local-only UI. Escape every dynamic string, including model names and diagnostics.
const $ = selector => document.querySelector(selector)
const esc = value => String(value ?? '—').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const paths = {
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  live: 'M2 12h5l3-9 4 18 3-9h5',
  sessions: 'M4 5h16M4 12h16M4 19h16 M8 4v2m7 5v2m-5 5v2',
  waste: 'M12 3 2 20h20L12 3Zm0 6v5m0 3v.1',
  efficiency: 'M3 17a10 10 0 1 1 18 0 M12 14l5-6 M10 15a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
  radar: 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 8-8',
  models: 'M4 5h16l-8 5-8-5z M3 11l9 5 9-5 M3 16l9 5 9-5',
  optimize: 'M14 2 4 14h7l-1 8 10-12h-7l1-8Z',
  benchmarks: 'M9 3h6m-5 0v7L4 19q-1 2 1 2h14q2 0 1-2l-6-9V3 M8 14h8',
  community: 'M3 20v-1a6 6 0 0 1 12 0v1M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM17 4q6 3 0 6m0 4q4 1 4 6',
  settings: 'M3 6h3m4 0h11M3 12h10m4 0h4M3 18h3m4 0h11 M6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M6 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  export: 'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',
  refresh: 'M20 5v6h-6 M20 11a8 8 0 1 0-1 5',
  menu: 'M3 5h18M3 12h18M3 19h18',
  close: 'M5 5l14 14M5 19 19 5',
  moon: 'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  folder: 'M3 5h7l2 3h9v12H3Z',
  calls: 'M7 7l-5 5 5 5m10 0 5-5-5-5m-3-3-4 16',
  tokens: 'M4 6a8 3.5 0 1 0 16 0 8 3.5 0 1 0-16 0ZM4 6v12a8 3.5 0 0 0 16 0V6M4 12a8 3.5 0 0 0 16 0',
  cache: 'M4 4v6h6M20 20v-6h-6M4 10a8 8 0 0 1 15-2M20 14a8 8 0 0 1-15 2',
  clock: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0ZM12 7v5l3 2',
  plus: 'M4 12h16M12 4v16',
}
const icon = (id, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`
const pages = {
  overview: 'Overview', live: 'Live usage', sessions: 'Session explorer',
  waste: 'Waste detection', efficiency: 'Efficiency', radar: 'Quota Radar',
  models: 'Model comparison', optimize: 'Optimization', benchmarks: 'Benchmarks',
  community: 'Community', settings: 'Settings & privacy'
}
const groups = { overview: 'Activity', waste: 'Analysis', benchmarks: 'Workspace' }
const day = 86400000
const state = { page: 'overview', range: 14, query: '', sort: 'end', offset: 0 }
const valid = Number.isFinite
const intFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const n = v => valid(v) ? intFormat.format(v) : '—'
const short = v => valid(v) ? compact.format(v) : '—'
const ratio = (a,b) => valid(a) && valid(b) && b > 0 ? a / b : null
const pct = v => valid(v) ? n(Math.round(v * 10) / 10) + '%' : '—'
const hit = row => valid(row.cacheShare) ? row.cacheShare * 100 : null
const provider = k => esc(({codex:'Codex', claude:'Claude Code', gemini:'Gemini CLI', opencode:'OpenCode', copilot:'Copilot'})[k] ?? k)
const dateLabel = v => Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleDateString('en-US', { month:'short', day:'numeric', timeZone:'UTC' }) : '—'
const clock = v => Number.isFinite(Date.parse(v)) ? new Date(v).toISOString().slice(11,19) : '—'
const stamp = v => Number.isFinite(Date.parse(v)) ? new Date(v).toISOString().slice(0,19).replace('T', ' ') + ' UTC' : '—'
const period = min => !min ? 'Window unknown' : min % 1440 === 0 ? n(min/1440)+'d' : min % 60 === 0 ? n(min/60)+'h' : n(min)+'m'
const empty = (title, text, glyph='folder') => `<div class="empty">${icon(glyph,25)}<strong>${esc(title)}</strong><p>${esc(text)}</p></div>`
const link = (id,title) => `<button class="link" data-page="${id}">${title} ${icon('arrow',15)}</button>`
const panel = (title, body, action='', cls='') => `<section class="panel ${cls}"><div class="panel-title"><h2>${title}</h2>${action}</div>${body}</section>`
const metric = (id,title,val,note,exact='') => `<div class="metric"><div>${icon(id,17)}${title}</div><strong title="${esc(exact)}">${val}</strong><span>${note}</span></div>`
const metrics = (...items) => `<section aria-label="Summary" class="panel metrics">${items.join('')}</section>`
const row = (a,b) => `<div class="pair"><span>${a}</span><strong>${b}</strong></div>`
const table = (labels,rows) => `<div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><thead><tr>${labels.map(l=>`<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
const track = (value,cls='') => `<div class="track ${cls}"><i style="width:${valid(value)?Math.min(100,Math.max(0,value)):0}%"></i></div>`
let data, token, busy = false, autoRefresh

function totals(){
  const {totals:t,sessions:s,models:m} = data
  return metrics(
    metric('tokens','All-time tokens',short(t.total),`${short(t.input)} in · ${short(t.output)} out`,n(t.total)),
    metric('sessions','Sessions',n(s.length),`${n(t.turns)} recorded turns`),
    metric('cache','Cache share',pct(hit(t)),`${short(t.cached)} cached input tokens`,n(t.cached)),
    metric('calls','Tool calls',short(t.calls),`${n(new Set(m.map(x=>x.provider)).size)} active ${new Set(m.map(x=>x.provider)).size===1?'provider':'providers'}`,n(t.calls))
  )
}

function chart(){
  const known=data.daily.filter(d=>valid(d.total)&&valid(Date.parse(d.date))).sort((a,b)=>a.date.localeCompare(b.date))
  if(!known.length) return panel('Token usage',empty('No token history','Daily totals require both input and output counts.','live'))
  const days=state.range, end=Date.parse(known.at(-1).date)
  const lookup=new Map(known.map(d=>[d.date,d]))
  const series=Array.from({length:days},(_,i)=>{
    const date=new Date(end-day*(days-i-1)).toISOString().slice(0,10)
    return lookup.get(date)??{date}
  })
  const measured=series.filter(d=>valid(d.total))
  const complete=measured.every(d=>valid(d.input)&&valid(d.output)&&d.input+d.output===d.total)
  const sum=k=>measured.reduce((s,d)=>s+d[k],0)
  const field=complete?(state.field||'total'):'total'
  const high=Math.max(1,...measured.map(d=>d[field]))
  const unit=10**Math.floor(Math.log10(high/4))
  const max=Math.ceil(high/4/unit*2)*unit*2
  const x=i=>(i+.5)*1000/days
  const y=d=>200*(1-d[field]/max)
  const range='<select id="range" aria-label="Days through latest activity">'+[7,14,30,90].map(t=>'<option value="'+t+'" '+(days===t?'selected':'')+'>'+t+' days</option>').join('')+'</select>'
  const labels=[0,1,2,3,4].map(i=>'<div class="gridline" style="bottom:'+i*25+'%"><span>'+short(max*i/4)+'</span></div>').join('')
  // Break the line on missing dates. Do not extrapolate beyond observations.
  const segments=[]
  series.forEach((d,i)=>{
    if(!valid(d.total))return
    if(!valid(series[i-1]?.total))segments.push([])
    segments.at(-1).push([x(i),y(d)])
  })
  const traces=segments.map(points=>{
    const [a,b]=points[0]
    if(points.length===1)return '<path d="M'+a+' '+b+'v'+(200-b)+'" stroke="var(--bar)" stroke-width="2" stroke-dasharray="3 4"/>'
    let line='M'+a+' '+b
    for(let i=1;i<points.length;i++){
      const [u,v]=points[i-1],[w,h]=points[i],half=(w-u)*.38
      line+=' C'+(u+half)+' '+v+' '+(w-half)+' '+h+' '+w+' '+h
    }
    const area=line+' V200 H'+a+' Z'
    return '<path d="'+area+'" fill="url(#wash)"/><path d="'+area+'" fill="url(#stripes)"/><path d="'+line+'" stroke="var(--bar)" stroke-width="2.6" vector-effect="non-scaling-stroke" fill="none"/>'
  }).join('')
  const svg='<svg class="curve" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--bar)" stop-opacity=".33"/><stop offset="1" stop-color="var(--bar)" stop-opacity=".015"/></linearGradient><pattern id="stripes" patternUnits="userSpaceOnUse" width="9" height="9"><path d="M2 0V9" stroke="var(--bar)" opacity=".14" stroke-width="1"/></pattern></defs>'+traces+'</svg>'
  const targets=series.map((d,i)=>{
    const step={7:1,14:2,30:5,90:15}[days]
    const info=d.date+' · '+(valid(d.total)?n(d[field])+' '+field+' tokens':'No complete token record')
    const mark=valid(d.total)?'<i class="marker" style="top:'+y(d)/2+'%"></i>':''
    return '<div class="day '+(i%step===0?'labeled ':'')+(i%(2*step)===0?'mobile-tick ':'')+(i===days-1?'last':'')+'" tabindex="0" role="img" aria-label="'+esc(info)+'">'+mark+'<span class="tick">'+dateLabel(d.date)+'</span><div class="tip '+(i<days*.4?'start':i>days*.6?'end':'')+'">'+esc(info)+'</div></div>'
  }).join('')
  const filters=(complete?['total','input','output']:['total']).map(k=>'<button data-field="'+k+'" aria-pressed="'+(k===field)+'">'+k[0].toUpperCase()+k.slice(1)+'</button>').join('')
  return panel('Token usage','<div class="figure"><div><strong>'+n(sum(field))+'</strong><small>'+dateLabel(series[0].date)+' – '+dateLabel(known.at(-1).date)+' UTC'+(measured.length!==days?' · '+measured.length+' days recorded':'')+'</small></div><div class="switcher">'+filters+'</div></div><div class="plot" role="group" aria-label="Daily token counts">'+labels+svg+targets+'</div>',range,'chart')
}

function dial(){
  const list=data.quotas.slice(0,2)
  if(!list.length)return quotas()
  const idx=list[state.meter]?state.meter:0
  const q=list[idx],left=100-q.used
  const expired=!valid(Date.parse(q.reset))||Date.parse(q.reset)<=Date.parse(data.generated)
  const ticks=Array.from({length:80},(_,i)=>{
    const a= -136+272*i/79
    return '<path transform="rotate('+a+' 130 127)" d="M130 14v'+(i%5===0?23:18)+'" stroke="'+(i+.5<=left*.8?'var(--dial)':'var(--track)')+'" stroke-width="3.6" />'
  }).join('')
  const gauge='<div class="gauge" style="--dial:'+(left<15?'var(--warn)':'var(--bar)')+'"><svg viewBox="0 0 260 219" aria-hidden="true">'+ticks+'</svg><div>'+icon('radar',21)+'<strong>'+pct(left)+'</strong><small>'+(expired?'Last remaining':'Remaining')+'</small></div></div>'
  const rows=list.map((m,i)=>{
    const reset=Date.parse(m.reset)
    const note=!valid(reset)?'Reset unavailable':reset<=Date.parse(data.generated)?'Window ended':'Resets '+dateLabel(m.reset)+' · '+clock(m.reset).slice(0,5)+' UTC'
    return '<button data-meter="'+i+'" aria-pressed="'+(idx===i)+'"><span>'+provider(m.provider)+' · '+period(m.window)+'<small>'+note+'</small></span><b>'+pct(m.used)+' used</b></button>'
  }).join('')
  return panel('Quota Radar',gauge+'<div class="meter-list">'+rows+'</div>',link('radar','Details'),'dial')
}
function quotas(all=false){
  const list = [...data.quotas].sort((a,b)=>(Date.parse(b.time)-Date.parse(a.time))||(a.window-b.window))
  const items = (all?list:list.slice(0,2)).map(q=>{
    const remaining = Date.parse(q.reset)-Date.parse(data.generated)
    const reset = !valid(remaining)?'Reset unavailable':remaining<=0?'Window ended':`Resets ${dateLabel(q.reset)} · ${clock(q.reset).slice(0,5)} UTC`
    return `<div class="quota"><div><strong>${provider(q.provider)}</strong><span>${period(q.window)}</span><b>${pct(q.used)}</b></div>
      ${valid(q.used)?track(q.used,q.used>=85?'hot':''):''}<small>${reset}</small>
      ${all?`<small>Read ${stamp(q.time)} · Plan ${esc(q.plan)}</small>`:''}</div>`
  }).join('')
  return panel('Quota used',items?`<div class="quotas">${items}</div>`:empty('No readings yet','A remaining allowance requires recorded quota readings from a supported provider.','radar'),all?'':link('radar','Radar'))
}
function modelTable(brief=false){
  const models = [...data.models].sort((a,b)=>b.total-a.total)
  const rows = (brief?models.slice(0,5):models).map(m=>{
    const share = ratio(m.total,data.totals.total)
    const lead = [`<strong>${esc(m.model)}</strong><small>${provider(m.provider)}</small>`,n(m.total)]
    return brief?[...lead,pct(hit(m)),share===null?'—':`<div class="share">${track(share*100)}${pct(share*100)}</div>`]:
      [...lead,n(m.input),n(m.output),n(m.reasoning),pct(hit(m)),n(m.calls),n(m.turns),n(ratio(m.total,m.coverage?.complete ?? m.turns))]
  })
  return panel(brief?'Top models':'All models',rows.length?table(brief?['Model','Tokens','Cache','Share']:['Model','Tokens','Input','Output','Reasoning','Cache','Tools','Turns','Tokens / complete turn'],rows):empty('No model activity','A model breakdown will appear after your first scan.','models'),brief?link('models','Compare'):'')
}

function findingList(brief=false,optimize=false){
  const list = data.findings
  if(!list.length) return empty('Nothing to review','No patterns found in the available records. Incomplete logs may hide repeated work.','efficiency')
  if(brief) return `<div class="compact">${list.slice(0,3).map((f,i)=>`<button data-review="${i}"><strong>${esc(f.title)}</strong><small>${esc(f.confidence)} confidence · ${esc(f.session?.slice(0,12))}</small>${icon('arrow',16)}</button>`).join('')}</div>`
  return `<div class="records">${list.map((f,i)=>`<details id="finding-${i}" ${!i?'open':''}>
    <summary>${esc(optimize?f.advice:f.title)}<small>${esc(f.confidence)} confidence · Session ${esc(f.session)}</small></summary>
    <div class="evidence"><h3>${optimize?esc(f.title):'Observed evidence'}</h3><p>${esc(f.evidence)}</p>
      ${optimize?'':`<h3>Try this</h3><p>${esc(f.advice)}</p>`}
      <h3>Keep in mind</h3><p>${esc(f.limitation)}</p>
      <button class="link" data-session="${esc(f.session)}">Inspect session ${icon('arrow',15)}</button>
    </div></details>`).join('')}</div>`
}
function overview(){
  if(!data.sessions.length && !data.quotas.length && !data.daily.length){
    return `<section class="panel welcome"><div>${icon('folder',36)}<h2>No local activity found</h2><p>Run a session in a supported coding tool, then refresh. You can also scan a specific log folder or explore a separate demo from your terminal.</p>
      <pre><code>quotatruth dashboard --root "&lt;log-folder&gt;"</code></pre>
      <pre><code>quotatruth dashboard --demo</code></pre>${link('settings','Review scan diagnostics')}</div></section>`
  }
  return `<div class="split primary-grid">${chart()}${dial()}</div>`+totals()+`<div class="split">${modelTable(true)}${panel('Review queue',findingList(true),link('waste','View all'))}</div>`
}
function live(){
  const recent = [...data.sessions].sort((a,b)=>Date.parse(b.end)-Date.parse(a.end)).slice(0,12)
  return totals()+quotas(true)+panel('Recently active',recent.length?table(['Session','Model','Last seen (UTC)','Tokens','Calls'],recent.map(s=>[
    `<button class="link" data-session="${esc(s.session)}">${esc(s.session)}</button>`,esc(s.model),stamp(s.end),n(s.total),n(s.calls)
  ])):empty('No recorded sessions','New activity will appear on the next refresh.'),link('sessions','Inspect'))
}

function sessions(){
  return panel('Local sessions',`<div class="filters"><input type="search" id="search" aria-label="Search sessions" placeholder="Session, provider, project or model" value="${esc(state.query)}" maxlength="160" autocomplete="off">
    <select id="sort" aria-label="Sort sessions">${Object.entries({end:'Most recent',total:'Most tokens',duration:'Longest duration',calls:'Most tool calls'}).map(([v,l])=>`<option value="${v}" ${state.sort===v?'selected':''}>${l}</option>`).join('')}</select>
    </div><div id="matches">${matches()}</div>`)
}
function matches(){
  const q = state.query.trim().toLowerCase()
  const records = data.sessions.filter(s=>[s.session,s.project,s.provider,provider(s.provider),s.model].some(v=>v?.toLowerCase().includes(q)))
  if(!records.length) return empty('No sessions found',q?'Try another search.':'Scanned logs have no session records.')
  const key = state.sort
  records.sort((a,b)=>key==='end'?(b.end??'').localeCompare(a.end??''):(b[key]??-1)-(a[key]??-1))
  const start = state.offset<records.length ? state.offset : 0
  const slice = records.slice(start,start+20)
  const nav = `<div class="pager"><span aria-live="polite">${n(start+1)}–${n(start+slice.length)} of ${n(records.length)}</span>
    <button id="prev" ${!start?'disabled':''}>Previous</button><button id="next" ${start+slice.length>=records.length?'disabled':''}>Next</button></div>`
  return nav+`<div class="records">${slice.map(s=>`<details ${slice.length===1?'open':''}>
    <summary>${provider(s.provider)} · ${esc(s.model)} · ${n(s.total)} tokens
      <small>${esc(s.session)} · ${stamp(s.end)}</small></summary>
    <div class="session-grid">
      ${row('Project ID',esc(s.project))}${row('Reasoning effort',esc(s.effort))}
      ${row('First event',stamp(s.start))}${row('Elapsed seconds',n(s.duration))}
      ${row('Input',n(s.input))}${row('Output',n(s.output))}
      ${row('Cached input',n(s.cached))}${row('Reasoning tokens',n(s.reasoning))}
      ${row('Recorded turns',n(s.turns))}${row('Tool calls',n(s.calls))}
    </div></details>`).join('')}</div>`
}
function efficiency(){
  const t = data.totals
  const stats = metrics(
    metric('cache','Cache share',pct(hit(t)),`${short(t.cacheEligibleInput)} eligible input`),
    metric('tokens','Tokens / turn',short(ratio(t.total,t.coverage?.complete)),'Complete turns only'),
    metric('calls','Calls / session',n(ratio(t.calls,data.sessions.length)),'All recorded tools'),
    metric('live','Coverage',pct(ratio(t.coverage?.complete,t.turns)===null?null:t.coverage.complete/t.turns*100),'Complete token records')
  )
  const sources = data.provenance?.origins ?? []
  return stats+`<div class="twins">${panel('Token accounting',`<div class="pad">
      ${row('Input',n(t.input))}${row('↳ Cached input',n(t.cached))}
      ${row('Output',n(t.output))}${row('↳ Reasoning',n(t.reasoning))}
      ${row('Total on complete turns',n(t.total))}</div>`)}
    ${panel('Reading these numbers',`<div class="pad"><p>Totals include turns that report both input and output. Individual fields include all available readings, so they may differ from the combined total.</p><p>Cache share uses only input with a cache reading. Cached input and reasoning are already included in their parent counts.</p><p>A high token count alone says little about how much useful work was done.</p>${link('benchmarks','Compare completed work')}</div>`)}</div>`+
    panel('Measurement sources',sources.length?table(['Provider','Source','Confidence','Turns','Complete','Cache readings'],sources.map(s=>[provider(s.provider),esc(s.source),esc(s.confidence),n(s.turns),n(s.coverage?.complete),n(s.coverage?.cached)])):empty('No sources available','Provenance is available for supported local logs.'))
}
function radar(){
  const r=data.radar
  const pairs=r.pairs?.length ? panel('Matched windows',`<div class="pad">${row('Earlier period',r.before.map(stamp).join(' – '))}${row('Later period',r.after.map(stamp).join(' – '))}</div>`+
    table(['Pair','Earlier turns','Later turns','Earlier tokens / point','Later tokens / point','Change'],r.pairs.map(([a,b],i)=>{
      const x=ratio(a.total,a.delta), y=ratio(b.total,b.delta)
      return [n(i+1),n(a.turns),n(b.turns),n(x),n(y),x&&y?pct((y/x-1)*100):'—']
    }))):''
  return `<div class="split">${panel('Observed efficiency',`<div class="pad"><h3 class="verdict">${esc(r.status)}</h3><p>${esc(r.reason)}</p>
    ${row('Provider',provider(r.provider))}${row('Window length',period(r.window))}${row('Observed windows',n(r.windows))}${row('Paired comparisons',n(r.samples))}
    ${row('Estimated change',pct(r.change))}${row('Uncertainty interval',r.interval?`${pct(r.interval[0])} to ${pct(r.interval[1])}`:'—')}</div>`)}
    ${quotas(true)}</div>`+pairs+panel('Interpretation',`<div class="pad"><p>Radar compares tokens per percentage point of reported quota. A comparison requires at least six pairs of matched reset windows. Workloads, cache use, plan changes, promotions, shared limits and activity on another device can affect the result.</p><p>Readings are snapshots from local logs. An expired window is historical evidence. Check your provider for current availability.</p></div>`)
}
function benchmarks(){
  const records = data.results
  const money = value => valid(value) ? value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:6}) : '—'
  const tasks = data.benchmarks.map(b=>`<details><summary>${esc(b.title)}</summary><div class="evidence">
    <p>${esc(b.description)}</p><pre><code>quotatruth benchmark --task ${esc(b.id)} --budget 5000</code></pre></div></details>`).join('')
  const scores = data.scores?.length ? panel('Workflow comparison',
    `<div class="pad"><p>Compare the same task across workflows. Usage comes from your entries. A missing or zero denominator leaves the corresponding efficiency unavailable.</p></div>`+
    table(['Workflow / task','Passes','Completion','Passes / 1K tokens','Passes / quota point'],data.scores.map(s=>[
      esc(s.key),n(s.passed)+' / '+n(s.attempts),pct(s.completion*100),n(s.successesPer1000Tokens),n(s.successesPerQuotaPoint)
    ]))):''
  return scores+panel('Recorded attempts',records.length?table(['Task','Outcome','Tokens','Budget','Seconds','Quota points','Failed tries','API estimate ($)','API charged ($)','Subscription ($)'],[...records].reverse().map(r=>[
    `<strong>${esc(r.id)}</strong><small>${esc(r.workflow)}</small>`,r.passed===true?'Passed':r.passed===false?'Failed':'—',n(r.tokens),n(r.budget),n(r.seconds),n(r.quota),n(r.failedAttempts),money(r.apiEquivalentUSD),money(r.chargedUSD),money(r.subscriptionUSD)
  ])):empty('No graded attempts','Prepare a task below, then grade your completed attempt in the terminal.','benchmarks'))+
    panel('Task library',`<div class="pad">${data.demo?'<p><strong>Terminal commands below create real local workspaces, even while the demo is open.</strong></p>':''}<p>Expand a task for its local workspace command. Adjust the token budget before starting. You decide whether to run an agent and spend credits.</p>
    <p>After solving, replace &lt;attempt&gt; with your attempt ID. Add measured token usage and the workflow name to compare runs. The budget must be enforced by your agent.</p><pre><code>quotatruth benchmark --grade &lt;attempt&gt; --tokens &lt;count&gt; --workflow &lt;name&gt;</code></pre></div>
    <div class="records">${tasks}</div>`)
}
function community(){
  if(data.demo) return panel('Contribution preview',empty('Sharing disabled in demo mode','Use a real graded benchmark to inspect the fields before sharing.','community'))
  return panel('Contribution preview',`<div class="pad"><p>The dashboard sends no contributions. Review a benchmark record in the terminal before sharing it with a community server you trust. The token band is the upper bound in thousands of tokens, rounded up.</p>
    ${data.sharing?`<pre><code>${esc(JSON.stringify(data.sharing,null,2))}</code></pre>`:'<p>No contribution preview available. Sharing requires eligible graded results.</p>'}
    <pre><code>quotatruth community --preview</code></pre></div>`)+
    panel('Manual submission',`<div class="pad"><p>Check the destination, the exact fields and the server’s retention policy. The destination will see your network address. Replace the example URL and digest only if you choose to participate.</p>
    <pre><code>quotatruth community --submit https://your-host.example --confirm &lt;digest&gt;</code></pre></div>`)
}
function settings(){
  const d=data.diagnostics
  return `<div class="twins">${panel('Scan diagnostics',`<div class="pad">${row('Scanned files',n(d.files))}${row('Skipped',n(d.skipped))}${row('Malformed',n(d.malformed))}${row('Duplicates',n(d.duplicates))}${row('Undated events',n(data.provenance?.undated))}
    ${(d.warnings??[]).map(w=>`<p>${esc(w)}</p>`).join('')}</div>`)}
    ${panel('Local privacy',`<div class="pad"><p>Analysis stays on your device. Session and project IDs are pseudonyms. Model names, timing and counts may still identify your activity. Review exports before sharing them.</p>
    ${row('Last scan',stamp(data.generated))}${row('History saved',data.history?'Yes':'No')}
    ${row('Schema',n(data.schema))}</div>`)}</div>`+
    panel('Data controls',`<div class="pad"><p>Clear saved benchmark records, generated task folders including answers, and scan history. Original provider logs and downloaded reports are unaffected.</p>
    ${data.demo?'<p>Exit demo mode to manage saved data.</p>':'<button id="clear" class="danger">Clear saved data…</button>'}</div>`)
}
const views = {
  overview, live, sessions, waste:()=>panel('Patterns to review',findingList()), efficiency, radar,
  models:()=>modelTable()+chart(), optimize:()=>panel('Recommended actions',findingList(false,true)),
  benchmarks, community, settings
}
const intros = {
  overview:'Daily token usage and the latest quota readings.',
  live:'Scans every 15 seconds while this view is visible.',
  sessions:'Search pseudonymous records and expand a session for details.',
  waste:'Repeated actions can be intentional. Inspect the evidence before changing your workflow.',
  efficiency:'Observed token use and measurement coverage.',
  radar:'Compare effective usage across quota windows.',
  models:'Usage depends on the work assigned to each model.',
  optimize:'Review suggestions for your workflow. No configuration is changed.',
  benchmarks:'Measure useful work against a token budget.',
  community:'Optional sharing with an independently hosted observatory.',
  settings:'Check what was read and manage saved data.'
}

function render(){
  const key=state.page
  document.title=pages[key]+' · QuotaTruth'
  $('#scope').innerHTML=`${icon('clock',15)}<span>Updated ${clock(data.generated)} UTC</span>`
  $('#demo').hidden=!data.demo
  for(const item of document.querySelectorAll('#nav button')){
    if(item.dataset.page===key) item.setAttribute('aria-current','page')
    else item.removeAttribute('aria-current')
  }
  const issues=data.diagnostics.malformed || data.diagnostics.skipped || data.diagnostics.warnings?.length
  const warn=issues && key==='overview'?`<div class="warning">Some records may be missing. ${link('settings','View diagnostics')}</div>`:''
  $('#view').dataset.page=key
  $('#view').innerHTML=`<div class="title"><h1>${pages[key]}</h1><p>${esc(intros[key])}</p></div>${warn}${views[key]()}`
  $('#export').disabled=false
}
function drawer(show){
  $('#rail').classList.toggle('open',show)
  $('#veil').hidden=!show
  $('main').inert=show
  $('#menu').setAttribute('aria-expanded',String(show))
  if(show) $('#close').focus()
  else if($('#menu').offsetWidth) $('#menu').focus()
}
function navigate(key){
  if(!data || !Object.hasOwn(views,key)) return
  clearInterval(autoRefresh)
  state.page=key
  if(!$('#veil').hidden) drawer(false)
  render()
  $('#view').focus({preventScroll:true})
  window.scrollTo(0,0)
  if(key==='live') autoRefresh=setInterval(()=>{if(!document.hidden) refresh()},15000)
}
function theme(dark){
  document.documentElement.dataset.theme=dark?'dark':'light'
  $('#theme').innerHTML=dark?icon('sun')+'Light theme':icon('moon')+'Dark theme'
  try{localStorage.setItem('appearance',dark?'dark':'light')}catch{}
}

async function api(path, clear=false){
  if(!token) throw new Error('Reopen the full local URL shown in your terminal to connect.')
  const response = await fetch('/api/'+path,{
    method:clear?'POST':'GET', cache:'no-store', credentials:'omit', redirect:'error',
    headers:{Authorization:'Bearer '+token,...(clear?{'Content-Type':'application/json'}:{})},
    body:clear?'{}':undefined
  })
  if(response.status===401 || response.status===403) throw new Error('Local session expired. Reopen the link from your terminal.')
  if(!response.ok) throw new Error('Local request failed ('+response.status+'). Check the terminal, then refresh.')
  return response
}
function problem(error){
  $('#notice').textContent=error instanceof TypeError?'Could not load local data. Check the server and refresh.':error.message
  $('#notice').hidden=false
  if(!data) $('#view').innerHTML=empty('Waiting for a connection','Refresh when the local server is ready.','live')
}
async function refresh(){
  if(busy) return
  busy=true
  $('#refresh').classList.add('spin')
  $('#view').setAttribute('aria-busy','true')
  try {
    const next=await (await api('data')).json()
    if(next.schema!==1) throw new Error('Unsupported data format. Update the dashboard and server together.')
    data=next
    render()
    $('#notice').hidden=true
    $('#status').textContent='Updated '+clock(data.generated)+' UTC'
  }catch(error){problem(error)}
  finally{
    busy=false
    $('#refresh').disabled=false
    $('#refresh').classList.remove('spin')
    $('#view').removeAttribute('aria-busy')
  }
}
async function download(){
  $('#export').disabled=true
  try{
    const blob=await (await api('report')).blob()
    const anchor=document.createElement('a')
    anchor.href=URL.createObjectURL(blob)
    anchor.download=data.demo?'quotatruth-demo.md':'quotatruth-report.md'
    anchor.click()
    setTimeout(()=>URL.revokeObjectURL(anchor.href),10000)
    $('#status').textContent='Report download requested.'
  }catch(error){problem(error)}
  finally{$('#export').disabled=false}
}

function bind(){
  token=location.hash.slice(1)
  try {
    if(token) sessionStorage.setItem('access',token)
    else token=sessionStorage.getItem('access')
  }catch{}
  if(location.hash) history.replaceState(null,'',location.pathname)
  let dark=true
  try { dark=localStorage.getItem('appearance')!=='light' }catch{}
  theme(dark)
  $('#nav').innerHTML=Object.entries(pages).map(([key,title])=>`${groups[key]?`<div class="group">${groups[key]}</div>`:''}<button data-page="${key}">${icon(key)}${title}</button>`).join('')
  for(const key of ['menu','close','refresh']) $('#'+key).innerHTML=icon(key)
  $('#export').innerHTML=icon('export',16)+'<span>Export report</span>'
  $('#theme').onclick=()=>theme(document.documentElement.dataset.theme!=='dark')
  $('#refresh').onclick=refresh
  $('#export').onclick=download
  $('.skip').onclick=e=>{ e.preventDefault(); $('#view').focus() }
  $('#menu').onclick=()=>drawer(true)
  $('#veil').onclick=$('#close').onclick=()=>drawer(false)
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#veil').hidden) drawer(false)})
  window.addEventListener('resize',()=>{if(!$('#veil').hidden && !$('#menu').offsetWidth) drawer(false)})
  $('#dialog form').onsubmit=e=>{ e.preventDefault(); $('#dialog').close() }
  $('#confirm-clear').onclick=async()=>{
    $('#confirm-clear').disabled=true
    try {
      await api('clear',true)
      $('#dialog').close()
      await refresh()
      $('#status').textContent='Saved data cleared.'
    }catch(error){$('#dialog').close(); problem(error)}
    finally{$('#confirm-clear').disabled=false}
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b) return
    if(b.dataset.field){
      state.field=b.dataset.field
      $('.chart').outerHTML=chart()
      $('[data-field="'+state.field+'"]').focus({preventScroll:true})
    }else if(b.dataset.meter){
      state.meter=Number(b.dataset.meter)
      $('.dial').outerHTML=dial()
      $('[data-meter="'+state.meter+'"]').focus({preventScroll:true})
    }else if(b.dataset.page) navigate(b.dataset.page)
    else if(b.dataset.session){
      state.query=b.dataset.session
      state.offset=0
      navigate('sessions')
    }else if(b.dataset.review){
      navigate('waste')
      const detail=$('#finding-'+b.dataset.review)
      if(detail){detail.open=true;detail.querySelector('summary').focus()}
    }else if(b.id==='prev'||b.id==='next'){
      state.offset+=b.id==='prev'?-20:20
      $('#matches').innerHTML=matches()
      $('#search').focus()
    }else if(b.id==='clear') $('#dialog').showModal()
  })
  document.addEventListener('input',e=>{
    if(e.target.id!=='search') return
    state.query=e.target.value
    state.offset=0
    $('#matches').innerHTML=matches()
  })
  document.addEventListener('change',e=>{
    if(e.target.id==='sort'){
      state.sort=e.target.value
      state.offset=0
      $('#matches').innerHTML=matches()
    }
    if(e.target.id==='range'){
      state.range=Number(e.target.value)
      $('.chart').outerHTML=chart()
      $('#range').focus({preventScroll:true})
    }
  })
  refresh()
}
bind()
