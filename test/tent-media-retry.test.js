"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {upload}=require("../tent-media-retry");
const body={album:"a",revision:5,sha256:"x",alt:"山脊",data:"same"};
const response=(revision=6)=>({id:"a",state:"draft",revision});
const receipt=(revision=5,asset=null,alt=null)=>({...response(revision),asset,alt});
const failure=(reason,status)=>Object.assign(Error(reason),{reason,status});
test("lost response with matching saved receipt does not upload twice",async()=>{
  let calls=0;
  const r=await upload(async()=>{calls++;throw Error("network");},async(id,hash)=>{
    assert.equal(id,body.album);assert.equal(hash,body.sha256);
    return receipt(6,"photo","山脊");
  },body);
  assert.equal(calls,1);assert.equal(r.recovered,true);assert.equal(r.revision,6);
});
test("negative receipt allows one exact retry",async()=>{
  let calls=0;
  const r=await upload(async p=>{assert.deepEqual(p,body);if(++calls===1)throw Error("network");return response();},async()=>receipt(),body);
  assert.equal(calls,2);assert.equal(r.recovered,false);
});
test("duplicate with matching caption may resume",async()=>{
  const r=await upload(async()=>{throw failure("duplicate_photo",409);},async()=>receipt(5,"photo","山脊"),body);
  assert.equal(r.recovered,true);assert.equal(r.revision,5);
});
test("unexpected revision, missing asset after conflict, or changed caption stops",async()=>{
  for(const state of [receipt(7,"photo","山脊"),receipt(6),receipt(6,"photo","别的说明")]) {
    let calls=0;
    await assert.rejects(upload(async()=>{calls++;throw failure("revision_conflict",409);},async()=>state,body));
    assert.equal(calls,1);
  }
});
test("auth, quota and invalid input failures never retry",async()=>{
  for(const status of [400,401,403,429]) {
    let calls=0,checks=0;
    await assert.rejects(upload(async()=>{calls++;throw failure("denied",status);},async()=>{checks++;return receipt();},body));
    assert.equal(calls,1);assert.equal(checks,0);
  }
});
test("no receipt or persistent outage stops rather than blind retry",async()=>{
  let calls=0;
  await assert.rejects(upload(async()=>{calls++;throw Error("network");},async()=>{throw Error("receipt unavailable");},body));
  assert.equal(calls,1);
  calls=0;
  await assert.rejects(upload(async()=>{calls++;throw Error("network");},async()=>receipt(),body));
  assert.equal(calls,2);
});
