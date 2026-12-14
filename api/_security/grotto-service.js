const {neon}=require('@neondatabase/serverless');
const {randomInt}=require('node:crypto');
const {getDatabaseUrl}=require('../../db/client');
const {requireSameOrigin,requireJsonPost,sendJson}=require('./http');
const scenes={
  'phase06-v2-hidden-sky.html': require('./grotto-scenes/phase06-v2-hidden-sky.json').join('\n'),
  'phase07-singing-stones.html': require('./grotto-scenes/phase07-singing-stones.json').join('\n'),
  'phase08-living-wall.html': require('./grotto-scenes/phase08-living-wall.json').join('\n'),
  'phase09-secret-garden.html': require('./grotto-scenes/phase09-secret-garden.json').join('\n'),
  'phase10-follow-the-light.html': require('./grotto-scenes/phase10-follow-the-light.json').join('\n'),
  'phase11-five-dimensions.html': require('./grotto-scenes/phase11-five-dimensions.json').join('\n'),
  'phase12-v4-living-flame.html': require('./grotto-scenes/phase12-v4-living-flame.json').join('\n')
};
function createHandler(getSql){
 let ready;
 return async function grotto(request,response,url,userId){
  const action=url.searchParams.get('grotto');
  if(request.method==='GET' && Object.hasOwn(scenes,action)){
    response.setHeader('Content-Type','text/html; charset=utf-8');
    response.setHeader('Cache-Control','private, no-store');
    response.setHeader('X-Frame-Options','SAMEORIGIN');
    return response.status(200).send(scenes[action]);
  }
  const read=['tree','candle'].includes(action) && request.method==='GET';
  if(!read){
    if(!['plant','light'].includes(action))return sendJson(response,404,{ok:false});
    const input=requireJsonPost(request);
    if(input.error)return sendJson(response,input.status,{ok:false});
    if(!requireSameOrigin(request))return sendJson(response,403,{ok:false});
  }
  const sql=getSql();
  if(!ready)ready=sql`CREATE TABLE IF NOT EXISTS pasture_grotto_state (
    user_id uuid PRIMARY KEY REFERENCES pasture_users(id) ON DELETE CASCADE,
    seed bigint, planted_at timestamptz, candle_zone text, candle_at timestamptz
  )`.catch(error=>{ready=null;throw error});
  await ready;
  if(action==='candle'){
    const [row]=await sql`SELECT now() AS clock,
      CASE WHEN (candle_at AT TIME ZONE candle_zone)::date =
        (now() AT TIME ZONE candle_zone)::date THEN candle_at END AS start,
      (((now() AT TIME ZONE candle_zone)::date + 1)::timestamp AT TIME ZONE candle_zone) AS renew
      FROM pasture_grotto_state WHERE user_id=${userId} AND candle_zone IS NOT NULL`;
    return sendJson(response,200,{start:row?.start?Date.parse(row.start):null,
      clock:row?Date.parse(row.clock):Date.now(),renew:row?Date.parse(row.renew):null});
  }
  if(action==='light'){
    let zone;
    try{zone=new Intl.DateTimeFormat('en',{timeZone:url.searchParams.get('zone')||'UTC'}).resolvedOptions().timeZone}
    catch{return sendJson(response,400,{ok:false})}
    const [row]=await sql`INSERT INTO pasture_grotto_state AS g(user_id,candle_zone,candle_at)
      VALUES(${userId},${zone},now()) ON CONFLICT(user_id) DO UPDATE SET
      candle_zone=coalesce(g.candle_zone,excluded.candle_zone),
      candle_at=CASE WHEN (g.candle_at AT TIME ZONE g.candle_zone)::date =
        (now() AT TIME ZONE g.candle_zone)::date THEN g.candle_at ELSE now() END
      RETURNING candle_at AS start, now() AS clock,
        (((now() AT TIME ZONE candle_zone)::date + 1)::timestamp AT TIME ZONE candle_zone) AS renew`;
    return sendJson(response,200,{start:Date.parse(row.start),renew:Date.parse(row.renew),clock:Date.parse(row.clock)});
  }
  const rows=read?await sql`SELECT seed,planted_at FROM pasture_grotto_state WHERE user_id=${userId}`:
    await sql`INSERT INTO pasture_grotto_state AS g(user_id,seed,planted_at)
      VALUES(${userId},${randomInt(4294967296)},now()) ON CONFLICT(user_id) DO UPDATE SET
      seed=coalesce(g.seed,excluded.seed),planted_at=coalesce(g.planted_at,excluded.planted_at)
      RETURNING seed,planted_at`;
  const row=rows[0];
  return sendJson(response,200,{tree:row?.seed!=null?{seed:Number(row.seed),plantedAt:Date.parse(row.planted_at)}:null});
};
}
module.exports=createHandler(()=>neon(getDatabaseUrl()));
module.exports.createHandler=createHandler;

