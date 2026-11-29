'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),
 fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const source=read('pasture-preview/my-grass-v1.js');
const css=read('pasture-preview/my-grass-immersive-v04.css');
function rendered(){
 const begin=source.indexOf('function buildingFeatureButton(');
 const end=source.indexOf('async function commonsAvailable(){',begin);
 assert.ok(begin>0&&end>begin,'production future control implementation must exist');
 const context={PHASE1_PRIVATE_ONLY:true,escape:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;'),
  archivedReadingReady:()=>true};
 const funcs=vm.runInNewContext(
  source.slice(begin,end)+';({buttons:buildingFeatureButton,reading:publicationView,insight:insightPublicationView,backup:privateRecoveryPlaceholders})',
  context,{timeout:2500});
 return {funcs,context};
}
function buttons(html){
 return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(m=>({props:m[1],text:m[2]}));
}
test('unfinished reading publication controls remain visibly present, each disabled and marked 建设中',()=>{
 const {funcs}=rendered(),controls=buttons(funcs.reading());
 assert.deepEqual(controls.filter(b=>b.props.includes('data-building-feature')).map(b=>b.text.replace(/<[^>]*>/g,'').trim()),
 ['发表有声读经 建设中','仅发表经文位置 建设中','查看共读经卷 建设中']);
 for(const b of controls.filter(b=>b.props.includes('data-building-feature'))){
  assert.match(b.props,/\bdisabled\b/);assert.match(b.props,/aria-disabled="true"/);
  assert.doesNotMatch(b.props,/data-action|href=|onclick=/);
 }
 assert.ok(controls.find(b=>b.props.includes('data-action="keep-private"')&&!b.props.includes('disabled')),
  'working private-save entry must remain clickable');
});
test('unfinished anonymous sharing, withdrawal and identity-link buttons are preserved but inert',()=>{
 const {funcs}=rendered(),controls=buttons(funcs.insight());
 for(const label of ['匿名发表领受','撤回公开内容','真实同行互认'])
  assert.ok(controls.some(b=>b.text.includes(label)&&b.text.includes('建设中')));
 assert.equal(controls.length,3);
 assert.ok(controls.every(b=>/\bdisabled\b/.test(b.props)&&!/data-action=/.test(b.props)));
});
test('cross-device sync, recovery and backup import controls are visible without writes',()=>{
 const {funcs}=rendered(),controls=buttons(funcs.backup());
 assert.equal(controls.length,3);
 for(const label of ['跨设备同步','从云端恢复','从备份导入'])
  assert.ok(controls.some(b=>b.text.includes(label)&&b.text.includes('建设中')));
 assert.ok(controls.every(b=>/\bdisabled\b/.test(b.props)&&/aria-disabled="true"/.test(b.props)));
});
test('disabled controls are truly native-disabled, not merely aria-disabled or clickable messages',()=>{
 const {funcs}=rendered();
 const cases=[funcs.reading(),funcs.insight(),funcs.backup()];
 for(const html of cases)
  for(const b of buttons(html).filter(x=>x.props.includes('data-building-feature'))){
   assert.match(b.props,/\sdisabled(\s|$)/);
   assert.match(b.props,/title="[^"]*建设中"/);
   assert.doesNotMatch(b.props,/\bdata-action=/);
  }
 assert.match(source,/if\(b\?\.disabled\|\|b\?\.hasAttribute\('data-building-feature'\)\)return/);
 assert.match(source,/if\(PHASE1_PRIVATE_ONLY\)throw Error/,'server requests remain blocked');
 assert.match(css,/\.gs-building-feature/);
 assert.match(css,/cursor:not-allowed/);
});
test('future placeholder cannot be mistaken for a disabled, but already implemented control',()=>{
 const {funcs,context}=rendered();context.archivedReadingReady=()=>false;
 const buttonsBefore=buttons(funcs.reading());
 const keep=buttonsBefore.find(x=>x.props.includes('data-action="keep-private"'));
 assert.ok(keep&&keep.props.includes('disabled'),'private-save waits for archived source');
 assert.doesNotMatch(keep.text,/建设中/,'already implemented but temporarily ineligible is not called unfinished');
 for(const b of buttonsBefore.filter(x=>x.props.includes('data-building-feature')))
  assert.match(b.text,/建设中/);
});
