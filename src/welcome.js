// No project data or network request is required to reach the start screen.
async function prepareInterfaceFonts(){
 await Promise.allSettled([400,700].map(w=>document.fonts.load(w+' 16px HOS','音乐分镜 CUTLINE')));
 await document.fonts.ready
}
function licenseLink(){
 return '<button class="licenses" type="button">'+(DISTRIBUTION.light?'轻量版 · 本机字体':'本软件使用 HarmonyOS Sans 字体')+'　<span>许可声明</span></button>'
}
function wireLicense(parent){
 parent.querySelector('.licenses').onclick=()=>{
  const rows=Object.entries(DISTRIBUTION.licenses).sort(([a],[b])=>Number(b.startsWith('Harmony'))-Number(a.startsWith('Harmony')));
  dialog('字体与第三方许可','<div class="notices">'+rows.map(([n,t],i)=>'<details '+(!i?'open':'')+'><summary>'+esc(n)+'</summary><pre>'+esc(t)+'</pre></details>').join('')+'</div>');
  dlg.scrollTop=0
 }
}
function startScreen(){
 const waveform=Array.from({length:73},(_,i)=>{
  const h=3+Math.round((.22+.78*Math.abs(Math.sin(i*.48)*Math.cos(i*1.12)))*(10+Math.pow(Math.sin(.095*i),2)*45));
  return '<path d="M'+(5+i*3.7).toFixed(1)+' '+(46-h*.5)+'v'+h+'"/>'
 }).join('');
 const drawings=[
  '<g stroke="#243c4f" stroke-width="2.3" stroke-linecap="round">'+waveform+'</g><path d="M108 7V84" stroke="#fff" stroke-width="4"/><path d="M108 10V84" stroke="#233b4b" stroke-width="1.5"/><path d="M101 5h14v10l-7 6-7-6z" fill="#ffdc1f" stroke="#233b4b" stroke-width="1.5"/>',
  '<g fill="#d9e3ea"><rect x="7" y="29" width="58" height="36" rx="4"/><rect x="71" y="29" width="91" height="36" rx="4" fill="#fff" stroke="#395161" stroke-width="2"/><rect x="168" y="29" width="42" height="36" rx="4"/><rect x="216" y="29" width="58" height="36" rx="4"/></g><path d="M116 39v16m-8-8h16" stroke="#314f63" stroke-width="2"/><path d="M7 73H274" stroke="#91a6b4" stroke-dasharray="2 4"/>',
  '<g stroke="#3f596c" stroke-width="2" stroke-linejoin="round"><path d="M96 72V22h35l8 8h46v42Z" fill="#dee7ed"/><path d="M104 61V16h69v45Z" fill="white"/><path d="M114 26h30m-30 7h46"/><path d="M96 72l10-29h88l-9 29Z" fill="#c8d8e2"/></g>'
 ];
 const titles=['导入音乐','新建静音工程','打开工程'];
 const desc=['支持多段音乐，导入后开始切镜','设置时长，先做分镜再配乐','继续编辑 .cutline 文件'];
 return '<section class="welcome"><div class="welTitle"><h1>音乐分镜工作台</h1><button class="startHelp">'+icon('Keyboard')+'使用帮助</button></div>'+
 '<div class="newChoices">'+['newSong','newQuiet','openRecentFile'].map((k,i)=>'<button class="'+k+'"><svg viewBox="0 0 280 92" aria-hidden="true">'+drawings[i]+'</svg><strong>'+titles[i]+icon('ChevronRight')+'</strong><span>'+desc[i]+'</span></button>').join('')+'</div>'+
 '<div class="fileDrop">'+icon('FolderOpen')+'将音频或 .cutline 工程拖到此处</div>'+
 '<div class="recentHead"><h2>最近工程</h2><div class="space"></div><div class="recentSearch">'+icon('Search')+'<input type="search" placeholder="搜索工程" aria-label="搜索最近工程"></div><button class="toFolder">'+icon('FolderArchive')+'工程文件夹</button></div>'+
 '<div class="recentList"></div><div class="welEnd"><span>草稿仅保存在当前浏览器，按 Ctrl + S 另存工程。</span>'+licenseLink()+'</div></section>'
}
