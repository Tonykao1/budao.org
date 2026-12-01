'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {recordEntry,NOTICE_VERSION,RECORD_SQL}=require('../api/_security/pasture-welcome-entry');
const env={VERCEL_ENV:'production',PASTURE_WELCOME_ENTRY_ENABLED:'1'};
const user='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const body={welcomeRequested:true,welcomeNoticeVersion:NOTICE_VERSION};
test('default off, preview and unchecked do not write',async()=>{
 const q=()=>assert.fail('unexpected write');
 assert.equal(await recordEntry(user,body,{env:{},q}),'DISABLED');
 assert.equal(await recordEntry(user,body,{env:{...env,VERCEL_ENV:'preview'},q}),'DISABLED');
 for(const input of [{}, {...body,welcomeRequested:false},{...body,welcomeRequested:'true'},{...body,welcomeNoticeVersion:'old'}])
  assert.equal(await recordEntry(user,input,{env,q}),'NOT_REQUESTED');
});
test('verified resident ID only, no subscription mutation, no duplicate',async()=>{
 let n=0;const q=async(sql,params)=>{
 assert.equal(sql,RECORD_SQL);assert.deepEqual(params,[user,NOTICE_VERSION]);
 assert.match(sql,/status='ACTIVE'/);assert.match(sql,/NOT e.subscribed/);
 assert.match(sql,/ON CONFLICT\(user_id\) DO NOTHING/);
 return ++n===1?[{id:user}]:[];
 };
 assert.equal(await recordEntry(user,{...body,userId:'forged'},{env,q}),'RECORDED');
 assert.equal(await recordEntry(user,body,{env,q}),'UNCHANGED');
});
test('database failure is isolated from authentication',async()=>{
 assert.equal(await recordEntry(user,body,{env,q:async()=>{throw Error('offline')}}),'UNAVAILABLE');
});
