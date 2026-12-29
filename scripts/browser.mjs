// Exercise the local build in a disposable, isolated Chromium profile.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
import {serve} from '../src/server.js';
import {storage} from '../src/store.js';

const temp=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'qt-browser-')));
const store=storage(join(temp,'data'));
store.append('history',{test:true});
const demo=await serve(store,{demo:true}), local=await serve(store,{root:resolve('fixtures/providers')});
const bin=process.env.QT_BROWSER || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':
  process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const browser=spawn(bin,['--headless=new','--disable-crashpad-for-testing','--disable-breakpad','--disable-gpu','--remote-debugging-port=0','--no-first-run','--disable-sync','--disable-background-networking',
  '--disable-default-apps','--disable-extensions','--disable-component-update','--user-data-dir='+join(temp,'browser'),'about:blank'],
  {stdio:['ignore','ignore','pipe'],windowsHide:true});
let counter=0, sessionId, socket;
const connection=new Promise((ok,fail)=>{
  const timer=setTimeout(()=>fail(Error('Browser launch timed out')),20000);
  browser.once('error',fail);
  browser.once('exit',code=>{clearTimeout(timer);fail(Error('Browser exited early '+code));});
  browser.stderr.on('data',data=>{
    const url=data.toString().match(/ws:\/\/127\.0\.0\.1:[0-9]+\/devtools\/browser\/[a-f0-9-]+/);
    if(url){clearTimeout(timer);ok(url[0]);}
    else if(process.env.QT_DEBUG)process.stderr.write(data);
  });
});
const pending=new Map(),errors=[];
function receive({data}){
    const msg=JSON.parse(data);
    if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
    if(pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id);}
}
function send(method,params={},session=sessionId){
  const id=++counter;
  return new Promise((ok,fail)=>{
    const timer=setTimeout(()=>fail(Error('Timeout: '+method)),30000);
    pending.set(id,m=>{clearTimeout(timer);m.error?fail(Error(m.error.message)):ok(m.result);});
    socket.send(JSON.stringify({id,method,params,sessionId:session??undefined}));
  });
}
async function js(expression){
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
  return r.result.value;
}
async function until(test){
  for(let i=0;i<80;i++){if(await js(test))return;await delay(100);}
  throw Error('Condition failed: '+test+' '+await js('document.body.innerText.slice(0,150)'));
}
async function click(selector){
  await js('document.querySelector('+JSON.stringify(selector)+').click()');
}
const nav=key=>click('#nav [data-page="'+key+'"]');
const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
async function shot(name){
  if(!process.argv.includes('--capture')) return;
  await delay(640);
  const {data}=await send('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync('docs/'+name+'.png',Buffer.from(data,'base64'));
}
try{
  socket=new WebSocket(await connection);
  await once(socket,'open');
  socket.addEventListener('message',receive);
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  sessionId=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:temp},null);
  await size(1366,900);
  await send('Page.navigate',{url:demo.url});
  await until("!!document.querySelector('#view h1')");
  assert.equal(await js("document.querySelector('#demo').hidden"),false);
  assert.equal(await js("document.documentElement.dataset.theme"),'dark');
  await shot('overview');
  await click('[data-field="output"]');
  assert(await js("document.querySelector('[data-field=output]').getAttribute('aria-pressed')==='true'"));
  await click('[data-field="total"]');
  await click('[data-meter="1"]');
  assert(await js("document.querySelector('.gauge strong').textContent==='28.4%'"));
  await click('[data-meter="0"]');
  await js("document.querySelector('#range').value='30';document.querySelector('#range').dispatchEvent(new Event('change',{bubbles:true}))");
  assert.equal(await js("document.querySelector('#range').value"),'30');
  await click('#refresh');
  await until("!document.querySelector('#refresh').disabled");
  await click('#theme');
  assert.equal(await js("document.documentElement.dataset.theme"),'light');
  await shot('light');
  await click('#theme');
  assert.equal(await js("document.documentElement.dataset.theme"),'dark');
  const pages=await js("Array.from(document.querySelectorAll('#nav button[data-page]'),b=>b.dataset.page)");
  assert.equal(pages.length,11);
  const titles=new Set();
  for(const key of pages){
    await nav(key);
    titles.add(await js("document.querySelector('#view h1').textContent"));
    assert(await js("document.querySelector('#notice').hidden"));
    if(key==='waste'){
      assert(await js("document.querySelector('details').open"));
      await shot('findings');
      await click('details summary');
      assert(!await js("document.querySelector('details').open"));
      await click('details summary');
      await click('[data-session]');
      assert(await js("document.querySelector('#search').value.length>0"));
    }
    if(key==='sessions'){
      await click('details summary');
      await shot('sessions');
      await js("document.querySelector('#search').value='definitely-absent';document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true}))");
      assert(!await js("document.querySelector('#matches').innerText.includes('codex')"));
    }
    if(key==='optimize')await shot('optimize');
  }
  assert.equal(titles.size,11);
  await click('#export');
  for(let i=0;i<50 && !fs.existsSync(join(temp,'quotatruth-demo.md'));i++) await delay(100);
  assert.match(fs.readFileSync(join(temp,'quotatruth-demo.md'),'utf8'),/Synthetic demo/);
  if(process.argv.includes('--capture')){
    const pictures=['overview','findings','sessions','optimize'].map(n=>'data:image/png;base64,'+fs.readFileSync('docs/'+n+'.png').toString('base64'));
    const encode=async frames=>{
      const canvas=document.createElement('canvas');
      canvas.width=1366;canvas.height=988;
      const ctx=canvas.getContext('2d');
      const stream=canvas.captureStream(12);
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:4500000});
      const parts=[];
      recorder.ondataavailable=event=>parts.push(event.data);
      const end=new Promise(ok=>recorder.onstop=ok);
      const labels=['See token use and the latest quota readings together.',
        'Open a finding to check the evidence and its limits.',
        'Compare individual sessions without exposing their prompts.',
        'Choose one change to test on your next task.'];
      recorder.start();
      for(const [i,src] of frames.entries()){
        const img=new Image();img.src=src;await img.decode();
        ctx.drawImage(img,0,0);
        ctx.fillStyle='#141818';ctx.fillRect(0,900,1366,88);
        ctx.fillStyle='#71e6b8';ctx.font='bold 20px sans-serif';ctx.fillText('0'+(i+1)+' / 04',32,952);
        ctx.fillStyle='white';ctx.font='24px sans-serif';ctx.fillText(labels[i],154,952);
        for(let t=0;t<30;t++){
          ctx.fillStyle='#71e6b8';ctx.fillRect(0,982,1366*(i*30+t+1)/120,6);
          await new Promise(ok=>setTimeout(ok,95));
        }
      }
      recorder.stop();await end;
      const file=new Blob(parts,{type:'video/webm'});
      const reader=new FileReader();
      const done=new Promise(ok=>reader.onload=()=>ok(reader.result.split(',')[1]));
      reader.readAsDataURL(file);
      return done;
    };
    const video=await js('('+encode.toString()+')('+JSON.stringify(pictures)+')');
    fs.writeFileSync('docs/tour.webm',Buffer.from(video,'base64'));
  }
  await nav('overview');await size(390,844);await shot('mobile');
  assert(await js("document.querySelector('.gauge strong').getBoundingClientRect().height<50"));
  assert(await js("Math.min(...Array.from(document.querySelectorAll('.marker'),m=>parseFloat(m.style.top)))<40"));
  for(const key of pages){
    await click('#menu');await nav(key);await delay(60);
    assert(await js('document.documentElement.scrollWidth<=innerWidth'),key+' overflows mobile');
  }
  await size(1366,900);
  await send('Page.navigate',{url:local.url});
  await until("!!document.querySelector('#view h1') && document.querySelector('#demo').hidden");
  await nav('settings');await click('#clear');await click('#confirm-clear');
  await until("document.querySelector('#status').textContent.includes('cleared')");
  assert.deepEqual(store.list('history'),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS: 11 sections, desktop/mobile, scope, theme, range, refresh, search, details, download, clear.');
} finally {
  demo.server.close();local.server.close();
  demo.server.closeAllConnections();local.server.closeAllConnections();
  if(browser.exitCode===null && browser.pid){
    const done=once(browser,'exit');
    if(socket?.readyState===1)await send('Browser.close',{},null).catch(()=>browser.kill());
    else browser.kill();
    await done;
  }
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
