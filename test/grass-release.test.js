const test=require('node:test'),assert=require('node:assert/strict');
const release=require('../api/_security/grass-release');
const u={id:'fixture',sheep:{}},card={status:'ACTIVATED'};
test('local features require resident sheep and activation',()=>{
 for(const [user,c] of [[null,card],[{id:'fixture'},card],[u,null],[u,{status:'REVOKED'}]])assert.ok(Object.values(release(user,c,{})).every(v=>v==='hidden'));
});
test('no cloud, publishing or ESV flags',()=>{
 const flags=release(u,card,{});
 assert.deepEqual(Object.keys(flags),['workspace','recording','playback','reflection','sharing','backup','restore']);
 assert.ok(Object.values(flags).every(v=>v==='open'));
});
test('hidden, paused and invalid modes are isolated',()=>{
 const f=release(u,card,{GRASS_BACKUP:'paused',GRASS_PLAYBACK:'hidden',GRASS_SHARING:'unknown'});
 assert.deepEqual([f.backup,f.playback,f.sharing,f.recording],['paused','hidden','hidden','open']);
});
test('test cohort is explicit and private',()=>{
 const env={GRASS_WORKSPACE:'test',GRASS_TESTERS:'fixture, other'};
 assert.equal(release(u,card,env).workspace,'open');
 assert.equal(release({...u,id:'fixture2'},card,env).workspace,'hidden');
 assert.ok(!JSON.stringify(release(u,card,env)).includes('fixture'));
});
