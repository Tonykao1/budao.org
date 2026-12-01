'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {makeHandler,fingerprint}=require('../api/_security/pasture-release-health')._test;
const row={project:'synthetic-project',branch:'synthetic-branch',database:'neondb',audit:true,limits:true,consent:true,events:true,outbox:true,budget:true,receipt:true};
function response(){return {setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this}}}
const env={VERCEL_ENV:'production',PASTURE_RELEASE_DB_FINGERPRINT:fingerprint(row)};
test('release probe returns only booleans, never identifiers or secrets',async()=>{
 const r=response();await makeHandler({env,db:()=>async sql=>{assert.match(sql,/current_setting/);assert.doesNotMatch(sql,/email_|SELECT \*/);return [row]}})({method:'GET'},r);
 assert.equal(r.code,200);assert.deepEqual(r.body,{ok:true,databaseMatched:true,schemaReady:true});
});
test('release probe fails closed on wrong branch and missing tables',async()=>{
 for(const [value,expected] of [[{...row,branch:'other'}, {ok:false,databaseMatched:false,schemaReady:false}],[{...row,outbox:false},{ok:true,databaseMatched:true,schemaReady:false}]]){
  const r=response();await makeHandler({env,db:()=>async()=>[value]})({method:'GET'},r);assert.deepEqual(r.body,expected);
 }
});
test('release probe preview, unset config, POST and db failure fail closed',async()=>{
 for(const [e,method,code] of [[{...env,VERCEL_ENV:'preview'},'GET',404],[{},'GET',404],[env,'POST',405],[env,'GET',503]]){
  const r=response();await makeHandler({env:e,db:()=>async()=>{throw Error('secret')}})({method},r);
  assert.equal(r.code,code);assert.deepEqual(r.body,{ok:false});
 }
});