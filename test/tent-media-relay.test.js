"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {randomUUID,randomBytes,createHash}=require("node:crypto");
const sharp=require("sharp");
const {PGlite}=require("@electric-sql/pglite");
const {handler}=require("../api/_security/tent-media-handler");
const {createSessionCookie}=require("../api/_security/auth");

test("MI-01: private relay imports once under steward identity and never publishes automatically",async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  for(const file of ["20261128_tent_media_foundation","20261128_tent_media_objects","20261130_tent_media_relay"])await db.exec(readFileSync("db/migrations/"+file+".sql","utf8"));
  process.env.BUDAO_SESSION_SECRET=randomBytes(32).toString("hex");
  const api=handler(()=>({query:db.query.bind(db),connect:async()=>({query:db.query.bind(db),release(){}})}));
  const session=name=>createSessionCookie({id:name,username:name}).split(";")[0];
  const steward=session("tony"),leader=session("leader");
  async function call(cookie,body,query="",origin="https://test.invalid"){
    const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;},send(v){this.body=v;}};
    await api({method:body?"POST":"GET",url:"/api/tent-media"+query,headers:{cookie,origin,host:"test.invalid","content-type":"application/json"},body},res);
    return res;
  }
  const batch=randomUUID();
  await db.query("INSERT INTO tent_media_relay_batches(id,title,location,activity_date,expected_count) VALUES($1,'Fixture relay','Fixture','2026-05-23',2)",[batch]);
  const images=await Promise.all(["#e0cebe","#345c42"].map(background=>sharp({create:{width:130,height:180,channels:3,background}}).jpeg().toBuffer()));
  async function item(id,index,payload){
    await db.query("INSERT INTO tent_media_relay_items(batch_id,position,sha256,alt,caption,payload) VALUES($1,$2,$3,$4,$5,$6)",[id,index,createHash("sha256").update(payload).digest("hex"),"测试图 "+index,"测试说明 "+index,payload]);
  }
  await item(batch,0,images[0]);
  const action={action:"import_relay",batch,consent:true};
  assert.equal((await call("",null,"?relay=pending")).code,401);
  assert.equal((await call(leader,null,"?relay=pending")).code,403);
  assert.equal((await call(leader,action)).code,403);
  assert.equal((await call(steward,action,"","https://other.invalid")).code,403);
  assert.equal((await call(steward,{...action,consent:false})).code,400);
  assert.equal((await call(steward,action)).code,409);
  const pending=(await call(steward,null,"?relay=pending")).body.batches[0];
  assert.equal(pending.received,1);
  assert.equal(pending.payload,undefined);
  assert.equal(pending.sha256,undefined);
  await item(batch,1,images[1]);
  const imported=await call(steward,action);
  assert.equal(imported.code,200,JSON.stringify(imported.body));
  const album=imported.body;
  assert.equal(album.state,"draft");
  assert.equal(album.recovered,false);
  const again=await call(steward,action);
  assert.equal(again.body.id,album.id);
  assert.equal(again.body.revision,album.revision);
  assert.equal(again.body.recovered,true);
  const own=(await call(steward)).body.albums;
  assert.equal(own.length,1);
  assert.deepEqual(own[0].photos.map(p=>p.caption),["测试说明 0","测试说明 1"]);
  assert.ok(own[0].photos.every(p=>p.approved===false));
  assert.deepEqual((await call("",null,"?feed=published")).body.albums,[]);
  assert.equal((await call("",null,"?photo="+own[0].photos[0].id)).code,404);
  const invalid=randomUUID();
  await db.query("INSERT INTO tent_media_relay_batches(id,title,location,activity_date,expected_count) VALUES($1,'Bad fixture','Fixture','2026-05-23',2)",[invalid]);
  await item(invalid,0,images[0]);await item(invalid,1,Buffer.from("invalid image"));
  assert.equal((await call(steward,{...action,batch:invalid})).code,400);
  assert.equal((await call(steward)).body.albums.length,1);
  const {rows:[bad]}=await db.query("SELECT claimed_album_id FROM tent_media_relay_batches WHERE id=$1",[invalid]);
  assert.equal(bad.claimed_album_id,null);
  const expired=randomUUID();
  await db.query("INSERT INTO tent_media_relay_batches(id,title,location,activity_date,expected_count,expires_at) VALUES($1,'Expired','Fixture','2026-05-23',1,now()-interval '1 day')",[expired]);
  assert.equal((await call(steward,{...action,batch:expired})).code,410);
});
