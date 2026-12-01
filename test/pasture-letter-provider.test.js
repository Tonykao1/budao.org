'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createProvider}=require('../api/_security/pasture-letter-provider');
const {runBatch,refreshStatuses}=require('../api/_security/pasture-letter-batch');
const {fingerprint}=require('../api/_security/pasture-release-health')._test;
const row={project:'test',branch:'test',database:'test'},id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',receipt='test-receipt-12345';
const env={VERCEL_ENV:'production',PASTURE_LETTER_DELIVERY_ENABLED:'1',PASTURE_LETTER_UNSUBSCRIBE_ENABLED:'1',PASTURE_MAIL_CONSENT_ENABLED:'1',PASTURE_LETTER_FREE_PLAN_CONFIRMED:'1',PASTURE_LETTER_STATUS_ENABLED:'1',PASTURE_RELEASE_DB_FINGERPRINT:fingerprint(row),RESEND_API_KEY:'synthetic',PASTURE_EMAIL_FROM:'BUDAO <from@example.test>'};
test('provider sends exactly one consent-scoped email and requires valid provider receipt',async()=>{
 let calls=0;
 const p=createProvider(env,async(url,opt)=>{calls++;assert.equal(url,'https://api.resend.com/emails');assert.equal(opt.headers['Idempotency-Key'],'pasture-welcome/'+id);assert.deepEqual(JSON.parse(opt.body).to,['to@example.test']);return {ok:true,json:async()=>({id:receipt})}});
 assert.deepEqual(await p.deliver({to:'to@example.test',subject:'下一程，见。',text:'synthetic',idempotencyKey:'pasture-welcome/'+id}),{accepted:true,providerId:receipt});
 assert.equal(calls,1);
 const broken=createProvider(env,async()=>({ok:true,json:async()=>({})}));
 await assert.rejects(broken.deliver({to:'to@example.test',subject:'test',text:'synthetic',idempotencyKey:'pasture-welcome/'+id}),/unconfirmed/);
});
test('provider retrieves only transport status, ignores open and click engagement',async()=>{
 for(const [last_event,expected] of [['delivered','delivered'],['bounced','bounced'],['opened',null],['clicked',null]]){
  const p=createProvider(env,async url=>{assert.equal(url,'https://api.resend.com/emails/'+receipt);return {ok:true,json:async()=>({id:receipt,last_event,to:['private@example.test']})}});
  assert.equal(await p.status(receipt),expected);
 }
});
test('batch requires production, explicit free-plan confirmation, consent and correct database',async()=>{
 for(const e of [{...env,VERCEL_ENV:'preview'},{...env,PASTURE_LETTER_FREE_PLAN_CONFIRMED:'0'},{...env,PASTURE_MAIL_CONSENT_ENABLED:'0'}]){
  assert.equal((await runBatch(()=>assert.fail(),{env:e})).state,'DISABLED');
 }
 assert.equal((await runBatch(async()=>[{...row,branch:'wrong'}],{env})).state,'BINDING_MISMATCH');
});
test('batch uses atomic quota reservation before any send and stops at cap',async()=>{
 let quota=4,calls=0;
 const q=async(sql,params)=>{
  if(sql.includes('current_setting'))return [row];
  if(sql.startsWith('SELECT o.id')){assert.match(sql,/p\.consent_event_id=o\.consent_event_id/);assert.match(sql,/LIMIT 2/);return [{id},{id:'second'}]}
  if(sql.startsWith('INSERT INTO pasture_letter_daily_budget')){assert.match(sql,/attempts<5/);return quota<5?[{attempts:++quota}]:[]}
  assert.fail(sql);
 };
 const r=await runBatch(q,{env,provider:{deliver:()=>assert.fail()},worker:async(_,job)=>{calls++;assert.equal(job,id);return {state:'SENT'}}});
 assert.equal(calls,1);assert.deepEqual(r.outcomes,{SENT:1});
});
test('status refresh records no address and preserves existing state on ignored engagement',async()=>{
 const updates=[];
 const q=async(sql,params)=>{if(sql.includes('current_setting'))return [row];if(sql.startsWith('SELECT id,provider_id'))return [{id,provider_id:receipt}];updates.push({sql,params});return []};
 const r=await refreshStatuses(q,{env,provider:{status:async()=>null}});
 assert.equal(r.checked,1);assert.match(updates[0].sql,/COALESCE/);assert.deepEqual(updates[0].params,[id,null,receipt]);
});
