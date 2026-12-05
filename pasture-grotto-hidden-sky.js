/* BUDAO Phase 06 · exact approved Hidden Sky V2 renderer, lifecycle adapter only.
 * No authentication bypass: mount must be called by authenticated grotto controller.
 * Draft, not wired into production yet. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root&&root.document)root.BudaoGrottoHiddenSky=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function mount(host){
  if(!host||typeof host.append!=='function')throw TypeError('Scene host required');
  const section=document.createElement('div');section.id='hs-world';
  section.innerHTML="<style>\n#hs-world{background:#080f19;border-radius:10px;overflow:hidden;color:#9daeb4;font-family:Georgia,\"Songti SC\",serif;max-width:1100px;margin:auto}#hs-world canvas{display:block;width:100%;height:auto;aspect-ratio:3/2;image-rendering:pixelated;touch-action:pan-y;cursor:crosshair}#hs-world canvas:focus-visible{outline:1px solid #92abb7;outline-offset:-2px}#hs-tools{display:flex;align-items:center;justify-content:space-between;padding:9px 14px;border-top:1px solid #203038;background:#0a141e;font-size:10px;letter-spacing:.15em}#hs-tools button{color:#a8b9bc;background:transparent;border:1px solid #30464f;border-radius:3px;padding:6px 10px;min-height:32px;font-size:11px;cursor:pointer}\n</style><canvas id=\"hs-scene\" width=\"480\" height=\"320\" tabindex=\"0\" aria-label=\"像素地下湖。星光与水中倒影同步闪烁。点击湖面或按空格键产生无声涟漪。\"></canvas><div id=\"hs-tools\"><span>THE HIDDEN SKY</span><button id=\"hs-audio\" type=\"button\" aria-pressed=\"false\">♩ 环境声 · 关</button></div>";
  host.append(section);
  let disposed=false;
  
const canvas=section.querySelector('#hs-scene');const c=canvas.getContext('2d');if(!c){section.remove();throw Error('Canvas unavailable')}
const W=480,H=320,Y=161;const off=()=>{let a=document.createElement('canvas');a.width=W;a.height=H;return a};const sky=off(),s=sky.getContext('2d'),rim=off(),g=rim.getContext('2d');const skyFrame=off(),sf=skyFrame.getContext('2d'),horizon=off(),hz=horizon.getContext('2d');let seed=23871;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}function rand(a,b){return a+(b-a)*random()}
function rect(ctx,x,y,w,h,col){ctx.fillStyle=col;ctx.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)))}
function poly(ctx,p,col){ctx.fillStyle=col;ctx.beginPath();for(let i=0;i<p.length;i++){let [x,y]=p[i];if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.closePath();ctx.fill()}
function rock(ctx,p,base,colors,density=700){poly(ctx,p,base);ctx.save();ctx.beginPath();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.clip();let minx=Math.min(...p.map(q=>q[0])),maxx=Math.max(...p.map(q=>q[0])),miny=Math.min(...p.map(q=>q[1])),maxy=Math.max(...p.map(q=>q[1]));for(let i=0;i<density;i++){let x=rand(minx,maxx),y=rand(miny,maxy);rect(ctx,x,y,rand(2,11),random()<.82?1:rand(2,4),colors[Math.floor(random()*colors.length)])}ctx.restore()}
const skyColors=['#071322','#0a182a','#0d2032','#10283b','#142f40','#173747'];for(let y=0;y<Y;y++){let v=Math.min(5,Math.floor(y/Y*6));rect(s,0,y,W,1,skyColors[v])}
for(let i=0;i<2100;i++){let x=rand(55,430),mid=22+(x-55)*.27,y=mid+rand(-25,25)+(random()-.5)*20;if(y<4||y>142)continue;rect(s,x,y,random()<.8?1:2,1,['#183043','#203a4e','#253e54','#31485c','#374d60'][Math.floor(random()*5)])}
const stars=[];for(let i=0;i<260;i++){let x=Math.round(rand(40,440)),y=Math.round(rand(8,140));let col=['#547d91','#819faf','#b7c7c9','#e0d6aa','#697caa'][Math.floor(random()*5)];let size=random()>.96?2:1,phase=rand(0,6.28);let cross=size===2&&random()>.5;stars.push({x,y,col,size,phase,cross,speed:.48+(i%13)*.085})}
const brightStars=[[192,47],[312,66],[257,24],[144,79],[371,44]];
poly(hz,[[0,161],[0,139],[35,132],[61,134],[83,119],[106,126],[129,123],[154,140],[181,148],[212,149],[240,145],[266,131],[287,137],[305,121],[327,126],[349,113],[370,132],[399,126],[431,139],[480,129],[480,161]],'#142f3b');poly(hz,[[0,161],[0,151],[48,143],[80,151],[117,140],[145,151],[184,157],[229,154],[264,157],[292,149],[321,141],[345,153],[384,144],[417,147],[480,139],[480,161]],'#102733');rect(hz,75,160,331,1,'#607a80');for(let i=0;i<120;i++){let x=rand(56,428);rect(hz,x,158+random()*3,rand(1,7),1,['#2b4b56','#41636a','#648186'][i%3])}
const left=[[0,0],[155,0],[138,8],[112,12],[98,24],[82,29],[79,43],[63,56],[54,77],[47,92],[50,106],[42,123],[44,141],[56,155],[69,168],[0,177]];const right=[[480,0],[327,0],[351,12],[375,17],[384,31],[403,42],[409,56],[426,73],[432,91],[425,110],[431,125],[425,143],[412,160],[398,171],[480,183]];
rock(g,left,'#172f3a',['#203c45','#1c3540','#29434a','#152a34'],1150);rock(g,right,'#19323d',['#203e48','#263e48','#30474d','#172b35'],1150);poly(g,[[0,0],[109,0],[92,12],[71,17],[62,33],[49,40],[38,64],[29,79],[33,104],[23,132],[31,153],[0,161]],'#0d202c');poly(g,[[480,0],[380,0],[404,14],[416,25],[430,42],[443,62],[450,85],[441,111],[455,138],[447,159],[480,169]],'#0d202b');
const top=[[0,0],[480,0],[480,22],[451,12],[433,15],[418,7],[387,7],[369,13],[350,4],[318,4],[303,11],[277,5],[255,8],[228,4],[212,12],[183,6],[160,16],[133,9],[104,22],[82,17],[53,36],[24,31],[0,46]];rock(g,top,'#0a1822',['#10242d','#142b33','#0e2029'],650);
const stalactites=[[15,20,13,68],[43,18,9,37],[81,9,8,36],[120,5,5,20],[158,5,7,25],[197,0,6,15],[290,0,6,19],[336,1,9,22],[387,8,10,41],[430,15,12,57],[465,19,9,70]];for(let [x,y,w,h] of stalactites){poly(g,[[x-w,y],[x+w,y],[x+w-3,y+h*.42],[x+3,y+h*.72],[x,y+h],[x-3,y+h*.58]],'#0c202b');poly(g,[[x+3,y+3],[x+w,y],[x+w-3,y+h*.42],[x+3,y+h*.72]],'#203b44')}
const strata=[[[0,91],[18,84],[31,87],[44,78],[49,80],[44,88],[27,96],[0,105]],[[0,128],[20,119],[43,117],[40,124],[23,131],[0,137]],[[480,98],[457,91],[443,95],[433,86],[436,82],[450,87],[468,82],[480,85]],[[480,139],[457,125],[432,124],[432,131],[455,133],[480,147]]];for(let p of strata)poly(g,p,'#34505a');
const shoreL=[[0,165],[18,159],[35,164],[51,162],[67,170],[82,175],[96,189],[81,195],[54,192],[32,203],[0,202]];const shoreR=[[480,167],[455,159],[439,164],[420,162],[409,172],[391,175],[384,187],[404,193],[432,189],[456,200],[480,198]];rock(g,shoreL,'#193841',['#24434a','#365655','#142e37','#385e58'],360);rock(g,shoreR,'#19353e',['#28474b','#31564f','#132d35','#426658'],360);poly(g,[[0,191],[32,188],[51,192],[72,187],[87,192],[72,200],[38,203],[0,213]],'#0b2028');poly(g,[[480,190],[453,186],[434,193],[415,189],[391,193],[413,201],[451,204],[480,211]],'#0b2028');
const foreL=[[0,257],[20,252],[35,265],[56,268],[62,285],[84,288],[113,305],[136,320],[0,320]];const foreR=[[480,245],[462,250],[446,263],[421,264],[410,283],[388,291],[370,304],[352,320],[480,320]];rock(g,foreL,'#0a1c25',['#0f2931','#14383c','#1c3c3d','#102630'],580);rock(g,foreR,'#0a1c25',['#0e2930','#18383d','#20413f','#132b34'],580);poly(g,[[0,279],[34,276],[48,286],[46,297],[69,306],[88,320],[0,320]],'#07151e');poly(g,[[480,277],[451,273],[430,284],[435,295],[410,308],[401,320],[480,320]],'#07151e');
for(let i=0;i<140;i++){let side=random()<.5,x=side?rand(0,52):rand(428,480),y=rand(263,316);rect(g,x,y,rand(1,4),1,['#31534b','#45624c','#29463f','#53684e'][i%4])}for(let side of [0,1]){let base=side?447:37;for(let i=0;i<10;i++){let x=base+rand(-15,15),y=rand(284,306),h=Math.floor(rand(3,10));rect(g,x,y-h,1,h,'#315c51');rect(g,x-2,y-h+1,3,1,'#4b7762');rect(g,x+1,y-h+3,3,1,'#3c6558')}}
const water=off(),w=water.getContext('2d');w.imageSmoothingEnabled=false;sf.imageSmoothingEnabled=false;let ripples=[],last=0,start=performance.now(),frame;const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function drawSky(t){sf.globalAlpha=1;sf.clearRect(0,0,W,H);sf.drawImage(sky,0,0);for(let star of stars){const pulse=reduced?1:.46+.54*Math.pow((1+Math.sin(t*star.speed+star.phase))/2,1.35);sf.globalAlpha=pulse;rect(sf,star.x,star.y,star.size,star.size,star.col);if(star.cross){rect(sf,star.x-2,star.y,6,1,'#365267');rect(sf,star.x,star.y-2,1,6,'#365267');rect(sf,star.x,star.y,2,2,'#dedfc5')}sf.globalAlpha=reduced?0:Math.max(0,pulse-.7)*1.65;rect(sf,star.x,star.y,star.size,star.size,'#f3e9d2')}for(let i=0;i<brightStars.length;i++){let [x,y]=brightStars[i];let pulse=reduced?1:.55+.45*Math.pow((1+Math.sin(t*(.57+i*.09)+i*2.17))/2,1.7);sf.globalAlpha=pulse;rect(sf,x-3,y,7,1,'#456577');rect(sf,x,y-3,1,7,'#456577');rect(sf,x-1,y,3,1,'#c2d3cc');rect(sf,x,y-1,1,3,'#c2d3cc');rect(sf,x,y,1,1,'#fff1cf')}sf.globalAlpha=1;sf.drawImage(horizon,0,0)}
function render(now){frame=null;if(disposed||document.hidden)return;let t=(now-start)/1000;drawSky(t);c.imageSmoothingEnabled=false;c.drawImage(skyFrame,0,0);w.clearRect(0,0,W,H);w.fillStyle='#102b3c';w.fillRect(0,Y,W,H-Y);for(let y=Y;y<H;y++){let d=y-Y,sy=Math.max(0,Y-1-Math.floor(d*.94));let dx=reduced?0:Math.round(Math.sin(y*.29+t*.53)*(d/67+.2)+Math.sin(y*.09-t*.34)*1.1);w.drawImage(skyFrame,0,sy,W,1,dx,y,W,1)}w.fillStyle='rgba(8,36,47,.43)';w.fillRect(0,Y,W,H-Y);for(let i=0;i<28;i++){let y=Y+5+i*5,x=Math.floor((i*127.1+29)%W);let length=7+(i*7%24);rect(w,x,y,length,1,i%3?'#244654':'#3b5b63')}c.drawImage(water,0,Y,W,H-Y,0,Y,W,H-Y);ripples=ripples.filter(r=>now-r.at<4500);for(let r of ripples){let age=(now-r.at)/1000;for(let k=0;k<3;k++){let a=age-k*.36;if(a<0)continue;let rad=a*(reduced?25:39),ry=rad*.27,opacity=Math.max(0,.62*(1-a/4.4));if(rad<1)continue;for(let p=0;p<Math.PI*2;p+=.036){let x=Math.round(r.x+Math.cos(p)*rad),y=Math.round(r.y+Math.sin(p)*ry);if(x<0||x>=W||y<Y+1||y>=H)continue;let shift=Math.round(Math.sin(p)*3);c.globalAlpha=opacity*.7;c.drawImage(water,Math.max(0,Math.min(W-4,x+shift)),Math.max(Y,y-1),3,2,x,y,3,2);c.globalAlpha=opacity;if(Math.sin(p*5+a*1.8)>.05)rect(c,x,y,2,1,k===0?'#99c9ca':'#5c98a5')}c.globalAlpha=1}}c.drawImage(rim,0,0);if(!reduced){for(let i=0;i<12;i++){let x=35+(i*67.17)%411,y=96+(i*31)%178+Math.sin(t*.31+i)*4;let a=.16+.28*(1+Math.sin(t*.67+i*3));c.globalAlpha=a;rect(c,x,y,1,1,'#d4d3a0');c.globalAlpha=1}}frame=requestAnimationFrame(render)}
let audio=null,source=null,enabled=false,starting=false,audioEpoch=0;
const sound=section.querySelector('#hs-audio');
function stopAudio(){
 audioEpoch++;starting=false;enabled=false;
 if(source)try{source.stop()}catch(_){}source=null;
 const old=audio;audio=null;if(old)old.close().catch(()=>{});
 sound.textContent='♩ 环境声 · 关';sound.setAttribute('aria-pressed','false');
}
async function toggle(){
 if(disposed||document.hidden)return;
 if(enabled||starting){stopAudio();return}
 const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
 let context;const epoch=++audioEpoch;starting=true;
 try{
  context=new Audio();audio=context;await context.resume();
  if(disposed||document.hidden||epoch!==audioEpoch||audio!==context){context.close().catch(()=>{});return}
  const buffer=context.createBuffer(1,context.sampleRate*4,context.sampleRate),data=buffer.getChannelData(0);
  let n=0;for(let i=0;i<data.length;i++){n=(n+.018*(Math.random()*2-1))*.994;data[i]=n*.55}
  source=context.createBufferSource();source.buffer=buffer;source.loop=true;
  let filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=420;
  let gain=context.createGain();gain.gain.value=.14;
  source.connect(filter).connect(gain).connect(context.destination);source.start();
  enabled=true;sound.textContent='♩ 环境声 · 开';sound.setAttribute('aria-pressed','true');
 }catch(_){if(epoch===audioEpoch){stopAudio();sound.textContent='环境声暂不可用'}}
 finally{if(epoch===audioEpoch)starting=false}
}

function drop(x,y){if(y<Y+2)return;let now=performance.now();if(now-last<100)return;last=now;ripples.push({x,y,at:now});if(ripples.length>8)ripples.shift()}
const lifetime=new AbortController(),opts={signal:lifetime.signal};
canvas.addEventListener('pointerdown',e=>{let b=canvas.getBoundingClientRect();if(b.width&&b.height)drop((e.clientX-b.left)*W/b.width,(e.clientY-b.top)*H/b.height)},opts);
canvas.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();drop(240,231)}},opts);
sound.addEventListener('click',toggle,opts);
function visibility(){
 if(disposed)return;
 if(document.hidden){if(frame!==null){cancelAnimationFrame(frame);frame=null}stopAudio()}
 else if(frame===null)frame=requestAnimationFrame(render)
}
document.addEventListener('visibilitychange',visibility,opts);
frame=document.hidden?null:requestAnimationFrame(render);
return Object.freeze({destroy(){
 if(disposed)return;disposed=true;lifetime.abort();
 if(frame!==null){cancelAnimationFrame(frame);frame=null}
 stopAudio();ripples=[];section.remove();
}});

 }
 return Object.freeze({mount});
});
