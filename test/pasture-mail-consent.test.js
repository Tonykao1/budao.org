'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {makeHandler,VERSION,NOTICE}=require('../api/_security/pasture-mail-consent')._test;
const env={VERCEL_ENV:'production',PASTURE_MAIL_CONSENT_ENABLED:'1'};
const user={id:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',status:'ACTIVE'};
const get={method:'GET',headers:{}};
const post={method:'POST',headers:{'content-type':'application/json',origin:'https://budao.org',host:'budao.org'},body:{action:'setPreference',subscribed:true,consentVersion:VERSION}};
function res(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(b){this.body=b;return this}}}
function fixture(overrides={}){
 const calls=[];const handler=makeHandler({env,getResident:async()=>user,rate:()=>true,db:()=>async(sql,params)=>{calls.push({sql,params});return []},...overrides});
 return {calls,handler};
}
test('existing users default unsubscribed without creating records',async()=>{
 const {handler,calls}=fixture(),r=res();await handler(get,r);
 assert.equal(r.code,200);assert.equal(r.body.subscribed,false);assert.equal(r.body.notice,NOTICE);
 assert.equal(r.headers['Cache-Control'],'no-store');assert.equal(calls.length,1);assert.match(calls[0].sql,/^SELECT/);
});
test('anonymous, inactive, disabled and preview requests cannot access preference records',async()=>{
 for(const [overrides,status] of [[{getResident:async()=>null},401],[{getResident:async()=>({...user,status:'DISABLED'})},401],[{env:{}},503],[{env:{...env,VERCEL_ENV:'preview'}},503]]){
  const {handler,calls}=fixture(overrides),r=res();await handler(get,r);assert.equal(r.code,status);assert.equal(calls.length,0);
 }
});
test('explicit boolean and current version required; forged resident ID rejected',async()=>{
 for(const body of [{...post.body,subscribed:'true'},{...post.body,consentVersion:'old'},{...post.body,userId:'someone-else'},{action:'setPreference',consentVersion:VERSION}]){
  const {handler,calls}=fixture(),r=res();await handler({...post,body},r);assert.equal(r.code,400);assert.equal(calls.length,0);
 }
});
test('cross-origin and rate-limited mutations rejected',async()=>{
 for(const [req,overrides,status] of [[{...post,headers:{...post.headers,origin:'https://else.test'}},{},403],[post,{rate:()=>false},429]]){
  const {handler,calls}=fixture(overrides),r=res();await handler(req,r);assert.equal(r.code,status);assert.equal(calls.length,0);
 }
});
test('opt-in and withdrawal are atomic and use authenticated resident only',async()=>{
 for(const subscribed of [true,false]){
  const {handler,calls}=fixture(),r=res();await handler({...post,body:{...post.body,subscribed}},r);
  assert.equal(r.code,200);assert.equal(r.body.subscribed,subscribed);assert.equal(calls.length,1);
  assert.match(calls[0].sql,/WITH changed AS .*INSERT INTO pasture_mail_preferences.*INSERT INTO pasture_mail_consent_events/);
  assert.deepEqual(calls[0].params,[user.id,subscribed,VERSION]);
 }
});
test('database failure cannot report consent saved',async()=>{
 const {handler}=fixture({db:()=>async()=>{throw Error('unavailable')}}),r=res();await handler(post,r);
 assert.equal(r.code,503);assert.equal(r.body.ok,false);
});

test('outdated consent never counts as current opt-in',async()=>{
 const {handler}=fixture({db:()=>async()=>[{subscribed:true,consentVersion:'old'}]}),r=res();await handler(get,r);assert.equal(r.body.subscribed,false);
});

test('language choice is independently saved for the current resident only',async()=>{
 const {handler,calls}=fixture(),r=res();
 await handler({...post,body:{action:'setLanguage',locale:'ja'}},r);
 assert.equal(r.code,200);assert.equal(r.body.locale,'ja');
 assert.equal(calls.length,1);assert.match(calls[0].sql,/INSERT INTO pasture_mail_locale_preferences/);
 assert.doesNotMatch(calls[0].sql,/pasture_mail_consent_events|pasture_letter_outbox/);
 assert.deepEqual(calls[0].params,[user.id,'ja']);
});
test('language is whitelisted and cannot be used to modify another resident',async()=>{
 for(const body of [{action:'setLanguage',locale:'fr'},{action:'setLanguage',locale:'en',userId:'forged'}]){
  const {handler,calls}=fixture(),r=res();await handler({...post,body},r);
  assert.equal(r.code,400);assert.equal(calls.length,0);
 }
});
test('withdrawal cancels only unclaimed welcome jobs in the same statement',async()=>{
 const {handler,calls}=fixture(),r=res();await handler({...post,body:{...post.body,subscribed:false}},r);
 assert.equal(r.code,200);assert.match(calls[0].sql,/UPDATE pasture_letter_outbox o SET state='CANCELLED'/);assert.match(calls[0].sql,/o.claimed_at IS NULL/);
});
