'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const domain=require('../api/_security/my-grass-cloud-domain.js');
const audio=require('../api/_security/my-grass-cloud-audio-handler.js');
const user='11111111-2222-3333-4444-555555555555';
const other='99999999-2222-3333-4444-555555555555';
const bad='bbbbbbbb-cccc-dddd-eeee-ffffffffffff';
const sha='b'.repeat(64);
const records=fs.readFileSync(require.resolve('../db/migrations/my-grass-cloud-phase1.sql'),'utf8');
const parts=fs.readFileSync(require.resolve('../db/migrations/my-grass-cloud-audio-parts.sql'),'utf8');
async function temporaryDatabase(){
 const db=new PGlite();
 // Only synthetic identity fixture: never replicate production personal data.
 await db.exec('CREATE TABLE pasture_users(id uuid PRIMARY KEY, status text NOT NULL); CREATE TABLE upstream_health(marker text PRIMARY KEY);');
 await db.query("INSERT INTO upstream_health(marker) VALUES('never-modify');");
 for(const id of [user,other])await db.query('INSERT INTO pasture_users(id,status) VALUES($1,$2)',[id,'ACTIVE']);
 await db.exec(records);
 await db.exec(parts);
 return db;
}
async function vault(db,id){
 await db.query('INSERT INTO my_grass_cloud_vaults(owner_id,salt_b64,verify_nonce_b64,verify_ciphertext_b64,verify_sha256) VALUES ($1,$2,$3,$4,$5)',
  [id,'a'.repeat(24),'b'.repeat(16),'c'.repeat(40),sha]);
}
test('full migration remains idempotent on an isolated synthetic database and does not alter existing resident schema',async()=>{
 const db=await temporaryDatabase();
 try{
  // Same SQL re-executed: re-apply does not drop existing vaults or originals.
  await vault(db,user);
  await db.exec(records);await db.exec(parts);
  const v=await db.query('SELECT count(*)::int AS n FROM my_grass_cloud_vaults WHERE owner_id=$1',[user]);
  assert.equal(v.rows[0].n,1);
  const marker=await db.query('SELECT marker FROM upstream_health');
  assert.deepEqual(marker.rows,[{marker:'never-modify'}]);
  const columns=await db.query("SELECT a.attname, format_type(a.atttypid,a.atttypmod) AS kind FROM pg_attribute a WHERE a.attrelid='pasture_users'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum");
  assert.deepEqual(columns.rows,[{attname:'id',kind:'uuid'},{attname:'status',kind:'text'}]);
  const userRows=await db.query('SELECT count(*)::int AS n FROM pasture_users');
  assert.equal(userRows.rows[0].n,2);
 }finally{await db.close()}
});
test('database rejects orphan owners, invalid encrypted row states, oversized ciphertext and malformed audio reservations',async()=>{
 const db=await temporaryDatabase();
 try{
  await vault(db,user);
  await assert.rejects(vault(db,bad),/violates foreign key constraint/);
  const rid='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',nonce='a'.repeat(16),cipher='A'.repeat(32);
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_records(owner_id,record_id,kind,revision,nonce_b64,ciphertext_b64,sha256) VALUES($1,$2,$3,1,$4,$5,$6)',
   [user,rid,'unknown',nonce,cipher,sha]),/violates check constraint/);
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_records(owner_id,record_id,kind,revision,nonce_b64,ciphertext_b64,sha256) VALUES($1,$2,$3,1,$4,$5,$6)',
   [user,rid,'folio',nonce,'b'.repeat(32801),sha]),/violates check constraint/);
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_records(owner_id,record_id,kind,revision,nonce_b64,ciphertext_b64,sha256) VALUES($1,$2,$3,1,$4,$5,$6)',
   [user,rid,'folio',nonce,cipher,sha.toUpperCase()]),/violates check constraint/);
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_audio_parts(owner_id,audio_id,part_index,cipher_sha256,size_bytes) VALUES($1,$2,16,$3,17)',
   [user,rid,sha]),/violates check constraint/);
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_audio_parts(owner_id,audio_id,part_index,cipher_sha256,size_bytes) VALUES($1,$2,0,$3,2097169)',
   [user,rid,sha]),/violates check constraint/);
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_audio_parts(owner_id,audio_id,part_index,cipher_sha256,size_bytes,verified) VALUES($1,$2,0,$3,100,true)',
   [user,rid,sha]),/violates check constraint/);
  let count=await db.query('SELECT count(*)::int AS n FROM my_grass_cloud_records');
  assert.equal(count.rows[0].n,0);
  count=await db.query('SELECT count(*)::int AS n FROM my_grass_cloud_audio_parts');
  assert.equal(count.rows[0].n,0);
 }finally{await db.close()}
});
test('server gates fail closed for incomplete legal/regional approval and every Preview environment',()=>{
 const normal={VERCEL_ENV:'production',MY_GRASS_CLOUD_ENABLED:'1',
  MY_GRASS_CLOUD_REGION_APPROVED:'1',MY_GRASS_CLOUD_LEGAL_REVIEWED:'1',
  MY_GRASS_AUDIO_STORE_APPROVED:'1'};
 assert.equal(domain.featureEnabled(normal),true);
 assert.equal(audio.enabled(normal),true);
 for(const key of ['MY_GRASS_CLOUD_ENABLED','MY_GRASS_CLOUD_REGION_APPROVED','MY_GRASS_CLOUD_LEGAL_REVIEWED']){
  assert.equal(domain.featureEnabled({...normal,[key]:'0'}),false);
  assert.equal(audio.enabled({...normal,[key]:'0'}),false);
 }
 assert.equal(audio.enabled({...normal,MY_GRASS_AUDIO_STORE_APPROVED:'0'}),false);
 for(const env of ['preview','development','test','']){
  assert.equal(domain.featureEnabled({...normal,VERCEL_ENV:env}),false);
  assert.equal(audio.enabled({...normal,VERCEL_ENV:env}),false);
 }
});
test('a failed migration transaction leaves no half-created vault on synthetic isolated engine',async()=>{
 const db=new PGlite();
 try{
  await db.exec('CREATE TABLE pasture_users(id uuid PRIMARY KEY)');
  await db.query('INSERT INTO pasture_users(id) VALUES($1)',[user]);
  await assert.rejects(db.exec('BEGIN; '+records+' INSERT INTO my_grass_cloud_vaults(owner_id,salt_b64,verify_nonce_b64,verify_ciphertext_b64,verify_sha256) VALUES('+
   "'"+user+"','x','bad','wrong','bad'); COMMIT;"));
  // After a transaction rollback, we never falsely treat the schema as deployed.
  await db.exec('ROLLBACK;').catch(()=>{});
  const tables=await db.query("SELECT to_regclass('public.my_grass_cloud_vaults') AS vault");
  assert.equal(tables.rows[0].vault,null);
 }finally{await db.close()}
});
