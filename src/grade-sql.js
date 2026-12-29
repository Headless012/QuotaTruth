// Dedicated subprocess. Restrict both the query language and SQLite capabilities.
import { DatabaseSync, constants as c } from 'node:sqlite';
import { readFileSync } from 'node:fs';
const query=readFileSync(0,'utf8').trim().replace(/;$/,'').trim();
const id=process.argv[2];
const expected={
  fix:'select team,count(*) from events where ok=1 group by team order by team',
  feature:'select team,sum(points) from events where ok=1 group by team having count(*)>=2 order by 2 desc,team',
  refactor:'select team,sum(points*ok) from events group by team order by team',
  debug:'select id from events where points>=10 and ok=1 order by id'
};
function valid(){
  if(!Object.hasOwn(expected,id) || !/^select\s/i.test(query) || query.length>4096 ||
    /[^a-z0-9_\s(),.*=+<>!\/-]|--|\/\*|\b(join|union|intersect|except|with|over|pragma)\b/i.test(query) ||
    query.match(/\bselect\b/gi)?.length!==1 || query.match(/\bfrom\b/gi)?.length!==1 ||
    !/\bfrom\s+events\b/i.test(query) || (id==='refactor' && /\bcase\b/i.test(query))) return false;
  // No comma joins. Only a single identifier or alias before the next clause.
  if(!/^\s*(?:(?:as\s+)?\w+\s*)?$/i.test(query.split(/\bfrom\s+events\b/i)[1].split(/\b(?:where|group|order|having|limit)\b/i)[0])) return false;
  const db=new DatabaseSync(':memory:',{allowExtension:false});
  db.exec('pragma temp_store=memory; create table events(id integer primary key,team integer,points integer,ok integer)');
  const add=db.prepare('insert into events values (?,?,?,?)');
  const auth=(op,table,name)=>{
    if(op===c.SQLITE_SELECT || (op===c.SQLITE_READ && table==='events') ||
       (op===c.SQLITE_FUNCTION && ['sum','count','min','max','avg','abs','coalesce'].includes(name))) return c.SQLITE_OK;
    return c.SQLITE_DENY;
  };
  const sets=[[],[[1,1,10,1],[2,2,9,1],[3,2,11,0],[4,3,7,0],[5,1,0,1],[6,2,1,1]],
    ...[1,2,7,13,19].map(seed=>Array.from({length:31},(_,i)=>[i+1,1+(i*seed)%6,(13*i+seed)%23,Number((i+seed)%3!==0)]))];
  for(const rows of sets){
    db.exec('delete from events');
    for(const row of rows) add.run(...row);
    db.setAuthorizer(auth);
    const run=q=>{const s=db.prepare(q);s.setReturnArrays(true);return JSON.stringify(s.all());};
    if(run(query)!==run(expected[id])) return false;
    db.setAuthorizer(null);
  }
  db.close();
  return true;
}
try { process.stdout.write(valid()?'pass':'fail'); } catch { process.stdout.write('fail'); }
