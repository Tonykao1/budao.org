/* 我的牧草 V0.1 — three stages inside the approved pixel scroll. */
(function () {
  'use strict';
  const C=window.MyGrassCore, B=window.MyGrassBible;
  // Phase 1 is PRIVATE ONLY: publishing code stays inactive until a separately
  // reviewed later-stage release. This is not a remote feature flag.
  const PHASE1_PRIVATE_ONLY=true;
  const book=document.querySelector('#bookLayer .book-object');
  const entryButton=document.getElementById('grassBookBtn');
  if(!C||!B||!book||!entryButton)return;

  const root=document.createElement('section');
  root.id='grassWorkspace';
  root.setAttribute('aria-label','我的牧草：领受、沉淀与牧养');
  root.innerHTML='<span class="gs-sr-only">我的牧草正在开启</span>';
  book.appendChild(root);
  const bibleNav=document.createElement('section');
  bibleNav.id='gsBibleNav';bibleNav.hidden=true;bibleNav.setAttribute('aria-label','圣经经文导航');
  book.appendChild(bibleNav);
  const $=s=>root.querySelector(s);
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const randomId=()=>window.crypto?.randomUUID?.()||('grass-'+Date.now()+'-'+Math.floor(Math.random()*1e9));
  const iso=()=>new Date().toISOString();
  const datetime=s=>{try{return new Date(s).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(e){return String(s||'')}};
  const PREFIX=C.STORAGE_PREFIX;
  // The function-zone keeps a legacy in-memory shim; devotional records must instead
  // persist through the same-origin, card-scoped bridge hosted by the parent preview.
  // Direct standalone opening falls back to this document's own browser storage.
  function getStored(k){
    try{
      if(window.parent!==window&&window.parent.MyGrassBridge){
        const result=window.parent.MyGrassBridge.read(k);
        if(result!==null)return result;
      }
    }catch(e){}
    try{return window.localStorage.getItem(k)}catch(e){return null}
  }
  function setStored(k,v){
    if(window.parent!==window){
      try{
        if(window.parent.MyGrassBridge)return window.parent.MyGrassBridge.write(k,v);
      }catch(e){throw Error('本机档案尚未成功保存：'+String(e.message||e))}
    }
    return window.localStorage.setItem(k,v);
  }
  function getJson(k,fallback){try{const v=JSON.parse(getStored(k)||'null');return v==null?fallback:v}catch(e){return fallback}}
  function writeJson(k,v){setStored(k,JSON.stringify(v))}
  // An email-authenticated resident receives a new, isolated local storage namespace.
  // No prototype card state or shared guest scope can unlock a private folio.
  function residentAccess(){return window.PastureResidentGate?.canUseGrass?.()===true}
  function residentScope(){
   if(!residentAccess())return null;
   const id=String(window.PastureResidentGate?.getResident?.()?.id||'');
   return /^[a-f0-9-]{36}$/i.test(id)?'pasture-resident-'+id.toLowerCase():null;
  }
  function emptyDraft(ref){return {
   id:randomId(),
   scripture:{reference:ref||'',text:'',translation:'',source:'',verifiedAgainstRecording:false},
   reading:{audioId:null,mimeType:null,size:0,durationSeconds:0},
   reflection:'',readingJourney:null,insightDraft:{heardText:'',todayText:''},insightRecord:null,lightDraft:{}
  }}
  let scope='',key='',draft,entries=[],micros=[],tab='reading',archiveOpen=false,editingSavedId=null;
  let recorder=null,recordStream=null,recordChunks=[],recordStart=0,recordLimit=null,activeAudioURL=null,activePlayer=null;
  let backupBusy=false,cloudPrepareBusy=false,cloudRestoreBusy=false;
  let audioPending=false,notice='',lightGraph={relations:[],events:[],bridges:[]},focusLight=null,focusRelationId=null;
  // DSP controls are transient audition settings, never archive mutations.
  let denoiseEnabled=false,denoiseStrength=35,denoiseMonitor=null,denoiseRequest=0;
  let denoisePending=null;
  let audioRestoreToken=0,audioRestorePending=null; // single active private recording load
  // EQ is a temporary listening preference, never stored with the voice master.
  let eqEnabled=false,eqBands={low:0,mid:0,high:0};
  let compEnabled=false,compThreshold=-24,compRatio=2.5; // transient monitoring only
  let reverbEnabled=false,reverbRoom=40,reverbMix=16; // speech-sized room, % wet
  let rerecordOriginal=null; // Keep original audio until replacement is fully saved.
  let journeyAttemptToken=0; // A discarded take cannot revive itself through late recorder events.
  let journey=null,journeyPhase='idle',journeyStartedClock=0,journeyPauseTotal=0,journeyPausedClock=null,journeyFinalMs=0,journeyTickTimer=null,journeyStopTimer=null,journeyStream=null,journeyRecorder=null,journeyChunks=[],journeyError='';

  // Full canonical navigation restores the previous testament/book/chapter/verse picker.
  // Passage text is still entered by the user; no unauthorized translation is bundled.
  let navState={testament:'new',book:'路',chapter:6,start:1,end:11,whole:false};
  function paintBibleNav(){
    const group=B.groups[navState.testament];
    if(!B.resolve(navState.book)||B.groupOf(navState.book)!==navState.testament)
      navState.book=group[0][0];
    const selected=B.resolve(navState.book);
    navState.chapter=B.clampChapter(navState.book,navState.chapter);
    const books=group.map(([abbr,name])=>'<option value="'+escape(abbr)+'" '+(navState.book===abbr?'selected':'')+'>'+
      escape(name)+'</option>').join('');
    const chapters=Array.from({length:selected[2]},(_,i)=>i+1)
      .map(n=>'<option value="'+n+'" '+(navState.chapter===n?'selected':'')+'>'+n+'</option>').join('');
    bibleNav.innerHTML='<div class="gs-nav-card" role="dialog" aria-modal="true" aria-labelledby="gsNavTitle">'+
      '<div class="gs-nav-top"><h2 id="gsNavTitle">经文定位</h2><button type="button" data-nav="close" aria-label="关闭导航">×</button></div>'+
      '<div class="gs-nav-testament" role="group" aria-label="旧约或新约">'+
      '<button type="button" data-nav="testament" data-value="old" aria-pressed="'+(navState.testament==='old')+'">旧约</button>'+
      '<button type="button" data-nav="testament" data-value="new" aria-pressed="'+(navState.testament==='new')+'">新约</button></div>'+
      '<div class="gs-nav-fields"><label>书卷<select id="gsNavBook" aria-label="圣经书卷">'+books+'</select></label>'+
      '<label>章<select id="gsNavChapter" aria-label="章节">'+chapters+'</select></label></div>'+
      '<div class="gs-nav-verses"><label>起始节<input type="number" min="1" max="176" id="gsNavFrom" value="'+navState.start+'" '+(navState.whole?'disabled':'')+'></label>'+
      '<label>结束节<input type="number" min="1" max="176" id="gsNavTo" value="'+navState.end+'" '+(navState.whole?'disabled':'')+'></label>'+
      '<label class="gs-nav-whole"><input type="checkbox" id="gsNavWhole" '+(navState.whole?'checked':'')+'>整章</label></div>'+
      '<div class="gs-nav-bottom"><span id="gsNavWarning" role="status">请选择经文范围</span>'+
      '<button class="gs-nav-apply" type="button" data-nav="apply">定下</button></div></div>';
  }
  function showBibleNav(){if(['arming','recording','paused','finalizing'].includes(journeyPhase)){tell('正在读经，请先结束本次录音。');return}
    if(recorder?.state==='recording'){tell('请先结束朗读录音，再切换经文。');return}
    navState=B.parse(draft.scripture.reference)||{testament:'new',book:'路',chapter:6,start:1,end:11,whole:false};
    paintBibleNav();bibleNav.hidden=false;
    bibleNav.querySelector('#gsNavBook')?.focus();
  }
  function closeBibleNav(){bibleNav.hidden=true}
  function setNavWarning(v){const target=bibleNav.querySelector('#gsNavWarning');if(target)target.textContent=v}
  function readNavNumbers(){
    navState.book=bibleNav.querySelector('#gsNavBook').value;
    navState.chapter=Number(bibleNav.querySelector('#gsNavChapter').value);
    navState.whole=bibleNav.querySelector('#gsNavWhole').checked;
    navState.start=Number(bibleNav.querySelector('#gsNavFrom').value);
    navState.end=Number(bibleNav.querySelector('#gsNavTo').value);
  }
  function commitBibleNav(){if(['arming','recording','paused','finalizing'].includes(journeyPhase)){tell('正在读经，不能更换章节。');return}
    readNavNumbers();
    let reference;
    try{reference=B.format(navState.book,navState.chapter,navState.start,navState.end,navState.whole)}
    catch(e){setNavWarning(String(e.message||e));return}
    if(reference!==C.trim(draft.scripture.reference)){
      const saved=getEntry();
      const hasContent=!!(C.trim(draft.scripture.text)||C.trim(draft.reflection)||draft.reading.audioId);
      const changed=saved&&(saved.scripture.text!==C.trim(draft.scripture.text)||
        saved.reflection?.text!==C.trim(draft.reflection)||
        saved.scripture.reference!==C.trim(draft.scripture.reference)||
        saved.reading?.audioId!==draft.reading.audioId);
      if(hasContent&&(!saved||changed)){
        setNavWarning('先保存当前文字及录音，再切换经文。');return;
      }
      if(saved){
        clearPlayer();draft=emptyDraft(reference);editingSavedId=null;microDraft='';
      }else{
        draft.scripture.reference=reference;
        draft.scripture.verifiedAgainstRecording=false;
      }
    }
    const original=document.getElementById('refDisplay');
    if(original)original.textContent=reference;
    persistDraft();closeBibleNav();render();tell('已定位 '+reference);
  }
  bibleNav.addEventListener('click',e=>{
    const action=e.target.closest('button[data-nav]');if(!action)return;
    switch(action.dataset.nav){
     case 'close':closeBibleNav();break;
     case 'testament':
      navState.testament=action.dataset.value;
      navState.book=B.groups[navState.testament][0][0];
      navState.chapter=1;navState.start=1;navState.end=1;
      paintBibleNav();break;
     case 'apply':commitBibleNav();break;
    }
  });
  bibleNav.addEventListener('change',e=>{
    if(e.target.id==='gsNavBook'){navState.book=e.target.value;navState.chapter=1;paintBibleNav()}
    else if(e.target.id==='gsNavChapter')navState.chapter=Number(e.target.value);
    else if(e.target.id==='gsNavWhole'){
      navState.whole=e.target.checked;
      bibleNav.querySelector('#gsNavFrom').disabled=navState.whole;
      bibleNav.querySelector('#gsNavTo').disabled=navState.whole;
    }
  });
  bibleNav.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.stopPropagation();closeBibleNav()}
  });

  function tell(v){notice=v;const node=$('#gsStatus');if(node)node.textContent=v}
  function persistentKeys(){
   return {entries:key+'.entries',micros:key+'.micros',draft:key+'.draft',graph:key+'.lightGraph',legacy:key+'.legacyImported'};
  }
  function refFromOriginal(){return (document.getElementById('refDisplay')?.textContent||'').trim();}
  function persistDraft(){try{writeJson(persistentKeys().draft,draft)}catch(e){tell('本机存储不可用。请先复制重要内容到安全位置。')}}
  function loadForIdentity(){
   const current=residentScope();
   if(!current)return false;
   if(current===scope&&draft)return true;
   if(recorder&&recorder.state==='recording'){try{recorder.stop()}catch(_){}}
   if(scope&&scope!==current){clearPlayer();denoiseEnabled=false;denoiseStrength=35;eqEnabled=false;eqBands={low:0,mid:0,high:0};compEnabled=false;compThreshold=-24;compRatio=2.5;reverbEnabled=false;reverbRoom=40;reverbMix=16;}
   scope=current;key=PREFIX+'.'+scope;
   const names=persistentKeys();
   entries=getJson(names.entries,[]);if(!Array.isArray(entries))entries=[];
   micros=getJson(names.micros,[]);if(!Array.isArray(micros))micros=[];
   draft=getJson(names.draft,null)||emptyDraft(refFromOriginal());
   editingSavedId=entries.some(e=>e.id===draft.id)?draft.id:null;
   const savedEntry=entries.find(e=>e.id===draft.id);
   draft.insightRecord=savedEntry?.insightRecord||draft.insightRecord||null;
   if(savedEntry?.journeyClosure&&!draft.journeyClosure)draft.journeyClosure=savedEntry.journeyClosure;
   draft.insightDraft=draft.insightRecord?{heardText:draft.insightRecord.heard_text,todayText:draft.insightRecord.today_text}:(draft.insightDraft||{heardText:'',todayText:''});
   draft.lightDraft=draft.lightDraft||{};
   const storedGraph=getJson(names.graph,null);
   lightGraph={relations:Array.isArray(storedGraph?.relations)?storedGraph.relations:[],
     events:Array.isArray(storedGraph?.events)?storedGraph.events:[],
     bridges:Array.isArray(storedGraph?.bridges)?storedGraph.bridges:[]};
   focusLight=null;focusRelationId=null;
   // One-time import of a previously saved 48-character parchment note.
   // Its Scripture text/audio are unknown and are NOT fabricated.
   if(!getStored(names.legacy)&&scope!=='unassigned-preview'){
    const old=getJson('budao-grass-preview',null);
    if(old?.note&&old?.ref&&!entries.some(e=>e.reflection?.text===old.note&&e.scripture?.reference===old.ref)){
     const now=old.date?(String(old.date).slice(0,10)+'T12:00:00.000Z'):iso();
     entries.push({version:1,id:randomId(),createdAt:now,updatedAt:now,
      scripture:{reference:old.ref,text:'',translation:'',source:'legacy-preview',enteredBy:'user',verifiedAgainstRecording:false},
      reading:{kind:'original-human-voice',audioId:null,mimeType:null,size:0,durationSeconds:0,trainingConsent:false,syntheticVoiceConsent:false,publicationConsent:false},
      reflection:{source:'user-authored',text:old.note},shareIds:[],legacy:true});
     writeJson(names.entries,entries);
    }
    setStored(names.legacy,'1');
   }
   return true;
  }

  function archivedReadingReady(){
   const existing=getEntry(),j=draft?.readingJourney;
   return !!(existing&&j?.status==='completed'&&draft?.reading?.audioId&&
    existing.reading?.audioId===draft.reading.audioId&&
    existing.readingJourney?.status==='completed'&&
    existing.readingJourney.audio?.audioId===j.audio?.audioId&&
    existing.readingJourney.reference===j.reference&&
    existing.scripture?.reference===j.reference&&
    existing.readingJourney.durationMs===j.durationMs);
  }
  // The Scripture snapshot must come from the *actual recorded verses*,
  // not from a stale chapter navigation field or arbitrary clipboard contents.
  async function alignRecordedPassage(j){
   if(!j||j.status!=='completed')throw Error('读经尚未完成');
   const id=draft.id,owner=scope;
   let scripture;
   if(j.translation==='English Standard Version (ESV)'){
    scripture={...draft.scripture,reference:j.reference,text:'',translation:j.translation,
     source:'esv',storage:'reference-only',verseIds:[...j.verseIds],
     verifiedAgainstRecording:true};
   }else if(j.translation==='圣经和合本（神版）'){
    const full=await B.loadChapter(j.book,j.chapter);
    const selection=B.extractPassage(j.book,j.chapter,full,j.startVerse,j.endVerse,false);
    if(selection.verseIds.length!==j.verseIds.length||
       selection.verseIds.some((x,i)=>x!==j.verseIds[i])||
       selection.reference!==j.reference)
      throw Error('经文与录音轨迹不一致；原声已保留，尚未形成古卷');
    scripture={...draft.scripture,reference:j.reference,text:selection.verses.map(v=>v.text).join('\n'),
     translation:j.translation,source:selection.source,
     verseIds:[...j.verseIds],verifiedAgainstRecording:true};
   }else throw Error('译本身份无法核实，暂不封存读经');
   if(!residentAccess()||scope!==owner||draft.id!==id||draft.reading?.audioId!==j.audio.audioId)
     throw Error('账号或读经已经变化，停止写入');
   draft.scripture=scripture;
   writeJson(persistentKeys().draft,draft);
   return scripture;
  }

  function saveAll(){writeJson(persistentKeys().entries,entries);writeJson(persistentKeys().micros,micros)}
  function getEntry(){return entries.find(e=>e.id===draft.id)||null;}
  function saveEntry(){
   if(!residentAccess()||!residentScope()){tell('请先使用本人步道卡激活牧草。');return null}
   if(audioPending||recorder?.state==='recording'||['arming','recording','paused','finalizing'].includes(journeyPhase)){tell('请先结束今日读经，再保存领受。');return null}
   if(!draft.readingJourney&&draft.reading.audioId&&!draft.scripture.verifiedAgainstRecording){tell('这次旧版原声还没有与经文建立绑定。');return null}
   const previous=getEntry(),input={scripture:draft.scripture,reflection:draft.reflection,reading:draft.reading,readingJourney:draft.readingJourney||null};
   try{
    const next=previous?C.reviseEntry(previous,input,iso()):C.newEntry(input,iso(),draft.id);
    if(draft.insightRecord)next.insightRecord=draft.insightRecord;
    // Preserve a previous preview-only closure record as historical data;
    // it no longer gates the original six-direction experience.
    if(draft.journeyClosure||previous?.journeyClosure)next.journeyClosure=draft.journeyClosure||previous.journeyClosure;
    const nextEntries=previous?entries.map(e=>e.id===next.id?next:e):[next,...entries];
    // Commit the draft then the archive. Never report success if either write fails.
    // If the second write fails, the draft remains recoverable for a retry.
    writeJson(persistentKeys().draft,draft);
    writeJson(persistentKeys().entries,nextEntries);
    entries=nextEntries;editingSavedId=next.id;
    tell(draft.insightRecord?'领受已与本次原声读经一同收入个人古卷。':'今日读经和原声已收入个人古卷；领受可以随后形成。');
    return next;
   }catch(e){tell(e.message||String(e));return null}
  }
  function setTab(next){
   if(!C.PHASES.includes(next))return;
   if(['arming','recording','paused','finalizing'].includes(journeyPhase)){tell('请先结束今日读经。');return}
   const legacy=!!getEntry()&&!draft.readingJourney;
   if(next==='reflection'&&!legacy&&(journeyPhase!=='completed'||!archivedReadingReady())){
    tell('请先完成读经，并确认原声与经文已收入个人古卷。若归档失败，可在读经页点击「重试归档」。');return;
   }
   if(next==='sharing'&&!draft.insightRecord&&!legacy){tell('请先写下领受，并点亮中心「领」。');return}
   focusLight=null;focusRelationId=null;closeBibleNav();tab=next;archiveOpen=false;render();
  }

  async function enterReflection(){
   if(!residentAccess()||!draft)return;
   if(journeyPhase!=='completed'||draft.readingJourney?.status!=='completed'){
    tell('请先在经文页结束实际录音或默录，待封存完成。');return;
   }
   if(!archivedReadingReady()){
    tell('尚未完成可靠的古卷归档。请在读经页点击「重试归档」，成功后再进入领受。');return;
   }
   if(!draft.insightRecord){
    const account=scope,id=draft.id,audioId=draft.reading.audioId;
    try{
     const audio=await getAudio(audioId);
     if(!residentAccess()||scope!==account||draft?.id!==id)return;
     if(!audio||!audio.size){tell('本机原声音频已不存在，不能将本次读经作为新领受的来源。既有古卷不会删除。');return}
    }catch(e){tell('无法核验本机录音，请检查浏览器音频存储：'+String(e.message||e));return}
   }
   setTab('reflection');
  }
  async function retryReadingArchive(){
   if(!residentAccess()||!draft||journeyPhase!=='completed'||draft.readingJourney?.status!=='completed'){
    tell('尚未完成读经，无法重试归档。');return;
   }
   if(archivedReadingReady()){tell('本次读经已完整归档，可以进入领受。');return}
   const account=scope,id=draft.id,audioId=draft.reading.audioId;
   try{
    const blob=await getAudio(audioId);
    if(!blob||!blob.size)throw Error('本机找不到对应原声音频，无法完成归档');
    if(!residentAccess()||scope!==account||draft.id!==id)return;
    await alignRecordedPassage(draft.readingJourney);
    if(!residentAccess()||scope!==account||draft.id!==id)return;
    const entry=saveEntry();
    if(entry){render();tell('本次原声与经文已重新收入个人古卷，现在可以进入领受。')}
    else tell('归档仍未成功，请检查存储空间、浏览器设置和经文加载状态。');
   }catch(e){tell('重试归档失败：'+String(e.message||e))}
  }

  function insertArchiveText(){
   const groups=C.groupByReference(entries);
   if(!groups.length)return '<p class="gs-empty">还没有正式保存的记录。每一次真实阅读，都可以从这里开始。</p>';
   return '<div class="gs-archive">'+groups.map(g=>'<div><h4>'+escape(g.reference)+'</h4>'+
    g.entries.map(e=>'<button type="button" data-action="open-entry" data-id="'+escape(e.id)+'" aria-current="'+(draft.id===e.id)+'">'+
    '<strong>'+escape((e.reflection?.text||e.scripture.text||'尚待补录').slice(0,42))+'</strong>'+
    '<span class="gs-archive-date">'+escape(datetime(e.createdAt))+(e.legacy?' · 旧版笔记已保留':'')+'</span></button>').join('')+'</div>').join('')+'</div>';
  }
  function recordingSelectionReady(){
 const badge=$('#gsReadingDoneBadge');
 return !!(C.trim(draft.scripture.reference)&&badge&&!badge.hidden);
}
function recorderUiState(){
 if(journeyPhase==='recording')return 'recording';
 if(journeyPhase==='paused')return 'paused';
 if(journeyPhase==='arming')return 'arming';
 if(journeyPhase==='finalizing')return 'finalizing';
 if(rerecordOriginal)return 'ready';
 if(draft.readingJourney?.status==='completed')return activePlayer&&!activePlayer.paused&&!activePlayer.ended?'playing':'linked';
 if(draft.reading.audioId&&draft.scripture.verifiedAgainstRecording)return activePlayer&&!activePlayer.paused&&!activePlayer.ended?'playing':'linked';
 if(draft.reading.audioId)return 'recorded';
 return 'idle';
}
function recorderStatusText(){
 const state=recorderUiState();
 if(state==='recording')return '● REC · '+String(Math.floor(journeyElapsedMs()/60000)).padStart(2,'0')+':'+String(Math.floor(journeyElapsedMs()/1000)%60).padStart(2,'0')+' · 正在读经';
 if(state==='paused')return 'Ⅱ PAUSED · '+String(Math.floor(journeyFinalMs/60000)).padStart(2,'0')+':'+String(Math.floor(journeyFinalMs/1000)%60).padStart(2,'0')+' · 已暂停';
 if(state==='arming')return 'MIC · 正在开启麦克风';
 if(state==='finalizing')return 'SAVE · 正在保存本次读经';
 if(state==='playing')return 'PLAY · 正在回听';
 if(state==='linked')return 'LINKED · 已与 '+escape(draft.scripture.reference)+' 绑定';
 if(state==='recorded')return 'RECORDED · 请按右侧链接键';
 return 'READY · 先完成左侧经文阅读';
}

  // Sound path renders only recorded verse boundaries. Never infer them from text length.
  function soundPathModel(value){
   if(value?.status!=='completed'||!Array.isArray(value.segments)||!value.segments.length)return null;
   const total=Number(value.durationMs ?? value.segments.at(-1)?.endMs);
   if(!Number.isFinite(total)||total<=0)return null;
   const segments=value.segments.map(s=>({
    verse:Number(s.verse),start:Number(s.startMs),end:Number(s.endMs),
    verseId:String(s.verseId||'')
   }));
   if(segments[0].start!==0||Math.abs(segments.at(-1).end-total)>1||
      segments.some((s,i)=>!Number.isInteger(s.verse)||s.verse<1||!Number.isFinite(s.start)||!Number.isFinite(s.end)||
       s.start<0||s.end<=s.start||s.end>total||(i>0&&(s.start!==segments[i-1].end||s.verse!==segments[i-1].verse+1))))return null;
   return {total,segments:segments.map(s=>({...s,left:s.start/total*100,width:(s.end-s.start)/total*100}))};
  }

  // Independent consent-based publication layer. Public content never inherits the
  // local draft's other fields, resident identity, voice master or private light graph.
  let publicationBusy=false;
  function readingModeKey(){return PREFIX+'.'+scope+'.reading-modes.v1'}
  function readingMode(){
   const archived=draft?.readingJourney?.status==='completed'?draft.readingJourney.audio?.mode:null;
   if(archived==='silent'||archived==='spoken')return archived;
   const modes=getJson(readingModeKey(),{});return modes?.[draft?.id]==='silent'?'silent':'spoken';
  }
  function toggleReadingMode(){
   if(draft.reading?.audioId||['arming','recording','paused','finalizing'].includes(journeyPhase)||rerecordOriginal){tell('录音开始后不可切换读经方式。新的一份读经可以重新选择。');return}
   const all=getJson(readingModeKey(),{});all[draft.id]=readingMode()==='silent'?'spoken':'silent';writeJson(readingModeKey(),all);
   render();tell(readingMode()==='silent'?'已选择默录：仍会请求麦克风并保存实际录音，默读时不要求发声。':'已选择出声朗读。');
  }
  // Only the server can confirm publication and withdrawal. Local records are hints.
  let publicationVerifiedFor='';
  async function reconcilePublication(){
   if(PHASE1_PRIVATE_ONLY)return;
   if(!draft?.reading?.audioId||!residentAccess()||publicationBusy)return;
   const snapshot=publicationSnapshot(),key=snapshot.owner+':'+snapshot.entryId;
   try{
    const status=await commonsAvailable();
    if(!status.enabled||!samePublicationSnapshot(snapshot))return;
    const response=await fetch('/api/pasture-commons?mode=mine&entry='+encodeURIComponent(snapshot.entryId),{
     credentials:'include',cache:'no-store'
    });
    const data=await response.json();
    if(!response.ok||!data.ok||!samePublicationSnapshot(snapshot))return;
    const items=Array.isArray(data.items)?data.items:[];
    if(items.length>1)throw Error('publication_invariant_failed');
    const all=getJson(publicationKey(),{});
    const row=items[0];
    all[snapshot.entryId]={};
    if(row?.kind==='reading'||row?.kind==='insight')
     all[snapshot.entryId][row.kind]={id:row.id,status:row.status,mode:row.voice,at:iso()};
    writeJson(publicationKey(),all);
    publicationVerifiedFor=key;
    render();
   }catch(_){/* Offline/unconfigured: do not fabricate an authoritative state. */}
  }
  function publicationKey(){return PREFIX+'.'+scope+'.publications.v1'}
  function localPublication(kind){
   const state=getJson(publicationKey(),{});return state?.[draft?.id]?.[kind]||null;
  }
  function recordPublication(kind,value){
   const all=getJson(publicationKey(),{}),entryId=draft?.id;
   if(!entryId)return;
   all[entryId]=all[entryId]||{};
   if(value)all[entryId][kind]=value;else delete all[entryId][kind];
   writeJson(publicationKey(),all);
  }
  // A roadmap placeholder must stay visible yet be natively inert, with no
  // data-action and no route to any remote/public/private write handler.
  function buildingFeatureButton(name,reason='后续阶段'){
   return '<button type="button" class="gs-building-feature" disabled aria-disabled="true" '+
    'data-building-feature="'+escape(name)+'" title="'+escape(reason+' · 建设中')+'">'+
    escape(name)+' <span class="gs-building-label">建设中</span></button>';
  }
  function privateRecoveryPlaceholders(){
   if(!PHASE1_PRIVATE_ONLY)return '';
   return '<div class="gs-future-recovery" aria-label="私人古卷云端保存功能建设中">'+
    buildingFeatureButton('跨设备同步','私人古卷同步尚未实施')+
    buildingFeatureButton('从云端恢复','云端恢复尚未实施')+
    buildingFeatureButton('从备份导入','备份导入尚未实施')+'</div>';
  }
  function publicationView(){
   if(PHASE1_PRIVATE_ONLY){
    return '<section class="gs-publication-choice gs-future-features" aria-label="公开读经功能建设中">'+
     '<h4>共读经卷</h4>'+
     
     '<div class="gs-publication-actions">'+
     '<button type="button" data-action="keep-private" '+(!archivedReadingReady()?'disabled':'')+'>仅私人保存</button>'+
     buildingFeatureButton('发表有声读经','公共声音发表尚未开放')+
     buildingFeatureButton('仅发表经文位置','经文位置公开尚未开放')+
     buildingFeatureButton('查看共读经卷','公共阅读尚未开放')+
     '</div></section>';
   }
   if(draft?.readingJourney?.status!=='completed'||!draft.reading?.audioId||rerecordOriginal)return '';
   const existing=localPublication('reading'),other=localPublication('insight');
   const verified=publicationVerifiedFor===scope+':'+draft.id;
   return '<section class="gs-publication-choice" aria-label="读经完成后私人保存或公开发表">'+
    '<h4>读经已完成 · 发表由你决定</h4>'+
    '<p>原声已收入本人古卷。默认不公开；发表的原声可能被熟人辨认。同一份读经只能选择一种公开形式。</p>'+
    (!verified?'<p>公开状态尚未从服务器确认；发表前会再次校验。</p>':'')+
    (existing?(existing.status==='WITHDRAWN'?'<p>本次公开已撤回；为防止匿名关联，同一档案不可重复发表。</p>':
      '<p>已发表到共读经卷'+(verified?'':'（本机记录待核实）')+'</p><button type="button" data-action="withdraw-reading" '+(publicationBusy?'disabled':'')+'>撤回读经发表</button>'):
      other?'<p>本份读经已用于匿名领受分享，不能再公开同一份声音。请新开一页重新录音。</p>':
      '<div class="gs-publication-actions"><button type="button" data-action="keep-private" '+(publicationBusy?'disabled':'')+'>仅私人保存</button>'+
      (readingMode()==='silent'?'':'<button type="button" data-action="publish-reading" '+(publicationBusy?'disabled':'')+'>发表有声读经</button>')+
      '<button type="button" data-action="publish-reference" '+(publicationBusy?'disabled':'')+'>仅发表经文位置</button></div>')+
    '<a href="/pasture-preview/commons.html" target="_blank" rel="noopener noreferrer">查看共读经卷</a>'+
    '</section>';
  }
  function insightPublicationView(){
   if(PHASE1_PRIVATE_ONLY){
    return '<section class="gs-publication-choice gs-future-features" aria-label="匿名领受与同行互认功能建设中">'+
     '<h4>彼此关怀</h4>'+
     
     '<div class="gs-publication-actions">'+
      buildingFeatureButton('匿名发表领受','公共匿名领受尚未开放')+
      buildingFeatureButton('撤回公开内容','公开发表尚未开放')+
      buildingFeatureButton('真实同行互认','双方互认尚未实施')+
     '</div></section>';
   }
   if(!draft?.insightRecord)return '';
   const existing=localPublication('insight'),other=localPublication('reading');
   const verified=publicationVerifiedFor===scope+':'+draft.id;
   return '<section class="gs-publication-choice" aria-label="跨地域匿名领受分享">'+
    '<h4>匿名领受 · 彼此关怀</h4>'+
    '<p>只允许发表经本人审阅的一句文字；不发表个人原声、完整默想、身份或教会资料。匿名不保证无法从叙事识别本人。</p>'+
    (existing?(existing.status==='WITHDRAWN'?'<p>这份匿名领受已撤回；同一读经档案不可再次发表。</p>':
      '<p>这份领受已匿名发表'+(verified?'':'（本机记录待核实）')+'。</p><button type="button" data-action="withdraw-insight" '+(publicationBusy?'disabled':'')+'>撤回匿名领受</button>'):
      other?'<p>这份读经已选择公开其他形式；为保护匿名，不能同时发表领受。</p>':
      '<button type="button" data-action="publish-insight" '+(publicationBusy?'disabled':'')+'>匿名发表上方文字</button>')+
    '</section>';
  }
  async function commonsAvailable(){
   if(PHASE1_PRIVATE_ONLY)throw Error('第一阶段只开放私人六维古卷，公共内容不在本期范围。');
   const response=await fetch('/api/pasture-commons?mode=status',{credentials:'include',cache:'no-store'});
   const data=await response.json();
   if(!response.ok||data.enabled!==true)throw Error('共读经卷尚未配置独立试验数据库；没有任何内容被公开。');
   return data;
  }
  async function commonsPost(body){
   const response=await fetch('/api/pasture-commons',{
    method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body)
   });
   const data=await response.json();
   if(!response.ok||!data.ok)throw Error('发表服务拒绝请求：'+String(data.reason||response.status));
   return data;
  }
  function publicationSnapshot(){
   return {owner:scope,entryId:draft?.id,audioId:draft?.reading?.audioId};
  }
  function samePublicationSnapshot(s){
   return residentAccess()&&scope===s.owner&&draft?.id===s.entryId&&draft?.reading?.audioId===s.audioId&&!rerecordOriginal;
  }
  async function verifyPrivateRecording(s){
   const voice=await getAudio(s.audioId);
   if(!samePublicationSnapshot(s))throw Error('账号或读经已经改变；本次操作已取消。');
   if(!voice||!voice.size)throw Error('无法取得本人原声。');
   if(voice.size>window.MyGrassAudioRender.MAX_BYTES)throw Error('本次原声超过2MB试验容量；不会截断或上传。');
   const audioBase64=await window.MyGrassAudioRender.base64(voice);
   if(!samePublicationSnapshot(s))throw Error('读经已改变，停止发布。');
   const receipt=await commonsPost({
    action:'attest-recording',entryId:s.entryId,journey:draft.readingJourney,
    mime:voice.type,audioBase64,privateAudioVerificationConsent:true
   });
   return {voice,receiptId:receipt.receiptId};
  }
  async function publishPublicReading(withAudio){
   if(PHASE1_PRIVATE_ONLY){tell('第一阶段只开放私人六维古卷。');return}
   if(publicationBusy||localPublication('reading')||localPublication('insight'))return;
   if(!draft?.reading?.audioId||draft.readingJourney?.status!=='completed'||rerecordOriginal){
    tell('请先完成本人录音并收入古卷。');return;
   }
   if(withAudio&&readingMode()==='silent'){tell('本次为默录，不会把安静录音冒充有声朗读；可仅发表经文位置。');return}
   if(withAudio&&draft.readingJourney?.audio?.mode!=='spoken'){
    tell('旧版录音没有留下可靠的出声方式声明；为保护原声，请新开一页重新录制后再公开。');return;
   }
   if(withAudio&&draft.scripture.translation!=='圣经和合本（神版）'){
    tell('此译本的公开朗读许可尚未核验，但可仅分享经文出处。');return;
   }
   const message=withAudio?
    '你确定把这份真实的读经音频公开发表到共读经卷吗？声音可能让认识你的人辨认出身份；公开朗读需确保有合法权利。':
    '确定只公开本次经文出处，不公开原声或领受吗？';
   if(!window.confirm(message))return;
   if(!window.confirm('为验证原声确实存在，需要将当前原始音频临时传至服务器作完整性核验；服务器只保留摘要和大小，不保存这份私人母本。是否同意？'))return;
   const snap=publicationSnapshot();
   publicationBusy=true;render();tell('正在准备授权发表副本…');
   try{
    const status=await commonsAvailable();
    const {voice,receiptId}=await verifyPrivateRecording(snap);
    if(!samePublicationSnapshot(snap))throw Error('账号或读经已改变。');
    let publicAudio=null;
    if(withAudio){
     // Always render a distinct normalized publication asset, even when DSP is bypassed.
     // Never upload the exact private original as a public audio file.
     publicAudio=await window.MyGrassAudioRender.render(voice,{
      denoise:denoiseEnabled,denoiseStrength,eqEnabled,eq:{...eqBands},
      compEnabled,comp:{threshold:compThreshold,ratio:compRatio},
      reverbEnabled,reverb:{room:reverbRoom,mix:reverbMix}
     });
     if(publicAudio.size>status.pilotAudioLimitBytes)throw Error('公开音频超过2MB试验容量，未发布；请保留私人原声。');
    }
    if(!samePublicationSnapshot(snap))throw Error('账号或读经已改变。');
    const result=await commonsPost({
     action:'publish-reading',entryId:snap.entryId,journey:draft.readingJourney,
     receiptId,translation:draft.scripture.translation,
     mode:withAudio?'spoken':'silent',publishConsent:true,rightsConfirmed:true,consentVersion:'v1',
     ...(withAudio?{audioMime:publicAudio.type,publicAudioBase64:await window.MyGrassAudioRender.base64(publicAudio)}:{})
    });
    if(!samePublicationSnapshot(snap))return;
    recordPublication('reading',{id:result.id,status:result.status,mode:withAudio?'spoken':'reference',at:iso()});
    publicationVerifiedFor=snap.owner+':'+snap.entryId;
    tell('读经已发表到试验共读经卷；私人原声未覆盖，可随时撤回。');
   }catch(e){tell(String(e.message||e))}
   finally{publicationBusy=false;if(samePublicationSnapshot(snap))render()}
  }
  async function publishAnonymousInsight(){
   if(PHASE1_PRIVATE_ONLY){tell('第一阶段只开放私人六维古卷。');return}
   if(publicationBusy||localPublication('insight')||localPublication('reading')||!draft?.insightRecord)return;
   const text=C.trim(microDraft);
   if(!text||C.count(text)>80){tell('请先审阅上方文字，匿名发表最多80字。');return}
   if(!window.confirm('匿名发表以下领受吗？\n\n'+text+'\n\n公开文字可能包含能够反推身份的故事细节，请自行确认。'))return;
   if(!window.confirm('需要将私人原声临时传给服务器验证已完成读经；只保留声音摘要，不公开、不储存私人原声。是否同意？'))return;
   const snap=publicationSnapshot();
   publicationBusy=true;render();tell('正在验证并匿名发表…');
   try{
    await commonsAvailable();
    const {receiptId}=await verifyPrivateRecording(snap);
    if(!samePublicationSnapshot(snap))throw Error('读经或账号已改变。');
    const result=await commonsPost({
     action:'publish-insight',entryId:snap.entryId,receiptId,journey:draft.readingJourney,
     insight:draft.insightRecord,shareText:text,
     publishConsent:true,consentVersion:'v1'
    });
    if(!samePublicationSnapshot(snap))return;
    recordPublication('insight',{id:result.id,status:result.status,at:iso()});
    publicationVerifiedFor=snap.owner+':'+snap.entryId;
    tell('已匿名发表经本人确认的领受；身份仍不可查看或解锁。');
   }catch(e){tell(String(e.message||e))}
   finally{publicationBusy=false;if(samePublicationSnapshot(snap))render()}
  }
  async function withdrawPublication(kind){
   if(publicationBusy)return;
   const current=localPublication(kind);
   if(!current||!window.confirm('确认撤回这份已发表内容吗？撤回后将无法继续公开访问。'))return;
   const snap=publicationSnapshot();publicationBusy=true;render();
   try{
    await commonsAvailable();
    await commonsPost({action:'withdraw',id:current.id});
    if(samePublicationSnapshot(snap)){recordPublication(kind,{...current,status:'WITHDRAWN'});publicationVerifiedFor=snap.owner+':'+snap.entryId;tell('已撤回公开内容，同一份档案不会再重新发表；原始私人档案没有改变。')}
   }catch(e){tell(String(e.message||e))}
   finally{publicationBusy=false;if(samePublicationSnapshot(snap))render()}
  }

function stageReading(){
 const barHeights=Array.from({length:22},(_,i)=>10+Math.round(Math.abs(Math.sin(i*1.41)*Math.cos(i*.53))*46));
 const state=recorderUiState(),hasAudio=!!draft.reading.audioId,linked=!!draft.scripture.verifiedAgainstRecording||draft.readingJourney?.status==='completed';
 const recordDisabled=audioPending||hasAudio;
 const playDisabled=!hasAudio||!linked||!!rerecordOriginal||['arming','recording','paused','finalizing'].includes(journeyPhase);
 const canRerecord=!!draft.readingJourney&&draft.readingJourney.status==='completed'&&hasAudio&&!draft.insightRecord&&!getEntry()?.insightRecord&&!publicationBusy&&!localPublication('reading')&&!localPublication('insight');
 const rerecordDisabled=audioPending||!canRerecord||['arming','recording','paused','finalizing'].includes(journeyPhase);
 const linkDisabled=!hasAudio||linked;
 return '<div class="gs-grid"><section class="gs-panel" aria-label="圣经文字">'+
  '<div class="gs-scripture-heading"><div class="gs-scripture-titlecluster"><h3>今日经文</h3>'+
  '<input class="gs-scripture-reference" data-field="reference" maxlength="96" aria-label="经文出处" value="'+escape(draft.scripture.reference)+'"></div>'+
  '<div class="gs-scripture-controls"><button class="gs-action secondary gs-scripture-nav-button" type="button" data-action="scripture-nav" aria-label="旧约新约、书卷和章节导航">选经文</button>'+
  '<input data-field="translation" maxlength="64" value="'+escape(draft.scripture.translation)+'" hidden></div></div>'+
  '<textarea data-field="scriptureText" maxlength="10000" hidden>'+escape(draft.scripture.text)+'</textarea></section>'+
  '<section class="gs-panel gs-recording-panel gs-voice-station" aria-label="今日读经原声"><h3>今日读经</h3><span class="gs-voice-hidden-brand" aria-hidden="true">ORIGINAL VOICE</span>'+

  '<div class="gs-voice-scripture">'+escape(draft.scripture.reference||'请选择经文')+'</div>'+
  '<div class="gs-reading-mode"><button type="button" data-action="toggle-reading-mode" '+(hasAudio||rerecordOriginal||['arming','recording','paused','finalizing'].includes(journeyPhase)?'disabled':'')+'>方式：'+(readingMode()==='silent'?'默录（安静阅读）':'出声朗读')+'</button>'+
  '</div>'+
  '<div class="gs-recorder-console gs-voice-tape-deck" data-state="'+state+'">'+

    '<div class="gs-recorder-deck">'+
     '<div class="gs-recorder-keys gs-journey-keys"><span class="gs-recorder-key gs-journey-rec-indicator" aria-live="off"><span class="gs-recorder-key-icon">●</span><span>REC</span></span>'+
      '<button class="gs-recorder-key" type="button" data-action="play" '+(playDisabled?'disabled':'')+' aria-label="回听本人今日读经"><span class="gs-recorder-key-icon">▶Ⅱ</span><span>回听/暂停</span></button>'+
      (['arming','recording','paused'].includes(journeyPhase)?
       '<button class="gs-recorder-key gs-recorder-rerecord" type="button" data-action="restart-current-take" aria-label="放弃这遍，从第一节重新开始"><span class="gs-recorder-key-icon">↻</span><span>这遍重来</span></button>':
       rerecordOriginal&&['idle','error'].includes(journeyPhase)?
       '<button class="gs-recorder-key gs-recorder-rerecord" type="button" data-action="cancel-rerecord" aria-label="取消重新录音并恢复原声"><span class="gs-recorder-key-icon">↶</span><span>保留原声</span></button>':
       '<button class="gs-recorder-key gs-recorder-rerecord" type="button" data-action="rerecord" '+(rerecordDisabled?'disabled':'')+' aria-label="重新录制本次读经"><span class="gs-recorder-key-icon">↻</span><span>重新录音</span></button>')+
     '</div></div>'+
    '<div class="gs-recorder-display"><div class="gs-recorder-screen" id="gsRecorderScreen" data-state="'+state+'">'+
      '<div class="gs-recorder-wave" aria-hidden="true">'+barHeights.map((v,i)=>'<span style="--h:'+v+'%;--i:'+i+'"></span>').join('')+'</div>'+
      '<div class="gs-recorder-status" id="gsRecorderStatus">'+recorderStatusText()+'</div></div>'+
    '</div>'+
  '</div>'+
  '<div class="gs-voice-dsp" aria-label="四合一音频机架">'+
    '<div class="gs-voice-dsp-heading" title="效果仅用于试听；分享时才生成处理后的音频"><strong>VOICE DSP / 4-IN-1</strong></div>'+
    '<div class="gs-voice-dsp-channels">'+
      '<div class="gs-voice-dsp-channel gs-dsp-denoise" data-enabled="'+(denoiseEnabled?'true':'false')+'"><b>DENOISE</b>'+
        '<div class="gs-dsp-knob-wrap" style="--knob-angle:'+(-135+denoiseStrength*2.7)+'deg"><span class="gs-dsp-knob-face" aria-hidden="true"></span>'+
          '<input data-dsp-denoise-strength type="range" min="0" max="100" step="5" value="'+denoiseStrength+'" aria-label="降噪强度，0至100" '+(!hasAudio?'disabled':'')+'></div>'+
        '<button type="button" data-action="dsp-denoise" aria-pressed="'+denoiseEnabled+'" '+(!hasAudio?'disabled':'')+'>'+(denoiseEnabled?'ON':'OFF')+'</button>'+
        '<small class="gs-dsp-denoise-value">基础降噪 · '+denoiseStrength+'%</small></div>'+
      '<div class="gs-voice-dsp-channel gs-dsp-eq" data-enabled="'+(eqEnabled?'true':'false')+'"><b>EQ</b>'+
        '<div class="gs-eq-three">'+['low','mid','high'].map((band,i)=>
          '<label class="gs-eq-control" style="--knob-angle:'+(-135+(eqBands[band]+12)*11.25)+'deg" title="'+['低频 180 Hz','中频 1.8 kHz','高频 6 kHz'][i]+'">'+
           '<span class="gs-eq-dial" aria-hidden="true"></span>'+
           '<input type="range" data-dsp-eq-band="'+band+'" min="-12" max="12" step="1" value="'+eqBands[band]+'" aria-label="'+['低频','中频','高频'][i]+'均衡增益（分贝）" '+(!hasAudio?'disabled':'')+'>'+
           '<span class="gs-eq-band-label">'+['LOW','MID','HIGH'][i]+'</span></label>').join('')+'</div>'+
        '<button type="button" data-action="dsp-eq" aria-pressed="'+eqEnabled+'" '+(!hasAudio?'disabled':'')+'>'+(eqEnabled?'ON':'OFF')+'</button>'+
        '<small class="gs-eq-values">低 '+(eqBands.low>0?'+':'')+eqBands.low+' / 中 '+(eqBands.mid>0?'+':'')+eqBands.mid+' / 高 '+(eqBands.high>0?'+':'')+eqBands.high+' dB</small></div>'+
      '<div class="gs-voice-dsp-channel gs-dsp-comp" data-enabled="'+(compEnabled?'true':'false')+'"><b>COMP</b>'+
        '<div class="gs-comp-pair">'+
          '<label class="gs-comp-control" style="--knob-angle:'+(-135+(compThreshold+48)*5.625)+'deg" title="Threshold · 压缩阈值">'+
            '<span class="gs-comp-dial" aria-hidden="true"></span><input type="range" data-dsp-comp-control="threshold" min="-48" max="0" step="1" value="'+compThreshold+'" aria-label="压缩阈值，负48至0分贝" '+(!hasAudio?'disabled':'')+'>'+
            '<span>THR</span></label>'+
          '<label class="gs-comp-control" style="--knob-angle:'+(-135+(compRatio-1)*38.5714)+'deg" title="Ratio · 压缩比">'+
            '<span class="gs-comp-dial" aria-hidden="true"></span><input type="range" data-dsp-comp-control="ratio" min="1" max="8" step="0.5" value="'+compRatio+'" aria-label="压缩比，1比1至8比1" '+(!hasAudio?'disabled':'')+'>'+
            '<span>RATIO</span></label></div>'+
        '<button type="button" data-action="dsp-comp" aria-pressed="'+compEnabled+'" '+(!hasAudio?'disabled':'')+'>'+(compEnabled?'ON':'OFF')+'</button>'+
        '<small class="gs-comp-values">'+compThreshold+' dB · '+compRatio+':1</small>'+
        '<span class="gs-comp-reduction" aria-label="实时增益压缩量"><i class="gs-comp-reduction-bar" aria-hidden="true"></i><output id="gsCompReduction">— dB</output></span></div>'+
      '<div class="gs-voice-dsp-channel gs-dsp-reverb" data-enabled="'+(reverbEnabled?'true':'false')+'"><b>REVERB</b>'+
        '<div class="gs-reverb-pair">'+
          '<label class="gs-reverb-control" style="--knob-angle:'+(-135+reverbRoom*2.7)+'deg" title="ROOM · 房间大小">'+
            '<span class="gs-reverb-dial" aria-hidden="true"></span>'+
            '<input type="range" data-dsp-reverb-control="room" min="0" max="100" step="5" value="'+reverbRoom+'" aria-label="混响空间大小，0至100" '+(!hasAudio?'disabled':'')+'><span>ROOM</span></label>'+
          '<label class="gs-reverb-control" style="--knob-angle:'+(-135+reverbMix*6.75)+'deg" title="MIX · 湿声比例">'+
            '<span class="gs-reverb-dial" aria-hidden="true"></span>'+
            '<input type="range" data-dsp-reverb-control="mix" min="0" max="40" step="2" value="'+reverbMix+'" aria-label="混响比例，0至40%" '+(!hasAudio?'disabled':'')+'><span>MIX</span></label></div>'+
        '<button type="button" data-action="dsp-reverb" aria-pressed="'+reverbEnabled+'" '+(!hasAudio?'disabled':'')+'>'+(reverbEnabled?'ON':'OFF')+'</button>'+
        '<small class="gs-reverb-values">ROOM '+reverbRoom+' · MIX '+reverbMix+'%</small></div>'+
    '</div><p id="gsDspStatus" role="status">'+((denoiseEnabled||eqEnabled||compEnabled||reverbEnabled)?[denoiseEnabled?'降噪':null,eqEnabled?'三段均衡':null,compEnabled?'压缩':null,reverbEnabled?'空间混响':null].filter(Boolean).join(' + ')+' · 仅试听，原声母本不变':'四模块可独立试听 · 全旁路即原声')+'</p></div>'+
  publicationView()+
  '<div id="gsAudioHost" class="gs-audio-host" aria-live="polite"></div>'+
  '<p class="gs-recorder-note">'+(state==='recording'?'正在连续录音。读完一节，请直接点击下一节经文。':state==='arming'?'正在取得麦克风权限…':state==='paused'?'已暂停记录；选择「继续读」恢复，或「结束」封存。':state==='finalizing'?'正在封存本人原声与经节时间线…':rerecordOriginal?(journeyPhase==='error'?'重录未成功。旧原声及经节时间线仍然保留；可重试或选择「保留原声」。':'从左页原段落第一节重新开始。旧原声保留到新录音成功归档。'):linked?'已保存真实读经轨迹，可以回听。':'请点击左侧一节经文，开始今日读经。')+'</p>'+
  '<div class="gs-rule"></div><div class="gs-actions">'+
  '<span class="gs-small">'+(archivedReadingReady()?'原声与所读经文已归档，下一步写下领受。':
    journeyPhase==='completed'?'原声已完成，但古卷尚未归档；请重试。':
    '请从左页点击一节经文开始真实录音；结束后才能进入领受。')+'</span>'+
  (journeyPhase==='completed'&&!archivedReadingReady()?'<button class="gs-action secondary" type="button" data-action="retry-reading-archive">重试归档</button>':'')+
  '<button class="gs-action secondary" type="button" data-action="next-reflection" '+(!archivedReadingReady()?'disabled':'')+'>读经完成 · 进入领受 →</button></div></section></div>';
}

  // All six directions remain relationships surrounding one durable center;
  // nothing here is an automatic public message or an engagement score.
  const LIGHTS=Object.freeze([
   ['OUT','传','出去','这一颗领受想递给谁？（这里仅记下，不会自动发送）','top'],
   ['TIMELINE','忆','关联','这颗领受连接了我生命中的哪一天或哪段经历？','upper-right'],
   ['SCRIPTURE','连','串珠','写下另一处经文出处及经过上下文核实的联系。','lower-right'],
   ['PRAYER','求','祷告','这一颗领受带出怎样的祷告？','bottom'],
   ['ACTION','行','给予','这颗领受催促我采取什么具体行动？','lower-left'],
   ['GOSPEL','去','福音','这颗领受怎样指向基督，成为对人的福音见证？','upper-left']
  ]);
  const insightText=()=>draft.insightDraft||{heardText:'',todayText:''};
  const graphRelations=()=>lightGraph.relations.filter(r=>r.insight_id===draft.insightRecord?.insight_id);
  const graphBridges=()=>(lightGraph.bridges||[]).filter(b=>b.insight_id===draft.insightRecord?.insight_id&&b.status==='active');
  function finalizeInsight(){
   if(draft.insightRecord){focusLight=null;render();return}
   if(journeyPhase!=='completed'||draft.readingJourney?.status!=='completed'||!archivedReadingReady()){
    tell('请先完成读经和私人古卷归档，再点亮中心「领」。');return;
   }
   try{
    const insight=C.createInsightRecord(draft.readingJourney,insightText(),randomId(),iso());
    const oldReflection=draft.reflection;
    draft.insightRecord=insight;
    draft.reflection=[insight.heard_text,insight.today_text].filter(Boolean).join('\n');
    if(!saveEntry()){draft.insightRecord=null;draft.reflection=oldReflection;return}
    focusLight=null;render();tell('中心「领」已形成，六个关系方向现在可以自由展开；所有记录均留在私人古卷。');
   }catch(e){tell(e.message||String(e))}
  }
  function pulseLight(type){
   const node=root.querySelector('.gs-light-node[data-light="'+type+'"]');if(!node)return;
   node.classList.add('is-pulsing');setTimeout(()=>node.classList.remove('is-pulsing'),1250);
  }
  function addLightRelation(){
   if(!draft.insightRecord||!focusLight)return;
   try{
    const rel=C.createLightRelation(draft.insightRecord,focusLight,draft.lightDraft?.[focusLight],randomId(),iso());
    const ev=C.createLightEvent(rel,randomId(),randomId(),'internal',{visibility:'private'},iso());
    const updated={...lightGraph,relations:[...lightGraph.relations,rel],events:[...lightGraph.events,ev]};
    writeJson(persistentKeys().graph,updated);
    lightGraph=updated;draft.lightDraft[focusLight]='';persistDraft();render();pulseLight(focusLight);
    tell('已将这一次连接记入个人古卷；不会自动发送给任何人。');
   }catch(e){tell(e.message||String(e))}
  }
  function addLightBridge(fromId,toId){
   if(!draft.insightRecord||!focusLight)return;
   const relations=graphRelations();
   const from=relations.find(r=>r.relation_id===fromId),to=relations.find(r=>r.relation_id===toId);
   if(!from||!to||from.light_type!==focusLight||from.light_type===to.light_type){
    tell('请从当前维度的一条记录，选择另一维度已有的真实记录。');return;
   }
   if(graphBridges().some(b=>
    (b.from_relation_id===fromId&&b.to_relation_id===toId)||
    (b.from_relation_id===toId&&b.to_relation_id===fromId))){
    tell('两条记录已经建立联系。');return;
   }
   try{
    const bridge=C.createLightBridge(draft.insightRecord,from,to,randomId(),iso());
    const updated={...lightGraph,bridges:[...lightGraph.bridges,bridge]};
    writeJson(persistentKeys().graph,updated);
    lightGraph=updated;focusRelationId=fromId;render();pulseLight(focusLight);
    tell('两个维度的记录已经建立双向联系，可从任一维返回另一维；仍仅保存在私人古卷。');
   }catch(e){tell(String(e.message||e))}
  }
  function followLightBridge(relationId){
   if(!draft.insightRecord)return;
   const relation=graphRelations().find(r=>r.relation_id===relationId);
   if(!relation){tell('这条联系已不在当前领受中。');return}
   focusLight=relation.light_type;focusRelationId=relationId;render();
   const target=[...root.querySelectorAll('.gs-light-history-item')].find(node=>node.dataset.relationId===relationId);
   if(target?.scrollIntoView)target.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  function addInboundEvent(relationId){
   const relation=graphRelations().find(r=>r.relation_id===relationId);
   if(!relation)return;
   try{
    const reply=String(draft.lightDraft?.['reply:'+relationId]||'').trim();
    const ev=C.createInboundEvent(draft.insightRecord,relation,reply,randomId(),randomId(),iso());
    const updated={...lightGraph,events:[...lightGraph.events,ev]};
    writeJson(persistentKeys().graph,updated);
    lightGraph=updated;delete draft.lightDraft['reply:'+relationId];persistDraft();render();pulseLight(focusLight);
    tell('已记下本人所述的收到回应；尚未由对方核验。中心领受原文不变。');
   }catch(e){tell(e.message||String(e))}
  }
  function lightField(){
   const insight=draft.insightRecord,selected=LIGHTS.find(l=>l[0]===focusLight);
   const relations=graphRelations(),bridges=graphBridges();
   const others=relations.filter(r=>r.light_type!==focusLight);
   const titleFor=type=>{const node=LIGHTS.find(l=>l[0]===type);return node?node[1]+' · '+node[2]:'其他方向'};
   const history=selected?relations.filter(r=>r.light_type===focusLight).map(r=>{
    const connected=bridges.filter(b=>b.from_relation_id===r.relation_id||b.to_relation_id===r.relation_id)
     .map(b=>relations.find(other=>other.relation_id===
       (b.from_relation_id===r.relation_id?b.to_relation_id:b.from_relation_id)))
     .filter(Boolean);
    return '<div class="gs-light-history-item'+(focusRelationId===r.relation_id?' is-target':'')+
     '" data-relation-id="'+escape(r.relation_id)+'">'+
     '<p>'+escape(r.to_ref)+'</p><small>'+escape(datetime(r.created_at))+' · 来自中心「领」</small>'+
     (connected.length?'<div class="gs-light-cross-links" aria-label="与其他维度的已存联系">'+
       '<span>已关联：</span>'+connected.map(target=>
         '<button type="button" class="gs-smallbutton" data-action="light-follow" data-relation-id="'+escape(target.relation_id)+'" '+
         'title="前往'+escape(titleFor(target.light_type))+'">'+escape(titleFor(target.light_type))+' →</button>'
       ).join('')+'</div>':'')+
     lightGraph.events.filter(ev=>ev.relation_id===r.relation_id&&ev.direction==='inbound').map(ev=>
       '<p class="gs-light-echo">↳ 本人记下的回应（未经对方核验）：'+escape(ev.payload?.source||'')+'</p>').join('')+
     (others.length?
       '<div class="gs-light-bridge-controls"><label class="gs-field">将这条记录联系到另一维已有的记录'+
       '<select data-light-bridge-target aria-label="选择另一维度中的一条记录"><option value="">选择另一维的记录…</option>'+
       others.map(other=>'<option value="'+escape(other.relation_id)+'">'+
         escape(titleFor(other.light_type)+' · '+String(other.to_ref||'').slice(0,36))+'</option>').join('')+
       '</select></label><button class="gs-smallbutton" type="button" data-action="light-bridge" data-relation-id="'+escape(r.relation_id)+'">建立双向联系</button></div>':
       '<p class="gs-light-hint">想把它与其他维度联系起来？先点击另一维，写下一条真实记录，再回来建立联系。</p>')+
     '<div class="gs-light-inbound"><label class="gs-field">如确实收到对方回应，可在此自行记下（未经平台核验）'+
     '<textarea rows="2" maxlength="1200" data-field="inboundNote" data-relation-id="'+escape(r.relation_id)+'" '+
      'placeholder="仅记录确实发生的回应，不会自动向对方发送">'+
      escape(draft.lightDraft?.['reply:'+r.relation_id]||'')+'</textarea></label>'+
     '<button class="gs-smallbutton" type="button" data-action="light-reply" data-relation-id="'+escape(r.relation_id)+'">记下收到的回应</button></div>'+
     '</div>';
   }).join(''):'';
   return '<section class="gs-light-panel" aria-label="七光关系场">'+
    '<div class="gs-light-orbit" data-focus="'+escape(focusLight||'')+'">'+
     '<button type="button" class="gs-light-center '+(insight?'is-lit':'')+'" data-action="'+(insight?'light-reset':'finalize-insight')+'" aria-label="'+(insight?'返回七光全景':'点亮领受')+'">领</button>'+
     (insight?LIGHTS.map(([type,word,name,prompt,position])=>
      '<button type="button" class="gs-light-node'+(focusLight&&focusLight!==type?' is-dim':'')+
      (relations.some(r=>r.light_type===type)?' is-linked':'')+(focusLight===type?' is-focused':'')+
      '" data-action="light-focus" data-light="'+type+'" data-position="'+position+
      '" title="'+escape(name)+'" aria-label="'+escape(name)+'" aria-pressed="'+(focusLight===type)+'">'+word+'</button>').join(''):'')+
     '</div>'+
     (!insight?'<p class="gs-light-copy">听见 · 于我。准备好时，轻触中心的「领」。</p>':
      !selected?'<p class="gs-light-copy">中心不失 · 六个方向自由展开。点亮其中一维，记下关系，再与其他维彼此联系；无需逐项完成。</p>':
      '<div class="gs-light-detail"><p>'+escape(selected[3])+'</p>'+
       '<label class="gs-field">一次真实的连接<textarea rows="3" maxlength="1200" data-field="lightNote" placeholder="记录真实的人、经文、祷告或行动……">'+escape(draft.lightDraft?.[focusLight]||'')+'</textarea></label>'+
       '<button class="gs-smallbutton" type="button" data-action="light-add">记下连接</button>'+
       (history?'<div class="gs-light-history" aria-label="本维度已保存的记录和相互联系">'+history+'</div>':'')+
      '</div>')+
    '</section>';
  }
  function stageReflection(){
   const insight=draft.insightRecord,words=insightText();
   return '<div class="gs-grid gs-insight-layout">'+
     '<section class="gs-panel" aria-label="听见和于我"><h3>经文 · '+escape(draft.scripture.reference||'尚未定位')+'</h3>'+
     '<div class="gs-scripture-read">'+(draft.scripture.translation==='English Standard Version (ESV)'?
       'ESV · 本地只留经文位置和本人领受；版权正文请返回读经页即时阅读。':
       escape(draft.scripture.text||'请先完成本人原声读经。'))+'</div>'+
     '<div class="gs-insight-writing">'+
      '<label class="gs-field">这段经文里，我听见了什么？<textarea rows="3" data-field="heardText" '+(insight?'disabled':'')+' placeholder="听见……">'+escape(words.heardText||'')+'</textarea></label>'+
      '<label class="gs-field">这与今天的我有什么关系？<textarea rows="4" data-field="todayText" '+(insight?'disabled':'')+' placeholder="今天……">'+escape(words.todayText||'')+'</textarea></label>'+
      (insight?'<p class="gs-small">原始领受已确立；六个关系方向可随时记下联系、祷告、行动与回应，原文保持不变。</p>':(!draft.readingJourney&&draft.reflection?'<p class="gs-small">旧版默想原文（保持不变）</p><div class="gs-note-source">'+escape(draft.reflection)+'</div>':''))+
     '</div></section>'+
     '<section class="gs-panel gs-light-stage" aria-label="领受与七光">'+lightField()+
      (insight?'<div class="gs-actions"><button type="button" class="gs-smallbutton" data-action="next-sharing">一粒牧草 →</button></div>':'')+
     '</section></div>';
  }
  function stageSharing(){
   const saved=getEntry(),associated=micros.filter(m=>m.entryId===draft.id);
   return '<div class="gs-grid">'+
    '<section class="gs-panel" aria-label="原始默想母本"><h3>默想母本</h3>'+
    '<div class="gs-small">'+escape(draft.scripture.reference||'尚未定位')+'</div>'+
    '<div class="gs-note-source">'+escape(draft.reflection||'还没有写下默想。')+'</div>'+
    '<div class="gs-actions"><button class="gs-smallbutton" type="button" data-action="tab" data-tab="reflection">回到默想</button>'+
    '<span class="gs-badge">'+(saved?'母本已保存':'先保存母本')+'</span></div></section>'+
    '<section class="gs-panel" aria-label="微分享私藏"><h3>一粒牧草</h3>'+
    '<label class="gs-field">一句真实的领受<textarea id="gsMicroText" class="gs-micro" maxlength="120" placeholder="一句话，也可以成为他人的祝福。">'+escape(microDraft)+'</textarea></label>'+
    '<div class="gs-meter" id="gsMicroCount">'+C.count(microDraft)+' / 80字</div>'+
    '<div class="gs-actions"><button class="gs-action secondary" type="button" data-action="suggest-micro">摘取一句</button>'+
    '<button class="gs-action" type="button" data-action="save-micro" '+(!saved?'disabled':'')+'>私人收藏</button></div>'+
    '<div class="gs-rule"></div><h4>已留下</h4>'+
    (associated.length?'<div class="gs-archive">'+associated.map(m=>
      '<button type="button" data-action="copy-micro" data-id="'+escape(m.id)+'">'+escape(m.text)+
      '<span class="gs-archive-date">'+escape(datetime(m.createdAt))+' · 私密 · 点击复制</span></button>').join('')+'</div>':
      '<div class="gs-empty">还没有留下微分享。</div>')+insightPublicationView()+'</section></div>';
  }
  let microDraft='';
  function render(){
   if(!residentAccess()||!draft||!document.body.classList.contains('grassbook-open'))return;
   const tabs=[['reading','读经'],['reflection','领受'],['sharing','牧养']];
   root.innerHTML=
    '<header class="gs-head"><div class="gs-head-title">我的牧草</div>'+
    '<nav class="gs-steps" aria-label="我的牧草三个阶段">'+tabs.map(([id,name])=>
      '<button type="button" data-action="tab" data-tab="'+id+'" aria-selected="'+(tab===id)+'">'+name+'</button>').join('')+'</nav></header>'+
    '<main class="gs-stage">'+(archiveOpen?
      '<div class="gs-grid gs-archive-only"><section class="gs-panel"><h3>个人古卷</h3>'+insertArchiveText()+'</section></div>':
      tab==='reading'?stageReading():tab==='reflection'?stageReflection():stageSharing())+'</main>'+
    '<footer class="gs-foot"><span class="gs-local-only" role="status" title="目前仅本机保存，尚未提供跨设备云端备份；请导出私人档案并单独保存原声。">仅存本机 · 请备份</span>'+
    '<div class="gs-actions">'+
    '<button class="gs-smallbutton" type="button" data-action="download-audio" '+(!draft?.reading?.audioId||!!rerecordOriginal||['arming','recording','paused','finalizing'].includes(journeyPhase)?'disabled':'')+'>保存原声</button>'+
    '<button class="gs-smallbutton" type="button" data-action="export">导出档案</button>'+
    '<button class="gs-smallbutton" type="button" data-action="backup-secure" '+(backupBusy||cloudRestoreBusy||cloudPrepareBusy?'disabled':'')+' title="包含本人古卷与全部原声，须自行保管口令与文件">加密备份</button>'+
    '<button class="gs-smallbutton" type="button" data-action="restore-secure" '+(backupBusy||cloudRestoreBusy||cloudPrepareBusy?'disabled':'')+' title="仅在本机空白古卷恢复同一账号的加密备份">恢复备份</button>'+
    '<button class="gs-smallbutton" type="button" data-action="prepare-cloud-local" '+(backupBusy||cloudPrepareBusy||cloudRestoreBusy?'disabled':'')+' title="只在本机整理加密同步候选档案，不会上传云端">整理云同步档案</button>'+
    '<button class="gs-smallbutton" type="button" data-action="restore-cloud" '+(backupBusy||cloudPrepareBusy||cloudRestoreBusy?'disabled':'')+' title="经本人确认后从私人加密云端恢复，不覆盖任何旧原声">云端恢复</button>'+ 
    '<button class="gs-smallbutton" type="button" data-action="'+(archiveOpen?'return-stage':'archive')+'">'+(archiveOpen?'返回':'翻阅档案')+'</button></div>'+
    privateRecoveryPlaceholders()+'</footer>'+
    '<input type="file" id="gsBackupRestoreFile" data-grass-backup-file accept=".json,application/json" hidden aria-label="选择我的牧草加密备份文件">'+
    '<div class="gs-status" id="gsStatus" role="status" aria-live="polite">'+escape(notice)+'</div>';
   if(tab==='reading'&&!archiveOpen&&!rerecordOriginal&&draft.reading.audioId&&(draft.scripture.verifiedAgainstRecording||draft.readingJourney?.status==='completed')){
    const host=$('#gsAudioHost');
    if(host&&activePlayer&&activePlayer.dataset.audioId===draft.reading.audioId&&
       activePlayer.dataset.entryId===draft.id&&activePlayer.dataset.ownerScope===scope){
     host.replaceChildren(activePlayer); // Preserve ongoing playback across right-page redraws.
    }else void restoreAudio(draft.reading.audioId);
   }else if(activePlayer)clearPlayer();
  }
  // The sound blob is a separate original asset; it is NEVER treated as voice-model consent.
  function audioDatabase(){
   return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window))return reject(Error('当前浏览器无法保存原始音频。'));
    const open=indexedDB.open(PREFIX+'.audio',2);
    open.onupgradeneeded=()=>{
      if(!open.result.objectStoreNames.contains('recordings'))open.result.createObjectStore('recordings',{keyPath:'id'});
      if(!open.result.objectStoreNames.contains('cloudRestoreJournal'))open.result.createObjectStore('cloudRestoreJournal',{keyPath:'owner'});
    };
    open.onerror=()=>reject(open.error||Error('音频库开启失败'));
    open.onblocked=()=>reject(Error('另一标签页正在使用旧版原声库，请关闭后重试'));
    open.onsuccess=()=>{open.result.onversionchange=()=>open.result.close();resolve(open.result)};
   });
  }
  async function putAudio(id,blob){
   const db=await audioDatabase();
   try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('recordings','readwrite');
    tx.objectStore('recordings').put({id,owner:scope,blob,createdAt:iso(),mimeType:blob.type});
    tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
   })}finally{db.close()}
  }
  // Atomic write-once restore. Never use the ordinary recorder's put() for imports.
  async function putAudioIfAbsent(id,blob){
   const owner=scope;
   if(!residentAccess()||owner!==residentScope()||
      typeof id!=='string'||!id.startsWith(owner+':')||
      !(blob instanceof Blob)||!blob.size||blob.size>20*1024*1024)
    throw Error('原声音频与登录居民不匹配或大小无效');
   const db=await audioDatabase();
   try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('recordings','readwrite');
    // IDB add() is transactional and fails if any other tab saved this ID first.
    const req=tx.objectStore('recordings').add({id,owner,blob,createdAt:iso(),mimeType:blob.type});
    tx.oncomplete=()=>resolve(true);
    tx.onerror=()=>reject(tx.error||req.error||Error('原声音频已经存在，拒绝覆盖'));
    tx.onabort=()=>reject(tx.error||req.error||Error('原声恢复被取消'));
   })}finally{db.close()}
  }
  async function getAudio(id){
   const db=await audioDatabase();
   try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('recordings','readonly');
    const request=tx.objectStore('recordings').get(id);
    request.onsuccess=()=>resolve(request.result?.owner===scope?request.result.blob:null);
    request.onerror=()=>reject(request.error);
   })}finally{db.close()}
  }
  function broadcastReadingAudioProgress(state,player){
   const duration=Number(player?.duration),currentTime=Number(player?.currentTime);
   // Keep the existing left-page reader unchanged: broadcast calibrated journey time.
   const calibrated=soundMediaToJourneyMs(Number.isFinite(currentTime)?currentTime*1000:0,player);
   document.dispatchEvent(new CustomEvent('mygrass:reading-audio-progress',{detail:{
    state,currentTime:calibrated==null?(Number.isFinite(currentTime)?currentTime:0):calibrated/1000,
    duration:Number.isFinite(duration)?duration:0,audioId:draft.reading.audioId||null
   }}));
  }

  // Both audition effects share a single media element and a single Web Audio graph.
  // The original audio blob is never altered, rendered or uploaded here.
  function releaseDenoiseMonitor(){
   denoiseRequest++;
   const m=denoiseMonitor;denoiseMonitor=null;denoisePending=null;
   if(!m)return;
   for(const node of [m.source,m.dry,m.wet,m.cleanFeed,m.noiseFeed,m.highpass,m.effect,m.low,m.mid,m.high,m.compressor,m.compBypass,m.compWet,m.compOutput,m.reverbDry,m.reverbWet,m.reverbLowpass,m.convolver]){
    try{node?.disconnect()}catch(_){}
   }
   if(m.context?.state!=='closed')m.context?.close?.().catch(()=>{});
  }
  function updateDenoiseControls(){
   const button=root.querySelector('[data-action="dsp-denoise"]');
   if(button){button.textContent=denoiseEnabled?'ON':'OFF';button.setAttribute('aria-pressed',String(denoiseEnabled))}
   const box=root.querySelector('.gs-dsp-denoise');if(box)box.dataset.enabled=String(denoiseEnabled);
   const eqButton=root.querySelector('[data-action="dsp-eq"]');
   if(eqButton){eqButton.textContent=eqEnabled?'ON':'OFF';eqButton.setAttribute('aria-pressed',String(eqEnabled))}
   const eqBox=root.querySelector('.gs-dsp-eq');if(eqBox)eqBox.dataset.enabled=String(eqEnabled);
   const compButton=root.querySelector('[data-action="dsp-comp"]');
   if(compButton){compButton.textContent=compEnabled?'ON':'OFF';compButton.setAttribute('aria-pressed',String(compEnabled))}
   const compBox=root.querySelector('.gs-dsp-comp');if(compBox)compBox.dataset.enabled=String(compEnabled);
   const reverbButton=root.querySelector('[data-action="dsp-reverb"]');
   if(reverbButton){reverbButton.textContent=reverbEnabled?'ON':'OFF';reverbButton.setAttribute('aria-pressed',String(reverbEnabled))}
   const reverbBox=root.querySelector('.gs-dsp-reverb');if(reverbBox)reverbBox.dataset.enabled=String(reverbEnabled);
   const status=root.querySelector('#gsDspStatus');
   if(status){
    const active=[denoiseEnabled?'降噪':null,eqEnabled?'三段均衡':null,compEnabled?'压缩':null,reverbEnabled?'空间混响':null].filter(Boolean);
    status.textContent=active.length?active.join(' + ')+' · 仅试听，原声母本不变':'DSP 已旁路 · 正在聆听原声';
   }
  }
  function applyDspSettings(){
   const m=denoiseMonitor;if(!m?.source)return;
   const now=m.context.currentTime;
   const useDenoise=denoiseEnabled&&!!m.effect;
   const processed=useDenoise||eqEnabled||compEnabled||reverbEnabled;
   m.dry.gain.setTargetAtTime(processed?0:1,now,.012);
   m.wet.gain.setTargetAtTime(processed?1:0,now,.012);
   m.cleanFeed.gain.setTargetAtTime(processed&&!useDenoise?1:0,now,.012);
   if(m.noiseFeed)m.noiseFeed.gain.setTargetAtTime(useDenoise?1:0,now,.012);
   if(m.effect)m.effect.port.postMessage({type:'strength',strength:denoiseStrength});
   for(const band of ['low','mid','high']){
    m[band].gain.setTargetAtTime(eqEnabled?eqBands[band]:0,now,.012);
   }
   if(m.compressor){
    m.compressor.threshold.setTargetAtTime(compThreshold,now,.012);
    m.compressor.ratio.setTargetAtTime(compRatio,now,.012);
    m.compBypass.gain.setTargetAtTime(compEnabled?0:1,now,.012);
    m.compWet.gain.setTargetAtTime(compEnabled?1:0,now,.012);
   }
   if(m.reverbWet&&m.reverbDry){
    m.reverbDry.gain.setTargetAtTime(1,now,.018);
    m.reverbWet.gain.setTargetAtTime(reverbEnabled?reverbMix/100:0,now,.025);
   }
  }
  // Deterministically generated room impulse: no uploads, files, random meter or presets.
  function makeVoiceRoomImpulse(context,room){
   const scale=Math.max(0,Math.min(100,Number(room)||0))/100;
   const seconds=.22+scale*1.38;
   const sampleCount=Math.max(1,Math.ceil(context.sampleRate*seconds));
   const buffer=context.createBuffer(2,sampleCount,context.sampleRate);
   const amplitude=.6/Math.sqrt(context.sampleRate*.14);
   for(let channel=0;channel<2;channel++){
    let seed=(channel?71237:15937)+Math.round(scale*1000);
    const values=buffer.getChannelData(channel);
    for(let i=0;i<sampleCount;i++){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     const noise=(seed/2147483648)-1;
     const progress=i/sampleCount;
     const fade=Math.pow(1-progress,2)*Math.exp(-3*progress);
     values[i]=noise*fade*amplitude;
    }
    // Small early reflections make a room feel present without producing an echo.
    for(const [delay,gain] of [[.018,.095],[.033,.065],[.058,.035]]){
     const position=Math.floor((delay+channel*.0015)*context.sampleRate);
     if(position<sampleCount)values[position]+=gain;
    }
   }
   return buffer;
  }
  function applyDenoiseSetting(){applyDspSettings()}
  async function loadDenoiseWorklet(m,request,owner,audioId){
   if(!denoiseEnabled||!m||m.effect)return !!m?.effect;
   if(m.workletPending)return m.workletPending;
   const task=(async()=>{
    try{
     if(!m.context.audioWorklet?.addModule||!window.AudioWorkletNode)throw Error('AudioWorklet 不可用');
     await m.context.audioWorklet.addModule('/pasture-preview/my-grass-denoise-worklet-v1.js');
     if(request!==denoiseRequest||m!==denoiseMonitor||m.player!==activePlayer||
       owner!==scope||audioId!==draft?.reading?.audioId||!residentAccess())return false;
     const highpass=m.context.createBiquadFilter();
     highpass.type='highpass';highpass.frequency.value=75;highpass.Q.value=.707;
     const effect=new AudioWorkletNode(m.context,'my-grass-denoise-v1');
     const noiseFeed=m.context.createGain();noiseFeed.gain.value=0;
     m.source.connect(highpass);
     highpass.connect(effect);effect.connect(noiseFeed);noiseFeed.connect(m.low);
     m.highpass=highpass;m.effect=effect;m.noiseFeed=noiseFeed;
     applyDspSettings();return true;
    }catch(e){
     // EQ remains usable if only the optional denoiser fails to load.
     if(request===denoiseRequest&&m===denoiseMonitor){
      denoiseEnabled=false;updateDenoiseControls();applyDspSettings();
      tell('降噪不可用，已保留原声与均衡试听：'+String(e?.message||e));
     }
     return false;
    }
   })();
   m.workletPending=task;
   try{return await task}finally{if(m.workletPending===task)m.workletPending=null}
  }
  async function connectDspMonitor(player){
   if(!(denoiseEnabled||eqEnabled||compEnabled||reverbEnabled)||!player||player!==activePlayer)return false;
   if(denoiseMonitor?.player===player&&denoiseMonitor.source){
    await denoiseMonitor.context.resume();
    const m=denoiseMonitor;
    if(denoiseEnabled&&!m.effect)await loadDenoiseWorklet(m,denoiseRequest,scope,player.dataset.audioId);
    applyDspSettings();return !!(denoiseEnabled||eqEnabled||compEnabled||reverbEnabled);
   }
   if(denoisePending)return denoisePending;
   const AudioCtor=window.AudioContext||window.webkitAudioContext;
   if(!AudioCtor){denoiseEnabled=false;eqEnabled=false;compEnabled=false;reverbEnabled=false;updateDenoiseControls();tell('当前浏览器不支持 Web Audio，已保留原声回听。');return false}
   const request=++denoiseRequest,owner=scope,audioId=player.dataset.audioId;
   const task=(async()=>{
    let context=null,source=null,m=null;
    try{
     context=new AudioCtor();
     await context.resume();
     if(request!==denoiseRequest||player!==activePlayer||owner!==scope||
       audioId!==draft?.reading?.audioId||!residentAccess()){await context.close();return false}
     const dry=context.createGain(),wet=context.createGain(),cleanFeed=context.createGain();
     const low=context.createBiquadFilter(),mid=context.createBiquadFilter(),high=context.createBiquadFilter();
     const compressor=context.createDynamicsCompressor();
     compressor.threshold.value=-24;compressor.ratio.value=2.5;
     compressor.knee.value=12;compressor.attack.value=.012;compressor.release.value=.20;
     const compBypass=context.createGain(),compWet=context.createGain();
     compBypass.gain.value=1;compWet.gain.value=0;
     const compOutput=context.createGain(),reverbDry=context.createGain(),reverbWet=context.createGain();
     const convolver=context.createConvolver(),reverbLowpass=context.createBiquadFilter();
     convolver.normalize=false;
     convolver.buffer=makeVoiceRoomImpulse(context,reverbRoom);
     reverbLowpass.type='lowpass';reverbLowpass.frequency.value=4200;reverbLowpass.Q.value=.707;
     reverbDry.gain.value=1;reverbWet.gain.value=0;
     low.type='lowshelf';low.frequency.value=180;
     mid.type='peaking';mid.frequency.value=1800;mid.Q.value=.9;
     high.type='highshelf';high.frequency.value=6000;
     dry.gain.value=1;wet.gain.value=0;cleanFeed.gain.value=0;
     for(const node of [low,mid,high])node.gain.value=0;
     source=context.createMediaElementSource(player);
     // Dry route is wired first. Processing failures cannot erase the original file.
     source.connect(dry);dry.connect(context.destination);
     source.connect(cleanFeed);cleanFeed.connect(low);low.connect(mid);mid.connect(high);
     high.connect(wet);
     wet.connect(compBypass);compBypass.connect(compOutput);
     wet.connect(compressor);compressor.connect(compWet);compWet.connect(compOutput);
     // Post-COMP room: intact speech goes direct; only a filtered room tail is mixed back.
     compOutput.connect(reverbDry);reverbDry.connect(context.destination);
     compOutput.connect(convolver);convolver.connect(reverbLowpass);
     reverbLowpass.connect(reverbWet);reverbWet.connect(context.destination);
     m={context,player,source,dry,wet,cleanFeed,low,mid,high,compressor,compBypass,compWet,compOutput,reverbDry,reverbWet,convolver,reverbLowpass,effect:null,noiseFeed:null,highpass:null};
     denoiseMonitor=m;
     applyDspSettings();
     if(denoiseEnabled)await loadDenoiseWorklet(m,request,owner,audioId);
     if(request!==denoiseRequest||m!==denoiseMonitor)return false;
     applyDspSettings();return true;
    }catch(e){
     // If MediaElementSourceNode exists, keep its dry audio route alive.
     if(m&&m===denoiseMonitor){
      denoiseEnabled=false;eqEnabled=false;compEnabled=false;reverbEnabled=false;updateDenoiseControls();applyDspSettings();
     }else if(source&&context){
      try{source.connect(context.destination)}catch(_){}
      denoiseMonitor={context,player,source};
     }else if(context){context.close().catch(()=>{})}
     tell('DSP 试听失败，已切回原声：'+String(e?.message||e));
     return false;
    }
   })();
   denoisePending=task;
   try{return await task}finally{if(denoisePending===task)denoisePending=null}
  }
  function updateCompReduction(player){
   const output=root.querySelector('#gsCompReduction');if(!output)return;
   const m=denoiseMonitor;
   const reduction=m?.compressor?.reduction;
   const valid=compEnabled&&player===activePlayer&&!player.paused&&!player.ended&&typeof reduction==='number'&&Number.isFinite(reduction);
   const db=valid?Math.max(0,Math.min(24,-reduction)):null;
   output.textContent=db==null?'— dB':db.toFixed(1)+' dB';
   const bar=root.querySelector('.gs-comp-reduction-bar');
   if(bar)bar.style.width=(db==null?0:(db/24)*100)+'%';
  }
  async function connectDenoiseMonitor(player){return connectDspMonitor(player)}
  async function toggleDenoisePreview(){
   if(!draft.reading.audioId||rerecordOriginal||['arming','recording','paused','finalizing'].includes(journeyPhase)){
    tell('请先完成这次原声朗读，才可以试听降噪。');return;
   }
   denoiseEnabled=!denoiseEnabled;updateDenoiseControls();
   if(!denoiseEnabled){applyDspSettings();return}
   let player=activePlayer;
   if(!player||player.dataset.audioId!==draft.reading.audioId)player=await restoreAudio(draft.reading.audioId);
   if(!player){denoiseEnabled=false;updateDenoiseControls();return}
   if(await connectDspMonitor(player)){
    try{if(player.paused)await player.play()}catch(e){tell('降噪已就绪，请点击回听试听。')}
   }
  }
  async function toggleEqPreview(){
   if(!draft.reading.audioId||rerecordOriginal||['arming','recording','paused','finalizing'].includes(journeyPhase)){
    tell('请先完成本次读经，才可以试听 EQ。');return;
   }
   eqEnabled=!eqEnabled;updateDenoiseControls();
   if(!eqEnabled){applyDspSettings();return}
   let player=activePlayer;
   if(!player||player.dataset.audioId!==draft.reading.audioId)player=await restoreAudio(draft.reading.audioId);
   if(!player){eqEnabled=false;updateDenoiseControls();return}
   if(await connectDspMonitor(player)){
    try{if(player.paused)await player.play()}catch(e){tell('EQ 已就绪，请点击回听试听。')}
   }
  }

  async function toggleCompPreview(){
   if(!draft.reading.audioId||rerecordOriginal||['arming','recording','paused','finalizing'].includes(journeyPhase)){
    tell('请先完成读经，才可以试听动态压缩。');return;
   }
   compEnabled=!compEnabled;updateDenoiseControls();
   if(!compEnabled){applyDspSettings();updateCompReduction(activePlayer);return}
   let player=activePlayer;
   if(!player||player.dataset.audioId!==draft.reading.audioId)player=await restoreAudio(draft.reading.audioId);
   if(!player){compEnabled=false;updateDenoiseControls();return}
   if(await connectDspMonitor(player)){
    try{if(player.paused)await player.play()}catch(e){tell('压缩器已就绪，请点击回听开始试听。')}
   }
  }

  async function toggleReverbPreview(){
   if(!draft.reading.audioId||rerecordOriginal||['arming','recording','paused','finalizing'].includes(journeyPhase)){
    tell('请先完成原声朗读，才能试听空间混响。');return;
   }
   reverbEnabled=!reverbEnabled;updateDenoiseControls();
   if(!reverbEnabled){applyDspSettings();return}
   let player=activePlayer;
   if(!player||player.dataset.audioId!==draft.reading.audioId)player=await restoreAudio(draft.reading.audioId);
   if(!player){reverbEnabled=false;updateDenoiseControls();return}
   if(await connectDspMonitor(player)){
    try{if(player.paused)await player.play()}catch(_){tell('混响已就绪，请点击回听试听。')}
   }
  }

  function clearPlayer(){
   // Cancel late IndexedDB reads before changing accounts, drafts or recording takes.
   audioRestoreToken++;audioRestorePending=null;
   releaseDenoiseMonitor();
   if(activePlayer)broadcastReadingAudioProgress('cleared',activePlayer);
   try{activePlayer?.pause?.()}catch(_){}
   activePlayer=null;
   if(activeAudioURL){URL.revokeObjectURL(activeAudioURL);activeAudioURL=null}
  }
  async function restoreAudio(id){
   const host=$('#gsAudioHost'),entryId=draft?.id,owner=scope;
   if(!host||!id||!residentAccess())return null;
   if(activePlayer?.dataset.audioId===id&&activePlayer.dataset.entryId===entryId&&
      activePlayer.dataset.ownerScope===owner&&activePlayer.isConnected)return activePlayer;
   if(audioRestorePending?.id===id&&audioRestorePending.host===host&&
      audioRestorePending.owner===owner&&audioRestorePending.entryId===entryId)return audioRestorePending.promise;
   const token=++audioRestoreToken;
   const pending={id,host,owner,entryId,promise:null};
   pending.promise=(async()=>{
    try{
     const blob=await getAudio(id);
     if(token!==audioRestoreToken||!residentAccess()||scope!==owner||draft?.id!==entryId||
        draft?.reading?.audioId!==id||rerecordOriginal||host!==$('#gsAudioHost'))return null;
     if(!blob){host.textContent='本机没有找到对应原声。请重新录制。';return null}
     clearPlayer();
     activeAudioURL=URL.createObjectURL(blob);
     const player=document.createElement('audio');
     player.preload='metadata';player.src=activeAudioURL;player.hidden=true;
     player.dataset.audioId=id;player.dataset.entryId=entryId;player.dataset.ownerScope=owner;
     activePlayer=player;host.replaceChildren(player);
     const sync=()=>{
      if(player!==activePlayer)return;
      const state=player.ended||player.paused?'linked':'playing';
      const consoleNode=$('.gs-recorder-console'),screen=$('#gsRecorderScreen'),status=$('#gsRecorderStatus');
      if(consoleNode)consoleNode.dataset.state=state;if(screen)screen.dataset.state=state;
      if(status)status.textContent=state==='playing'?'PLAY · 正在回听':'LINKED · 已与 '+draft.scripture.reference+' 绑定';
     };
     player.addEventListener('play',()=>{
      if(player!==activePlayer)return;
      sync();broadcastReadingAudioProgress('playing',player);
     });
     player.addEventListener('timeupdate',()=>{
      if(player!==activePlayer)return;
      broadcastReadingAudioProgress(player.ended?'ended':player.paused?'paused':'playing',player);
      updateCompReduction(player);
     });
     player.addEventListener('pause',()=>{if(player!==activePlayer)return;sync();if(!player.ended)broadcastReadingAudioProgress('paused',player)});
     player.addEventListener('ended',()=>{if(player!==activePlayer)return;sync();broadcastReadingAudioProgress('ended',player)});
     return player;
    }catch(e){
     if(host===$('#gsAudioHost')&&scope===owner&&draft?.id===entryId)
      host.textContent='无法读取本机原声：'+String(e.message||e);
     return null;
    }
   })();
   audioRestorePending=pending;
   try{return await pending.promise}finally{
    if(audioRestorePending===pending)audioRestorePending=null;
   }
  }
async function deleteAudio(id){
 if(!id)return;
 const db=await audioDatabase();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('recordings','readwrite');tx.objectStore('recordings').delete(id);
  tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 })}finally{db.close()}
}

  // Audio encoders can pad or trim durations. Map saved verse clock to real media clock
  // only for audition, leaving saved original boundaries and recordings unchanged.
  function soundMediaDurationMs(player){
   const seconds=Number(player?.duration);
   return Number.isFinite(seconds)&&seconds>0?seconds*1000:null;
  }
  function soundMediaToJourneyMs(mediaMs,player,model=soundPathModel(draft?.readingJourney)){
   const duration=soundMediaDurationMs(player);
   if(!model||!duration||!Number.isFinite(mediaMs))return null;
   return Math.max(0,Math.min(model.total,mediaMs/duration*model.total));
  }
async function togglePlayback(){
 if(!draft.reading.audioId){tell('还没有可回听的本人原声。');return}
 if(!draft.scripture.verifiedAgainstRecording&&draft.readingJourney?.status!=='completed'){tell('这份旧版原声尚未与经文绑定。');return}
 let player=activePlayer;
 if(!player||player.dataset.audioId!==draft.reading.audioId)player=await restoreAudio(draft.reading.audioId);
 if(!player)return;
 if(player.paused||player.ended){
  if(player.ended)player.currentTime=0;
  if(denoiseEnabled||eqEnabled||compEnabled||reverbEnabled)await connectDspMonitor(player);
  await player.play().catch(()=>{tell('原声暂无法播放，请检查浏览器音频权限。')});
 }
 else player.pause();
}
function linkRecording(){
 if(!draft.reading.audioId){tell('请先完成一次本人原声录音。');return}
 const reference=C.trim(draft.scripture.reference);
 if(!reference){tell('请先选择左侧经文。');return}
 if(!window.confirm('确认将这次本人原声与「'+reference+'」建立绑定吗？绑定后才能回听。'))return;
 draft.scripture.verifiedAgainstRecording=true;persistDraft();render();tell('已建立经文与本人原声的绑定，可以回听。');
}
function cancelRerecord(){
 if(!rerecordOriginal||!['idle','error'].includes(journeyPhase))return;
 rerecordOriginal=null;journey=draft.readingJourney||null;
 journeyPhase=journey?.status==='completed'?'completed':'idle';
 journeyFinalMs=journey?.durationMs||0;journeyError='';
 C.setRuntimeReadingJourney(journey);emitJourneyState();render();
 tell('已取消重录，原声及经节记录保持不变。');
}
function rerecordAudio(){
 if(publicationBusy||localPublication('reading')||localPublication('insight')){
  tell('这份读经已有公开记录，不能改写已发表的原声；请新开一页重新录音。');return;
 }
 if(rerecordOriginal){tell('请从左页第一节开始重录，或点击「保留原声」取消。');return}
 if(['arming','recording','paused','finalizing'].includes(journeyPhase))return;
 const archived=getEntry();
 if(!draft.reading.audioId||draft.readingJourney?.status!=='completed'){
  tell('请先完成一次逐节读经，才能重新录音。');return;
 }
 if(draft.insightRecord||archived?.insightRecord){
  tell('这次读经已形成正式领受，不能直接改写原声与经节出处；请新开一页，留下新的读经见证。');return;
 }
 if(archived?.shareIds?.length||micros.some(m=>m.entryId===draft.id)){
  tell('这份读经已有关联牧草，请新开一页，避免修改既有来源。');return;
 }
 if(!window.confirm('重新录制本次读经吗？可在本章重新选择起始节，并按这次实际读到的经节结束。若与原范围不同，保存前会再次确认。旧原声保留到新录音成功归档。'))return;
 rerecordOriginal={audioId:draft.reading.audioId,scope,draftId:draft.id,journey:draft.readingJourney};
 clearPlayer();journey=null;journeyPhase='idle';journeyFinalMs=0;journeyError='';
 C.setRuntimeReadingJourney(null);emitJourneyState();render();
 tell('进入重录准备：请点击左页本章想开始的一节；实际读到哪里就可以在哪里结束，原声在新录音保存前不会改变。');
}
async function startOrStopRecording(){
   if(recorder?.state==='recording'){recorder.stop();return}
   if(audioPending)return;
   if(draft.reading.audioId){tell('已经有一份录音；如要替换，请使用「↻ 重录」。');return}
   if(!recordingSelectionReady()){tell('请先完成左侧经文的阅读选择，再开始录音。');return}
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){tell('当前浏览器不支持麦克风录音。仍可保存文字；建议换用支持录音的浏览器。');return}
   audioPending=true;
   try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
    const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported?.(t));
    recordStream=stream;recordChunks=[];
    recorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
    recorder.ondataavailable=e=>{if(e.data&&e.data.size>0)recordChunks.push(e.data)};
    recorder.onerror=e=>tell('录音出现错误：'+String(e.error?.message||e.error||'未知原因'));
    recorder.onstop=async()=>{
      if(recordLimit)clearTimeout(recordLimit);
      stream.getTracks().forEach(t=>t.stop());recordStream=null;
      if(!draft||!residentAccess()||scope!==residentScope()){audioPending=false;return}
      const elapsed=Math.max(1,Math.round((Date.now()-recordStart)/1000));
      const blob=new Blob(recordChunks,{type:recorder.mimeType||recordChunks[0]?.type||'audio/webm'});
      if(!blob.size){audioPending=false;tell('没有取得有效录音，请重新尝试。');render();return}
      if(blob.size>20*1024*1024){audioPending=false;tell('这段录音超过20MB，请分段朗读并保存。');render();return}
      const audioId=scope+':'+draft.id+':'+randomId();
      try{
       await putAudio(audioId,blob);
       draft.reading={audioId,mimeType:blob.type,size:blob.size,durationSeconds:elapsed};
       draft.scripture.verifiedAgainstRecording=false;persistDraft();
       tell('录音完成并保存在本机。请按右侧链接键，与当前经文建立绑定后再回听。');
      }catch(e){tell('音频保存失败：'+String(e.message||e)+'。请检查存储权限或剩余空间。')}
      finally{audioPending=false;render()}
    };
    recordStart=Date.now();recorder.start(250);
    recordLimit=setTimeout(()=>{if(recorder?.state==='recording')recorder.stop()},15*60*1000);
    tell('正在录制本人朗读（最长15分钟）。结束后音频只保存在此浏览器。');
   }catch(e){
    recordStream?.getTracks().forEach(t=>t.stop());recordStream=null;
    tell(e.name==='NotAllowedError'?'没有取得麦克风许可；你仍可继续纯文字灵修。':'麦克风开启失败：'+String(e.message||e));
   }finally{audioPending=false;render()}
  }
  function openSavedEntry(id){
   const found=entries.find(e=>e.id===id);if(!found)return;
   if(recorder?.state==='recording'||['arming','recording','paused','finalizing'].includes(journeyPhase)){tell('请先结束今日读经，再翻阅档案。');return}
   clearPlayer();rerecordOriginal=null;draft={id:found.id,scripture:{...found.scripture},reading:{...found.reading},readingJourney:found.readingJourney||null,
    reflection:found.reflection?.text||'',insightRecord:found.insightRecord||null,
    insightDraft:found.insightRecord?{heardText:found.insightRecord.heard_text,todayText:found.insightRecord.today_text}:{heardText:'',todayText:''},
    journeyClosure:found.journeyClosure||null,lightDraft:{}};
   focusLight=null;focusRelationId=null;
   journey=draft.readingJourney;journeyPhase=journey?.status==='completed'?'completed':'idle';C.setRuntimeReadingJourney(journey);emitJourneyState();
   editingSavedId=found.id;microDraft='';persistDraft();archiveOpen=false;tab='reading';
   publicationVerifiedFor='';tell('已翻开 '+found.scripture.reference+' 的灵修档案。');render();void reconcilePublication();
  }
  function openNewEntry(){
   if(recorder?.state==='recording'||['arming','recording','paused','finalizing'].includes(journeyPhase)){tell('请先结束今日读经。');return}
   clearPlayer();rerecordOriginal=null;draft=emptyDraft(refFromOriginal());journey=null;journeyPhase='idle';journeyFinalMs=0;C.setRuntimeReadingJourney(null);emitJourneyState();editingSavedId=null;microDraft='';
   focusLight=null;focusRelationId=null;archiveOpen=false;tab='reading';publicationVerifiedFor='';persistDraft();tell('已开启新的一份牧草；既有档案不会被覆盖。');render();
  }
  async function saveMicro(){
   const origin=getEntry();
   if(!origin){tell('请先保存原始经文和默想，再留下微分享。');return}
   if(origin.reflection.text!==C.normalizeReflection(draft.reflection)||origin.scripture.text!==C.trim(draft.scripture.text)||origin.scripture.reference!==C.trim(draft.scripture.reference)){
    tell('母本内容已修改。请先保存最新经文和默想，再从这份准确的母本制作微分享。');return;
   }
   try{
    const m=C.makeMicro(origin,microDraft,randomId(),iso());
    micros.unshift(m);
    entries=entries.map(e=>e.id===origin.id?{...e,shareIds:[...(e.shareIds||[]),m.id]}:e);
    saveAll();tell('一粒牧草已加入个人私人收藏；没有公开发布。');microDraft='';render();
   }catch(e){tell(e.message||String(e))}
  }
  function downloadBlob(blob,name){
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');a.href=url;a.download=name;
   a.style.display='none';document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function exportTextArchive(){
   // A running audio journey must finish before a stable snapshot is exported.
   if(audioPending||['arming','recording','paused','finalizing'].includes(journeyPhase)){
    tell('请先结束本人原声读经，再导出完整文字记录。');return;
   }
   try{
    const payload=C.buildTextArchive({scope,draft,entries,micros,lightGraph,exportedAt:iso()});
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'});
    downloadBlob(blob,'我的牧草-私人文字备份-'+new Date().toISOString().slice(0,10)+'.json');
    tell('已导出正式档案、七光与当前编辑稿。此文件只在本机，含私人信息；原声音频仍须单独导出。');
   }catch(e){tell('文字导出失败：'+String(e.message||e))}
  }
  async function exportAudio(){
   if(!draft.reading.audioId){tell('当前记录还没有本机朗读音频。');return}
   try{
    const blob=await getAudio(draft.reading.audioId);
    if(!blob){tell('本机未找到这份朗读音频。');return}
    const ext=blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm';
    downloadBlob(blob,'我的牧草-本人原声-'+draft.id+'.'+ext);
    tell('原始朗读已单独导出，不会上传，也不代表授权训练语音模型。');
   }catch(e){tell('音频导出失败：'+String(e.message||e))}
  }
  async function copyMicro(id){
   const item=micros.find(m=>m.id===id);if(!item)return;
   const message=item.reference+'\n'+item.text+'\n（本人确认的私人微分享草稿）';
   try{await navigator.clipboard.writeText(message);tell('已复制这粒牧草。是否发送给任何人，由你自己决定。')}
   catch(e){tell('复制不可用。内容仍安全保留在当前个人档案中。')}
  }

  // The current verse and continuous microphone recording are ONE Reading Journey.
  function journeyElapsedMs(){const now=journeyPausedClock==null?performance.now():journeyPausedClock;return Math.max(0,Math.round(now-journeyStartedClock-journeyPauseTotal))}
  function emitJourneyState(){
   const detail={phase:journeyPhase,journey,elapsedMs:journeyPhase==='recording'?journeyElapsedMs():journeyFinalMs,error:journeyError};
   window.__myGrassJourneySnapshot=detail;
   document.dispatchEvent(new CustomEvent('mygrass:journey-state',{detail}));
  }
  function emitJourneyTick(){
   if(journeyPhase!=='recording'||!journey)return;
   document.dispatchEvent(new CustomEvent('mygrass:journey-tick',{detail:{
    elapsedMs:journeyElapsedMs(),currentVerse:journey.endVerse
   }}));
   const status=$('#gsRecorderStatus');
   if(status)status.textContent=recorderStatusText();
  }
  function releaseJourneyStream(){
   journeyStream?.getTracks().forEach(t=>t.stop());journeyStream=null;
   if(journeyStopTimer){clearTimeout(journeyStopTimer);journeyStopTimer=null}
   if(journeyTickTimer){clearInterval(journeyTickTimer);journeyTickTimer=null}
  }
  function discardCurrentTake(){
    // Discard can occur while waiting for mic permission, actively recording,
    // or paused. Invalidate ALL callbacks before stopping the MediaRecorder:
    // its onstop event may arrive after a new attempt has already begun.
    ++journeyAttemptToken;
    const abandoned=journeyRecorder;journeyRecorder=null;
    try{if(abandoned&&abandoned.state!=='inactive')abandoned.stop()}catch(_){}
    releaseJourneyStream();journeyChunks=[];
    journey=null;journeyPhase='idle';journeyError='';
    journeyFinalMs=0;journeyPausedClock=null;journeyPauseTotal=0;
    C.setRuntimeReadingJourney(null);
    emitJourneyState();render();
    tell(rerecordOriginal
      ?'本遍已放弃，旧原声与古卷记录保持不变。请从原段落第一节重新读。'
      :'本遍已放弃，没有形成读经记录。请从第一节重新开始。');
  }
  function restartCurrentTake(){
    if(!['arming','recording','paused'].includes(journeyPhase))return;
    if(!window.confirm('放弃这一遍正在录制的读经，从第一节重新开始吗？这遍不保存，已归档的原声与古卷不会改变。'))return;
    discardCurrentTake();
  }
  function journeyFail(message){
   releaseJourneyStream();
   if(rerecordOriginal){journey=null;C.setRuntimeReadingJourney(null)}
   journeyPhase='error';journeyError=message;
   tell(message);emitJourneyState();render();
  }
  async function startJourney(point){
   if(['arming','recording','paused','finalizing'].includes(journeyPhase))return;
   if((draft.readingJourney?.status==='completed'||draft.reading.audioId)&&!rerecordOriginal){
    tell('这次读经已有原声；如需纠正读错的内容，请使用「重新录音」。');return;
   }
   if(rerecordOriginal){
    const original=rerecordOriginal;
    if(original.scope!==scope||original.draftId!==draft.id){
     tell('居民或编辑稿已经改变；请重新进入牧草。');return;
    }
    if(!original.journey||point.book!==original.journey.book||
       point.chapter!==original.journey.chapter||
       point.translation!==original.journey.translation){
     tell('请在原书卷与章节内选择新的起始经节。若要换章或换译本，请新开一页；原录音不会改变。');return;
    }
   }
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){journeyFail('当前浏览器无法录音；请使用支持麦克风录音的浏览器。');return}
   try{C.startReadingJourney(point,iso())}catch(e){tell(e.message);return}
   const attemptId=++journeyAttemptToken;
   journeyPhase='arming';journeyError='';emitJourneyState();render();
   let stream;
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
    if(journeyPhase!=='arming'||attemptId!==journeyAttemptToken){
     stream.getTracks().forEach(t=>t.stop());return;
    }
    const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported?.(t));
    journeyStream=stream;journeyChunks=[];
    journeyRecorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
    journeyRecorder.ondataavailable=e=>{
     if(attemptId===journeyAttemptToken&&e.data?.size>0)journeyChunks.push(e.data);
    };
    journeyRecorder.onerror=e=>{
     if(attemptId===journeyAttemptToken)journeyFail('读经录音已中断：'+String(e.error?.message||'设备错误'));
    };
    journeyRecorder.onstart=()=>{
     if(attemptId!==journeyAttemptToken||journeyPhase!=='arming')return;
     journeyStartedClock=performance.now();journeyPauseTotal=0;journeyPausedClock=null;journeyFinalMs=0;
     journey=C.startReadingJourney(point,iso());
     journeyPhase='recording';C.setRuntimeReadingJourney(journey);
     journeyTickTimer=setInterval(emitJourneyTick,250);
     journeyStopTimer=setTimeout(()=>finishJourney(),Math.max(0,15*60*1000-journeyElapsedMs()));
     emitJourneyState();render();emitJourneyTick();
    };
    journeyRecorder.onstop=async()=>{
     if(attemptId!==journeyAttemptToken)return; // An intentionally abandoned take.
     releaseJourneyStream();
     if(journeyPhase!=='finalizing'){journeyFail('录音意外中断，未将尚未完成的读经记为已读。');return}
     const blob=new Blob(journeyChunks,{type:journeyRecorder.mimeType||journeyChunks[0]?.type||'audio/webm'});
     if(!blob.size||blob.size>20*1024*1024){journeyFail(!blob.size?'没有取得有效原声，读经尚未保存。':'录音超过20MB，请重新分段读经。');return}
     if(rerecordOriginal&&(journey.book!==rerecordOriginal.journey.book||
        journey.chapter!==rerecordOriginal.journey.chapter||
        journey.translation!==rerecordOriginal.journey.translation)){
      journeyFail('经文书卷、章节或译本与当前档案不一致；原始录音没有改变。');return;
     }
     const audioId=scope+':'+draft.id+':'+randomId();
     try{
      await putAudio(audioId,blob);
      // Account switch, cancellation or navigation during async persistence
      // must never attach this audio to another resident's private diary.
      if(attemptId!==journeyAttemptToken||!residentAccess()||scope!==residentScope()||
         (rerecordOriginal&&(rerecordOriginal.scope!==scope||rerecordOriginal.draftId!==draft?.id)))return;
      const metadata={audioId,mimeType:blob.type,size:blob.size,durationSeconds:journeyFinalMs/1000,mode:readingMode()};
      journey=C.completeReadingJourney(journey,journeyFinalMs,iso(),metadata);
      C.setRuntimeReadingJourney(journey);
      const previousDraft=rerecordOriginal?{
       ...draft,scripture:{...draft.scripture},reading:{...draft.reading},readingJourney:draft.readingJourney
      }:null;
      const previousAudioId=rerecordOriginal?.audioId||null;
      // Save the new audio AND timeline before retiring the original one.
      if(!residentAccess()||scope!==residentScope()||!draft||
         (rerecordOriginal&&(rerecordOriginal.scope!==scope||rerecordOriginal.draftId!==draft.id))){
       journeyFail('居民身份已经变化；此录音不会写入其他人的档案。');return;
      }
      draft.readingJourney=journey;
      draft.reading={audioId,mimeType:blob.type,size:blob.size,durationSeconds:journeyFinalMs/1000};
      draft.scripture.reference=journey.reference;draft.scripture.translation=journey.translation;
      draft.scripture.verifiedAgainstRecording=false;
      // Keep the real completed audio/timeline in the private draft even if
      // the chapter fetch or archive write fails. A refresh can then retry.
      journeyPhase='finalizing';journeyError='';C.setRuntimeReadingJourney(journey);
      persistDraft();emitJourneyState();
      let archived=null,archiveProblem='';
      try{
       await alignRecordedPassage(journey);
       if(attemptId!==journeyAttemptToken||!residentAccess()||scope!==residentScope()||
          draft?.reading?.audioId!==audioId)return;
       journeyPhase='completed';emitJourneyState();
       archived=saveEntry();
      }catch(error){
       archiveProblem=String(error.message||error);
       journeyPhase='completed';emitJourneyState();
      }
      if(!archived&&previousDraft){
       // Keep old draft but clear rejected completed take, so the first verse
       // becomes selectable again on another retry.
       draft=previousDraft;journey=null;
       journeyPhase='error';C.setRuntimeReadingJourney(null);
       persistDraft();emitJourneyState();render();
       tell('重录归档未成功，原始录音和古卷记录保持不变。可再试或保留原声。');
       return;
      }
      if(archived){
       rerecordOriginal=null;
       if(previousAudioId&&previousAudioId!==audioId&&
          !entries.some(item=>item.reading?.audioId===previousAudioId)){
        try{await deleteAudio(previousAudioId)}catch(_){}
       }
      }
      emitJourneyState();render();
      tell(archived?'今日读经已封存到个人古卷：'+journey.reference+'。可以回听，确认后进入领受。':'本人原声已保留，但古卷尚未完成归档：'+(archiveProblem||'请检查本机存储')+'。请点击「重试归档」，成功后才能进入领受。');
     }catch(e){journeyFail('保存本次读经失败：'+String(e.message||e))}
    };
    journeyRecorder.start(250);
   }catch(e){
    stream?.getTracks().forEach(t=>t.stop());
    if(attemptId!==journeyAttemptToken)return;
    journeyFail(e.name==='NotAllowedError'?'没有取得麦克风许可，尚未开始记录读经。':'无法开始读经录音：'+String(e.message||e));
   }
  }
  function advanceJourney(point){
   if(journeyPhase!=='recording'||!journey)return;
   try{journey=C.advanceReadingJourney(journey,point,journeyElapsedMs());C.setRuntimeReadingJourney(journey);emitJourneyState();emitJourneyTick()}
   catch(e){tell(e.message||String(e))}
  }
  function pauseJourney(){
   if(journeyPhase!=='recording'||journeyRecorder?.state!=='recording')return;
   try{
    journeyRecorder.pause();
    journeyPausedClock=performance.now();journeyFinalMs=journeyElapsedMs();
    journeyPhase='paused';
    if(journeyTickTimer){clearInterval(journeyTickTimer);journeyTickTimer=null}
    if(journeyStopTimer){clearTimeout(journeyStopTimer);journeyStopTimer=null}
    emitJourneyState();render();
   }catch(e){tell('暂时无法暂停录音：'+String(e.message||e))}
  }
  function resumeJourney(){
   if(journeyPhase!=='paused'||journeyRecorder?.state!=='paused')return;
   try{
    journeyRecorder.resume();
    journeyPauseTotal+=Math.max(0,performance.now()-journeyPausedClock);
    journeyPausedClock=null;journeyPhase='recording';
    journeyTickTimer=setInterval(emitJourneyTick,250);
    journeyStopTimer=setTimeout(()=>finishJourney(),Math.max(0,15*60*1000-journeyElapsedMs()));
    emitJourneyState();render();emitJourneyTick();
   }catch(e){tell('暂时无法继续录音：'+String(e.message||e))}
  }
  function finishJourney(){
   if(!['recording','paused'].includes(journeyPhase)||!journey||!['recording','paused'].includes(journeyRecorder?.state))return;
   if(rerecordOriginal&&journey.reference!==rerecordOriginal.journey.reference){
    if(!window.confirm('本次实际朗读的是「'+journey.reference+'」，与上次的「'+rerecordOriginal.journey.reference+'」不同。确定将当前这份未形成正式领受的读经档案更新为本次经文范围及原声吗？取消可继续朗读或放弃本遍，旧原声仍保留。')){
     tell('尚未替换原录音。可以继续读，或点击「这遍重来」。');return;
    }
   }
   journeyFinalMs=journeyElapsedMs();journeyPhase='finalizing';emitJourneyState();render();
   try{journeyRecorder.stop()}catch(e){journeyFail('录音停止失败：'+String(e.message||e))}
  }
  document.addEventListener('mygrass:journey-start-request',e=>{void startJourney(e.detail?.point)});
  document.addEventListener('mygrass:journey-advance-request',e=>advanceJourney(e.detail?.point));
  document.addEventListener('mygrass:journey-pause-request',()=>pauseJourney());
  document.addEventListener('mygrass:journey-resume-request',()=>resumeJourney());
  document.addEventListener('mygrass:journey-end-request',()=>finishJourney());
  window.addEventListener('beforeunload',e=>{if(['arming','recording','paused','finalizing'].includes(journeyPhase)){e.preventDefault();e.returnValue=''}});

  root.addEventListener('input',e=>{
   const field=e.target.dataset.field;
   const v=e.target.value;
   if(field==='reference'||field==='translation'||field==='scriptureText'){
    draft.scripture[field==='scriptureText'?'text':field]=v;persistDraft();
   }else if(field==='reflection'){draft.reflection=v;persistDraft()}
   else if((field==='heardText'||field==='todayText')&&!draft.insightRecord){draft.insightDraft=draft.insightDraft||{heardText:'',todayText:''};draft.insightDraft[field]=v;persistDraft()}
   else if(field==='lightNote'&&focusLight){draft.lightDraft=draft.lightDraft||{};draft.lightDraft[focusLight]=v;persistDraft()}
   else if(field==='inboundNote'&&draft.insightRecord&&!draft.insightRecord.legacy){
    const id=String(e.target.dataset.relationId||'');
    if(graphRelations().some(r=>r.relation_id===id)){
     draft.lightDraft=draft.lightDraft||{};draft.lightDraft['reply:'+id]=v;persistDraft()
    }
   }
   else if(e.target.id==='gsMicroText'){
    microDraft=v;const node=$('#gsMicroCount');if(node)node.textContent=C.count(v)+' / 80字';
   }
  });
  root.addEventListener('input',e=>{
   if(!e.target?.matches?.('[data-dsp-denoise-strength]'))return;
   const value=Number(e.target.value);
   if(!Number.isFinite(value))return;
   denoiseStrength=Math.max(0,Math.min(100,value));
   const wrap=e.target.closest('.gs-dsp-knob-wrap');
   if(wrap)wrap.style.setProperty('--knob-angle',(-135+denoiseStrength*2.7)+'deg');
   const label=root.querySelector('.gs-dsp-denoise-value');
   if(label)label.textContent='基础降噪 · '+denoiseStrength+'%';
   applyDenoiseSetting();
  });
  root.addEventListener('input',e=>{
   const band=e.target?.dataset?.dspEqBand;
   if(!['low','mid','high'].includes(band))return;
   const value=Number(e.target.value);
   if(!Number.isFinite(value))return;
   eqBands[band]=Math.max(-12,Math.min(12,value));
   const control=e.target.closest('.gs-eq-control');
   if(control)control.style.setProperty('--knob-angle',(-135+(eqBands[band]+12)*11.25)+'deg');
   const label=root.querySelector('.gs-eq-values');
   if(label)label.textContent='低 '+(eqBands.low>0?'+':'')+eqBands.low+' / 中 '+(eqBands.mid>0?'+':'')+eqBands.mid+' / 高 '+(eqBands.high>0?'+':'')+eqBands.high+' dB';
   applyDspSettings();
  });
  root.addEventListener('input',e=>{
   const knob=e.target?.dataset?.dspCompControl;
   if(knob!=='threshold'&&knob!=='ratio')return;
   const number=Number(e.target.value);
   if(!Number.isFinite(number))return;
   if(knob==='threshold')compThreshold=Math.max(-48,Math.min(0,Math.round(number)));
   else compRatio=Math.max(1,Math.min(8,Math.round(number*2)/2));
   const container=e.target.closest('.gs-comp-control');
   if(container)container.style.setProperty('--knob-angle',(knob==='threshold'?-135+(compThreshold+48)*5.625:-135+(compRatio-1)*38.5714)+'deg');
   const label=root.querySelector('.gs-comp-values');
   if(label)label.textContent=compThreshold+' dB · '+compRatio+':1';
   applyDspSettings();
  });
  root.addEventListener('input',e=>{
   const control=e.target?.dataset?.dspReverbControl;
   if(control!=='room'&&control!=='mix')return;
   const value=Number(e.target.value);
   if(!Number.isFinite(value))return;
   if(control==='room')reverbRoom=Math.max(0,Math.min(100,Math.round(value/5)*5));
   else reverbMix=Math.max(0,Math.min(40,Math.round(value/2)*2));
   const wrapper=e.target.closest('.gs-reverb-control');
   if(wrapper)wrapper.style.setProperty('--knob-angle',(control==='room'?-135+reverbRoom*2.7:-135+reverbMix*6.75)+'deg');
   const label=root.querySelector('.gs-reverb-values');
   if(label)label.textContent='ROOM '+reverbRoom+' · MIX '+reverbMix+'%';
   const m=denoiseMonitor;
   if(control==='room'&&m?.convolver&&m.context?.state!=='closed'){
    try{m.convolver.buffer=makeVoiceRoomImpulse(m.context,reverbRoom)}
    catch(e){tell('混响空间更新失败，原声未受影响：'+String(e?.message||e))}
   }
   applyDspSettings();
  });

  // Portable and encrypted user-controlled backup: no network, no silent upload.
  // The current local archive is never replaced. Restore is only allowed when empty.
  function backupIsEmpty(){
   const keys=persistentKeys();
   if(String(microDraft||'').trim())return false;
   const originalEntries=getStored(keys.entries),originalMicros=getStored(keys.micros);
   const storedEntries=getJson(keys.entries,null),storedMicros=getJson(keys.micros,null);
   if((originalEntries!==null&&!Array.isArray(storedEntries))||
      (originalMicros!==null&&!Array.isArray(storedMicros)))return false;
   if((storedEntries||[]).length||(storedMicros||[]).length)return false;
   const rawGraph=getStored(keys.graph),graph=getJson(keys.graph,null);
   if(rawGraph!==null&&(!graph||!Array.isArray(graph.relations)||!Array.isArray(graph.events)||
      (graph.bridges!==undefined&&!Array.isArray(graph.bridges))))return false;
   if(['relations','events','bridges'].some(k=>Array.isArray(graph?.[k])&&graph[k].length))return false;
   const rawDraft=getStored(keys.draft),saved=getJson(keys.draft,null);
   if(rawDraft!==null&&!saved)return false;
   if(!saved)return true;
   return !(
     saved.reading?.audioId||saved.readingJourney||saved.insightRecord||
     String(saved.reflection||'').trim()||String(saved.scripture?.text||'').trim()||
     String(saved.insightDraft?.heardText||'').trim()||String(saved.insightDraft?.todayText||'').trim()||
     Object.values(saved.lightDraft||{}).some(v=>String(v||'').trim())
   );
  }
  function startBackupDownload(content,filename){
   const url=URL.createObjectURL(new Blob([JSON.stringify(content)],{type:'application/json;charset=utf-8'}));
   const link=document.createElement('a');
   link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),10000);
  }

  function requestBackupPassphrase(mode){
   return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    if(typeof dialog.showModal!=='function'){tell('浏览器不支持安全口令输入框；请改用新版浏览器。');resolve(null);return}
    dialog.className='gs-backup-dialog';
    dialog.setAttribute('aria-label',mode==='create'?'设置加密备份口令':mode==='cloud'?'输入私人云端恢复口令':'输入备份恢复口令');
    const creating=mode==='create';
    dialog.innerHTML='<form method="dialog" novalidate>'+
     '<h3>'+(creating?'设置加密备份口令':mode==='cloud'?'恢复私人云端':'恢复备份')+'</h3>'+
     '<p>口令遗失后无法恢复原声，请妥善保管。</p>'+
     '<label>加密口令<input type="password" data-passphrase autofocus minlength="12" maxlength="1024" autocomplete="off" required></label>'+
     (creating?'<label>再次输入<input type="password" data-passphrase-repeat minlength="12" maxlength="1024" autocomplete="off" required></label>':'')+
     '<div role="alert" class="gs-backup-error"></div>'+
     '<div class="gs-backup-dialog-actions"><button type="submit" value="cancel">取消</button><button type="submit" value="confirm">'+(creating?'生成加密备份':mode==='cloud'?'解锁云端古卷':'验证并恢复')+'</button></div>'+
     '</form>';
    let settled=false;
    const done=v=>{
     if(settled)return;settled=true;
     for(const input of dialog.querySelectorAll('input[type=password]'))input.value='';
     try{dialog.close()}catch(_){}
     dialog.remove();resolve(v);
    };
    dialog.addEventListener('cancel',e=>{e.preventDefault();done(null)});
    dialog.querySelector('form').addEventListener('submit',e=>{
     e.preventDefault();
     if(e.submitter?.value==='cancel'){done(null);return}
     const first=dialog.querySelector('[data-passphrase]').value;
     if(first.length<12||first.length>1024){dialog.querySelector('.gs-backup-error').textContent='口令须为12至1024字符';return}
     if(creating&&dialog.querySelector('[data-passphrase-repeat]').value!==first){
      dialog.querySelector('.gs-backup-error').textContent='两次口令不一致';return
     }
     done(first);
    });
    document.body.appendChild(dialog);
    try{dialog.showModal();dialog.querySelector('[data-passphrase]').focus()}
    catch(_){done(null);tell('暂无法安全输入备份口令。')}
   });
  }

  // Explicit local-only migration preparation. Never starts networking or cloud upload.
  // Data is copied into a separate owner-scoped IndexedDB with CAS protection.
  async function prepareCloudArchiveLocally(){
   const Bridge=window.BudaoGrassCloudLegacyBridge,DB=window.BudaoGrassCloudIDB;
   if(!Bridge||!DB){tell('云同步本机准备模块尚未完整载入，未修改私人数据。');return}
   if(cloudPrepareBusy||backupBusy||cloudRestoreBusy||!draft||!residentAccess()||scope!==residentScope())return;
   if(audioPending||['arming','recording','paused','finalizing'].includes(journeyPhase)){
    tell('请先结束原声录制，再整理云同步档案。');return;
   }
   const originalScope=scope,owner=Bridge.ownerFromScope(originalScope);
   const ownerIsCurrent=()=>{
    try{const active=residentScope();return active?Bridge.ownerFromScope(active):null}
    catch(_){return null}
   };
   let local=null,finalNotice='';
   cloudPrepareBusy=true;render();tell('正在检查本人古卷和所有本机原声，不会上传云端…');
   try{
    const exportedAt=iso();
    const snapshot=()=>C.buildTextArchive({scope:originalScope,draft,entries,micros,lightGraph,exportedAt});
    const archive=snapshot(),plan=await Bridge.buildPlan({scope:originalScope,archive});
    // No partial staging when a historical master is absent from the local-only store.
    for(const ref of plan.voiceRefs){
     if(!residentAccess()||scope!==originalScope||ownerIsCurrent()!==owner)throw Error('账号已改变，停止本机整理');
     const original=await getAudio(ref.legacyAudioId);
     if(!original||!original.size||original.size>20*1024*1024)
      throw Error('古卷引用的某段私人原声在本机缺失或超过容量，拒绝不完整整理');
    }
    if(!residentAccess()||scope!==originalScope||ownerIsCurrent()!==owner||
       JSON.stringify(snapshot())!==JSON.stringify(archive))
     throw Error('整理期间古卷或居民身份发生变化，请重试');
    local=DB.makeAdapter({owner,indexedDB:window.indexedDB,ownerIsCurrent});
    const result=await local.stageLegacyImport({records:plan.records});
    const staged=[];
    for(const record of plan.records){
     if(!residentAccess()||scope!==originalScope||ownerIsCurrent()!==owner)
      throw Error('账号已改变，不能核验私人古卷');
     const row=await local.read(record.recordId);
     if(!row||row.kind!==record.kind)throw Error('本机云同步准备记录不完整');
     staged.push({recordId:row.recordId,kind:row.kind,data:row.data});
    }
    const rebuilt=await Bridge.restoreArchive({scope:originalScope,records:staged});
    if(JSON.stringify(rebuilt.entries)!==JSON.stringify(archive.entries)||
       JSON.stringify(rebuilt.micros)!==JSON.stringify(archive.micros)||
       JSON.stringify(rebuilt.currentDraft)!==JSON.stringify(archive.currentDraft)||
       JSON.stringify(rebuilt.lightGraph)!==JSON.stringify(archive.lightGraph))
     throw Error('准备后的古卷内容未能完整重建，拒绝标记准备成功');
    finalNotice='已在本机核验 '+result.ready+' 条私人档案与 '+plan.voiceRefs.length+
     ' 段原声对应编号，古卷可完整重建。没有上传云端；母本仍保留在本机。';
   }catch(e){finalNotice='本机整理未完成：'+String(e?.message||e)}
   finally{
    try{local?.close()}catch(_){}
    cloudPrepareBusy=false;render();tell(finalNotice);
   }
  }

  // Cloud restore is always a manual action. The API stays disabled until the
  // production, regional, legal and private-storage release gates are approved.
  // A recovery journal makes audio+text reconstruction resumable after crashes.
  function cloudRestoreIdentity(){
   const B=window.BudaoGrassCloudLegacyBridge;
   try{return residentAccess()&&residentScope()?B.ownerFromScope(residentScope()):null}
   catch(_){return null}
  }
  function blankRestoreField(raw,type){
   if(raw===null||raw==='null')return true;
   let parsed;
   try{parsed=JSON.parse(raw)}catch(_){return false}
   if(type==='entries'||type==='micros')return Array.isArray(parsed)&&parsed.length===0;
   if(type==='graph')return parsed&&typeof parsed==='object'&&
    ['relations','events','bridges'].every(k=>parsed[k]===undefined||(Array.isArray(parsed[k])&&!parsed[k].length));
   if(type==='draft')return parsed&&typeof parsed==='object'&&
    !parsed.reading?.audioId&&!parsed.readingJourney&&!parsed.insightRecord&&
    !String(parsed.reflection||'').trim()&&!String(parsed.scripture?.text||'').trim()&&
    !String(parsed.insightDraft?.heardText||'').trim()&&!String(parsed.insightDraft?.todayText||'').trim()&&
    !Object.values(parsed.lightDraft||{}).some(v=>String(v||'').trim());
   return false;
  }
  function restoreCloudTextFromJournal({archive,originalScope,owner}){
   if(!window.BudaoGrassCloudLegacyBridge)throw Error('缺少云端原声编号验证器');
   const currentOwner=()=>cloudRestoreIdentity()===owner&&scope===originalScope;
   if(!currentOwner()||String(microDraft||'').trim())
    throw Error('账户改变或存在尚未保存的个人领受，停止恢复');
   const names=persistentKeys();
   const updates=[
    ['entries',names.entries,archive.entries],
    ['micros',names.micros,archive.micros],
    ['draft',names.draft,archive.currentDraft],
    ['graph',names.graph,archive.lightGraph]
   ];
   // Resume is idempotent: accept already-restored identical values, or only
   // verifiably empty fields. No clearing or overwriting of other user edits.
   for(const [type,k,value] of updates){
    const raw=getStored(k),wanted=JSON.stringify(value);
    if(raw!==wanted&&!blankRestoreField(raw,type))
     throw Error('发现与恢复内容不同的本机古卷，已保留原声和恢复日志，绝不覆盖');
   }
   for(const [type,k,value] of updates){
    if(!currentOwner())throw Error('身份改变；已保留本机恢复日志');
    const wanted=JSON.stringify(value),raw=getStored(k);
    if(raw!==wanted){
     if(!blankRestoreField(raw,type))throw Error('恢复期间另一窗口编辑了古卷，停止覆盖');
     setStored(k,wanted);
    }
    if(getStored(k)!==wanted)throw Error('私人古卷写入没有得到本机确认');
   }
   if(!currentOwner())throw Error('身份改变；恢复日志保留，可在本人重新登录后继续');
  }
  async function restoreFromPrivateCloud(){
   const Bridge=window.BudaoGrassCloudLegacyBridge;
   const Core=window.BudaoGrassCloud,Sync=window.BudaoGrassCloudSync;
   const Remote=window.BudaoGrassCloudR2Remote;
   const Recovery=window.BudaoGrassCloudLegacyRestore,Store=window.BudaoGrassCloudLegacyStore;
   if(!Bridge||!Core||!Sync||!Remote||!Recovery||!Store){
    tell('私人云端恢复组件尚未完整载入，本机古卷没有改变。');return;
   }
   if(cloudRestoreBusy||cloudPrepareBusy||backupBusy||!draft||!residentAccess()||scope!==residentScope())return;
   if(audioPending||['arming','recording','paused','finalizing'].includes(journeyPhase)){
    tell('请先结束本次原声录制，不能一边录音一边恢复。');return;
   }
   const originalScope=scope,owner=Bridge.ownerFromScope(originalScope);
   const guard=()=>cloudRestoreIdentity();
   cloudRestoreBusy=true;render();
   try{
    let journal=await Store.loadJournal({scope:originalScope,ownerIsCurrent:guard,indexedDB:window.indexedDB});
    if(!journal){
     if(!backupIsEmpty())throw Error('当前古卷已有私人内容，云端恢复只能在空白古卷进行');
     // Check the real server release gate BEFORE asking for any recovery passphrase.
     const transport=Sync.httpTransport({fetchImpl:window.fetch.bind(window)});
     const status=await transport.status();
     if(!status.vault)throw Error('云端私人古卷尚未初始化，不能恢复');
     if(guard()!==owner)throw Error('牧场居民账号已变化');
     const passphrase=await requestBackupPassphrase('cloud');
     if(passphrase===null)return;
     const key=await Core.unlockVault({owner,passphrase,descriptor:status.vault});
     if(guard()!==owner)throw Error('账号已变更，不能访问云端原声');
     tell('正在本机验证加密古卷、经节轨迹和每段原声音频…');
     const remote=Remote.makeRemote({owner,key,ownerIsCurrent:guard,fetchImpl:window.fetch.bind(window)});
     const prepared=await Recovery.prepare({scope:originalScope,key,transport,remote,
      ownerIsCurrent:guard,normalizeJourney:C.normalizeReadingJourney});
     if(guard()!==owner||!backupIsEmpty())throw Error('本机古卷或登录身份已改变');
     if(!window.confirm('已完成云端加密古卷及 '+prepared.verifiedVoiceMasters+
       ' 段私人原声的完整性核验。只向空白古卷恢复，不覆盖原始录音。确认继续？'))return;
     if(guard()!==owner||!backupIsEmpty())throw Error('本机古卷或登录身份已改变');
     await Store.stage({scope:originalScope,archive:prepared.archive,recordings:prepared.recordings,
      ownerIsCurrent:guard,indexedDB:window.indexedDB});
     journal=true;
    }else{
     if(!window.confirm('发现同一账号尚未完成的本机恢复日志。将核验既有原声并继续补齐古卷，不覆盖其他私人记录。确认继续？'))
      return;
    }
    // Even on a retry after power loss, verify EVERY original master byte first.
    const checked=await Store.verifyJournal({scope:originalScope,ownerIsCurrent:guard,indexedDB:window.indexedDB});
    restoreCloudTextFromJournal({archive:checked.archive,originalScope,owner});
    await Store.clearJournal({scope:originalScope,ownerIsCurrent:guard,indexedDB:window.indexedDB});
    if(guard()!==owner)throw Error('账户已改变，不能展示其他居民的档案');
    entries=checked.archive.entries;
    micros=checked.archive.micros;
    draft=checked.archive.currentDraft;
    lightGraph=checked.archive.lightGraph;
    editingSavedId=entries.some(e=>e.id===draft.id)?draft.id:null;
    journey=draft.readingJourney||null;
    journeyPhase=journey?.status==='completed'?'completed':'idle';
    journeyFinalMs=journey?.durationMs||0;
    C.setRuntimeReadingJourney(journey);
    emitJourneyState();
    clearPlayer();archiveOpen=false;tab='reading';render();
    tell('私人云端古卷及 '+checked.verifiedAudio+' 段原声已恢复到本机；经节轨迹保留。请实际回听以完成设备验收。');
   }catch(e){
    // Never roll back or delete authenticated originals after a partial text
    // failure. The durable journal permits the owner to retry without cloud.
    tell('云端恢复尚未完成：'+String(e?.message||e)+'。已有的本机原声绝不覆盖；恢复日志会保留供重试。');
   }finally{cloudRestoreBusy=false;render()}
  }

  async function secureExportBackup(){
   const Backup=window.BudaoGrassPrivateBackup;
   if(!Backup){tell('安全备份组件未载入；没有导出私人数据。');return}
   if(backupBusy||cloudPrepareBusy||cloudRestoreBusy||!residentAccess()||scope!==residentScope()||!draft)return;
   if(audioPending||['arming','recording','paused','finalizing'].includes(journeyPhase)){
    tell('请先结束本次录音，再备份完整古卷。');return;
   }
   const first=await requestBackupPassphrase('create');
   if(first===null)return;
   const originalScope=scope;
   backupBusy=true;render();tell('正在核验私人原声并生成加密备份…');
   try{
    const archive=C.buildTextArchive({scope,draft,entries,micros,lightGraph,exportedAt:iso()});
    const recordings=[];
    for(const id of archive.audioManifest.requiredAudioIds){
     if(!residentAccess()||scope!==originalScope||scope!==residentScope())throw Error('用户身份已改变，停止备份');
     const blob=await getAudio(id);
     if(!blob||!blob.size)throw Error('缺少某段原声；不能生成不完整备份');
     recordings.push({id,mimeType:blob.type||'audio/webm',bytes:new Uint8Array(await blob.arrayBuffer())});
    }
    if(!residentAccess()||scope!==originalScope||scope!==residentScope())throw Error('账号已变化，停止备份');
    const envelope=await Backup.seal({scope:originalScope,archive,recordings,passphrase:first});
    startBackupDownload(envelope,'budao-my-grass-encrypted-'+new Date().toISOString().slice(0,10)+'.json');
    tell('加密备份已生成，请自行保管文件和口令；这不是云端同步。');
   }catch(e){tell('备份未完成：'+String(e.message||e))}
   finally{backupBusy=false;render()}
  }
  function selectSecureRestore(){
   if(backupBusy||cloudPrepareBusy||cloudRestoreBusy||!residentAccess()||scope!==residentScope())return;
   if(!backupIsEmpty()){tell('当前牧草已有私人内容；为保护原声，不能覆盖恢复。请使用空白古卷。');return}
   const node=$('#gsBackupRestoreFile');
   if(!node)return;
   node.value='';node.click();
  }
  async function secureRestoreBackup(file){
   const Backup=window.BudaoGrassPrivateBackup;
   if(!Backup){tell('安全恢复组件未载入，未更动现有古卷。');return}
   if(backupBusy||cloudPrepareBusy||cloudRestoreBusy||!file||!residentAccess()||scope!==residentScope())return;
   if(!backupIsEmpty()){tell('当前古卷已有内容，拒绝覆盖恢复。');return}
   if(file.size>100*1024*1024){tell('备份文件过大，拒绝读取。');return}
   const passphrase=await requestBackupPassphrase('restore');
   if(passphrase===null)return;
   const owner=scope;
   backupBusy=true;render();tell('正在本机验证加密备份…');
   const inserted=[],written=[],oldValues={};
   try{
    const envelope=JSON.parse(await file.text());
    const restored=await Backup.open({envelope,passphrase,expectedScope:owner});
    if(!residentAccess()||scope!==owner||scope!==residentScope()||!backupIsEmpty())
     throw Error('登录身份或本机内容已经改变，停止恢复');
    if(!window.confirm('已验证加密文件属于当前账号，包含'+restored.archive.entries.length+'份档案及'+restored.recordings.length+'段原声。仅向空白本机古卷恢复，确认继续？'))
     return;
    for(const audio of restored.recordings){
     if(!residentAccess()||scope!==owner||scope!==residentScope()||!backupIsEmpty())
      throw Error('身份或本机古卷已变化，停止恢复');
     if(await getAudio(audio.id))throw Error('本机已存在同一原声，拒绝覆盖');
    }
    const keys=persistentKeys();
    for(const keyName of ['entries','micros','draft','graph'])oldValues[keys[keyName]]=getStored(keys[keyName]);
    const archived=restored.archive;
    for(const row of restored.recordings){
     if(!residentAccess()||scope!==owner||scope!==residentScope())
      throw Error('用户身份已变化，停止恢复');
     await putAudioIfAbsent(row.id,new Blob([row.bytes],{type:row.mimeType}));
     inserted.push(row.id);
    }
    const updates=[
     [keys.entries,archived.entries],
     [keys.micros,archived.micros],
     [keys.draft,archived.currentDraft],
     [keys.graph,archived.lightGraph]
    ];
    if(!residentAccess()||scope!==owner||scope!==residentScope()||!backupIsEmpty())
     throw Error('账户或本机内容变化，停止恢复');
    for(const [keyName,value] of updates){writeJson(keyName,value);written.push(keyName)}
    // Only after all audio and text writes are complete do we expose restored state.
    entries=archived.entries;micros=archived.micros;draft=archived.currentDraft;
    lightGraph=archived.lightGraph;
    editingSavedId=entries.some(e=>e.id===draft.id)?draft.id:null;
    journey=draft.readingJourney||null;journeyPhase=journey?.status==='completed'?'completed':'idle';
    journeyFinalMs=journey?.durationMs||0;C.setRuntimeReadingJourney(journey);
    clearPlayer();archiveOpen=false;tab='reading';render();
    tell('加密备份已恢复到当前浏览器，并已校验全部原声。请回听一段以完成实际设备验收。');
   }catch(e){
    // A partial failure never destroys an existing archive or audio master.
    for(const keyName of written.reverse()){try{setStored(keyName,oldValues[keyName]===null?'null':oldValues[keyName])}catch(_){}}
    for(const id of inserted.reverse()){try{await deleteAudio(id)}catch(_){}}
    tell('恢复未完成，已尝试回滚；原有古卷未覆盖：'+String(e.message||e));
   }finally{backupBusy=false;render()}
  }
  root.addEventListener('change',e=>{
   if(!e.target?.matches?.('[data-grass-backup-file]'))return;
   const file=e.target.files?.[0];if(file)void secureRestoreBackup(file);
  });

  root.addEventListener('click',async e=>{
   const b=e.target.closest('button[data-action]');
   if(b?.disabled||b?.hasAttribute('data-building-feature'))return;
   if(cloudRestoreBusy&&b?.dataset?.action!=='restore-cloud'){
    tell('私人云端恢复尚未结束；本轮不能同时修改古卷或录音。');return;
   }
   if(!b){if(e.target?.classList?.contains('gs-light-orbit')&&focusLight){focusLight=null;render()}return}
   switch(b.dataset.action){
    case 'tab':if(b.dataset.tab==='reflection')await enterReflection();else setTab(b.dataset.tab);break;
    case 'scripture-nav': showBibleNav();break;
    case 'record':await startOrStopRecording();break;
    case 'play':await togglePlayback();break;
    case 'dsp-denoise':await toggleDenoisePreview();break;
    case 'dsp-eq':await toggleEqPreview();break;
    case 'dsp-comp':await toggleCompPreview();break;
    case 'dsp-reverb':await toggleReverbPreview();break;
    case 'rerecord':rerecordAudio();break;
    case 'cancel-rerecord':cancelRerecord();break;
    case 'restart-current-take':restartCurrentTake();break;
    case 'link-audio':linkRecording();break;
    case 'download-audio':await exportAudio();break;
    case 'toggle-reading-mode':toggleReadingMode();break;
    case 'keep-private':tell('本次读经已保存在私人古卷，没有对外发布。');break;
    case 'publish-reading':await publishPublicReading(true);break;
    case 'publish-reference':await publishPublicReading(false);break;
    case 'publish-insight':await publishAnonymousInsight();break;
    case 'withdraw-reading':await withdrawPublication('reading');break;
    case 'withdraw-insight':await withdrawPublication('insight');break;
    case 'export':exportTextArchive();break;
    case 'backup-secure':await secureExportBackup();break;
    case 'restore-secure':selectSecureRestore();break;
    case 'prepare-cloud-local':await prepareCloudArchiveLocally();break;
    case 'restore-cloud':await restoreFromPrivateCloud();break;
    case 'save':saveEntry();break;
    case 'finalize-insight':finalizeInsight();break;
    case 'light-focus':if(draft.insightRecord){focusLight=b.dataset.light;focusRelationId=null;render()}break;
    case 'light-reset':focusLight=null;focusRelationId=null;render();break;
    case 'light-add':addLightRelation();break;
    case 'light-bridge':addLightBridge(b.dataset.relationId,b.closest('.gs-light-history-item')?.querySelector('select[data-light-bridge-target]')?.value);break;
    case 'light-follow':followLightBridge(b.dataset.relationId);break;
    case 'light-reply':addInboundEvent(b.dataset.relationId);break;
    case 'next-reflection':await enterReflection();break;
    case 'retry-reading-archive':await retryReadingArchive();break;
    case 'next-sharing':if(!draft.insightRecord){tell('先写下领受，点亮「领」。');break}setTab('sharing');break;
    case 'archive':if(['arming','recording','paused','finalizing'].includes(journeyPhase)){tell('请先结束今日读经。');break}archiveOpen=true;render();break;
    case 'return-stage':archiveOpen=false;render();break;
    case 'open-entry':openSavedEntry(b.dataset.id);break;
    case 'new':openNewEntry();break;
    case 'suggest-micro':
      microDraft=C.clip(draft.reflection,80);
      if(!microDraft){tell('请先写下自己的默想。');return}
      if($('#gsMicroText')){$('#gsMicroText').value=microDraft;$('#gsMicroCount').textContent=C.count(microDraft)+' / 80字'}
      tell('已从原始笔记摘出开头一段；请亲自审阅并修改，不会自动发布。');break;
    case 'save-micro':await saveMicro();break;
    case 'copy-micro':await copyMicro(b.dataset.id);break;
   }
  });
  // Do not introduce a fourth main module: history/new entry are utilities in the footer.
  function addNewEntryControl(){
   const foot=root.querySelector('.gs-foot');
   if(!foot||foot.querySelector('[data-action="new"]'))return;
   const button=document.createElement('button');button.type='button';button.className='gs-smallbutton';
   button.dataset.action='new';button.textContent='新开一页';
   foot.prepend(button);
  }
  const originalRender=render;
  render=function(){originalRender();addNewEntryControl()};
  function openResidentWorkspace(){
   // The outer shell intercepts clicks for a fresh server entitlement read,
   // then opens the original folio through a verified custom event. A native
   // grassBookBtn click is no longer guaranteed to reach this script.
   if(!residentAccess()||!residentScope()){
    tell('请先通过步道卡激活「我的牧草」。');return;
   }
   root.hidden=false;
   if(loadForIdentity()){
    if(rerecordOriginal){render();return}
    journey=draft.readingJourney||null;
    journeyPhase=journey?.status==='completed'?'completed':'idle';
    journeyFinalMs=journey?.durationMs||0;
    C.setRuntimeReadingJourney(journey);
    emitJourneyState();
    render(); // AFTER openBook has made the original V0.4 folio visible.
    void reconcilePublication();
   }
  }
  entryButton.addEventListener('click',openResidentWorkspace);
  window.addEventListener('pasture-open-grass-after-check-v1',openResidentWorkspace);
  document.addEventListener('pasture-resident-access-changed',()=>{
   const nextScope=residentScope();
   if(nextScope&&scope===nextScope&&draft)return;
   // A logout, account switch or loss of entitlement must revoke access even
   // if a recording is in progress. In-flight onstop must never save to a new user.
   ++journeyAttemptToken;
   journeyPhase='error';
   try{if(journeyRecorder?.state!=='inactive')journeyRecorder?.stop()}catch(e){}
   releaseJourneyStream();
   try{if(recorder?.state==='recording')recorder.stop()}catch(e){}
   clearPlayer();
   scope='';key='';draft=null;entries=[];micros=[];lightGraph={relations:[],events:[],bridges:[]};publicationVerifiedFor='';
   rerecordOriginal=null;journey=null;C.setRuntimeReadingJourney(null);focusLight=null;focusRelationId=null;tab='reading';archiveOpen=false;
   document.body.classList.remove('grassbook-open');
   document.getElementById('skyZone')?.classList.remove('book-open');
   entryButton.classList.remove('grass-active');
   root.innerHTML='';root.hidden=true;
   if(nextScope){
    root.hidden=false;
    if(loadForIdentity()){
     journey=draft.readingJourney||null;journeyPhase=journey?.status==='completed'?'completed':'idle';
     journeyFinalMs=journey?.durationMs||0;C.setRuntimeReadingJourney(journey);emitJourneyState();
    }
   }
  });
  window.addEventListener('pagehide',()=>{
   ++journeyAttemptToken;
   if(journeyRecorder?.state&&journeyRecorder.state!=='inactive'){
    try{journeyRecorder.stop()}catch(_){}
   }
   releaseJourneyStream();
   if(recorder?.state==='recording')recorder.stop();
   clearPlayer();
   recordStream?.getTracks().forEach(t=>t.stop());
  });
  // Init lazily: the main pasture iframe may be present before its six-axis identity is assigned.
  root.hidden=true;
  // Private data is loaded only after the parent email session AND server-side
  // step-card entitlement are present. Registration alone never opens the folio.
  if(residentScope()){
   root.hidden=false;loadForIdentity();journey=draft.readingJourney||null;
   journeyPhase=journey?.status==='completed'?'completed':'idle';
   journeyFinalMs=journey?.durationMs||0;C.setRuntimeReadingJourney(journey);emitJourneyState();render();
  }
})();
