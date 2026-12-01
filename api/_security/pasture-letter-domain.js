'use strict';
const crypto=require('node:crypto');
const {VERSION}=require('./pasture-mail-consent')._test;
const LETTER_KEY='welcome-v1';
const TEMPLATE_NAME='欢迎信01';
const SUBJECT='下一程，见。';
function createToken(){return crypto.randomBytes(32).toString('base64url')}
function tokenHash(token){if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;return crypto.createHash('sha256').update(token).digest('hex')}
function renderWelcome(token){
 if(!tokenHash(token))throw Error('invalid_token');
 const unsubscribe='https://budao.org/pasture-unsubscribe.html#'+token;
 return {subject:SUBJECT,text:'你好，同行者。\n\n屏幕里，我们相遇。\n屏幕外，我们同行。\n\n第一次，或第一百次，\n每一次出发，都是新的开始。\n\n想和我们一起走？\n寻找下一条线路 → https://budao.org/test.html\n\n想知道我们怎样同行？\n体验一次步道 → https://budao.org/tongdao.html\n\n下一程，见。\n\nBUDAO 步道\n\n---\n\n来去自由，同行随心。你可以随时退订。\n'+unsubscribe+'\n',unsubscribe};
}
module.exports={VERSION,LETTER_KEY,TEMPLATE_NAME,SUBJECT,createToken,tokenHash,renderWelcome};
