const {safeExample, normalizeGeneratedExample: check, buildExamplePrompt}=require('../api/_lib/xai');
const assert=require('node:assert/strict');
const test=require('node:test');
const word='speed bump / pothole';
const good=safeExample({word});
test('reviewed pair uses both terms naturally',()=>{
  assert.equal(check(good,word).target,'speed bump');
  assert.match(good.sentence,/pothole/);
  assert.doesNotMatch(good.translation,/\//);
});
test('reject literal lists and old frames',()=>{
  const bad='My neighbour keeps the speed bump / pothole in a small box.';
  assert.throws(()=>check({...good,sentence:bad},word));
  assert.throws(()=>check({...good,sentence:bad.replace(word,'pothole')},'pothole'));
  assert.throws(()=>check({...good,translation:'Gờ giảm tốc / ổ gà'},word));
});
test('accept one alternative and highlight the term used',()=>{
  assert.equal(check({sentence:'We hit a pothole on the way home.',translation:'Trên đường về, chúng tôi cán phải ổ gà.'},word).target,'pothole');
  assert.match(buildExamplePrompt({word,meaning:'gờ giảm tốc / ổ gà'}),/separate terms/);
});
test('unknown fallback leaves example blank',()=>{
  assert.deepEqual(safeExample({word:'patience'}),{sentence:'',translation:'',target:''});
});
test('reject substring matches and keep 24/7 intact',()=>{
  assert.throws(()=>check({...good,sentence:'I took the train home.'},'rain'));
  assert.equal(check({...good,sentence:'This store is open 24/7.'},'24/7').target,'24/7');
});
const {reserveExample,createAiChain}=require('../api/_lib/xai');
test('different terms, same frame or minor substitutions',()=>{
  const used=new Set();
  reserveExample(used,{sentence:'We hit a pothole on the way home.',target:'pothole'},true);
  assert.equal(reserveExample(used,{sentence:'They hit a speed bump on the way home!',target:'speed bump'}),false);
  assert.equal(reserveExample(used,{sentence:'Slow down before the next speed bump.',target:'speed bump'}),true);
  assert.equal(reserveExample(used,{sentence:'Slow down before the next speed bump.',target:'slow down'}),false);
});
test('parallel workers retry repeated frames and stop after three attempts',async t=>{
  const prompts=[];
  let stuck=false;
  t.mock.method(globalThis,'fetch',async (_,request)=>{
    const prompt=JSON.parse(request.body).messages[0].content;
    prompts.push(prompt);
    const word=prompt.match(/^Word: (.+)$/m)[1];
    const sentence=!stuck && prompt.includes('Rejected for repeating')
      ? 'Watch out for that '+word+'!'
      : 'We hit a '+word+' on the way home.';
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({sentence,translation:'Ví dụ thử nghiệm.'})}}]})};
  });
  const chain=createAiChain([{baseUrl:'https://example.com/v1',model:'mock',apiKey:'mock'}]);
  const used=new Set();
  const results=await Promise.all(['pothole','speed bump'].map(word=>chain.generate({word},{used})));
  assert.equal(prompts.length,3);
  assert.equal(results.filter(r=>r.sentence.startsWith('Watch')).length,1);
  stuck=true;
  await assert.rejects(chain.generate({word:'barrier'},{used}),/Repeated example/);
  assert.equal(prompts.length,6);
  assert.equal(used.size,2);
});