/* R2 presigned object URL generator for MY GRASS CLOUD.
 * Pure, server-side only. NEVER expose R2 credentials or call this from browsers.
 * No real bucket is created or accessed, and no URLs are issued from live APIs.
 */
'use strict';
const crypto=require('node:crypto');
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const HASH=/^[a-f0-9]{64}$/;
const REGION='auto',SERVICE='s3';
const MAX_OBJECT_BYTES=2*1024*1024+16;
function fail(message){throw Error('R2 signature rejected: '+message)}
function validUuid(value){
 if(typeof value!=='string'||!UUID.test(value))fail('invalid object owner/audio identifier');
 return value.toLowerCase();
}
function validHash(value){if(typeof value!=='string'||!HASH.test(value))fail('invalid object SHA-256');return value}
function keyFor({owner,audioId,index,sha256}){
 const a=validUuid(owner),b=validUuid(audioId),hash=validHash(sha256);
 if(!Number.isSafeInteger(index)||index<0||index>=16)fail('invalid audio part index');
 // Immutable content-addressed object key; no user-controlled slash or traversal.
 return 'mygrass/v1/'+a+'/'+b+'/'+index+'/'+hash+'.enc';
}
function conf(env=process.env){
 const account=env.MY_GRASS_R2_ACCOUNT_ID,bucket=env.MY_GRASS_R2_BUCKET;
 const accessKeyId=env.MY_GRASS_R2_ACCESS_KEY_ID,secretAccessKey=env.MY_GRASS_R2_SECRET_ACCESS_KEY;
 if(typeof account!=='string'||!/^[a-f0-9]{32}$/i.test(account))fail('missing valid account');
 if(typeof bucket!=='string'||bucket.length>63||bucket.length<3||
    !/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(bucket)||bucket.includes('..'))fail('missing valid private bucket');
 if(typeof accessKeyId!=='string'||accessKeyId.length<12||accessKeyId.length>128||
    !/^[A-Za-z0-9_+=.\/@-]+$/.test(accessKeyId))fail('missing valid access key');
 if(typeof secretAccessKey!=='string'||secretAccessKey.length<32||secretAccessKey.length>256)fail('missing secret');
 return {account:account.toLowerCase(),bucket,accessKeyId,secretAccessKey};
}
function enc(value){return encodeURIComponent(String(value)).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}
function hmac(key,data){return crypto.createHmac('sha256',key).update(data).digest()}
function hash(data){return crypto.createHash('sha256').update(data).digest('hex')}
function signature({method,owner,audioId,index,sha256,contentLength,expiresSeconds=60,env=process.env,now=new Date()}){
 const verb=String(method||'').toUpperCase();
 if(!['GET','HEAD','PUT'].includes(verb))fail('invalid method');
 if(!Number.isSafeInteger(expiresSeconds)||expiresSeconds<10||expiresSeconds>120)fail('invalid short expiration');
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))fail('invalid issuance time');
 if(verb==='PUT'&&(!Number.isSafeInteger(contentLength)||contentLength<17||contentLength>MAX_OBJECT_BYTES))
  fail('encrypted chunk exceeds quota');
 const c=conf(env),objectKey=keyFor({owner,audioId,index,sha256});
 const host=c.account+'.r2.cloudflarestorage.com';
 const path='/'+enc(c.bucket)+'/'+objectKey.split('/').map(enc).join('/');
 const stamp=now.toISOString().replace(/[-:]|\.\d{3}/g,'');
 const date=stamp.slice(0,8),scope=date+'/'+REGION+'/'+SERVICE+'/aws4_request';
 const credential=c.accessKeyId+'/'+scope;
 const headers={host};
 if(verb==='PUT'){
  headers['content-length']=String(contentLength);
  headers['content-type']='application/octet-stream';
  headers['x-amz-checksum-sha256']=Buffer.from(sha256,'hex').toString('base64');
 }
 const headerNames=Object.keys(headers).sort();
 const signedHeaders=headerNames.join(';');
 const params={
  'X-Amz-Algorithm':'AWS4-HMAC-SHA256',
  'X-Amz-Content-Sha256':'UNSIGNED-PAYLOAD',
  'X-Amz-Credential':credential,
  'X-Amz-Date':stamp,
  'X-Amz-Expires':String(expiresSeconds),
  'X-Amz-SignedHeaders':signedHeaders
 };
 const query=Object.keys(params).sort().map(k=>enc(k)+'='+enc(params[k])).join('&');
 const canon=verb+'\n'+path+'\n'+query+'\n'+headerNames.map(k=>k+':'+headers[k]+'\n').join('')+'\n'+signedHeaders+'\nUNSIGNED-PAYLOAD';
 const stringToSign='AWS4-HMAC-SHA256\n'+stamp+'\n'+scope+'\n'+hash(canon);
 const signingKey=hmac(hmac(hmac(hmac('AWS4'+c.secretAccessKey,date),REGION),SERVICE),'aws4_request');
 const sig=hmac(signingKey,stringToSign).toString('hex');
 const url='https://'+host+path+'?'+query+'&X-Amz-Signature='+sig;
 // The response may include short-lived bearer URLs but MUST NEVER include credentials or signing secrets.
 const clientHeaders=verb==='PUT'?{
  'Content-Type':headers['content-type'],
  'x-amz-checksum-sha256':headers['x-amz-checksum-sha256']
 }:{};
 return Object.freeze({url,method:verb,headers:clientHeaders,expiresAt:new Date(now.getTime()+expiresSeconds*1000).toISOString(),
  objectKey,contentLength:verb==='PUT'?contentLength:null});
}
module.exports={signature,keyFor,MAX_OBJECT_BYTES,_test:{enc,conf}};
