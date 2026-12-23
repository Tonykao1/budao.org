'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const c=require('../api/_security/pasture-christmas-2026');
const {createProvider}=require('../api/_security/pasture-letter-provider');
const id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',receipt='synthetic-receipt-001',token='A'.repeat(43);
const binding={project:'synthetic',branch:'synthetic',database:'synthetic'};
const env={VERCEL_ENV:'production',PASTURE_LETTER_DELIVERY_ENABLED:'1',PASTURE_LETTER_UNSUBSCRIBE_ENABLED:'1',PASTURE_MAIL_CONSENT_ENABLED:'1',PASTURE_LETTER_FREE_PLAN_CONFIRMED:'1',PASTURE_RELEASE_DB_FINGERPRINT:crypto.createHash('sha256').update('synthetic|synthetic|synthetic').digest('hex'),RESEND_API_KEY:'synthetic',PASTURE_EMAIL_FROM:'BUDAO <from@example.test>'};
test('approved immutable card, all supported locales, no unique image pixels',()=>{
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync('pasture-assets/christmas-2026.png')).digest('hex'),'90029f68dc8fce133831838f12a0bb4ac3fdecacb1f52af022fe88a733455d3b');
 for(const locale of ['zh-Hans','zh-Hant','en','ja','es','ko']){
  const letter=c.render(token,locale);assert.equal(letter.subject,'CHRISTMAS 2026 · BUDAO');
  assert.match(letter.html,/src="https:\/\/budao\.org\/pasture-assets\/christmas-2026\.png"/);
  assert.ok(letter.text.includes('#'+token));assert.ok(letter.html.includes('#'+token));assert.ok(!letter.html.includes(id));
 }
});
test('campaign only current consent and fixed ledger, shared quota, no automatic retries',()=>{
 assert.match(c.ELIGIBLE,/pasture_christmas_2026/);assert.match(c.ELIGIBLE,/p\.consent_event_id/);
 assert.match(c.CLAIM,/FOR UPDATE OF c SKIP LOCKED/);assert.match(c.CLAIM,/email_state='WAITING'/);
 assert.match(c.CHECK,/p\.consent_event_id=c\.consent_event_id/);assert.match(c.BUDGET,/attempts<5/);
 assert.match(c.UNSUB,/p\.consent_event_id=t\.consent_id/);
});
test('preview and unconfirmed budget disabled; wrong DB blocked',async()=>{
 for(const e of [{...env,VERCEL_ENV:'preview'},{...env,PASTURE_LETTER_FREE_PLAN_CONFIRMED:'0'}])assert.equal((await c.runBatch(()=>assert.fail(),{env:e})).state,'DISABLED');
 assert.equal((await c.runBatch(async()=>[{...binding,branch:'wrong'}],{env})).state,'BINDING_MISMATCH');
});
test('one claim, current consent checked twice, and provider receipt recorded; withdrawal cancels',async()=>{
 for(const withdrawAt of [0,1,2]){
  let reads=0,sends=0;
  const q=async(sql,params)=>{
   if(sql===c.CLAIM)return [{id,locale:'en'}];
   if(sql===c.CHECK)return ++reads===withdrawAt?[]:[{}];
   if(sql===c.FINISH){assert.equal(params[1],withdrawAt?'CANCELLED':'SENT');assert.equal(params[2],withdrawAt?null:receipt);return [{id}]}
   assert.fail(sql);
  };
  const result=await c.processOne(q,id,{env,decrypt:()=> 'to@example.test',deliver:async msg=>{sends++;assert.equal(msg.idempotencyKey,'pasture-christmas-2026/'+id);assert.match(msg.html,/christmas-2026\.png/);return {accepted:true,providerId:receipt}}});
  assert.equal(result,withdrawAt?'CANCELLED':'SENT');assert.equal(sends,withdrawAt?0:1);
 }
 assert.equal(await c.processOne(async()=>[],id,{env,deliver:()=>assert.fail(),decrypt:()=>assert.fail()}),'SKIPPED');
});
test('provider uncertainty is not automatically retried',async()=>{
 const q=async(sql,params)=>{if(sql===c.CLAIM)return [{id}];if(sql===c.CHECK)return [{}];if(sql===c.FINISH){assert.equal(params[1],'UNCERTAIN');return [{id}]}assert.fail(sql)};
 assert.equal(await c.processOne(q,id,{env,decrypt:()=> 'to@example.test',deliver:async()=>{throw Error('timeout')}}),'UNCERTAIN');
});
test('provider sends approved HTML only for seasonal key; welcome cannot supply HTML',async()=>{
 const p=createProvider(env,async(url,opts)=>{const body=JSON.parse(opts.body);assert.equal(body.html,'<p>card</p>');assert.deepEqual(body.to,['to@example.test']);return {ok:true,json:async()=>({id:receipt})}});
 assert.equal((await p.deliver({to:'to@example.test',subject:'Christmas',text:'card',html:'<p>card</p>',idempotencyKey:'pasture-christmas-2026/'+id})).providerId,receipt);
 await assert.rejects(p.deliver({to:'to@example.test',subject:'Welcome',text:'welcome',html:'<p>x</p>',idempotencyKey:'pasture-welcome/'+id}),/invalid_delivery/);
});
test('inbox unauthenticated and nonrecipient fail closed; recipient receives only boolean',async()=>{
 const res=()=>({setHeader(){},status(n){this.statusCode=n;return this},json(b){this.body=b;return this}});
 for(const [user,member,status] of [[null,false,401],[{id,status:'ACTIVE'},false,200],[{id,status:'ACTIVE'},true,200]]){
  const q=async(sql,params)=>{if(sql===c.BIND)return [binding];assert.deepEqual(params,[id]);return member?[{one:1}]:[]};
  const r=res();await c.makeHandler({env,getResident:async()=>user,db:()=>q})({method:'GET'},r);
  assert.equal(r.statusCode,status);if(status===200)assert.deepEqual(r.body,{ok:true,card:member});
 }
});
test('formal and compatibility pasture pages load the inbox client before boot',()=>{
 for(const name of ['tonglu.html','pasture-live.html']){const html=fs.readFileSync(name,'utf8');assert.ok(html.indexOf('/pasture-christmas-2026.js')>=0);assert.ok(html.indexOf('/pasture-christmas-2026.js')<html.indexOf('/pasture-live.js'))}
 assert.match(fs.readFileSync('pasture-live.js','utf8'),/BudaoChristmas2026\?\.mount\(\)/);
});
