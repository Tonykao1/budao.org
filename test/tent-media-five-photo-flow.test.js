"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {createHash,randomBytes}=require("node:crypto");
const sharp=require("sharp");
const {PGlite}=require("@electric-sql/pglite");
const {handler}=require("../api/_security/tent-media-handler");
const {createSessionCookie}=require("../api/_security/auth");
const {upload}=require("../tent-media-retry");
const {verify}=require("../tent-media-verify");

test("MI-02/04/05/06: five ordered synthetic photographs, lost acknowledgement, review, anonymous publication and withdrawal",async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  for(const kind of ["foundation","objects"]) await db.exec(readFileSync("db/migrations/20261128_tent_media_"+kind+".sql","utf8"));
  process.env.BUDAO_SESSION_SECRET=randomBytes(32).toString("hex");
  const api=handler(()=>({query:db.query.bind(db),connect:async()=>({query:db.query.bind(db),release(){}})}));
  const cookie=name=>createSessionCookie({id:name,username:name}).split(";")[0];
  const owner=cookie("fixture-leader"),steward=cookie("tony"),other=cookie("fixture-other");
  async function call(session,body,query="") {
    const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;},send(v){this.body=v;}};
    await api({method:body?"POST":"GET",url:"/api/tent-media"+query,headers:{cookie:session,origin:"https://test.invalid",host:"test.invalid","content-type":"application/json"},body},res);
    return res;
  }
  async function checked(session,body,query="") {
    const r=await call(session,body,query);
    if(r.code!==200) throw Object.assign(Error(r.body.reason),{status:r.code,reason:r.body.reason});
    return r.body;
  }
  const created=await checked(owner,{action:"create",title:"Synthetic five photo fixture",location:"Fixture only",date:"2026-01-02"});
  let revision=created.revision;
  const id=created.id,ids=[],expected=[];
  const fixtures=[
    {w:1152,h:2048,background:"#355c35",format:"jpeg",orientation:"竖幅"},
    {w:2048,h:1152,background:"#8cb9de",format:"png",orientation:"横幅"},
    {w:1152,h:2048,background:"#ebd1ad",format:"webp",orientation:"竖幅"},
    {w:2048,h:1152,background:"#3c3e50",format:"jpeg",orientation:"横幅"},
    {w:1152,h:2048,background:"#e9ebdf",format:"jpeg",orientation:"竖幅"}
  ];
  for(const [index,f] of fixtures.entries()){
    const input=await sharp({create:{width:f.w,height:f.h,channels:3,background:f.background}}).withMetadata({orientation:1}).toFormat(f.format).toBuffer();
    const sha=createHash("sha256").update(input).digest("hex");
    const alt="合成测试影像 "+(index+1),caption="测试图注 "+(index+1);
    const body={action:"upload",album:id,revision,data:input.toString("base64"),sha256:sha,alt,caption,consent:true};
    let requests=0;
    const result=await upload(async payload=>{
      requests++;
      const saved=await checked(owner,payload);
      if(index===2) throw Error("synthetic lost acknowledgement after commit");
      return saved;
    },(album,hash)=>checked(owner,null,"?album="+album+"&receipt="+hash),body);
    assert.equal(requests,1);
    assert.equal(result.recovered,index===2);
    assert.equal(result.revision,revision+1);
    revision=result.revision;
    const receipt=await checked(owner,null,"?album="+id+"&receipt="+sha);
    ids.push(receipt.asset);expected.push({alt,caption,sha,...f});
    assert.equal(receipt.caption,caption);
    assert.equal((await call(other,null,"?preview="+receipt.asset)).code,404);
    assert.equal((await call("",null,"?photo="+receipt.asset)).code,404);
  }
  assert.equal(new Set(ids).size,5);
  assert.deepEqual((await checked("",null,"?feed=published")).albums,[]);
  const draft=(await checked(owner)).albums.find(a=>a.id===id);
  assert.deepEqual(draft.photos.map(p=>p.id),ids);
  const {rows}=await db.query("SELECT a.id,a.sha256,o.master,o.display FROM tent_media_assets a JOIN tent_media_objects o ON a.id=o.asset_id WHERE a.album_id=$1 ORDER BY a.position",[id]);
  assert.equal(rows.length,5);
  for(const [i,row] of rows.entries()){
    const master=Buffer.from(row.master),display=Buffer.from(row.display);
    assert.equal(row.sha256,expected[i].sha);
    assert.notDeepEqual(master,display);
    for(const bytes of [master,display]){
      const meta=await sharp(bytes).metadata();
      assert.equal(meta.format,"webp");
      assert.equal(meta.width,expected[i].w);
      assert.equal(meta.height,expected[i].h);
      assert.equal(meta.exif,undefined);
      assert.equal(meta.xmp,undefined);
      assert.equal(meta.icc,undefined);
      assert.ok(bytes.length<=2*1024*1024);
    }
  }
  const act=(session,action)=>checked(session,{action,album:id,revision});
  revision=(await act(owner,"submit")).revision;
  assert.equal((await call(owner,{action:"approve_all",album:id,revision})).code,403);
  revision=(await act(steward,"approve_all")).revision;
  assert.deepEqual((await checked("",null,"?feed=published")).albums,[]);
  revision=(await act(steward,"publish")).revision;
  const visitorFetch=async (url,options)=>{
    assert.equal(options.credentials,"omit");
    const r=await call("",null,new URL(url,"https://test.invalid").search);
    return {ok:r.code===200,status:r.code,headers:new Headers(r.headers),json:async()=>r.body,arrayBuffer:async()=>Uint8Array.from(r.body).buffer};
  };
  assert.deepEqual(await verify(visitorFetch,id,ids),{id,verified:5});
  const feed=(await checked("",null,"?feed=published")).albums[0];
  assert.deepEqual(feed.photos.map(p=>p.caption),expected.map(f=>f.caption));
  assert.deepEqual(feed.photos.map(p=>p.alt),expected.map(f=>f.alt));
  assert.ok(feed.photos.every(p=>p.frameMode==="uncropped"));
  assert.equal(feed.owner_id,undefined);
  assert.ok(feed.photos.every(p=>p.sha256===undefined&&p.approved===true));
  const extra=await checked(steward,{action:"create",title:"Synthetic five photo fixture【增补】",location:"Fixture only",date:"2026-01-02"});
  const bytes=await sharp({create:{width:160,height:100,channels:3,background:"#c53e22"}}).jpeg().toBuffer();
  async function step(action,params={}) {
    const result=await checked(steward,{action,album:extra.id,revision:extra.revision,...params});
    extra.revision=result.revision;
  }
  await step("upload",{consent:true,caption:"New photo",data:bytes.toString("base64"),sha256:createHash("sha256").update(bytes).digest("hex")});
  const next=(await checked(steward)).albums.find(a=>a.id===extra.id).photos[0];
  await step("submit");
  const merge=()=>({action:"append_approved",album:extra.id,revision:extra.revision,target:id,targetRevision:revision});
  assert.equal((await call(steward,merge())).code,403);
  await step("approve_all");
  assert.equal((await call(steward,{...merge(),action:"publish"})).code,403);
  assert.equal((await call(owner,merge())).code,404);
  assert.equal((await call(steward,{...merge(),targetRevision:revision-1})).code,409);
  assert.equal((await call("",null,"?photo="+next.id)).code,404);
  assert.deepEqual((await checked("",null,"?feed=published")).albums,[feed]);
  await step("return_supplement");
  assert.equal((await call(steward,merge())).code,403);
  await step("submit");
  await step("approve_all");
  const request=merge();
  revision=(await checked(steward,request)).revision;
  assert.equal((await call(steward,request)).code,409);
  const after=(await checked("",null,"?feed=published")).albums;
  assert.equal(after.length,1);
  assert.equal(after[0].publishedOn,feed.publishedOn);
  assert.deepEqual(after[0].photos.slice(0,5),feed.photos);
  assert.equal(after[0].photos[5].caption,"New photo");
  ids.push(next.id);
  assert.deepEqual(await verify(visitorFetch,id,ids),{id,verified:6});
  revision=(await act(steward,"withdraw")).revision;
  assert.deepEqual((await checked("",null,"?feed=published")).albums,[]);
  await assert.rejects(verify(visitorFetch,id,ids));
  for(const photoId of ids) assert.equal((await call("",null,"?photo="+photoId)).code,404);
});
