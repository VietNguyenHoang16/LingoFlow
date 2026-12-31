const {safeExample, normalizeGeneratedExample: check, buildExamplePrompt}=require('../api/_lib/xai');
const assert=require('node:assert/strict');
const test=require('node:test');
const word='speed bump / pothole';
const good=safeExample({word});
test('reviewed alternatives have two paired lines',()=>{
  assert.equal(good.target, word);
  assert.deepEqual(good.sentence.split('\n').map(line =>
    line.includes('speed bump') ? 'speed bump' : 'pothole'), ['speed bump', 'pothole']);
  assert.equal(good.translation.split('\n').length, 2);
  assert.doesNotMatch(good.translation,/\//);
});
test('reject literal lists and old frames',()=>{
  const bad='My neighbour keeps the speed bump / pothole in a small box.';
  assert.throws(()=>check({...good,sentence:bad},word));
  assert.throws(()=>check({...good,sentence:bad.replace(word,'pothole')},'pothole'));
  assert.throws(()=>check({...good,translation:'Gờ giảm tốc / ổ gà'},word));
});
test('requires one example for each alternative in term order',()=>{
  const second = {sentence:'We hit a pothole on the way home.',translation:'Trên đường về, chúng tôi cán phải ổ gà.'};
  const first = {sentence:'Slow down before the next speed bump.',translation:'Hãy giảm tốc trước gờ giảm tốc tiếp theo.'};
  assert.throws(()=>check(second,word));
  assert.throws(()=>check({examples:[second, first]},word));
  assert.deepEqual(check({examples:[first, second]},word), {
    sentence: `${first.sentence}\n${second.sentence}`,
    translation: `${first.translation}\n${second.translation}`,
    target: word,
  });
  assert.match(buildExamplePrompt({word,meaning:'gờ giảm tốc / ổ gà'}),/one example for each/i);
});
test('unknown fallback leaves example blank',()=>{
  assert.deepEqual(safeExample({word:'patience'}),{sentence:'',translation:'',target:''});
});
test('reject substring matches and keep 24/7 intact',()=>{
  assert.throws(()=>check({...good,sentence:'I took the train home.'},'rain'));
  assert.equal(check({...good,sentence:'This store is open 24/7.'},'24/7').target,'24/7');
});
test('accepts three alternatives and preserves an embedded numeric slash', () => {
  const examples = [
    {sentence: 'That corner shop is open 24/7.', translation: 'Tiệm ở góc đường mở cửa suốt ngày đêm.'},
    {sentence: 'We close early on Fridays.', translation: 'Chúng tôi đóng cửa sớm vào thứ Sáu.'},
    {sentence: 'The bakery opens late on Sundays.', translation: 'Tiệm bánh mở muộn vào Chủ nhật.'},
  ];
  const word = '24/7 / close early / open late';
  assert.equal(check({examples}, word).sentence.split('\n').length, 3);
  assert.throws(() => check({examples: examples.slice(0, 2)}, word), /count/);
});
const {reserveExample,createAiChain}=require('../api/_lib/xai');
test('generates both active and passive forms with one provider request', async t => {
  const word = 'hold someone up / get held up';
  const examples = [
    {sentence: 'Sorry I held you up at the door.', translation: 'Xin lỗi vì đã làm bạn chậm lại ở cửa.'},
    {sentence: 'We got held up in traffic this morning.', translation: 'Sáng nay chúng tôi bị kẹt xe.'},
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({choices: [{message: {content: JSON.stringify({examples})}}]}),
  }));
  const chain = createAiChain([{baseUrl:'https://example.com/v1',model:'mock',apiKey:'mock'}]);
  const used = new Set();
  const result = await chain.generate({word}, {used});
  assert.equal(result.sentence, examples.map(example => example.sentence).join('\n'));
  assert.equal(result.target, word);
  assert.equal(used.size, 2);
  assert.equal(fetch.mock.callCount(), 1);
});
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
