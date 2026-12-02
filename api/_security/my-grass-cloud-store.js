'use strict';
// SQL access always scoped by a verified session owner, never caller-selected IDs.
const {neon}=require('@neondatabase/serverless');
const {getDatabaseUrl}=require('../../db/client');
const MAX_LIST=100;
// Only the synthetic test harness may inject a PGlite client. The live handler
// always uses the closed-over production connection factory.
function makeStore({clientFactory}={}){
const client=clientFactory||(()=>neon(getDatabaseUrl()));
async function vaultForOwner(owner){
 const rows=await client()`SELECT salt_b64,verify_nonce_b64,verify_ciphertext_b64,verify_sha256
  FROM my_grass_cloud_vaults WHERE owner_id=${owner}::uuid LIMIT 1`;
 if(!rows.length)return null;
 const v=rows[0];return {version:1,salt:v.salt_b64,verifyNonce:v.verify_nonce_b64,
  verifyCiphertext:v.verify_ciphertext_b64,verifySha256:v.verify_sha256};
}
async function initializeVault(owner,v){
 const rows=await client()`INSERT INTO my_grass_cloud_vaults
  (owner_id,salt_b64,verify_nonce_b64,verify_ciphertext_b64,verify_sha256)
  VALUES (${owner}::uuid,${v.salt},${v.verifyNonce},${v.verifyCiphertext},${v.verifySha256})
  ON CONFLICT(owner_id) DO NOTHING RETURNING owner_id`;
 return rows.length===1;
}
async function listRecords(owner,after){
 const sql=client(),rows=await sql`SELECT record_id,kind,revision,sha256,is_deleted,updated_at
  FROM my_grass_cloud_records
  WHERE owner_id=${owner}::uuid AND record_id > ${after||'00000000-0000-0000-0000-000000000000'}::uuid
  ORDER BY record_id ASC LIMIT ${MAX_LIST+1}`;
 const page=rows.slice(0,MAX_LIST);
 return {records:page.map(r=>({recordId:r.record_id,kind:r.kind,revision:Number(r.revision),
   sha256:r.is_deleted?null:r.sha256,deleted:r.is_deleted,updatedAt:r.updated_at})),
   nextCursor:rows.length>MAX_LIST?page[page.length-1].record_id:null};
}
async function getRecord(owner,id){
 const rows=await client()`SELECT record_id,kind,revision,nonce_b64,ciphertext_b64,sha256,is_deleted,updated_at
  FROM my_grass_cloud_records WHERE owner_id=${owner}::uuid AND record_id=${id}::uuid LIMIT 1`;
 if(!rows.length)return null;
 const r=rows[0];
 return {recordId:r.record_id,kind:r.kind,revision:Number(r.revision),
  nonce:r.is_deleted?null:r.nonce_b64,ciphertext:r.is_deleted?null:r.ciphertext_b64,
  sha256:r.is_deleted?null:r.sha256,deleted:r.is_deleted,updatedAt:r.updated_at};
}
async function commit(owner,item){
 const sql=client();
 // INSERT and CAS UPDATE are separate paths. An existing row is NEVER
 // overwritten by expectedRevision=0, and deletion cannot be silently undone.
 const rows=item.expectedRevision===0?
  await sql`INSERT INTO my_grass_cloud_records
   (owner_id,record_id,kind,revision,nonce_b64,ciphertext_b64,sha256)
   VALUES (${owner}::uuid,${item.recordId}::uuid,${item.kind},1,${item.nonce},${item.ciphertext},${item.sha256})
   ON CONFLICT(owner_id,record_id) DO NOTHING RETURNING revision,updated_at`
  :await sql`UPDATE my_grass_cloud_records SET
    revision=revision+1,kind=${item.kind},nonce_b64=${item.nonce},
    ciphertext_b64=${item.ciphertext},sha256=${item.sha256},updated_at=now()
    WHERE owner_id=${owner}::uuid AND record_id=${item.recordId}::uuid
      AND revision=${item.expectedRevision} AND is_deleted=false
    RETURNING revision,updated_at`;
 return rows.length?{revision:Number(rows[0].revision),updatedAt:rows[0].updated_at}:null;
}
async function tombstone(owner,{recordId,expectedRevision}){
 const rows=await client()`UPDATE my_grass_cloud_records SET
    revision=revision+1,nonce_b64=NULL,ciphertext_b64=NULL,sha256=NULL,
    is_deleted=true,updated_at=now()
   WHERE owner_id=${owner}::uuid AND record_id=${recordId}::uuid
     AND revision=${expectedRevision} AND is_deleted=false
   RETURNING revision,updated_at`;
 return rows.length?{revision:Number(rows[0].revision),updatedAt:rows[0].updated_at}:null;
}
return Object.freeze({vaultForOwner,initializeVault,listRecords,getRecord,commit,tombstone});
}
const live=makeStore();
module.exports={...live,_test:{makeStore}};
