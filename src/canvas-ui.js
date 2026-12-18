// Selection and unfinished pen strokes are editor state, independent of the saved shot.
const artUI={};
// Unlinking numeric dimensions is a local editing preference, like an open inspector.
const unlockedImageSizes=new WeakSet();
function resetCanvasUI(){
 Object.assign(artUI,{owner:null,selected:null,pen:null,editing:false,point:-1,snapX:null,snapY:null,drag:false,focus:false});
 $('#film').classList.remove('artActive','penActive');$('#preview').style.cursor=''
}
function activeArt(){
 if(!P||tab!=='shot'||!shot()||artUI.owner!==shot().id)return null;
 return initArt(shot()).layers.find(l=>l.id===artUI.selected)||null
}
const canvasEditing=()=>!!(P&&view==='work'&&!playing&&(artUI.pen||activeArt()));
function clearCanvasSelection(){
 const redraw=canvasEditing()||artUI.focus;resetCanvasUI();
 // Keep the layer list in view when the selection panel collapses.
 if(redraw&&P&&view==='work'){renderArtPanel();display(true)}
}
function focusCanvas(){
 pause();stopLoop();chosenCut=chosenAct=null;clearPicks(true);
 artUI.owner=shot().id;artUI.focus=true
}
function revealArtControls(){
 const pane=$('#artScroll');
 if(pane)pane.scrollTop=0
}
function refreshTransitionThumbs(){
 if(tab==='trans')renderProps()
}
function pickCanvasLayer(l,textFocus=false){
 if(!l)return clearCanvasSelection();
 if(textFocus&&artFolded)foldArtPane(false);
 resetCanvasUI();focusCanvas();artUI.selected=l.id;
 renderArtPanel();revealArtControls();display(true);
 if(textFocus&&$('#artText')){$('#artText').focus({preventScroll:true});$('#artText').select()}
}
function artChanged(rebuild=true){
 const s=shot();syncArt(s);
 if(rebuild)renderArtPanel();
 else if(activeArt())layerThumbnail($('.layerRow.selected canvas'),activeArt());
 display(true);renderStrip();scriptPoster(index);refreshTransitionThumbs();scheduleSave()
}
function addArt(l,focusText=false){
 if(!current||busy||activeDrag||tab!=='shot')return;
 closePop();resetCanvasUI();focusCanvas();record();
 initArt(shot()).layers.push(l);artUI.selected=l.id;
 artChanged();revealArtControls();
 if(focusText&&$('#artText')){$('#artText').focus({preventScroll:true});$('#artText').select()}
}
function changeArt(fn){
 if(busy||!current||activeDrag||tab!=='shot')return;
 pause();record();fn();artChanged()
}
function copyArtLayer(l){
 const copy=structuredClone(l);
 copy.id=id();delete copy.source;return copy
}
function layerCommand(action,l=activeArt()){
 if(!l||!P||busy||activeDrag||tab!=='shot')return;
 const a=initArt(shot()).layers,k=a.indexOf(l);if(k<0)return;
 if(action==='pick'){pickCanvasLayer(l);return}
 if(l.locked&&!['lock','eye','duplicate'].includes(action))return toast('先解锁图层再编辑');
 if(action==='replace')return openImages(index,false,l.id);
 if(action==='path')return editPen(l);
 if(action==='up'&&k===a.length-1||action==='down'&&k===0)return;
 changeArt(()=>{
  artUI.editing=false;artUI.point=-1;artUI.pen=null;
  switch(action){
   case 'lock':l.locked=!l.locked;break;
   case 'eye':l.hidden=!l.hidden;break;
   case 'up':case 'down':a.splice(k,1);a.splice(k+(action==='up'?1:-1),0,l);break;
   case 'duplicate':{
    const copy=copyArtLayer(l);copy.locked=false;copy.hidden=false;
    copy.x=clamp(l.x+40,0,AW);copy.y=clamp(l.y+40,0,AH);a.splice(k+1,0,copy);
    artUI.selected=copy.id;artUI.owner=shot().id;artUI.focus=true;break
   }
   case 'delete':a.splice(k,1);if(artUI.selected===l.id){artUI.selected=null;artUI.focus=true}break;
   case 'cover':case 'contain':fitArtImage(l,action);break;
   case 'centerX':l.x=AW/2;break;
   case 'centerY':l.y=AH/2;break;
   case 'resetAngle':l.turn=0;break
  }
 })
 if(action==='duplicate')revealArtControls()
}
const extraFaces=new Set();
const fontAliases={'HarmonyOS Sans SC':'鸿蒙黑体','Microsoft YaHei':'微软雅黑',SimSun:'宋体',SimHei:'黑体',KaiTi:'楷体',FangSong:'仿宋',DengXian:'等线','Source Han Sans SC':'思源黑体','Source Han Serif SC':'思源宋体'};
function fontChoice(){return [...new Set([...Object.keys(fontAliases),'Noto Sans SC','Arial','Times New Roman','Georgia','Impact','Consolas',...extraFaces])]}
function showFonts(l){
 pop($('#artFont'),`<div class="fontPicker"><input id="fontFind" placeholder="搜索或直接输入本机字体名称" autocomplete="off">
 <div id="faceRows"></div><div class="row"><button id="fontLocal">读取本机字体</button><span class="space"></span><button class="primary" id="fontUse">应用</button></div>
 <div id="fontHint" class="tip">未安装的字体使用本机备用字体。</div></div>`);
 const input=$('#fontFind'),rows=$('#faceRows');
 const use=name=>{
  if(!name||activeArt()!==l)return;
  closePop();extraFaces.add(name);changeArt(()=>{l.family=name})
 };
 const list=()=>{
  const q=input.value.trim().toLowerCase();
  const choices=fontChoice().filter(n=>(n+' '+(fontAliases[n]||'')).toLowerCase().includes(q)).slice(0,120);
  rows.innerHTML=choices.map((n,i)=>`<button data-font-row="${i}" class="${n===l.family?'selected':''}">${esc(fontAliases[n]||n)}</button>`).join('');
  for(const btn of rows.children){const n=choices[+btn.dataset.fontRow];btn.style.fontFamily=fontStack(n);btn.title=n;btn.onmousedown=e=>e.preventDefault();btn.onclick=()=>use(n)}
 };
 list();input.oninput=list;input.focus();
 const enter=()=>{const value=input.value.trim();use(fontChoice().find(x=>x.toLowerCase()===value.toLowerCase()||fontAliases[x]===value)||value)};
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)enter()};
 on('#fontUse',enter);
 on('#fontLocal',async()=>{
  const hint=$('#fontHint');
  try{
   const items=await window.queryLocalFonts();items.forEach(f=>{if(f.family)extraFaces.add(f.family)});
   hint.textContent='已读取本机字体，可输入名称筛选。';list()
  }catch{hint.textContent='浏览器未提供字体列表，可以手动输入已安装的字体名。'}
 })
}
function shapePicker(){
 pop($('#addShape'),`<div class="shapePicker">${Object.entries(shapeNames).map(([key,title])=>`<button data-shape="${key}"><canvas width="96" height="60"></canvas>${title}</button>`).join('')}</div>`);
 for(const item of $$('#pop [data-shape]')){
  const c=item.querySelector('canvas').getContext('2d'),l=newShape(item.dataset.shape);
  const r=Math.min(78/l.w,54/l.h);c.translate(48,30);c.scale(r,r);
  const path=makePath(pathNodes(l),closedLayer(l));c.fillStyle='#425361';c.strokeStyle='#425361';c.lineWidth=4/r;
  if(l.shape==='line')c.stroke(path);else c.fill(path);
  item.onclick=()=>addArt(l)
 }
}
function artButton(cmd,ic,title,off=false){
 return `<button class="icon" data-layer-cmd="${cmd}" title="${title}" aria-label="${title}" ${off?'disabled':''}>${icon(ic)}</button>`
}
function toolNumber(key,title,value,min,max,step=1){
 return `<label class="artNumber">${title}<input type="number" data-prop="${key}" step="${step}" min="${min}" max="${max}" value="${+value.toFixed(2)}" aria-label="${title}"></label>`
}
function toolColor(key,title,value,hint=title){
 return `<label class="artColor" title="${hint} · Shift 点击使用系统取色器"><input type="color" data-prop="${key}" value="${value}" aria-label="${hint}" aria-haspopup="dialog">${title}</label>`
}
function toolToggle(key,label,on,title=label){
 return `<button class="toolToggle ${on?'on':''}" data-toggle="${key}" aria-pressed="${on}" title="${title}">${label}</button>`
}
function textOptions(l){
 return `<textarea id="artText" data-prop="text" aria-label="文字内容" rows="2" placeholder="输入文字，回车换行">${esc(l.text)}</textarea>
 <div class="artLine"><button id="artFont" class="fontButton" title="更换字体"><span>${esc(fontAliases[l.family]||l.family)}</span>${icon('ChevronDown')}</button>
 ${toolNumber('size','字号',l.size,1,Math.max(900,Math.min(AW,AH)))}${toolToggle('bold','<b>B</b>',l.bold,'加粗')}${toolToggle('italic','<i>I</i>',l.italic,'斜体')}</div>
 <div class="artLine"><div class="seg artAlign">${['left','center','right'].map((v,i)=>`<button data-align="${v}" class="${v===l.align?'active':''}" title="${(l.vertical?['顶端','居中','底端']:['左对齐','居中','右对齐'])[i]}"><svg viewBox="0 0 18 18" stroke="currentColor" stroke-width="1.7"><path d="M1 3H17 M${[1,4,7][i]} 7h10 M1 11H17 M${[1,4,7][i]} 15h10"/></svg></button>`).join('')}</div>
 ${toolToggle('vertical',l.vertical?'竖排':'横排',l.vertical,'切换横排与竖排')}<span class="space"></span>${toolColor('fill','字色',l.fill)}
 ${toolToggle('back','底色',l.back,'添加文字底色')}${l.back?toolColor('backColor','',l.backColor,'文字底色'):''}</div>
 <div class="artLine typeMetrics">${toolNumber('tracking','字距',l.tracking,-Math.max(30,30*artUnit()),Math.max(180,180*artUnit()))}${toolNumber('leading','行距',l.leading,.5,4,.05)}${toolNumber('alpha','不透明度',l.alpha,0,100)}</div>`
}
function textOutlineWidth(l){
 if(l.sw>0)return l.sw;
 if(Number.isFinite(l.strokeSize)&&l.strokeSize>0)return l.strokeSize;
 return clamp(Math.round(l.size*.045),1,Math.max(12,12*artUnit()))
}
function imageFitMode(l){
 if(l.turn||Math.abs(l.x-AW/2)>.01||Math.abs(l.y-AH/2)>.01)return '';
 const bitmap=bitmaps[l.ref];
 if(!bitmap)return '';
 const mode=l.frameFit||shot().fit||'cover';
 if(mode!=='cover'&&mode!=='contain')return '';
 const k=(mode==='cover'?Math.max:Math.min)(AW/bitmap.width,AH/bitmap.height);
 return Math.abs(l.w-bitmap.width*k)<.01&&Math.abs(l.h-bitmap.height*k)<.01?mode:''
}
function updateImageFit(l){
 if(l?.kind!=='image')return;
 const mode=imageFitMode(l);
 for(const btn of $$('#imageFits [aria-pressed]'))btn.setAttribute('aria-pressed',String(mode===btn.dataset.layerCmd))
}
function imageOptions(l){
 const locked=!unlockedImageSizes.has(l),fit=imageFitMode(l);
 const limit=Math.max(20000,Math.ceil(l.w),Math.ceil(l.h));
 return `<div class="artLine artFits" id="imageFits"><button data-layer-cmd="replace">替换</button>
 <button data-layer-cmd="cover" aria-pressed="${fit==='cover'}" title="等比铺满画面，超出部分裁切">铺满</button>
 <button data-layer-cmd="contain" aria-pressed="${fit==='contain'}" title="等比显示完整图片">适应</button></div>
 <div class="imageDimensions">
 ${toolNumber('w','宽度',l.w,1,limit)}
 <button id="imageRatio" aria-label="锁定宽高比例" aria-pressed="${locked}" title="${locked?'解锁宽高比例，分别修改宽高':'锁定当前宽高比例'}">${icon(locked?'LockKeyhole':'LockKeyholeOpen')}</button>
 ${toolNumber('h','高度',l.h,1,limit)}</div>
 <div class="imageOpacity"><label for="imageAlpha">不透明度</label>
 <input id="imageAlpha" aria-label="调节不透明度" type="range" min="0" max="100" step="1" value="${l.alpha}">
 <label><input type="number" aria-label="不透明度百分比" data-prop="alpha" min="0" max="100" value="${+l.alpha.toFixed(2)}">%</label></div>`
}
function bindImageControls(l){
 const lock=$('#imageRatio'),slider=$('#imageAlpha'),field=$('#selectedArt [data-prop="alpha"]');
 if(!lock||!slider||!field)return;
 lock.onclick=()=>{
  if(busy||activeDrag||inspectedArtLayer()!==l)return;
  const enable=unlockedImageSizes.has(l);
  if(enable)unlockedImageSizes.delete(l);else unlockedImageSizes.add(l);
  lock.setAttribute('aria-pressed',String(enable));
  lock.title=enable?'解锁宽高比例，分别修改宽高':'锁定当前宽高比例';
  lock.innerHTML=icon(enable?'LockKeyhole':'LockKeyholeOpen')
 };
 // One drag of the opacity slider belongs to a single undo step.
 let moving=false;
 slider.onfocus=()=>pause();
 slider.oninput=()=>{
  if(inspectedArtLayer()!==l||busy||activeDrag)return;
  if(!moving){pause();record();moving=true}
  field.value=slider.value;l.alpha=+slider.value;artChanged(false)
 };
 slider.onchange=slider.onblur=()=>{moving=false};
 slider.onkeydown=e=>{if(e.key.startsWith('Arrow')||['Home','End','PageUp','PageDown'].includes(e.key))e.stopPropagation()}
}
function canvasPropertyPanel(l){
 const text=l.kind==='text',img=l.kind==='image',path=l.kind==='pen';
 const heading=`<summary class="artTitle">${icon(img?'Image':text?'Type':path?'PenLine':'Square')}<b>${img?'图片':text?'文字':path?'路径':'图形'}属性</b><span class="space"></span>${icon('ChevronDown')}</summary>`;
 if(l.locked)return heading+`<div class="artLine"><button data-layer-cmd="lock">${icon('LockKeyhole')}解锁后编辑</button></div>`;
 const visible=l.hidden?'<button data-layer-cmd="eye" class="showHidden">'+icon('EyeOff')+'图层已隐藏，点击显示</button>':'';
 const layout=text?textOptions(l):img?imageOptions(l):
 `<div class="artLine">${closedLayer(l)?toolToggle('solid','填充',l.solid)+toolColor('fill','颜色',l.fill):''}
 ${l.shape==='round'||l.shape==='rect'?toolNumber('radius','圆角',l.radius||0,0,2000):''}
 ${path?'<button class="pathEdit" data-layer-cmd="path">'+icon('PenLine')+(artUI.editing?'结束编辑':'编辑节点')+'</button>':''}
 ${path?toolToggle('closed','闭合',l.closed):''}</div>`;
 const stroke=img?'':text?`<div class="artLine textOutline">
 <button id="textStroke" role="switch" data-toggle="outline" aria-checked="${l.sw>0}" title="开关文字描边，保留颜色和线宽"><i aria-hidden="true"></i>文字描边</button>
 <fieldset class="outlineFields" ${l.sw?'':'disabled'}>${toolColor('stroke','颜色',l.stroke,'描边颜色')}${toolNumber('sw','线宽',textOutlineWidth(l),1,180)}</fieldset></div>`:
 `<div class="artLine">${toolColor('stroke','描边',l.stroke)}${toolNumber('sw','线宽',l.sw,closedLayer(l)?0:1,180)}${toolNumber('alpha','不透明度',l.alpha,0,100)}</div>`;
 const tr=`<div class="transformRow">${text?toolToggle('auto',l.vertical?'自动高':'自动宽',l.auto,'自动收紧文字框'):''}<details id="artTransform"><summary>${icon('ChevronRight')}${img?'位置与旋转':'位置和变换'}</summary>
 <div class="artLine">${toolNumber('x','X',l.x,-20000,20000)}${toolNumber('y','Y',l.y,-20000,20000)}${toolNumber('turn','角度',l.turn,-360,360)}</div>
 ${img?'':'<div class="artLine">'+(text?(l.vertical?toolNumber('h','框高',l.h,10,8000):toolNumber('w','框宽',l.w,10,8000)):toolNumber('w','宽',l.w,1,20000)+toolNumber('h','高',l.h,1,20000))+'</div>'}
 <div class="artLine artFits"><button data-layer-cmd="centerX">水平居中</button><button data-layer-cmd="centerY">垂直居中</button><button data-layer-cmd="resetAngle">转正</button></div></details></div>`;
 return heading+'<div class="artProperties">'+visible+layout+stroke+tr+'</div>'
}
function layerThumbnail(c,l){
 if(!c||!l)return;
 const ctx=c.getContext('2d');
 ctx.clearRect(0,0,c.width,c.height);ctx.save();
 const k=Math.min((c.width-24)/(l.w+l.sw),(c.height-16)/(l.h+l.sw));
 ctx.translate(c.width/2,c.height/2);ctx.scale(k,k);
 const sw=l.sw?Math.max(l.sw,4/k):0;
 paintLayer(ctx,{...l,x:0,y:0,turn:0,hidden:false,alpha:100,sw});
 ctx.restore()
}
function setupLayerOrder(stack,layers){
 let dragged=null;
 const removeCue=()=>{for(const el of stack.children)el.classList.remove('dropAbove','dropBelow')};
 const above=(row,e)=>e.clientY<row.getBoundingClientRect().top+row.offsetHeight/2;
 for(const row of stack.querySelectorAll('.layerRow')){
  const pick=row.querySelector('.layerPick');
  pick.ondragstart=e=>{
   const l=layers.find(x=>x.id===row.dataset.layer);
   if(!l||l.locked||busy||activeDrag||artUI.pen){e.preventDefault();return}
   dragged=l;e.dataTransfer.effectAllowed='move';
   e.dataTransfer.setData('application/x-cutline-layer',l.id);row.classList.add('lifting')
  };
  pick.ondragend=()=>{dragged=null;removeCue();row.classList.remove('lifting')};
  row.ondragover=e=>{
   if(!dragged)return;
   e.preventDefault();e.dataTransfer.dropEffect='move';removeCue();
   if(dragged.id!==row.dataset.layer)row.classList.add(above(row,e)?'dropAbove':'dropBelow')
  };
  row.ondrop=e=>{
   if(!dragged)return;
   e.preventDefault();e.stopPropagation();removeCue();
   const item=dragged;dragged=null;
   const start=layers.indexOf(item),target=layers.findIndex(l=>l.id===row.dataset.layer);
   if(start<0||target<0||target===start||shot().art.layers!==layers)return;
   // The list reads top to bottom, while composition order starts at the bottom.
   const dest=target+(above(row,e)?1:0)-(start<target?1:0);
   if(start===dest)return;
   changeArt(()=>{
    layers.splice(start,1);layers.splice(dest,0,item)
   })
  }
 }
 stack.ondragleave=e=>{if(!stack.contains(e.relatedTarget))removeCue()}
}
function stackRow(l,current,readonly=false){
 const title=esc(layerTitle(l)),eye=l.hidden?'EyeOff':'Eye',lock=l.locked?'LockKeyhole':'LockKeyholeOpen';
 const label=`<span class="layerBadge">${l.kind==='image'?'<img draggable="false" alt="">':l.kind==='text'?icon('Type'):'<canvas width="144" height="84" aria-hidden="true"></canvas>'}</span><span>${title}</span>`;
 const start=`<div class="layerRow ${l===current?'selected':''} ${l.hidden?'layerMuted':''}" data-layer="${l.id}">`;
 if(readonly)return start+`<span class="layerState" role="img" aria-label="${l.hidden?'已隐藏':'可见'}">${icon(eye)}</span>
 <span class="layerPick" title="${title}">${label}</span><span class="layerState" role="img" aria-label="${l.locked?'已锁定':'未锁定'}">${icon(lock)}</span></div>`;
 return start+`${artButton('eye',eye,l.hidden?'显示图层':'隐藏图层')}
 <button data-layer-cmd="pick" class="layerPick" draggable="${!l.locked}" aria-pressed="${l===current}" title="${title} · ${l.locked?'图层已锁定':'点击编辑，拖动调整前后顺序'}">${label}</button>
 ${artButton('lock',lock,l.locked?'解锁图层':'锁定图层')}
 <button class="icon" data-layer-menu title="图层菜单" aria-label="${title}的图层菜单" aria-haspopup="menu">${icon('Ellipsis')}</button></div>`
}
function previousArtAvailable(i){
 const prev=shots()[i-1];
 if(!prev)return false;
 const a=initArt(prev),dest=initArt(shots()[i]);
 return !dest.layers.length&&(a.layers.length>0||a.bg!=='#000000'&&a.bg.toLowerCase()!==dest.bg.toLowerCase())
}
function inheritShotArt(s,i,withScript=false){
 const prev=shots()[i-1];
 if(!prev||!current||busy||activeDrag||artUI.pen||tab!=='shot'||s!==shot()||index!==i)return;
 if(!withScript&&(playing||!previousArtAvailable(i)))return;
 const a=initArt(prev);
 // Reuse immutable asset references. Every editable field, including Bézier nodes,
 // belongs to this shot. Save one snapshot of the existing destination.
 const art={...a,layers:a.layers.map(copyArtLayer)};
 pause();resetCanvasUI();record();
 Object.assign(s,{art,fit:prev.fit,pos:prev.pos,mode:prev.mode});
 if(withScript){
  Object.assign(s,{desc:prev.desc,scale:prev.scale,motion:prev.motion});
  descriptionChanged(s,'desc')
 }
 syncArt(s);changed()
}
function confirmShotInheritance(s,i){
 const prev=shots()[i-1];
 if(!prev||s!==shot()||index!==i||busy||activeDrag)return;
 dialog('沿用上一镜图文？',`<p>将用 ${code(i-1)} 的内容替换 ${code(i)} 的以下项目。</p>
 <ul class="shotReplaceList"><li><b>画面图层、构图与底色</b>　${initArt(s).layers.length} 层 → ${initArt(prev).layers.length} 层</li>
 <li><b>画面说明</b>　${esc(prev.desc.trim()?'替换为「'+prev.desc.trim().slice(0,48)+(prev.desc.trim().length>48?'…':'')+'」':'清空')}</li>
 <li><b>景别</b>　${esc(s.scale)} → ${esc(prev.scale)}</li><li><b>运镜</b>　${esc(s.motion)} → ${esc(prev.motion)}</li></ul>
 <p class="tip">本镜的名称、分组、转场和时长保持不变。</p>`,
 '<button class="outline" id="cancel">取消</button><button class="primary" id="ok">确认替换</button>');
 on('#cancel',()=>dlg.close());
 on('#ok',()=>{dlg.close();if(shots()[i-1]===prev)inheritShotArt(s,i,true)})
}
function editShotPanel(pn,s,i){
 const acts=P.actions.map((m,k)=>({m,k})).filter(({m})=>m.frame>=s.start&&m.frame<endAt(i)).sort((x,y)=>x.m.frame-y.m.frame);
 const time=stamp(ftime(s.start))+' – '+stamp(displayEnd(i));
 const next=shots()[i+1];
 pn.innerHTML=`<div class="shotNavigation">
 <span class="shotTiming" title="${code(i)}　${time}"><span>${code(i)}</span><span class="shotRange" hidden>${time}</span><span>${curDur(i).toFixed(2)} 秒</span></span><span class="space"></span>
 <button class="icon" id="shotPrev" title="上一镜" aria-label="上一镜" ${i?'':'disabled'}>${icon('ChevronLeft')}</button>
 <button class="icon" id="shotNext" title="下一镜" aria-label="下一镜" ${next?'':'disabled'}>${icon('ChevronRight')}</button>
 <button class="icon" id="more" title="镜头选项" aria-label="镜头选项" aria-haspopup="menu">${icon('Ellipsis')}</button></div>
 <section id="shotIdentity" class="shotPart" aria-labelledby="nameLabel">
 <div class="partHead"><label id="nameLabel" for="name">镜头名称</label></div>
 <input id="name" maxlength="80" value="${esc(s.name)}" placeholder="未命名镜头"></section>
 <section id="shotDescription" class="shotPart" aria-labelledby="descLabel">
 <div class="partHead"><label id="descLabel" for="desc">画面说明</label></div>
 <textarea id="desc" maxlength="900" rows="2" placeholder="写下画面、动作或构图…">${esc(s.desc)}</textarea>
 <div class="flexFields"><label>景别<select id="scale">${optionList(['未设置','大远景','远景','全景','中景','近景','特写','大特写'],s.scale)}</select>${icon('ChevronDown')}</label><label>运镜<select id="motion">${optionList(['未设置','固定','缓推','急推','拉远','跟拍','横移','摇镜','升降','环绕','手持'],s.motion)}</select>${icon('ChevronDown')}</label></div>
 ${acts.length?'<div><div class="artSub actionHead">镜内动作</div>'+acts.map(({m,k})=>`<label class="artAction"><b>${stamp(ftime(m.frame))}</b><input maxlength="150" id="actionName${k}" value="${esc(m.text)}"></label>`).join('')+'</div>':''}
 </section>
 ${next?`<div class="shotJoin"><button id="shotJoinLink" title="设计 ${code(i)} 到 ${code(i+1)} 的转场">${icon('ArrowLeftRight')}到 ${code(i+1)} · ${esc(transitions[s.transition.type]||'硬切')}<span class="space"></span>${icon('ChevronRight')}</button></div>`:''}`;
 on('#shotPrev',()=>go(i-1,'shot'));on('#shotNext',()=>go(i+1,'shot'));
 on('#shotJoinLink',()=>openJoin(i));
 bindText('#name',s,'name');bindText('#desc',s,'desc');
 for(const {m,k} of acts)bindText('#actionName'+k,m,'text');
 for(const key of ['scale','motion'])$('#'+key).onchange=e=>{record();s[key]=e.target.value;scheduleSave()};
 on('#more',()=>menu($('#more'),[
  ['Repeat','循环试听本镜',()=>{clearCanvasSelection();loop(s.start,endAt(i))}],
  ['ImagePlus','连续给多个镜头配图',()=>openImages(i,true)],
  ...(i?[['Copy','沿用上一镜图文',()=>confirmShotInheritance(s,i)]]:[]),null,
  ['Trash2','清空本镜内容',()=>{resetCanvasUI();record();shots()[i]={...blank(s.start),id:s.id,group:s.group,transition:s.transition};checkShotGuidance(shots()[i]);changed()}],...(i?[['ArrowLeftRight','与上一镜合并',()=>merge(i)]]:[])
 ]));
}
function artDockHeader(i){
 return `<div id="artNav" class="dockBar"><i class="dockGrip" aria-hidden="true">${icon('GripVertical')}</i><h3 id="contentLabel">画面内容</h3><span class="space"></span><span class="artShot">${code(i)}</span>
 <button class="icon dockHide" title="隐藏画面内容 · 可在顶部布局中恢复" aria-label="隐藏画面内容" id="foldArt">${icon('X')}</button></div>`
}
function paintLayerStack(stack,layers){
 const get=el=>layers.find(x=>x.id===el.closest('[data-layer]').dataset.layer);
 for(const img of stack.querySelectorAll('.layerBadge img'))img.src=media[get(img).ref];
 for(const c of stack.querySelectorAll('.layerBadge canvas'))layerThumbnail(c,get(c))
}
// Transition playback crosses the cut. Always inspect its target, independently
// of the playhead. The summary deliberately has no editing or drag handlers.
function renderJoinArtPanel(pn){
 const join=joinIndex(),target=Number.isInteger(join)&&join>=0&&!!shots()[join+1];
 const i=target?join+1:index,s=shots()[i],layers=initArt(s).layers;
 if(artUI.owner||artUI.focus||artUI.pen)resetCanvasUI();
 const owner='join-'+s.id,scroll=pn.dataset.layerOwner===owner?$('#artScroll')?.scrollTop||0:0;
 pn.dataset.layerOwner=owner;
 pn.innerHTML=`<div id="artHeader">${artDockHeader(i)}</div>
 <div id="artScroll" class="joinArt">
 <div class="joinArtLabel">${target?'目标镜头':'当前镜头'}</div>
 <h3>${code(i)} ${esc(s.name.trim()||'未命名镜头')}</h3>
 <div class="joinArtLabel">图层</div>
 <div class="artStack">${layers.length?layers.slice().reverse().map(x=>stackRow(x,null,true)).join(''):'<span class="emptyLayerList">暂无图层</span>'}</div>
 ${target?`<p>${icon('Repeat')}循环时保持选中接缝</p>`:''}
 <button class="outline" id="editJoinTarget">${icon('Pencil')}编辑 ${code(i)}</button></div>`;
 paintLayerStack(pn.querySelector('.artStack'),layers);
 $('#artScroll').scrollTop=scroll;
 on('#editJoinTarget',()=>editAtShot(i))
}
function inspectedArtLayer(){
 const selected=activeArt();
 if(selected||!P||!shot()||tab!=='shot'||artUI.pen)return selected;
 // Show a sole image's settings without taking arrow keys or drawing handles.
 const layers=initArt(shot()).layers;
 return layers.length===1&&layers[0].kind==='image'?layers[0]:null
}
function renderArtPanel(){
 const pn=$('#artBody'),s=shot(),i=index;
 if(!s||!pn)return;
 if(tab==='trans')return renderJoinArtPanel(pn);
 if(artUI.owner&&artUI.owner!==s.id)resetCanvasUI();
 const a=initArt(s),layers=a.layers,l=inspectedArtLayer();
 const scroll=pn.dataset.layerOwner===s.id?$('#artScroll')?.scrollTop||0:0;
 const stackScroll=pn.dataset.layerOwner===s.id?pn.querySelector('.artStack')?.scrollTop||0:0;
 const same=pn.dataset.layerOwner===s.id&&l&&$('#selectedArt')?.dataset.active===l.id;
 const expand=same&&$('#artTransform')?.open,opened=!same||$('#selectedArt').open;
 const reuse=!artUI.pen&&previousArtAvailable(i);
 pn.dataset.layerOwner=s.id;
 pn.innerHTML=`<div id="artHeader">
 ${artDockHeader(i)}
 <div id="artTools" role="toolbar" aria-label="画面内容工具"><button id="addImg" title="导入图片，也可以直接拖入画布">${icon('ImagePlus')}图片</button><button id="addText" title="添加文字图层">${icon('Type')}文字</button><button id="addShape" title="添加几何图形" aria-haspopup="true">${icon('Square')}图形</button><button id="penTool" class="${artUI.pen||artUI.editing?'on':''}" title="点击绘直线，拖动绘曲线">${icon('PenLine')}钢笔</button></div></div>
 <div id="artScroll">
 ${artUI.pen?'<div class="penGuide"><b>钢笔绘制中</b><p id="penToolHelp"></p><p>点起点闭合，按回车完成线条。切镜时会保留已画的线条。</p><div class="artLine"><button id="penBack">撤回点</button><button id="penCancel">取消</button><button id="penClose">闭合</button><button class="primary" id="penFinish">完成</button></div></div>':artUI.editing?'<div class="penGuide"><p id="penToolHelp"></p></div>':''}
 <div class="artStackTop"><span class="artSub">图层</span><small>${layers.length}</small><span class="space"></span>${toolColor('bg','底色',a.bg,'画面底色')}</div>
 <div class="artStack">${layers.length?layers.slice().reverse().map(x=>stackRow(x,l)).join(''):artUI.pen?'':`
 ${reuse?`<button id="reuseShotArt" title="仅复制 ${code(i-1)} 的图层、构图与底色，保留本镜说明">${icon('Copy')}沿用前镜画面</button>`:''}
 <button id="blankArt">${icon('ImagePlus')}添加图片</button>`}</div>
 ${l?`<details id="selectedArt" data-active="${l.id}" ${opened?'open':''}>${canvasPropertyPanel(l)}</details>`:''}
 </div>`;

 if($('#artTransform')&&expand)$('#artTransform').open=true;
 const stack=pn.querySelector('.artStack');
 $('#artScroll').scrollTop=scroll;
 stack.scrollTop=stackScroll;
 const pickedRow=stack.querySelector('.selected');
 if(pickedRow&&!same){
  const y=pickedRow.offsetTop;
  if(y<stack.scrollTop)stack.scrollTop=y;
  else if(y+pickedRow.offsetHeight>stack.scrollTop+stack.clientHeight)stack.scrollTop=y+pickedRow.offsetHeight-stack.clientHeight
 }
 on('#addImg',()=>openImages(i));on('#blankArt',()=>openImages(i));
 on('#reuseShotArt',()=>inheritShotArt(s,i));
 on('#addText',()=>addArt(newText(),true));on('#addShape',shapePicker);
 on('#penTool',()=>{if(artUI.pen)finishPen(false);else if(artUI.editing)editPen(l);else startPen()});
 on('#penBack',backPen);on('#penCancel',clearCanvasSelection);on('#penClose',()=>finishPen(true));on('#penFinish',()=>finishPen(false));
 on('#artFont',()=>showFonts(l));
 const get=el=>layers.find(x=>x.id===el.closest('[data-layer]')?.dataset.layer)||l;
 paintLayerStack(stack,layers);
 setupLayerOrder(stack,layers);
 for(const el of $$('#artPanel [data-layer-menu]'))el.onclick=()=>{
  const x=get(el);
  showLayerMenu(el,x)
 };
 for(const el of $$('#artPanel [data-layer-cmd]'))el.onclick=()=>layerCommand(el.dataset.layerCmd,get(el));
 for(const el of $$('#artPanel [data-align]'))el.onclick=()=>changeArt(()=>{
  l.align=el.dataset.align
 });
 for(const el of $$('#artPanel [data-toggle]'))el.onclick=()=>changeArt(()=>{
  const key=el.dataset.toggle;
  if(key==='outline'){
   if(l.sw){l.strokeSize=l.sw;l.sw=0}else l.sw=textOutlineWidth(l);
   return
  }
  l[key]=!l[key];
  if(key==='closed'&&l.closed)l.solid=true;
  if(key==='vertical')l.auto=true;
  if(l.kind!=='text'&&(!l.solid||!closedLayer(l))&&!l.sw)l.sw=6
 });
 if(l?.kind==='image')bindImageControls(l);
 for(const el of $$('#artPanel [data-prop]')){
  let started=false;
  const key=el.dataset.prop,obj=key==='bg'?a:l;
  if(el.type==='color'){bindArtColor(el,s,obj,key);continue}
  const dimension=l?.kind==='image'&&(key==='w'||key==='h'),other=key==='w'?'h':'w';
  const peer=dimension?$('#selectedArt [data-prop="'+other+'"]'):null;
  if(peer){
   // Treat partial dimension strings as drafts. Editing 1920 → 2600 must
   // never transiently shrink the image to 2 pixels or create undo entries.
   let pending=null;
   const displaySize=()=>{el.value=+obj[key].toFixed(2);peer.value=+obj[other].toFixed(2)};
   el.title='回车或移开焦点应用，Esc 取消';
   el.onfocus=()=>{pause();pending=null};
   el.oninput=()=>{
    pending=null;
    if(!el.value||!Number.isFinite(el.valueAsNumber)||el.valueAsNumber<=0){
     peer.value=+obj[other].toFixed(2);return
    }
    const locked=!unlockedImageSizes.has(l),ratio=obj[other]/obj[key];
    const value=locked?clamp(+el.value,Math.max(+el.min,+peer.min/ratio),Math.min(+el.max,+peer.max/ratio)):clamp(+el.value,+el.min,+el.max);
    pending={value,partner:locked?value*ratio:obj[other]};
    peer.value=+pending.partner.toFixed(2)
   };
   el.cancelSize=()=>{pending=null;displaySize()};
   el.onblur=()=>{
    if(pending&&s===shot()&&inspectedArtLayer()===l&&!busy&&!activeDrag&&
        Math.abs(obj[key]-pending.value)>.00001){
     record();obj[key]=pending.value;obj[other]=pending.partner;
     updateImageFit(l);artChanged(false)
    }
    pending=null;displaySize()
   };
   el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el.blur()}};
   continue
  }
  el.onfocus=()=>{pause();started=false};
  el.oninput=()=>{
   if(!obj||s!==shot()||busy||activeDrag||el.type==='number'&&el.value==='')return;
   if(!started){record();started=true}
   obj[key]=el.type==='number'?clamp(+el.value,+el.min,+el.max):el.value;
   if(key==='text'){
    delete obj.source;
    const pick=$('.layerRow.selected .layerPick');
    pick.lastElementChild.textContent=layerTitle(l);pick.title=layerTitle(l)+' · 点击编辑，拖动调整前后顺序'
   }
   if(l?.kind==='image'&&key==='alpha')$('#imageAlpha').value=obj.alpha;
   if(l?.kind==='image'&&key!=='alpha')updateImageFit(l);
   if(l?.kind==='text'&&(key==='w'||key==='h')){
     l.auto=false;const button=$('[data-toggle="auto"]');button?.classList.remove('on');button?.setAttribute('aria-pressed','false')
    }
   if(key==='sw'&&obj.sw===0&&obj.kind!=='text'&&!obj.solid){obj.solid=true;const solid=$('[data-toggle="solid"]');if(solid){solid.classList.add('on');solid.setAttribute('aria-pressed',true)}}
   artChanged(false)
  };
  el.onblur=()=>{if(el.type==='number')el.value=+obj[key].toFixed(2);started=false};
  if(el.type==='number')el.onkeydown=e=>{if(e.key==='Enter')el.blur()}
 }
}
