'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {recordEntry,NOTICE_VERSION,CONSENT_VERSION,RECORD_SQL,QUEUE_SQL}=require('../api/_security/pasture-welcome-entry');
const env={VERCEL_ENV:'production',PASTURE_WELCOME_ENTRY_ENABLED:'1',PASTURE_MAIL_CONSENT_ENABLED:'1',PASTURE_WELCOME_QUEUE_ENABLED:'1'};
const user='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const body={welcomeRequested:true,welcomeNoticeVersion:NOTICE_VERSION};
test('legacy clients, malformed choices and disabled environments never write',async()=>{
 const q=()=>assert.fail('unexpected write');
 for(const input of [{},{...body,welcomeRequested:'true'},{...body,welcomeNoticeVersion:'old'}])
  assert.equal(await recordEntry(user,input,{env,q}),'NOT_REQUESTED');
 for(const e of [{},{...env,VERCEL_ENV:'preview'},{...env,PASTURE_MAIL_CONSENT_ENABLED:'0'}])
  assert.equal(await recordEntry(user,body,{env:e,q}),'DISABLED');
});
test('explicit acceptance records verified identity and queues only current consent',async()=>{
 const calls=[];const q=async(sql,params)=>{calls.push([sql,params]);return [{id:user}]};
 assert.equal(await recordEntry(user,{...body,userId:'forged'},{env,q}),'RECORDED');
 assert.deepEqual(calls,[[RECORD_SQL,[user,true,CONSENT_VERSION]],[QUEUE_SQL,[user,CONSENT_VERSION]]]);
 assert.match(QUEUE_SQL,/p.subscribed AND e.subscribed/);
 assert.match(QUEUE_SQL,/claimed_at IS NULL/);
 assert.match(QUEUE_SQL,/ON CONFLICT\(user_id,letter_key\)/);
});
test('verify only records refusal and cancels unclaimed jobs without queueing',async()=>{
 const calls=[];const q=async(sql,params)=>{calls.push([sql,params]);return [{id:user}]};
 assert.equal(await recordEntry(user,{...body,welcomeRequested:false},{env,q}),'RECORDED');
 assert.deepEqual(calls,[[RECORD_SQL,[user,false,CONSENT_VERSION]]]);
 assert.match(RECORD_SQL,/NOT c.subscribed/);assert.match(RECORD_SQL,/o.claimed_at IS NULL/);
});
test('queue switch off does not prevent consent; repeat choice is idempotent',async()=>{
 const calls=[];const q=async(sql)=>{calls.push(sql);return []};
 assert.equal(await recordEntry(user,body,{env:{...env,PASTURE_WELCOME_QUEUE_ENABLED:'0'},q}),'UNCHANGED');
 assert.deepEqual(calls,[RECORD_SQL]);
 assert.match(RECORD_SQL,/IS DISTINCT FROM EXCLUDED.subscribed/);
});
test('database failure does not block login',async()=>{
 assert.equal(await recordEntry(user,body,{env,q:async()=>{throw Error('offline')}}),'UNAVAILABLE');
});
