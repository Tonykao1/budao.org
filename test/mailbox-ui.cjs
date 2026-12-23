const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const test=require('node:test');
for(const admin of [false,true])test('inbox interface: '+(admin?'steward':'resident'),async()=>{
 class Element{
  constructor(tag){this.tag=tag;this.value='';this.children=[]}
  append(...nodes){for(const n of nodes)if(n instanceof Element)n.parentElement=this;this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  add(option){if(!this.value)this.value=option.value}
  setAttribute(){} removeAttribute(){} scrollIntoView(){}
  all(){return [this,...this.children.flatMap(x=>x instanceof Element?x.all():[])]}
 }
 const parts={},calls=[];
 const document={body:new Element('body'),createElement:t=>new Element(t),querySelector:s=>parts[s]??=new Element(s)};
 const fetch=async(url,options)=>{
  const data=JSON.parse(options.body);calls.push(data);
  assert.equal(url.endsWith('steward'),admin);
  const row={kind:admin?'reply':'card',id:'test',label:'x***',resident:'resident',title:'example',body:'<script>',delivery:new Date().toISOString()};
  return {ok:true,json:async()=>({rows:data.action==='directory'?[{id:'resident',label:'x***'}]:[row],total:1})};
 };
 vm.runInNewContext(fs.readFileSync('pasture-mailbox.js','utf8'),{
  document,window:{addEventListener(){}},fetch,URLSearchParams,location:{search:admin?'?admin=1':''},crypto:require('node:crypto'),
  scrollTo(){},Option:class{constructor(text,value){this.value=value}}
 });
 await new Promise(r=>setImmediate(r));
 const elements=()=>parts.main.all();
 const click=async name=>{
  const btn=elements().find(n=>n.className===name||n.textContent===name);
  assert.ok(btn,name);await btn.onclick();assert.ok(!parts['#notice'].textContent||parts['#notice'].textContent.startsWith('已寄出'),parts['#notice'].textContent);
 };
 await click('row');assert.equal(calls.at(-1).action,'read');
 await click('☆ 收藏');assert.equal(calls.at(-1).action,'star');
 await click(admin?'回复居民':'回信给牧场');
 elements().find(n=>n.tag==='textarea').value='thank you';
 await click('预览');assert.equal(calls.some(x=>x.action==='send'),false);
 await click('确认寄出');
 const sent=calls.find(x=>x.action==='send');
 assert.equal(sent.kind,admin?'care':'reply');assert.equal(sent.parent,'test');
 assert.deepEqual(sent.recipients,admin?['resident']:[]);
});
