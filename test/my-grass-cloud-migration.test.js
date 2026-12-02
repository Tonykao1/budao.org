'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const migration=fs.readFileSync(require.resolve('../db/migrations/my-grass-cloud-phase1.sql'),'utf8');
const owner='11111111-2222-3333-4444-555555555555',other='99999999-2222-3333-4444-555555555555';
function uid(n){return 'aaaaaaaa-bbbb-cccc-dddd-'+n.toString(16).padStart(12,'0')}
const sha='a'.repeat(64);
test('isolated PostgreSQL migration enforces CAS, tombstones, ownership and hard 256-row limit',async()=>{
 const db=new PGlite();
 try{
  await db.exec('CREATE TABLE pasture_users(id uuid PRIMARY KEY);');
  await db.exec(migration);
  await db.query('INSERT INTO pasture_users (id) VALUES ($1::uuid),($2::uuid)',[owner,other]);
  await db.query('INSERT INTO my_grass_cloud_vaults(owner_id,salt_b64,verify_nonce_b64,verify_ciphertext_b64,verify_sha256) VALUES($1,$2,$3,$4,$5)',
   [owner,'a'.repeat(24),'b'.repeat(16),'c'.repeat(40),sha]);
  const first=uid(1),nonce='a'.repeat(16),cipher='A'.repeat(80);
  await db.query('INSERT INTO my_grass_cloud_records(owner_id,record_id,kind,revision,nonce_b64,ciphertext_b64,sha256) VALUES($1,$2,$3,1,$4,$5,$6)',
   [owner,first,'folio',nonce,cipher,sha]);
  let r=await db.query('SELECT count(*)::int AS n FROM my_grass_cloud_records WHERE owner_id=$1',[other]);
  assert.equal(r.rows[0].n,0);
  r=await db.query('UPDATE my_grass_cloud_records SET revision=revision+1 WHERE owner_id=$1 AND record_id=$2 AND revision=0 RETURNING revision',[owner,first]);
  assert.equal(r.rows.length,0);
  r=await db.query('UPDATE my_grass_cloud_records SET revision=revision+1 WHERE owner_id=$1 AND record_id=$2 AND revision=1 RETURNING revision',[owner,first]);
  assert.equal(r.rows[0].revision,2);
  await db.query('UPDATE my_grass_cloud_records SET revision=3,is_deleted=true,nonce_b64=NULL,ciphertext_b64=NULL,sha256=NULL WHERE owner_id=$1 AND record_id=$2',[owner,first]);
  await assert.rejects(db.query('UPDATE my_grass_cloud_records SET nonce_b64=$1 WHERE owner_id=$2 AND record_id=$3',[nonce,owner,first]));
  // Trigger must reject the next row after the fixed per-owner quota.
  const rows=Array.from({length:255},(_,i)=>"('"+owner+"','"+uid(i+2)+"','folio',1,'"+nonce+"','"+cipher+"','"+sha+"')").join(',');
  await db.exec('INSERT INTO my_grass_cloud_records(owner_id,record_id,kind,revision,nonce_b64,ciphertext_b64,sha256) VALUES '+rows+';');
  r=await db.query('SELECT count(*)::int AS n FROM my_grass_cloud_records WHERE owner_id=$1',[owner]);
  assert.equal(r.rows[0].n,256);
  await assert.rejects(db.query('INSERT INTO my_grass_cloud_records(owner_id,record_id,kind,revision,nonce_b64,ciphertext_b64,sha256) VALUES($1,$2,$3,1,$4,$5,$6)',
   [owner,uid(999),'folio',nonce,cipher,sha]),/my_grass_cloud_record_quota/);
 }finally{await db.close()}
});
