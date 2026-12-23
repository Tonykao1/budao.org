'use strict';
const auth=require('./auth');
const {sendJson,requireJsonPost,requireSameOrigin}=require('./http');
const {consume}=require('./rate-limit');

module.exports=async function handle(req,res){
 const fail=(status,reason)=>sendJson(res,status,{ok:false,reason});
 if(!requireSameOrigin(req))return fail(403,'forbidden');
 const input=requireJsonPost(req,4096);
 if(input.error)return fail(input.status,input.error);
 if(!auth.managed())return fail(404,'production_only');
 try{
  const actor=await auth.getAuthenticatedPublisher(req);
  if(!actor)return fail(401,'login_again');
  // First rollout: only the existing steward can change credentials.
  if(!auth.isSteward(actor))return fail(403,'steward_only');
  if(!consume('tent-security:'+actor.id,30,60000))return fail(429,'limited');
  const b=input.body;
  const fields={overview:['action'],others:['action'],request:['action','current'],change:['action','current','next']};
  if(!Object.hasOwn(fields,b.action)||typeof b.action!=='string'||Object.keys(b).some(k=>!fields[b.action].includes(k)))return fail(400,'invalid_request');
  const result=await auth.accounts().control(actor,auth.resolveAccount(actor.username),b,
    auth.verifyHash,auth.dependencies(actor.username).length>0);
  if(result.signedOut)res.setHeader('Set-Cookie',auth.clearSessionCookie(true));
  return sendJson(res,200,{ok:true,username:actor.username,...result});
 }catch(e){
  if([400,401,403,409,429].includes(e.status)&&e.reason)return fail(e.status,e.reason);
  return fail(503,'unavailable');
 }
};
