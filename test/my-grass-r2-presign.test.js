'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const signer=require('../api/_security/my-grass-r2-presign.js');
const OWNER='11111111-2222-3333-4444-555555555555';
const OTHER='99999999-2222-3333-4444-555555555555';
const AUDIO='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const hash='1a'.repeat(32);
const env={
 MY_GRASS_R2_ACCOUNT_ID:'0123456789abcdef0123456789abcdef',
 MY_GRASS_R2_BUCKET:'test-private-voices',
 MY_GRASS_R2_ACCESS_KEY_ID:'EXAMPLEACCESSKEYTEST123',
 MY_GRASS_R2_SECRET_ACCESS_KEY:'EXAMPLE_SECRET_FOR_SYNTHETIC_TESTS_ONLY_12345678'
};
const time=new Date('2026-12-02T08:09:10.000Z');
const encode=v=>encodeURIComponent(v).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const hmac=(k,v)=>crypto.createHmac('sha256',k).update(v).digest();
function independentCheck(value,method,headers){
 const parsed=new URL(value.url);
 const p=parsed.searchParams;
 const date=p.get('X-Amz-Date').slice(0,8),scope=date+'/auto/s3/aws4_request';
 const query=[...p.entries()].filter(([k])=>k!=='X-Amz-Signature')
  .sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>encode(k)+'='+encode(v)).join('&');
 const signedNames=p.get('X-Amz-SignedHeaders').split(';');
 const canonicalHeaders=signedNames.map(k=>k+':'+(k==='host'?parsed.host:headers[k])+'\n').join('');
 const canonical=method+'\n'+parsed.pathname+'\n'+query+'\n'+canonicalHeaders+'\n'+signedNames.join(';')+'\nUNSIGNED-PAYLOAD';
 const requestHash=crypto.createHash('sha256').update(canonical).digest('hex');
 const str='AWS4-HMAC-SHA256\n'+p.get('X-Amz-Date')+'\n'+scope+'\n'+requestHash;
 const derived=hmac(hmac(hmac(hmac('AWS4'+env.MY_GRASS_R2_SECRET_ACCESS_KEY,date),'auto'),'s3'),'aws4_request');
 return hmac(derived,str).toString('hex')===p.get('X-Amz-Signature');
}
test('R2 SigV4 presigned PUT binds owner, immutable ciphertext SHA, exact size and 60-second URL',()=>{
 const value=signer.signature({method:'PUT',owner:OWNER,audioId:AUDIO,index:2,sha256:hash,
  contentLength:524288,expiresSeconds:60,env,now:time});
 const url=new URL(value.url);
 assert.equal(url.protocol,'https:');
 assert.equal(url.host,env.MY_GRASS_R2_ACCOUNT_ID+'.r2.cloudflarestorage.com');
 assert.equal(url.pathname,'/'+env.MY_GRASS_R2_BUCKET+'/mygrass/v1/'+OWNER+'/'+AUDIO+'/2/'+hash+'.enc');
 assert.equal(url.searchParams.get('X-Amz-Expires'),'60');
 assert.match(url.searchParams.get('X-Amz-SignedHeaders'),/content-length/);
 assert.equal(value.headers['Content-Type'],'application/octet-stream');
 assert.equal(value.headers['x-amz-checksum-sha256'],Buffer.from(hash,'hex').toString('base64'));
 assert.equal(value.expiresAt,'2026-12-02T08:10:10.000Z');
 assert.equal(independentCheck(value,'PUT',{...Object.fromEntries(Object.entries(value.headers).map(([k,v])=>[k.toLowerCase(),v])),
  'content-length':'524288'}),true);
 assert.ok(!value.url.includes(env.MY_GRASS_R2_SECRET_ACCESS_KEY));
});
test('signature changes with method, checksum, length and path and is not a general bearer token',()=>{
 const signed=signer.signature({method:'PUT',owner:OWNER,audioId:AUDIO,index:0,sha256:hash,contentLength:100,env,now:time});
 const headers={'content-length':'100','content-type':'application/octet-stream','x-amz-checksum-sha256':Buffer.from(hash,'hex').toString('base64')};
 assert.equal(independentCheck(signed,'PUT',headers),true);
 assert.equal(independentCheck(signed,'GET',headers),false);
 assert.equal(independentCheck(signed,'PUT',{...headers,'content-length':'101'}),false);
 assert.equal(independentCheck(signed,'PUT',{...headers,'x-amz-checksum-sha256':Buffer.from('b'.repeat(64),'hex').toString('base64')}),false);
 const changed={...signed,url:signed.url.replace('/'+OWNER+'/','/'+OTHER+'/')};
 assert.equal(independentCheck(changed,'PUT',headers),false);
});
test('short-lived GET/HEAD are signed for only a private object and no upload metadata',()=>{
 for(const method of ['GET','HEAD']){
  const signed=signer.signature({method,owner:OWNER,audioId:AUDIO,index:0,sha256:hash,env,now:time,expiresSeconds:30});
  assert.equal(signed.method,method);assert.deepEqual(signed.headers,{});
  assert.equal(independentCheck(signed,method,{}),true);
 }
});
test('missing credentials, unapproved methods, traversal attempts and expensive chunks are rejected before signing',()=>{
 const input={method:'PUT',owner:OWNER,audioId:AUDIO,index:0,sha256:hash,contentLength:100,env,now:time};
 for(const mutation of [
  {env:{}},{method:'DELETE'},{owner:'../../other-account'},{audioId:'invalid'},
  {index:16},{sha256:'../traversal'},{contentLength:signer.MAX_OBJECT_BYTES+1},
  {expiresSeconds:3600},{expiresSeconds:0}
 ])assert.throws(()=>signer.signature({...input,...mutation}),/R2 signature rejected/);
 assert.throws(()=>signer.signature({...input,env:{...env,MY_GRASS_R2_ACCOUNT_ID:'https://host.evil'}}));
});
