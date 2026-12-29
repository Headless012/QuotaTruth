import http from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { isIP } from 'node:net';
import { pathToFileURL } from 'node:url';
import { validate } from './protocol.js';

function summary(rows) {
  const buckets=new Map();
  for(const row of rows) {
    const key=[row.month,row.workflow,row.task].join('/');
    if(!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key).push(row);
  }
  const groups=[];
  for(const list of buckets.values()) {
    const n=list.length;
    if(n<20) continue;
    const {month,workflow,task}=list[0], p=list.filter(r=>r.passed).length/n;
    const z=1.96, d=1+z*z/n, center=(p+z*z/(2*n))/d, half=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;
    const band=list.map(r=>r.band).sort((a,b)=>a-b)[Math.ceil(n/2)-1];
    groups.push({month,workflow,task,n,completion:p,interval95:[Math.max(0,center-half),Math.min(1,center+half)],medianTokenBand:band});
  }
  return {minimum:20,method:'Voluntary reports. Wilson interval for completion. Lower median token band in thousands rounded up. Selection bias and unverified inputs remain.',groups};
}

export function observatory({file=':memory:',proxy=false,clock=()=>new Date()}={}) {
  const db=new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS reports(month TEXT, workflow TEXT, task TEXT, passed INTEGER, band INTEGER, tag TEXT, PRIMARY KEY(month, workflow, task, tag)); CREATE TABLE IF NOT EXISTS secrets(salt TEXT)');
  if(!db.prepare('SELECT salt FROM secrets').get()) db.prepare('INSERT INTO secrets VALUES (?)').run(randomBytes(32).toString('hex'));
  const salt=db.prepare('SELECT salt FROM secrets').get().salt;
  const rates=new Map();
  let tick=0;
  const server=http.createServer({requestTimeout:10000,headersTimeout:5000}, async(req,res)=>{
    const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Connection':'close'});res.end(JSON.stringify(data));};
    try {
      const now=clock(), minute=Math.floor(now.getTime()/60000);
      if(minute!==tick){rates.clear();tick=minute;}
      const ip=proxy?req.headers['x-real-ip']:req.socket.remoteAddress;
      if(typeof ip!=='string' || !isIP(ip)) return send(400,{error:'address'});
      const month=now.toISOString().slice(0,7);
      const tag=createHmac('sha256',salt).update(month+'/'+ip).digest('hex');
      if(rates.size>=10000 || rates.get(tag)>=20) return send(429,{error:'slow down'});
      rates.set(tag,(rates.get(tag)||0)+1);
      if(req.method==='GET' && req.url==='/v1/summary') {
        return send(200,summary(db.prepare('SELECT month,workflow,task,passed,band FROM reports ORDER BY month DESC,workflow,task').all()));
      }
      if(req.method!=='POST' || req.url!=='/v1/reports') return send(404,{error:'route'});
      if(req.headers['content-type']!=='application/json' || req.headers.origin) return send(415,{error:'type'});
      if(Number(req.headers['content-length'])>512) return send(413,{error:'size'});
      let body='';
      req.setEncoding('utf8');
      for await(const part of req){body+=part;if(Buffer.byteLength(body)>512)return send(413,{error:'size'});}
      let record;
      try{record=validate(JSON.parse(body));}catch{}
      if(!record) return send(400,{error:'schema'});
      const {workflow,task,passed,tokenBand}=record;
      const changes=db.prepare('INSERT OR IGNORE INTO reports VALUES (?,?,?,?,?,?)').run(month,workflow,task,+passed,tokenBand,tag).changes;
      return changes?send(201,{accepted:true}):send(409,{error:'duplicate'});
    } catch { if(!res.headersSent) send(500,{error:'service'}); }
  });
  server.on('close',()=>db.close());
  return server;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  observatory({file:process.env.QT_DATABASE||'observatory.sqlite',proxy:process.env.QT_TRUST_LOCAL_PROXY==='1'})
    .listen(Number(process.env.PORT||8787),'127.0.0.1',()=>console.log('Observatory listening on loopback.'));
}
