const { requireJsonPost, requireSameOrigin, sendJson } = require('./http');
const { clientIp, consume } = require('./rate-limit');
const domain = require('./pasture-auth-domain');
const store = require('./pasture-auth-store');
const cardStore = require('./pasture-card-store');
const {getAuthenticatedPublisher,isSteward} = require('./auth');

module.exports = async function handler(request,response){
  const requestUrl=new URL(request.url||'/api/pasture-auth','https://budao.org');
  if(requestUrl.searchParams.has('mailbox'))return require('./pasture-mailbox')(request,response,requestUrl);
  if(requestUrl.searchParams.get('christmas2026')==='1')return require('./pasture-christmas-2026').handler(request,response);
  if(requestUrl.searchParams.get('releaseHealth')==='1')return require('./pasture-release-health')(request,response);
  if(requestUrl.searchParams.get('letterUnsubscribe')==='1')return require('./pasture-letter-unsubscribe')(request,response);
  if(requestUrl.searchParams.get('mailConsent')==='1')return require('./pasture-mail-consent')(request,response);
  if(requestUrl.searchParams.get('steward')==='1')return require('./pasture-steward')(request,response);
  try{
    await store.ensurePastureSchema();
    if(requestUrl.searchParams.has('grotto')){
      const resident=await authenticatedResident(request);
      if(!resident?.sheep) return sendJson(response,403,{ok:false,reason:'resident_required'});
      return await require('./grotto-service')(request,response,requestUrl,resident.id);
    }
    if(request.method==='GET'){
      const url=new URL(request.url||'/api/pasture-auth','https://budao.org');
      if(url.searchParams.has('esv')){
        response.setHeader('Cache-Control','private, no-store');
        const user=await authenticatedResident(request);
        if(!user?.sheep)return sendJson(response,403,{reason:'resident_required'});
        const card=await require('./grass-card')(user.id);
        const [code,body]=await require('./grass-esv').read({resident:user,card,reference:url.searchParams.get('esv'),consume});
        return sendJson(response,code,body);
      }
      if(url.searchParams.get('founderReviews')==='1'){
        if(!isSteward(await getAuthenticatedPublisher(request)))
          return sendJson(response,403,{ok:false,reason:'forbidden'});
        await cardStore.ensureCardSchema();
        return sendJson(response,200,{ok:true,claims:await cardStore.listFounderClaims()});
      }
      const resident=await authenticatedResident(request);
      if(!resident)return sendJson(response,200,{ok:true,user:null,card:null});
      if(url.searchParams.get('grass')==='1'){
        try{
          const card=await require('./grass-card')(resident.id);
          return sendJson(response,200,{ok:true,user:{...resident,cardActivated:card?.status==='ACTIVATED'},card,
            grass:require('./grass-release')(resident,card)});
        }catch{return sendJson(response,503,{ok:false,cardStatusUnavailable:true})}
      }
      // The existing login must continue working even if the new card ledger
      // is temporarily unavailable; unavailable is NOT the same as unissued.
      try{
        await cardStore.ensureCardSchema();
        const [card,founderClaim]=await Promise.all([
          cardStore.cardForUser(resident.id),cardStore.founderClaimForUser(resident.id)
        ]);
        return sendJson(response,200,{ok:true,
          user:{...resident,cardActivated:card?.status==='ACTIVATED'},
          card,founderClaim});
      }catch(error){
        console.error('pasture-card-read',String(error?.code||error?.message||error));
        return sendJson(response,200,{ok:true,user:resident,card:null,cardStatusUnavailable:true});
      }
    }
    const parsed=requireJsonPost(request);
    if(parsed.error)return sendJson(response,parsed.status,{ok:false,reason:parsed.error});
    if(!requireSameOrigin(request))return sendJson(response,403,{ok:false,reason:'forbidden'});
    if(!consume('pasture-ip:'+clientIp(request),30,60_000))return sendJson(response,429,{ok:false,reason:'rate_limited'});
    const action=String(parsed.body.action||'');
    if(action==='requestCode')return requestCode(request,response,parsed.body);
    if(action==='verifyCode')return verifyCode(request,response,parsed.body);
    if(action==='saveSheep')return saveSheep(request,response,parsed.body);
    if(action==='logout')return logout(request,response);
    if(action==='requestFounderCardReview')return requestFounderCardReview(request,response);
    if(action==='approveFounderCardReview')return approveFounderCardReview(request,response,parsed.body);
    return sendJson(response,400,{ok:false,reason:'unknown_action'});
  }catch(error){
    if(error?.code==='PASTURE_AUTH_NOT_CONFIGURED')return sendJson(response,503,{ok:false,reason:'auth_not_configured'});
    if(error?.code==='DATABASE_NOT_CONFIGURED')return sendJson(response,503,{ok:false,reason:'database_not_configured'});
    if(error?.code==='PASTURE_EMAIL_UNAVAILABLE')return sendJson(response,503,{ok:false,reason:'email_unavailable'});
    if(error?.code==='INVALID_SHEEP')return sendJson(response,400,{ok:false,reason:'invalid_sheep'});
    console.error('pasture-auth',String(error?.message||error));
    return sendJson(response,500,{ok:false,reason:'service_unavailable'});
  }
};

async function requestCode(request,response,body){
  const email=domain.normalizeEmail(body.email);
  if(!domain.validEmail(email))return sendJson(response,400,{ok:false,reason:'invalid_email'});
  const emailHash=domain.emailHash(email);
  if(!consume('pasture-email:'+emailHash,4,15*60_000))return sendJson(response,429,{ok:false,reason:'email_rate_limited'});
  const code=domain.createEmailCode();
  const expiresAt=new Date(Date.now()+domain.EMAIL_CODE_TTL_MS);
  await store.createVerification(emailHash,domain.codeHash(email,code),expiresAt);
  await sendVerificationEmail(email,code);
  return sendJson(response,200,{ok:true,sent:true,expiresInSeconds:domain.EMAIL_CODE_TTL_MS/1000});
}
async function verifyCode(request,response,body){
  const email=domain.normalizeEmail(body.email),code=String(body.code||'').replace(/\s+/g,'');
  if(!domain.validEmail(email)||!/^\d{6}$/.test(code))return sendJson(response,400,{ok:false,reason:'verification_invalid'});
  const verification=await store.latestVerification(domain.emailHash(email));
  if(!verification||verification.consumedAt||+new Date(verification.expiresAt)<=Date.now())return sendJson(response,400,{ok:false,reason:'verification_expired'});
  if(Number(verification.attempts)>=5)return sendJson(response,429,{ok:false,reason:'verification_locked'});
  await store.incrementVerificationAttempts(verification.id);
  if(!domain.safeEqual(verification.codeHash,domain.codeHash(email,code)))return sendJson(response,400,{ok:false,reason:'verification_invalid'});
  await store.consumeVerification(verification.id);
  const user=await store.findOrCreateUser(domain.emailHash(email),domain.maskEmail(email),domain.encryptEmail(email));
  if(!user||user.status!=='ACTIVE')return sendJson(response,403,{ok:false,reason:'account_unavailable'});
  const token=domain.createSessionToken(),expiresAt=new Date(Date.now()+domain.SESSION_TTL_SECONDS*1000),ua=String(request.headers?.['user-agent']||'').slice(0,180);
  await store.createSession(user.id,domain.tokenHash(token),expiresAt,ua);
  const sheep=await store.sheepForUser(user.id);
  const welcomePreference=await require('./pasture-welcome-entry').recordEntry(user.id,body);
  response.setHeader('Set-Cookie',domain.serializeSessionCookie(token,process.env.NODE_ENV!=='test'));
  return sendJson(response,200,{ok:true,user:domain.publicUser(user,sheep),needsSheep:!sheep,welcomePreference});
}
async function saveSheep(request,response,body){
  const resident=await authenticatedResident(request,true);
  if(!resident)return sendJson(response,401,{ok:false,reason:'unauthorized'});
  const result=await store.saveSheep(resident.id,domain.validateSheep(body));
  return sendJson(response,200,{ok:true,created:result.created,user:domain.publicUser(resident,result.sheep)});
}
async function logout(request,response){
  const token=domain.readCookie(request);if(token)await store.revokeSession(domain.tokenHash(token));
  response.setHeader('Set-Cookie',domain.clearSessionCookie(process.env.NODE_ENV!=='test'));
  return sendJson(response,200,{ok:true});
}
async function authenticatedResident(request,withoutSheep=false){
  const token=domain.readCookie(request);if(!token)return null;
  const row=await store.sessionByTokenHash(domain.tokenHash(token));if(!row)return null;
  const sheep=withoutSheep?null:await store.sheepForUser(row.user.id);
  return domain.publicUser(row.user,sheep);
}
async function sendVerificationEmail(email,code){
  if(process.env.NODE_ENV==='test'){global.__lastPastureEmail={email,code};return}
  const key=process.env.RESEND_API_KEY;
  const from=process.env.PASTURE_EMAIL_FROM||process.env.EEBEE_EMAIL_FROM||process.env.STEWARDSHIP_EMAIL_FROM||process.env.EMAIL_FROM;
  if(!key||!from){const e=new Error('pasture_email_unavailable');e.code='PASTURE_EMAIL_UNAVAILABLE';throw e}
  const result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from,to:email,subject:'你的数字牧场验证码',text:'你的数字牧场验证码是：'+code+'\n\n10 分钟内有效。验证以后，你会进入羊群，并在数字牧场里认出自己。\n\n若不是你本人操作，可以忽略这封邮件。'})});
  if(!result.ok){const e=new Error('pasture_email_unavailable');e.code='PASTURE_EMAIL_UNAVAILABLE';throw e}
}

async function requestFounderCardReview(request,response){
 const resident=await authenticatedResident(request);
 if(!resident)return sendJson(response,401,{ok:false,reason:'unauthorized'});
 await cardStore.ensureCardSchema();
 if(await cardStore.cardForUser(resident.id))
   return sendJson(response,409,{ok:false,reason:'already_bound'});
 const claim=await cardStore.createFounderClaim(resident.id);
 if(!claim)return sendJson(response,409,{ok:false,reason:'already_bound'});
 return sendJson(response,202,{ok:true,founderClaim:claim});
}
async function approveFounderCardReview(request,response,body){
 const operator=await getAuthenticatedPublisher(request);
 if(!isSteward(operator))return sendJson(response,403,{ok:false,reason:'forbidden'});
 const claimId=String(body.claimId||'');
 const reference=String(body.evidenceReference||'').trim();
 // Audit reference is a trace to independently reviewed historical evidence.
 // Never accept the demo activation password as a valid proof of ownership.
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claimId)
  || !/^[a-zA-Z0-9._:/#-]{8,160}$/.test(reference))
  return sendJson(response,400,{ok:false,reason:'invalid_review_reference'});
 await cardStore.ensureCardSchema();
 const approved=await cardStore.approveFounderClaim(claimId,operator.id,reference);
 if(!approved)return sendJson(response,409,{ok:false,reason:'already_resolved_or_conflict'});
 return sendJson(response,200,{ok:true,approved:true});
}

module.exports._test={requestCode,verifyCode,saveSheep,logout,authenticatedResident,sendVerificationEmail,requestFounderCardReview,approveFounderCardReview};
