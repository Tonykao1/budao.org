'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const domain=require('../api/_security/pasture-letter-domain');
const authDomain=require('../api/_security/pasture-auth-domain');
const store=require('../api/_security/pasture-letter-store');
const {processOne}=require('../api/_security/pasture-letter-worker');
const {makeHandler}=require('../api/_security/pasture-letter-unsubscribe')._test;
const env={VERCEL_ENV:'production',PASTURE_LETTER_DELIVERY_ENABLED:'1',PASTURE_LETTER_UNSUBSCRIBE_ENABLED:'1',PASTURE_MAIL_CONSENT_ENABLED:'1',PASTURE_SESSION_SECRET:'synthetic-welcome-secret-'.repeat(4)};
const email='synthetic@example.test',id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const enc=authDomain.encryptEmail(email,env),row={email_ciphertext:enc.emailCiphertext,email_nonce:enc.emailNonce,email_tag:enc.emailTag,email_masked:authDomain.maskEmail(email),email_hash:authDomain.emailHash(email,env)};
function fixture({withdrawAt=0,already=false,finishFailure=false}={}){
 let reads=0;const calls=[];
 const q=async(sql,params)=>{
  calls.push({sql,params});
  if(sql===store.CLAIM_SQL)return already?[]:[{id,userId:id}];
  if(sql===store.CHECK_SQL)return ++reads===withdrawAt?[]:[row];
  if(sql.startsWith('UPDATE pasture_letter_outbox')){if(finishFailure)throw Error();return [{id}]}
  throw Error('unexpected SQL');
 };
 return {q,calls};
}
test('welcome uses opaque fragment token, never email or resident identifier in link',()=>{
 const token=domain.createToken(),letter=domain.renderWelcome(token);
 assert.equal(domain.tokenHash(token).length,64);assert.match(letter.unsubscribe,/^https:\/\/budao\.org\/pasture-unsubscribe\.html#[A-Za-z0-9_-]{43}$/);
 assert.ok(!letter.text.includes(email));assert.equal(domain.tokenHash('bad'),null);
});
test('queue and claim require current generation and unique welcome; unsubscribe cannot alter a renewed consent',()=>{
 assert.match(store.QUEUE_SQL,/p\.consent_event_id=e\.id/);assert.match(store.QUEUE_SQL,/ON CONFLICT\(user_id,letter_key\) DO UPDATE/);assert.match(store.QUEUE_SQL,/claimed_at IS NULL/);
 assert.match(store.CLAIM_SQL,/FOR UPDATE OF o SKIP LOCKED/);assert.match(store.CHECK_SQL,/p\.consent_event_id=e\.id/);
 assert.match(store.UNSUBSCRIBE_SQL,/p\.consent_event_id=t\.consent_id/);assert.match(store.UNSUBSCRIBE_SQL,/INSERT INTO pasture_mail_consent_events/);
});
test('worker default-off, no transport, and prior claim never deliver',async()=>{
 for(const e of [{...env,VERCEL_ENV:'preview'},{...env,PASTURE_LETTER_DELIVERY_ENABLED:'0'},{...env,PASTURE_LETTER_UNSUBSCRIBE_ENABLED:'0'}]){
  const {q,calls}=fixture();assert.equal((await processOne(q,id,{env:e,deliver:()=>assert.fail()})).state,'DISABLED');assert.equal(calls.length,0);
 }
 const {q,calls}=fixture();assert.equal((await processOne(q,id,{env})).state,'DISABLED');assert.equal(calls.length,0);
 assert.equal((await processOne(fixture({already:true}).q,id,{env,deliver:()=>assert.fail()})).state,'SKIPPED');
});
test('withdrawal at either eligibility check cancels without transport',async()=>{
 for(const withdrawAt of [1,2]){
  const {q,calls}=fixture({withdrawAt});assert.equal((await processOne(q,id,{env,deliver:()=>assert.fail()})).state,'CANCELLED');
  assert.deepEqual(calls.at(-1).params,[id,'CANCELLED']);
 }
});
test('synthetic successful handoff once with stable key and no token/plaintext in SQL parameters',async()=>{
 const {q,calls}=fixture();let count=0;
 const r=await processOne(q,id,{env,deliver:async payload=>{count++;assert.equal(payload.to,email);assert.equal(payload.idempotencyKey,'pasture-welcome/'+id);return {accepted:true,providerId:'synthetic-receipt-001'}}});
 assert.equal(r.state,'SENT');assert.equal(count,1);assert.ok(!JSON.stringify(calls).includes(email));
});
test('ambiguous handoff or failed completion cannot be automatically retried',async()=>{
 for(const finishFailure of [false,true]){
  const {q}=fixture({finishFailure});const r=await processOne(q,id,{env,deliver:async()=>{if(!finishFailure)throw Error('timeout');return {accepted:true,providerId:'synthetic-receipt-001'}}});assert.equal(r.state,'UNCERTAIN');
 }
});
function response(){return {setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this}}}
test('unsubscribe GET and forged origin cannot mutate; valid token is hashed and no identity returned',async()=>{
 const token=domain.createToken();let calls=0;const handler=makeHandler({env,db:()=>async(sql,params)=>{calls++;assert.equal(params[0],domain.tokenHash(token));return [{id}]}});
 const req={method:'POST',headers:{'content-type':'application/json',origin:'https://budao.org',host:'budao.org'},body:{token}};
 for(const bad of [{...req,method:'GET'},{...req,headers:{...req.headers,origin:'https://bad.test'}}]){const r=response();await handler(bad,r);assert.ok([403,405].includes(r.code));}
 assert.equal(calls,0);const r=response();await handler(req,r);assert.equal(r.code,200);assert.deepEqual(r.body,{ok:true,changed:true});
});

test('approved welcome 01 uses the exact short invitation and no religious language',()=>{
 const token=domain.createToken(),letter=domain.renderWelcome(token);
 assert.equal(domain.TEMPLATE_NAME,'欢迎信01');assert.equal(letter.subject,'下一程，见。');
 assert.equal(letter.text,'你好，同行者。\n\n屏幕里，我们相遇。\n屏幕外，我们同行。\n\n第一次，或第一百次，\n每一次出发，都是新的开始。\n\n想和我们一起走？\n寻找下一条线路 → https://budao.org/test.html\n\n想知道我们怎样同行？\n体验一次步道 → https://budao.org/tongdao.html\n\n下一程，见。\n\nBUDAO 步道\n\n---\n\n来去自由，同行随心。你可以随时退订。\n'+letter.unsubscribe+'\n');
});

test('welcome 01 action destinations exist and correspond to site navigation',()=>{
 const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
 const home=fs.readFileSync(path.join(root,'home.html'),'utf8');
 for(const [target,label] of [['test.html','步道'],['tongdao.html','同道']]){
  assert.ok(fs.existsSync(path.join(root,target)));assert.ok(home.includes('href="/'+target+'">'+label+'</a>'));
 }
});

test('all six welcome versions retain two real destinations and localized withdrawal',()=>{
 const L=require('../global/pasture-mail-locale');
 assert.deepEqual(L.supported,['zh-Hans','zh-Hant','en','ja','es','ko']);
 const subjects=new Set();
 for(const lang of L.supported){
  const token=domain.createToken(),r=domain.renderWelcome(token,lang),url=new URL(r.unsubscribe);
  subjects.add(r.subject);
  assert.ok(r.text.includes('https://budao.org/test.html'));
  assert.ok(r.text.includes('https://budao.org/tongdao.html'));
  assert.ok(r.text.includes(r.unsubscribe));
  assert.equal(url.hash.slice(1),token);
  assert.equal(url.searchParams.get('lang'),lang==='zh-Hans'?null:lang);
  assert.ok(L.get(lang).notice&&L.get(lang).unsubButton);
 }
 assert.equal(subjects.size,6);assert.throws(()=>domain.renderWelcome(domain.createToken(),'invalid'));
});
