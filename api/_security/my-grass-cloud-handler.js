'use strict';
const {requireJsonPost,requireSameOrigin,sendJson}=require('./http');
const {clientIp,consume}=require('./rate-limit');
const domain=require('./my-grass-cloud-domain');
const cloudStore=require('./my-grass-cloud-store');
const audioHandler=require('./my-grass-cloud-audio-handler').makeHandler();
const sessionDomain=require('./pasture-auth-domain');
const sessionStore=require('./pasture-auth-store');
const cardStore=require('./pasture-card-store');

// Deny all cloud reads/writes unless production, regional and legal gates are explicitly set.
async function authenticatedOwner(request,{auth=sessionDomain,sessions=sessionStore,cards=cardStore}={}){
 const token=auth.readCookie(request);
 if(!token)return null;
 const result=await sessions.sessionByTokenHash(auth.tokenHash(token));
 if(!result||result.user.status!=='ACTIVE')return null;
 const card=await cards.cardForUser(result.user.id);
 if(card?.status!=='ACTIVATED')return null;
 return result.user.id;
}
function httpsSameOrigin(request){
 if(!requireSameOrigin(request))return false;
 try{return new URL(String(request?.headers?.origin||'')).protocol==='https:'}
 catch(_){return false}
}
function makeHandler({enabled=domain.featureEnabled,identify=authenticatedOwner,store=cloudStore,rateLimit=consume,audio=audioHandler}={}){
 return async function handler(request,response){
  response.setHeader('Referrer-Policy','no-referrer');
  if(!enabled())return sendJson(response,503,{ok:false,reason:'cloud_sync_disabled'});
  if(request.method!=='GET'&&request.method!=='POST')
   return sendJson(response,405,{ok:false,reason:'method_not_allowed'});
  try{
   if(request.method==='POST'&&!httpsSameOrigin(request))
    return sendJson(response,403,{ok:false,reason:'forbidden_origin'});
   const owner=await identify(request);
   if(!owner)return sendJson(response,401,{ok:false,reason:'resident_card_required'});
   if(!rateLimit('my-grass-cloud:'+owner+':'+clientIp(request),30,60_000))
    return sendJson(response,429,{ok:false,reason:'rate_limited'});
   const url=new URL(request.url||'/api/my-grass-cloud','https://budao.org');
   if(request.method==='GET'){
    const action=url.searchParams.get('action')||'status';
    if(action==='status')return sendJson(response,200,{ok:true,
     vault:await store.vaultForOwner(owner),phase:'encrypted-records-only',
     originalAudioAvailable:false,automaticSyncAvailable:false});
    const vault=await store.vaultForOwner(owner);
    if(!vault)return sendJson(response,409,{ok:false,reason:'vault_not_initialized'});
    if(action==='audioStatus')return audio({owner,method:'GET',url,response});
     if(action==='list'){
     const after=url.searchParams.get('after');
     const cursor=after?domain.uuid(after):null;
     return sendJson(response,200,{ok:true,...await store.listRecords(owner,cursor)});
    }
    if(action==='get'){
     const id=domain.uuid(url.searchParams.get('recordId'));
     const record=await store.getRecord(owner,id);
     if(!record)return sendJson(response,404,{ok:false,reason:'record_not_found'});
     return sendJson(response,200,{ok:true,record});
    }
    return sendJson(response,400,{ok:false,reason:'unknown_action'});
   }
   const parsed=requireJsonPost(request,48*1024);
   if(parsed.error)return sendJson(response,parsed.status,{ok:false,reason:parsed.error});
   const body=parsed.body,action=body.action;
   if(action==='initVault'){
    const desc=domain.validateVault(body.vault);
    const created=await store.initializeVault(owner,desc);
    if(!created)return sendJson(response,409,{ok:false,reason:'vault_already_exists'});
    return sendJson(response,201,{ok:true,created:true});
   }
   if(!await store.vaultForOwner(owner))
    return sendJson(response,409,{ok:false,reason:'vault_not_initialized'});
   if(['audioLease','audioVerify','audioCommit'].includes(action))
     return audio({owner,method:'POST',url,body,response});
    if(action==='commit'){
    const input=domain.validateCommit(body);
    const result=await store.commit(owner,input);
    if(!result)return sendJson(response,409,{ok:false,reason:'revision_conflict'});
    return sendJson(response,200,{ok:true,recordId:input.recordId,...result});
   }
   if(action==='tombstone'){
    const input=domain.validateTombstone(body);
    const result=await store.tombstone(owner,input);
    if(!result)return sendJson(response,409,{ok:false,reason:'revision_conflict'});
    return sendJson(response,200,{ok:true,recordId:input.recordId,deleted:true,...result});
   }
   return sendJson(response,400,{ok:false,reason:'unknown_action'});
  }catch(error){
   if(error?.code==='INVALID_CLOUD_REQUEST')return sendJson(response,400,{ok:false,reason:error.message});
   if(error?.code==='DATABASE_NOT_CONFIGURED')return sendJson(response,503,{ok:false,reason:'database_not_configured'});
   // No database SQL, ciphertext, raw user IDs, or private audio in responses or logs.
   console.error('my-grass-cloud-failed',String(error?.code||'service_error'));
   return sendJson(response,503,{ok:false,reason:'cloud_sync_unavailable'});
  }
 };
}
const handler=makeHandler();
handler._test={makeHandler,authenticatedOwner};
module.exports=handler;
