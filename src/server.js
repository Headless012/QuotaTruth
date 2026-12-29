import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { reader, markdown } from './core.js';

const assets=new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]]);
export async function serve(store,opts={}) {
  const key=randomBytes(32).toString('base64url');
  const read=reader(store,opts);
  let current,origin;
  const server=http.createServer({requestTimeout:10000,headersTimeout:5000}, async(req,res)=>{
    const send=(status,body,type='application/json')=>{
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'});
      res.end(body);
    };
    try {
      if('http://'+req.headers.host!==origin || (req.headers.origin && req.headers.origin!==origin) ||
         req.headers['sec-fetch-site']==='cross-site') return send(403,'{}');
      if(req.method==='GET' && assets.has(req.url)){
        const [file,type]=assets.get(req.url);
        return send(200,readFileSync(new URL('../web/'+file,import.meta.url)),type);
      }
      if(req.headers.authorization!=='Bearer '+key) return send(401,'{}');
      if(req.method==='POST' && req.url==='/api/clear'){
        if(opts.demo || req.headers['content-type']!=='application/json' || req.headers['content-length']!=='2') return send(403,'{}');
        let body='';
        for await(const part of req) body+=part;
        if(body!=='{}') return send(400,'{}');
        if(current) await current;
        store.clear();
        return send(200,'{"cleared":true}');
      }
      if(req.method!=='GET' || !['/api/data','/api/report'].includes(req.url)) return send(404,'{}');
      current??=read().finally(()=>{current=null;});
      const data=await current;
      if(req.url==='/api/data') return send(200,JSON.stringify(data));
      res.setHeader('Content-Disposition','attachment; filename="quotatruth.md"');
      return send(200,markdown(data),'text/markdown');
    }catch{if(!res.headersSent)send(500,'{"error":"Local operation failed"}');}
  });
  server.listen(Number(opts.port||0),'127.0.0.1');
  await once(server,'listening');
  origin='http://127.0.0.1:'+server.address().port;
  return {server,url:origin+'/#'+key};
}
