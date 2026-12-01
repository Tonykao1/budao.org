'use strict';
const crypto=require('node:crypto');
const {VERSION}=require('./pasture-mail-consent')._test;
const LETTER_KEY='welcome-v1';
const SUBJECT='欢迎来到同路原野';
function createToken(){return crypto.randomBytes(32).toString('base64url')}
function tokenHash(token){if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;return crypto.createHash('sha256').update(token).digest('hex')}
function renderWelcome(token){
 if(!tokenHash(token))throw Error('invalid_token');
 const unsubscribe='https://budao.org/pasture-unsubscribe.html#'+token;
 return {subject:SUBJECT,text:'亲爱的同行者：\n\n欢迎来到同路原野。\n\n愿这里成为你在匆忙的生活中安静下来、亲近神、与同路伙伴彼此鼓励的一处小小原野。\n\n你不必以任何成绩证明自己，也不必急于完成什么。愿我们在神的话语中一同成长，学习爱与服事。\n\n余生行走，不偏左右。\n\n步道 BUDAO · 同路原野\n\n你因自愿订阅牧场来信而收到这封信。如不再希望接收，请打开退订页面：\n'+unsubscribe+'\n',unsubscribe};
}
module.exports={VERSION,LETTER_KEY,SUBJECT,createToken,tokenHash,renderWelcome};
