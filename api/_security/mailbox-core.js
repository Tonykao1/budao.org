'use strict';
const crypto=require('node:crypto');
const types=['news','holiday','care','walk','growth'];
function check(ok,status=400){
 if(!ok)throw Object.assign(new Error('mailbox'),{mailStatus:status});
}
function uuid(s){
 check(typeof s==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s));
 return s;
}
function vault(secret){
 check(secret?.length>=32,503);
 const key=crypto.createHash('sha256').update('budao:inbox:v1:'+secret).digest();
 return {
  seal(id,obj){
   const iv=crypto.randomBytes(12), c=crypto.createCipheriv('aes-256-gcm',key,iv);
   c.setAAD(Buffer.from(id));
   return Buffer.concat([iv,c.update(JSON.stringify(obj)),c.final(),c.getAuthTag()]).toString('base64');
  },
  open(id,data){
   const b=Buffer.from(data,'base64'),c=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));
   c.setAAD(Buffer.from(id));c.setAuthTag(b.subarray(-16));
   return JSON.parse(Buffer.concat([c.update(b.subarray(12,-16)),c.final()]).toString());
  }
 };
}
function field(s,len){
 check(typeof s==='string'&&s.length<=len&&!s.includes('\0'));
 return s.trim();
}
async function mailbox(q,box,actor,b){
 const admin=actor==='steward',owner=admin?'steward':uuid(actor);
 const incoming=admin?"kind='reply'":"resident=$1 AND kind<>'reply'";
 const visible="cancelled IS NULL AND delivery<=now()";
 const params=admin?[]:[owner];
 const {action}=b;
 if(action==='count'){
  const [r]=await q('SELECT count(*)::int AS unread FROM pasture_inbox WHERE '+incoming+' AND '+visible+' AND opened IS NULL',params);
  return r;
 }
 if(action==='drafts'){
  const rows=await q('SELECT id,payload,changed FROM pasture_mail_drafts WHERE owner_key=$1 ORDER BY changed DESC',[owner]);
  return {rows:rows.map(r=>({...box.open(owner+r.id,r.payload),id:r.id,changed:r.changed}))};
 }
 if(action==='discard'){
  await q('DELETE FROM pasture_mail_drafts WHERE owner_key=$1 AND id=$2',[owner,uuid(b.id)]);
  return {};
 }
 if(action==='list'){
  const folder=b.folder;
  const scopes={
   inbox:incoming+' AND '+visible,
   unread:incoming+' AND '+visible+' AND opened IS NULL',
   stars:incoming+' AND '+visible+' AND starred',
   sent:admin?"kind NOT IN ('reply','future') AND "+visible:"resident=$1 AND kind='reply' AND "+visible,
   pending:(admin?"kind NOT IN ('reply','future')":"resident=$1 AND kind='future'")+' AND delivery>now() AND cancelled IS NULL'
  };
  check(Object.hasOwn(scopes,folder));
  const grouped=admin&&['sent','pending'].includes(folder);
  const page=Number(b.page||0);check(Number.isSafeInteger(page)&&page>=0&&page<100000);
  const rows=await q(`SELECT m.*,u.email_masked AS label FROM (
    SELECT *,count(*) OVER(PARTITION BY batch)::int AS total,
    row_number() OVER(PARTITION BY batch ORDER BY id) AS rn FROM pasture_inbox WHERE `+scopes[folder]+`
   ) m JOIN pasture_users u ON u.id=m.resident `+(grouped?'WHERE rn=1 ':'')+
   ' ORDER BY m.delivery '+(folder==='pending'?'ASC':'DESC')+',m.id LIMIT 31 OFFSET '+page*30,params);
  return {more:rows.length>30,rows:rows.slice(0,30).map(r=>{
   const content=r.kind==='card'?{title:'原野有光 · CHRISTMAS 2026',body:'圣诞快乐，同行者。'}:box.open(r.batch,r.payload);
   if(folder==='pending'&&!admin)delete content.body;
   return {...content,id:r.id,kind:r.kind,delivery:r.delivery,parent:r.parent,
    ...(grouped?{total:r.total}:{opened:!!r.opened,starred:r.starred}),
    ...(admin&&r.total===1?{resident:r.resident,label:r.label}:{})};
  })};
 }
 if(['read','unread','star','unstar'].includes(action)){
  const set={read:'opened=coalesce(opened,now())',unread:'opened=NULL',star:'starred=true',unstar:'starred=false'};
  const rows=await q('UPDATE pasture_inbox SET '+set[action]+' WHERE '+incoming+' AND '+visible+' AND id=$'+(params.length+1)+' RETURNING id',[...params,uuid(b.id)]);
  check(rows.length,404);return {};
 }
 if(action==='cancel'){
  const scope=admin?"kind NOT IN ('future','reply')":"kind='future' AND resident=$2";
  const rows=await q(`UPDATE pasture_inbox SET cancelled=now() WHERE batch IN
   (SELECT batch FROM pasture_inbox WHERE id=$1 AND `+scope+') AND '+scope+' AND cancelled IS NULL AND delivery>now() RETURNING id',[uuid(b.id),...params]);
  check(rows.length,409);return {total:rows.length};
 }
 check(action==='draft'||action==='send');
 const id=uuid(b.id),kind=b.kind,parent=b.parent?uuid(b.parent):null;
 check((admin?types:['future','reply']).includes(kind));
 const title=field(b.title,100),body=field(b.body,5000);
 const recipients=admin&&Array.isArray(b.recipients)?[...new Set(b.recipients.map(uuid))]:[];
 const at=field(b.at||'',40);
 check(!at||Number.isFinite(Date.parse(at)));
 check(admin?(!parent||kind==='care'&&recipients.length===1):((kind==='reply')===!!parent));
 if(action==='draft'){
  const payload=box.seal(owner+id,{kind,title,body,at,parent,recipients});
  await q(`INSERT INTO pasture_mail_drafts(owner_key,id,payload) VALUES($1,$2,$3)
    ON CONFLICT(owner_key,id) DO UPDATE SET payload=excluded.payload,changed=now()`,[owner,id,payload]);
  return {};
 }
 check(title&&body);
 const digest=crypto.createHash('sha256').update(owner+':'+id).digest('hex');
 const batch=digest.slice(0,8)+'-'+digest.slice(8,12)+'-'+digest.slice(12,16)+'-'+digest.slice(16,20)+'-'+digest.slice(20,32);
 if(admin){
  check(recipients.length>0&&(!['care','growth'].includes(kind)||recipients.length===1));
  if(parent)check(kind==='care'&&(await q("SELECT 1 FROM pasture_inbox WHERE id=$1 AND resident=$2 AND kind='reply' AND "+visible,[parent,recipients[0]])).length);
 }else{
  recipients.push(owner);
  if(kind==='reply')check(parent&&!at&&(await q("SELECT 1 FROM pasture_inbox WHERE id=$1 AND resident=$2 AND kind NOT IN ('reply','future') AND "+visible,[parent,owner])).length);
  else check(!parent&&at);
 }
 const previous=await q('SELECT resident,parent,kind,payload,delivery,cancelled FROM pasture_inbox WHERE batch=$1',[batch]);
 if(previous.length){
  const first=previous[0],old=box.open(batch,first.payload);
  check(!first.cancelled&&first.kind===kind&&first.parent===parent&&old.title===title&&old.body===body&&
    (!at||Date.parse(at)===new Date(first.delivery).getTime())&&
    previous.length===recipients.length&&previous.every(r=>recipients.includes(r.resident)),409);
  return {total:previous.length,duplicate:true};
 }
 if(at)check(Number.isFinite(Date.parse(at))&&Date.parse(at)>Date.now());
 await q(`WITH targets AS (SELECT id FROM pasture_users WHERE status='ACTIVE' AND id=ANY($1::uuid[])),
 inserted AS (
 INSERT INTO pasture_inbox(batch,resident,kind,payload,parent,delivery)
 SELECT $2,id,$3,$4,$5,coalesce($6::timestamptz,now()) FROM targets
 WHERE (SELECT count(*) FROM targets)=cardinality($1::uuid[])
 ON CONFLICT DO NOTHING RETURNING id)
 DELETE FROM pasture_mail_drafts WHERE owner_key=$7 AND id=$8 AND EXISTS(SELECT 1 FROM inserted) RETURNING id`,
 [recipients,batch,kind,box.seal(batch,{title,body}),parent,at||null,owner,id]);
 const [receipt]=await q('SELECT count(*)::int AS total FROM pasture_inbox WHERE batch=$1',[batch]);
 check(receipt.total,409);return receipt;
}
module.exports={mailbox,vault};
