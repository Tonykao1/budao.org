'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const auth=require('../api/_security/pasture-auth-domain');
const review=require('../api/_security/pasture-review-entitlement');
const secret='test-preview-review-secret-stronger-than-32-chars';
const env={PASTURE_SESSION_SECRET:secret,VERCEL_ENV:'preview',
 VERCEL_GIT_COMMIT_REF:'feat/my-grass-cuv-shen-bible-v1',
 PASTURE_GRASS_REVIEW_EMAIL:'  OWNER@example.com  '};
const user={id:'f949da22-ecde-433b-9a26-126ce4869260',status:'ACTIVE',
 emailHash:auth.emailHash('owner@example.com',env),cardActivatedAt:null};
test('single verified owner gets Preview review without fabricating card activation',()=>{
 assert.equal(review.isPreviewReviewer(user,env),true);
 assert.equal(auth.publicUser(user,null).cardActivated,false);
 assert.equal(review.isPreviewReviewer({...user,emailHash:auth.emailHash('other@example.com',env)},env),false);
 assert.equal(review.isPreviewReviewer({...user,status:'SUSPENDED'},env),false);
});
test('single-user reviewer cannot access production, another branch or unconfigured builds',()=>{
 assert.equal(review.isPreviewReviewer(user,{...env,VERCEL_ENV:'production'}),false);
 assert.equal(review.isPreviewReviewer(user,{...env,VERCEL_GIT_COMMIT_REF:'main'}),false);
 assert.equal(review.isPreviewReviewer(user,{...env,PASTURE_GRASS_REVIEW_EMAIL:''}),false);
 assert.equal(review.isPreviewReviewer(user,{...env,PASTURE_SESSION_SECRET:'another-long-secret-which-is-not-the-original'}),false);
});
test('preview reviewer only unlocks My Grass, not card, administration or public writing',()=>{
 const root=path.join(__dirname,'..');
 const gate=fs.readFileSync(path.join(root,'pasture-preview/pasture-resident-gate.js'),'utf8');
 const client=fs.readFileSync(path.join(root,'pasture-preview/pasture-resident-auth.js'),'utf8');
 const server=fs.readFileSync(path.join(root,'api/_security/pasture-auth-handler.js'),'utf8');
 const commons=fs.readFileSync(path.join(root,'api/_security/pasture-commons-handler.js'),'utf8');
 assert.match(gate,/resident\?\.cardActivated===true\|\|resident\?\.previewGrassReview===true/);
 assert.match(gate,/button\.id==='grassBookBtn'&&canUseGrass\(\)/);
 assert.match(gate,/const RESIDENT_OPEN_FEATURES=new Set\(\['budaoCardBtn'\]\)/);
 assert.match(client,/if\(!user\.cardActivated&&!user\.previewGrassReview\)/);
 assert.match(server,/reviewEntitlement\.isPreviewReviewer/);
 assert.match(commons,/cardActivatedAt/);
 assert.doesNotMatch(commons,/previewGrassReview/);
});
