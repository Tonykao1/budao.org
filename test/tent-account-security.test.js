const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const auth=require('../api/_security/auth');
const {makeStore}=require('../api/_security/tent-accounts');
test('managed account: isolated bootstraps, dual approval, rotation, logout and old cookie invalidation',async t=>{
 const {PGlite}=await import('@electric-sql/pglite');
 const db=new PGlite();t.after(()=>db.close());
 const q=async(s,p=[])=>(await db.query(s,p)).rows;
 const migration=fs.readFileSync('db/migrations/20261223_tent_accounts.sql','utf8');
 await db.exec(migration);await db.exec(migration);
 const store=makeStore(q);
 const current='old test value only',next='a new long test phrase 123!';
 const salt=crypto.randomBytes(20);
 const passwordHash=['scrypt',salt.toString('base64url'),crypto.scryptSync(current,salt,32).toString('base64url')].join('$');
 process.env.BUDAO_ADMIN_USERS_JSON=JSON.stringify([{id:'actor1',username:'tony',email:'owner@example.invalid',passwordHash}]);
 delete process.env.BUDAO_LEADER_USERS_JSON;
 process.env.BUDAO_SESSION_SECRET='isolated-test-only-'.repeat(4);
 const a=auth.resolveAccount('TONY'),leo=auth.resolveAccount('leo');
 assert.deepEqual(auth.dependencies('tony'),['leo','joseph']);
 const verify=(account,pw)=>store.verify(account,pw,auth.verifyHash,{headers:{'user-agent':'Chrome'}});
 const u=await verify(a,current),other=await verify(a,current),peer=await verify(leo,current);
 const control=(actor,b)=>store.control(actor,a,b,auth.verifyHash,true);
 assert.equal((await control(u,{action:'overview'})).devices.length,2);
 assert.equal(await store.active(a.actor),true);
 await control(u,{action:'others'});
 assert.equal(await store.active(u),true);assert.equal(await store.active(other),false);
 assert.equal(await store.active(a.actor),false);
 const change={action:'change',current,next};
 await assert.rejects(control(u,{...change,next:'tiny'}),/password_policy/);
 await assert.rejects(control(u,{...change,current:'invalid'}),/wrong_current/);
 await assert.rejects(control(u,change),/approval_needed/);
 await control(u,{action:'request',current});
 const {approval}=await control(u,{action:'overview'});
 assert.ok(approval.id&&!approval.ready);
 await q("update tent_account_approvals set approved_at=now() where id=$1",[approval.id]);
 const another=await verify(a,current);
 await assert.rejects(control(another,change),/approval_needed/);
 await control(u,change);
 assert.equal(await store.active(u),false);assert.equal(await store.active(another),false);
 assert.equal(await store.active(peer),true);assert.equal(await verify(leo,next),null);
 assert.equal(await verify(a,current),null);
 const fresh=await verify(auth.resolveAccount('owner@example.invalid'),next);
 assert.equal(fresh.username,'tony');
 assert.equal((await control(fresh,{action:'overview'})).gate,false);
 assert.ok(await store.active(fresh));await store.logout(fresh);
 assert.equal(await store.active(fresh),false);
 const [stored]=await q("select password_hash from tent_account_security where username='tony'");
 assert.ok(!stored.password_hash.includes(next));
});
test('security form refuses cross-origin, unexpected fields and other identities',async()=>{
 const handle=require('../api/_security/tent-account-handler');
 const req={method:'POST',headers:{host:'example.invalid',origin:'https://example.invalid','content-type':'application/json'}};
 const send=async(body,headers=req.headers)=>{
  const res={setHeader(){},status(n){this.code=n;return this},json(){}};
  await handle({...req,body,headers},res);return res.code;
 };
 const old={...auth};
 try{
  auth.managed=()=>true;
  auth.getAuthenticatedPublisher=async()=>null;
  assert.equal(await send({action:'overview'}),401);
  assert.equal(await send({action:'overview'},{...req.headers,origin:'https://else.invalid'}),403);
  auth.getAuthenticatedPublisher=async()=>({username:'leo',role:'publisher'});
  assert.equal(await send({action:'change'}),403);
  auth.getAuthenticatedPublisher=async()=>({username:'tony',role:'publisher'});
  assert.equal(await send({action:'change',username:'leo'}),400);
 }finally{Object.assign(auth,old)}
});
test('production login and signed cookie use revocation checks on every request',async t=>{
 const {PGlite}=await import('@electric-sql/pglite');
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(fs.readFileSync('db/migrations/20261223_tent_accounts.sql','utf8'));
 // Test the real handlers against an isolated in-memory database, never the deployed database.
 const serverless=require('@neondatabase/serverless');
 const clientPath=require.resolve('@neondatabase/serverless');
 const original=require.cache[clientPath].exports;
 require.cache[clientPath].exports={...serverless,neon:()=>async(s,p=[])=>(await db.query(s,p)).rows};
 t.after(()=>{require.cache[clientPath].exports=original});
 process.env.DATABASE_URL='postgres://fixture.invalid/unit';
 process.env.VERCEL_ENV='production';process.env.NODE_ENV='production';
 const salt=crypto.randomBytes(18),password='local testing only 123';
 const passwordHash=['scrypt',salt.toString('base64url'),crypto.scryptSync(password,salt,32).toString('base64url')].join('$');
 process.env.BUDAO_ADMIN_USERS_JSON=JSON.stringify(['tony','leo','joseph'].map(username=>{
  const unique=crypto.randomBytes(18);
  const own=['scrypt',unique.toString('base64url'),crypto.scryptSync(username==='tony'?password:'separate fixture',unique,32).toString('base64url')].join('$');
  return {id:'owner-'+username,username,passwordHash:own};
 }));
 delete process.env.BUDAO_LEADER_USERS_JSON;
 process.env.BUDAO_SESSION_SECRET='mock-private-01'.repeat(4);
 const login=require('../api/auth/login'),session=require('../api/auth/session');
 async function call(handler,body,cookie=''){
  const res={setHeader(k,v){if(k==='Set-Cookie')this.cookie=v.split(';')[0]},status(n){this.code=n;return this},json(value){this.data=value}};
  await handler({method:body?'POST':'GET',headers:{cookie,host:'example.invalid',origin:'https://example.invalid','content-type':'application/json'},body},res);
  return res;
 }
 const first=await call(login,{email:'tony',password});
 assert.equal(first.code,200);
 assert.equal((await call(session,null,first.cookie)).code,200);
 const info=await call(session,{action:'overview'},first.cookie);
 assert.equal(info.data.devices[0].current,true);
 const next='my separate second test phrase';
 const change=await call(session,{action:'change',current:password,next},first.cookie);
 assert.equal(change.code,200);
 assert.equal((await call(session,null,first.cookie)).code,401);
 assert.equal((await call(login,{email:'tony',password})).code,401);
 assert.equal((await call(login,{email:'tony',password:next})).code,200);
 assert.equal((await call(login,{email:'leo',password:'separate fixture'})).code,200);
});
