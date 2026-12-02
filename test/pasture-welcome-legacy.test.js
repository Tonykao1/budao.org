'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {queueLegacy,LEGACY_SCOPE_SQL}=require('../api/_security/pasture-welcome-legacy');
const env={VERCEL_ENV:'production',PASTURE_WELCOME_LEGACY_ENABLED:'1',PASTURE_WELCOME_LEGACY_CUTOFF:'2026-01-01T00:00:00Z',PASTURE_WELCOME_LEGACY_SCOPE:'PS07-TEST'};
test('legacy queue is default off and requires fixed nonfuture scope',async()=>{
 const q=()=>assert.fail('unexpected database access');
 for(const e of [{},{...env,VERCEL_ENV:'preview'}])assert.equal((await queueLegacy(q,{env:e})).state,'DISABLED');
 for(const e of [{...env,PASTURE_WELCOME_LEGACY_CUTOFF:'invalid'},{...env,PASTURE_WELCOME_LEGACY_CUTOFF:'2999-01-01T00:00:00Z'},{...env,PASTURE_WELCOME_LEGACY_SCOPE:''}])assert.equal((await queueLegacy(q,{env:e})).state,'SCOPE_INVALID');
});
test('legacy scope never creates consent and skips prior preferences, jobs and events',async()=>{
 let n=0;const q=async(sql,params)=>{
 assert.equal(sql,LEGACY_SCOPE_SQL);assert.deepEqual(params,[env.PASTURE_WELCOME_LEGACY_CUTOFF,env.PASTURE_WELCOME_LEGACY_SCOPE]);
 assert.match(sql,/u.created_at <= \$1::timestamptz/);
 assert.match(sql,/NOT EXISTS \(SELECT 1 FROM pasture_mail_preferences/);
 assert.match(sql,/NOT EXISTS \(SELECT 1 FROM pasture_mail_consent_events/);
 assert.match(sql,/NOT EXISTS \(SELECT 1 FROM pasture_letter_outbox/);
 assert.doesNotMatch(sql,/INSERT INTO pasture_mail_(preferences|consent_events)/);
 assert.match(sql,/ON CONFLICT\(user_id,letter_key\) DO NOTHING/);
 return [{queued:n++===0?7:0}];
 };
 assert.deepEqual(await queueLegacy(q,{env}),{state:'QUEUED',queued:7});
 assert.deepEqual(await queueLegacy(q,{env}),{state:'QUEUED',queued:0});
});
