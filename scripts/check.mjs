import { readFileSync,readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const manifest=JSON.parse(readFileSync('package.json'));
const lock=JSON.parse(readFileSync('package-lock.json'));
assert.deepEqual(Object.keys(lock.packages),[''],'Unexpected packages. Review the dependency tree.');
for(const field of ['dependencies','devDependencies','optionalDependencies','peerDependencies'])
  assert.deepEqual(Object.keys(manifest[field]||{}),[]);
assert.equal(manifest.version,lock.version);
for(const root of ['src','bin','community','web']){
  for(const file of readdirSync(root,{recursive:true}).filter(x=>x.endsWith('.js'))){
    const code=readFileSync(root+'/'+file,'utf8');
    for(const [,name] of code.matchAll(/(?:^\s*(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?|\bimport\s*\(\s*)['"]([^'"]+)/gm))
      assert.match(name,/^(node:|\.\.?\/)/);
  }
}
console.log('PASS: no declared or locked third-party packages.');
