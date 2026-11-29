'use strict';
// A single previously verified resident may inspect the My Grass workbench in the
// isolated Preview. This does not activate/issue a card and does not grant
// public publication, admin, or any other function-zone entitlement.
const auth=require('./pasture-auth-domain');
const REVIEW_BRANCH='feat/my-grass-cuv-shen-bible-v1';
function isPreviewReviewer(user,env=process.env){
  if(!user||user.status!=='ACTIVE'||env.VERCEL_ENV!=='preview')return false;
  if(env.VERCEL_GIT_COMMIT_REF&&env.VERCEL_GIT_COMMIT_REF!==REVIEW_BRANCH)return false;
  const email=auth.normalizeEmail(env.PASTURE_GRASS_REVIEW_EMAIL);
  if(!auth.validEmail(email)||typeof user.emailHash!=='string')return false;
  return auth.safeEqual(user.emailHash,auth.emailHash(email,env));
}
module.exports={isPreviewReviewer,REVIEW_BRANCH};
