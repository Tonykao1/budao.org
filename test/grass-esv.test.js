const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../grass/my-grass-bible-v04'),R=require('../grass/my-grass-reading-v1'),C=require('../grass/my-grass-core');
const {buildUrl,read}=require('../api/_security/grass-esv');
const flags=require('../api/_security/grass-release');
const resident={id:'fixture',sheep:{}},card={status:'ACTIVATED'},env={GRASS_ESV:'test',GRASS_TESTERS:'fixture',ESV_API_KEY:'fake',GRASS_ESV_TERMS_CONFIRMED:'1'};
const fake='[1] Sample one. [3] Sample three. (ESV)';
const base={rightsReady:true,resident,card,reference:'John 1',env,consume:()=>true,transport:async()=>Response.json({passages:[fake]})};
test('ESV remains off without each gate and never grants access to another account',async()=>{
 for(const k of Object.keys(env))assert.notEqual(flags(resident,card,{...env,[k]:''},true).esv,'open');
 for(const override of [{rightsReady:false},{resident:null},{resident:{...resident,id:'other'}},{card:null},{env:{...env,GRASS_WORKSPACE:'paused'}},{env:{...env,GRASS_ESV:'paused'}}]){
  assert.equal((await read({...base,...override}))[0],403);
 }
});
test('all chapters map to fixed requests, no raw searches',()=>{
 let chapters=0;
 for(const [book,,count] of Object.values(B.groups).flat())for(let ch=1;ch<=count;ch++){
  chapters++;
  for(const page of B.esvPages(book,ch)){
   const ref=B.toEnglishReference(page),url=buildUrl(ref);
   assert.equal(url.hostname,'api.esv.org');assert.equal(url.searchParams.get('q'),ref);
  }
 }
 assert.equal(chapters,1189);
 for(const bad of ['Mark 17','John 1;John 2','Jude 1','Haggai 2','John 1:1-200','https://example.org'])assert.equal(buildUrl(bad),null);
});
test('only passage location goes upstream, private data never sent',async()=>{
 const [code,data]=await read({...base,transport:async(url,opts)=>{
  assert.equal(opts.headers.Authorization,'Token fake');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');
  assert.ok(!url.href.includes('fixture'));assert.equal(opts.body,undefined);
  return Response.json({passages:[fake],extra:'not returned'});
 }});
 assert.equal(code,200);assert.deepEqual(data,{canonical:'John 1',text:fake,copyright:'ESV'});
});
test('errors are redacted and throttling blocks requests',async()=>{
 assert.equal((await read({...base,consume:()=>false}))[0],429);
 for(const transport of [async()=>{throw Error('fake')},async()=>Response.json({passages:['invalid']})]){
  assert.deepEqual(await read({...base,transport}),[502,{reason:'esv_unavailable'}]);
 }
});
test('synthetic nonconsecutive ESV verse markers retain the actual IDs and audio clock',async()=>{
 const chapter=await R.loadReadingChapter('约',1,'esv',async()=>Response.json({text:fake}));
 const point=v=>({book:'约',chapter:1,verse:v,translation:chapter.translation,verseId:'JHN.1.'+v});
 const j=C.startReadingJourney(point(1));assert.throws(()=>C.advanceReadingJourney(j,point(3),1000));
 const next=C.advanceReadingJourney(j,{...point(3),afterVerse:1},1000);
 assert.deepEqual(next.verseIds,['JHN.1.1','JHN.1.3']);assert.equal(next.segments[1].startMs,1000);
 const cn=C.startReadingJourney({...point(1),translation:B.translation.name});
 assert.throws(()=>C.advanceReadingJourney(cn,{...point(3),afterVerse:1},1000));
});
test('ESV text is absent from draft and archive export',()=>{
 const draft={id:'demo',scripture:{reference:'约 1:1',translation:B.translations.esv.name,text:fake}};
 const result=C.buildTextArchive({scope:'pasture-resident-11111111-1111-4111-8111-111111111111',draft,entries:[draft]});
 assert.ok(!JSON.stringify(result).includes('Sample one'));assert.equal(result.currentDraft.scripture.text,'');
});
test('single chapter books are divided into disjoint ranges covering each verse',()=>{
 for(const [book,count] of [['俄',21],['门',25],['约贰',13],['约叁',15],['犹',25]]){
  let cursor=1;
  for(const range of B.esvPages(book,1)){
   const {start,end}=B.parse(range);
   assert.equal(start,cursor);assert.ok(end-start+1<=count/2);
   cursor=end+1;
  }
  assert.equal(cursor,count+1);
 }
});
test('English requests deduplicate in flight then release the response',async()=>{
 let calls=0;
 const request=async()=>{calls++;return Response.json({text:fake})};
 await Promise.all([B.loadEsvPassage('约 1',request),B.loadEsvPassage('约 1',request)]);
 assert.equal(calls,1);
 await B.loadEsvPassage('约 1',request);
 assert.equal(calls,2);
});
test('modern and historic ledgers are read separately, revoked cards cannot fall back',async()=>{
 const cardFor=require('../api/_security/grass-card');
 for(const modern of [true,false]){
  const queries=[];
  const q=async(strings,...values)=>{
   queries.push(strings.join('?'));
   if(queries.length===1)return [{modern,legacy:true}];
   assert.deepEqual(values,['fixture']);
   return modern?[]:[{status:'ACTIVATED'}];
  };
  const result=await cardFor('fixture',q);
  assert.equal(queries.length,2);
  assert.ok(queries.every(x=>x.startsWith('SELECT')));
  if(modern){assert.match(queries[1],/activated_by_user_id=.*revoked_at IS NULL/s);assert.equal(result,null)}
  else assert.equal(result.status,'ACTIVATED');
 }
 await assert.rejects(()=>cardFor('fixture',async()=>[]),/unavailable/);
});
