"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {verify,verificationMode} = require("../tent-media-verify");
const albumId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ids = ["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","cccccccc-cccc-cccc-cccc-cccccccccccc"];
const feed = () => ({albums:[{id:albumId,published:true,photos:ids.map(id=>({id,approved:true,src:"/api/tent-media?photo="+id}))}]});
function fake({data=feed(),status=200,mime="image/webp",bad=false,credentials="omit"}={}) {
  const calls=[];
  const fetcher=async (url,options)=>{
    calls.push(url);
    assert.equal(options.credentials,credentials);
    assert.equal(options.cache,"no-store");
    assert.equal(options.redirect,"error");
    if(url.endsWith("feed=published")) return {ok:true,json:async()=>data};
    const bytes=Buffer.alloc(16);
    bytes.write("RIFF",0); bytes.writeUInt32LE(bad?99:8,4); bytes.write("WEBP",8);
    return {ok:status===200,status,headers:new Headers({"Content-Type":mime}),arrayBuffer:async()=>Uint8Array.from(bytes).buffer};
  };
  return {calls,fetcher};
}
test("MI-06 verifies exact public album manifest and every image without cookies",async()=>{
  const {calls,fetcher}=fake();
  assert.deepEqual(await verify(fetcher,albumId,ids),{id:albumId,verified:2});
  assert.deepEqual(calls,["/api/tent-media?feed=published",...ids.map(id=>"/api/tent-media?photo="+id)]);
});
test("MI-06 rejects absent album, missing photo, extra photo, wrong sequence and forged URL",async()=>{
  const wrong=feed(); wrong.albums[0].photos.reverse();
  const missing=feed(); missing.albums[0].photos.pop();
  const extra=feed(); extra.albums[0].photos.push({...extra.albums[0].photos[0]});
  const external=feed(); external.albums[0].photos[0].src="https://example.invalid/p.webp";
  for (const data of [{albums:[]},wrong,missing,extra,external]) {
    const {calls,fetcher}=fake({data});
    await assert.rejects(verify(fetcher,albumId,ids));
    assert.equal(calls.length,1);
  }
});
test("MI-06 rejects unavailable, non-WebP or truncated public photos",async()=>{
  for(const options of [{status:404},{mime:"text/html"},{bad:true}]) {
    await assert.rejects(verify(fake(options).fetcher,albumId,ids));
  }
});
test("MI-06 refuses an empty, duplicate or invalid expected manifest",async()=>{
  const {calls,fetcher}=fake();
  for(const list of [[],[ids[0],ids[0]],["wrong"]]) await assert.rejects(verify(fetcher,albumId,list));
  assert.equal(calls.length,0);
});

test("MI-06 permits preview cookies only on the exact protected BUDAO project hostname",async()=>{
  assert.equal(verificationMode("budao-fmyye5d5b-tony-kao-s-projects.vercel.app"),"protected-preview");
  for(const host of ["budao.org","www.budao.org","budao.vercel.app","another.vercel.app","budao-test-tony-kao-s-projects.vercel.app.evil.invalid",""]) assert.equal(verificationMode(host),"anonymous");
  const {calls,fetcher}=fake({credentials:"same-origin"});
  assert.deepEqual(await verify(fetcher,albumId,ids,"protected-preview"),{id:albumId,verified:2});
  assert.deepEqual(calls,["/api/tent-media?feed=published",...ids.map(id=>"/api/tent-media?photo="+id)]);
  await assert.rejects(verify(fake().fetcher,albumId,ids,"unknown"),/核验模式无效/);
});
test("MI-06 reports exact stage on network failure without silent credential fallback",async()=>{
  let calls=0;
  await assert.rejects(verify(async(url,options)=>{calls++;assert.equal(options.credentials,"omit");throw new TypeError("Failed to fetch");},albumId,ids),/公开相册清单网络请求失败（匿名访问）/);
  assert.equal(calls,1);
  const {fetcher}=fake({credentials:"same-origin"});
  await assert.rejects(verify(async(url,options)=>{if(url.includes("photo="))throw new TypeError("Failed to fetch");return fetcher(url,options);},albumId,ids,"protected-preview"),/公开照片网络请求失败（受保护预览环境）/);
});
