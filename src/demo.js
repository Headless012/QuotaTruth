// Synthetic events for the UI tour. Never used as parser tests or community reports.
export function demoEvents(now = Date.now()) {
  const events = [];
  const today = Math.floor(now/86400000)*86400000;
  let seed = 711;
  function pick(n) { seed = seed * 16807 % 2147483647; return Math.floor(seed/2147483647*n); }
  const iso = t => new Date(t).toISOString();
  for(let di=0;di<30;di++) {
    const date = today-(29-di)*86400000;
    const count = di===29 ? 5 : 1+pick(6);
    for(let i=0;i<count;i++) {
      const session = (0xa8371b28 + di*194821 + i*35375).toString(16);
      const provider = i%3===1 ? 'claude' : 'codex';
      const codex = provider==='codex';
      const model = codex ? (i===2 ? 'gpt-5.2-codex' : 'gpt-5.4') : (di%4 ? 'claude-sonnet-4-5' : 'claude-opus-4-6');
      const turns = 4+pick(12);
      for(let j=0;j<turns;j++) {
        const input = 1700+pick(4500)+j*980, output = 270+pick(950);
        const t = di===29 ? now-(count-i)*1800000+j*60000 : date+(6+i*2)*3600000+j*60000;
        const repeat = i===0 && di%5===4 && j<4;
        const quota = codex ? [300,10080].map((window,k)=>({
          window,plan:'plus',used:di===29 ? (k?64:31)+i*2+j/turns*2 : 5+di%7*8+i*3+j/turns*2,
          reset:iso(di===29 ? now+(k?248:7)*1800000 : (Math.floor(t/(window*60000))+1)*window*60000)
        })) : [];
        events.push({provider,session,project:['d72a5421','9e11c800','7edcc187'][i%3],
          id:session+'-'+j, time:iso(t),model, effort:codex?'medium':null, input,output,
          reasoning:codex?Math.floor(output*.44):null, context:input,
          cached:Math.floor(input*(.51+pick(41)/100)), quota,source:'synthetic',confidence:'high',
          tools:[{kind:repeat?'read':['command','read','search'][pick(3)],signature:repeat?'same':session+j,
            bytes:i===2 && j===1 && di%6===5 ? 102400:1230+pick(3100),failed:false}]});
      }
    }
  }
  return events.sort((a,b)=>a.time.localeCompare(b.time));
}
