'use strict';
// Steward-only resident directory. No subscription inference or bulk email export.
const crypto = require('node:crypto');
const {getAuthenticatedPublisher,isSteward,authenticateCredentials}=require('./auth');
const {requireJsonPost,requireSameOrigin,sendJson}=require('./http');
const {consume,clientIp}=require('./rate-limit');
const {reserve}=require('./pasture-steward-rate');
const domain=require('./pasture-auth-domain');
const {getDatabaseUrl}=require('../../db/client');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function decrypt(row,env=process.env){
  const secret=env.PASTURE_EMAIL_ENCRYPTION_SECRET||env.PASTURE_SESSION_SECRET||env.BUDAO_SESSION_SECRET;
  if(!secret||secret.length<32)throw Error('encryption_unavailable');
  const key=crypto.createHash('sha256').update('budao-pasture-email:v1:'+secret).digest();
  const nonce=Buffer.from(row.email_nonce,'base64url'),tag=Buffer.from(row.email_tag,'base64url');
  if(nonce.length!==12||tag.length!==16)throw Error('invalid_ciphertext');
  const cipher=crypto.createDecipheriv('aes-256-gcm',key,nonce);
  cipher.setAuthTag(tag);
  const email=Buffer.concat([cipher.update(Buffer.from(row.email_ciphertext,'base64url')),cipher.final()]).toString('utf8');
  if(!domain.validEmail(email)||domain.maskEmail(email)!==row.email_masked||
     !domain.safeEqual(domain.emailHash(email,env),row.email_hash))throw Error('email_integrity');
  return email;
}
function enabled(env){return env.VERCEL_ENV==='production'&&env.PASTURE_STEWARD_ENABLED==='1';}
function makeHandler(deps={}){
  const env=deps.env||process.env, auth=deps.auth||getAuthenticatedPublisher,
    verify=deps.verify||authenticateCredentials, rate=deps.rate||consume, durableRate=deps.durableRate||reserve;
  const db=deps.db||(()=>require('@neondatabase/serverless').neon(getDatabaseUrl()));
  return async function(request,response){
    const reply=(status,body)=>sendJson(response,status,body);
    const operator=auth(request);
    if(!isSteward(operator))return reply(403,{ok:false,reason:'forbidden'});
    if(!enabled(env))return reply(503,{ok:false,reason:'steward_disabled'});
    try{
      if(request.method==='GET'){
        const url=new URL(request.url||'/api/pasture-auth','https://budao.org');
        const raw=url.searchParams.get('page')||'1';
        if(!/^[1-9]\d{0,3}$/.test(raw))return reply(400,{ok:false,reason:'invalid_page'});
        const page=Number(raw),q=db();
        const view=url.searchParams.get('view')||'residents';
        if(view==='audit'){
          const events=await q("SELECT id,operator_id AS \"operatorId\",resident_id AS \"residentId\",action,purpose,created_at AS \"createdAt\" FROM pasture_steward_audit ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET $1",[(page-1)*50]);
          return reply(200,{ok:true,events:events.slice(0,50),page,hasNext:events.length>50});
        }
        if(view==='letters'){
          const summary=(await q("SELECT count(*)::int AS total,count(*) FILTER(WHERE state='QUEUED')::int AS queued,count(*) FILTER(WHERE state='CLAIMED')::int AS claimed,count(*) FILTER(WHERE state='SENT' AND provider_id IS NOT NULL)::int AS accepted,count(*) FILTER(WHERE state='SENT' AND provider_event='delivered')::int AS delivered,count(*) FILTER(WHERE state='SENT' AND provider_event IN ('bounced','failed','suppressed','canceled','complained'))::int AS failed,count(*) FILTER(WHERE state='UNCERTAIN')::int AS uncertain,count(*) FILTER(WHERE state='CANCELLED')::int AS cancelled FROM pasture_letter_outbox WHERE letter_key='welcome-v1'"))[0];
          const entries=await q("SELECT u.email_masked AS \"emailMasked\",o.state,o.delivery_locale AS locale,o.created_at AS \"createdAt\",o.sent_at AS \"sentAt\",o.provider_event AS \"providerEvent\",o.provider_checked_at AS \"checkedAt\" FROM pasture_letter_outbox o JOIN pasture_users u ON u.id=o.user_id WHERE o.letter_key='welcome-v1' ORDER BY o.created_at DESC,o.id DESC LIMIT 51 OFFSET $1",[(page-1)*50]);
          return reply(200,{ok:true,summary,letters:entries.slice(0,50),page,hasNext:entries.length>50,deliveryEnabled:env.PASTURE_LETTER_DELIVERY_ENABLED==='1'&&env.PASTURE_LETTER_FREE_PLAN_CONFIRMED==='1'});
        }
        if(view==='subscribers'){
          if(env.PASTURE_MAIL_CONSENT_ENABLED!=='1')return reply(503,{ok:false,reason:'consent_disabled'});
          const entries=await q("SELECT u.email_masked AS \"emailMasked\",p.changed_at AS \"subscribedAt\" FROM pasture_mail_preferences p JOIN pasture_users u ON u.id=p.user_id WHERE p.subscribed AND p.consent_version='pasture-letter-v1' AND u.status='ACTIVE' ORDER BY p.changed_at DESC,u.id DESC LIMIT 51 OFFSET $1",[(page-1)*50]);
          return reply(200,{ok:true,subscribers:entries.slice(0,50),page,hasNext:entries.length>50});
        }
        if(view!=='residents')return reply(400,{ok:false,reason:'invalid_view'});
        // Both queries project only explicitly permitted fields; card ledger is authoritative.
        const stats=(await q("SELECT count(*)::int AS total,count(*) FILTER(WHERE status='ACTIVE')::int AS active,count(*) FILTER(WHERE created_at >= date_trunc('day',now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai')::int AS today,count(*) FILTER(WHERE created_at >= now()-interval '7 days')::int AS recent,(SELECT count(*)::int FROM pasture_sheep) AS sheep,(SELECT count(*)::int FROM pasture_cards WHERE status='ACTIVATED') AS cards FROM pasture_users"))[0];
        const rows=await q("SELECT u.id,u.email_masked AS \"emailMasked\",u.status,u.created_at AS \"createdAt\",EXISTS(SELECT 1 FROM pasture_sheep s WHERE s.user_id=u.id) AS \"hasSheep\",EXISTS(SELECT 1 FROM pasture_cards c WHERE c.activated_by_user_id=u.id AND c.status='ACTIVATED') AS \"cardActivated\" FROM pasture_users u ORDER BY u.created_at DESC,u.id DESC LIMIT 50 OFFSET $1",[(page-1)*50]);
        let subscriptions=null;
        if(env.PASTURE_MAIL_CONSENT_ENABLED==='1'){
          try{
            const result=(await q("SELECT count(*) FILTER(WHERE p.subscribed AND p.consent_version='pasture-letter-v1' AND u.status='ACTIVE')::int AS subscribed FROM pasture_users u LEFT JOIN pasture_mail_preferences p ON p.user_id=u.id"))[0];
            subscriptions={subscribed:result.subscribed};
          }catch(_){subscriptions={unavailable:true};}
        }
        return reply(200,{ok:true,stats,page,pageSize:50,residents:rows,subscriptions,revealEnabled:env.PASTURE_STEWARD_REVEAL_ENABLED==='1'});
      }
      const parsed=requireJsonPost(request,4096);
      if(parsed.error)return reply(parsed.status,{ok:false,reason:parsed.error});
      if(!requireSameOrigin(request))return reply(403,{ok:false,reason:'forbidden'});
      if(env.PASTURE_STEWARD_REVEAL_ENABLED!=='1')return reply(503,{ok:false,reason:'reveal_disabled'});
      const {action,userId,password,purpose}=parsed.body;
      if(action!=='revealEmail'||!uuid.test(String(userId||''))||typeof password!=='string'||!password||password.length>256||
         !['account_support','account_security'].includes(purpose))return reply(400,{ok:false,reason:'invalid_request'});
      if(!rate('pasture-steward-reveal:'+operator.id+':'+clientIp(request),5,15*60_000))return reply(429,{ok:false,reason:'rate_limited'});
      const q=db();
      if(!await durableRate(q,operator.id))return reply(429,{ok:false,reason:'rate_limited'});
      const confirmed=verify(operator.username,password);
      if(!isSteward(confirmed)||confirmed.id!==operator.id)return reply(401,{ok:false,reason:'reauth_required'});
      const rows=await q("SELECT email_ciphertext,email_nonce,email_tag,email_masked,email_hash FROM pasture_users WHERE id=$1::uuid",[userId]);
      if(!rows[0])return reply(404,{ok:false,reason:'not_found'});
      const email=decrypt(rows[0],env);
      // Fail closed if the migration or audit insert has not succeeded.
      await q("INSERT INTO pasture_steward_audit(operator_id,resident_id,action,purpose) VALUES($1,$2::uuid,'REVEAL_EMAIL',$3)",[operator.id,userId,purpose]);
      return reply(200,{ok:true,email});
    }catch(_){return reply(503,{ok:false,reason:'service_unavailable'});}
  };
}
module.exports=makeHandler();
module.exports._test={decrypt,enabled,makeHandler};
