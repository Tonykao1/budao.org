/*
 * 我的牧草 V0.1 — pure data/provenance rules.
 * No scripture translation bundle, no cloud sync and no voice training in this module.
 */
(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else {
    root.MyGrassCore = core;
    if(root&&root.document){
      const loadReadingLayer=()=>{
        if(root.document.querySelector('script[data-my-grass-reading-v1]'))return;
        const script=root.document.createElement('script');
        script.src='/grass/my-grass-reading-v1.js';
        script.defer=true;
        script.dataset.myGrassReadingV1='1';
        root.document.head.appendChild(script);
      };
      if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',()=>root.setTimeout(loadReadingLayer,0),{once:true});
      else root.setTimeout(loadReadingLayer,0);
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SCHEMA_VERSION = 1;
  const MICRO_LIMIT = 80;
  const STORAGE_PREFIX = 'budao.my-grass.v1';
  const PHASES = Object.freeze(['reading', 'reflection', 'sharing']);
  const ESV_NAME = 'English Standard Version (ESV)';
  let runtimeReadingSession=null;
  let runtimeReadingRequired=false;
  const BIBLE_OSIS = Object.freeze({
    '创':'GEN','创世记':'GEN','出':'EXO','出埃及记':'EXO','利':'LEV','利未记':'LEV','民':'NUM','民数记':'NUM','申':'DEU','申命记':'DEU',
    '书':'JOS','约书亚记':'JOS','士':'JDG','士师记':'JDG','得':'RUT','路得记':'RUT','撒上':'1SA','撒母耳记上':'1SA','撒下':'2SA','撒母耳记下':'2SA',
    '王上':'1KI','列王纪上':'1KI','王下':'2KI','列王纪下':'2KI','代上':'1CH','历代志上':'1CH','代下':'2CH','历代志下':'2CH','拉':'EZR','以斯拉记':'EZR',
    '尼':'NEH','尼希米记':'NEH','斯':'EST','以斯帖记':'EST','伯':'JOB','约伯记':'JOB','诗':'PSA','诗篇':'PSA','箴':'PRO','箴言':'PRO','传':'ECC','传道书':'ECC',
    '歌':'SNG','雅歌':'SNG','赛':'ISA','以赛亚书':'ISA','耶':'JER','耶利米书':'JER','哀':'LAM','耶利米哀歌':'LAM','结':'EZK','以西结书':'EZK','但':'DAN','但以理书':'DAN',
    '何':'HOS','何西阿书':'HOS','珥':'JOL','约珥书':'JOL','摩':'AMO','阿摩司书':'AMO','俄':'OBA','俄巴底亚书':'OBA','拿':'JON','约拿书':'JON','弥':'MIC','弥迦书':'MIC',
    '鸿':'NAM','那鸿书':'NAM','哈':'HAB','哈巴谷书':'HAB','番':'ZEP','西番雅书':'ZEP','该':'HAG','哈该书':'HAG','亚':'ZEC','撒迦利亚书':'ZEC','玛':'MAL','玛拉基书':'MAL',
    '太':'MAT','马太福音':'MAT','可':'MRK','马可福音':'MRK','路':'LUK','路加福音':'LUK','约':'JHN','约翰福音':'JHN','徒':'ACT','使徒行传':'ACT','罗':'ROM','罗马书':'ROM',
    '林前':'1CO','哥林多前书':'1CO','林后':'2CO','哥林多后书':'2CO','加':'GAL','加拉太书':'GAL','弗':'EPH','以弗所书':'EPH','腓':'PHP','腓立比书':'PHP','西':'COL','歌罗西书':'COL',
    '帖前':'1TH','帖撒罗尼迦前书':'1TH','帖后':'2TH','帖撒罗尼迦后书':'2TH','提前':'1TI','提摩太前书':'1TI','提后':'2TI','提摩太后书':'2TI','多':'TIT','提多书':'TIT','门':'PHM','腓利门书':'PHM',
    '来':'HEB','希伯来书':'HEB','雅':'JAS','雅各书':'JAS','彼前':'1PE','彼得前书':'1PE','彼后':'2PE','彼得后书':'2PE','约壹':'1JN','约翰一书':'1JN','约贰':'2JN','约翰二书':'2JN',
    '约叁':'3JN','约翰三书':'3JN','犹':'JUD','犹大书':'JUD','启':'REV','启示录':'REV'
  });
  const trim = value => String(value ?? '').trim();
  const count = value => Array.from(trim(value)).length;
  function clip(value, limit) { return Array.from(trim(value)).slice(0, limit).join(''); }
  function validateRef(value) {
    const ref = trim(value);
    if (!ref || count(ref) > 96) throw new Error('请填写准确的经文出处（最多96字）。');
    return ref;
  }
  function normalizeVerseIds(value) {
    if (!Array.isArray(value)) return [];
    return value.map(v => trim(v)).filter(v => /^[1-3A-Z]{3}\.\d{1,3}\.\d{1,3}$/.test(v)).slice(0, 500);
  }
  function deriveVerseIds(reference) {
    const match = trim(reference).match(/^(.+?)\s*(\d+)(?::(\d+)(?:\s*[–—\-~至]\s*(\d+))?)?$/);
    if (!match || !match[3]) return [];
    const osis = BIBLE_OSIS[trim(match[1])];
    const chapter = Math.trunc(Number(match[2]));
    let start = Math.trunc(Number(match[3]));
    let end = Math.trunc(Number(match[4] || match[3]));
    if (!osis || !Number.isFinite(chapter) || chapter < 1 || !Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < 1) return [];
    if (start > end) [start, end] = [end, start];
    if (end - start >= 500) return [];
    return Array.from({length:end-start+1},(_,i)=>osis+'.'+chapter+'.'+(start+i));
  }
  function readingRef(book,chapter,start,end) {
    return start===end?book+' '+chapter+':'+start:book+' '+chapter+':'+start+'–'+end;
  }
  function validateReadingPoint(point) {
    const book=trim(point?.book),osis=BIBLE_OSIS[book],chapter=Math.trunc(Number(point?.chapter)),verse=Math.trunc(Number(point?.verse));
    const verseId=trim(point?.verseId);
    if(!book||!osis||!Number.isFinite(chapter)||chapter<1||!Number.isFinite(verse)||verse<1)throw new Error('阅读位置无效。');
    if(verseId!==osis+'.'+chapter+'.'+verse)throw new Error('阅读经节编号与书卷位置不一致。');
    return {book,osis,chapter,verse,verseId};
  }
  function normalizeReadingSession(value) {
    if(value==null)return null;
    const book=trim(value.book),osis=BIBLE_OSIS[book],chapter=Math.trunc(Number(value.chapter));
    const startVerse=Math.trunc(Number(value.startVerse)),endVerse=Math.trunc(Number(value.endVerse));
    const status=value.status==='completed'?'completed':'reading';
    if(!book||!osis||!Number.isFinite(chapter)||chapter<1||!Number.isFinite(startVerse)||startVerse<1||!Number.isFinite(endVerse)||endVerse<startVerse)throw new Error('阅读记录无效。');
    const startVerseId=osis+'.'+chapter+'.'+startVerse,endVerseId=osis+'.'+chapter+'.'+endVerse;
    const verseIds=Array.from({length:endVerse-startVerse+1},(_,i)=>osis+'.'+chapter+'.'+(startVerse+i));
    return {
      status,book,chapter,startVerse,endVerse,startVerseId,endVerseId,
      reference:readingRef(book,chapter,startVerse,endVerse),translation:clip(value.translation,64),
      verseIds,startedAt:trim(value.startedAt)||null,completedAt:status==='completed'?(trim(value.completedAt)||null):null
    };
  }
  function beginReadingSession(point,timestamp) {
    const p=validateReadingPoint(point);
    return normalizeReadingSession({status:'reading',book:p.book,chapter:p.chapter,startVerse:p.verse,endVerse:p.verse,translation:point.translation,startedAt:timestamp||new Date().toISOString()});
  }
  function setReadingSessionEnd(session,point) {
    const current=normalizeReadingSession(session),p=validateReadingPoint(point);
    if(!current||current.status!=='reading')throw new Error('请先从一节经文开始阅读。');
    if(p.book!==current.book||p.chapter!==current.chapter)throw new Error('一次阅读只能在同一章内完成。');
    if(p.verse<current.startVerse)throw new Error('结束节不能早于起始节。');
    return normalizeReadingSession({...current,status:'reading',endVerse:p.verse,endVerseId:p.verseId,completedAt:null});
  }
  function completeReadingSession(session,timestamp) {
    const current=normalizeReadingSession(session);
    if(!current)throw new Error('请先点击一节经文，从这一节开始。');
    return normalizeReadingSession({...current,status:'completed',completedAt:timestamp||new Date().toISOString()});
  }
  // Journey v2: one continuous recording and its user-marked verse boundaries.
  let runtimeReadingJourney=null;
  let runtimeJourneyRequired=false;
  function normalizeReadingJourney(value){
    if(value==null)return null;
    const segments=Array.isArray(value.segments)?value.segments.map(s=>({
      verse:Number(s.verse),verseId:trim(s.verseId),...(value.translation===ESV_NAME&&Number.isInteger(s.afterVerse)?{afterVerse:s.afterVerse}:{}),
      startMs:Number(s.startMs),endMs:s.endMs==null?null:Number(s.endMs)
    })):[];
    if(!segments.length)throw Error('Journey 缺少经节时间线。');
    const first=segments[0];
    const point=validateReadingPoint({book:value.book,chapter:value.chapter,verse:first.verse,verseId:first.verseId});
    const status=value.status==='completed'?'completed':'recording';
    if(first.startMs!==0)throw Error('Journey 必须从零开始。');
    for(let i=0;i<segments.length;i++){
      const seg=segments[i],expected=point.osis+'.'+point.chapter+'.'+seg.verse;
      const prev=i?segments[i-1].verse:null;
      const gap=i&&value.translation===ESV_NAME&&seg.afterVerse===prev&&seg.verse>prev+1;
      if(!Number.isInteger(seg.verse)||seg.verse>176||seg.verseId!==expected||(i&&seg.verse!==prev+1&&!gap)||!Number.isFinite(seg.startMs)||seg.startMs<0)
        throw Error('Journey 经节必须连续且编号准确。');
      if(i&&segments[i-1].endMs!==seg.startMs)throw Error('Journey 时间节点必须连续。');
      if(i<segments.length-1&&(seg.endMs==null||seg.endMs<seg.startMs))throw Error('Journey 时间线不完整。');
      if(seg.endMs!=null&&(!Number.isFinite(seg.endMs)||seg.endMs<seg.startMs))throw Error('Journey 结束时间无效。');
    }
    if(status==='recording'&&segments.at(-1).endMs!==null)throw Error('进行中的 Journey 最后一节必须开放。');
    if(status==='completed'&&segments.at(-1).endMs===null)throw Error('Journey 尚未封存。');
    const end=segments.at(-1);
    const audio=value.audio||null;
    if(status==='completed'&&(!trim(audio?.audioId)||!Number.isFinite(Number(audio?.size))||Number(audio.size)<=0))
      throw Error('完成 Journey 必须有真实原声音频。');
    return {
      status,book:point.book,chapter:point.chapter,translation:clip(value.translation,64),
      startVerse:first.verse,endVerse:end.verse,
      reference:readingRef(point.book,point.chapter,first.verse,end.verse),
      verseIds:segments.map(s=>s.verseId),segments,startedAt:trim(value.startedAt)||null,
      completedAt:status==='completed'?trim(value.completedAt)||null:null,
      durationMs:status==='completed'?end.endMs:null,
      audio:status==='completed'?{audioId:trim(audio.audioId),mimeType:trim(audio.mimeType),size:Number(audio.size),durationSeconds:Number(audio.durationSeconds)||0,
       ...(audio.mode==='silent'||audio.mode==='spoken'?{mode:audio.mode}:{})}:null
    };
  }
  function startReadingJourney(point,startedAt){
    const p=validateReadingPoint(point);
    return normalizeReadingJourney({status:'recording',book:p.book,chapter:p.chapter,translation:point.translation,
      startedAt:startedAt||new Date().toISOString(),
      segments:[{verse:p.verse,verseId:p.verseId,startMs:0,endMs:null}]});
  }
  function advanceReadingJourney(journey,point,elapsedMs){
    const current=normalizeReadingJourney(journey),p=validateReadingPoint(point);
    if(current.status!=='recording')throw Error('读经已经结束。');
    const last=current.segments.at(-1);
    if(p.book!==current.book||p.chapter!==current.chapter)throw Error('一次读经不能跨章节。');
    if(p.verse===last.verse)return journey;
    const gap=current.translation===ESV_NAME&&point.translation===ESV_NAME&&point.afterVerse===last.verse&&p.verse>last.verse+1;
    if(p.verse!==last.verse+1&&!gap)throw Error('请从下一节连续阅读。');
    const ms=Number(elapsedMs);
    if(!Number.isFinite(ms)||ms<=last.startMs)throw Error('经节时间必须递增。');
    const segments=current.segments.map(s=>({...s}));
    segments.at(-1).endMs=ms;
    segments.push({verse:p.verse,verseId:p.verseId,startMs:ms,endMs:null,...(gap?{afterVerse:last.verse}:{})});
    return normalizeReadingJourney({...current,segments});
  }
  function completeReadingJourney(journey,elapsedMs,completedAt,audioMeta){
    const current=normalizeReadingJourney(journey);
    if(current.status!=='recording')throw Error('读经已经结束。');
    const ms=Number(elapsedMs),last=current.segments.at(-1);
    if(!Number.isFinite(ms)||ms<=last.startMs)throw Error('结束时间必须在当前节开始之后。');
    const segments=current.segments.map(s=>({...s}));
    segments.at(-1).endMs=ms;
    return normalizeReadingJourney({...current,status:'completed',segments,audio:audioMeta,completedAt:completedAt||new Date().toISOString()});
  }
  function journeyVerseAt(journey,elapsedMs){
    const j=normalizeReadingJourney(journey),ms=Number(elapsedMs);
    if(!Number.isFinite(ms)||ms<0)return null;
    const match=j.segments.find(s=>ms>=s.startMs&&(s.endMs===null||ms<s.endMs));
    return match?match.verse:(j.status==='completed'&&ms===j.durationMs?j.endVerse:null);
  }
  function setRuntimeReadingJourney(value){runtimeReadingJourney=normalizeReadingJourney(value);return runtimeReadingJourney;}
  function getRuntimeReadingJourney(){return runtimeReadingJourney;}
  function setReadingJourneyRequired(value){runtimeJourneyRequired=value===true;}
  function setRuntimeReadingSession(value){
    runtimeReadingSession=normalizeReadingSession(value);
    return runtimeReadingSession;
  }
  function setReadingSessionRequired(value){runtimeReadingRequired=value===true;}
  function validateScripture(passage) {
    const reference = validateRef(passage?.reference);
    const translation = clip(passage?.translation, 64);
    const source = clip(passage?.source, 160);
    const incomingText = trim(passage?.text);
    const isLicensedEsv = translation === ESV_NAME || source === 'esv';

    if (!incomingText && !isLicensedEsv) throw new Error('请先录入所选经文的文字。');
    if (count(incomingText) > 10000) throw new Error('单条经文文字请勿超过10000字；可分段保存。');

    if (isLicensedEsv) {
      const suppliedVerseIds = normalizeVerseIds(passage?.verseIds);
      return {
        reference,
        text: '',
        translation: ESV_NAME,
        source: 'esv',
        storage: 'reference-only',
        verseIds: suppliedVerseIds.length ? suppliedVerseIds : deriveVerseIds(reference),
        enteredBy: 'licensed-live-source',
        verifiedAgainstRecording: passage?.verifiedAgainstRecording === true
      };
    }

    return {
      reference,
      text: incomingText,
      translation,
      source,
      enteredBy: 'user',
      verifiedAgainstRecording: passage?.verifiedAgainstRecording === true
    };
  }
  function normalizeReflection(value) {
    const text = trim(value);
    if (count(text) > 12000) throw new Error('单篇默想最多12000字，可另开一篇。');
    return text;
  }
  function newEntry(input, timestamp, id, allowMissingReading=false) {
    const now = timestamp || new Date().toISOString();
    if (!id || typeof id !== 'string') throw new Error('每份牧草须有独立编号。');
    const scripture = validateScripture(input?.scripture);
    const reflection = normalizeReflection(input?.reflection);
    const candidate=input&&Object.prototype.hasOwnProperty.call(input,'readingSession')?input.readingSession:runtimeReadingSession;
    const readingSession=normalizeReadingSession(candidate);
    const journeyCandidate=input&&Object.prototype.hasOwnProperty.call(input,'readingJourney')?input.readingJourney:runtimeReadingJourney;
    const readingJourney=normalizeReadingJourney(journeyCandidate);
    if(readingJourney&&readingJourney.status!=='completed')throw Error('请先结束今日读经。');
    if(runtimeJourneyRequired&&!readingJourney&&!allowMissingReading)throw Error('请先完成今日读经。');
    if(runtimeReadingRequired&&!readingSession&&!readingJourney&&!allowMissingReading)throw new Error('请先完成本次阅读，再把领受收入个人古卷。');
    if(readingSession&&readingSession.status!=='completed')throw new Error('请先完成本次阅读。');
    return {
      version: readingJourney?2:SCHEMA_VERSION, id,
      createdAt: now, updatedAt: now,
      scripture,
      readingSession,
      ...(readingJourney?{readingJourney}:{}),
      reading: {
        kind: 'original-human-voice',
        audioId: input?.reading?.audioId || null,
        mimeType: input?.reading?.mimeType || null,
        size: Number(input?.reading?.size || 0),
        durationSeconds: Number(input?.reading?.durationSeconds || 0),
        trainingConsent: false,
        syntheticVoiceConsent: false,
        publicationConsent: false
      },
      reflection: { source: 'user-authored', text: reflection },
      shareIds: []
    };
  }
  function reviseEntry(previous, input, timestamp) {
    if (!previous || !previous.id) throw new Error('找不到对应牧草。');
    const allowLegacyMissing=!previous.readingSession&&!previous.readingJourney;
    const effective=previous.readingJourney&&!Object.prototype.hasOwnProperty.call(input||{},'readingJourney')
      ?{...input,readingJourney:previous.readingJourney}:input;
    const revised = newEntry(effective, timestamp, previous.id,allowLegacyMissing);
    return {...revised, createdAt: previous.createdAt, shareIds: [...(previous.shareIds || [])]};
  }
  function makeMicro(entry, quote, id, timestamp) {
    if (!entry || !entry.id) throw new Error('请先保存原始经文和默想。');
    const text = trim(quote);
    if (!text) throw new Error('请写下一句话。');
    if (count(text) > MICRO_LIMIT) throw new Error('一粒牧草最多80字；更长的内容请留在完整灵修笔记中。');
    if (!trim(entry.reflection?.text)) throw new Error('微分享需要关联一份真实的个人默想。');
    if (!id || typeof id !== 'string') throw new Error('微分享须有独立编号。');
    const now = timestamp || new Date().toISOString();
    return {
      version: SCHEMA_VERSION, id, entryId: entry.id,
      reference: entry.scripture.reference,
      text,
      source: 'user-reviewed-and-edited',
      origin: 'reflection',
      originalReflectionId: entry.id,
      visibility: 'private',
      status: 'private-draft',
      syntheticAudioId: null,
      approvedForPublicDistribution: false,
      createdAt: now, updatedAt: now
    };
  }
  function groupByReference(entries) {
    const result = new Map();
    for (const entry of entries || []) {
      const ref = trim(entry?.scripture?.reference);
      if (!ref) continue;
      const key = ref.replace(/\s+/g, '').replace(/[－—–]/g,'-');
      if (!result.has(key)) result.set(key,{reference:ref,entries:[]});
      result.get(key).entries.push(entry);
    }
    return [...result.values()].map(group=>({
      ...group,entries:[...group.entries].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))
    }));
  }
  function scopeFromIdentity(state) {
    const v = state?.final;
    if (state?.phase !== 'active' || !v?.numberColor || !(v?.side || v?.color)) return 'unassigned-preview';
    const clean = (s)=>String(s||'').replace(/[^a-zA-Z0-9-]/g,'').slice(0,32);
    return [clean(state.seriesId||'CSCZ-001'),clean(v.suit),clean(v.rank),
            clean(v.numberColor),clean(v.dice),clean(v.side||v.color),clean(v.piece)].join('.');
  }
  function voicePermissions() { return Object.freeze({
    trainVoiceModel:false,
    synthesizePrivateReflection:false,
    distributeVoicePublicly:false
  }); }

  // One completed human-voice reading may become one enduring insight;
  // six relations grow from it without mutating the original text.
  const LIGHT_TYPES=Object.freeze(['OUT','TIMELINE','SCRIPTURE','PRAYER','ACTION','GOSPEL']);
  function createInsightRecord(journey,draft,id,timestamp){
    const reading=normalizeReadingJourney(journey);
    if(!reading||reading.status!=='completed'||!reading.audio?.audioId)
      throw Error('请先完成本人原声读经。');
    const heard_text=normalizeReflection(draft?.heardText);
    const today_text=normalizeReflection(draft?.todayText);
    if(!heard_text&&!today_text)throw Error('请写下今天真实的领受，再点亮「领」。');
    if(!trim(id))throw Error('领受必须拥有稳定的编号。');
    const now=timestamp||new Date().toISOString();
    return Object.freeze({
      insight_id:trim(id),reading_record_id:reading.audio.audioId,
      scripture_range:reading.reference,translation:reading.translation,
      verse_ids:[...reading.verseIds],heard_text,today_text,
      created_at:now,finalized_at:now,status:'active'
    });
  }
  function createLightRelation(insight,lightType,target,id,timestamp){
    if(!insight||insight.status!=='active'||!trim(insight.insight_id))throw Error('请先形成中心领受。');
    if(!LIGHT_TYPES.includes(lightType))throw Error('未知的关系方向。');
    const to_ref=trim(target);
    if(!to_ref)throw Error('请写下这一次真实的连接。');
    if(count(to_ref)>1200)throw Error('单次连接文字不超过1200字。');
    if(!trim(id))throw Error('关系编号不能为空。');
    return Object.freeze({
      relation_id:trim(id),insight_id:insight.insight_id,light_type:lightType,
      from_ref:insight.insight_id,to_ref,relation_type:'user-authored',
      created_at:timestamp||new Date().toISOString(),status:'active',
      metadata:{visibility:'private'}
    });
  }
  function createLightEvent(relation,id,eventGroupId,direction,payload,timestamp){
    if(!relation?.relation_id||!LIGHT_TYPES.includes(relation.light_type))throw Error('事件没有有效关系。');
    if(!['internal','inbound','outbound'].includes(direction))throw Error('事件方向无效。');
    if(!trim(id)||!trim(eventGroupId))throw Error('事件需要稳定编号。');
    return Object.freeze({
      event_id:trim(id),relation_id:relation.relation_id,event_group_id:trim(eventGroupId),
      direction,event_type:'relation-created',actor_ref:direction==='inbound'?'external':'self',
      created_at:timestamp||new Date().toISOString(),payload:payload||{}
    });
  }
  // Private, explicit cross-dimension edge between two *existing* authored
  // relations that grew from one and the same original insight.
  function createLightBridge(insight,from,to,id,timestamp){
    if(!insight?.insight_id||insight.status!=='active')throw Error('请先形成中心领受。');
    if(!from?.relation_id||!to?.relation_id||from.insight_id!==insight.insight_id||to.insight_id!==insight.insight_id)
      throw Error('两个关系必须来自同一份中心领受。');
    if(!LIGHT_TYPES.includes(from.light_type)||!LIGHT_TYPES.includes(to.light_type)||
       from.light_type===to.light_type||from.relation_id===to.relation_id)
      throw Error('请选择另外一个已有的关系方向。');
    if(!trim(id))throw Error('维度联系必须拥有独立编号。');
    return Object.freeze({
      bridge_id:trim(id),insight_id:insight.insight_id,
      from_relation_id:from.relation_id,to_relation_id:to.relation_id,
      from_light_type:from.light_type,to_light_type:to.light_type,
      created_at:timestamp||new Date().toISOString(),status:'active',
      metadata:{visibility:'private',source:'user-confirmed'}
    });
  }
  function createInboundEvent(insight,relation,source,id,eventGroupId,timestamp){
    if(!insight?.insight_id||insight.status!=='active'||!relation||relation.insight_id!==insight.insight_id)
      throw Error('外部回应必须指向已存在的领受关系。');
    if(!trim(source))throw Error('外部回应来源不能为空。');
    return Object.freeze({...createLightEvent(relation,id,eventGroupId,'inbound',{source:trim(source),self_reported:true,verified:false},timestamp),event_type:'external-response'});
  }
  // Local portable text snapshot. NOT remote backup: original audio blobs
  // remain in IndexedDB and must be exported separately.
  function buildTextArchive({scope,draft,entries,micros,lightGraph,exportedAt}={}){
    if(!/^pasture-resident-[a-f0-9-]{36}$/i.test(String(scope||'')))
      throw Error('请先使用本人已激活的步道卡登录后再导出。');
    if(!draft||typeof draft!=='object'||!draft.id)
      throw Error('当前牧草尚未初始化，不能生成完整档案。');
    const safeScripture=scripture=>{
      if(!scripture||typeof scripture!=='object')return scripture;
      return scripture.source==='esv'||scripture.translation===ESV_NAME
        ?{...scripture,text:'',storage:'reference-only'}
        :{...scripture};
    };
    const safeEntry=entry=>({...entry,scripture:safeScripture(entry.scripture)});
    const archived=Array.isArray(entries)?entries.map(safeEntry):[];
    const currentDraft={...draft,scripture:safeScripture(draft.scripture)};
    const audioIds=[...new Set(
      [...archived,currentDraft].map(item=>item?.reading?.audioId).filter(Boolean)
    )];
    return {
      format:'budao-my-grass',version:2,
      exportedAt:exportedAt||new Date().toISOString(),identityScope:scope,
      notice:'本文件包含已保存档案及尚未归档的当前编辑稿；属于私人资料。仅下载到本机，非云端备份。本人原声音频未包含，需单独导出。ESV版权正文不写入档案。',
      entries:archived,micros:Array.isArray(micros)?micros:[],
      lightGraph:lightGraph&&typeof lightGraph==='object'?lightGraph:{relations:[],events:[]},
      currentDraft,
      audioManifest:{included:false,requiredAudioIds:audioIds}
    };
  }
  return Object.freeze({
    LIGHT_TYPES,createInsightRecord,createLightRelation,createLightBridge,createLightEvent,createInboundEvent,
    normalizeReadingJourney,startReadingJourney,advanceReadingJourney,completeReadingJourney,journeyVerseAt,setRuntimeReadingJourney,getRuntimeReadingJourney,setReadingJourneyRequired,
    SCHEMA_VERSION,MICRO_LIMIT,STORAGE_PREFIX,PHASES,trim,count,clip,
    validateRef,validateScripture,normalizeReadingSession,beginReadingSession,setReadingSessionEnd,completeReadingSession,
    setRuntimeReadingSession,setReadingSessionRequired,normalizeReflection,newEntry,reviseEntry,
    makeMicro,groupByReference,scopeFromIdentity,voicePermissions,buildTextArchive
  });
});
