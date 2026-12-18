// One endpoint controls the final shot in both silent and music projects.
// Dragging previews frame positions without changing the project or mixing audio.
// Commit once on pointerup so that one Undo restores the whole edit.
const endGrip=$('#projectEnd'),durationField=$('#durationInput'),totalTime=$('#total');
let durationPreview=null;
const displayEnd=i=>i===shots().length-1?sampleSeconds(durationPreview??buffer.length):ftime(endAt(i));
const minimumDuration=()=>Math.min(buffer.length,samplesAt(minimumTrackFrames(P)));
function renderProjectEnd(){
 const n=durationPreview??buffer.length,x=fraction(sampleSeconds(n)),editing=durationPreview!==null;
 const show=x>0&&x<=1.00001;
 endGrip.hidden=!show&&!editing;
 tracks.classList.toggle('timing',editing);
 if(show||editing){
  tracks.style.setProperty('--project-end',clamp(x*100,0,100)+'%');
  endGrip.setAttribute('aria-valuemin',soundTime(minimumDuration()));
  endGrip.setAttribute('aria-valuemax',soundTime(SOUND_LIMIT));
  endGrip.setAttribute('aria-valuenow',soundTime(n));
  endGrip.setAttribute('aria-valuetext',soundDuration(n))
 }
 const stampText=stamp(sampleSeconds(n));
 if(totalTime.textContent!==stampText)totalTime.textContent=stampText;
 totalTime.setAttribute('aria-label','项目时长 '+stampText+'，点击修改');
 if(index===shots().length-1){
  const timing=$('.shotTiming');
  if(timing){
   const range=stamp(ftime(shot().start))+' – '+stampText,value=curDur(index).toFixed(2)+' 秒';
   if(timing.lastElementChild.textContent!==value)timing.lastElementChild.textContent=value;
   if(timing.querySelector('.shotRange').textContent!==range){
    timing.querySelector('.shotRange').textContent=range;
    timing.title=code(index)+'　'+range
   }
  }
 }
}
function setProjectDuration(n,atEnd=false){
 if(!Number.isSafeInteger(n)||n<=0||n>SOUND_LIMIT)throw Error('请输入有效时长，如 90 或 01:30');
 if(n===buffer.length)return;
 if(n<minimumDuration())throw Error('保留最后一镜和动作点，最短为 '+quietClock(Math.ceil(minimumDuration()/48)*12));
 const p={...P,sequence:{...P.sequence,durationSamples:n,pictureEnd:0,silenceEnd:0}};
 const wasFit=zoomSec>=buffer.duration-.00001;
 applySequence(p,soundBank,{select:audioSelection});
 if(atEnd&&!wasFit){
  offset=boundOffset(buffer.duration-zoomSec);renderTimeline();savePosition()
 }
}
function editDuration(){
 if(busy||activeDrag||!buffer||!durationField.hidden)return;
 pause();closePop();
 const initial=quietClock(buffer.length*QUIET_RATE/SOUND_RATE),owner=current;
 let finished=false;
 function finish(commit){
  if(finished)return;
  const value=durationField.value.trim();
  if(commit&&value!==initial&&current===owner){
   try{setProjectDuration(parseQuiet(value)*(SOUND_RATE/QUIET_RATE))}
   catch(e){
    toast(e.message);
    if(document.activeElement===durationField){durationField.select();return}
   }
  }
  finished=true;
  durationField.onblur=durationField.onkeydown=null;
  durationField.hidden=true;totalTime.hidden=false
 }
 durationField.value=initial;totalTime.hidden=true;durationField.hidden=false;
 durationField.onblur=()=>finish(true);
 durationField.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'||e.key==='Enter'){
   e.preventDefault();e.stopPropagation();finish(e.key==='Enter')
  }
 };
 durationField.focus();durationField.select()
}
totalTime.onclick=editDuration;
endGrip.onkeydown=e=>{
 if(busy||activeDrag||!buffer)return;
 if(e.key==='Enter'){e.preventDefault();e.stopPropagation();editDuration();return}
 if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
 e.preventDefault();e.stopPropagation();
 const step=samplesAt(e.shiftKey?fps():1)*(e.key==='ArrowLeft'?-1:1);
 setProjectDuration(clamp(buffer.length+step,minimumDuration(),SOUND_LIMIT),true)
};
endGrip.onpointerdown=e=>{
 if(e.button!==0||busy||activeDrag||!buffer)return;
 e.stopPropagation();
 if(!durationField.hidden)durationField.blur();
 pause();stopLoop();closePop();
 const initial=buffer.length,min=minimumDuration(),x=e.clientX,o=offset,scale=zoomSec/tracks.clientWidth;
 const cancel=k=>{
  if(k.key==='Escape'&&endGrip.hasPointerCapture(e.pointerId)){
   k.preventDefault();endGrip.releasePointerCapture(e.pointerId)
  }
 };
 window.addEventListener('keydown',cancel);
 edgeDrag(e,(m,scrolled)=>{
  const raw=initial+samplesFromTime(offset-o+(m.clientX-x)*scale);
  let n=samplesAt(frameOfSample(raw));
  if(snap&&!m.altKey){
   let distance=Math.min(SOUND_RATE*.22,scale*SOUND_RATE*6);
   for(const target of [samplesAt(frame),...P.sequence.clips.map(clipEnd)]){
    if(target<min||Math.abs(raw-target)>=distance)continue;
    distance=Math.abs(raw-target);n=target
   }
  }
  durationPreview=clamp(n,min,SOUND_LIMIT);
  if(scrolled)renderTimeline();else{renderStrip();renderGroups(groups());renderProjectEnd()}
  const tail=durationPreview-samplesAt(shots().at(-1).start);
  soundTip(m.clientX,'项目 '+stamp(sampleSeconds(durationPreview))+'　·　末镜 '+soundDuration(tail)+(raw<min?'　已到最短':''),strip)
 },ev=>{
  window.removeEventListener('keydown',cancel);$('#soundHint')?.remove();
  const next=durationPreview;
  durationPreview=null;offset=o;tracks.classList.remove('timing');
  if(ev.type==='pointerup'&&next!==null&&next!==initial){
   try{setProjectDuration(next,true)}catch(e){toast(e.message)}
  }
  renderTimeline()
 },m=>m.clientX>x?sampleSeconds(SOUND_LIMIT):buffer.duration,Math.min(zoomSec*.36,14))
};
