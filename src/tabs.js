// Document tabs are independent of the inspector's shot/transition tabs.
const tabRail=$('#projectTabs');
function tabName(r){
 const same=openIds.filter(uid=>library.get(uid)?.title===r.title);

 const revision=r.fileName&&parseRevision(r.fileName).number;
 const distinct=revision&&!same.some(uid=>uid!==r.id&&library.get(uid)?.fileName===r.fileName);
 return r.title+(distinct?' · '+versionTag(revision):same.length>1?'  ·  '+(same.indexOf(r.id)+1):'')
}
function recordLocation(r){
 if(storageFaults.has(r.id))return '仅在本次打开期间保留';
 if(fileLinks.has(r.id))return r.fileName+(r.modified?' · 有修改尚未另存':'');
 return r.fileName?r.fileName+' · 本机草稿':'本机草稿'
}
function refreshTab(r){
 const item=[...tabRail.children].find(el=>el.dataset.uid===r.id);
 if(!item)return;
 const b=item.querySelector('.docSwitch'),name=tabName(r);
 item.classList.toggle('unsynced',!!r.modified);
 item.classList.toggle('atRisk',storageFaults.has(r.id));
 const label=item.querySelector('.docTitle');
 // Keep the end of a versioned name visible when there are many tabs.
 if(label.textContent!==name){
  const chars=Array.from(name),tail=chars.length>6?chars.splice(-3).join(''):'';
  const start=document.createElement('span');start.textContent=chars.join('');
  const end=document.createElement('span');end.textContent=tail;
  label.replaceChildren(start,end)
 }
 b.title=name+'　/　'+recordLocation(r)+'\n双击改名 · 拖动排序 · 中键关闭';
 b.setAttribute('aria-label',name);item.querySelector('.docClose').setAttribute('aria-label','关闭 '+name)
}
function tabArrows(){
 const a=$('#tabLeft'),b=$('#tabRight');
 const show=tabRail.scrollWidth>tabRail.clientWidth+(a.hidden?1:a.offsetWidth+b.offsetWidth+7);
 a.hidden=b.hidden=!show;
 a.disabled=tabRail.scrollLeft<=1;b.disabled=tabRail.scrollLeft+tabRail.clientWidth>=tabRail.scrollWidth-1
}
function revealActiveTab(){
 tabArrows();
 const now=tabRail.querySelector('.isCurrent');
 if(!now)return;
 const b=now.getBoundingClientRect(),a=tabRail.getBoundingClientRect();
 if(b.right>a.right)tabRail.scrollLeft+=b.right-a.right+2;
 if(b.left<a.left)tabRail.scrollLeft+=b.left-a.left-2;
 tabArrows()
}
function renderTabs(reveal=false){
 const previous=tabRail.scrollLeft;
 tabRail.innerHTML=openIds.map(uid=>{
  const live=uid===current?.id;
  return `<div class="projectItem ${live?'isCurrent':''}" data-uid="${esc(uid)}" role="presentation" draggable="true">
   <button class="docSwitch" role="tab" aria-selected="${live}" tabindex="${live?0:-1}"><span class="docSymbol">${icon('Clapperboard')}</span><span class="docTitle"></span><i class="docDot"></i></button>
   <button class="docClose" title="关闭标签，保留最近工程">${icon('X')}</button></div>`
 }).join('');
 for(const uid of openIds)refreshTab(library.get(uid));
 tabRail.scrollLeft=previous;tabArrows();if(reveal)revealActiveTab();
 $('#folderProjects').title=projectFolder?'已选择 '+projectFolder.name+' · 查看工程文件':'查看或设置工程文件夹'
}
on('#tabLeft',()=>tabRail.scrollBy({left:-Math.max(140,tabRail.clientWidth*.65),behavior:'smooth'}));
on('#tabRight',()=>tabRail.scrollBy({left:Math.max(140,tabRail.clientWidth*.65),behavior:'smooth'}));
tabRail.onscroll=tabArrows;
tabRail.onwheel=e=>{if(e.ctrlKey||e.metaKey||tabRail.scrollWidth<=tabRail.clientWidth)return;e.preventDefault();tabRail.scrollLeft+=e.deltaX||e.deltaY};
addEventListener('resize',revealActiveTab);
tabRail.onclick=e=>{
 const item=e.target.closest('.projectItem');if(!item)return;
 if(e.target.closest('.docClose'))closeProject(item.dataset.uid);
 else{if(e.detail)e.target.closest('button')?.blur();switchProject(item.dataset.uid)}
};
tabRail.ondblclick=e=>{
 const b=e.target.closest('.docSwitch');
 if(b&&b.getAttribute('aria-selected')==='true'&&!busy)rename()
};
tabRail.onmousedown=e=>{if(e.button===1)e.preventDefault()};
tabRail.onauxclick=e=>{
 const item=e.target.closest('.projectItem');
 if(e.button===1&&item){e.preventDefault();closeProject(item.dataset.uid)}
};
tabRail.oncontextmenu=e=>{
 const item=e.target.closest('.projectItem');if(!item||busy)return;e.preventDefault();
 const uid=item.dataset.uid;
 const edit=fn=>async()=>{await switchProject(uid);if(current?.id===uid)fn()};
 menu(item,[['Pencil','重命名工程',edit(rename)],['Copy','复制到新标签',edit(()=>forkProject())],['Save','保存工程',edit(()=>saveFile())],null,['X','关闭标签',()=>closeProject(uid)]])
};
tabRail.onkeydown=async e=>{
 if(!e.target.matches('.docSwitch'))return;
 const i=openIds.indexOf(e.target.closest('.projectItem').dataset.uid);
 const key=e.key;
 if(!['ArrowLeft','ArrowRight','Home','End','Delete',' ','Enter'].includes(key))return;
 e.preventDefault();e.stopPropagation();
 if(key==='Delete')await closeProject(openIds[i]);
 else{
  const n=key==='Home'?0:key==='End'?openIds.length-1:key==='ArrowLeft'?i-1:key==='ArrowRight'?i+1:i;
  await switchProject(openIds[(n+openIds.length)%openIds.length])
 }
 tabRail.querySelector('.isCurrent .docSwitch')?.focus({preventScroll:true})
};
let movingTab=null;
function clearTabDrag(){movingTab=null;for(const el of tabRail.children)el.classList.remove('draggingTab','insertLeft','insertRight')}
tabRail.ondragstart=e=>{
 const el=e.target.closest('.projectItem');
 if(!el||busy||activeDrag){e.preventDefault();return}
 movingTab=el.dataset.uid;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-cutline-tab',movingTab);el.classList.add('draggingTab')
};
function tabDropTarget(e){
 const item=e.target.closest('.projectItem');if(!item)return;
 const rect=item.getBoundingClientRect();
 return [item,e.clientX>=rect.left+rect.width/2]
}
tabRail.ondragover=e=>{
 if(!movingTab)return;
 e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';
 const rect=tabRail.getBoundingClientRect();
 if(e.clientX<rect.left+25)tabRail.scrollLeft-=16;
 if(e.clientX>rect.right-25)tabRail.scrollLeft+=16;
 for(const el of tabRail.children)el.classList.remove('insertLeft','insertRight');
 const place=tabDropTarget(e);if(place&&place[0].dataset.uid!==movingTab)place[0].classList.add(place[1]?'insertRight':'insertLeft')
};
tabRail.ondrop=e=>{
 if(!movingTab)return;
 e.preventDefault();e.stopPropagation();const place=tabDropTarget(e);
 if(place&&place[0].dataset.uid!==movingTab){
  const target=place[0].dataset.uid,uid=movingTab;
  openIds=openIds.filter(k=>k!==uid);openIds.splice(openIds.indexOf(target)+Number(place[1]),0,uid);
  renderTabs();saveTabs()
 }
 clearTabDrag()
};
tabRail.ondragend=clearTabDrag;
function startMenu(el){
 const silent=['VolumeX','新建静音工程',()=>quietDialog()];
 const music=['FileAudio2','导入音乐新建工程',()=>$('#audioIn').click()];
 const open=['FolderOpen','打开工程…',openPicker,'Ctrl O'];
 const recent=['Clock3','打开最近的工程',showRecent];
 const storage=['FolderArchive','工程文件夹',folderDialog];

 const same=['Music2',isQuiet()?'用相同时长新建静音工程':'用当前音乐新建空白工程',()=>forkProject(true)];
 const copy=['Copy','复制当前工程',()=>forkProject()];
 if(!current)return menu(el,[music,silent,open,recent,storage,null,['CircleHelp','帮助与快捷键',help]]);
 if(el.id==='addProject')return menu(el,[music,silent,open,recent,null,same,copy]);
 menu(el,[music,silent,open,recent,storage,null,['Save','存新版本',()=>saveFile(),'Ctrl S'],['FileDown','换名称或位置存新版本…',()=>saveFile(true),'Ctrl Shift S'],['Download','下载编号副本',downloadProject],null,
  ['Settings2','项目设置',()=>projectSettings()],copy,same,['ListRestart',isQuiet()?'保留静音轨，清空分镜':'保留音乐，清空分镜',resetShots],null,['CircleHelp','帮助与快捷键',help]])
}
on('#addProject',()=>startMenu($('#addProject')));
on('#files',()=>startMenu($('#files')));
on('#quickSave',()=>saveFile());
on('#recentProjects',()=>showRecent());
on('#folderProjects',()=>folderDialog());
window.addEventListener('keydown',e=>{
 if(e.isComposing)return;
 const key=e.key.toLowerCase(),command=(e.ctrlKey||e.metaKey)&&!e.altKey;
 if(command&&(key==='o'||key==='s')){
  e.preventDefault();e.stopImmediatePropagation();
  if(busy||activeDrag||e.repeat||dlg.open)return;
  closePop();if(key==='o')openPicker();else if(current)saveFile(e.shiftKey);else showRecent();return
 }
 if(e.altKey&&!e.ctrlKey&&!e.metaKey&&/^[1-9]$/.test(key)&&!busy&&!activeDrag&&!dlg.open&&openIds[+key-1]){
  e.preventDefault();e.stopImmediatePropagation();switchProject(openIds[+key-1])
 }
},true);
function recentTime(ms){
 const d=new Date(ms),now=new Date();
 const date=d.toDateString()===now.toDateString()?'今天 ':((d.getFullYear()===now.getFullYear()?'':d.getFullYear()+'/')+pad(d.getMonth()+1)+'/'+pad(d.getDate())+' ');
 return date+pad(d.getHours())+':'+pad(d.getMinutes())
}
function recentRows(root,query=''){
 const term=query.trim().toLowerCase();
 const list=[...library.values()].filter(r=>(r.title+' '+(r.fileName||'')).toLowerCase().includes(term)).sort((a,b)=>b.touched-a.touched);
 root.innerHTML=list.map(r=>{
  const active=r===current,inTabs=openIds.includes(r.id);
  const state=active?'当前工程':inTabs?'已打开':'继续编辑';
  return `<div class="recentRow ${active?'nowEditing':''}">
   <button data-recent="${esc(r.id)}" title="${esc(r.title+' · '+recordLocation(r))}">
    <span class="fileTile">${r.cover?'<img alt="" src="'+esc(r.cover)+'">':icon('Clapperboard')}</span><span class="recName"><b>${esc(r.title)}</b><small>${esc(recordLocation(r))}</small></span>
    <span class="recCount">${r.count} 镜<small>${stamp(r.duration)}</small></span><span class="usedTime">${recentTime(r.touched)}</span>
    <span class="recAct">${state}${icon(active?'Check':'ChevronRight')}</span>
   </button>
   ${inTabs?'':'<button class="forgetDoc" data-forget="'+esc(r.id)+'" aria-label="移除本机草稿" title="移除本机草稿，不删除磁盘文件">'+icon('X')+'</button>'}
  </div>`
 }).join('')||'<div class="noRecent">'+(term?'没有找到匹配的工程':'还没有使用过的工程')+'</div>';
 for(const btn of root.querySelectorAll('[data-recent]'))btn.onclick=()=>switchProject(btn.dataset.recent);
 for(const btn of root.querySelectorAll('[data-forget]'))btn.onclick=()=>forgetDraft(library.get(btn.dataset.forget))
}
function forgetDraft(r){
 if(!r||openIds.includes(r.id))return;
 const back=()=>current?showRecent():showProjectHome();
 const warn=r.modified||!fileLinks.has(r.id)?'未另存为 .cutline 的修改将无法恢复。':'';
 dialog('移除本机草稿？','<p>从最近工程和当前浏览器中移除「'+esc(r.title)+'」。'+warn+'磁盘上的工程文件不会被删除。</p>',
  '<button id="cancelForget" class="outline">取消</button><button class="dark" id="forgetNow">移除草稿</button>');
 on('#cancelForget',()=>{dlg.close();back()});
 on('#forgetNow',async()=>{
  $('#forgetNow').disabled=true;
  try{
   if(database)await dbWrite([],['meta','project','audio','view','media','file'].map(k=>dbPart(k,r.id)));
   for(const store of [library,sleeping,assetLists,savedSoundIds,fileLinks,storageFaults])store.delete(r.id);
   dlg.close();back()
  }catch{dialog('移除失败','<p>本机草稿仍保留在最近工程中。</p>')}
 })
}
function showRecent(){
 if(busy||activeDrag)return;
 if(!current){showProjectHome();$('#projectHome input').focus();return}
 updateCover();
 dialog('最近工程',`<div class="projectSheet">
  <div class="recentSearch">${icon('Search')}<input type="search" placeholder="搜索工程名或文件名" aria-label="搜索最近工程"><button class="outline openRecentFile">${icon('FolderOpen')}打开工程</button></div>
  <div class="recLabels"><span>工程名称</span><span>镜头 / 时长</span><span>上次使用</span></div>
  <div class="recentList"></div>
  <div class="sheetFooter"><span>包括本机草稿，按上次使用时间排列</span><button class="toFolder">${icon('FolderOpen')}工程文件夹</button></div>
 </div>`);
 wireRecent(dlg);dlg.querySelector('input').focus()
}
function wireRecent(root){
 const list=root.querySelector('.recentList'),find=root.querySelector('input');
 const fill=()=>recentRows(list,find.value);
 find.oninput=fill;find.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)list.querySelector('[data-recent]')?.click()};
 root.querySelector('.openRecentFile').onclick=()=>{if(dlg.open)dlg.close();openPicker()};
 root.querySelector('.toFolder').onclick=folderDialog;fill()
}
function showProjectHome(){
 const home=$('#projectHome');
 document.body.classList.add('noProject');document.title='开始 · CUTLINE v0.1.0 音乐分镜工作台';
 $('#desk').hidden=$('#board').hidden=true;home.hidden=false;reflectStatus();
 home.innerHTML=startScreen();
 home.querySelector('.newQuiet').onclick=()=>quietDialog();
 home.querySelector('.newSong').onclick=()=>$('#audioIn').click();
 home.querySelector('.startHelp').onclick=help;
 wireLicense(home);wireRecent(home)
}
