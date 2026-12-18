// Audio tools act on the active project. The tab menu still starts a new project.
const audioLane=$('#audioLane');
const soundTime=t=>(t/SOUND_RATE).toFixed(3).replace(/\.?0+$/,'');
const soundDuration=n=>soundTime(n)+' 秒';
let importAt=null,dragSound=null;
function reportImported(clips,errors){
 if(errors.length)toast('已导入 '+clips.length+' 段，未读入 '+errors.length+' 个文件 · '+errors.slice(0,2).join('、'));
 else toast(clips.length===1?'已添加音频':'已添加 '+clips.length+' 段音频')
}
function pickAudio(at=null){
 if(busy||activeDrag||!current)return;
 importAt=at;$('#audioAdd').click()
}
on('#appendAudio',e=>pickAudio(e.shiftKey?samplesAt(frame):null));
$('#audioAdd').onchange=e=>{
 const files=Array.from(e.target.files),at=importAt;
 importAt=null;e.target.value='';if(files.length)addMusic(files,at)
};
function addMusic(input,at=null){
 const files=Array.from(input?.name?[input]:input||[]);if(!files.length)return;
 return projectTask('正在添加音频…',async()=>{
  const {clips,bank,errors}=await readSoundFiles(files);
  const start=at??audioEnd(soundClips());
  const added=clips.map(c=>({...c,at:c.at+start}));
  if(setSoundClips([...soundClips(),...added],{
   bank:new Map([...soundBank,...bank]),select:added[0].id,frame:frameOfSample(start),fit:at==null,work:true,resetRange:true
  }))reportImported(added,errors)
 })
}
// Keep overlay tracks in their original rows when the main song is sliced.
// Existing clips claim their lanes before a new or newly moved clip is placed.
function soundRows(list,active=null){
 const sorted=byTime(list),lanes=new Map(),placement=new Map();
 const firstPass=sorted.filter(c=>c.id!==active&&Number.isSafeInteger(c.lane)&&c.lane>=0);
 const rest=sorted.filter(c=>c.id===active||!Number.isSafeInteger(c.lane)||c.lane<0);
 for(const c of firstPass.concat(rest)){
  const free=i=>!lanes.get(i)?.some(v=>clipEnd(v)>c.at&&v.at<clipEnd(c));
  let lane=Number.isSafeInteger(c.lane)&&c.lane>=0?c.lane:0;
  if(!free(lane)){lane=0;while(!free(lane))lane++}
  if(!lanes.has(lane))lanes.set(lane,[]);
  lanes.get(lane).push(c);placement.set(c,lane)
 }
 const levels=[...lanes.keys()].sort((a,b)=>a-b);
 const clips=sorted.map(c=>({c,row:levels.indexOf(placement.get(c))}));
 return {clips,n:levels.length}
}
function placeSounds(list,active){
 return soundRows(list,active).clips.map(({c,row})=>c.lane===row?c:{...c,lane:row})
}
function audioAnchor(e){return {left:e.clientX,top:e.clientY,bottom:e.clientY}}
function clipFromElement(el){
 const key=el.closest('[data-sound]')?.dataset.sound;
 return soundClips().find(s=>s.id===key)
}
function snapAudioDelta(c,mode,delta,off){
 if(off||!snap)return delta;
 const targets=[0,samplesAt(frame),...shots().map(s=>samplesAt(s.start))];
 for(const a of soundClips())if(a.id!==c.id)targets.push(a.at,clipEnd(a));
 if(rangeIn!==null)targets.push(samplesAt(rangeIn));
 if(rangeOut!==null)targets.push(samplesAt(rangeOut));
 let dist=Math.min(SOUND_RATE*.25,8*zoomSec*SOUND_RATE/tracks.clientWidth),result=delta;
 const list=mode==='left'?[c.at]:mode==='right'?[clipEnd(c)]:[c.at,clipEnd(c)];
 for(const x of list)for(const y of targets){
  const d=Math.abs(x+delta-y);if(d<dist){dist=d;result=y-x}
 }
 return result
}

// Audio selection shares the visible I/O region. Keep exact sample endpoints
// for clip edges between frames. A range only affects one visible waveform row.
let soundRange=null;
function hideAudioRange(){
 soundRange=null;
 $('#audioRangeBar').hidden=true;
 tracks.classList.remove('selectingAudio');
 for(const el of audioLane.querySelectorAll('.audioHighlight'))el.hidden=true
}
function clearAudioRange(){
 hideAudioRange();rangeIn=rangeOut=null;stopLoop();renderTimeline()
}
function selectSound(key){
 if(key){
  if(tab==='trans'){pause();stopLoop();tab='shot';renderProps();renderStrip();display(true)}
  clearPicks();chosenAct=chosenCut=null;
  if(canvasEditing()){resetCanvasUI();renderProps();display(true)}
 }
 if(soundRange&&soundRange.id!==key)hideAudioRange();
 audioSelection=key||null;syncPicks();updateToolHint();
 for(const el of audioLane.querySelectorAll('[data-sound]')){
  const selected=el.dataset.sound===audioSelection;
  if(el.classList.contains('selected')!==selected)el._visualKey=null;
  el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',selected)
 }
}
document.addEventListener('pointerdown',e=>{
 if(!audioSelection&&!soundRange||activeDrag||busy)return;
 if(!e.target.closest('#audioLane,#audioRangeBar,#clipTools,#pop,#dlg,#song,#region,#delete,#play,#back,#forward,#loop,#zoom,#plus,#minus,#fit,#snap,#mute,#speed,#wave,#spec,#overview,#head,#waveform,#axis,#goTime,#undo,#redo'))selectSound(null)
},true);
function rowOfSound(id){
 const {clips}=soundRows(soundClips());
 const row=clips.find(x=>x.c.id===id)?.row;
 return clips.filter(x=>x.row===row).map(x=>x.c)
}
function atSound(t=samplesAt(frame)){
 const c=selectedAudio();
 return c&&t>=c.at&&t<clipEnd(c)?c:soundUnder(t)
}
function rangeTarget(){
 if(!multipleRange())return;
 const a=samplesAt(rangeIn),b=samplesAt(rangeOut);
 const c=selectedAudio();
 return c&&c.at<b&&clipEnd(c)>a?c:soundUnder(a)||soundClips().find(v=>v.at<b&&clipEnd(v)>a)
}
function audioRegion(c=rangeTarget()){
 if(!c||!multipleRange())return;
 if(soundRange?.id===c.id)return soundRange;
 const row=rowOfSound(c.id);
 if(!row.length)return;
 const a=Math.max(row[0].at,samplesAt(rangeIn)),b=Math.min(clipEnd(row.at(-1)),samplesAt(rangeOut));
 if(b>a&&c.at<b&&clipEnd(c)>a)return {id:c.id,a,b,ids:row.map(v=>v.id)}
}
function revealAudioRegion(){
 hideAudioRange();
 const r=audioRegion();
 if(!r)return;
 soundRange=r;
 if(!picked.size&&!chosenAct&&!chosenCut)selectSound(r.id)
}
function splitMusic(pos=samplesAt(frame),key=null){
 const target=key?soundClips().find(s=>s.id===key):atSound(pos);
 if(!target||pos<=target.at||pos>=clipEnd(target))return toast('请把播放头放在要切开的音频片段内');
 const left=sliceSound(target,target.at,pos),right={...sliceSound(target,pos,clipEnd(target)),id:id()};
 const list=soundClips().flatMap(v=>v.id===target.id?[left,right]:[v]);
 setSoundClips(list,{select:right.id,frame:frameOfSample(pos),resetRange:true,notice:'已切开音频 · 画面切点不变'})
}
function updateSound(c,patch,notice){
 const changedClip={...c,...patch};
 const next=clipSize(changedClip)<clipSize(c)?fitFades(changedClip):changedClip;
 setSoundClips(soundClips().map(v=>v.id===c.id?next:v),{select:c.id,moving:c.id,frame:next.at===c.at?frame:frameOfSample(next.at),notice})
}
// Leave the gap in place or close it on the selected row only.
function cutSoundRange(list,r,mode){
 const {a,b}=r,ids=new Set(r.ids);
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<0||b<=a||!['gap','join'].includes(mode))throw Error('按住 Ctrl 拖选一段波形');
 const first=list.find(c=>ids.has(c.id)&&c.at<b&&clipEnd(c)>a);
 if(!first)throw Error('选段内没有音频');
 let result=[],focus=null;
 for(const c of list){
  if(!ids.has(c.id)||clipEnd(c)<=a){result.push(c);continue}
  if(c.at>=b){result.push(mode==='join'?{...c,at:c.at-(b-a)}:c);continue}
  if(c.at<a){
   const left=sliceSound(c,c.at,a);result.push(left);focus=left
  }
  if(clipEnd(c)>b){
   const right=sliceSound(c,b,clipEnd(c));
   if(c.at<a)right.id=id();
   if(mode==='join')right.at=a;
   result.push(right);focus=right
  }
 }
 return {list:byTime(result),focus,at:a}
}
function editRange(mode,r=soundRange||audioRegion(),whole=false){
 if(!r)return toast('按住 Ctrl 拖选波形，或用 I / O 标记开始和结束');
 const {list,focus,at}=cutSoundRange(soundClips(),r,mode);
 const label=mode==='gap'?'已留出静音':'已删除并接上';
 const notice=whole?'已删除音频 · Ctrl + Z 撤销':!list.length?'已保留等长静音':label+' · '+soundDuration(r.b-r.a);
 const ok=setSoundClips(list,{keepSilence:mode==='gap',resetRange:true,select:focus?.id,frame:frameOfSample(at),notice});
 if(ok&&soundRange)clearAudioRange()
}
function removeSound(c,ripple=false){
 if(!c)return;
 editRange(ripple?'join':'gap',{id:c.id,ids:rowOfSound(c.id).map(v=>v.id),a:c.at,b:clipEnd(c)},true)
}
function soundMenu(anchor,c){
 if(!c)return;
 pause();selectSound(c.id);
 menu(anchor,[
  [c.muted?'Volume2':'VolumeX',c.muted?'取消静音':'静音',()=>updateSound(c,{muted:!c.muted})],
  ['Trash2','删除音频',()=>removeSound(c),soundRange?'':'Delete']
 ],true)
}
on('#silenceRange',()=>editRange('gap'));
on('#rippleRange',()=>editRange('join'));
on('#clearSoundRange',clearAudioRange);
for(const type of ['pointerdown','dblclick','contextmenu'])$('#audioRangeBar').addEventListener(type,e=>e.stopPropagation());
