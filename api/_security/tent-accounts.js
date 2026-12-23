'use strict';
const {randomBytes,scrypt}=require('node:crypto');
const derive=require('node:util').promisify(scrypt);
function device(req){
 const ua=String(req.headers?.['user-agent']||'');
 const os=/iPhone|iPad/.test(ua)?'iOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'Mac':'其他设备';
 const browser=/Edg/.test(ua)?'Edge':/Chrome|CriOS/.test(ua)?'Chrome':/Firefox/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'浏览器';
 return os+' · '+browser;
}
function check(ok,status=400,reason='invalid_request'){
 if(!ok)throw Object.assign(Error(reason),{status,reason});
}
async function encode(password){
 const salt=randomBytes(24);
 const hash=await derive(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024});
 return ['scrypt2',salt.toString('base64url'),hash.toString('base64url')].join('$');
}
function makeStore(q){
 const live=` FROM tent_account_sessions s JOIN tent_account_security a USING(username)
 WHERE s.id=$1 AND a.username=$2 AND a.subject=$3 AND s.generation=a.generation
 AND s.revoked_at IS NULL AND s.expires_at>now()`;
 const args=u=>[u.sid,u.principal||u.username,u.id];
 async function active(u){
  if(!u.sid){
   const rows=await q('SELECT generation,legacy_blocked FROM tent_account_security WHERE username=$1',[u.principal||u.username]);
   return !rows.length||(!rows[0].legacy_blocked&&rows[0].generation===0);
  }
  return (await q('SELECT 1'+live,args(u))).length===1;
 }
 async function verify(account,password,matches,req){
  const {actor,initial}=account;
  const [r]=await q('SELECT password_hash,subject,generation FROM tent_account_security WHERE username=$1',[actor.principal||actor.username]);
  if(r&&r.subject!==actor.id)return null;
  if(!await matches(password,r?.password_hash??initial))return null;
  if(!req)return actor;
  const [row]=await q(`WITH account AS (
    INSERT INTO tent_account_security(username,subject) VALUES($1,$2)
    ON CONFLICT(username) DO UPDATE SET subject=excluded.subject
      WHERE tent_account_security.subject=excluded.subject AND tent_account_security.generation=$3
    RETURNING username,generation)
   INSERT INTO tent_account_sessions(id,username,generation,device,expires_at)
   SELECT gen_random_uuid(),username,generation,$4,now()+interval '8 hours' FROM account
   WHERE generation=$3 RETURNING id`,[actor.principal||actor.username,actor.id,r?.generation??0,device(req)]);
  return row?{...actor,sid:row.id}:null;
 }
 async function logout(u){
  if(u?.sid)await q('UPDATE tent_account_sessions SET revoked_at=now() WHERE username=$1 AND id=$2',[u.principal||u.username,u.sid]);
 }
 async function control(u,account,b,matches,shared){
  check(u.sid&&account?.actor.id===u.id&&account.actor.username===u.username,401,'login_again');
  const [state]=await q('SELECT a.generation,a.changed_at'+live,args(u));
  check(state,401,'login_again');
  const gate=shared&&state.generation===0;
  if(b.action==='overview'){
   const devices=await q(`SELECT device,issued_at,expires_at,id=$1 AS current
     FROM tent_account_sessions WHERE username=$2 AND generation=$3 AND expires_at>now()
     AND revoked_at IS NULL ORDER BY issued_at DESC`,[u.sid,u.username,state.generation]);
   const [approval]=gate?await q(`SELECT id,approved_at IS NOT NULL AS ready,expires_at FROM tent_account_approvals
     WHERE session_id=$1 AND used_at IS NULL AND expires_at>now() ORDER BY expires_at DESC LIMIT 1`,[u.sid]):[];
   return {devices,changed:state.changed_at,gate,approval};
  }
  if(b.action==='others'){
   await q(`WITH locked AS (UPDATE tent_account_security SET legacy_blocked=true WHERE username=$2
     AND generation=$3 RETURNING username)
     UPDATE tent_account_sessions SET revoked_at=now() WHERE username IN (SELECT username FROM locked)
     AND id<>$1 AND revoked_at IS NULL AND expires_at>now()`,[u.sid,u.username,state.generation]);
   return {};
  }
  check(b.action==='change'||(gate&&b.action==='request'));
  check(typeof b.current==='string'&&b.current.length>0&&b.current.length<=256);
  if(b.action==='change'){
   check(typeof b.next==='string'&&Array.from(b.next).length>=15&&b.next.length<=256&&b.next.trim().length>=15&&b.next!==b.current,400,'password_policy');
  }
  const [record]=await q(`UPDATE tent_account_security SET
    attempts=CASE WHEN window_start<=now()-interval '15 minutes' THEN 1 ELSE attempts+1 END,
    window_start=CASE WHEN window_start<=now()-interval '15 minutes' THEN now() ELSE window_start END
    WHERE username=$1 AND generation=$2 AND (attempts<6 OR window_start<=now()-interval '15 minutes')
    RETURNING password_hash`,[u.username,state.generation]);
  check(record,429,'limited');
  check(await matches(b.current,record.password_hash??account.initial),403,'wrong_current');
  if(b.action==='request'){
   await q(`INSERT INTO tent_account_approvals(id,username,session_id) SELECT gen_random_uuid(),$2,$1
     WHERE NOT EXISTS(SELECT 1 FROM tent_account_approvals WHERE session_id=$1 AND expires_at>now())`,[u.sid,u.username]);
   return {};
  }
  const hash=await encode(b.next);
  const changed=await q(`WITH updated AS (
   UPDATE tent_account_security a SET password_hash=$4,generation=generation+1,changed_at=now(),
    attempts=0,legacy_blocked=true WHERE username=$2 AND subject=$3 AND generation=$5
    AND EXISTS(SELECT 1 FROM tent_account_sessions WHERE id=$1 AND username=$2 AND generation=$5
     AND revoked_at IS NULL AND expires_at>now())
    AND (NOT $6::boolean OR EXISTS(SELECT 1 FROM tent_account_approvals WHERE session_id=$1
     AND username=$2 AND approved_at IS NOT NULL AND expires_at>now() AND used_at IS NULL))
    RETURNING username),
   consumed AS (UPDATE tent_account_approvals SET used_at=now() WHERE username IN (SELECT username FROM updated)
     AND used_at IS NULL RETURNING id)
   UPDATE tent_account_sessions SET revoked_at=now() WHERE username IN (SELECT username FROM updated)
   AND revoked_at IS NULL RETURNING id`,[...args(u),hash,state.generation,gate]);
  check(changed.length,409,gate?'approval_needed':'login_again');
  return {signedOut:true};
 }
 return {active,verify,logout,control};
}
module.exports={makeStore,encode};
