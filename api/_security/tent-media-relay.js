"use strict";
const {isSteward}=require("./auth");
const {mutateInTransaction,uuid,fail}=require("./tent-media-store");
const {prepareImage}=require("./tent-media-image");
function requireSteward(actor){if(!isSteward(actor))fail(403,"relay_forbidden");}
async function listRelay(db,actor) {
  requireSteward(actor);
  const {rows}=await db.query(`SELECT b.id,b.title,b.location,b.activity_date::text AS date,b.expected_count AS expected,
    CASE WHEN b.claimed_album_id IS NOT NULL THEN b.expected_count ELSE count(i.position)::int END AS received,b.claimed_album_id AS album
    FROM tent_media_relay_batches b LEFT JOIN tent_media_relay_items i ON i.batch_id=b.id
    WHERE b.expires_at>now() AND (b.claimed_by IS NULL OR b.claimed_by=$1)
    GROUP BY b.id ORDER BY b.created_at DESC LIMIT 30`,[actor.id]);
  const {rows:[expired]}=await db.query(`SELECT count(DISTINCT b.id)::int AS batches,count(i.position)::int AS photos
    FROM tent_media_relay_batches b JOIN tent_media_relay_items i ON i.batch_id=b.id
    WHERE b.claimed_album_id IS NULL AND b.expires_at<=now()`);
  return {batches:rows,expired};
}
async function importRelay(db,actor,body) {
  requireSteward(actor);
  if(!uuid.test(body.batch||""))fail(400,"invalid_relay");
  if(body.consent!==true)fail(400,"consent_required");
  await db.query("BEGIN");
  try{
    const {rows:[batch]}=await db.query("SELECT * FROM tent_media_relay_batches WHERE id=$1 FOR UPDATE",[body.batch]);
    if(!batch)fail(404,"relay_missing");
    if(batch.claimed_album_id){
      if(batch.claimed_by!==actor.id)fail(403,"relay_forbidden");
      const {rows:[album]}=await db.query("SELECT id,revision,state FROM tent_media_albums WHERE id=$1 AND owner_id=$2",[batch.claimed_album_id,actor.id]);
      if(!album)fail(409,"relay_inconsistent");
      await db.query("COMMIT");
      return {...album,recovered:true};
    }
    const {rows:[valid]}=await db.query("SELECT expires_at>now() AS active FROM tent_media_relay_batches WHERE id=$1",[batch.id]);
    if(!valid.active)fail(410,"relay_expired");
    const {rows:items}=await db.query("SELECT position,sha256,alt,caption,payload FROM tent_media_relay_items WHERE batch_id=$1 ORDER BY position",[batch.id]);
    if(items.length!==batch.expected_count || items.some((i,n)=>i.position!==n))fail(409,"relay_incomplete");
    const {rows:[date]}=await db.query("SELECT activity_date::text AS date FROM tent_media_relay_batches WHERE id=$1",[batch.id]);
    let album=await mutateInTransaction(db,actor,{action:"create",title:batch.title,location:batch.location,date:date.date});
    for(const item of items){
      const payload=Buffer.from(item.payload);
      let image;
      try{image=await prepareImage({data:payload.toString("base64"),sha256:item.sha256});}
      catch{fail(400,"invalid_image");}
      album=await mutateInTransaction(db,actor,{action:"upload",album:album.id,revision:album.revision,alt:item.alt,caption:item.caption,consent:true},image);
    }
    await db.query("UPDATE tent_media_relay_batches SET claimed_album_id=$1,claimed_by=$2 WHERE id=$3",[album.id,actor.id,batch.id]);
    // Once durable media objects are inserted in this transaction, discard the redundant inbox payloads.
    await db.query("DELETE FROM tent_media_relay_items WHERE batch_id=$1",[batch.id]);
    await db.query("COMMIT");
    return {...album,recovered:false};
  }catch(error){await db.query("ROLLBACK");throw error;}
}
async function purgeExpiredRelay(db,actor,body){
  requireSteward(actor);
  if(body.confirm!==true)fail(400,"confirmation_required");
  await db.query("BEGIN");
  try{
    // Lock eligible batches before deleting their redundant expired payloads.
    // Keep manifests as expiry/claim records; never touch imported albums.
    const {rows:removed}=await db.query(`WITH expired AS (
      SELECT id FROM tent_media_relay_batches
      WHERE claimed_album_id IS NULL AND expires_at<=now()
      ORDER BY id FOR UPDATE
    )
    DELETE FROM tent_media_relay_items i USING expired e
    WHERE i.batch_id=e.id RETURNING i.batch_id`);
    await db.query("COMMIT");
    return {purged:removed.length,batches:new Set(removed.map(r=>r.batch_id)).size};
  }catch(error){await db.query("ROLLBACK");throw error;}
}
module.exports={listRelay,importRelay,purgeExpiredRelay};
