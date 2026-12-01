'use strict';
// Internal delivery state machine only. No API, cron, or real transport is registered.
const store=require('./pasture-letter-store');
const {renderWelcome}=require('./pasture-letter-domain');
const {decrypt}=require('./pasture-steward')._test;
async function processOne(q,id,{env=process.env,deliver}={}){
 if(env.VERCEL_ENV!=='production'||env.PASTURE_LETTER_DELIVERY_ENABLED!=='1'||
    env.PASTURE_LETTER_UNSUBSCRIBE_ENABLED!=='1'||env.PASTURE_MAIL_CONSENT_ENABLED!=='1'||typeof deliver!=='function')return {state:'DISABLED'};
 const claim=await store.claim(q,id);
 if(!claim)return {state:'SKIPPED'};
 let row;
 try{row=await store.eligible(q,id)}catch(_){return {state:'CLAIMED'};}
 if(!row){await store.finish(q,id,'CANCELLED');return {state:'CANCELLED'};}
 let email,letter;
 try{email=decrypt(row,env);letter=renderWelcome(claim.token)}catch(_){await store.finish(q,id,'CANCELLED');return {state:'CANCELLED'};}
 // An external provider cannot share the DB transaction. Recheck as close to
 // handoff as possible; a withdrawal after handoff cannot retract a sent email.
 // Adapter must use stable idempotency key; never auto-retry uncertainty.
 try{
  const confirmed=await store.eligible(q,id);
  if(!confirmed){await store.finish(q,id,'CANCELLED');return {state:'CANCELLED'};}
  if(decrypt(confirmed,env)!==email){await store.finish(q,id,'CANCELLED');return {state:'CANCELLED'};}
 }catch(_){return {state:'CLAIMED'};}
 try{
  const result=await deliver({to:email,subject:letter.subject,text:letter.text,idempotencyKey:'pasture-welcome/'+id});
  if(result?.accepted!==true)throw Error('unconfirmed');
 }catch(_){
  try{await store.finish(q,id,'UNCERTAIN')}catch(_){}
  return {state:'UNCERTAIN'};
 }
 try{if(await store.finish(q,id,'SENT'))return {state:'SENT'}}catch(_){}
 return {state:'UNCERTAIN'};
}
module.exports={processOne};
