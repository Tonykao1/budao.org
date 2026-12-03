'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {decrypt,makeHandler,enabled}=require('../api/_security/pasture-steward')._test;
const domain=require('../api/_security/pasture-auth-domain');
const env={VERCEL_ENV:'production',PASTURE_STEWARD_ENABLED:'1',PASTURE_STEWARD_REVEAL_ENABLED:'1',PASTURE_SESSION_SECRET:'synthetic-test-key-'.repeat(4)};
const operator={id:'steward-test',username:'tony',role:'publisher'},id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const email='synthetic@example.test',enc=domain.encryptEmail(email,env);
const row={email_ciphertext:enc.emailCiphertext,email_nonce:enc.emailNonce,email_tag:enc.emailTag,email_masked:domain.maskEmail(email),email_hash:domain.emailHash(email,env)};
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(body){this.body=body;return this}}}
const get={method:'GET',url:'/api/pasture-auth?steward=1&page=1',headers:{}};
const post={method:'POST',url:'/api/pasture-auth?steward=1',headers:{'content-type':'application/json',origin:'https://budao.org',host:'budao.org'},body:{action:'revealEmail',userId:id,password:'test-password',purpose:'account_support'}};
function fixture(overrides={}){
 const calls=[];
 const handler=makeHandler({env,auth:()=>operator,verify:()=>operator,rate:()=>true,durableRate:async()=>true,db:()=>async(sql,params)=>{
  calls.push({sql,params});
  if(sql.startsWith('SELECT count'))return [{total:1,active:1,today:1,recent:1,sheep:0,cards:0}];
  if(sql.startsWith('SELECT u.id'))return [{id,emailMasked:row.email_masked,status:'ACTIVE',hasSheep:false,cardActivated:false}];
  if(sql.startsWith('SELECT email_ciphertext'))return [row];
  if(sql.startsWith('INSERT INTO'))return [];
  throw Error('unexpected query');
 },...overrides});
 return {calls,handler};
}
test('encrypted email roundtrip; tampered and mismatched identity rejected',()=>{
 assert.equal(decrypt(row,env),email);
 assert.throws(()=>decrypt({...row,email_tag:Buffer.alloc(16).toString('base64url')},env));
 assert.throws(()=>decrypt({...row,email_hash:'wrong'},env));
});
test('production is explicitly gated, including preview',()=>{
 assert.equal(enabled({VERCEL_ENV:'production'}),false);
 assert.equal(enabled({...env,VERCEL_ENV:'preview'}),false);
 assert.equal(enabled(env),true);
});
test('anonymous and ordinary leader denied before database access',async()=>{
 for(const identity of [null,{id:'leader',username:'leo',role:'publisher'}]){
  const {handler,calls}=fixture({auth:()=>identity});const r=response();
  await handler(get,r);assert.equal(r.code,403);assert.equal(calls.length,0);
 }
});
test('masked list, no secret data and no cache',async()=>{
 const {handler,calls}=fixture();const r=response();await handler(get,r);
 assert.equal(r.code,200);assert.equal(r.headers['Cache-Control'],'no-store');
 assert.equal(r.body.residents[0].emailMasked,row.email_masked);
 assert.ok(!JSON.stringify(r.body).includes(email));assert.ok(calls.every(x=>!x.sql.includes('email_ciphertext')));
});
test('invalid page cannot reach database',async()=>{
 const {handler,calls}=fixture();const r=response();await handler({...get,url:'/api/pasture-auth?steward=1&page=-1'},r);
 assert.equal(r.code,400);assert.equal(calls.length,0);
});
test('reveal blocked without feature switch, valid origin, or reauthentication',async()=>{
 for(const [overrides,request,code] of [[{env:{...env,PASTURE_STEWARD_REVEAL_ENABLED:'0'}},post,503],[{}, {...post,headers:{...post.headers,origin:'https://other.test'}},403],[{verify:()=>null},post,401],[{rate:()=>false},post,429]]){
  const {handler,calls}=fixture(overrides);const r=response();await handler(request,r);
  assert.equal(r.code,code);assert.equal(calls.length,0);assert.ok(!r.body.email);
 }
});
test('single email returned only after successful audit, never logged in SQL parameters',async()=>{
 const {handler,calls}=fixture();const r=response();await handler(post,r);
 assert.equal(r.code,200);assert.equal(r.body.email,email);
 assert.equal(calls.length,2);assert.match(calls[1].sql,/INSERT INTO pasture_steward_audit/);
 assert.deepEqual(calls[1].params,[operator.id,id,'account_support']);
});
test('audit failure fails closed',async()=>{
 const {handler}=fixture({db:()=>async(sql)=>{if(sql.startsWith('SELECT'))return [row];throw Error('audit failed')}});
 const r=response();await handler(post,r);assert.equal(r.code,503);assert.ok(!r.body.email);
});

test('durable limit blocks before password check and disclosure',async()=>{
 for(const durableRate of [async()=>false,async()=>{throw Error('database down')}]){
  let verified=false;const {handler,calls}=fixture({durableRate,verify:()=>{verified=true;return operator}});
  const r=response();await handler(post,r);
  assert.ok([429,503].includes(r.code));assert.equal(verified,false);assert.equal(calls.length,0);assert.ok(!r.body.email);
 }
});
test('audit view returns only authorized metadata and never queries email',async()=>{
 const events=Array.from({length:51},(_,i)=>({id:String(i),operatorId:operator.id,residentId:id,purpose:'account_support',action:'REVEAL_EMAIL'}));
 let seen;const {handler}=fixture({db:()=>async(sql,params)=>{seen={sql,params};return events}});
 const r=response();await handler({...get,url:'/api/pasture-auth?steward=1&view=audit&page=2'},r);
 assert.equal(r.code,200);assert.equal(r.body.events.length,50);assert.equal(r.body.hasNext,true);
 assert.deepEqual(seen.params,[50]);assert.doesNotMatch(seen.sql,/email|password|ciphertext/i);
});
test('subscriber view is off by default, projects masked email and requires current explicit consent',async()=>{
 let seen;const db=()=>async(sql,params)=>{seen={sql,params};return [{emailMasked:row.email_masked}]};
 const req={...get,url:'/api/pasture-auth?steward=1&view=subscribers&page=1'};
 let r=response();await fixture({db}).handler(req,r);assert.equal(r.code,503);assert.equal(seen,undefined);
 r=response();await fixture({db,env:{...env,PASTURE_MAIL_CONSENT_ENABLED:'1'}}).handler(req,r);
 assert.equal(r.code,200);assert.match(seen.sql,/p\.subscribed AND p\.consent_version='pasture-letter-v1' AND u\.status='ACTIVE'/);
 assert.doesNotMatch(seen.sql,/email_ciphertext|email_hash/);assert.equal(r.body.subscribers[0].emailMasked,row.email_masked);
});
test('persistent limit uses a single atomic reservation query',async()=>{
 const {reserve,SQL}=require('../api/_security/pasture-steward-rate');
 assert.match(SQL,/ON CONFLICT\(operator_id\) DO UPDATE/);assert.match(SQL,/attempts<5 RETURNING attempts/);
 assert.equal(await reserve(async(sql,params)=>{assert.deepEqual(params,[operator.id]);return [{attempts:1}]},operator.id),true);
 assert.equal(await reserve(async()=>[],operator.id),false);
});

test('welcome ledger returns only masked data and is denied to non-stewards',async()=>{
 const req={...get,url:'/api/pasture-auth?steward=1&view=letters&page=1'},calls=[];
 const db=()=>async(sql,params)=>{calls.push(sql);return sql.startsWith('SELECT count')?[{total:1,accepted:1,delivered:0}]:[{emailMasked:row.email_masked,state:'SENT',locale:'ja'}]};
 const r=response();await fixture({db}).handler(req,r);assert.equal(r.code,200);
 assert.equal(r.body.letters[0].locale,'ja');assert.equal(r.body.deliveryEnabled,false);
 assert.ok(calls.every(s=>!(/email_ciphertext|email_nonce|email_tag|email_hash/.test(s))));assert.ok(!JSON.stringify(r.body).includes(email));
 const no=response();await fixture({auth:()=>null,db:()=>assert.fail()}).handler(req,no);assert.equal(no.code,403);
});

test('steward directory executes against production-shaped activation ledger',async()=>{
 const {PGlite}=require('@electric-sql/pglite');
 const db=new PGlite(),q=async(sql,params=[]) => (await db.query(sql,params)).rows;
 const other='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
 try{
  await db.exec("CREATE TABLE pasture_users(id uuid PRIMARY KEY,email_masked text NOT NULL,status text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()); CREATE TABLE pasture_sheep(user_id uuid NOT NULL); CREATE TABLE pasture_cards(id uuid PRIMARY KEY,activated_by_user_id uuid,reserved_for_user_id uuid,status text NOT NULL)");
  await q("INSERT INTO pasture_users(id,email_masked,status) VALUES($1,'a***@example.test','ACTIVE'),($2,'b***@example.test','ACTIVE')",[id,other]);
  await q("INSERT INTO pasture_sheep(user_id) VALUES($1)",[id]);
  await q("INSERT INTO pasture_cards(id,activated_by_user_id,reserved_for_user_id,status) VALUES('11111111-1111-4111-8111-111111111111',$1,NULL,'ACTIVATED'),('22222222-2222-4222-8222-222222222222',NULL,$2,'ISSUED')",[id,other]);
  const {handler}=fixture({db:()=>q}),r=response();
  await handler(get,r);
  assert.equal(r.code,200);
  assert.equal(r.body.stats.total,2);
  assert.equal(r.body.stats.cards,1);
  assert.equal(r.body.residents.find(x=>x.id===id).cardActivated,true);
  assert.equal(r.body.residents.find(x=>x.id===other).cardActivated,false);
  assert.equal(r.body.residents.find(x=>x.id===id).hasSheep,true);
  assert.ok(r.body.residents.every(x=>x.emailMasked.endsWith('@example.test')));
 }finally{await db.close()}
});
