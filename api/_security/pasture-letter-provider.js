'use strict';
const domain=require('./pasture-auth-domain');
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(v);
const states=new Set(['sent','delivered','delivery_delayed','bounced','complained','suppressed','failed','opened','clicked','queued','scheduled','canceled']);
function config(env){
 const key=env.RESEND_API_KEY,from=env.PASTURE_EMAIL_FROM||env.EEBEE_EMAIL_FROM||env.STEWARDSHIP_EMAIL_FROM||env.EMAIL_FROM;
 if(!key||!from)throw Error('mail_not_configured');
 return {key,from};
}
function createProvider(env=process.env,transport=fetch){
 return {
  async deliver({to,subject,text,html,idempotencyKey}){
   const {key,from}=config(env);
   const christmas=/^pasture-christmas-2026\/[0-9a-f-]{36}$/.test(idempotencyKey);
   if(!domain.validEmail(to)||typeof text!=='string'||typeof subject!=='string'||(!christmas&&!/^pasture-welcome\/[0-9a-f-]{36}$/.test(idempotencyKey))||(christmas?typeof html!=='string':html!==undefined))throw Error('invalid_delivery');
   const r=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},body:JSON.stringify({from,to:[to],subject,text,...(christmas?{html}:{})}),signal:AbortSignal.timeout(3000)});
   if(!r.ok)throw Error('provider_unconfirmed');
   const data=await r.json();
   if(!validId(data?.id))throw Error('provider_unconfirmed');
   return {accepted:true,providerId:data.id};
  },
  async status(id){
   const {key}=config(env);
   if(!validId(id))throw Error('invalid_provider_id');
   const r=await transport('https://api.resend.com/emails/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(3000)});
   if(!r.ok)throw Error('provider_status_unavailable');
   const data=await r.json(),event=data?.last_event;
   if(data?.id!==id||!states.has(event))throw Error('provider_status_unavailable');
   // Do not store open/click engagement events or use them to track residents.
   return ['opened','clicked'].includes(event)?null:event;
  }
 };
}
module.exports={createProvider,validId};
