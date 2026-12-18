'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const on=(sel,fn)=>{let el=$(sel);if(el)el.onclick=fn};
const icon=(n,sz=18)=>`<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n]||''}</svg>`;
for(const el of $$('[data-i]')){el.insertAdjacentHTML('afterbegin',icon(el.dataset.i));if(el.title)el.setAttribute('aria-label',el.title)}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), pad=n=>String(n).padStart(2,'0'), code=i=>'S'+pad(i+1),esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function stamp(t){let n=Math.round(t*100);return pad(Math.floor(n/6000))+':'+pad(Math.floor(n/100)%60)+'.'+pad(n%100)}
const id=()=>crypto.randomUUID?.()||'x'+Math.random().toString(36).slice(2);
let toastTimer;
function toast(t){
 const el=$('#toast');el.textContent=t;el.hidden=false;
 el.classList.toggle('short',t.length<=38&&!t.includes('\n'));
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,t.length<=38?2400:4200)
}
document.addEventListener('pointerdown',e=>{
 const el=$('#toast');if(el.classList.contains('short'))el.hidden=true;
 const focus=document.activeElement;
 if(focus?.cancelSize&&e.target!==focus)focus.blur()
},true);
let popExit=null;
function closePop(cancel=false){
 const finish=popExit;popExit=null;
 const p=$('#pop');if(p.hidden&&!finish)return;
 p.hidden=true;p.replaceChildren();finish?.(cancel===true)
}
function pop(anchor,html,above=false){
 if(popExit)closePop();
 const p=$('#pop');p.innerHTML=html;p.hidden=false;
 const r=anchor instanceof Element?anchor.getBoundingClientRect():anchor;
 let yy=(above||r.bottom+6+p.offsetHeight>innerHeight-8)?r.top-p.offsetHeight-7:r.bottom+7;
 p.style.top=clamp(yy,6,innerHeight-p.offsetHeight-6)+'px';
 p.style.left=clamp(r.left,10,innerWidth-10-p.offsetWidth)+'px';
}
function menu(anchor,items,above=false){
 pop(anchor,items.map((v,i)=>v?`<button class="listItem" data-m="${i}">${icon(v[0])}${esc(v[1])}${v[3]?'<span class="space"></span><kbd>'+esc(v[3])+'</kbd>':''}</button>`:'<hr>').join(''),above)
 $$('#pop [data-m]').forEach(el=>el.onclick=()=>{let fn=items[+el.dataset.m][2];closePop();fn()})
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#pop')&&!(e.target.closest('#layoutBtn')&&$('#dockMenu')))closePop()},true);
const dlg=$('#dlg');
function dialog(title,html,foot=''){closePop();pause();dlg.oncancel=null;dlg.innerHTML=`<div class="row"><h2>${esc(title)}</h2><span class="space"></span><button class="icon" id="closeDlg" title="关闭">${icon('X')}</button></div>${html}${foot?'<div class="row"><div class="space"></div>'+foot+'</div>':''}`;on('#closeDlg',()=>dlg.close());if(!dlg.open)dlg.showModal()}
function confirmAction(t,txt,ok,fn){dialog(t,'<p>'+esc(txt)+'</p>',`<button class="outline" id="cancel">取消</button><button class="primary" id="ok">${esc(ok)}</button>`);on('#cancel',()=>dlg.close());on('#ok',()=>{dlg.close();fn()})}
let P,buffer,analysis,media={},bitmaps={},frame=0,index=0,view='work',tab='shot',playing=false,volume=1,rate=1,ctx,gain,source,baseTime,basePos,looping=null,rangeIn=null,rangeOut=null,zoomSec=36.75,offset=0,spectral=false,snap=true,chosenCut=null,chosenAct=null,suggest=true,density=1,activeDrag=false,busy=false;
const transitions={cut:'硬切',dissolve:'叠化',black:'淡黑',white:'淡白',wipe:'横向擦除',custom:'自定义'};

const freshTr=()=>({type:'cut',frames:0,note:''});
const shotDefaults=start=>({id:id(),start,refs:[],name:'',desc:'',caption:'',mode:'image',fit:'cover',pos:'center',scale:'未设置',motion:'未设置',transition:freshTr()});
function blank(start){const s=shotDefaults(start);initArt(s);return s}
function createProject(title='未命名分镜',artist=''){
 return {title,artist,fps:30,width:1920,height:1080,shots:[blank(0)],actions:[],ignored:[]}
}
const fps=()=>P.fps, last=()=>projectFrames(buffer.length,fps()), shots=()=>P.shots, shot=()=>P.shots[index], endAt=i=>P.shots[i+1]?.start??last(), ftime=f=>f/fps(), sec=()=>ftime(frame), curDur=i=>displayEnd(i)-ftime(shots()[i].start),frameAt=t=>clamp(Math.round(t*fps()),0,last()-1);
function at(f){let a=0,b=shots().length;while(b-a>1){let m=(a+b)>>1;if(shots()[m].start<=f)a=m;else b=m}return a}
function ensureBitmap(k,v){return new Promise((r,j)=>{if(bitmaps[k]?.complete)return r();let im=new Image();im.onload=()=>{bitmaps[k]=im;r()};im.onerror=()=>j(Error('有图片无法解码'));im.src=v})}
const imgsReady=()=>Promise.all([...new Set(shots().flatMap(s=>s.refs))].map(k=>ensureBitmap(k,media[k])));
function effective(i){
 const s=shots()[i], t=s.transition;
 if(!shots()[i+1]||t.type==='cut'||t.type==='custom')return 0;
 const n=Math.min(t.frames,endAt(i)-s.start,endAt(i+1)-endAt(i));return n<2?0:n
}
function transitionAt(f,i){
 for(let j=Math.max(0,i-1);j<=i;j++){let n=effective(j);if(n<2)continue;
 let st=endAt(j)-Math.floor(n/2),type=shots()[j].transition.type;if(f>=st&&f<st+n){let p=(f-st)/n;if(type==='black'||type==='white'){let b=endAt(j);p=f<=b?.5*(f-st)/(b-st):.5+.5*(f-b)/(st+n-b)}return {j,p,type}}}
}
function draw(c,f,title=drawFrameTitle){
 let i=at(f),t=transitionAt(f,i);if(!t){drawShot(c,shots()[i],false);title(c,shots()[i]);return}
 let {j,p,type}=t,w=c.canvas.width,h=c.canvas.height;c.save();
 if(type==='black'||type==='white'){drawShot(c,shots()[j+(p>=.5?1:0)],false);c.globalAlpha=1-Math.abs(2*p-1);c.fillStyle=type==='black'?'black':'white';c.fillRect(0,0,w,h)}
 else{drawShot(c,shots()[j],false);if(type==='wipe'){c.beginPath();c.rect(0,0,w*p,h);c.clip()}else c.globalAlpha=p;drawShot(c,shots()[j+1],false)}
 c.restore();title(c,shots()[i])
}
let pin=null,rafPlay=0,joinKey=null;
const monitor=$('#preview').getContext('2d',{alpha:false});let prevFrameKey,inspectStill=null;
function display(force=false){
 const editing=canvasEditing(),still=editing||(!playing&&tab==='shot'&&inspectStill===shot()&&frame===shot().start);
 const key=still?'edit'+shot().id:transitionAt(frame,index)?'f'+frame:shot().id;
 if(force||prevFrameKey!==key){if(still)drawShot(monitor,shot());else draw(monitor,frame);prevFrameKey=key}
 showMonitorNote(shot(),index);$('#now').textContent=stamp(sec());moveHead();highlightScript();drawControls()
}
function position(f,follow=false,deferPaint=false,inspect=null){
 inspectStill=inspect;
 frame=clamp(Math.round(f),0,last()-1);let k=at(frame);
 if(k!==index){resetCanvasUI();index=k;if(playing&&tab!=='trans'){chosenCut=chosenAct=null}if(pin===null||tab!=='trans')renderProps();else renderArtPanel();if(!deferPaint){renderWave();$$('.clip').forEach(el=>el.classList.toggle('current',+el.dataset.i===k));syncPicks()}}
 if(follow&&(sec()<offset||sec()>=offset+zoomSec)){offset=boundOffset(sec()-zoomSec*(playing?.06:.36));renderTimeline()}
 display()
}
function seek(f,follow=true){position(f,follow);if(playing)startAudio()}
function go(k,openTab='shot'){
 if(k<0||k>=shots().length)return;
 if(openTab==='trans')return openJoin(k);
 audioSelection=null;hideAudioRange();clearPicks();tab='shot';pin=joinKey=null;chosenCut=chosenAct=null;stopLoop();
 position(shots()[k].start,true,false,shots()[k]);if(playing)startAudio();
 renderProps();renderTimeline()
}
function switchPlay(){if(playing)pause();else{if(frame>=last()-1)position(0,true);else if(sec()<offset||sec()>=offset+zoomSec)position(frame,true);if(looping&&(frame<looping[0]||frame>=looping[1]))position(looping[0],true);startAudio()}}
function muteSrc(){if(source){try{source.stop()}catch{}source.disconnect();source=null}}
function startAudio(){
 inspectStill=null;hideScriptPeek();
 if(canvasEditing()){resetCanvasUI();renderProps();display(true)}
 muteSrc();basePos=sec();
 if(soundClips().some(soundAudible)){
  audioOutput();gain.gain.value=volume;
  baseTime=ctx.currentTime+.012;
  source=playSoundTimeline(samplesAt(frame),baseTime,rate,looping)
 }else baseTime=performance.now()/1000;
 if(!playing){playing=true;document.body.classList.add('playing');if(looping&&$('#transPlay'))$('#transPlay').innerHTML=icon('Repeat')+'结束循环';$('#play').innerHTML=icon('Pause');rafPlay=requestAnimationFrame(tick)}
}
function tick(){if(!playing)return;let t=basePos+Math.max(0,(source?ctx.currentTime:performance.now()/1000)-baseTime)*rate;
 if(looping){let start=ftime(looping[0]),stop=Math.min(buffer.duration,ftime(looping[1]));if(t>=stop)t=start+(t-stop)%(stop-start)}
 if(t>=buffer.duration){pause();position(last()-1,true);return}
 // Follow an on-screen playhead crossing an edge. Leave an intentional pan alone.
 const follow=sec()>=offset&&sec()<offset+zoomSec;
 position(Math.floor(t*fps()),follow);rafPlay=requestAnimationFrame(tick)
}
function pause(){const refresh=playing;cancelAnimationFrame(rafPlay);playing=false;document.body.classList.remove('playing');if(looping&&$('#transPlay'))$('#transPlay').innerHTML=icon('Repeat')+'继续试听';muteSrc();$('#play').innerHTML=icon('Play');if(refresh)display()}
function stopLoop(){let was=looping;looping=null;if(tab!=='trans')pin=joinKey=null;$('#loop').classList.remove('on');if(was&&playing)startAudio();if(was&&tab==='trans')renderProps()}
function multipleRange(){return rangeIn!==null&&rangeOut!==null&&rangeOut>rangeIn}
function loop(a,b){looping=[a,b];$('#loop').classList.add('on');position(a,true);startAudio()}
function toggleLoop(){if(looping)stopLoop();else multipleRange()?loop(rangeIn,rangeOut):loop(shot().start,endAt(index))}
on('#play',switchPlay);on('#prev',()=>jumpPoint(-1));on('#next',()=>jumpPoint(1));
on('#forward',()=>step(1));on('#back',()=>step(-1));on('#loop',toggleLoop)
on('#speed',()=>menu($('#speed'),[.5,.75,1,1.25,1.5,2].map(s=>[s===rate?'Check':'Timer',s+'×',()=>{rate=s;$('#speed').textContent=s+'×';if(playing)startAudio()}])));
on('#mute',()=>{volume=1-volume;if(gain)gain.gain.value=volume;$('#mute').innerHTML=icon(volume?'Volume2':'VolumeX')})
on('#guideBtn',()=>{$('#guides').hidden=!$('#guides').hidden;$('#guideBtn').classList.toggle('on',!$('#guides').hidden)});
function fullscreen(){if(document.fullscreenElement)return document.exitFullscreen();if($('#screenPanel').hidden)togglePane('screen',true);$('.screen').requestFullscreen().catch(()=>toast('浏览器未开启全屏权限'))}
on('#full',fullscreen);
document.addEventListener('fullscreenchange',()=>$('#full').innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize'))
let undoStack=[],redoStack=[];
function snapshot(){return {project:JSON.stringify(P),frame,rangeIn,rangeOut,offset,zoomSec,audioSelection,soundRange:soundRange&&{...soundRange},soundIds:sourceKeys(P)}}
function buttons(){$('#undo').disabled=!undoStack.length;$('#redo').disabled=!redoStack.length}
function record(){
 const expire=redoStack.length||undoStack.length>=75;
 undoStack.push(snapshot());if(undoStack.length>75)undoStack.shift();redoStack=[];
 if(expire)releaseUnusedSound();
 buttons()
}
function changed(props=true){
 $('#songTitle').textContent=P.title;$('#artist').textContent=P.artist;document.title=P.title+' · CUTLINE v0.1.0 音乐分镜工作台';
 index=at(frame);if(props)renderProps();display(true);renderTimeline();if(view==='board')renderBoard();scheduleSave();renderScript()
}
function undo(again=false){let from=again?redoStack:undoStack,to=again?undoStack:redoStack;if(!from.length)return;
 const focus=artUI.focus,owner=artUI.owner,sel=artUI.selected;
 pause();stopLoop();clearPicks();resetCanvasUI();to.push(snapshot());
 const prev=from.pop(),restored=JSON.parse(prev.project);
 const recompose=P.fps!==restored.fps||JSON.stringify(P.sequence)!==JSON.stringify(restored.sequence);
 P=restored;syncProjectCanvas();rangeIn=prev.rangeIn??null;rangeOut=prev.rangeOut??null;frame=clamp(prev.frame,0,Number.MAX_SAFE_INTEGER);chosenCut=chosenAct=null;
 rememberGuidance();
 audioSelection=prev.audioSelection??null;hideAudioRange();soundRange=prev.soundRange||null;revealSoundId=audioSelection;
 if(recompose){zoomSec=prev.zoomSec;offset=prev.offset;useSound(compileSound(P,soundBank))}
 frame=clamp(frame,0,last()-1);offset=boundOffset(offset);
 if(focus&&view==='work'&&shots()[at(frame)].id===owner){
  artUI.focus=true;artUI.owner=owner;artUI.selected=sel
 }
 buttons();changed();position(frame,true)}
on('#undo',()=>undo());on('#redo',()=>undo(true))
function optionList(arr,x){return arr.map(s=>`<option ${x===s?'selected':''}>${esc(s)}</option>`).join('')}
function thumb(s,i){
 const src=srcImg(s),name=s.name.trim()||'未命名镜头';
 return '<div class="joinPreview" title="'+esc(code(i)+' '+s.name)+'"><div class="sceneImg">'+(src?'<img src="'+src+'" alt="">':'')+'</div><span>'+esc(name)+'</span></div>'
}
function bindText(sel,obj,key,callback){
 let el=$(sel);if(!el)return;let captured=false;
 el.onfocus=()=>{pause();captured=false};
 el.oninput=()=>{if(!captured){record();captured=true}obj[key]=el.value;callback?.();descriptionChanged(obj,key);syncScriptInput(obj,key);if(key==='name'||key==='desc')refreshClipLabel(obj);display(true);scheduleSave()};
 el.onblur=()=>{if(captured){renderStrip();if(key==="desc")scriptPoster(index)}}
}
function renderProps(){
 if(tab==='trans'&&joinKey&&!shots().some(s=>s.id===joinKey))tab='shot';
 if(tab!=='trans'){joinKey=pin=null}
 else pin=joinIndex();
 document.body.classList.toggle('onJoin',tab==='trans'&&shots().length>1);
 renderArtPanel();
 const pn=$('#props'),i=tab==='trans'?pin:index,s=shots()[i];
 const preserve=pn.dataset.id===s.id+tab?($('.joinEditor')||pn).scrollTop:0;pn.dataset.id=s.id+tab;
 $('#shotTab').classList.toggle('active',tab==='shot');$('#transTab').classList.toggle('active',tab==='trans');
 $('#shotTab').setAttribute('aria-pressed',tab==='shot');$('#transTab').setAttribute('aria-pressed',tab==='trans');
 $('#lshot').disabled=!i;$('#rshot').disabled=i===shots().length-1;
 if(tab==='shot')editShotPanel(pn,s,i);
 else if(i+1<shots().length)renderJoin(pn,s,i);
 else pn.innerHTML='<div class="singleJoin"><b>还没有相邻镜头</b><p>在时间轴上按 C 切镜，点击两镜之间的加号即可设计转场。</p></div>';
 ($('.joinEditor')||pn).scrollTop=preserve
}
function showTrans(i){openJoin(i)}
on('#transTab',()=>{
 if(tab==='trans')return;
 // At the first frame of a new shot, the playhead is on its incoming cut.
 const incoming=index>0&&frame===shot().start;
 openJoin(incoming?index-1:Math.min(index,Math.max(0,shots().length-2)))
});
on('#shotTab',()=>{if(tab==='trans')editAtShot(index)});
on('#lshot',()=>go(index-1));on('#rshot',()=>go(index+1));
let targetImage=0,multiAssign=false,replaceImageId=null;
function openImages(i,many=false,replace=null){pause();targetImage=i;multiAssign=many;replaceImageId=replace;$('#imageIn').click()}
function asURL(file){return new Promise((r,j)=>{let fd=new FileReader();fd.onload=()=>r(fd.result);fd.onerror=()=>j(Error('素材读取失败'));fd.readAsDataURL(file)})}
async function addImages(files,i,many=false,replace=null){
 if(busy||!P||activeDrag)return;
 if(view==='work'&&tab==='trans')return toast('先选择要编辑的镜头，再添加图片');
 const imgs=Array.from(files).filter(f=>f.type.startsWith('image/'));if(!imgs.length)return toast('请使用可读取的静态图片');
 leavePen();pause();let list=[];const base=shots()[i];loading(true,'正在导入参考图…');
 try{for(let file of imgs){
 const k=id(),data=await asURL(file);await ensureBitmap(k,data);const im=bitmaps[k];
 if(!/^image\/(jpeg|png)$/.test(file.type)||Math.max(im.width,im.height)>4096){
 let r=Math.min(1,4096/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=im.width*r;c.height=im.height*r;c.getContext('2d').drawImage(im,0,0,c.width,c.height);media[k]=c.toDataURL('image/png');delete bitmaps[k];await ensureBitmap(k,media[k])
 }else media[k]=data;list.push(k)
 }
 if(base!==shots()[i])return toast('镜头已改变，请重新放入图片');record();
 if(many){
  list.slice(0,shots().length-i).forEach((k,n)=>installPicture(shots()[i+n],k,'base'));
  toast('已按顺序放入 '+Math.min(list.length,shots().length-i)+' 个镜头')
 }else{
  let layer;for(const [n,k] of list.entries())layer=installPicture(base,k,n===0?replace:null);
  if(view==='work'&&i===index){resetCanvasUI();artUI.owner=base.id;artUI.selected=layer.id;artUI.focus=true}
 }
 changed();if(!many&&view==='work'&&i===index&&!artFolded)revealArtControls()
 }catch(error){console.error(error);toast('图片无法解码，请换用 PNG 或 JPG')}finally{loading(false)}
}
$('#imageIn').onchange=e=>{addImages(e.target.files,targetImage,multiAssign,replaceImageId);e.target.value=''}
document.addEventListener('paste',e=>{if(!busy&&P&&!dlg.open&&e.clipboardData.files.length){
 if(e.target.closest('input,textarea')&&e.clipboardData.types.includes('text/plain'))return;
 const row=e.target.closest('[data-script]');if(row&&e.clipboardData.types.includes('text/plain'))return;
 e.preventDefault();addImages(e.clipboardData.files,row?+row.dataset.script:index)}});
function clearImportTarget(){
 $('#projectHome').classList.remove('dragging');$('#stage').classList.remove('dragging');$('#audioDrop').hidden=true
}
document.addEventListener('dragover',e=>{
 e.preventDefault();
 if(dlg.open||busy||!e.dataTransfer.types.includes('Files'))return;
 if(!current){$('#projectHome').classList.add('dragging');return}
 const audio=Array.from(e.dataTransfer.items).some(v=>v.kind==='file'&&v.type.startsWith('audio/'));
 const mark=$('#audioDrop'),over=!!e.target.closest('#tracks');
 mark.hidden=!audio||!over||e.shiftKey;
 if(!mark.hidden){
  const pos=sampleAtPointer(e.clientX,e.altKey);
  mark.style.left=clamp(fraction(sampleSeconds(pos)),0,1)*100+'%';
  mark.classList.toggle('flip',fraction(sampleSeconds(pos))>.8);
  mark.firstElementChild.textContent='放入音频　'+stamp(sampleSeconds(pos))
 }
 $('#stage').classList.toggle('dragging',!over&&!audio&&tab==='shot'&&!storyPanel.contains(e.target));
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)clearImportTarget()});
document.addEventListener('dragend',clearImportTarget);
document.addEventListener('drop',e=>{e.preventDefault();clearImportTarget();if(dlg.open||busy||activeDrag)return;const files=e.dataTransfer.files,f=files[0];if(!f)return;leavePen();
 if(acceptAudioFile(f)){
  const list=[...files].filter(acceptAudioFile);prepareSound();
  if(!current)return newMusic(list);
  const at=e.target.closest('#tracks')&&!e.shiftKey?sampleAtPointer(e.clientX,e.altKey):null;
  return addMusic(list,at)
 }
 if(/\.cutline$/i.test(f.name))return openFiles([...files].filter(v=>/\.cutline$/i.test(v.name)));
 if(!P)return toast('请先导入音乐、新建静音工程或打开工程');
 const el=e.target.closest('[data-shot],[data-script]');const i=el?+(el.dataset.shot??el.dataset.script):index;if(view==='work'&&el&&(el.hasAttribute('data-shot')||tab==='trans'))go(i);addImages(files,i,e.shiftKey)});
function editAtShot(i){
 if(!shots()[i]||busy||activeDrag)return;
 pause();stopLoop();
 if(view!=='work'||reviewing)setView('work',false);
 go(i);pickAnchor=i
}
function setView(v,asReview=false){
 if(!P)return;
 const nextReview=v==='work'&&asReview;
 if(view==='work'&&!storyPanel.hidden&&!busy){scriptScroll=scriptList.scrollTop;rememberReading()}
 pause();stopLoop();closePop();resetCanvasUI();
 if(reviewing!==nextReview){
  savePanes();
  if(!busy){
   if(nextReview)parkedEditor={zoomSec,offset};
   else if(parkedEditor){
    zoomSec=clamp(parkedEditor.zoomSec,minZoom(),buffer.duration);
    offset=boundOffset(parkedEditor.offset);parkedEditor=null
   }
  }
  restoreDock(nextReview);artFolded=hiddenPanes.has('art')
 }
 if(nextReview||v==='board'){
  tab='shot';pin=joinKey=null;chosenCut=chosenAct=null;audioSelection=null;hideAudioRange();clearPicks()
 }
 view=v;
 document.body.classList.toggle('review',nextReview);
 if(!nextReview)document.body.classList.remove('reviewMini');
 for(const [key,on] of [['workTab',v==='work'&&!nextReview],['reviewTab',nextReview],['allTab',v==='board']]){
  const button=$('#'+key);button.classList.toggle('active',on);button.setAttribute('aria-pressed',on)
 }
 $('#returnEdit').hidden=!nextReview;
 $('#desk').hidden=v!=='work';$('#board').hidden=v!=='board';$('#layoutBtn').hidden=v!=='work';
 if(v==='board')renderBoard();
 else{
  if(!busy&&(sec()<offset||sec()>=offset+zoomSec))offset=boundOffset(sec()-zoomSec*.36);
  fitPanes();renderProps();renderTimeline();renderScript();
  restoreReading();
  display(true)
 }
 if(!busy)savePosition()
}
on('#workTab',()=>setView('work'));on('#reviewTab',()=>setView('work',true));
on('#returnEdit',()=>setView('work'));on('#allTab',()=>setView('board'));

function compareTiming(i){
 pause();stopLoop();
 const original=endAt(i),min=Math.max(shots()[i].start+1,original-Math.round(fps()*2)),max=Math.min(endAt(i+1)-1,original+Math.round(fps()*2));
 if(min===max)return toast('这两个镜头之间没有调整空间');
 const start=Math.max(shots()[i].start,min-Math.round(.85*fps())),end=Math.min(endAt(i+1),max+Math.round(.85*fps()));
 const alt={...P,shots:P.shots.slice()};alt.shots[i+1]={...alt.shots[i+1]};
 let b=clamp(original+Math.round(fps()),min,max),which='A',src=null,when=0,raf=0,f=start;
 dialog('比较切点',`<canvas id="abView" width="${scaledCanvasSize(AW,AH,960).width}" height="${scaledCanvasSize(AW,AH,960).height}" style="width:100%;max-height:54vh;object-fit:contain;background:black;display:block"></canvas>
 <div class="row" style="margin:12px 0"><button id="abPlay" class="icon">${icon('Play')}</button><span id="abTime" style="font:14px var(--mono)"></span><span class="space"></span><span class="muted">${code(i)} → ${code(i+1)}　/　同段音乐循环</span></div>
 <div class="seg"><button id="abA" style="flex:1">A 原切点</button><button id="abB" style="flex:1">B 试切点</button></div>
 <div class="row" style="margin:18px 0 10px"><button class="icon" id="earlier">${icon('Minus')}</button><input type="range" id="abSlider" min="${min}" max="${max}" value="${b}"><button class="icon" id="later">${icon('Plus')}</button></div>
 <p class="tip" id="abNote"></p>`,'<button id="abCancel" class="outline">保留 A</button><button id="abUse" class="primary">采用 B</button>');
 const canvas=$('#abView'),cc=canvas.getContext('2d'),slider=$('#abSlider');
 function show(){
  if(!dlg.open)return;let temp=P;try{if(which==='B')P=alt;draw(cc,f)}finally{P=temp}
  $('#abTime').textContent=stamp(ftime(f))+'  /  '+which+'  ·  '+code((which==='B'?f>=b:f>=original)?i+1:i)
 }
 function stop(){cancelAnimationFrame(raf);if(src){src.stop();src.disconnect();src=null}if($('#abPlay'))$('#abPlay').innerHTML=icon('Play')}
 function play(){
  if(src)return stop();
  audioOutput();gain.gain.value=volume;src=ctx.createBufferSource();src.buffer=sequencePCM(samplesAt(start),samplesAt(end));src.loop=true;src.loopStart=0;src.loopEnd=src.buffer.duration;src.connect(gain);
  let total=src.loopEnd-src.loopStart;when=ctx.currentTime;src.start(0,src.loopStart);$('#abPlay').innerHTML=icon('Pause');
  function sync(){if(!src||!dlg.open)return;f=Math.min(end-1,start+Math.floor(((ctx.currentTime-when)%total)*fps()));show();raf=requestAnimationFrame(sync)}
  sync()
 }
 function set(w){which=w;b=+slider.value;alt.shots[i+1].start=b;
  $('#abA').textContent='A 原切点　'+stamp(ftime(original));$('#abB').textContent='B 试切点　'+stamp(ftime(b));
  $('#abA').classList.toggle('active',w==='A');$('#abB').classList.toggle('active',w==='B');
  $('#abNote').textContent='B '+(b===original?'与原切点相同':(b>original?'推迟 ':'提前 ')+Math.abs(b-original)+' 帧（'+ftime(Math.abs(b-original)).toFixed(2)+' 秒）')+'。点 A 或 B 试听，只改变两镜的分界。';
  if(!src)f=original;show()
 }
 on('#abA',()=>{set('A');if(!src)play()});on('#abB',()=>{set('B');if(!src)play()});on('#abPlay',play);slider.oninput=()=>set('B');
 on('#earlier',()=>{slider.stepDown();set('B')});on('#later',()=>{slider.stepUp();set('B')});
 on('#abCancel',()=>dlg.close());on('#abUse',()=>{stop();dlg.close();if(b!==original){record();shiftCut(i+1,b)}showTrans(i);toast('已采用 B 切点　'+stamp(ftime(b)))});
 dlg.addEventListener('close',stop,{once:true});set('A');play()
}
