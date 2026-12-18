// Each record has its own metadata, document, source media and local view.
// Keep the v1 database (and its original path-only key) readable during upgrades.
let database,current=null,dirty=false,saveTimer,saveRevision=0,projectFolder=null;
const dbKey=location.pathname;
const library=new Map(),sleeping=new Map(),assetLists=new Map(),fileLinks=new Map(),storageFaults=new Set();
let openIds=[],lastTouch=0;
const saveTokens=new WeakMap();
const dbPart=(part,uid)=>uid?[dbKey,part,uid]:[dbKey,part];
const touchTime=()=>lastTouch=Math.max(Date.now(),lastTouch+1);
function openDB(){
 return new Promise((resolve,reject)=>{
  const q=indexedDB.open('cutline-workspace-v1',1);
  q.onupgradeneeded=()=>q.result.createObjectStore('project');
  q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)
 })
}
function dbRead(key,all=false){
 return new Promise((resolve,reject)=>{
  const store=database.transaction('project').objectStore('project');
  const q=all?store.getAll(key):store.get(key);
  q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)
 })
}
function dbWrite(pairs,deletes=[]){
 return new Promise((resolve,reject)=>{
  const t=database.transaction('project','readwrite'),store=t.objectStore('project');
  t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('草稿未写入'));
  try{
   for(const [key,value] of pairs)store.put(value,key);
   for(const key of deletes)store.delete(key);
   // Send the transaction to storage before a pagehide can tear down the event loop.
   t.commit?.()
  }catch(error){t.abort();reject(error)}
 })
}
function rememberLink(part,handle,uid){
 const key=dbPart(part,uid);
 if(!database)return;
 return dbWrite(handle?[[key,handle]]:[],handle?[]:[key]).catch(()=>toast('本次可用，重开工作台后需要重新选择文件或目录'))
}
function usedImages(){
 return Object.fromEntries(projectImageKeys(P).map(k=>[k,media[k]]))
}
function saveStatus(t,ic='CheckCheck'){
 $('#saved').innerHTML=icon(ic)+esc(t)
}
function reflectStatus(){
 if(!current){$('#saved').textContent='';return}
 const el=$('#saved'),linked=fileLinks.has(current.id);
 el.title=linked?(current.modified?'有改动，保存时会另编版本 · 上一版 ':'已保存到 ')+current.fileName:'浏览器草稿仅保留在本机。按 Ctrl + S 保存为独立工程文件';
 if((!database||storageFaults.has(current.id))&&(!linked||current.modified))saveStatus('请保存工程文件','Info');
 else if(dirty)saveStatus('正在保存草稿','Timer');
 else if((linked||current.fileName)&&!current.modified)saveStatus('已保存'+(parseRevision(current.fileName).number?' · '+versionTag(parseRevision(current.fileName).number):'到文件'));
 else saveStatus('本机草稿已保存')
}
// Store a small thumbnail with the index, so searching never decodes whole projects.
function updateCover(){
 const s=hasArtwork(shot())?shot():shots().find(hasArtwork),key=s?artSignature(s):null;
 if(!key){delete current.cover;delete current.coverKey;return}
 if(current.coverKey===key&&current.cover)return;
 const c=document.createElement('canvas');Object.assign(c,scaledCanvasSize(AW,AH,152));
 try{
  drawShot(c.getContext('2d'),s,false);
  current.cover=c.toDataURL('image/jpeg',.78);current.coverKey=key
 }catch{delete current.cover;delete current.coverKey}
}
function viewState(){
 return {...writingState(),frame:frame,view,review:reviewMode(),parkedEditor,joinKey,tab,rangeIn,rangeOut,offset:offset,zoomSec:zoomSec,spectral,snap,suggest,density,chosenCut,act:P.actions.indexOf(chosenAct),
  folded:[...folded],picks:[...picked],anchor:pickAnchor,boardY:$('#board').scrollTop,propsY:$('#props').scrollTop,artY:$('#artScroll')?.scrollTop||0}
}
function indexPair(){
 return [dbPart('tabs'),{ids:openIds,active:current?.id||null}]
}
function saveTabs(){
 if(!database)return;
 return dbWrite([indexPair()]).catch(()=>toast('标签顺序未保存，请检查本机存储空间'))
}
function savePosition(){
 if(!database||!current)return;
 const old=current.coverKey;updateCover();
 const pairs=[[dbPart('view',current.id),viewState()]];
 if(old!==current.coverKey)pairs.push([dbPart('meta',current.id),current]);
 return dbWrite(pairs).catch(()=>{})
}
function scheduleSave(){
 if(!current)return;
 clearTimeout(saveTimer);dirty=true;saveRevision++;
 const renamed=current.title!==P.title;
 current.modified=true;current.title=P.title;current.count=shots().length;current.touched=touchTime();
 reflectStatus();if(renamed)renderTabs(true);else refreshTab(current);
 // Coalesce pointer moves, but start text and edit commits in the input event itself.
 if(activeDrag)saveTimer=setTimeout(persist,180);else persist()
}
// IndexedDB clones each value here, while the correct project's globals are bound.
// A later completion must not clear a newer edit or another tab's pending save.
async function persist(){
 clearTimeout(saveTimer);
 if(!current||!dirty)return true;
 const record=current,uid=record.id,revision=saveRevision,token={};
 saveTokens.set(record,token);
 try{
  if(!database)throw Error('存储不可用');
  updateCover();
  const imageKeys=projectImageKeys(P).sort();
  const signature=JSON.stringify(imageKeys);
  const pairs=[[dbPart('meta',uid),record],[dbPart('project',uid),P],[dbPart('view',uid),viewState()],indexPair()];
  const music=soundSignature(P);
  // Pending writes may add or remove sources. Until the newest transaction
  // commits, a fast undo must not treat the old on-disk snapshot as current.
  if(savedSoundIds.get(uid)!==music){
   savedSoundIds.delete(uid);pairs.push([dbPart('audio',uid),audioForStorage()])
  }
  if(assetLists.get(uid)!==signature){
   assetLists.delete(uid);
   const refs=usedImages();

   pairs.push([dbPart('media',uid),refs])
  }
  await dbWrite(pairs);
  if(saveTokens.get(record)!==token)return true;
  savedSoundIds.set(uid,music);assetLists.set(uid,signature);storageFaults.delete(uid);
  if(current===record&&revision===saveRevision){dirty=false;reflectStatus()}
  return true
 }catch(error){
  if(saveTokens.get(record)!==token)return false;
  storageFaults.add(uid);
  if(current===record){reflectStatus();refreshTab(record)}
  return false
 }
}
function flushVisible(){
 if(!current)return;
 if(dirty)persist();else savePosition()
}
addEventListener('pagehide',flushVisible);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushVisible()});
addEventListener('beforeunload',e=>{
 if(storageFaults.size&&[...storageFaults].some(uid=>library.get(uid)?.modified)){
  e.preventDefault();e.returnValue=''
 }
});
function newRecord(p,extra={}){
 return {id:id(),title:p.title,count:p.shots.length,touched:touchTime(),duration:0,modified:false,...extra}
}
function cachedProject(){
 return {project:P,bank:soundBank,media,bitmaps,buffer,analysis,undo:undoStack,redo:redoStack,ui:viewState()}
}
async function parkProject(){
 if(!current)return;
 const uid=current.id;
 sleeping.set(uid,cachedProject());
 if(dirty)await persist();else await savePosition()
}
function releaseOldAudio(){
 // Retain hot audio for the last two background tabs. Older tabs keep their
 // original bytes and their own undo history and can be decoded on demand.
 const warm=[...sleeping.keys()].reverse().filter(uid=>openIds.includes(uid)).slice(0,2);
 for(const [uid,doc] of sleeping){
  if(warm.includes(uid))continue;
  doc.buffer=null;doc.analysis=null;doc.bitmaps=null;
  for(const f of doc.bank.values()){f.pcm=null;f.features=null}
 }
}
async function readRecord(record){
 const uid=record.id;
 if(sleeping.has(uid))return sleeping.get(uid);
 if(!database)throw Error('本机草稿不可用，请打开 .cutline 文件');
 const [project,audio,imgs,ui]=await Promise.all([
  dbRead(dbPart('project',uid)),dbRead(dbPart('audio',uid)),
  dbRead(dbPart('media',uid)),dbRead(dbPart('view',uid))
 ]);
 if(!project)throw Error('草稿不完整，请从工程文件打开');
 if(project.sequence&&audio)savedSoundIds.set(uid,soundSignature(project));
 const media={...imgs};
 assetLists.set(uid,JSON.stringify(projectImageKeys(project).sort()));
 return {project,audio,media,ui}
}
async function decodeRecord(doc){
 if(doc.buffer&&doc.analysis&&doc.bitmaps)return;
 await decodeSoundDocument(doc);
 validate(doc.project,doc.media,doc.buffer.duration);
 const temp=Object.create(null);
 await Promise.all(projectImageKeys(doc.project).map(async k=>{
  const im=new Image();im.src=doc.media[k];await im.decode();temp[k]=im
 }));
 doc.bitmaps=temp
}
function bindRecord(record,doc){
 hideAudioRange();revealSoundId=null;audioLane.scrollTop=0;
 const u=doc.ui||{};
 current=record;P=doc.project;soundBank=doc.bank;audioSelection=null;buffer=doc.buffer;analysis=doc.analysis;media=doc.media;bitmaps=doc.bitmaps;
 undoStack=doc.undo||[];redoStack=doc.redo||[];buttons();
 looping=pin=null;$('#loop').classList.remove('on');hidePointLabel();$('#head').classList.remove('stuck');$('#head span').hidden=true;
 frame=Number.isInteger(u.frame)?clamp(u.frame,0,last()-1):0;index=at(frame);
 tab=u.tab==='trans'?'trans':'shot';joinKey=tab==='trans'&&typeof u.joinKey==='string'?u.joinKey:null;
 parkedEditor=u.review&&Number.isFinite(u.parkedEditor?.zoomSec)&&Number.isFinite(u.parkedEditor?.offset)?{...u.parkedEditor}:null;
 zoomSec=clamp(Number.isFinite(u.zoomSec)?u.zoomSec:36.75,minZoom(),buffer.duration);
 offset=boundOffset(Number.isFinite(u.offset)?u.offset:0);
 spectral=u.spectral===true;snap=u.snap!==false;suggest=u.suggest!==false;density=[0,1,2].includes(u.density)?u.density:1;
 const validFrame=v=>Number.isInteger(v)&&v>=0&&v<=last()?v:null;
 rangeIn=validFrame(u.rangeIn);rangeOut=validFrame(u.rangeOut);
 chosenCut=Number.isInteger(u.chosenCut)&&u.chosenCut>0&&shots()[u.chosenCut]?u.chosenCut:null;
 chosenAct=Number.isInteger(u.act)?P.actions[u.act]||null:null;
 clearPicks();folded.clear();
 if(Array.isArray(u.folded))for(const g of u.folded)if(typeof g==='string')folded.add(g);
 if(Array.isArray(u.picks))for(const i of u.picks)if(Number.isInteger(i)&&shots()[i])picked.add(i);
 pickAnchor=Number.isInteger(u.anchor)&&shots()[u.anchor]?u.anchor:null;
 record.title=P.title;record.count=shots().length;record.duration=buffer.duration;record.touched=touchTime();resetCanvasUI();syncProjectCanvas();shots().forEach(migrateShot);updateCover();
 $('#songTitle').textContent=P.title;$('#artist').textContent=P.artist||'';$('#total').textContent=stamp(buffer.duration);
 document.title=P.title+' · CUTLINE v0.1.0 音乐分镜工作台';
 $('#projectHome').hidden=true;$('#projectHome').replaceChildren();document.body.classList.remove('noProject');
 $('#board').replaceChildren();$('#props').replaceChildren();$('#artBody').replaceChildren();strip.replaceChildren();prevFrameKey=inspectStill=null;overviewCache=null;
 rememberGuidance();restoreScript(u);setView(u.view==='board'?'board':'work',u.review===true);
 $('#props').scrollTop=Number.isFinite(u.propsY)?u.propsY:0;
 if($('#artScroll'))$('#artScroll').scrollTop=Number.isFinite(u.artY)?u.artY:0;
 $('#board').scrollTop=Number.isFinite(u.boardY)?u.boardY:0
}
async function activateRecord(record,incoming){
 if(current===record)return;
 // Decode and validate the incoming file before touching the current document.
 const doc=incoming||await readRecord(record);
 await decodeRecord(doc);
 await parkProject();
 library.set(record.id,record);sleeping.delete(record.id);
 if(!openIds.includes(record.id))openIds.push(record.id);
 dirty=!!incoming||storageFaults.has(record.id);saveRevision++;
 bindRecord(record,doc);renderTabs(true);reflectStatus();releaseOldAudio();
 if(dirty)await persist();
 else if(database){
  try{await dbWrite([indexPair(),[dbPart('meta',record.id),record]])}
  catch{storageFaults.add(record.id);dirty=true;reflectStatus()}
 }
}
function blockEditing(locked){
 busy=locked;
 for(const pane of $$('header,#projectBar,#desk,#board,#projectHome'))pane.inert=locked
}
async function projectTask(label,fn){
 if(busy||activeDrag||dlg.open)return false;
 closePop();pause();if(scrubSource){try{scrubSource.stop()}catch{}scrubSource=null}
 blockEditing(true);
 $('#loading span').textContent=label;$('#loading progress').value=0;
 const show=setTimeout(()=>{$('#loading').hidden=false},160);
 try{await fn();return true}
 catch(error){if(error.name!=='AbortError')toast('未能完成，'+error.message);return false}
 finally{clearTimeout(show);blockEditing(false);loading(false)}
}
function switchProject(uid){
 const record=library.get(uid);
 if(!record||busy||activeDrag)return;
 if(dlg.open)dlg.close();
 if(record===current){revealActiveTab();return}
 return projectTask('正在恢复工程…',()=>activateRecord(record))
}

function uniqueProjectName(base){
 const titles=new Set([...library.values()].map(r=>r.title));let name=base,i=1;
 while(titles.has(name))name=base+' ('+(++i)+')';return name
}
function newMusic(input){
 const files=Array.from(input?.name?[input]:input||[]);if(!files.length)return;
 return projectTask('正在导入音频…',async()=>{
  const {clips,bank,errors}=await readSoundFiles(files);
  const name=clips[0].name.replace(/\.[^.]+$/,'')||'新工程';
  const project=createProject(uniqueProjectName(name),'');
  project.sequence=newSequence(clips);
  await activateRecord(newRecord(project,{modified:true}),{project,bank,media:{},ui:{zoomSec:clips.length>1?sampleSeconds(audioEnd(clips)):Math.min(36.75,sampleSeconds(audioEnd(clips)))}});
  reportImported(clips,errors)
 })
}
function forkProject(empty=false,afterOpen=null){
 if(!current)return;
 return projectTask('正在准备工程…',async()=>{
  const base=P.title.replace(/ · (新编排|副本)( \(\d+\))?$/,'');
  const title=uniqueProjectName(base+(empty?' · 新编排':' · 副本'));
  const project=empty?createProject(title,P.artist):structuredClone(P);project.title=title;
  if(empty){
   project.width=P.width;project.height=P.height;project.fps=P.fps;project.sequence=structuredClone(P.sequence);
   project.sequence.pictureEnd=soundClips().length?0:P.sequence.pictureEnd
  }
  const doc={project,bank:copySoundBank(project),media:empty?{}:{...usedImages()},bitmaps:empty?{}:{...bitmaps},ui:empty?{}:viewState()};
  await activateRecord(newRecord(project,{modified:true}),doc);afterOpen?.()
 })
}
async function closeProject(uid,keepInMemory=false){
 if(!openIds.includes(uid)||busy||activeDrag)return;
 const record=library.get(uid);
 if(!keepInMemory&&storageFaults.has(uid)&&record.modified){
  dialog('本机草稿未能写入','<p>「'+esc(record.title)+'」的更改仅保留在本次会话中。刷新或退出浏览器前，请把它保存为 .cutline 文件。</p>',
   '<button id="keepMemory" class="outline">暂存到本次会话</button><button id="goSave" class="primary">前往保存</button>');
  on('#keepMemory',()=>{dlg.close();closeProject(uid,true)});
  on('#goSave',async()=>{dlg.close();await switchProject(uid);if(current?.id===uid)saveFile()});
  return
 }
 await projectTask('正在关闭标签…',async()=>{
  if(record===current){
   if(!keepInMemory&&dirty&&!await persist()&&record.modified)throw Error('无法自动保存，先按 Ctrl + S 保存工程');
   const i=openIds.indexOf(uid),next=openIds[i+1]||openIds[i-1];
   if(next)await activateRecord(library.get(next));
   else{
    await parkProject();current=null;dirty=false;saveRevision++;
    P=buffer=analysis=overviewCache=null;soundBank=new Map();audioSelection=null;media={};bitmaps={};undoStack=[];redoStack=[];clearPicks();folded.clear();
    $('#board').replaceChildren();$('#props').replaceChildren();$('#artBody').replaceChildren();strip.replaceChildren()
   }
  }
  openIds=openIds.filter(k=>k!==uid);
  if(!current)showProjectHome();
  if(database&&!storageFaults.has(uid)){sleeping.delete(uid);assetLists.delete(uid);savedSoundIds.delete(uid)}
  releaseOldAudio();renderTabs(true);await saveTabs()
 });
 if(current&&record.modified&&!openIds.includes(uid))toast('已关闭「'+record.title+'」标签，可从最近工程继续')
}
async function boot(){
 let session,legacy;
 busy=true;
 try{
  database=await openDB();
  const range=IDBKeyRange.bound(dbPart('meta'),[dbKey,'meta',[]]);
  const [rows,tabs]=await Promise.all([dbRead(range,true),dbRead(dbPart('tabs'))]);
  session=tabs;
  for(const record of rows){library.set(record.id,record);lastTouch=Math.max(lastTouch,record.touched)}
  openIds=[...new Set(session?.ids||[])].filter(k=>library.has(k));
  if(!session)legacy=await dbRead(dbKey);
  projectFolder=await dbRead(dbPart('folder')).catch(()=>null);
  await Promise.all(rows.filter(r=>r.fileName).map(async r=>{
   const handle=await dbRead(dbPart('file',r.id)).catch(()=>null);
   if(handle)fileLinks.set(r.id,handle)
  }))
 }catch{database=null}
 try{
  await prepareInterfaceFonts();
  if(legacy?.project){
   const doc={project:legacy.project,audio:legacy.audio,media:{...legacy.media}};
   await activateRecord(newRecord(doc.project,{modified:true}),doc)
  }else if(openIds.length){
   await activateRecord(library.get(openIds.includes(session?.active)?session.active:openIds[0]))
  }else showProjectHome();
 }catch(error){
  showProjectHome();
  dialog('未能恢复上次工程','<p>'+esc(error.message)+'</p><p>原来的草稿仍然保留。请从最近工程或 .cutline 文件重新打开。</p>')
 }finally{
  loading(false);renderTabs(true);reflectStatus();
  document.fonts.ready.then(()=>{if(P)display(true)})
 }
}
