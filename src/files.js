// V5 uses project pixel coordinates and a user-defined frame rate.
function packProject(revision=null){
 const {frame,zoomSec,offset,rangeIn,rangeOut,snap,spectral,suggest,density,scriptOpen,scriptScroll,view}=viewState();
 const workspace={frame,zoomSec:parkedEditor?.zoomSec??zoomSec,offset:parkedEditor?.offset??offset,rangeIn,rangeOut,snap,spectral,suggest,density,scriptOpen,scriptScroll,view};
 const data={'project.json':fflate.strToU8(JSON.stringify({version:5,editor:'CUTLINE v0.1.0',revision,project:P,workspace}))};
 for(const [k,bytes] of Object.entries(audioForStorage()))data['audio/'+k+'.bin']=bytes;
 for(const [k,v] of Object.entries(usedImages())){
  if(!/^[\w-]+$/.test(k))throw Error('参考图编号无效');
  data['refs/'+k+(v.startsWith('data:image/png')?'.png':'.jpg')]=b64(v.split(',')[1])
 }
 return fflate.zipSync(data,{level:0})
}
function unpackProject(bytes){
 const files=fflate.unzipSync(bytes,{filter:entry=>/^(project\.json|audio\.bin|audio\/[\w-]+\.bin|refs\/[\w-]+\.(jpg|png))$/.test(entry.name)});
 if(!files['project.json'])throw Error('请选择完整的 .cutline 工程文件');
 const v=JSON.parse(fflate.strFromU8(files['project.json'])),media=Object.create(null);
 if(![1,2,3,4,5].includes(v.version)||!v.project)throw Error('不支持此工程版本');
 let audio=v.version===1?files['audio.bin']:Object.create(null);
 if(!audio||v.version>=2&&!Array.isArray(v.project.sequence?.clips)||v.version===1&&v.project.sequence)throw Error('工程的音频信息不完整');
 if(v.version===1&&v.project.silentSamples!=null){
  if(!quietWavMatches(audio,v.project.silentSamples))throw Error('静音轨和工程记录不匹配');
  audio=null
 }
 for(const [k,b] of Object.entries(files)){
  const sound=k.match(/^audio\/([\w-]+)\.bin$/);
  if(v.version>=2&&sound&&validSoundId(sound[1]))audio[sound[1]]=b;
  const m=k.match(/^refs\/([\w-]+)\.(jpg|png)$/);
  if(m)media[m[1]]='data:image/'+(m[2]==='png'?'png':'jpeg')+';base64,'+fromBytes(b)
 }
 return {project:v.project,audio,media,ui:v.workspace||{},revision:v.revision}
}
async function fingerprint(bytes){
 if(!crypto.subtle)return null;
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')
}
const pickerTypes=[{description:'CUTLINE 音乐分镜工程',accept:{'application/octet-stream':['.cutline']}}];
const openOptions=()=>({id:'cutline-projects',types:pickerTypes,multiple:true,...(projectFolder?{startIn:projectFolder}:{})});
const fileStamp=f=>({fileName:f.name,fileTime:f.lastModified,fileSize:f.size});
async function openFileRecord(f,handle=null){
 const bytes=new Uint8Array(await f.arrayBuffer()),hash=await fingerprint(bytes);
 const matching=[...library.values()].filter(r=>hash&&r.hash===hash&&r.fileName===f.name);
 for(const r of matching){
  const linked=fileLinks.get(r.id);
  if(handle&&linked&&!await linked.isSameEntry(handle))continue;
  if(!handle&&linked&&r.fileTime!==f.lastModified)continue;
  await activateRecord(r);
  if(handle&&!linked){
   fileLinks.set(r.id,handle);Object.assign(r,fileStamp(f));
   await rememberLink('file',handle,r.id);if(database)await dbWrite([[dbPart('meta',r.id),r]]);
   refreshTab(r);reflectStatus()
  }
  if(r.modified)toast('已回到此工程的最新草稿。可用「复制当前工程」另开一版。');
  return
 }
 const doc=unpackProject(bytes);
 const r=newRecord(doc.project,{...fileStamp(f),hash,...revisionOf(f.name,doc.revision)});
 if(handle)fileLinks.set(r.id,handle);
 try{
  await activateRecord(r,doc);
  if(handle)await rememberLink('file',handle,r.id)
 }catch(error){if(!library.has(r.id))fileLinks.delete(r.id);throw error}
}
async function openFiles(items){
 if(!items.length)return;
 return projectTask('正在读取工程…',async()=>{
  const failed=[];
  for(const item of items){
   try{
    const handle=item.kind==='file'&&/\.cutline$/i.test(item.name)?item:null;
    await openFileRecord(item.kind==='file'?await item.getFile():item,handle)
   }catch(error){failed.push(item.name+'　'+error.message)}
  }
  if(failed.length)dialog('无法打开工程','<p>已打开的工程不会被替换。请检查以下文件。</p>'+failed.map(s=>'<p class="badFile">'+esc(s)+'</p>').join(''))
 })
}
function loadProject(f){if(f)return openFiles([f])}
async function openPicker(){
 if(busy||activeDrag)return;
 pause();
 if(!window.showOpenFilePicker)return $('#projectIn').click();
 try{await openFiles(await window.showOpenFilePicker(openOptions()))}
 catch(error){
  if(error.name==='AbortError')return;
  dialog('打开工程','<p>当前浏览器无法直接关联文件。可以从本机导入，之后另存为 .cutline 工程。</p>','<button class="primary" id="pickFallback">选择工程</button>');
  on('#pickFallback',()=>{dlg.close();$('#projectIn').click()})
 }
}
$('#audioIn').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';newMusic(files)};
$('#projectIn').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';openFiles(files)};
function projectFilename(value){
 let base=value.trim().replace(/\.cutline$/i,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,110).replace(/[ .]+$/,'');
 if(!base)base='未命名';
 if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(base))base='_'+base;
 return base+'.cutline'
}
function recommendedFolder(){
 if(location.protocol!=='file:')return '工程文件';
 let path=decodeURIComponent(location.pathname).replace(/[^/]*$/,'')+'工程文件';
 return /^\/[a-z]:\//i.test(path)?path.slice(1).replaceAll('/','\\'):path
}
function folderHint(){
 return `<div class="folderPath">
  <span class="pathLabel">建议保存位置</span><div class="row"><code>${esc(recommendedFolder())}</code><button id="copyFolder" title="复制路径，可粘贴到系统文件夹选择窗口的地址栏">${icon('Copy')}复制路径</button></div>
 </div>`
}
function bindFolderCopy(){
 on('#copyFolder',async()=>{
  const text=recommendedFolder(),button=$('#copyFolder');
  try{await navigator.clipboard.writeText(text);button.textContent='已复制'}
  catch{
   const range=document.createRange();range.selectNodeContents(dlg.querySelector('.folderPath code'));
   const sel=getSelection();sel.removeAllRanges();sel.addRange(range);button.textContent='按 Ctrl + C'
  }
 })
}
async function requireAccess(handle,write=false){
 const params={mode:write?'readwrite':'read'};
 if(await handle.queryPermission(params)==='granted')return;
 if(await handle.requestPermission(params)!=='granted')throw Error('未获得文件权限，可以重新选择位置或下载工程副本')
}
async function chooseFolder(){
 if(!window.showDirectoryPicker)throw Error('请用桌面版 Edge 或 Chrome 选择文件夹');
 const dir=await window.showDirectoryPicker({id:'cutline-dir',mode:'readwrite',...(projectFolder?{startIn:projectFolder}:{})});
 projectFolder=dir;await rememberLink('folder',dir);$('#folderProjects').title='已选择 '+dir.name+' · 查看工程文件';
 return dir
}
function folderDialog(){
 if(busy||activeDrag)return;
 dialog('工程文件夹',`<div class="projectSheet">
  <div class="folderTop">${icon('FolderOpen')}<b id="dirName">${projectFolder?esc(projectFolder.name):'尚未选择工程文件夹'}</b><span class="space"></span>
  ${projectFolder?'<button class="icon" id="reloadDir" title="刷新工程列表">'+icon('RefreshCw')+'</button>':''}
  ${window.showDirectoryPicker?'<button class="primary" id="chooseDir">'+(projectFolder?'更换文件夹':'选择工程文件夹')+'</button>':''}</div>
  <div id="folderFiles" class="recentList"></div>
  <div class="folderNote">${window.showDirectoryPicker?'在这里打开历史版本。按 Ctrl + S 会在选定文件夹中新增编号文件，保留已有版本。':'这个浏览器不能直接连接文件夹。可以下载副本，或用桌面版 Edge、Chrome 打开工作台。'}</div>
  ${folderHint()}<div class="sheetFooter"><span>磁盘工程与浏览器草稿分开保存</span>
  <button id="dirOpen">${icon('FileUp')}打开其他工程</button></div></div>`);
 const output=$('#folderFiles');
 bindFolderCopy();
 const refresh=async(ask=false)=>{
  if(!projectFolder)return;
  const dir=projectFolder;
  try{
   if(ask)await requireAccess(dir);
   if(await dir.queryPermission({mode:'read'})!=='granted'){
    output.innerHTML='<button class="normal" id="allowRead">授权读取此文件夹</button>';
    output.querySelector('button').onclick=()=>refresh(true);return
   }
   const handles=[];
   for await(const h of dir.values())if(h.kind==='file'&&/\.cutline$/i.test(h.name))handles.push(h);
   if(!output.isConnected||dir!==projectFolder)return;
   handles.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}));
   output.innerHTML=handles.map((h,i)=>`<button class="diskItem" data-disk="${i}">${icon('FileAudio2')}<b>${esc(h.name)}</b><span>打开</span>${icon('ChevronRight')}</button>`).join('')||'<div class="noRecent">此文件夹里还没有 .cutline 工程</div>';
   for(const button of output.querySelectorAll('.diskItem'))button.onclick=()=>{dlg.close();openFiles([handles[+button.dataset.disk]])}
  }catch{output.textContent='读取失败，请重新选择文件夹或授予访问权限。'}
 };
 on('#reloadDir',()=>refresh(true));on('#dirOpen',()=>{dlg.close();openPicker()});
 on('#chooseDir',async()=>{
  try{await chooseFolder();folderDialog()}
  catch(error){if(error.name!=='AbortError')output.textContent=error.message}
 });
 refresh()
}
// The version on disk belongs to a document, independently of the editor
// version and of the constantly updated browser draft.
function parseRevision(filename){
 const clean=projectFilename(filename).slice(0,-8);
 const m=clean.match(/^(.*?)_V(\d{3,9})$/i);
 return {base:(m?.[1]||clean).trim().slice(0,97),number:m?+m[2]:0}
}
function revisionOf(filename,cached){
 const {base,number}=parseRevision(filename);
 return {revisionBase:base,revisionNumber:number||(Number.isInteger(cached?.number)&&cached.number>0&&cached.number<1e9?cached.number:0)}
}
const versionTag=n=>'V'+String(n).padStart(3,'0');
function editionName(r){
 if(r.number>999999999)throw Error('版本号已达到上限，请改用其他名称另存');
 return projectFilename(r.base+'_'+versionTag(r.number))
}
function nextRevision(typed=''){
 const {base,number}=parseRevision(typed||current.revisionBase||current.fileName||P.title);
 let next=typed?number:0;
 for(const r of library.values())if(r.revisionBase?.toLowerCase()===base.toLowerCase())next=Math.max(next,(r.revisionNumber||0)+1);
 return {base,number:Math.max(1,next)}
}
async function unusedName(dir,r){
 // Check all editions, including files imported into this folder outside CUTLINE.
 for await(const file of dir.values()){
  if(!/\.cutline$/i.test(file.name))continue;
  const e=parseRevision(file.name);
  if(e.base.toLowerCase()===r.base.toLowerCase())r.number=Math.max(r.number,e.number+1)
 }
 const name=editionName(r);
 try{await dir.getFileHandle(name)}
 catch(error){if(error.name==='NotFoundError')return name;throw error}
 throw Error('同名版本已存在，原文件未修改。请换一个名称。')
}
function downloadProject(){
 if(!current||busy)return;
 try{
  const revision=nextRevision(dlg.open?$('#saveName')?.value:'');
  const name=editionName(revision),bytes=packProject(revision);
  download(new Blob([bytes],{type:'application/octet-stream'}),name);
  Object.assign(current,revisionOf(name));
  dirty=true;saveRevision++;persist();
  if(dlg.open)dlg.close();
  toast('已发起下载　'+name+'　·　请在浏览器下载列表确认')
 }catch(error){
  if(dlg.open&&$('#saveError'))$('#saveError').textContent=error.message;else toast('未能保存，'+error.message)
 }
}
async function writeArchive(handle,record,bytes,known){
 if(!/\.cutline$/i.test(handle.name))throw Error('请使用 .cutline 文件扩展名');
 for(const [key,other] of fileLinks){
  if(key!==record.id&&openIds.includes(key)&&await handle.isSameEntry(other))throw Error('另一个标签正在使用此文件，请换一个位置或名称。')
 }
 const before=await handle.getFile();
 if(known||before.size>0)throw Error('已保留磁盘上的文件，请使用新的版本号或选择空白文件。');
 const stream=await handle.createWritable();
 try{await stream.write(bytes);await stream.close()}
 catch(error){try{await stream.abort()}catch{}throw error}
 const file=await handle.getFile();
 if(file.size!==bytes.byteLength)throw Error('保存后的文件大小不符合预期，请另存一份副本');
 const hash=await fingerprint(bytes);
 if(hash&&await fingerprint(new Uint8Array(await file.arrayBuffer()))!==hash)throw Error('保存校验未通过，请换一个位置另存');
 fileLinks.set(record.id,handle);
 Object.assign(record,fileStamp(file),revisionOf(file.name),{hash,modified:false,touched:touchTime()});
 await rememberLink('file',handle,record.id);
 dirty=true;saveRevision++;await persist();
 refreshTab(record);reflectStatus()
}
async function executeSave(mode){
 if(!current||busy||activeDrag)return;
 const record=current,fromDialog=dlg.open,oldLink=fileLinks.get(record.id);
 const revision=nextRevision(fromDialog?$('#saveName').value:'');
 const name=editionName(revision);
 pause();blockEditing(true);closePop();clearTimeout(saveTimer);
 if(fromDialog){
  $('#saveError').textContent='';dlg.oncancel=e=>e.preventDefault();
  for(const b of dlg.querySelectorAll('button,input'))b.disabled=true
 }else{saveStatus('正在写入文件','Timer');$('#loading span').textContent='正在保存工程…';$('#loading').hidden=false}
 let errorText='';
 try{
  let handle,dir;
  if(mode==='picker'){
   // The picker always suggests a new version. Existing files are read-only here.
   handle=await window.showSaveFilePicker({id:'cutline-projects',types:pickerTypes,suggestedName:name,...(projectFolder?{startIn:projectFolder}:{})})
  }else{
   dir=mode==='choose'?await chooseFolder():projectFolder;
   await requireAccess(dir,true)
  }
  if(!dir&&!parseRevision(handle.name).number)throw Error('请在文件名末尾保留版本号，例如 _V001.cutline');
  const output=dir?await unusedName(dir,revision):handle.name;
  const bytes=packProject(parseRevision(output));
  if(dir)handle=await dir.getFileHandle(output,{create:true});
  const known=!!oldLink&&await handle.isSameEntry(oldLink);
  await writeArchive(handle,record,bytes,known);
  if(fromDialog)dlg.close();
  toast('已保存新版本　'+handle.name)
 }catch(error){
  if(error.name!=='AbortError')errorText=error.name==='NotAllowedError'?'没有写入权限，请选择其他位置或下载副本。':error.name==='NotFoundError'?'原位置已移动或无法访问，请另存工程。':error.message
 }finally{
  if(dirty)await persist();
  blockEditing(false);$('#loading').hidden=true;
  if(fromDialog){dlg.oncancel=null;for(const b of dlg.querySelectorAll('button,input'))b.disabled=false}
  reflectStatus()
 }
 if(errorText){
  if(fromDialog){
   $('#saveError').textContent=errorText;
   if(projectFolder&&$('#useDir')){
    $('#useDir').textContent='保存到「'+projectFolder.name+'」';$('#useDir').onclick=()=>executeSave('folder')
   }
  }else saveDialog(true,errorText)
 }
}
function saveDialog(copy=false,error=''){
 const name=editionName(nextRevision()).slice(0,-8);
 const direct=!!window.showDirectoryPicker;
 const choose=!!window.showSaveFilePicker;
 const preferred=projectFolder?'保存到「'+esc(projectFolder.name)+'」':'选择文件夹并保存';
 dialog(copy?'换名称或位置存新版本':'存新版本',`<div class="saveSheet">
  <p>保留原始音频、裁切、淡入淡出和全部分镜。每次保存都生成新文件，已有版本不变。<br>文件夹中如已有相同编号，会自动使用下一个编号。</p>
  <label for="saveName">文件名</label>
  <div class="saveNameRow"><input id="saveName" maxlength="110" value="${esc(name)}"><span>.cutline</span></div>
  ${direct?(projectFolder?'<div class="folderPath"><span class="pathLabel">当前工程文件夹</span><div class="row"><code>'+esc(projectFolder.name)+'</code><button id="switchDir">更换文件夹</button></div></div>':folderHint()):'<p class="folderNote">当前浏览器不支持直接选择工程文件夹，请下载工程副本。</p>'}
  <div id="saveError" role="alert">${esc(error)}</div>
 </div>`,`<button id="saveDownload" class="${direct||choose?'':'primary'}">${icon('Download')}下载副本</button>
 ${choose?'<button id="savePicker" class="outline">另选位置…</button>':''}
 ${direct?'<button id="useDir" class="primary">'+preferred+'</button>':''}`);
 bindFolderCopy();on('#saveDownload',downloadProject);
 on('#switchDir',async()=>{
  const typed=$('#saveName').value;
  try{await chooseFolder();saveDialog(copy);$('#saveName').value=typed}
  catch(error){if(error.name!=='AbortError')$('#saveError').textContent=error.message}
 });
 on('#savePicker',()=>executeSave('picker'));on('#useDir',()=>executeSave(projectFolder?'folder':'choose'));
 $('#saveName').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();($('#useDir')||$('#savePicker')||$('#saveDownload')).click()}};
 $('#saveName').select()
}
function saveFile(copy=false){
 if(busy||activeDrag||!current||dlg.open)return;
 if(copy!==true&&projectFolder)return executeSave('folder');
 saveDialog(copy===true)
}
