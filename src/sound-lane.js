// One track surface per audible row. Draw only the visible slice of each asset.
// The ruler and film strip remain in the same coordinate system.
let audioLastTap=null,liveRange=false,revealSoundId=null;
const laneCache=new WeakMap();
const rowTones=[
 ['#e9eff3','#647f91','#37576d','#dce7ed'],
 ['#e8f1f0','#597f7e','#325d5b','#d9e9e6'],
 ['#eeedf4','#767894','#505675','#e3e3ee']
];
function laneLayout(){
 const all=soundClips();
 const rows=soundRows(dragSound?all.map(c=>c.id===dragSound.id?dragSound:c):all,dragSound?.id);
 const count=clamp(rows.n,1,innerHeight<700?2:3);
 const showSpec=spectral&&!!analysis.spec.length&&!isQuiet();
 const min=all.length?rulerH+count*48+3+(showSpec?36:0):rulerH+30;
 if(tracks.dataset.audioMin!==String(min)){
  tracks.dataset.audioMin=min;fitPanes()
 }
 return {rows,count,showSpec}
}
function soundNode(c){
 const el=document.createElement('div');el.dataset.sound=c.id;
 el.setAttribute('role','group');el.tabIndex=0;
 el.innerHTML=`<canvas class="clipWave"></canvas>
  <div class="audioHighlight" hidden></div>
  <div class="soundGrip"><span class="clipBadge"></span><b></b><small></small></div>
  <i data-trim="left" title="拖动左边缘裁切开头 · Alt 暂停吸附"></i>
  <i data-trim="right" title="拖动右边缘裁切末尾 · Alt 暂停吸附"></i>
  <i data-fade="in" tabindex="0" role="slider" aria-label="淡入时长"></i>
  <i data-fade="out" tabindex="0" role="slider" aria-label="淡出时长"></i>`;
 audioLane.append(el);
 return el
}
// Sizes come from the timeline calculation. Reading clientWidth after setting
// each clip's style would force one synchronous layout pass per visible clip.
function paintClip(el,c,begin,finish,tone,selected,geom){
 const canvas=el.querySelector('canvas'),pcm=soundBank.get(c.asset);
 const {w,h,step}=geom,dpr=Math.min(devicePixelRatio||1,2),n=clipSize(c);
 if(!w||!h)return;
 const key=[c.asset,c.from,c.to,c.gain,c.muted,c.fadeIn,c.fadeOut,c.fadeInSkip,c.fadeOutSkip,w,h,step,dpr,begin-c.at,finish-c.at,selected,tone[0],shot().start,endAt(index),selected?0:c.at].join('/');
 if(laneCache.get(el)===key)return;
 laneCache.set(el,key);
 const pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));
 if(canvas.width!==pw)canvas.width=pw;
 if(canvas.height!==ph)canvas.height=ph;
 const g=canvas.getContext('2d');
 g.setTransform(pw/w,0,0,ph/h,0,0);g.clearRect(0,0,w,h);
 const {peakRate,peaks}=pcm.features;
 const start=(begin-c.at+c.from)/SOUND_RATE*peakRate;
 const scale=(finish-begin)/SOUND_RATE/w*peakRate;
 const {a:sx,d:sy}=g.getTransform(),bar=Math.max(1,Math.round((step===2?1:step*.51)*sx))/sx;
 const base=h-3,amp=Math.max(3,base-17),windowSpan=finish-begin;
 const focusStart=samplesAt(shot().start),focusEnd=samplesAt(endAt(index));
 const xAt=local=>(local+c.at-begin)/windowSpan*w;
  // Sample the same smooth envelope used for audio. Bound work to visible pixels.
  const envelope={...c,gain:1},arcs=[];
  if(hasFades(c)){
   const points=fadePoints(c);
   for(let i=1;i<points.length;i++){
    const a=Math.max(points[i-1],begin-c.at),b=Math.min(points[i],finish-c.at);
    if(b<=a||clipLevel(envelope,a)===clipLevel(envelope,b))continue;
    const path=new Path2D(),steps=clamp(Math.ceil((xAt(b)-xAt(a))/2),8,256);
    for(let j=0;j<=steps;j++){
     const p=a+(b-a)*j/steps,y=9+(1-clipLevel(envelope,p))*(base-10);
     if(!j)path.moveTo(xAt(p),y);else path.lineTo(xAt(p),y)
    }
    arcs.push(path);
    const shade=new Path2D(path);
    shade.lineTo(xAt(b),0);shade.lineTo(xAt(a),0);shade.closePath();
    g.fillStyle='#40566816';g.fill(shade)
   }
  }
 let color='';
 for(let x=0;x<w;x+=step){
  const lo=Math.max(0,Math.floor(start+x*scale));
  const hi=Math.min(peaks.length,Math.max(lo+1,Math.ceil(start+Math.min(w,x+step)*scale)));
  let peak=0;
  for(let i=lo;i<hi;i++)peak=Math.max(peak,peaks[i]);
  const abs=begin+Math.min(w,x+step*.5)/w*windowSpan;
  const level=c.muted?0:clipLevel(c,clamp(abs-c.at,0,n));
  const ink=selected||abs>=focusStart&&abs<focusEnd?tone[2]:tone[1];
  if(ink!==color){g.fillStyle=ink;color=ink}
  const size=Math.max(1,Math.round(Math.min(1,Math.pow(peak,1.05)*level)*amp*sy)/sy);
  g.fillRect(Math.round(x*sx)/sx,base-size,bar,size)
 }
  for(const path of arcs){
   g.lineJoin='round';g.strokeStyle='#ffffffdf';g.lineWidth=3.7;g.stroke(path);
   g.strokeStyle=selected?'#293f4e':'#456178';g.lineWidth=1.65;g.stroke(path)
  }
}
function placeFades(el,c,begin,finish,pixels){
 const n=clipSize(c),values=[fadeSize(c,'fadeIn'),fadeSize(c,'fadeOut')];
 const span=finish-begin;
 let x1=(values[0]+c.at-begin)/span*pixels,x2=(n-values[1]+c.at-begin)/span*pixels;
 const both=x1>=-.02&&x2<=pixels+.02;
 if(both&&x2-x1<20){
  const space=Math.min(10,pixels*.21),mid=clamp((x1+x2)/2,space*2,pixels-space*2);
  x1=mid-space;x2=mid+space
 }
 const grip=el.querySelector('.soundGrip');
 const padLeft=x1>11&&x1<Math.min(225,pixels*.5)?x1+12:19;
 const padRight=x2<pixels-11&&x2>pixels-Math.min(70,pixels*.5)?pixels-x2+12:19;
 grip.style.left=pixels>=100?padLeft+'px':'';
 grip.style.right=pixels>=100?padRight+'px':''
 for(let i=0;i<2;i++){
  const name=i?'淡出':'淡入',x=i?x2:x1,amount=values[i];
  const handle=el.querySelector(i?'[data-fade="out"]':'[data-fade="in"]');
  handle.hidden=pixels<26||!both&&(x<-.02||x>pixels+.02);
  if(handle.hidden)continue;
  const pad=Math.min(10,pixels*.21);
  handle.style.left=clamp(x,pad,pixels-pad)+'px';
  handle.classList.toggle('active',amount>0);
  handle.setAttribute('aria-valuemin',0);
  handle.setAttribute('aria-valuemax',soundTime(n-values[1-i]));
  handle.setAttribute('aria-valuenow',soundTime(amount));
  handle.setAttribute('aria-valuetext',soundDuration(amount));
  handle.title=name+' '+soundDuration(amount)+' · 拖动调整，双击取消'
 }
}
function renderAudioLane(layout,wh){
 const {rows,count}=layout;
 audioLane.hidden=!rows.n;
 audioLane.style.height=wh+'px';
 audioLane.classList.toggle('overflow',rows.n>count);
 const lineHeight=Math.max(42,Math.floor((wh-2)/count));
 const live=new Map(Array.from(audioLane.children).map(el=>[el.dataset.sound,el]));
 const width=tracks.clientWidth,start=offset*SOUND_RATE,end=(offset+zoomSec)*SOUND_RATE;
 const step=clamp(Math.round(width/zoomSec/23),2,4);
 const tones=new Map([...soundBank.keys()].map((k,i)=>[k,rowTones[i%rowTones.length]]));
 for(const {c,row} of rows.clips){
  const a=Math.max(start,c.at),b=Math.min(end,clipEnd(c));
  if(b-a<.0001)continue;
  let el=live.get(c.id);
  if(!el)el=soundNode(c);
  live.delete(c.id);
  const left=(a-start)/(end-start)*width,right=(b-start)/(end-start)*width;
  const pixels=Math.max(1,right-left),tone=tones.get(c.asset);
  const selected=c.id===audioSelection,muted=!soundAudible(c),skipLeft=start>c.at+.01,skipRight=end<clipEnd(c)-.01;
  const visualKey=[c.asset,c.name,c.label,c.at,c.from,c.to,c.gain,c.muted,c.fadeIn,c.fadeOut,c.fadeInSkip,c.fadeOutSkip,left,pixels,row,lineHeight,a,b,selected,dragSound?.id===c.id,tone[0],step,devicePixelRatio,shot().start,endAt(index),fps()].join('|');
  if(visualKey===el._visualKey)continue;
  el._visualKey=visualKey;
  const geom=el._geom={w:pixels,h:lineHeight-2,left,top:1+row*lineHeight,step,a,b,tone};
  el.className='soundClip'+(selected?' selected':'')+(muted?' muted':'')+(dragSound?.id===c.id?' moving':'')+(skipLeft?' cutLeft':'')+(skipRight?' cutRight':'');
  el.dataset.row=row;el.style.top=1+row*lineHeight+'px';el.style.height=lineHeight-2+'px';
  el.style.left=left+'px';el.style.width=pixels+'px';
  el.style.setProperty('--tone',tone[0]);el.style.setProperty('--strong',tone[2]);el.style.setProperty('--wash',tone[3]);
  const label=soundTitle(c)+(c.label?'　/　'+c.name:'')+' · '+stamp(sampleSeconds(c.at))+' – '+stamp(sampleSeconds(clipEnd(c)))+' · '+(muted?'静音':soundDuration(clipSize(c)));
  el.title=label+'\n拖动移动 · 拖两端裁切 · 拖上角淡入淡出 · Shift + C 切开 · Ctrl 拖选';
  el.setAttribute('aria-label',label);
  const [ic,title,dur]=el.querySelector('.soundGrip').children;
  if(ic.dataset.quiet!==String(muted)){ic.dataset.quiet=muted;ic.innerHTML=muted?icon('VolumeX',13):'<i></i>'}
  title.textContent=soundTitle(c);
  dur.textContent=muted?'静音':(clipSize(c)>60*SOUND_RATE?stamp(sampleSeconds(clipSize(c))):soundTime(clipSize(c))+'s')+(c.gain!==1?' · '+Math.round(c.gain*100)+'%':'');
  placeFades(el,c,a,b,pixels);
  paintClip(el,c,a,b,tone,selected,geom);
 }
 for(const el of live.values())el.remove();
 if(dragSound||revealSoundId){
  const node=audioLane.querySelector(dragSound?'.moving':'.selected');
  revealSoundId=null;
  if(node?._geom){
   const {top,h}=node._geom;
   if(top+h>audioLane.scrollTop+wh)audioLane.scrollTop=top+h-wh;
   else if(top<audioLane.scrollTop)audioLane.scrollTop=top
  }
 }
 paintSoundSelection()
}
function paintSoundSelection(){
 const r=soundRange,bar=$('#audioRangeBar');
 if(!r&&bar.hidden&&!tracks.classList.contains('selectingAudio'))return;
 const width=tracks.clientWidth,ids=new Set(r?.ids||[]);
 const start=r?fraction(sampleSeconds(r.a)):0,end=r?fraction(sampleSeconds(r.b)):0;
 const visible=!!r&&end>0&&start<1&&end>start;
 bar.hidden=!visible||liveRange||!!dragSound;
 tracks.classList.toggle('selectingAudio',visible);
 for(const el of audioLane.children){
  const box=el.querySelector('.audioHighlight');
  const {left,w}=el._geom;
  const a=Math.max(0,width*start-left),b=Math.min(w,width*end-left);
  box.hidden=!visible||b<=a||!ids.has(el.dataset.sound);
  if(!box.hidden){box.style.left=a+'px';box.style.width=b-a+'px'}
 }
 if(bar.hidden)return;
 $('#rangeDuration').textContent=soundTime(r.b-r.a)+' s';
 const x=(clamp(start,0,1)+clamp(end,0,1))*tracks.clientWidth/2;
 bar.style.left=clamp(x-bar.offsetWidth/2,1,tracks.clientWidth-bar.offsetWidth-1)+'px';
 bar.style.top=Math.min(tracks.clientHeight-bar.offsetHeight-2,axis.offsetHeight+5)+'px'
}

function soundTip(x,text,anchor=audioLane){
 let tip=$('#soundHint');
 if(!tip){tip=document.createElement('div');tip.id='soundHint';document.body.append(tip)}
 tip.textContent=text;
 tip.style.top=Math.max(2,anchor.getBoundingClientRect().top-37)+'px';
 tip.style.left=clamp(x+tip.offsetWidth+20>innerWidth?x-tip.offsetWidth-12:x+12,4,innerWidth-tip.offsetWidth-4)+'px'
}
function sampleAtPointer(x,free=false){
 const time=atClient(x);
 if(free)return clamp(samplesFromTime(time),0,buffer.length);
 let sample=clamp(samplesAt(Math.round(time*fps())),0,buffer.length);
 if(!snap)return sample;
 let distance=7.1;
 for(const n of [0,buffer.length,...soundClips().flatMap(c=>[c.at,clipEnd(c)]),...shots().map(s=>samplesAt(s.start)),...P.actions.map(m=>samplesAt(m.frame)),...visibleRecommendations.map(samplesAt)]){
  const d=Math.abs(sampleSeconds(n)-time)*tracks.clientWidth/zoomSec;
  if(d<distance){sample=n;distance=d}
 }
 return sample
}
function gestureDraft(c,mode,delta,off){
 const total=soundBank.get(c.asset).pcm.length,minimum=Math.min(samplesAt(1),clipSize(c));
 if(mode==='in')return withFade(c,'fadeIn',fadeSize(c,'fadeIn')+delta);
 if(mode==='out')return withFade(c,'fadeOut',fadeSize(c,'fadeOut')-delta);
 delta=snapAudioDelta(c,mode,delta,off);
 if(mode==='left'){
  delta=clamp(delta,-Math.min(c.at,c.from),clipSize(c)-minimum);
  return fitFades({...c,from:c.from+delta,at:c.at+delta},'fadeOut')
 }
 if(mode==='right')return fitFades({...c,to:clamp(c.to+delta,c.from+minimum,total)});
 return {...c,at:clamp(c.at+delta,0,SOUND_LIMIT-clipSize(c))}
}
function gestureLabel(c,mode){
 if(mode==='in'||mode==='out')return (mode==='in'?'淡入　':'淡出　')+sampleSeconds(fadeSize(c,mode==='in'?'fadeIn':'fadeOut')).toFixed(2)+' 秒';
 return (mode==='move'?'位置　'+stamp(sampleSeconds(c.at)):'原音　'+soundTime(c.from)+' – '+soundTime(c.to)+' 秒')+'　·　时长 '+soundDuration(clipSize(c))
}
// A cut line crossing the waveform should drag the picture edit, unless
// an audio handle or an explicit audio selection has priority.
function cutOnWave(e){
 if(!P||busy||activeDrag||audioSelection||e.ctrlKey||e.metaKey||e.shiftKey||
    e.target.closest('[data-trim],[data-fade],button,.audioHighlight'))return null;
 const time=atClient(e.clientX),i=at(frameAt(time));
 let nearest=null,dist=3.5;
 for(const k of [i,i+1]){
  if(!k||!shots()[k])continue;
  const dx=Math.abs(ftime(shots()[k].start)-time)*tracks.clientWidth/zoomSec;
  if(dx<dist){nearest=k;dist=dx}
 }
 return nearest?$('#edges [data-cut="'+nearest+'"]'):null
}
let waveCutHover=null;
function paintWaveCutHover(next){
 if(next===waveCutHover)return;
 waveCutHover?.classList.remove('lineHover');next?.classList.add('lineHover');
 audioLane.classList.toggle('atCut',!!next);waveCutHover=next
}
audioLane.addEventListener('pointermove',e=>paintWaveCutHover(cutOnWave(e)));
audioLane.addEventListener('pointerleave',()=>paintWaveCutHover(null));
audioLane.onpointerdown=e=>{
 if(e.button!==0||e.shiftKey)return;
 const line=cutOnWave(e);
 if(line){e.stopPropagation();paintWaveCutHover(null);return grabCut(e,line)}
 const c=clipFromElement(e.target);
 if(!c){selectSound(null);return}
 e.stopPropagation();
 if(busy||activeDrag||e.target.closest('button'))return;
 pause();stopLoop();selectSound(c.id);closePop();
 const mode=e.target.closest('[data-trim]')?.dataset.trim||e.target.closest('[data-fade]')?.dataset.fade||(e.ctrlKey||e.metaKey?'range':'move');
 const x=e.clientX,y=e.clientY,o=offset,start=clamp(sampleAtPointer(x,e.altKey),c.at,clipEnd(c));
 const before={rangeIn,rangeOut,soundRange},row=rowOfSound(c.id);
 const extendedEnd=mode==='right'?Math.max(buffer.duration,sampleSeconds(c.at+soundBank.get(c.asset).pcm.length-c.from)):buffer.duration;
 const ids=row.map(s=>s.id);
 const cancel=key=>{
  if(key.key==='Escape'&&audioLane.hasPointerCapture(e.pointerId)){
   key.preventDefault();audioLane.releasePointerCapture(e.pointerId)
  }
 };
 window.addEventListener('keydown',cancel);
 edgeDrag(e,(m,scrolled)=>{
  if(mode==='range'){
   const position=clamp(sampleAtPointer(m.clientX,m.altKey),row[0].at,clipEnd(row.at(-1)));
   const a=Math.min(position,start),b=Math.max(position,start);
   if(a===b)return;
   liveRange=true;
   soundRange={id:c.id,ids,a,b};
   rangeIn=clamp(frameOfSample(a),0,last()-1);rangeOut=clamp(frameOfSample(b),rangeIn+1,last());
   if(scrolled)renderTimeline();else{paintSoundSelection();drawRegion()}
   soundTip(m.clientX,stamp(sampleSeconds(a))+'  →  '+stamp(sampleSeconds(b))+'　·　'+soundDuration(b-a));
   return
  }
  const delta=samplesFromTime(offset-o+(m.clientX-x)/tracks.clientWidth*zoomSec);
  dragSound=gestureDraft(c,mode,delta,m.altKey);
  if(mode==='move'&&Math.abs(m.clientY-y)>20){
   const rowHeight=(audioLane.firstElementChild?.offsetHeight||46)+2;
   const target=Math.floor((m.clientY-audioLane.getBoundingClientRect().top+audioLane.scrollTop)/rowHeight);
   dragSound.lane=clamp(target,0,1+Math.max(0,...soundClips().map(v=>v.lane||0)))
  }
  if(scrolled)renderTimeline();
  else if(mode==='in'||mode==='out'){
   const node=audioLane.querySelector('.selected'),g=node?._geom;
   if(g){
    node._visualKey=null;node.classList.add('moving');
    placeFades(node,dragSound,g.a,g.b,g.w);
    paintClip(node,dragSound,g.a,g.b,g.tone,true,g)
   }
  }else{
   const lastMin=tracks.dataset.audioMin,layout=laneLayout();
   if(lastMin!==tracks.dataset.audioMin)renderTimeline();
   else renderAudioLane(layout,parseFloat(audioLane.style.height))
  }
  soundTip(m.clientX,gestureLabel(dragSound,mode))
 },ev=>{
  window.removeEventListener('keydown',cancel);
  const edited=dragSound,dragged=liveRange;
  liveRange=false;dragSound=null;$('#soundHint')?.remove();
  if(ev.type!=='pointerup'){
   offset=o;({rangeIn,rangeOut,soundRange}=before);renderTimeline();return
  }
  if(dragged){
   audioLastTap=null;
   position(rangeIn,false);renderTimeline();syncPicks();savePosition();return
  }
  if(edited){
   offset=boundOffset(offset);audioLastTap=null;
   const f=mode==='right'?Math.max(0,projectFrames(clipEnd(edited),fps())-1):mode==='move'||mode==='left'?frameOfSample(edited.at):frame;
   setSoundClips(soundClips().map(v=>v.id===c.id?edited:v),{select:c.id,moving:c.id,frame:f,resetRange:mode!=='in'&&mode!=='out'});
   renderTimeline();return
  }
  if((mode==='in'||mode==='out')&&audioLastTap?.id===c.id&&audioLastTap.mode===mode&&performance.now()-audioLastTap.time<420&&Math.abs(x-audioLastTap.x)<5){
   audioLastTap=null;
   updateSound(c,withFade(c,mode==='in'?'fadeIn':'fadeOut',0),'已取消'+(mode==='in'?'淡入':'淡出'));
   return
  }
  audioLastTap={id:c.id,x,mode,time:performance.now()};
  if(mode==='range'||mode==='move'){
   if(soundRange)clearAudioRange();
   seek(frameOfSample(start),false);renderProps();renderWave()
  }
 },m=>mode==='right'&&m.clientX>x?extendedEnd:buffer.duration)
};
audioLane.onkeydown=e=>{
 const c=clipFromElement(e.target);if(!c||busy||activeDrag)return;
 const side=e.target.dataset.fade;
 if(side&&['ArrowLeft','ArrowRight','Home','End','Delete','Backspace'].includes(e.key)){
  e.preventDefault();e.stopPropagation();
  const key=side==='in'?'fadeIn':'fadeOut';
  const amt=e.key==='End'?clipSize(c):e.key.startsWith('Arrow')?fadeSize(c,key)+samplesAt((e.shiftKey?5:1)*((side==='in')===(e.key==='ArrowRight')?1:-1)):0;
  updateSound(c,withFade(c,key,amt));return
 }
 if(e.key==='Enter'&&e.target.dataset.sound){e.preventDefault();e.stopPropagation();selectSound(c.id);seek(frameOfSample(c.at),false)}
};
audioLane.ondblclick=e=>e.stopPropagation();
audioLane.oncontextmenu=e=>{
 e.preventDefault();e.stopPropagation();
 if(!activeDrag&&!busy)soundMenu(audioAnchor(e),clipFromElement(e.target))
};
