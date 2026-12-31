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