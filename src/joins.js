// A transition belongs to the outgoing shot. The playhead may cross it many
// times without changing the owner of the controls or the incoming layer list.
function joinIndex(){
 if(!P)return 0;
 const target=joinKey?shots().findIndex(s=>s.id===joinKey):-1;
 return clamp(target>=0?target:pin??index,0,Math.max(0,shots().length-2))
}
function openJoin(i){
 if(i<0||!shots()[i]||busy||activeDrag)return;
 if(view!=='work'||reviewMode())setView('work');
 pause();stopLoop();resetCanvasUI();clearPicks();audioSelection=null;hideAudioRange();
 if(!paneShown('side'))togglePane('side',true);
 tab='trans';pin=i;joinKey=shots()[i].id;chosenAct=null;chosenCut=shots()[i+1]?i+1:null;
 if(chosenCut)position(endAt(i),true);
 renderProps();renderTimeline();display(true);
 if(chosenCut)$('#props').scrollTop=0
}
// Only changes to visible content affect written directions. Renames, layer
// locks, fresh layer IDs and changes to the timeline zoom leave them untouched.
const joinBaselines=new WeakMap();
function imageStamp(s){
 const a=initArt(s);
 const data=JSON.stringify([a.bg,a.layers.filter(l=>!l.hidden&&l.alpha!==0).map(l=>{
  // Use visual attributes only. Identical layers from another shot carry fresh IDs.
  const style=[l.kind,l.x,l.y,l.w,l.h,l.turn,l.alpha];
  if(l.kind==='image')return [...style,l.ref];
  style.push(l.sw,l.sw?l.stroke:null,l.solid||l.kind==='text'?l.fill:null);
  if(l.kind==='text')return [...style,l.text,l.family,l.size,l.leading,l.tracking,l.align,l.vertical,l.bold,l.italic,l.auto,l.back?l.backColor:null];
  return [...style,l.shape,l.radius,l.closed,l.nodes];
 })]);
 let h=2166136261;
 for(let j=0;j<data.length;j++)h=Math.imul(h^data.charCodeAt(j),16777619);
 return (h>>>0).toString(36)
}
function stampJoin(i){return imageStamp(shots()[i])+'/'+imageStamp(shots()[i+1])}
function rememberGuidance(){
 shots().forEach((s,i)=>{
  const tr=s.transition;
  if(shots()[i+1]&&tr.note?.trim())joinBaselines.set(tr,tr.reviewSource||stampJoin(i))
 })
}
function checkJoin(i){
 if(i<0||!shots()[i+1])return;
 const tr=shots()[i].transition;
 if(!tr.note?.trim()){delete tr.reviewSource;return}
 const now=stampJoin(i),base=joinBaselines.get(tr)||tr.reviewSource||now;
 joinBaselines.set(tr,base);
 if(base!==now)tr.reviewSource=base;else delete tr.reviewSource
}
function checkShotGuidance(s){
 if(!P||!s||!P.shots)return;
 const i=P.shots.indexOf(s);if(i<0)return;
 checkJoin(i-1);checkJoin(i)
}
function approveJoin(i){
 const tr=shots()[i].transition;
 delete tr.reviewSource;joinBaselines.set(tr,stampJoin(i));
 if($('#reviewJoin'))$('#reviewJoin').hidden=true
}
function renderJoin(pn,s,i){
 const next=shots()[i+1],tr=s.transition;
 const animated=!['custom','cut'].includes(tr.type);
 const cap=Math.min(endAt(i)-s.start,endAt(i+1)-endAt(i));
 const duration=effective(i);
 pn.innerHTML=`<div class="joinEditor">
  <div class="joinHeading"><b>${code(i)}</b>${icon('ArrowRight',15)}<b>${code(i+1)}</b><span class="space"></span><time>${stamp(ftime(endAt(i)))}</time><button id="compare" class="twinBtn" title="A/B 比较切点" aria-label="A/B 比较切点">A/B</button></div>
  <div class="twins">${thumb(s,i)}${icon('ArrowRight',16)}${thumb(next,i+1)}</div>
  <label class="joinField"><b>转场方式</b>
   <select id="trType">${Object.entries(transitions).map(([k,v])=>`<option data-tr="${k}" value="${k}" ${tr.type===k?'selected':''}>${v}</option>`).join('')}</select>
  </label>
  ${animated?(cap<2?'<p class="tip">镜头不足两帧，当前按硬切预览。</p>':`<div class="joinField">
   <label for="trDur">转场时长</label>
   <div class="joinTime"><input type="number" min="2" max="${cap}" step="1" id="trDur" value="${duration}" aria-description="在切点两侧居中"> 帧<span class="space"></span><output id="trSeconds" for="trDur">${ftime(duration).toFixed(2)} s</output></div>
  </div>`):''}
  <div class="joinField">
   <div class="joinNoteHeader"><label for="trNote">转场说明</label><button id="reviewJoin" ${tr.reviewSource?'':'hidden'} title="两侧画面有变化，原说明已保留。点击标记为已复核">待复核 ${icon('Check',12)}</button><span class="space"></span><button id="words">常用语 ${icon('ChevronDown',13)}</button></div>
   <textarea id="trNote" maxlength="750" placeholder="例如，前镜向右甩出，后镜顺着惯性接入">${esc(tr.note)}</textarea>
  </div>
  ${tr.type==='custom'?'<p class="tip">自定义说明会随工程保留。预览时按硬切播放。</p>':''}
 </div>
 <button class="primary" id="transPlay">${icon('Repeat')}${looping&&playing?'结束循环':looping?'继续试听':'试听接缝'}</button>`;
 $('#trType').onchange=e=>{
  if(e.target.value===tr.type)return;
  record();tr.type=e.target.value;tr.frames=['cut','custom'].includes(tr.type)?0:clamp(tr.frames||Math.round(.45*fps()),2,Math.max(2,cap));changed()
 };
 const input=$('#trDur');
 if(input){
  let captured=false;
  input.onfocus=()=>{captured=false};
  const update=(commit=false)=>{
   if(!input.value&&!commit)return;
   const value=clamp(Math.round(+input.value||effective(i)||2),2,cap);
   if(commit)input.value=value;
   $('#trSeconds').textContent=ftime(value).toFixed(2)+' s';
   if(value===tr.frames)return;
   if(!captured){record();captured=true}
   tr.frames=value;
   // Never replace the textarea on blur while its pointerdown is in flight.
   display(true);renderStrip();updateToolHint();scheduleSave()
  };
  input.oninput=()=>update();input.onchange=()=>update(true);
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
 }
 bindText('#trNote',tr,'note',()=>approveJoin(i));
 on('#reviewJoin',()=>{record();approveJoin(i);renderStrip();scheduleSave()});
 on('#words',()=>menu($('#words'),['动作匹配，延续前镜动作','构图匹配，主体位置不变','前景遮挡后切换空间','快速甩镜，后镜同向减速','视线衔接，揭示画外主体','推近穿越，进入下一空间','同机位跳切，表现时间流逝'].map(t=>['Plus',t,()=>{
  const field=$('#trNote'),sep=field.value?'\n':'';
  if(field.value.length+t.length+sep.length>field.maxLength)return toast('转场说明已达到字数上限');
  field.focus();field.value+=sep+t;field.dispatchEvent(new Event('input'));field.setSelectionRange(field.value.length,field.value.length)
 }])));
 on('#compare',()=>compareTiming(i));
 on('#transPlay',()=>{
  if(looping&&playing){pause();stopLoop();position(endAt(i),true)}
  else if(looping)startAudio();
  else{const f=endAt(i);pin=i;loop(Math.max(s.start,f-Math.round(2*fps())),Math.min(endAt(i+1),f+Math.round(2*fps())))}
  renderProps();renderTimeline()
 })
}
