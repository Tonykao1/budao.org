'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {queueLegacy}=require('../api/_security/pasture-welcome-legacy');
const {recordEntry,NOTICE_VERSION}=require('../api/_security/pasture-welcome-entry');
const store=require('../api/_security/pasture-letter-store');
const env={VERCEL_ENV:'production',PASTURE_WELCOME_ENTRY_ENABLED:'1',PASTURE_MAIL_CONSENT_ENABLED:'1',PASTURE_WELCOME_QUEUE_ENABLED:'1',PASTURE_WELCOME_LEGACY_ENABLED:'1',PASTURE_WELCOME_LEGACY_CUTOFF:'2025-06-01T00:00:00Z',PASTURE_WELCOME_LEGACY_SCOPE:'PS07-TEST'};
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('PS07 real isolated PostgreSQL: scope, consent, uniqueness, cancellation and legacy token',async()=>{
 const db=new PGlite();
 const q=async(s,p=[]) => (await db.query(s,p)).rows;
 try{
  await db.exec("CREATE TABLE pasture_users(id uuid PRIMARY KEY,status text NOT NULL,email_ciphertext text NOT NULL,email_nonce text NOT NULL,email_tag text NOT NULL,email_masked text NOT NULL,email_hash text NOT NULL,created_at timestamptz NOT NULL); CREATE TABLE pasture_mail_locale_preferences(user_id uuid PRIMARY KEY,locale text)");
  for(const file of ['pasture-mail-consent.sql','pasture-letter-outbox.sql','pasture-welcome-entry.sql'])
   await db.exec(fs.readFileSync(path.join(__dirname,'../db/migrations',file),'utf8'));
  await db.exec("ALTER TABLE pasture_letter_outbox ADD COLUMN IF NOT EXISTS delivery_locale text");
  for(const [n,status,date] of [[1,'ACTIVE','2025-01-01'],[2,'ACTIVE','2025-01-01'],[3,'SUSPENDED','2025-01-01'],[4,'ACTIVE','2026-01-01'],[5,'ACTIVE','2025-01-01'],[6,'ACTIVE','2025-01-01']])
   await q("INSERT INTO pasture_users VALUES($1,$2,'cipher','nonce','tag','mask','hash',$3)",[uid(n),status,date]);
  const choose=(n,welcomeRequested)=>recordEntry(uid(n),{welcomeRequested,welcomeNoticeVersion:NOTICE_VERSION},{env,q});
  assert.equal(await choose(2,false),'RECORDED');
  assert.equal(await choose(5,true),'RECORDED');
  assert.deepEqual(await queueLegacy(q,{env}),{state:'QUEUED',queued:2});
  assert.deepEqual(await queueLegacy(q,{env}),{state:'QUEUED',queued:0});
  assert.equal(Number((await q('SELECT count(*) AS n FROM pasture_mail_consent_events'))[0].n),2);
  const jobs=await q('SELECT id,user_id,consent_event_id,welcome_permission_id FROM pasture_letter_outbox ORDER BY user_id');
  assert.deepEqual(jobs.map(x=>x.user_id),[uid(1),uid(5),uid(6)]);
  assert.ok(jobs[0].welcome_permission_id&&!jobs[0].consent_event_id);
  assert.ok(jobs[1].consent_event_id&&!jobs[1].welcome_permission_id);
  const claimed=await store.claim(q,jobs[0].id);assert.ok(claimed);
  assert.ok(await store.eligible(q,jobs[0].id));
  assert.equal(await store.claim(q,jobs[0].id),null);
  assert.equal(await store.unsubscribe(q,claimed.token),true);
  assert.equal(await store.eligible(q,jobs[0].id),null);
  assert.equal(await choose(5,false),'RECORDED');
  assert.equal((await q('SELECT state FROM pasture_letter_outbox WHERE id=$1',[jobs[1].id]))[0].state,'CANCELLED');
  assert.equal(await choose(6,true),'RECORDED');
  const converted=(await q('SELECT id,consent_event_id,welcome_permission_id FROM pasture_letter_outbox WHERE user_id=$1',[uid(6)]))[0];
  assert.equal(converted.id,jobs[2].id);assert.ok(converted.consent_event_id);assert.equal(converted.welcome_permission_id,null);
  assert.equal(await choose(6,true),'UNCHANGED');
  assert.equal(Number((await q('SELECT count(*) AS n FROM pasture_letter_outbox'))[0].n),3);
 }finally{await db.close()}
});
