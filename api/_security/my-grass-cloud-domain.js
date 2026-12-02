/* MY GRASS CLOUD protocol guard. No content decryption on the server. */
'use strict';
const crypto=require('node:crypto');
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SHA=/^[a-f0-9]{64}$/;
const MAX_RECORD_CIPHERTEXT=24*1024+16;
function invalid(message){const e=new Error(message);e.code='INVALID_CLOUD_REQUEST';throw e;}
function uuid(value){if(typeof value!=='string'||!UUID.test(value))invalid('invalid_record_id');return value.toLowerCase();}
function b64(value,max){
 if(typeof value!=='string'||value.length>Math.ceil(max/3)*4+4||value.length%4!==0||
  !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))invalid('invalid_encoding');
 const data=Buffer.from(value,'base64');
 if(data.length>max||data.toString('base64')!==value)invalid('noncanonical_encoding');
 return data;
}
function sha(cipher){
 return crypto.createHash('sha256').update(cipher).digest('hex');
}
function validateVault(value){
 if(!value||value.version!==1)invalid('unsupported_vault_version');
 const salt=b64(value.salt,16),nonce=b64(value.verifyNonce,12),cipher=b64(value.verifyCiphertext,128);
 if(salt.length!==16||nonce.length!==12||cipher.length<16||cipher.length>128||!SHA.test(value.verifySha256)||sha(cipher)!==value.verifySha256)
  invalid('invalid_vault');
 return {salt:value.salt,verifyNonce:value.verifyNonce,verifyCiphertext:value.verifyCiphertext,verifySha256:value.verifySha256};
}
function validateCommit(body){
 const recordId=uuid(body?.recordId),kind=body?.kind;
 if(!['folio','insight','manifest'].includes(kind))invalid('invalid_kind');
 if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0||body.expectedRevision>1_000_000)
  invalid('invalid_base_revision');
 const nonce=b64(body.nonce,12),cipher=b64(body.ciphertext,MAX_RECORD_CIPHERTEXT);
 if(nonce.length!==12||cipher.length<16||cipher.length>MAX_RECORD_CIPHERTEXT||!SHA.test(body.sha256)||sha(cipher)!==body.sha256)
  invalid('invalid_ciphertext');
 return {recordId,kind,expectedRevision:body.expectedRevision,nonce:body.nonce,ciphertext:body.ciphertext,sha256:body.sha256};
}
function validateTombstone(body){
 const recordId=uuid(body?.recordId);
 if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1||body.expectedRevision>1_000_000)
  invalid('invalid_base_revision');
 return {recordId,expectedRevision:body.expectedRevision};
}
function featureEnabled(env=process.env){
 // All gates must be set after regional legal review; never enabled for Vercel preview.
 return env.VERCEL_ENV==='production'&&env.MY_GRASS_CLOUD_ENABLED==='1'&&
  env.MY_GRASS_CLOUD_REGION_APPROVED==='1'&&env.MY_GRASS_CLOUD_LEGAL_REVIEWED==='1';
}
module.exports={uuid,b64,validateVault,validateCommit,validateTombstone,featureEnabled,MAX_RECORD_CIPHERTEXT};
