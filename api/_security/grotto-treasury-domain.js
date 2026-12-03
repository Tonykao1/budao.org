'use strict';
// The editor is for ministry content only. No resident data or dedication names.
function fail(status,message){const e=new Error(message);e.status=status;throw e}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function text(value,max){
 if(typeof value!=='string')fail(400,'invalid_content');
 const result=value.trim();
 if(!result||Array.from(result).length>max||/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(result))fail(400,'invalid_content');
 return result;
}
function lines(value,count,max){if(!Array.isArray(value)||value.length!==count)fail(400,'invalid_content');return value.map(s=>text(s,max))}
function normalize(content){
 if(!content||typeof content!=='object'||Array.isArray(content))fail(400,'invalid_content');
 const keys=['title','main','lines','verse','reference','opening','reflection','context','invitation','liveTitle','liveBody'];
 if(Object.keys(content).some(k=>!keys.includes(k)))fail(400,'invalid_content');
 const main=text(content.main,15), opening=lines(content.opening,3,64);
 if(opening[2]!==main)fail(400,'opening_must_match_main');
 return {title:text(content.title,12),main,lines:lines(content.lines,3,18),verse:text(content.verse,100),reference:text(content.reference,40),opening,reflection:text(content.reflection,240),context:text(content.context,160),invitation:text(content.invitation,120),liveTitle:text(content.liveTitle,20),liveBody:text(content.liveBody,220)};
}
function nextState(state,action,confirmed){
 if(action==='save'&&state==='draft')return 'draft';
 if(action==='submit'&&state==='draft')return 'submitted';
 if(action==='return'&&state==='submitted')return 'draft';
 if(action==='approve'&&state==='submitted'&&confirmed===true)return 'approved';
 fail(409,'invalid_transition');
}
module.exports={normalize,nextState,fail,uuid};
