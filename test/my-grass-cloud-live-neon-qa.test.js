'use strict';
/* Isolated Neon QA, build-only. Absolutely no production account or R2 data. */
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {neon}=require('@neondatabase/serverless');
const Cloud=require('../my-grass-cloud-v1.js');
const Handler=require('../api/_security/my-grass-cloud-handler.js')._test;
const Store=require('../api/_security/my-grass-cloud-store.js')._test;
const Auth=require('../api/_security/pasture-auth-domain.js');
const GUARD='BUDAO_MYGRASS_QA_SYNTHETIC_ONLY_20261202';
const SECRET='safe synthetic QA session secret without any resident identity 2026';
test('gated Preview must exercise live isolated Neon QA, never silently skip',{skip:process.env.MY_GRASS_QA_REQUIRED!=='1'},()=>{
 assert.ok(process.env.MY_GRASS_QA_DATABASE_URL,'the QA database URL is mandatory for this isolated branch deployment');
 assert.notEqual(process.env.VERCEL_ENV,'production','never run QA writes during production build');
});

const response=()=>({code:0,body:null,headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},
 status(n){this.code=n;return this},json(v){this.body=v;return this}});
const request=({method='GET',action='status',params={},body={},cookie='',origin='https://budao.org'}={})=>({
 method,url:'/api/my-grass-cloud?'+new URLSearchParams({action,...params}),
 headers:{host:'budao.org',origin,cookie,'content-type':'application/json'},body});
test('real isolated Neon QA API and production SQL, synthetic identities only',{skip:!process.env.MY_GRASS_QA_DATABASE_URL},async()=>{
 assert.notEqual(process.env.VERCEL_ENV,'production');
 const raw=process.env.MY_GRASS_QA_DATABASE_URL;
 let u;try{u=new URL(raw)}catch(_){throw Error('invalid QA URL')}
 assert.ok(['postgresql:','postgres:'].includes(u.protocol));
 assert.equal(decodeURIComponent(u.pathname),'/mygrass_qa','never connect to production database');
 assert.ok(u.hostname.endsWith('.neon.tech'));
 const sql=neon(raw);
 const proof=await sql`SELECT current_database() AS db_name,
  to_regclass('public.my_grass_qa_isolation_guard') IS NOT NULL AS has_guard,
  to_regclass('public.my_grass_cloud_vaults') IS NOT NULL AS has_vault`;
 assert.equal(proof[0]?.db_name,'mygrass_qa');
 assert.equal(proof[0]?.has_guard,true);
 assert.equal(proof[0]?.has_vault,true);
 const guard=await sql`SELECT guard_id FROM my_grass_qa_isolation_guard WHERE guard_id=${GUARD}`;
 assert.equal(guard.length,1,'isolation marker missing: no writes allowed');
 const owner=crypto.randomUUID(),other=crypto.randomUUID(),recordId=crypto.randomUUID();
 const token='qa-token-'+crypto.randomUUID();
 const digest=Auth.tokenHash(token,{PASTURE_SESSION_SECRET:SECRET});
 const active=new Map([[owner,'ACTIVATED'],[other,'PENDING']]);
 const identify=req=>Handler.authenticatedOwner(req,{
  auth:{readCookie:Auth.readCookie,tokenHash:v=>Auth.tokenHash(v,{PASTURE_SESSION_SECRET:SECRET})},
  sessions:{sessionByTokenHash:async v=>v===digest?{user:{id:owner,status:'ACTIVE'}}:null},
  cards:{cardForUser:async v=>({status:active.get(v)||'NONE'})}});
 const handler=Handler.makeHandler({enabled:()=>true,identify,
  store:Store.makeStore({clientFactory:()=>sql}),rateLimit:()=>true,
  audio:async()=>{throw Error('QA audio object storage disabled')}});
 const call=async opts=>{const res=response();
  await handler(request({cookie:Auth.COOKIE_NAME+'='+token,...opts}),res);
  assert.equal(res.headers['cache-control'],'no-store');return res;};
 // Absolutely no writes occurred until after the isolated QA marker checks.
 await sql`INSERT INTO pasture_users(id,status)
  VALUES(${owner}::uuid,'ACTIVE'),(${other}::uuid,'ACTIVE')`;
 assert.equal((await call({})).body.vault,null);
 assert.equal((await call({cookie:''})).code,401);
 assert.equal((await call({method:'POST',body:{action:'initVault',vault:{}} ,origin:'https://not-budao.invalid'})).code,403);
 const {key,descriptor}=await Cloud.createVault({owner,passphrase:'synthetic-'+crypto.randomUUID()+'-long-passphrase'});
 assert.equal((await call({method:'POST',body:{action:'initVault',vault:descriptor}})).code,201);
 assert.equal((await call({method:'POST',body:{action:'initVault',vault:descriptor}})).code,409);
 const data={ref:'MRK.10.32',reflection:'synthetic-'+crypto.randomUUID()};
 const sealed=await Cloud.sealRecord({owner,key,id:recordId,kind:'folio',data});
 assert.equal((await call({method:'POST',body:{action:'commit',expectedRevision:0,...sealed}})).code,200);
 assert.equal((await call({method:'POST',body:{action:'commit',expectedRevision:0,...sealed}})).code,409);
 assert.equal((await call({method:'POST',body:{action:'commit',expectedRevision:6,...sealed}})).code,409);
 const fetched=await call({action:'get',params:{recordId}});
 assert.equal(fetched.code,200);
 assert.deepEqual(await Cloud.openRecord({owner,key,record:fetched.body.record}),data);
 assert.equal(JSON.stringify(fetched.body).includes(data.reflection),false);
 assert.equal((await call({action:'list'})).body.records.length,1);
 active.set(owner,'PENDING');
 assert.equal((await call({action:'get',params:{recordId}})).code,401);
 active.set(owner,'ACTIVATED');
 assert.equal((await call({method:'POST',body:{action:'tombstone',recordId,expectedRevision:1}})).code,200);
 const deleted=await call({action:'get',params:{recordId}});
 assert.equal(deleted.body.record.deleted,true);
 assert.equal(deleted.body.record.ciphertext,null);
 assert.equal((await call({method:'POST',body:{action:'commit',expectedRevision:2,...sealed}})).code,409);
 const rows=await sql`SELECT count(*)::int AS n FROM my_grass_cloud_records
  WHERE owner_id=${owner}::uuid AND is_deleted=true`;
 assert.equal(rows[0].n,1);
 // Retain small synthetic QA-only audit record; never delete real user content.
});
