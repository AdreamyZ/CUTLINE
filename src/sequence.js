// Clip times are integer samples at the decoding rate, independent of video FPS.
// Only the edit decisions enter undo history. Original audio is immutable and shared.
const SOUND_RATE=48000,SOUND_LIMIT=0x7fffffff;
let soundBank=new Map(),audioSelection=null;
const savedSoundIds=new Map();
const samplesPerFrame=p=>SOUND_RATE/p.fps;
const samplesAt=f=>Math.round(f*samplesPerFrame(P));
const samplesFromTime=t=>Math.round(t*SOUND_RATE);
const sampleSeconds=v=>v/SOUND_RATE;
const frameOfSample=n=>Math.round(n/samplesPerFrame(P));
const soundClips=()=>visibleSounds(P.sequence);
const clipSize=c=>c.to-c.from,clipEnd=c=>c.at+clipSize(c);
const audioEnd=list=>list.reduce((end,c)=>Math.max(end,clipEnd(c)),0);
const byTime=list=>list.slice().sort((a,b)=>a.at-b.at);
const sourceKeys=p=>[...new Set(p.sequence.clips.map(c=>c.asset))].sort();
const soundSignature=p=>JSON.stringify(sourceKeys(p));
const soundTitle=c=>c.label||c.name;
const soundAudible=c=>!c.muted&&c.gain>0;
const soundUnder=t=>soundClips().findLast(c=>t>=c.at&&t<clipEnd(c));
const selectedAudio=()=>soundClips().find(c=>c.id===audioSelection);
const newSequence=(clips=[],pictureEnd=0,blockFrames=90)=>({rate:SOUND_RATE,clips,pictureEnd,blockFrames});
function newSound(asset,file,at=0){
 return {id:id(),asset,name:file.name,at,from:0,to:file.pcm.length,gain:1,muted:false,fadeIn:0,fadeOut:0}
}
// Fade lengths are sample counts. A cut inside a fade keeps the exact slope
// on both sides. The skip values are only needed on sliced envelopes.
const fadeSize=(c,edge)=>Math.min(clipSize(c),Math.max(0,(c[edge]||0)-(c[edge+'Skip']||0)));
const hasFades=c=>!!(c.fadeIn||c.fadeOut);
// u is measured from the silent outer edge toward the clip interior.
// A quarter sine is steepest at silence and tangent to full gain. Mirroring
// this same function at the right edge gives the complementary cosine fade.
const fadeGain=u=>Math.sin(u*Math.PI/2);
function clipLevel(c,x){
 if(c.fadeIn&&x<c.fadeIn-(c.fadeInSkip||0))return c.gain*fadeGain((x+(c.fadeInSkip||0))/c.fadeIn);
 if(c.fadeOut&&clipSize(c)-x<c.fadeOut-(c.fadeOutSkip||0))return c.gain*fadeGain((clipSize(c)-x+(c.fadeOutSkip||0))/c.fadeOut);
 return c.gain
}
function fadePoints(c){
 const n=clipSize(c);
 return [...new Set([0,fadeSize(c,'fadeIn'),n-fadeSize(c,'fadeOut'),n])]
}
function scheduleLevel(param,c,start,time,speed=1){
 param.value=clipLevel(c,start);
 if(!hasFades(c))return;
 let a=start;
 for(const b of fadePoints(c)){
  if(b<=a)continue;
  if(clipLevel(c,a)!==clipLevel(c,b)){
   const count=Math.min(1024,b-a),curve=new Float32Array(count+1);
   for(let i=0;i<=count;i++)curve[i]=clipLevel(c,a+(b-a)*i/count);
   const t=time+sampleSeconds(a-start)/speed,end=time+sampleSeconds(b-start)/speed;
   param.setValueCurveAtTime(curve,t,end-t)
  }
  a=b
 }
}
function withFade(c,edge,samples){
 const next={...c},other=edge==='fadeIn'?'fadeOut':'fadeIn';
 next[edge]=clamp(Math.round(samples),0,clipSize(c)-fadeSize(c,other));
 next[edge+'Skip']=0;
 return next
}
function fitFades(c,keep='fadeIn'){
 const other=keep==='fadeIn'?'fadeOut':'fadeIn',size=clipSize(c);
 const next={...c};
 for(const key of [keep,other]){
  const max=size-(key===keep?0:fadeSize(next,keep));
  if((next[key]||0)-(next[key+'Skip']||0)>max){
   next[key]=max;
   delete next[key+'Skip']
  }
 }
 return next
}
function sliceSound(c,a,b){
 // a and b are positions on the project timeline, b is exclusive.
 if(a<c.at||b>clipEnd(c)||b<=a)throw Error('无效的音频选段');
 const next={...c,at:a,from:c.from+a-c.at,to:c.from+b-c.at};
 for(const [key,delta] of [['fadeIn',a-c.at],['fadeOut',clipEnd(c)-b]]){
  if(!delta||!next[key])continue;
  const skip=(next[key+'Skip']||0)+delta;
  if(skip>=next[key]){next[key]=0;delete next[key+'Skip']}
  else next[key+'Skip']=skip
 }
 return next
}
function validateFades(c,valid){
 for(const key of ['fadeIn','fadeOut']){
  if(c[key]===undefined)c[key]=0;
  const skip=c[key+'Skip']??0;
  if(!valid(c[key])||!valid(skip)||skip>c[key])throw Error('音频淡入淡出数据无效')
 }
 if(fadeSize(c,'fadeIn')+fadeSize(c,'fadeOut')>clipSize(c))throw Error('淡入淡出超过片段长度')
}
function audioForStorage(p=P,bank=soundBank){
 const out=Object.create(null);
 for(const key of sourceKeys(p)){
  const bytes=bank.get(key)?.bytes;
  if(!(bytes instanceof Uint8Array)||!bytes.length)throw Error('找不到音频原件，请先恢复素材');
  out[key]=bytes
 }
 return out
}
function copySoundBank(p,bank=soundBank){
 return new Map(sourceKeys(p).map(k=>[k,{...bank.get(k)}]))
}
// Keep removed material for undo, but release large buffers after the edit
// falls out of history or an abandoned redo branch is replaced.
function releaseUnusedSound(){
 if(!soundBank.size)return;
 const keep=new Set(sourceKeys(P));
 if(keep.size===soundBank.size)return;
 for(const state of [...undoStack,...redoStack])for(const key of state.soundIds)keep.add(key);
 for(const key of soundBank.keys())if(!keep.has(key))soundBank.delete(key)
}
function validSoundId(k){
 return typeof k==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k)
}
function checkSequence(p,bank){
 const q=p.sequence,valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=SOUND_LIMIT;
 if(!q||q.rate!==SOUND_RATE||!Array.isArray(q.clips)||!validProjectRate(p.fps)||!valid(q.pictureEnd)||!valid(q.silenceEnd??0)||!valid(q.blockFrames)||!q.blockFrames||
    (q.durationSamples!==undefined&&(!valid(q.durationSamples)||!q.durationSamples)))throw Error('分镜时间线格式无效');
 const ids=new Set();
 for(const c of q.clips){
  if(!c||!validSoundId(c.id)||ids.has(c.id)||!validSoundId(c.asset)||typeof c.name!=='string'||c.label!=null&&(typeof c.label!=='string'||c.label.length>80)||!valid(c.at)||!valid(c.from)||!valid(c.to)||c.to<=c.from||
    !Number.isFinite(c.gain)||c.gain<0||c.gain>2||typeof c.muted!=='boolean')throw Error('音频片段的时间或音量无效');
  validateFades(c,valid);ids.add(c.id);
  const file=bank.get(c.asset);
  if(!file?.pcm||c.to>file.pcm.length||!valid(clipEnd(c)))throw Error('音频原件缺失或裁切超出范围 · '+c.name)
 }
 const length=q.durationSamples??Math.max(q.silenceEnd||0,Math.round(q.pictureEnd*samplesPerFrame(p)),audioEnd(q.clips));
 if(!length||!valid(length))throw Error('请检查工程时长和音频开始时间');
 return length
}
async function decodeSource(file,update=()=>{}){
 if(file.pcm&&file.features)return file;
 if(!(file.bytes instanceof Uint8Array)||!file.bytes.length)throw Error('空的音频文件');
 update(0);
 const pcm=await new OfflineAudioContext(2,1,SOUND_RATE).decodeAudioData(file.bytes.slice().buffer);
 if(!pcm.length||pcm.sampleRate!==SOUND_RATE)throw Error('无法读取音频');
 const features=await analyzeMusic(pcm,update);
 file.pcm=pcm;file.features=features;
 return file
}
async function decodeSoundDocument(doc){
 const p=doc.project,loading=$('#loading span'),progress=$('#loading progress');
 if(p.silentSamples!=null){
  if(!validQuietLength(p.silentSamples)||p.sequence?.clips?.length)throw Error('静音轨时长无效');
  p.sequence={...newSequence([],0,Math.round(p.fps*3)),silenceEnd:p.silentSamples*(SOUND_RATE/QUIET_RATE)};
  delete p.silentSamples
 }
 if(!doc.bank){
  const raw=doc.audio;
  if(!p.sequence){
   if(!(raw instanceof Uint8Array)||!raw.length)throw Error('旧工程中找不到原始音频');
   loading.textContent='正在载入工程音频…';
   const k=id(),item=await decodeSource({bytes:raw,name:[p.artist,p.title].filter(Boolean).join(' - ')||'原音乐'},v=>progress.value=v);
   doc.bank=new Map([[k,item]]);p.sequence=newSequence([newSound(k,item)],0,Math.round(p.fps*3))
  }else{
   if(!Array.isArray(p.sequence.clips)||!p.sequence.clips.every(c=>c&&validSoundId(c.asset)))throw Error('工程的音频清单不完整');
   doc.bank=new Map();
   for(const c of p.sequence.clips)if(!doc.bank.has(c.asset)){
    if(!raw||!Object.hasOwn(raw,c.asset))throw Error('缺少音频原件 · '+c.name);
    doc.bank.set(c.asset,{bytes:raw[c.asset],name:c.name})
   }
  }
 }
 let n=0;
 for(const item of doc.bank.values()){
  n++;if(item.pcm&&item.features)continue;
  loading.textContent='解码并分析音频 '+n+' / '+doc.bank.size+'　'+item.name;
  try{await decodeSource(item,v=>progress.value=(n-1+v)/doc.bank.size)}
  catch{throw Error('无法解码音频 · '+item.name)}
 }
 Object.assign(doc,compileSound(p,doc.bank));
 p.sequence.clips=placeSounds(p.sequence.clips)
}
function acceptAudioFile(f){
 return f&&(/^audio\//.test(f.type)||/\.(wav|wave|mp3|mp2|m4a|ogg|oga|opus|aac|flac|weba|aif|aiff|wma)$/i.test(f.name))
}
async function readSoundFiles(files){
 const bank=new Map(),clips=[],errors=[];let at=0;
 for(const [n,f] of files.entries()){
  $('#loading span').textContent='读取音频 '+(n+1)+' / '+files.length+'　'+f.name;
  try{
   const asset=id(),item=await decodeSource({bytes:new Uint8Array(await f.arrayBuffer()),name:f.name},v=>$('#loading progress').value=(n+v)/files.length);
   bank.set(asset,item);const c=newSound(asset,item,at);clips.push(c);at=clipEnd(c)
  }catch{errors.push(f.name)}
 }
 if(!clips.length)throw Error('浏览器无法读取所选音频。请检查文件，或使用 WAV、MP3 等格式。');
 return {bank,clips,errors}
}
// Reuse the original analysis. Shift and crop it at sample boundaries when placing clips.
// The waveform and spectrum show the strongest audible track at an overlap.
function compileSound(p,bank){
 const length=checkSequence(p,bank),all=visibleSounds(p.sequence);
 const audible=byTime(all.filter(soundAudible)),duration=length/SOUND_RATE;
 if(audible.length===1){
  const c=audible[0],asset=bank.get(c.asset);
  if(!c.from&&!c.at&&c.to===length&&length===asset.pcm.length&&c.gain===1&&!hasFades(c)){
   return {buffer:asset.pcm,analysis:asset.features}
  }
 }
 const channels=audible.reduce((n,c)=>Math.max(n,Math.min(2,bank.get(c.asset).pcm.numberOfChannels)),1);
 const buffer={length,duration,sampleRate:SOUND_RATE,numberOfChannels:channels};
 const bands=72,peakRate=200,specRate=100;
 const peaks=new Float32Array(audible.length?Math.ceil(duration*peakRate):0);
 const spec=new Uint8Array(audible.length?Math.ceil(duration*specRate)*bands:0);
 const beats=[],candidates=[],tempos=new Set();
 for(const c of audible){
  const f=bank.get(c.asset).features,t0=sampleSeconds(c.at),t1=sampleSeconds(clipEnd(c)),delta=sampleSeconds(c.at-c.from);
  tempos.add(f.bpm);
  for(let j=Math.floor(t0*peakRate),end=Math.ceil(t1*peakRate);j<end;j++){
   const src=Math.floor((Math.max(j/peakRate,t0)-delta)*f.peakRate+1e-7);
   const gain=clipLevel(c,clamp((j+.5)*SOUND_RATE/peakRate-c.at,0,clipSize(c)));
   peaks[j]=Math.max(peaks[j],Math.min(1,(f.peaks[src]||0)*gain))
  }
  for(let j=Math.floor(t0*specRate),end=Math.ceil(t1*specRate);j<end;j++){
   const src=Math.floor((Math.max(j/specRate,t0)-delta)*f.specRate+1e-7)*bands;
   const d=j*bands,gain=clipLevel(c,clamp((j+.5)*SOUND_RATE/specRate-c.at,0,clipSize(c)));
   for(let b=0;b<bands;b++)spec[d+b]=Math.max(spec[d+b],Math.min(255,Math.round((f.spec[src+b]||0)*gain)))
  }
  for(const t of f.beats)if(t+delta>=t0&&t+delta<t1)beats.push(t+delta);
  for(const v of f.candidates){
   const time=v.time+delta;
   if(time>t0+.01&&time<t1-.01)candidates.push({...v,time})
  }
  if(t0>.01&&t0<duration-.01)candidates.push({time:t0,score:.97,reason:'音频片段开始 · '+soundTitle(c)})
 }
 beats.sort((a,b)=>a-b);candidates.sort((a,b)=>a.time-b.time||b.score-a.score);
 return {buffer,analysis:{peaks,peakRate,bands,specRate,spec,beats,bpm:tempos.size===1?[...tempos][0]:0,candidates:candidates.filter((v,i,a)=>!i||Math.abs(v.time-a[i-1].time)>.001)}}
}

// Normal playback schedules the originals directly. Only materialize PCM when a
// caller explicitly needs samples (a loop, a scrub preview, or a rendered range).
function sequencePCM(start=0,end=buffer.length){
 start=clamp(Math.round(start),0,buffer.length-1);end=clamp(Math.round(end),start+1,buffer.length);
 if(!start&&end===buffer.length&&buffer instanceof AudioBuffer)return buffer;
 const result=new AudioBuffer({length:end-start,sampleRate:SOUND_RATE,numberOfChannels:buffer.numberOfChannels});
 for(let channel=0;channel<result.numberOfChannels;channel++){
  let occupied=0;
  const out=result.getChannelData(channel);
  for(const c of byTime(soundClips())){
   if(!soundAudible(c))continue;
   const a=Math.max(start,c.at),b=Math.min(end,clipEnd(c));if(b<=a)continue;
   const pcm=soundBank.get(c.asset).pcm;
   const src=pcm.getChannelData(Math.min(channel,pcm.numberOfChannels-1)),k=c.from+(a-c.at),off=a-start;
   if(c.gain===1&&!hasFades(c)&&occupied<=off)out.set(src.subarray(k,k+b-a),off);
   else if(!hasFades(c))for(let j=0;j<b-a;j++)out[off+j]+=src[k+j]*c.gain;
   else for(let j=0;j<b-a;j++)out[off+j]+=src[k+j]*clipLevel(c,a-c.at+j);
   occupied=Math.max(occupied,b-start)
  }
 }
 return result
}

// Open audio on the first sound gesture. A silent project needs no device.
function audioOutput(){
 if(!ctx||ctx.state==='closed'){
  ctx=new AudioContext({latencyHint:'interactive'});
  gain=ctx.createGain();gain.gain.value=volume;gain.connect(ctx.destination)
 }
 if(ctx.state!=='running')ctx.resume().catch(()=>{});
 return ctx
}
function prepareSound(){
 try{audioOutput()}catch{}
}
for(const input of [$('#audioIn'),$('#audioAdd')])input.addEventListener('change',()=>{if(input.files?.length)prepareSound()});

function playSoundTimeline(start,when,speed,loopFrames){
 const nodes=[];
 function schedule(pcm,delay,volume,from,to,repeat,clip){
  const node=ctx.createBufferSource(),level=ctx.createGain();
  node.buffer=pcm;node.playbackRate.value=speed;level.gain.value=volume;
  node.connect(level);level.connect(gain);
  nodes.push({node,level});
  const time=when+sampleSeconds(delay)/speed;
  if(clip)scheduleLevel(level.gain,clip,from-clip.from,time,speed);
  if(repeat){node.loop=true;node.start(time,sampleSeconds(from))}
  else{node.start(time,sampleSeconds(from));node.stop(time+sampleSeconds(to-from)/speed)}
 }
 if(loopFrames){
  const a=samplesAt(loopFrames[0]),b=Math.min(buffer.length,samplesAt(loopFrames[1]));
  schedule(sequencePCM(a,b),0,1,clamp(start-a,0,b-a-1),b-a,true)
 }else for(const c of soundClips()){
  if(!soundAudible(c)||clipEnd(c)<=start)continue;
  const from=c.from+Math.max(0,start-c.at);
  schedule(soundBank.get(c.asset).pcm,Math.max(0,c.at-start),c.gain,from,c.to,false,c)
 }
 return {
  stop(){for(const x of nodes)try{x.node.stop()}catch{}},
  disconnect(){for(const x of nodes){x.node.disconnect();x.level.disconnect()}}
 }
}
function useSound(compiled){
 buffer=compiled.buffer;analysis=compiled.analysis;overviewCache=null;
 if(current)current.duration=buffer.duration;
 $('#total').textContent=stamp(buffer.duration);
 const selected=selectedAudio();if(!selected)audioSelection=null;
 zoomSec=clamp(zoomSec,minZoom(),buffer.duration);offset=boundOffset(offset)
}
function retimeView(oldFrames,oldZoom,focus,whole){
 const cap=last();frame=clamp(focus,0,cap-1);
 const wasFit=oldZoom>=oldFrames/fps()-1/fps()-.00001;
 if(whole||wasFit){zoomSec=buffer.duration;offset=0}
 else{
  zoomSec=clamp(oldZoom,minZoom(),buffer.duration);
  offset=boundOffset(offset);
  if(sec()<offset||sec()>=offset+zoomSec)offset=boundOffset(sec()-zoomSec*.28)
 }
 if(rangeIn!==null&&rangeIn>=cap)rangeIn=rangeOut=null;
 if(rangeOut!==null)rangeOut=Math.min(rangeOut,cap);
 if(rangeOut!==null&&rangeOut<=(rangeIn||0))rangeIn=rangeOut=null
}
function emptyTail(s,p=P){
 return !!s&&s.mode!=='black'&&!hasPicture(s)&&!s.art?.layers.length&&!s.refs.length&&!s.name&&!s.desc&&!s.caption&&!s.group&&s.transition.type==='cut'&&!s.transition.note&&s.scale==='未设置'&&s.motion==='未设置'&&!p.actions.some(a=>a.frame>=s.start)
}
function isPadding(s,p=P){
 return s?.audioTail===true&&emptyTail(s,p)
}
// Keep original media and clip bounds outside a manually shortened project.
// Editing a fade or mute must not discard the hidden ending. Trimming the
// actual clip, on the other hand, is an explicit change of its source bounds.
function visibleSounds(q){
 const cap=q.durationSamples;
 if(!cap)return q.clips;
 const shown=[];
 for(const c of q.clips){
  if(c.at>=cap)continue;
  shown.push(clipEnd(c)<=cap?c:fitFades({...c,to:c.from+cap-c.at},'fadeOut'))
 }
 return shown
}
function restoreHiddenEnds(raw,shown,ordered,cap){
 const previous=new Map(shown.map(c=>[c.id,c])),original=new Map(raw.map(c=>[c.id,c]));
 const result=ordered.map(c=>{
  const old=previous.get(c.id),full=original.get(c.id);
  if(!old||old===full||c.at!==old.at||c.from!==old.from||c.to!==old.to)return c;
  const edited=['fadeIn','fadeOut','fadeInSkip','fadeOutSkip'].some(k=>c[k]!==old[k]);
  return edited?{...c,to:full.to}:{...full,muted:c.muted,gain:c.gain,lane:c.lane}
 });
 return placeSounds(result.concat(raw.filter(c=>c.at>=cap)))
}
function planAudioChange(list,opts={}){
 const before=soundClips(),ordered=placeSounds(list,opts.moving);
 const timingSame=ordered.length===before.length&&ordered.every((c,i)=>{
  const old=before[i];return c.asset===old.asset&&c.from===old.from&&c.to===old.to&&c.at===old.at&&c.muted===old.muted
 });
 const q={...P.sequence,clips:ordered};
 const p={...P,sequence:q,ignored:timingSame?P.ignored:[]};
 const end=audioEnd(ordered);
 if(q.durationSamples){
  // Appending after an intentional cut starts at that cut, never on top of the hidden tail.
  if(end>q.durationSamples)q.durationSamples=end;
  else q.clips=restoreHiddenEnds(P.sequence.clips,before,ordered,q.durationSamples);
  return p
 }
 // With no explicit endpoint, follow the music until shortening would remove
 // a shot or an action. Extending the timeline always extends the last shot.
 if(!ordered.length||opts.keepSilence&&end<buffer.length){
  q.silenceEnd=Math.max(q.silenceEnd||0,buffer.length)
 }
 if(end===audioEnd(before))return p;
 const next=Math.max(end,q.silenceEnd||0,Math.round(q.pictureEnd*samplesPerFrame(p)));
 if(next<buffer.length&&(!emptyTail(P.shots.at(-1))||projectFrames(next,p.fps)<minimumTrackFrames(p))){
  q.silenceEnd=buffer.length
 }
 return p
}
function applySequence(p,bank,options={}){
 // Build everything first. A failed load or an invalid interval can't damage the current edit.
 const result=compileSound(p,bank);
 if(p.shots.at(-1).start>=projectFrames(result.buffer.length,p.fps))throw Error('镜头结束时间不正确');
 const before=last(),z=zoomSec,focusFrame=options.frame??frame;
 pause();stopLoop();closePop();hidePointLabel();
 if(scrubSource)try{scrubSource.stop()}catch{}
 resetCanvasUI();clearPicks();chosenAct=chosenCut=null;
 record();P=p;soundBank=bank;releaseUnusedSound();audioSelection=options.select||null;
 revealSoundId=audioSelection;
 useSound(result);retimeView(before,z,focusFrame,options.fit);
 if(options.resetRange)rangeIn=rangeOut=null;
 hideAudioRange();
 index=at(frame);
 if(options.shot){tab='shot';inspectStill=shot()}else inspectStill=null;
 const prior=view;
 if(prior==='board'&&options.work)setView('work');
 changed();if(options.shot&&view==='work')locateScript();
 if(options.notice)toast(options.notice);
}
function setSoundClips(list,opts={}){
 const key=opts.bank||soundBank;
 if(!opts.bank&&JSON.stringify(byTime(list))===JSON.stringify(soundClips()))return true;
 try{applySequence(planAudioChange(list,opts),key,opts);return true}
 catch(e){toast(e.message);return false}
}
