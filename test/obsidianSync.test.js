const {syncObsidianVocab: sync, syncObsidianForUserSafe: auto,formatVocabMarkdown: fmt}=require('../api/_lib/obsidianSync');
const assert=require('node:assert/strict');
const test=require('node:test');
function fixture(){
  const state={rows:[{word:'one'}],content:'',gets:0,puts:0,reads:0};
  const opts={userId:1,env:{GITHUB_TOKEN:'mock',OBSIDIAN_REPO:'test/repo',OBSIDIAN_SYNC_PHONE:'123'},
    query:async sql=>{
      if(sql.includes('phone_number')) return [{phone_number:'123'}];
      state.reads++;
      return state.rows;
    },
    fetchImpl:async (_,req)=>{
      if(req.method==='GET'){
        state.gets++;
        await state.beforeGet?.();
        if(state.missing) return {status:404};
        return {ok:true,json:async()=>({sha:String(state.gets),content:Buffer.from(state.content).toString('base64')})};
      }
      state.puts++;
      if(state.conflict) return state.conflict();
      state.content=Buffer.from(JSON.parse(req.body).content,'base64').toString();
      return {ok:true};
    }};
  return {state,opts};
}
for(const status of [409,422]) test('refresh after '+status,async()=>{
  const {state:s,opts}=fixture();
  s.missing=status===422;
  s.conflict=()=>{
    s.rows=[{word:'one',meaning:'edited'}];
    s.content=fmt(s.rows);
    s.missing=false;
    s.conflict=null;
    return {status};
  };
  assert.equal((await sync(opts)).unchanged,true);
  assert.equal(s.reads,2);
  assert.equal(s.puts,1);
});
test('newer export finishes before initial GET, including deletion',async()=>{
  const {state:s,opts}=fixture();
  s.beforeGet=()=>{s.rows=[];s.content=fmt([])};
  assert.equal((await sync(opts)).unchanged,true);
  assert.equal(s.puts,0);
});
test('four edits in ten seconds, then edit during export',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {state:s,opts}=fixture();
  const tasks=[];
  for(const ms of [0,4000,3000,3000]){
    t.mock.timers.tick(ms);
    tasks.push(auto(opts));
    await Promise.resolve();
    await Promise.resolve();
  }
  assert.equal(s.gets,0);
  t.mock.timers.tick(1000);
  await Promise.resolve();
  const last=auto(opts);
  await Promise.all(tasks);
  assert.equal(s.gets,1);
  assert.equal(s.puts,1);
  s.rows=[{word:'two'}];
  t.mock.timers.tick(11000);
  await last;
  assert.equal(s.puts,2);
  assert.equal(s.content,fmt(s.rows));
});