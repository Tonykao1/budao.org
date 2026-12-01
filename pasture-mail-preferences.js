(()=>{'use strict';const $=id=>document.getElementById(id),api='/api/pasture-auth?mailConsent=1',L=window.BudaoMailLocale;
let version=null,busy=false,subscribed=false,savedLocale=null;
const explicit=new URLSearchParams(location.search).get('lang');
let locale=L.validLocale(explicit)?explicit:'zh-Hans',message='loading';
function show(){const c=L.get(locale);document.documentElement.lang=locale;document.title=c.title+' · BUDAO';for(const [id,key] of Object.entries({back:'back',title:'title',intro:'intro',language:'language',preferencesTitle:'preferences',saveLocale:'save',subscribe:'subscribe',unsubscribe:'unsubscribe',necessary:'necessary',consentNotice:'notice'}))$(id).textContent=c[key];
 $('locale').value=locale;$('locale').disabled=busy;$('state').textContent=subscribed?c.on:c.off;$('subscribe').disabled=busy||subscribed||!version;$('unsubscribe').disabled=busy||!subscribed||!version;$('saveLocale').disabled=busy||!version||locale===savedLocale;$('notice').textContent=c[message];}
function unavailable(){version=null;$('preferences').hidden=true;message='error';show()}
async function call(body){const r=await fetch(api,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),d=await r.json();if(!r.ok||!d.ok)throw Error();return d;}
async function load(){version=null;$('preferences').hidden=true;message='loading';show();try{const r=await fetch(api,{credentials:'same-origin',cache:'no-store'}),d=await r.json();if(r.status===401){message='login';show();return}if(!r.ok||!d.ok)throw Error();version=d.consentVersion;savedLocale=L.validLocale(d.locale)?d.locale:null;locale=savedLocale||locale;subscribed=d.subscribed===true;$('preferences').hidden=false;message='ready';show()}catch(_){unavailable()}}
async function save(){if(locale===savedLocale)return;const selected=locale;const d=await call({action:'setLanguage',locale:selected});if(d.locale!==selected)throw Error();savedLocale=selected;}
async function perform(action){if(busy||!version)return;busy=true;show();try{
 if(action==='save'){await save();message='saved';}
 else {if(action==='subscribe')await save();const d=await call({action:'setPreference',subscribed:action==='subscribe',consentVersion:version});subscribed=d.subscribed===true;message=subscribed?'confirmed':'withdrawn';}
 }catch(_){unavailable()}finally{busy=false;show()}}
$('locale').onchange=()=>{if(!busy&&L.validLocale($('locale').value)){locale=$('locale').value;show()}};
$('saveLocale').onclick=()=>perform('save');$('subscribe').onclick=()=>perform('subscribe');$('unsubscribe').onclick=()=>perform('unsubscribe');window.addEventListener('pageshow',e=>{if(e.persisted)load()});load();})();
