// Include the publisher's required rights statement from its public licensing page.
// No API token, passage endpoints, visitor requests, or remote markup in the output.
const fs=require('node:fs');
async function install(){
 const r=await fetch('https://api.esv.org/',{redirect:'error',signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('notice unavailable');
 const plain=(await r.text()).replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ')
 .replace(/&(?:reg|#174);/gi,'®').replace(/&(?:copy|#169);/gi,'©').replace(/\s+/g,' ');
 const notice=plain.match(/Scripture quotations are from the ESV.{1,550}?Users may not copy or download.{1,140}?book of the ESV Bible\./i)?.[0];
 if(!notice||!['Crossway','2001','Creative Commons','500','translated'].every(x=>notice.includes(x)))throw Error('review ESV rights statement');
 const escaped=notice.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const file='grass/esv-copyright.html';
 const html=fs.readFileSync(file,'utf8').replace(/<p lang="en">.*?<\/p>/,'<p lang="en">'+escaped+'</p>');
 if(!html.includes(escaped))throw Error('missing notice');
 fs.writeFileSync(file,html);
 console.log('ESV rights statement installed');
}
async function run(){
 const flag='api/_security/grass-rights-ready.json';
 fs.writeFileSync(flag,'false');
 if(process.env.VERCEL_ENV!=='preview'&&!['test','open'].includes(process.env.GRASS_ESV))return;
 await install();
 fs.writeFileSync(flag,'true');
}
run().catch(()=>console.warn('ESV notice unavailable. English reading suspended for this build.'));

