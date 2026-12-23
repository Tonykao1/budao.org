'use strict';
const B=require('../../grass/my-grass-bible-v04');
const release=require('./grass-release');
const allowed=new Set();
for(const [book,,count] of Object.values(B.groups).flat()){
 for(let ch=1;ch<=count;ch++){
  const pages=B.esvPages(book,ch);
  for(const ref of pages)allowed.add(B.toEnglishReference(ref));
 }
}
function buildUrl(ref){
 if(!allowed.has(ref))return null;
 const url=new URL('https://api.esv.org/v3/passage/text/');
 url.search=new URLSearchParams({q:ref,'include-passage-references':'false','include-headings':'false',
 'include-verse-numbers':'true','include-first-verse-numbers':'true','include-footnotes':'false',
 'include-short-copyright':'true','include-copyright':'false','include-passage-horizontal-lines':'false',
 'indent-poetry':'false'});
 return url;
}
async function read({resident,card,reference,env=process.env,transport=fetch,consume,rightsReady}){
 const flags=release(resident,card,env,rightsReady);
 if(flags.workspace!=='open'||flags.esv!=='open')return [403,{reason:'esv_closed'}];
 const url=buildUrl(reference);
 if(!url)return [400,{reason:'invalid_reference'}];
 // Per-instance ceilings supplement Crossway's own account-wide throttling.
 for(const [bucket,max,ms] of [['reader:'+resident.id,15,60000],['minute',50,60000],['hour',900,3600000],['day',4500,86400000]])
  if(!consume('grass:esv:'+bucket,max,ms))return [429,{reason:'limited'}];
 try{
  const response=await transport(url,{headers:{Authorization:'Token '+env.ESV_API_KEY.trim(),Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(response.status===429)return [429,{reason:'limited'}];
  if(!response.ok)throw Error();
  const data=await response.json();
  if(data.passages?.length!==1||typeof data.passages[0]!=='string')throw Error();
  const text=data.passages[0].trim();
  if(!/\(ESV\)$/.test(text)||!/^\[\d+\]/.test(text)||text.length>90000)throw Error();
  return [200,{text,canonical:reference,copyright:'ESV'}];
 }catch{return [502,{reason:'esv_unavailable'}]}
}
module.exports={buildUrl,read};
