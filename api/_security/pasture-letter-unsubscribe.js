'use strict';
const {requireJsonPost,requireSameOrigin,sendJson}=require('./http');
const {getDatabaseUrl}=require('../../db/client');
const {tokenHash}=require('./pasture-letter-domain');
const {unsubscribe}=require('./pasture-letter-store');
function makeHandler(deps={}){
 const env=deps.env||process.env;
 const db=deps.db||(()=>require('@neondatabase/serverless').neon(getDatabaseUrl()));
 return async(req,res)=>{
  const reply=(s,b)=>sendJson(res,s,b);
  if(env.VERCEL_ENV!=='production'||env.PASTURE_LETTER_UNSUBSCRIBE_ENABLED!=='1')return reply(503,{ok:false,reason:'unavailable'});
  const parsed=requireJsonPost(req,1024);if(parsed.error)return reply(parsed.status,{ok:false,reason:parsed.error});
  if(!requireSameOrigin(req))return reply(403,{ok:false,reason:'forbidden'});
  if(Object.keys(parsed.body).length!==1||!tokenHash(parsed.body.token))return reply(400,{ok:false,reason:'invalid_link'});
  try{
   const q=db();
   const changed=await unsubscribe(q,parsed.body.token)||await require('./pasture-christmas-2026').unsubscribe(q,parsed.body.token);
   // Do not expose email, user identity, or subscription details.
   return reply(200,{ok:true,changed});
  }catch(_){return reply(503,{ok:false,reason:'unavailable'});}
 };
}
module.exports=makeHandler();module.exports._test={makeHandler};
