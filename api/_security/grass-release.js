'use strict';
// ESV is guarded again on every server request. No flag authorizes private uploads.
const features=['workspace','recording','playback','reflection','sharing','backup','restore'];
module.exports=function grassRelease(resident,card,env=process.env,rightsReady=require('./grass-rights-ready.json')){
 const eligible=!!resident?.sheep&&!!resident.id&&card?.status==='ACTIVATED';
 const testers=(env.GRASS_TESTERS||'').split(',').map(x=>x.trim());
 const flags=Object.fromEntries(features.map(key=>{
  const mode=env['GRASS_'+key.toUpperCase()]??'open';
  return [key,!eligible?'hidden':mode==='test'?(testers.includes(resident.id)?'open':'hidden'):
    ['open','paused'].includes(mode)?mode:'hidden'];
 }));
 const mode=env.GRASS_ESV||'hidden';
 if(flags.workspace==='open'&&rightsReady===true&&env.ESV_API_KEY?.trim()&&env.GRASS_ESV_TERMS_CONFIRMED==='1'){
  if(mode==='open'||(mode==='test'&&testers.includes(resident.id)))flags.esv='open';
  else if(mode==='paused')flags.esv='paused';
 }
 return flags;
};

