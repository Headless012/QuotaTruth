import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function launch(url) {
  if(!/^http:\/\/127\.0\.0\.1:\d+\/#[-_a-zA-Z0-9]+$/.test(url)) throw Error('Invalid local URL.');
  const platform=process.platform;
  const app=['--app='+url,'--window-size=1360,900'];
  const candidates=[];
  if(platform==='win32'){
    for(const dir of [process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean)){
      for(const path of ['Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe','BraveSoftware/Brave-Browser/Application/brave.exe']){
        const file=join(dir,path);
        if(existsSync(file)) candidates.push([file,app]);
      }
    }
    candidates.push([join(process.env.SystemRoot,'explorer.exe'),[url]]);
  }else if(platform==='darwin'){
    for(const name of ['Google Chrome','Microsoft Edge','Chromium']){
      if(existsSync('/Applications/'+name+'.app')) candidates.push(['/usr/bin/open',['-na',name,'--args',...app]]);
    }
    candidates.push(['/usr/bin/open',[url]]);
  }else{
    for(const bin of ['google-chrome','chromium','chromium-browser','microsoft-edge','brave-browser'])
      if(existsSync('/usr/bin/'+bin)) candidates.push(['/usr/bin/'+bin,app]);
    candidates.push(['xdg-open',[url]]);
  }
  function next(){
    const candidate=candidates.shift();
    if(!candidate){console.error('Open the printed address in a browser.');return;}
    const proc=spawn(candidate[0],candidate[1],{stdio:'ignore',windowsHide:false,shell:false});
    proc.once('error',next);
    proc.once('exit',code=>{if(code) next();});
    proc.unref();
  }
  next();
}
