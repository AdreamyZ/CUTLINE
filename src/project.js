const b64=s=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const fromBytes=b=>{if(b.toBase64)return b.toBase64();let s='';for(let k=0;k<b.length;k+=16384)s+=String.fromCharCode(...b.subarray(k,k+16384));return btoa(s)};
function download(b,n){let u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=n.replace(/[\\/:*?"<>|]/g,'_');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
function loading(show,t){$('#loading').hidden=!show;busy=show;$('#loading span').textContent=t||'正在读取音乐与分镜…'}
function validate(p,imgs,duration){
 if(!p||!validProjectRate(p.fps)||!Array.isArray(p.shots)||!p.shots.length||p.shots[0]?.start!==0||typeof p.title!=='string'||!Array.isArray(p.actions)||!Array.isArray(p.ignored))throw Error('无法识别这个项目');
 p.width??=1920;p.height??=1080;
 if(!validDimension(p.width)||!validDimension(p.height))throw Error('工程的画面尺寸无效');
 const cap=projectFrames(samplesFromTime(duration),p.fps);
 if(p.actions.some(a=>!a||!Number.isSafeInteger(a.frame)||a.frame<0||a.frame>=cap||typeof a.text!=='string')||p.ignored.some(v=>!Number.isFinite(v)))throw Error('工程的动作或切点数据不完整');
 validateStory(p,imgs,duration);
 let prev=-1,priorGroup=null;const seenGroups=new Map();
 for(let s of p.shots){
 const g=s.group;
 if(g!=null){
  if(typeof g.id!=='string'||!g.id||typeof g.name!=='string'||!g.name.trim()||g.name.length>60||seenGroups.has(g.id)&&(priorGroup!==g.id||seenGroups.get(g.id)!==g.name))throw Error('镜头组名称或连续范围无效');
  seenGroups.set(g.id,g.name)
 }
 priorGroup=g?.id;
 if(!Number.isSafeInteger(s.start)||s.start<=prev||s.start>=cap||!['image','text','black'].includes(s.mode)||!Array.isArray(s.refs)||!s.refs.every(k=>typeof k==='string'&&Object.hasOwn(imgs,k)&&/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(imgs[k]))||!Object.hasOwn(transitions,s.transition?.type)||!Number.isInteger(s.transition.frames)||!['desc','caption','id','name','motion','scale'].every(key=>typeof s[key]==='string'))throw Error('项目的镜头或参考图不完整');
 validateArt(s);prev=s.start
 }
}
function resetShots(){confirmAction(isQuiet()?'保留静音轨，清空分镜？':'保留音乐，清空分镜？','现有切点、画面、镜头组和动作都会清空。可按 Ctrl + Z 撤销。','清空分镜',()=>{record();clearPicks();folded.clear();P.shots=[blank(0)];audioSelection=null;hideAudioRange();P.sequence.pictureEnd=isQuiet()?P.sequence.pictureEnd:0;useSound(compileSound(P,soundBank));P.actions=[];P.ignored=[];rangeIn=rangeOut=chosenCut=chosenAct=null;stopLoop();frame=offset=0;tab='shot';changed()})}
function rename(){projectSettings('pname')}
on('#song',()=>menu($('#song'),[
 ['FileAudio2','导入音乐新建工程',()=>$('#audioIn').click()],['VolumeX','新建静音工程',()=>quietDialog()],
 ['Settings2','项目设置',()=>projectSettings()],['ListRestart',isQuiet()?'保留静音轨，清空分镜':'保留音乐，清空分镜',resetShots]
]));
on('#fps',()=>projectSettings('projectFps'));
function help(){dialog('编排工作台',`<p>本工作台在本机运行，可离线使用。顶部的「新建」可导入一首音乐、新建静音工程、打开工程或复制当前版本。</p>
<p><b>项目设置</b>　点时间轴左上角的项目名，选「项目设置」。分辨率和帧率可选常用预设，也可手动输入。总时长可填秒数或分秒。点宽高中间的双箭头交换横竖。点右下角的帧率也能打开设置。</p>
<p><b>项目时长</b>　拖动最后一个镜头的右边缘，或点预览下方斜线右侧的总时长。输入秒数或分:秒，按回车确认。前面的切点不动，超出终点的音乐拉长后还能听到。</p>
<p><b>静音起稿</b>　点「新建 → 新建静音工程」填时长。需要音乐时，点时间轴的「添加音频」即可，已有分镜保留。</p>
<p><b>音频</b>　点「添加音频」或把文件直接拖到时间轴。拖波形移动，拖左右边缘裁切。右键静音或删除。重叠音频分行同时播放。</p>
<p><b>剪掉中间</b>　按住 Ctrl 拖选波形，选「留静音」或「删除并接上」。前者让后面的音乐留在原位，后者会向前移动同一行的后续音频。按 Esc 取消选段。</p>
<p><b>淡入淡出</b>　拖左上圆点淡入，拖右上圆点淡出。越靠片段两端，音量变化越快，越靠内部越平缓。双击圆点归零。</p>
<div id="jumpHelp"><i></i><b>切镜头</b><kbd>C</kbd><i></i><b>切音频</b><kbd>Shift + C</kbd><i class="markCut"></i><b>上一个 / 下一个已切点</b><kbd>↑ / ↓</kbd>
<i class="markRec"></i><b>上一个 / 下一个推荐点</b><kbd>Shift + ↑ / ↓</kbd>
<i class="markAct"></i><b>标记镜内动作</b><kbd>M</kbd>
<i></i><b>依次跳到两类切点</b><kbd>[ / ]</kbd></div>
<p><b>脚本</b>　在文字上按住鼠标上下拖动可浏览脚本。单击定位镜头，双击镜头名或说明进入编辑。Tab 到下一镜，Shift + Tab 回上一镜。鼠标停在缩略图上可看大图、起止时间和时长。点镜号或缩略图快速切换镜头。</p>
<p><b>画面说明</b>　预览标题栏的「画面说明」统一控制工程中所有镜头的说明。未填写或关闭时只显示镜号。长句自动换行，点击预览里的说明可改稿。需要自由摆字时，在「画面内容」里选「文字」。</p>
<p><b>画面内容</b>　选择图片、文字、图形或钢笔。直接在预览中拖动，拖角点缩放，拖圆点旋转。方向键微调，Shift 加速，Alt 暂停吸附。双击文字可改字。拖动图层名改变叠放顺序。Ctrl + C 复制选中的图层，切镜后 Ctrl + V 原位粘贴。Ctrl + D 在本镜创建副本。图片数值宽高默认联动，点击锁可解除。Delete 删除，Esc 取消选择。</p>
<p><b>文字描边</b>　选中文字层，打开「文字描边」后调颜色和线宽。关闭后会记住原设置。</p>
<p><b>调色</b>　点色块，拖动色板或输入十六进制色值。按 Enter 或点外部应用，Esc 取消。Shift 点色块可用浏览器自带取色器。</p>
<p><b>钢笔</b>　点击放锚点，按住拖动拉出曲线。点起点闭合，回车结束开放路径，退格撤回一点，Esc 取消。双击路径可编辑节点。点线段加节点，按住 Alt 拖锚点可拉出曲线。画出两点后切镜会保留线条。</p>
<p><b>听歌打点</b>　空格播放或暂停，C 切镜，R 开关推荐。点击带菱形的标记可试听前后两秒。关闭推荐时，方括号键只跳已切点。用 Shift + ↑ / ↓ 找推荐会重新显示标记。</p>
<p><b>微调切点</b>　拖动实线调整。选中切线后用左右键逐帧微调，Delete 合并。跳转本身不会切镜。</p>
<p><b>定位与循环</b>　滚轮平移，Ctrl + 滚轮以鼠标位置缩放。拖播放头靠近两端可持续平移。S 切换吸附，按住 Alt 临时关闭。点当前时间可以直接跳转。I / O 设范围，L 循环，F 全屏，G 构图线。</p>
<p><b>镜头打组</b>　点首镜，再按 Shift 点末镜。Ctrl 点击逐个选择。Ctrl + G 命名打组，Ctrl + Shift + G 解组，Esc 清除选择。双击组条可改名与调整范围，右击可循环试听或设置选段。分镜总览可收起整组。</p>
<p><b>调整工作区</b>　拖面板标题到另一栏中间可交换位置，拖到左右边缘可插入。点 × 隐藏。点「布局」恢复面板。顶栏「脚本审阅」可展开全文、开关跟随。返回编辑时保留播放位置，恢复原有栏宽、轨道高度与缩放。拖分隔线调整大小，双击恢复比例。面板布局保存在本机。</p>
<p><b>切镜与沿用</b>　切出的下一个镜头默认留空。暂停后在画面内容里选「沿用前镜画面」，只复制画面，保留本镜文字说明和转场。选中接缝后，黄色短线表示过渡时长。原转场说明与两侧画面可能不符时，核对后点击「待复核」。</p>
<p><b>快速配图</b>　拖入镜头或 Ctrl + V 粘贴。Shift 拖入多张图会顺次填入多个镜头。双击镜头可选图，单击两镜之间的按钮设计转场，按住左右拖动调整切点。点 A/B 可以在同一段音乐里试两种切法。</p>
<p><b>工程标签</b>　点标签切换，拖动排序，双击改名，中键关闭。Alt + 1 至 9 直接切换。可在「最近工程」恢复关闭的标签。</p>
<p><b>保存工程</b>　Ctrl + S 新存一版，如 分镜_V001.cutline。选择工程文件夹后会自动递增编号，保留旧文件。Ctrl + Shift + S 修改名称或位置，Ctrl + O 打开。v0.1.0 可读取旧版工程，新保存的工程请用 v0.1.0 打开。浏览器自动保存每个工程的本机草稿。换电脑或清理浏览器前请保存独立文件。</p>
<p><b>导出</b>　编排稿可选干净或审阅小样。AI 创作参考包含 JSON、图片分镜表和音乐，也能附加视频。需要继续编辑时，单独选择对应软件的交接包。用 Ctrl + S 保存可在本机重开的完整工程。</p>
<p><b>撤销与重做</b>　Ctrl + Z 撤销，Ctrl + Shift + Z 重做。每个打开的标签有单独的历史。标签名旁的圆点表示有修改尚未另存。</p><hr><p class="muted">CUTLINE v0.1.0　·　仅本地处理。音乐分析仅供参考。图标来自 Lucide，交接包使用 fflate，视频封装使用 mp4-muxer 和 webm-muxer。</p>${licenseLink()}`);wireLicense(dlg)}
on('#help',help)
function makeShots(a,b){let list=[];
 shots().forEach((s,i)=>{
 let start=Math.max(a,s.start),end=Math.min(b,endAt(i));if(end<=start)return;
 let tr={...s.transition,frames:effective(i)};list.push({...s,code:code(i),start,end,actions:P.actions.filter(x=>x.frame>=start&&x.frame<end),transition:tr})
 });return list
}
const exportPrefs=new WeakMap();
const deliveries={
 video:['Video','编排稿视频','直接观看带音乐和转场的小样。优先 MP4，不支持时尝试 WebM。'],
 ai:['Sparkles','AI 创作参考','把你的画面想法与音乐位置对应起来，按需选择 AI 的发挥空间。'],
 board:['LayoutGrid','分镜表','高清 JPG 分镜表和 CSV 镜头清单。每页最多 16 镜，长说明全文保留在 CSV 中。'],
 wav:['AudioLines','分镜音频','按镜头切分编排好的音乐。每镜一份 WAV，附 CSV 时间对照表。'],
 pr:['Pr','Premiere Pro','导入时间线 XML。每镜一张可替换画面，音乐按镜头切开，共用同一份混音。'],
 ae:['Ae','After Effects','总合成只放镜头合成和静音母带。每镜上方是画面，最底层直接放该段 WAV，不套音频合成。'],
 resolve:['Da','DaVinci Resolve','导入时间线 XML，按切点排列画面和音乐。转场意图与动作帧号另存为镜头表。'],
 blender:['Bl','Blender','运行 Python 脚本建立视频序列。默认播放连续母带，另有静音的分镜音轨。']
};
const exportGuides={
  pr:['完整解压 ZIP，双击「定位素材.html」，点击「下载已定位的 XML」。','在 PR 新建项目，点「文件 → 导入」，选择刚下载的 Premiere_linked.xml。','在项目面板双击序列，确认音乐与画面后保存为 .prproj。保留 media 文件夹。'],
  resolve:['完整解压 ZIP，双击「定位素材.html」，点击「下载已定位的 XML」。','打开达芬奇项目，点「文件 → 导入 → 时间线」，选择 Resolve_linked.xml。','确认帧率，打开新时间线。保留 media 文件夹，若素材离线请重新链接。'],
  ae:['完整解压 ZIP，在 AE 新建项目，点「文件 → 脚本 → 运行脚本文件」。','选择解压目录里的 CUTLINE_AE_v0_1_0.jsx。打开带 [v0.1.0] 的「00 总合成」。','在时间轴双击任意镜头，底层应为该镜 WAV。无需再拖入音频。另存 .aep 并保留素材。'],
  blender:['完整解压 ZIP，打开 Blender，切换到「脚本」工作区。','在文本编辑器点「文本 → 打开」，选择 Import_Blender.py。鼠标移到编辑器上按 Alt + P。','在新场景的「视频序列编辑器」查看时间线。另存 .blend，保留解压目录。'],
  ai:['把 JSON、分镜表 JPG 和音乐一起交给 AI。'],
  board:['解压后查看 JPG。镜头时间、完整说明和动作点都在 shots.csv 中。'],
  wav:['解压后按镜号使用 audio 文件夹中的 WAV。用 shots.csv 对照原时间。'],
  video:['直接播放下载的视频。自定义转场按硬切呈现。']
};
function useSteps(target,withMovie=false){
 const rows=exportGuides[target];
 return '<div class="stepHelp"><b>导出后怎么用</b>'+(rows.length>1?
  '<ol>'+rows.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol>':
  '<span>'+esc(rows[0])+(target==='ai'&&withMovie?' 可附视频。':'')+'</span>')+'</div>'
}
function exportMenu(){
 const preferences=exportPrefs.get(current)||{},groupByShot=groups();
 const sizes=videoSizes(P.width,P.height),lastFilled=shots().findLastIndex(s=>hasArtwork(s)||s.desc?.trim());
 const ranges={all:[0,last(),'整条时间线'],clip:[shot().start,endAt(index),'当前镜头 '+code(index)]};
 if(multipleRange())ranges.range=[rangeIn,rangeOut,'I / O 选段'];
 if(lastFilled>=0&&lastFilled<shots().length-1)ranges.intro=[0,endAt(lastFilled),'开头已编排部分'];
 for(const g of groupByShot)ranges['group'+g.first]=[shots()[g.first].start,endAt(g.last),'组 '+pad(g.order)+' · '+g.group.name];
 let range=ranges.range?'range':'all',target=preferences.target||'video';
 const secAt=f=>Math.min(ftime(f),buffer.duration);
 const choices=names=>names.map(k=>{
  const [ic,title]=deliveries[k];
  return '<button type="button" data-ex="'+k+'">'+(ic.length===2?'<span class="exSymbol">'+ic+'</span>':icon(ic))+'<span>'+title+'</span></button>'
 }).join('');
 dialog('导出',`<div id="exportForm">
 <nav aria-label="导出用途">
 <div class="exSection">观看与资料</div>${choices(['video','ai','board','wav'])}
 <div class="exSection">继续制作</div>${choices(['pr','ae','resolve','blender'])}</nav>
 <div class="exMain">
 <div class="exHeader"><h3 id="exTitle"></h3><span id="exFormat"></span></div>
 <p id="exHelp"></p>
 <label class="exField">导出范围<select id="outRange">${Object.entries(ranges).map(([k,[a,b,t]])=>'<option value="'+k+'" '+(k===range?'selected':'')+'>'+esc(t)+'　·　'+stamp(secAt(b)-secAt(a))+'</option>').join('')}</select></label>
 <div id="exSummary"></div>
 <div id="exSpecific">
 <div id="exAi" hidden>
 <fieldset class="exLevel"><legend>AI 参考程度</legend>
 <div>${Object.entries(Delivery.levels).map(([key,value])=>'<label><input name="referenceLevel" type="radio" value="'+key+'" '+((preferences.level||'guided')===key?'checked':'')+'><span>'+value.label+'</span></label>').join('')}</div>
 <small id="levelHint" aria-live="polite"></small></fieldset>
 <label class="exField">创作意图 <small>选填 · 仅写入 AI 包</small><textarea id="exIntent" rows="2" maxlength="3000" placeholder="希望这段音乐带来什么感觉？"></textarea></label>
 <label class="exCheck"><input id="exMovie" type="checkbox">附带参考视频</label>
 </div>
 <label id="exOverlay" class="exCheck" hidden><input id="exNotes" type="checkbox" checked>增加独立的镜号与说明轨道</label>
 <label id="exEdition" class="exField">画面标注<select id="outEdition"><option value="clean">干净小样　仅保留画面内容</option><option value="notes">审阅小样　显示镜号和画面说明</option></select></label>
 <label id="outSize" class="exField"><span>视频尺寸</span><select aria-label="视频尺寸" id="dimensions">${sizes.map(([w,h],i)=>'<option value="'+w+'">'+(i?'':'项目尺寸　')+w+' × '+h+'　/　'+fps()+' FPS</option>').join('')}</select></label>
 </div>
 <div id="outTip" role="status"></div><div id="exSteps"></div>
 </div></div>`,
 '<button class="outline" id="exCancel">取消</button><button class="primary" id="goExport"></button>');
 $('#exIntent').value=preferences.intent||'';
 $('#exNotes').checked=preferences.annotations??true;
 $('#outEdition').value=preferences.edition||'clean';
 on('#exCancel',()=>dlg.close());
 function sync(){
  const [a,b]=ranges[range],ss=makeShots(a,b),blanks=ss.filter(s=>!hasArtwork(s)).length;
  const xml=target==='pr'||target==='resolve',movie=target==='video',ai=target==='ai',withClip=ai&&$('#exMovie').checked;
  const [ic,title,help]=deliveries[target];
  $$('[data-ex]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.ex===target));
  $('#exTitle').textContent=title;$('#exHelp').textContent=help;
  $('#exFormat').textContent=movie?'MP4 / WebM':xml?'XML · ZIP':target==='ae'?'JSX · ZIP':target==='blender'?'PY · ZIP':'ZIP';
  $('#exSummary').textContent=ss.length+' 镜'+(blanks?'（'+blanks+' 个空镜）':'')+'　'+stamp(secAt(a))+' – '+stamp(secAt(b))+'　'+fps()+' FPS';
  $('#exAi').hidden=!ai;$('#exOverlay').hidden=!xml;
  $('#exEdition').hidden=!movie;$('#outSize').hidden=!(movie||withClip);
  $('#exSpecific').hidden=!(movie||ai||xml);
  const warning=xml&&!Delivery.rateOf(fps())?'XML 需要整数或常用 NTSC 帧率，请先调整项目设置。':
    target==='ae'&&fps()>99?'AE 合成帧率最高 99 FPS，请调整项目帧率后再导出。':'';
  $('#levelHint').textContent=Delivery.levels[$('input[name="referenceLevel"]:checked').value].summary;
  $('#outTip').textContent=warning;$('#outTip').hidden=!warning;$('#outTip').classList.toggle('error',!!warning);
  $('#exSteps').innerHTML=useSteps(target,withClip);
  $('#exportForm').classList.toggle('isAi',ai);
  $('#goExport').disabled=!!warning;$('#goExport').textContent='导出'+(ic.length===2?' '+title:title)
 }
 $$('[data-ex]').forEach(btn=>btn.onclick=()=>{target=btn.dataset.ex;sync()});
 $$('input[name="referenceLevel"]').forEach(el=>el.onchange=sync);
 $('#exMovie').onchange=sync;
 $('#outRange').onchange=e=>{range=e.target.value;sync()};sync();
 on('#goExport',()=>{
  const [a,b]=ranges[range];
  const pref={target,level:$('input[name="referenceLevel"]:checked').value,annotations:$('#exNotes').checked,edition:$('#outEdition').value,intent:$('#exIntent').value};
  exportPrefs.set(current,pref);
  startExport(target,a,b,...sizes[$('#dimensions').selectedIndex],{...pref,movie:target==='ai'&&$('#exMovie').checked,
   revision:current.revisionNumber?versionTag(current.revisionNumber):null})
 })
}
async function startExport(target,start,end,width,height,options={}){
 const ctl=new AbortController();busy=true;
 dialog('正在导出','<p id="outLabel">准备素材…</p><progress id="outProgress" value="0" max="1"></progress>','<button class="outline" id="abort">取消导出</button>');
 $('#closeDlg').hidden=true;dlg.oncancel=e=>{e.preventDefault();ctl.abort()};on('#abort',()=>ctl.abort());
 const signal=ctl.signal,progress=(p,t)=>{$('#outLabel').textContent=t+'　'+Math.round(p*100)+'%';$('#outProgress').value=p};
 const video=target==='video',withClip=target==='ai'&&options.movie;
 try{
  if(target!=='wav'){await imgsReady();await document.fonts.ready}
  if(signal.aborted)throw new DOMException('取消','AbortError');
  let result,ext='zip',name=deliveries[target][1],reference=null;
  const originSample=Math.round(ftime(start)*SOUND_RATE),to=Math.min(buffer.length,Math.round(ftime(end)*SOUND_RATE));
  const pcm=target==='board'?buffer:sequencePCM(originSample,to);
  if(video||withClip){
   const title=video&&options.edition==='notes'?reviewTitle:()=>{};
   reference=await exportMovie({buffer:pcm,start:0,end:end-start,fps:fps(),width,height,draw:(c,f)=>draw(c,f+start,title),
     progress:(p,t)=>progress(withClip?.76*p:p,t),signal});
   if(video){result=reference.blob;ext=reference.ext;name=options.edition==='notes'?'审阅小样':'干净小样'}
  }
  if(!video){
   const {story,...filmProject}=P;
   result=await exportHandoff({project:filmProject,buffer:pcm,originSample,sourceLength:buffer.length,shotList:makeShots(start,end),images:media,
    drawShot,progress:(p,t)=>progress(withClip?.76+.24*p:p,t),signal,target,options,reference})
  }
  if(signal.aborted)throw new DOMException('取消','AbortError');
  const label=start===0&&end===last()?'':code(at(start))+(at(start)!==at(end-1)?'-'+code(at(end-1)):'');
  const filename=[P.title,options.revision,label,name,target==='ae'?'v0.1.0':target==='ai'?Delivery.levels[options.level].label:''].filter(Boolean).join('_').replace(/[\\/:*?"<>|]/g,'_')+'.'+ext;
  download(result,filename);
  dialog('已生成'+(target==='ai'?' · '+Delivery.levels[options.level].label+' · ':' ')+name,'<p class="exResult">'+esc(filename)+'　'+(result.size/1048576).toFixed(1)+' MB</p><p class="tip">已发起浏览器下载。</p>'+useSteps(target,withClip),'<button id="again" class="outline">再次下载</button><button class="primary" id="done">完成</button>');
  on('#again',()=>download(result,filename));on('#done',()=>dlg.close());dlg.addEventListener('close',()=>{result=null},{once:true});
 }catch(e){
  if(e.name==='AbortError'||signal.aborted){dlg.close();toast('已取消导出')}
  else{console.error(e);dialog('未能完成导出','<p>'+esc(e.message)+'</p>', '<button id="exBack" class="primary">返回导出设置</button>');on('#exBack',exportMenu)}
 }finally{busy=false;dlg.oncancel=null}
}
on('#exportBtn',()=>{if(current&&!busy)exportMenu()});boot()

$('#now').title='点击输入时间，跳到指定位置';
on('#now',()=>{
 dialog('跳转到时间',`<p>输入分秒或秒数，例如 01:23.50 或 83.5</p><input style="width:100%" id="seekTo" value="${stamp(sec())}"><p class="tip" id="seekHelp">工程时长 ${stamp(buffer.duration)}　·　${fps()} FPS</p>`,'<button id="seekNow" class="primary">跳转</button>');
 $('#seekTo').select();
 on('#seekNow',()=>{
  let raw=$('#seekTo').value.trim().replace(/：/g,':'),m=raw.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
  let t=m?(+m[1]||0)*60+Number(m[2]):-1;
  if(t<0||t>buffer.duration+.005||(m[1]&&+m[2]>=60)){$('#seekHelp').textContent='请在工程时间范围内输入有效的分秒或秒数';return}
  dlg.close();stopLoop();chosenCut=chosenAct=null;seek(frameAt(t));renderTimeline()
 });$('#seekTo').onkeydown=e=>{if(e.key==='Enter')$('#seekNow').click()}
})
