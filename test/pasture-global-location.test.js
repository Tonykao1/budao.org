const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const loc=require('../pasture-location');
const track=require('../pasture-sun-moon-track');
const sky=require('../pasture-sky-engine');
const now=Date.UTC(2026,11,2,2,12);
test('same UTC instant resolves California and Beijing separately without GPS',()=>{
 const ca=loc.choose(null,null,'America/Los_Angeles',now),bj=loc.choose(null,null,'Asia/Shanghai',now);
 assert.equal(ca.longitude,-118.2437);assert.equal(bj.longitude,116.4074);
 assert.equal(ca.source,'timezone');assert.equal(bj.source,'timezone');
 // Fixed illustrative local sunrise/sunset fixtures converted to UTC.
 const caTrack=track.segmentAt(now,{sunriseToday:Date.UTC(2026,11,1,14,40),sunsetToday:Date.UTC(2026,11,2,0,44),sunriseTomorrow:Date.UTC(2026,11,2,14,41)});
 const bjTrack=track.segmentAt(now,{sunriseToday:Date.UTC(2026,11,1,23,18),sunsetToday:Date.UTC(2026,11,2,8,50)});
 assert.equal(caTrack,null);assert.equal(bjTrack.body,'sun');
 // The Moon is below the horizon in California, yet up in the Beijing daylight.
 const at=place=>sky.computeSkyState({...place,timeMs:now});
 assert.ok(at(ca).moon.upperLimbDeg<0);
 assert.equal(sky.projectMoon(at(ca),480,92),null);
 assert.ok(at(bj).moon.upperLimbDeg>0);
 assert.ok(sky.projectMoon(at(bj),480,92));
});
test('actual device overrides timezone, stale and foreign-zone cache cannot override region',()=>{
 const saved={latitude:39.9,longitude:116.4,deviceZone:'Asia/Shanghai',savedAt:now-100};
 assert.equal(loc.choose({latitude:34,longitude:-119},saved,'Asia/Shanghai',now).source,'device');
 assert.equal(loc.choose(null,saved,'America/Los_Angeles',now).longitude,-118.2437);
 assert.equal(loc.choose(null,saved,'Asia/Shanghai',now).source,'saved');
 assert.equal(loc.choose(null,{...saved,savedAt:now-86400001},'Asia/Shanghai',now).source,'timezone');
 assert.equal(loc.choose(null,{latitude:39.9,longitude:116.4,savedAt:now},'America/Los_Angeles',now).source,'timezone');
 assert.equal(loc.choose(null,null,'UTC',now),null);
 assert.equal(loc.valid({latitude:null,longitude:null}),false);
});
test('both layouts use shared policy and no hardcoded Beijing weather fallback',()=>{
 for(const file of ['tonglu-core.html','tonglu-pasture-portrait.html']){
  const html=fs.readFileSync(require('node:path').join(__dirname,'..',file),'utf8');
  assert.match(html,/pasture-location\.js\?v=20261202solar1/);
  assert.match(html,/locationPolicy\.choose\(device,readSavedLocation\(\),zone\)/);
  assert.doesNotMatch(html,/weatherAt\(39\.9042,116\.4074/);
  assert.doesNotMatch(html,/ipwho\.is/);
 }
});
