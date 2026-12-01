'use strict';
const crypto=require('node:crypto');
const {VERSION}=require('./pasture-mail-consent')._test;
const LETTER_KEY='welcome-v1';
const TEMPLATE_NAME='欢迎信01';
const locales=require('../../global/pasture-mail-locale');
const SUBJECT='下一程，见。';
function createToken(){return crypto.randomBytes(32).toString('base64url')}
function tokenHash(token){if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;return crypto.createHash('sha256').update(token).digest('hex')}
function renderWelcome(token,locale='zh-Hans'){
 if(!tokenHash(token))throw Error('invalid_token');
 if(!locales.validLocale(locale))throw Error('invalid_locale');
 const c=locales.get(locale);
 const unsubscribe='https://budao.org/pasture-unsubscribe.html'+(locale==='zh-Hans'?'':'?lang='+locale)+'#'+token;
 const text=[c.greeting,c.meeting,c.begin,c.ask1+'\n'+c.act1+' → https://budao.org/test.html',c.ask2+'\n'+c.act2+' → https://budao.org/tongdao.html',c.subject,c.signature,'---',c.footer+'\n'+unsubscribe].join('\n\n')+'\n';
 return {subject:c.subject,text,unsubscribe};
}
module.exports={VERSION,LETTER_KEY,TEMPLATE_NAME,SUBJECT,createToken,tokenHash,renderWelcome};
