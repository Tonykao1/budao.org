'use strict';
const {neon}=require('@neondatabase/serverless');
const {getDatabaseUrl}=require('../../db/client');
// Test injection is private to Node/PGlite; the live service uses real Neon.
function makeStore({clientFactory}={}){
const client=clientFactory||(()=>neon(getDatabaseUrl()));
async function getPart(owner,audioId,index){
 const rows=await client()`SELECT cipher_sha256,size_bytes,verified
  FROM my_grass_cloud_audio_parts
  WHERE owner_id=${owner}::uuid AND audio_id=${audioId}::uuid AND part_index=${index}
  LIMIT 1`;
 if(!rows.length)return null;
 return {sha256:rows[0].cipher_sha256,size:Number(rows[0].size_bytes),verified:rows[0].verified===true};
}
async function reservePart(owner,{audioId,index,sha256,size}){
 const sql=client();
 const rows=await sql`INSERT INTO my_grass_cloud_audio_parts
 (owner_id,audio_id,part_index,cipher_sha256,size_bytes)
 VALUES (${owner}::uuid,${audioId}::uuid,${index},${sha256},${size})
 ON CONFLICT(owner_id,audio_id,part_index) DO NOTHING
 RETURNING cipher_sha256,size_bytes,verified`;
 if(rows.length)return {sha256:rows[0].cipher_sha256,size:Number(rows[0].size_bytes),verified:false};
 const existing=await getPart(owner,audioId,index);
 if(existing?.sha256!==sha256||existing.size!==size)return null;
 return existing;
}
async function markVerified(owner,{audioId,index,sha256,size}){
 const rows=await client()`UPDATE my_grass_cloud_audio_parts
 SET verified=true,verified_at=COALESCE(verified_at,now())
 WHERE owner_id=${owner}::uuid AND audio_id=${audioId}::uuid
   AND part_index=${index} AND cipher_sha256=${sha256} AND size_bytes=${size}
 RETURNING verified`;
 return rows.length===1;
}
async function listParts(owner,audioId){
 const rows=await client()`SELECT part_index,cipher_sha256,size_bytes,verified
 FROM my_grass_cloud_audio_parts
 WHERE owner_id=${owner}::uuid AND audio_id=${audioId}::uuid
 ORDER BY part_index`;
 return rows.map(r=>({index:Number(r.part_index),sha256:r.cipher_sha256,size:Number(r.size_bytes),verified:r.verified===true}));
}
async function reserveOperation(){
 const rows=await client()`INSERT INTO my_grass_cloud_r2_ops(month_start,reserved_count)
 VALUES ((date_trunc('month',now() AT TIME ZONE 'UTC'))::date,1)
 ON CONFLICT(month_start) DO UPDATE SET reserved_count=my_grass_cloud_r2_ops.reserved_count+1
 WHERE my_grass_cloud_r2_ops.reserved_count<100000
 RETURNING reserved_count`;
 return rows.length===1;
}
return Object.freeze({getPart,reservePart,markVerified,listParts,reserveOperation});
}
const live=makeStore();
module.exports={...live,_test:{makeStore}};
