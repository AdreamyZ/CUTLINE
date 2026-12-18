// Local workspace. Each visible combination remembers its own panel widths.
// Opening a different project never changes the position of a tool.
const paneKey='cutline-layout-v4:'+location.pathname;
let paneRatios={},dockWidths={},reviewing=false,parkedEditor=null;
const reviewMode=()=>view==='work'&&reviewing;
const compactReview=()=>reviewMode()&&document.body.classList.contains('reviewMini');
const upperDesk=$('#upper'),grips=$$('.dockSplit'),layoutBtn=$('#layoutBtn');
const paneNames={story:'脚本',screen:'画面预览',art:'画面内容',side:'镜头编辑与转场设计'};
const paneIcons={story:'FileText',screen:'MonitorPlay',art:'Layers',side:'SlidersHorizontal'};
const paneIDs=Object.keys(paneNames),panes=Object.fromEntries(paneIDs.map(k=>[k,$('[data-pane="'+k+'"]')]));
let paneOrder=[],hiddenPanes=new Set();
const layoutId=()=>paneKey+(reviewing?':review':':edit');
const dockStore=new Map();
function restoreDock(asReview,defaults=false){
 reviewing=!!asReview;
 paneOrder=reviewing?['story','screen','art','side']:['story','side','screen','art'];
 hiddenPanes=new Set(reviewing?['art','side']:['story']);
 paneRatios={};dockWidths={};
 if(defaults)return;
 try{
  const saved=dockStore.get(layoutId())||JSON.parse(localStorage.getItem(layoutId()));
  if(Array.isArray(saved?.order)&&saved.order.length===4&&paneIDs.every(k=>saved.order.includes(k)))paneOrder=saved.order.slice();
  if(Array.isArray(saved?.hidden))hiddenPanes=new Set(saved.hidden.filter(k=>paneIDs.includes(k)));
  for(const key of ['time','strip'])if(saved?.[key]>0&&saved[key]<1)paneRatios[key]=saved[key];
  for(const [key,values] of Object.entries(saved?.widths||{})){
   const list=key.split('-');
   if(list.length<=4&&list.every(k=>paneIDs.includes(k)&&Number.isFinite(values?.[k])&&values[k]>0&&values[k]<=1))dockWidths[key]=values
  }
 }catch{}
}
restoreDock(false);
const paneShown=k=>!hiddenPanes.has(k);
const visiblePanes=()=>paneOrder.filter(paneShown);
const widthKey=(keys=visiblePanes())=>keys.slice().sort().join('-');
let artFolded=!paneShown('art');
function savePanes(){
 const config={...paneRatios,order:paneOrder.slice(),hidden:[...hiddenPanes],widths:dockWidths};
 dockStore.set(layoutId(),config);
 try{localStorage.setItem(layoutId(),JSON.stringify(config))}catch{}
}
const timeGrip=$('#splitTime'),trackGrip=$('#splitTracks');
const rulerH=29,minFilm=42;
function trackOverhead(){return $('#groupLane').offsetHeight+trackGrip.offsetHeight}
function setGripRange(grip,d,value){
 grip.setAttribute('aria-valuemin',d.min);grip.setAttribute('aria-valuemax',d.max);
 grip.setAttribute('aria-valuenow',value);grip.setAttribute('aria-valuetext',value+' 像素')
}
function columnWidths(){
 const keys=visiblePanes(),size=upperDesk.clientWidth,profile=widthKey(keys),saved=dockWidths[profile];
 const tight=keys.length===4&&size<1110;
 const min=tight?{story:174,screen:265,art:237,side:224}:{story:202,screen:336,art:276,side:252};
 // Keep a usable preview without removing an explicitly opened pane.
 if(keys.length===4&&size>=1220)Object.assign(min,{story:214,screen:364,art:284,side:262});
 const want={
  story:clamp(size*(keys.length>3?.17:keys.length===3?.21:reviewMode()?415/1440:.27),224,keys.length>3?324:520),
  art:clamp(size*(keys.length>3?.203:294/1440),280,370),
  side:clamp(size*(keys.length>3?.187:270/1440),260,356)
 };
 let free=size-keys.reduce((v,k)=>v+min[k],0);
 const pref={},width={};
 for(const k of keys){
  const ideal=saved?size*saved[k]:!keys.includes('screen')?size/keys.length:want[k]||0;
  pref[k]=Math.max(0,Math.round(ideal)-min[k])
 }
 const extra=keys.reduce((v,k)=>v+pref[k],0);
 const factor=extra>free?Math.max(0,free/extra):1;
 for(const k of keys)width[k]=min[k]+Math.floor(pref[k]*factor);
 const rest=keys.includes('screen')?'screen':keys.at(-1);
 if(rest)width[rest]+=size-keys.reduce((v,k)=>v+width[k],0);
 return {keys,size,min,width,profile}
}
function dockColumns(){
 const {keys,width,min,size}=columnWidths();
 upperDesk.dataset.count=keys.length;
 let edge=0;
 for(const k of paneIDs){
  const el=panes[k];
  el.hidden=!paneShown(k);el.style.order=paneOrder.indexOf(k);
  el.style.width=(width[k]||0)+'px';
  el.classList.toggle('paneFirst',keys[0]===k)
 }
 grips.forEach((grip,i)=>{
  const a=keys[i],b=keys[i+1];grip.hidden=!b;
  if(!b)return;
  edge+=width[a];grip.style.left=edge+'px';
  grip.title=paneNames[a]+' / '+paneNames[b]+' · 拖动调整宽度，双击复原';
  grip.setAttribute('aria-label',grip.title);grip.setAttribute('aria-controls',panes[a].id+' '+panes[b].id);
  const reserved=list=>list.reduce((sum,k)=>sum+min[k],0);
  setGripRange(grip,{min:reserved(keys.slice(0,i+1)),max:size-reserved(keys.slice(i+1))},edge)
 });
 $('#dockBlank').hidden=!!keys.length;
 const detached=!paneShown('screen'),bar=$('#transport'),desk=$('#desk');
 if(detached&&bar.parentElement!==desk)desk.insertBefore(bar,$('#timeline'));
 if(!detached&&bar.parentElement!==panes.screen)panes.screen.append(bar);
 desk.classList.toggle('standaloneTransport',detached)
}
function resizeColumns(base,i,delta){
 const {keys,width,size,min,profile}=base,a=keys[i],b=keys[i+1];
 if(!b||!size)return;
 // Take spare space first from the neighbor, then from the next pane on
 // that side. A narrow tool panel must not block resizing a wider sibling.
 const next={...width},grow=delta>0?a:b;
 const donors=delta>0?keys.slice(i+1):keys.slice(0,i+1).reverse();
 let remaining=Math.abs(Math.round(delta));
 for(const k of donors){
  const take=Math.min(remaining,Math.max(0,width[k]-min[k]));
  next[k]-=take;next[grow]+=take;remaining-=take;
  if(!remaining)break
 }
 dockWidths[profile]=Object.fromEntries(keys.map(k=>[k,next[k]/size]));
 dockColumns()
}
grips.forEach((grip,i)=>{
 const reset=()=>{delete dockWidths[widthKey()];dockColumns();savePanes()};
 grip.onpointerdown=e=>{
  e.stopPropagation();
  if(e.button!==0||activeDrag||busy)return;
  const base=columnWidths(),x=e.clientX;
  grip.classList.add('moving');document.body.style.cursor='col-resize';
  drag(e,m=>resizeColumns(base,i,m.clientX-x),()=>{
   document.body.style.cursor='';grip.classList.remove('moving');savePanes()
  })
 };
 grip.ondblclick=e=>{e.preventDefault();reset()};
 grip.oncontextmenu=e=>e.preventDefault();
 grip.onkeydown=e=>{
  if(!['Enter','Home','ArrowLeft','ArrowRight'].includes(e.key))return;
  e.stopPropagation();e.preventDefault();
  if(e.key==='Home'||e.key==='Enter')return reset();
  resizeColumns(columnWidths(),i,(e.shiftKey?40:10)*(e.key==='ArrowRight'?1:-1));savePanes()
 }
});
function paneLimits(key){
 const desk=$('#desk'),minWave=Number(tracks.dataset.audioMin)||80;
 if(key==='strip'){
  // Split only the useful track area, independent of groups and ruler height.
  const size=tracks.clientHeight-trackOverhead()-rulerH;
  return {size,min:minFilm,max:Math.max(minFilm,size+rulerH-minWave)}
 }
 const size=desk.clientHeight;
 const min=reviewMode()?106:Math.ceil($('#tools').offsetHeight+$('#overview').offsetHeight+$('#status').offsetHeight+minWave+minFilm+trackOverhead()+12);
 return {size,min,max:Math.max(min,size-Math.min(paneShown('screen')?208:242,Math.ceil(size*.42)))}
}
function fitPanes(){
 if(view!=='work'||!$('#desk').clientHeight)return;
 dockColumns();
 const desk=$('#desk'),time=paneLimits('time');
 const height=reviewMode()?106:clamp(innerHeight*280/900,205,388);
 const th=clamp(Math.round(paneRatios.time?time.size*paneRatios.time:height),time.min,time.max);
 document.body.classList.toggle('reviewMini',reviewMode()&&th<Math.max(240,Number(tracks.dataset.audioMin||80)+180));
  desk.style.setProperty('--th',th+'px');setGripRange(timeGrip,time,th);
 if(compactReview()){
  const h=Math.max(32,Math.min(66,Math.round(th*.30)));
  tracks.style.setProperty('--band',h+'px');return
 }
 const film=paneLimits('strip');
 const ideal=paneRatios.strip!==undefined?Math.round(film.size*paneRatios.strip):Math.min(Math.round(film.size*.60),film.max-6);
 const band=clamp(ideal,film.min,film.max);
 tracks.style.setProperty('--band',band+'px');setGripRange(trackGrip,film,band)
}
function resizePanes(){
 closePop();fitPanes();if(analysis&&view!=='board')renderTimeline()
}
// The two horizontal dividers stay in place regardless of the panel order.
for(const [grip,key] of [[timeGrip,'time'],[trackGrip,'strip']]){
 const length=()=>key==='strip'?strip.offsetHeight:$('#timeline').offsetHeight;
 const adjust=v=>{
  const d=paneLimits(key);paneRatios[key]=clamp(v,d.min,d.max)/d.size;
  resizePanes()
 };
 const reset=()=>{delete paneRatios[key];savePanes();resizePanes()};
 grip.onpointerdown=e=>{
  e.stopPropagation();
  if(e.button!==0||activeDrag)return;
  const start=e.clientY,n=length();
  grip.classList.add('moving');document.body.style.cursor='row-resize';
  drag(e,m=>adjust(n+start-m.clientY),()=>{
   document.body.style.cursor='';grip.classList.remove('moving');savePanes()
  })
 };
 grip.ondblclick=e=>{e.preventDefault();e.stopPropagation();reset()};
 grip.oncontextmenu=e=>{e.preventDefault();e.stopPropagation()};
 grip.onkeydown=e=>{
  if(!['Enter','Home','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(e.key==='Enter'||e.key==='Home')return reset();
  adjust(length()+(e.key==='ArrowUp'?1:-1)*(e.shiftKey?40:10));savePanes()
 }
}
function applyDock(order,hidden){
 if(view!=='work'||!current||busy||activeDrag)return;
 const seen=visiblePanes();
 const storyAppears=hiddenPanes.has('story')&&!hidden.has('story');
 if(seen.includes('story')&&hidden.has('story'))scriptScroll=scriptList.scrollTop;
 if((hidden.has('screen')||hidden.has('art'))&&artUI.pen)leavePen();
 if((hidden.has('screen')||hidden.has('art'))&&canvasEditing())clearCanvasSelection();
 hideScriptPeek();paneOrder=order;hiddenPanes=hidden;
 artFolded=hidden.has('art');fitPanes();
 if(storyAppears){
  renderScript();scriptList.scrollTop=scriptScroll
 }
 if(seen.indexOf('art')===-1&&!artFolded)renderArtPanel();
 if(!seen.includes('screen')&&paneShown('screen'))display(true);
 if(analysis)renderTimeline();
 savePanes()
}
function togglePane(key,show=!paneShown(key)){
 if(!paneIDs.includes(key)||paneShown(key)===show)return;
 const next=new Set(hiddenPanes);
 if(show)next.delete(key);else next.add(key);
 applyDock(paneOrder,next)
}
function foldArtPane(fold){
 togglePane('art',!fold);
 if(!fold)revealArtControls()
}
function dockPreset(name){
 if(name==='make'||name==='review')return setView('work',name==='review');
 if(name==='all'){
  const review=reviewMode();
  setView('work',review);
  resetCanvasUI();restoreDock(review,true);artFolded=!paneShown('art');
  savePanes();fitPanes();renderProps();renderTimeline();renderScript();restoreReading();display(true);
  toast(review?'已恢复脚本审阅的双栏布局':'已恢复脚本编辑的三栏布局')
 }
}
function movePane(key,to,place){
 if(!to||key===to)return;
 const next=paneOrder.slice(),from=next.indexOf(key),target=next.indexOf(to);
 if(from<0||target<0)return;
 if(place==='swap')[next[from],next[target]]=[to,key];
 else{
  next.splice(from,1);next.splice(next.indexOf(to)+(place==='after'?1:0),0,key)
 }
 applyDock(next,hiddenPanes)
}
function dockMenuRows(){
 return paneOrder.map((k,i)=>{
  const name=paneNames[k],on=paneShown(k);
  const arrow=(dir,ic,title,disabled)=>'<button type="button" class="icon" data-step="'+dir+'" title="'+title+name+'" aria-label="'+title+name+'" '+(disabled?'disabled':'')+'>'+icon(ic)+'</button>';
  return '<div class="dockRow" data-key="'+k+'"><button class="dockCheck" aria-pressed="'+on+'" aria-controls="'+panes[k].id+'" title="'+(on?'隐藏':'显示')+name+'">'+icon(on?'Eye':'EyeOff')+name+'</button>'+
   arrow(-1,'ChevronLeft','左移',i===0)+arrow(1,'ChevronRight','右移',i===paneOrder.length-1)+'</div>'
 }).join('')
}
function layoutMenu(){
 if($('#dockMenu'))return closePop();
 if(!current||busy||activeDrag||view!=='work')return;
 pop(layoutBtn,'<div id="dockMenu" aria-label="工作区布局"><div class="layoutTitle">'+(reviewMode()?'脚本审阅':'脚本编辑')+' · 面板</div>'+
  '<div id="dockRows">'+dockMenuRows()+'</div><hr>'+
  '<button data-layout="all" class="dockAll">'+icon('RotateCcw')+(reviewMode()?'恢复默认审阅布局':'恢复默认编辑布局')+'</button></div>');
 layoutBtn.setAttribute('aria-expanded','true');
 popExit=()=>layoutBtn.setAttribute('aria-expanded','false');
 $('#dockMenu').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.layout){closePop();dockPreset(b.dataset.layout);return}
  const row=b.closest('.dockRow');if(!row)return;
  const key=row.dataset.key,step=Number(b.dataset.step);
  if(step)movePane(key,paneOrder[paneOrder.indexOf(key)+step],'swap');
  else togglePane(key);
  $('#dockRows').innerHTML=dockMenuRows();
  if(!e.detail){
   const item=$('#dockRows [data-key="'+key+'"]');
   (item.querySelector('[data-step="'+step+'"]:not(:disabled)')||item.querySelector('.dockCheck')).focus()
  }
 };
 $('#dockMenu').onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closePop();layoutBtn.focus()}
  else if(!e.ctrlKey&&!e.metaKey)e.stopPropagation()
 }
}
layoutBtn.onclick=layoutMenu;
$('#dockBlank').innerHTML='<b>显示面板</b>'+paneIDs.map(k=>'<button data-open="'+k+'">'+icon(paneIcons[k])+paneNames[k]+'</button>').join('');
$('#dockBlank').onclick=e=>{const key=e.target.closest('[data-open]')?.dataset.open;if(key)togglePane(key,true)};
upperDesk.addEventListener('click',e=>{
 const x=e.target.closest('.dockHide');
 const host=x&&e.composedPath().find(el=>el.dataset?.pane);
 if(host)togglePane(host.dataset.pane,false)
});

// Drop over the middle to swap. The side zones insert before or after the
// destination. Nothing changes until a valid pointer release.
const dockTarget=$('#dockTarget'),dockGhost=$('#dockGhost');
let docking=null;
function dockHit(x,y,from){
 const bounds=upperDesk.getBoundingClientRect();
 if(y<bounds.top-3||y>bounds.bottom+3||x<bounds.left-4||x>bounds.right+4)return null;
 for(const k of visiblePanes()){
  const box=panes[k].getBoundingClientRect();
  if(x<box.left-1||x>box.right+1)continue;
  if(k===from)return null;
  const part=(x-box.left)/box.width,where=part<.24?'before':part>.76?'after':'swap';
  return {key:k,where,box}
 }
 return null
}
function dockPaint(e){
 const hit=dockHit(e.clientX,e.clientY,docking.key);
 dockTarget.hidden=!hit;
 if(hit){
  const {key,where,box}=hit,swap=where==='swap';
  const x=swap?box.left+3:clamp((where==='before'?box.left:box.right)-3,1,innerWidth-7);
  Object.assign(dockTarget.style,{left:x+'px',top:(box.top+3)+'px',width:(swap?box.width-6:6)+'px',height:box.height-6+'px'});
  dockTarget.classList.toggle('swap',swap);
  dockGhost.textContent=swap?'与「'+paneNames[key]+'」交换':('移到「'+paneNames[key]+'」'+(where==='before'?'左侧':'右侧'))
 }else dockGhost.textContent=paneNames[docking.key]+' · 拖到其他面板';
 dockGhost.hidden=false;
 dockGhost.style.left=clamp(e.clientX+13,5,innerWidth-dockGhost.offsetWidth-5)+'px';
 dockGhost.style.top=clamp(e.clientY+17,5,innerHeight-dockGhost.offsetHeight-5)+'px'
}
function moveDockPointer(e){
 if(!docking||docking.id!==e.pointerId)return;
 if(!docking.moved){
  if(Math.hypot(e.clientX-docking.x,e.clientY-docking.y)<6)return;
  docking.moved=true;activeDrag=true;
  hideScriptPeek();panes[docking.key].classList.add('liftPane');document.body.classList.add('movingPane');
  try{upperDesk.setPointerCapture(e.pointerId)}catch{}
 }
 e.preventDefault();dockPaint(e)
}
function stopDockPointer(e){
 if(!docking||(e.type==='blur'&&e.target!==window)||(e.pointerId!=null&&e.pointerId!==docking.id))return;
 const {id,key,moved}=docking;docking=null;
 window.removeEventListener('pointermove',moveDockPointer,true);
 for(const t of ['pointerup','pointercancel','blur'])window.removeEventListener(t,stopDockPointer,true);
 upperDesk.removeEventListener('lostpointercapture',stopDockPointer);
 if(!moved)return;
 if(upperDesk.hasPointerCapture(id))upperDesk.releasePointerCapture(id);
 activeDrag=false;panes[key].classList.remove('liftPane');document.body.classList.remove('movingPane');
 dockGhost.hidden=dockTarget.hidden=true;
 const hit=e.type==='pointerup'&&dockHit(e.clientX,e.clientY,key);
 if(hit)movePane(key,hit.key,hit.where);
 if(dirty&&current)persist()
}
upperDesk.addEventListener('pointerdown',e=>{
 const bar=e.target.closest('.dockBar');
 if(!bar||e.button!==0||busy||activeDrag||docking||document.fullscreenElement||!current||visiblePanes().length<2)return;
 if(e.target.closest('button:not(.tab),input,select,label,.artColor'))return;
 const key=bar.closest('[data-pane]').dataset.pane;
 docking={key,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
 window.addEventListener('pointermove',moveDockPointer,true);
 for(const t of ['pointerup','pointercancel','blur'])window.addEventListener(t,stopDockPointer,true);
 upperDesk.addEventListener('lostpointercapture',stopDockPointer)
});
window.addEventListener('keydown',e=>{
 if(docking&&e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();stopDockPointer(e)}
},true);
window.addEventListener('resize',resizePanes);
fitPanes();
