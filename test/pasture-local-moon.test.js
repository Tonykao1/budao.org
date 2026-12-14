const test = require('node:test');
const assert = require('node:assert/strict');
const sky = require('../pasture-sky-engine.js');

const beijing = {latitude:39.9042,longitude:116.4074};
const local = (day,hour,minute=0) => Date.UTC(2026,11,day,hour-8,minute);
const at = (day,hour,minute=0,place=beijing) =>
  sky.computeSkyState({...place,timeMs:local(day,hour,minute)});
const near = (value,target,tolerance) =>
  assert.ok(Math.abs(value-target)<=tolerance,`${value} differs from ${target}`);

// Rounded reference values from timeanddate.com/moon/china/beijing, Dec 2026.
test('Beijing waxing crescent, illuminated area and observer-relative tilt',()=>{
  const {moon}=at(14,18);
  near(moon.illumination,.238,.001);
  near(moon.altitudeDeg,29.3,.15);
  near(moon.azimuthDeg,210,.5);
  near(Math.atan2(moon.lightY,moon.lightX)*180/Math.PI,41,1);
  assert.ok(moon.phase>0&&moon.phase<.25);
  const sydney=at(14,18,0,{latitude:-33.8688,longitude:151.2093}).moon;
  near(sydney.illumination,moon.illumination,1e-8);
  assert.ok(sydney.lightX<0&&moon.lightX>0);
  assert.ok(at(9,8,51).moon.illumination<.005);
  assert.ok(at(24,9,28).moon.illumination>.995);
});

test('upper limb sets the horizon, and the Jerusalem field of view limits screen entry',()=>{
  assert.ok(at(14,10,58).moon.upperLimbDeg<0);
  assert.ok(at(14,10,59).moon.upperLimbDeg>0);
  assert.ok(at(14,17,24).moon.altitudeDeg>30);
  for(const [width,height] of [[480,92],[300,165]]){
    const project=(h,m)=>sky.projectMoon(at(14,h,m),width,height);
    assert.equal(project(17,24),null);
    const entry=project(17,26),evening=project(18),later=project(20),setting=project(21,31);
    assert.ok(entry.x<1&&entry.x<evening.x&&evening.x<later.x);
    assert.ok(evening.y<later.y&&later.y<setting.y);
    assert.ok(setting.y>height&&setting.y-setting.radiusPx<height);
    assert.equal(project(21,32),null);
    assert.equal(project(22),null);
  }
});

test('the Moon stays across local midnight until its actual set',()=>{
  const before=sky.projectMoon(at(17,23,59),480,92);
  const after=sky.projectMoon(at(18,0,1),480,92);
  near(before.x,after.x,2);
  near(before.y,after.y,1);
  assert.ok(at(18,0,38).moon.upperLimbDeg>0);
  assert.ok(at(18,0,39).moon.upperLimbDeg<0);
});

test('no weather response still permits a local solar day and sky without guessing a location',()=>{
  const time=local(14,18);
  const env=sky.localEnvironment({...beijing,source:'device'},'Asia/Shanghai',time);
  near(env.astronomy.sunriseToday,local(14,7,27),60000);
  near(env.astronomy.sunsetToday,local(14,16,49),60000);
  assert.equal(env.source,'device');
  assert.ok(sky.projectMoon(sky.computeSkyState({...env.location,timeMs:time}),480,92));
  assert.equal(sky.localEnvironment({},'UTC',time),null);
  assert.equal(sky.computeSkyState({timeMs:time,latitude:null,longitude:null}),null);
  assert.equal(sky.projectMoon(null,480,92),null);
});

test('polar day and night do not invent rise times or NaN Moon positions',()=>{
  const place={latitude:78.22,longitude:15.65};
  for(const t of [Date.UTC(2026,5,21,12),Date.UTC(2026,11,21,12)]){
    const env=sky.localEnvironment(place,'Arctic/Longyearbyen',t);
    assert.equal(env.astronomy.sunriseToday,null);
    const s=sky.computeSkyState({...place,timeMs:t});
    assert.ok(Number.isFinite(s.moon.upperLimbDeg));
    assert.ok(Number.isFinite(s.moon.azimuthDeg));
  }
});
