const {getAuthenticatedPublisher,isSteward} = require("./auth");
const {requireSameOrigin,requireJsonPost,sendJson} = require("./http");
const {consume} = require("./rate-limit");
const {mutate,list,uuid,fail} = require("./tent-media-store");
let pool;
function database() {
  if (!process.env.TENT_MEDIA_DATABASE_URL) fail(503,"media_unconfigured");
  pool ||= new (require("pg").Pool)({connectionString:process.env.TENT_MEDIA_DATABASE_URL,max:2,connectionTimeoutMillis:4000,idleTimeoutMillis:10000});
  return pool;
}
function handler(getPool=database) {
  return async function media(req,res) {
    const query = new URL(req.url,"https://budao.org").searchParams;
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    let client;
    try {
      const actor = await getAuthenticatedPublisher(req);
      if (req.method === "GET") {
        const privateId = query.get("preview");
        if (query.has("preview") && !actor) fail(401,"unauthorized");
        if (query.has("photo") || query.has("preview")) {
          const id = privateId ?? query.get("photo");
          if (!uuid.test(id)) fail(404,"photo_missing");
          const {rows} = await getPool().query(`SELECT o.display FROM tent_media_objects o
            JOIN tent_media_assets a ON a.id=o.asset_id JOIN tent_media_albums t ON t.id=a.album_id
            WHERE a.id=$1 AND CASE WHEN $2 THEN (t.owner_id=$3 OR $4)
            ELSE (t.state='published' AND a.approved AND a.consent_confirmed) END`,
            [id,privateId !== null,actor?.id || "",isSteward(actor)]);
          if (!rows.length) fail(404,"photo_missing");
          res.setHeader("Content-Type","image/webp");
          return res.status(200).send(Buffer.from(rows[0].display));
        }
        // Owner-only, read-only receipt for recovery from a lost upload response.
        if (query.has("receipt")) {
          if (!actor) fail(401,"unauthorized");
          const albumId = query.get("album"), hash = query.get("receipt");
          if (!uuid.test(albumId || "") || !/^[a-f0-9]{64}$/.test(hash || "")) fail(400,"invalid_receipt");
          const {rows} = await getPool().query(`SELECT t.revision,t.state,a.id AS asset,a.alt_text AS alt,a.caption
            FROM tent_media_albums t LEFT JOIN tent_media_assets a ON a.album_id=t.id AND a.sha256=$3
            LEFT JOIN tent_media_objects o ON o.asset_id=a.id
            WHERE t.id=$1 AND t.owner_id=$2 AND (a.id IS NULL OR o.asset_id IS NOT NULL)`,[albumId,actor.id,hash]);
          if (!rows.length) fail(404,"album_missing");
          const row = rows[0];
          return sendJson(res,200,{id:albumId,revision:row.revision,state:row.state,asset:row.asset || null,alt:row.alt || null,caption:row.caption || null});
        }
        if(query.get("relay")==="pending") {
          if(!actor)fail(401,"unauthorized");
          if(!isSteward(actor))fail(403,"relay_forbidden");
          return sendJson(res,200,await require("./tent-media-relay").listRelay(getPool(),actor));
        }
        const publicFeed = query.get("feed") === "published";
        if (!actor && !publicFeed) fail(401,"unauthorized");
        return sendJson(res,200,await list(getPool(),publicFeed ? null : actor));
      }
      if (req.method !== "POST") fail(405,"method_not_allowed");
      if (!actor) fail(401,"unauthorized");
      if (!requireSameOrigin(req)) fail(403,"forbidden");
      const parsed = requireJsonPost(req,2850000);
      if (parsed.error) fail(parsed.status,parsed.error);
      if (!consume("tent-media:"+actor.id,60,60000)) fail(429,"rate_limited");
      const b = parsed.body;
      const db = getPool();
      if(b.action==="purge_expired_relay"){
        if(!isSteward(actor))fail(403,"relay_forbidden");
        client=await db.connect();
        return sendJson(res,200,await require("./tent-media-relay").purgeExpiredRelay(client,actor,b));
      }
      if(b.action==="import_relay"){
        if(!isSteward(actor))fail(403,"relay_forbidden");
        client=await db.connect();
        return sendJson(res,200,await require("./tent-media-relay").importRelay(client,actor,b));
      }
      let image;
      if (b.action === "upload") {
        if (!uuid.test(b.album)) fail(400,"invalid_album");
        const {rows} = await db.query("SELECT revision FROM tent_media_albums WHERE id=$1 AND owner_id=$2 AND state='draft'",[b.album,actor.id]);
        if (!rows.length) fail(403,"draft_required");
        if (rows[0].revision !== b.revision) fail(409,"revision_conflict");
        try { image = await require("./tent-media-image").prepareImage(b); }
        catch (error) { fail(400,error.message === "hash_mismatch" ? "hash_mismatch" : "invalid_image"); }
      }
      client = await db.connect();
      return sendJson(res,200,await mutate(client,actor,b,image));
    } catch (error) {
      return sendJson(res,error.status || 503,{reason:error.status ? error.message : "media_unavailable"});
    } finally { client?.release(); }
  };
}
module.exports = handler();
module.exports.handler = handler;
