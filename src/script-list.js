// The script is a view of P.shots, never a second copy of the screenplay.
const scriptList=$('#scriptList'),queryScript=$('#scriptQuery');
const storyPanel=$('#storyPanel'),collapsedActs=new Set();
// Reading state belongs to the view. Never write it to the shot or undo stack.
const openScriptNotes=new WeakSet(),reviewPositions=new WeakMap();
function rememberReading(){
 if(current&&reviewMode()&&!storyPanel.hidden)reviewPositions.set(current,{id:shot()?.id,top:scriptList.scrollTop})
}
function restoreReading(){
 if(!reviewMode()||storyPanel.hidden)return;
 const pos=reviewPositions.get(current);
 if(pos&&(!followScript||pos.id===shot()?.id))scriptList.scrollTop=pos.top;
 else if(followScript)revealScriptItem(scriptList.querySelector('.inFrame'))
}
let followScript=true,scriptWasPlaying=false,scriptManualUntil=0;
scriptList.insertAdjacentHTML('afterend',`<div id="scriptFoot" hidden>
 <button id="followScript" aria-pressed="true">${icon('MapPin')}<span>跟随播放</span>${icon('Check')}</button>
 <button id="scriptPosition" title="定位到当前镜头"></button></div>`);
const scriptFoot=$('#scriptFoot'),followButton=$('#followScript'),scriptPosition=$('#scriptPosition');
function scriptFooter(){
 scriptFoot.hidden=!P||!reviewMode();
 if(scriptFoot.hidden)return;
 const editing=!!scriptList.querySelector('.slText input,.slText textarea');
 followButton.setAttribute('aria-pressed',followScript);
 followButton.classList.toggle('suspended',editing&&followScript);
 followButton.querySelector('span').textContent=editing&&followScript?'跟随已暂停':'跟随播放';
 followButton.title=editing&&followScript?'完成编辑后恢复跟随':followScript?'停止自动滚动脚本':'自动滚动到正在播放的镜头';
 scriptPosition.textContent=code(index)+' / '+shots().length;
 scriptPosition.setAttribute('aria-label','定位到当前镜头 '+code(index)+'，共 '+shots().length+' 镜')
}
function revealScriptItem(el,center=false){
 if(!el||!scriptList.clientHeight)return;
 // Only scroll this pane. Keep the top of long notes below a sticky group title.
 const box=scriptList.getBoundingClientRect(),r=el.getBoundingClientRect();
 const top=box.top+(scriptList.querySelector('.slAct')?.offsetHeight||0);
 const room=Math.max(0,box.bottom-top),height=Math.min(r.height,room);
 const dy=center?r.top-top-(room-height)/2:r.top<top?r.top-top:Math.max(0,r.top+height-box.bottom);
 if(Math.abs(dy)>.5)scriptList.scrollTop+=dy
}
followButton.onclick=()=>{
 followScript=!followScript;scriptFooter();
 if(followScript){scriptManualUntil=0;revealScriptItem(scriptList.querySelector('.inFrame'))}
};
scriptPosition.onclick=locateScript;
let scriptScroll=0;
function writingState(){
 rememberReading();
 if(view==='work'&&!storyPanel.hidden)scriptScroll=scriptList.scrollTop;
 return {scriptOpen:!storyPanel.hidden,scriptScroll}
}
function restoreScript(u){
 collapsedActs.clear();queryScript.value='';$('#scriptFilter').hidden=true;
 scriptManualUntil=0;scriptWasPlaying=false;scriptList.dataset.review='false';
 scriptList.replaceChildren();scriptScroll=u.scriptScroll||0;
 // Panel visibility belongs to this workstation, not the file being opened.
 storyPanel.hidden=!paneShown('story')
}
let scriptPan=null,suppressScriptClick=false;
function highlightScript(){
 if(view!=='work'||storyPanel.hidden)return;
 const starting=playing&&!scriptWasPlaying;scriptWasPlaying=playing;
 if(!starting&&scriptList.dataset.current===String(index))return;
 const old=scriptList.querySelector('.inFrame');
 scriptList.dataset.current=index;
 const el=scriptList.querySelector('[data-script="'+index+'"]');
 if(el!==old){
  old?.classList.remove('inFrame');old?.removeAttribute('aria-current');
  el?.classList.add('inFrame');el?.setAttribute('aria-current','true')
 }
 if(reviewMode())scriptFooter();
 if(!el||scriptPan||queryScript.value||document.activeElement?.matches('#storyPanel input,#storyPanel textarea'))return;
 if(reviewMode()&&(!followScript||performance.now()<scriptManualUntil))return;
 if(playing||!scriptList.matches(':hover'))revealScriptItem(el)
}
function locateScript(){
 queryScript.value='';if(shot().group)collapsedActs.delete(shot().group.id);
 renderScript();revealScriptItem(scriptList.querySelector('.inFrame'),true)
}
function scriptActions(){
 const byShot=new Map();
 P.actions.forEach((m,k)=>{
  const i=at(m.frame);
  if(!byShot.has(i))byShot.set(i,[]);
  byShot.get(i).push({m,k})
 });
 for(const list of byShot.values())list.sort((a,b)=>a.m.frame-b.m.frame);
 return byShot
}
// Both reading surfaces use real overflow, including explicit line breaks.
// Read sizes in one pass before revealing any buttons, not on playback ticks.
function readingButton(open,id){
 return `<button class="readMore" data-do="read" aria-expanded="${open}" aria-controls="${id}" ${open?'':'hidden'}>${open?'收起全文':'展开全文'}</button>`
}
function fitReadingButtons(root){
 if(!root.clientWidth)return;
 const states=[];
 for(const b of root.querySelectorAll('.readMore[aria-expanded="false"]')){
  const card=b.closest('[data-script],[data-shot]');
  const name=card.querySelector('.readName'),desc=card.querySelector('.readBody');
  if(!name||!desc)continue;
  const room=name.clientWidth+(b.hidden?0:b.offsetWidth+6);
  states.push([b,desc.scrollHeight>desc.clientHeight+1||name.scrollWidth>room+1])
 }
 for(const [b,show] of states)b.hidden=!show
}
function toggleReading(b,s,opened){
 const card=b.closest('[data-script],[data-shot]'),open=!opened.has(s);
 if(open)opened.add(s);else opened.delete(s);
 card.classList.toggle('isReading',open);
 b.setAttribute('aria-expanded',open);
 b.textContent=open?'收起全文':'展开全文';
 if(card.matches('[data-shot]')){
  const desc=card.querySelector('.readBody');desc.tabIndex=open?0:-1;desc.scrollTop=0
 }
 if(!open)fitReadingButtons(card)
}
const readingResize=new ResizeObserver(entries=>{
 for(const entry of entries)if(entry.contentRect.width)fitReadingButtons(entry.target)
});
readingResize.observe(scriptList);readingResize.observe($('#board'));
function scriptRow(s,i,review){
 const timing=`${code(i)}　${stamp(ftime(s.start))} – ${stamp(displayEnd(i))}　·　${curDur(i).toFixed(2)} s`;
 const tip=esc(timing+'　点击定位镜头'),open=review&&openScriptNotes.has(s);
 const field='tabindex="0" role="button" aria-keyshortcuts="Enter F2"';
 return `<div class="scriptRow${i===index?' inFrame':''}${open?' isReading':''}" data-script="${i}" ${i===index?'aria-current="true"':''}>
 <button class="slImage slJump" data-do="jump" title="${tip}" aria-label="${tip}"><span class="slIndex">${review?code(i):pad(i+1)}</span><span class="slThumb" title="">${srcImg(s)?'<img alt="" draggable="false">':icon('ImagePlus')}</span></button>
 <div class="slText"><span class="slField slName readName" ${field} aria-description="${code(i)} 镜头名称，双击或按 Enter 修改" data-field="name" data-placeholder="未命名镜头">${esc(s.name)}</span>
 ${review?readingButton(open,'slNote'+i):''}
 <span id="slNote${i}" class="slField slDesc readBody" ${field} aria-description="${code(i)} 画面说明，双击或按 Enter 修改" data-field="desc" data-placeholder="写下画面说明…">${esc(s.desc)}</span>
 ${review?'<span class="slHint">'+icon('Pencil')+'双击文字修改</span>':''}</div>
 </div>`
}
function scriptPoster(i){
 const btn=scriptList.querySelector('[data-script="'+i+'"] .slThumb');if(!btn)return;
 const src=srcImg(shots()[i]);
 if(!src){btn.innerHTML=icon('ImagePlus');return}
 const im=btn.querySelector('img')||new Image();im.src=src;
 if(!im.parentElement){im.alt='';im.draggable=false;btn.replaceChildren(im)}
}
let scriptFrame=0;
function renderScript(){
 hideScriptPeek();
 if(activeDrag){
  if(!scriptFrame)scriptFrame=requestAnimationFrame(()=>{scriptFrame=0;renderScript()});
  return
 }
 if(view!=='work'||storyPanel.hidden||!P)return;
 const scroll=scriptList.childElementCount?scriptList.scrollTop:scriptScroll;
 const review=reviewMode(),entering=review&&scriptList.dataset.review!=='true';
 scriptList.dataset.review=review;scriptList.dataset.current=index;
 const query=queryScript.value.trim().toLowerCase(),byShot=scriptActions(),list=blocks();
 let html='',count=0;
 for(const g of list){
  const rows=[];
  const folded=g.group&&collapsedActs.has(g.group.id)&&!query;
  for(let i=g.first;i<=g.last;i++){
   const s=shots()[i],marks=byShot.get(i)||[];
   if(query&&![code(i),s.group?.name,s.name,s.desc,s.caption,s.scale,s.motion,transitions[s.transition.type],s.transition.note,...marks.map(v=>v.m.text)].join(' ').toLowerCase().includes(query))continue;
   count++;rows.push(folded?'':scriptRow(s,i,review))
  }
  if(!rows.length)continue;
  if(g.group||list.length>1)html+=`<div class="slAct" data-first-row="${g.first}"><button data-do="fold" ${g.group&&!query?'aria-expanded="'+!folded+'"':'disabled'}>${g.group?icon(folded?'ChevronRight':'ChevronDown'):''}<strong>${esc(g.group?.name||'未分组')}</strong><small>${rows.length} 镜</small></button><button class="icon" data-do="group" title="编辑幕名及范围">${icon(g.group?'Pencil':'Layers')}</button></div>`;
  html+=rows.join('')
 }
 scriptList.innerHTML=html||'<div class="slNone">没有匹配的镜头</div>';
 for(const im of scriptList.querySelectorAll('img'))im.src=srcImg(shots()[+im.closest('[data-script]').dataset.script]);
 $('#scriptCount').textContent=query?count+' / '+shots().length+' 镜':(groups().length?groups().length+' 组 · ':'')+count+' 镜';
 scriptFooter();
 if(review)fitReadingButtons(scriptList);
 scriptList.scrollTop=scroll;
 if(entering&&followScript)revealScriptItem(scriptList.querySelector('.inFrame'))
}
function scriptTarget(el){
 const i=+el.closest('[data-script]').dataset.script;
 return {obj:shots()[i],i,key:el.dataset.field}
}
function syncScriptInput(obj,key){
 if(view!=='work'||storyPanel.hidden)return;
 for(const el of scriptList.querySelectorAll('.slField[data-field="'+key+'"]')){
  if(scriptTarget(el).obj===obj){
   el.textContent=obj[key];if(reviewMode())fitReadingButtons(el.closest('.scriptRow'));break
  }
 }
}
// Preserve row geometry across the two clicks. Blurring a long description
// must not move a different row under the pointer before the second click.
let heldRow=null,releaseRowTimer=0;
function releaseScriptRow(){
 clearTimeout(releaseRowTimer);
 if(!heldRow)return;
 const row=heldRow;heldRow=null;
 const above=row.getBoundingClientRect().bottom<=scriptList.getBoundingClientRect().top;
 const h=row.offsetHeight,scroll=scriptList.scrollTop;
 row.style.minHeight='';row.style.removeProperty('--press-height');row.classList.remove('heldRow');
 if(above)scriptList.scrollTop=scroll+row.offsetHeight-h
}
// Resolve the point in the rendered label before swapping it for an editor.
// Offsets in a text node and setSelectionRange both use UTF-16 code units.
function scriptCaret(label,event){
 const text=label.firstChild;
 if(!event||!text)return label.textContent.length;
 const x=event.clientX,y=event.clientY;
 const point=document.caretPositionFromPoint?.(x,y);
 if(point?.offsetNode===text)return point.offset;
 const hit=document.caretRangeFromPoint?.(x,y);
 if(hit?.startContainer===text)return hit.startOffset;
 // Some engines skip user-select:none labels when resolving a caret.
 const range=document.createRange();
 let best=Infinity,pos=0,k=0;
 for(const part of glyphs(text.data)){
  range.setStart(text,k);range.setEnd(text,k+part.length);
  const r=range.getBoundingClientRect();
  const dy=Math.max(r.top-y,y-r.bottom,0),dx=Math.max(r.left-x,x-r.right,0);
  const distance=dy*label.clientWidth+dx;
  if(distance<best){
   best=distance;pos=k+(x>r.left+r.width/2?part.length:0);
   if(!best)break
  }
  k+=part.length
 }
 return pos
}
// Plain text is the resting state. There is only one temporary editor.
function editScriptField(label,event){
 if(!label?.isConnected||!label.matches('.slField')||busy||activeDrag||scriptPan)return;
 const {obj,i,key}=scriptTarget(label);if(!obj)return;
 const caret=scriptCaret(label,event),originalScroll=scriptList.scrollTop;
 pause();clearCanvasSelection();document.activeElement?.blur();releaseScriptRow();
 if(i!==index){go(i);$('#props').scrollTop=0}
 if(!label.isConnected)return;
 const name=key==='name',el=document.createElement(name?'input':'textarea');
 el.className=name?'slName':'slDesc';el.dataset.field=key;el.maxLength=name?80:900;
 if(label.id)el.id=label.id;
 if(!name)el.rows=2;
 el.placeholder=label.dataset.placeholder;el.value=obj[key];
 el.setAttribute('aria-label',code(i)+(name?' 镜头名称':' 画面说明'));
 let saved=false;
 el.oninput=()=>{
  if(busy||shots()[i]!==obj)return;
  if(!saved){record();saved=true}
  obj[key]=el.value;descriptionChanged(obj,key);refreshClipLabel(obj);
  if(i===index&&tab==='shot'){
   const field=$('#props #'+key);if(field)field.value=el.value
  }
  display(true);scheduleSave()
 };
 el.onblur=()=>{
  if(!el.isConnected)return;
  label.textContent=obj[key];el.replaceWith(label);
  if(reviewMode()){scriptFooter();fitReadingButtons(label.closest('.scriptRow'))}
  if(saved){renderStrip();if(!name)refreshTransitionThumbs()}
 };
 label.replaceWith(el);
 // Establish the full editing height and caret before focusing. Otherwise
 // Chromium may scroll from a late line to the first line on focus.
 el.setSelectionRange(caret,caret);el.focus({preventScroll:true});
 if(reviewMode()){
  scriptFooter();
  if(event&&el.closest('.isReading')){
   scriptList.scrollTop=originalScroll;
   requestAnimationFrame(()=>{
    if(!saved&&document.activeElement===el&&el.isConnected)scriptList.scrollTop=originalScroll
   })
  }
 }
 // A pointer is already on the clicked line, possibly far down a long note.
 if(!event)revealScriptItem(el)
}
scriptList.ondblclick=e=>{
 const label=e.target.closest('.slField');if(!label||suppressScriptClick)return;
 e.preventDefault();e.stopPropagation();editScriptField(label,e)
};
// Temporarily inspect a shot without seeking or changing the active layer.
const scriptPeek=$('#scriptPeek');
let peekTimer=0,peekSource=null;
function hideScriptPeek(){
 clearTimeout(peekTimer);peekSource=null;scriptPeek.hidden=true
}
function peekShot(thumb){
 if(!thumb||scriptPan||thumb===peekSource||playing||busy||activeDrag||dlg.open||document.fullscreenElement)return;
 const fast=!scriptPeek.hidden;
 hideScriptPeek();peekSource=thumb;
 peekTimer=setTimeout(()=>{
  if(playing||busy||activeDrag||dlg.open||!thumb.isConnected||!thumb.matches(':hover')||view!=='work'||!$('#pop').hidden)return;
  const i=+thumb.closest('[data-script]').dataset.script,s=shots()[i];
  if(!s)return;
  const c=scriptPeek.querySelector('canvas');drawShot(c.getContext('2d'),s);
  scriptPeek.querySelector('b').textContent=code(i)+'   '+(s.name.trim()||'未命名镜头');
  scriptPeek.querySelector('span').textContent=stamp(ftime(s.start))+' – '+stamp(displayEnd(i))+'  ·  '+curDur(i).toFixed(2)+' s';
  const rect=thumb.getBoundingClientRect();
  scriptPeek.hidden=false;
  const side=storyPanel.getBoundingClientRect(),w=scriptPeek.offsetWidth;
  scriptPeek.style.left=clamp(Math.round(side.right+w+14<=innerWidth?side.right+8:side.left-w-8),6,innerWidth-w-6)+'px';
  scriptPeek.style.top=clamp(Math.round(rect.top+rect.height/2-scriptPeek.offsetHeight/2),8,innerHeight-scriptPeek.offsetHeight-8)+'px'
 },fast?40:330)
}
scriptList.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')peekShot(e.target.closest('.slThumb'))});
scriptList.addEventListener('pointerout',e=>{
 if(peekSource&&!peekSource.contains(e.relatedTarget)&&!e.relatedTarget?.closest?.('.slThumb'))hideScriptPeek()
});
scriptList.addEventListener('scroll',hideScriptPeek);
function holdScriptPosition(){scriptManualUntil=performance.now()+1000}
scriptList.addEventListener('wheel',holdScriptPosition,{passive:true});
scriptList.addEventListener('touchmove',holdScriptPosition,{passive:true});
window.addEventListener('resize',hideScriptPeek);
window.addEventListener('blur',hideScriptPeek);
document.addEventListener('pointerdown',hideScriptPeek,true);
document.addEventListener('keydown',hideScriptPeek,true);
// Defer capture until the pointer travels beyond click slop. A scroll gesture
// never selects a shot, starts an edit, or shifts the playhead.
scriptList.addEventListener('pointerdown',e=>{
 suppressScriptClick=false;
 if(e.button!==0||e.pointerType==='touch'||e.target.closest('input,textarea')||busy||activeDrag||scriptPan)return;
 const rect=scriptList.getBoundingClientRect();
 if(e.clientX>=rect.left+scriptList.clientWidth)return;
 const id=e.pointerId,start=e.clientY,startX=e.clientX,scroll=scriptList.scrollTop;
 const openArea=scriptList.querySelector('.slText textarea,.slText input');
 if(openArea){
  releaseScriptRow();heldRow=openArea.closest('.scriptRow');
  // Let the original pointer target handle click before changing row heights.
  e.preventDefault();
  heldRow.style.minHeight=heldRow.getBoundingClientRect().height+'px';
  heldRow.style.setProperty('--press-height',heldRow.style.minHeight);heldRow.classList.add('heldRow')
 }
 if(heldRow)clearTimeout(releaseRowTimer);
 scriptPan={moved:false};
 const move=m=>{
  if(m.pointerId!==id||!scriptPan)return;
  const dy=m.clientY-start;
  if(!scriptPan.moved&&Math.hypot(dy,m.clientX-startX)<5)return;
  if(!scriptPan.moved){
   scriptPan.moved=true;suppressScriptClick=true;hideScriptPeek();
   scriptList.classList.add('panning');
   try{scriptList.setPointerCapture(id)}catch{}
  }
  m.preventDefault();scriptList.scrollTop=scroll-dy
 };
 const end=m=>{
  if((m.type==='blur'&&m.target!==window)||(m.pointerId!=null&&id!==m.pointerId))return;
  window.removeEventListener('pointermove',move,true);
  for(const type of ['pointerup','pointercancel','blur'])window.removeEventListener(type,end,true);
  scriptList.removeEventListener('lostpointercapture',end);
  if(scriptList.hasPointerCapture(id))scriptList.releasePointerCapture(id);
  scriptList.classList.remove('panning');
  const moved=scriptPan?.moved;scriptPan=null;
  if(moved){holdScriptPosition();releaseScriptRow();scriptScroll=scriptList.scrollTop;savePosition()}
  else if(heldRow)releaseRowTimer=setTimeout(releaseScriptRow,560)
 };
 window.addEventListener('pointermove',move,true);
 for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,end,true);
 scriptList.addEventListener('lostpointercapture',end)
});
scriptList.onclick=e=>{
 if(busy||activeDrag||suppressScriptClick&&e.detail){e.preventDefault();return}
 if(e.target.closest('input,textarea'))return;
 if(e.detail>1&&e.target.closest('.slField,.readMore'))return;
 const b=e.target.closest('[data-do]')||e.target.closest('[data-script]');if(!b)return;
 if(document.activeElement?.matches('#scriptList input,#scriptList textarea'))document.activeElement.blur();
 const row=b.closest('[data-script]'),i=row?+row.dataset.script:+b.closest('[data-first-row]').dataset.firstRow,s=shots()[i];
 switch(b.dataset.do){
  case 'read':
   holdScriptPosition();toggleReading(b,s,openScriptNotes);break;
  case undefined:case 'jump':
   pause();clearCanvasSelection();go(i);$('#props').scrollTop=0;
   break;
  case 'group':pause();if(s.group)groupDialog(containing(i));else groupDialog(null,i,Math.min(i+1,shots().length-1));break;
  case 'fold':
   if(collapsedActs.has(s.group.id))collapsedActs.delete(s.group.id);else collapsedActs.add(s.group.id);
   renderScript();
   scriptList.querySelector('[data-first-row="'+i+'"] [data-do="fold"]')?.focus({preventScroll:true});
   break;
 }
};
on('#currentScript',locateScript);
$('#findScript').innerHTML=icon('Search');
$('#findScript').setAttribute('aria-label','搜索脚本');
$('#closeFilter').setAttribute('aria-label','关闭脚本搜索');
on('#findScript',()=>{$('#scriptFilter').hidden=false;queryScript.focus();queryScript.select()});
on('#closeFilter',()=>{queryScript.value='';$('#scriptFilter').hidden=true;renderScript()});
queryScript.oninput=renderScript;
queryScript.onkeydown=e=>{if(!e.isComposing&&e.key==='Escape'){e.stopPropagation();$('#closeFilter').click();$('#findScript').focus()}};

// Buttons use their native Space action instead of the global playback key.
storyPanel.addEventListener('keydown',e=>{
 if(e.key===' '&&e.target.closest('button'))e.stopPropagation()
});
scriptList.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target.matches('.slField')&&['Enter','F2'].includes(e.key)){
  e.preventDefault();e.stopPropagation();editScriptField(e.target);return
 }
 if(!e.target.matches('.slText input,.slText textarea'))return;
 if(e.key==='Escape'||e.key==='Enter'&&e.target.tagName==='INPUT'){
  const field=e.target.dataset.field,row=e.target.closest('.scriptRow');
  e.preventDefault();e.stopPropagation();e.target.blur();
  row.querySelector('[data-field="'+field+'"]')?.focus({preventScroll:true});return
 }
 if(e.key!=='Tab')return;
 const fields=[...scriptList.querySelectorAll('.slText [data-field="'+e.target.dataset.field+'"]')];
 const dest=fields[fields.indexOf(e.target)+(e.shiftKey?-1:1)];
 if(!dest)return;
 e.preventDefault();editScriptField(dest)
});
