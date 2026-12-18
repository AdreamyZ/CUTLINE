// A group spans adjacent shots. Its boundaries are always derived from those shots.
const picked=new Set(),folded=new Set();
let pickAnchor=null;
function clearPicks(refresh=false){
 picked.clear();pickAnchor=null;
 if(refresh)syncPicks()
}
function blocks(list=shots()){
 const rows=[];let n=0;
 list.forEach((s,i)=>{
  let prev=rows.at(-1);
  if(prev&&prev.group?.id===s.group?.id)prev.last=i;
  else rows.push({first:i,last:i,group:s.group,order:s.group?++n:0})
 });
 return rows
}
const groups=()=>blocks().filter(g=>g.group);
const containing=i=>groups().find(g=>g.first<=i&&i<=g.last);
const groupRange=g=>code(g.first)+' – '+code(g.last);
const groupTime=g=>(displayEnd(g.last)-ftime(shots()[g.first].start)).toFixed(2)+' s';
function syncPicks(){
 strip.classList.toggle('selecting',!!picked.size);
 const tip=$('#status .tips');
 if(!tip.dataset.default)tip.dataset.default=tip.textContent;
 tip.textContent=picked.size?'已选 '+picked.size+' 镜　·　Ctrl + G 打组　·　Esc 取消':audioSelection?'拖动移动　·　Ctrl 拖选　·　Shift C 切开':isQuiet()?'空格 播放　·　C 切镜　·　M 动作　·　↑ ↓ 已切点':tip.dataset.default;
 $$(view!=='board'?'.clip[data-shot]':'article[data-shot]').forEach(el=>{
  const selected=picked.has(+el.dataset.shot);
  el.classList.toggle('picked',selected);
  const btn=el.querySelector('.chooseShot');
  if(btn)btn.setAttribute('aria-pressed',selected)
 });
 $$('.groupBar').forEach(el=>{
  const a=+el.dataset.group,b=+el.dataset.to;
  el.classList.toggle('playingGroup',a<=index&&index<=b);
  el.classList.toggle('picked',picked.size===b-a+1&&[...picked].every(i=>i>=a&&i<=b))
 });
 for(const btn of [$('#groupBtn'),$('#boardGroup')]){
  if(!btn)continue;
  const label=btn.querySelector('span'),count=btn.querySelector('b');
  label.textContent=(picked.size?activeGroup():shot()?.group)?'编辑组':'打组';
  count.textContent=picked.size;count.hidden=!picked.size;
  btn.classList.toggle('hasPicks',!!picked.size)
 }
 $('#delete').disabled=!audioSelection&&(!!picked.size||(!chosenAct&&!chosenCut&&!index));
 $('#delete').title=audioSelection?(soundRange?'所选范围留静音':'移除所选音频')+'  Delete':'移除切点并合并镜头  Delete';
 updateToolHint();
 const info=$('#selectionInfo');
 if(info)info.textContent=picked.size?'已选 '+picked.size+' 镜　·　Esc 取消选择':''
}
function pickShot(i,e){
 pause();stopLoop();chosenAct=chosenCut=null;
 if(!picked.size&&e.target.closest('.chooseShot')&&!e.shiftKey)pickAnchor=null;
 if(e.shiftKey){
  const from=pickAnchor??index;
  if(!e.ctrlKey&&!e.metaKey)picked.clear();
  for(let k=Math.min(i,from);k<=Math.max(i,from);k++)picked.add(k);
  pickAnchor=from
 }else{
  if(!picked.size&&pickAnchor!=null&&pickAnchor!==i)picked.add(pickAnchor);
  if(picked.has(i))picked.delete(i);else picked.add(i);
  pickAnchor=picked.size?i:null
 }
 syncPicks();
 if(view==='work'){$$('.bound.selected').forEach(el=>el.classList.remove('selected'));renderWave()}
}
function pickGroup(g,jump=false){
 if(!g)return;
 pause();stopLoop();chosenCut=chosenAct=null;clearPicks();
 if(jump){if(view!=='work')setView('work');go(g.first)}
 pickAnchor=g.first;for(let k=g.first;k<=g.last;k++)picked.add(k);
 if(view==='work'&&!jump){$$('.bound.selected').forEach(el=>el.classList.remove('selected'));renderWave()}
 syncPicks()
}
function selectGroupRange(g,play=false){
 pause();stopLoop();clearPicks();
 if(view!=='work')setView('work');
 go(g.first);rangeIn=shots()[g.first].start;rangeOut=endAt(g.last);
 zoomSec=clamp(ftime(rangeOut-rangeIn)*1.24,minZoom(),buffer.duration);
 offset=boundOffset((ftime(rangeIn+rangeOut)-zoomSec)/2);renderTimeline();
 if(play)loop(rangeIn,rangeOut)
}
function ungroup(g){
 if(!g)return toast('请先选择一个镜头组');
 record();
 for(const s of shots())if(s.group?.id===g.group.id)delete s.group;
 folded.delete(g.group.id);clearPicks();changed();
 toast('已解除「'+g.group.name+'」，保留全部镜头和切点')
}
function activeGroup(){
 const sel=[...picked];
 if(!sel.length)return containing(index);
 const g=containing(sel[0]);return g&&sel.every(i=>i>=g.first&&i<=g.last)?g:null
}
function groupCommand(){
 const order=[...picked].sort((a,b)=>a-b),g=activeGroup();
 if(g)return groupDialog(g);
 const first=order[0]??index;
 if(order.length>=2&&order.at(-1)-first+1!==order.length)return toast('打组需要连续的镜头。按住 Shift 点击末镜可连选。');
 if(shots().length<2)return toast('请先切出至少两个镜头，再选择相邻镜头打组');
 let a=first,b=order.at(-1)??first;
 if(a===b){if(b+1<shots().length&&!shots()[b+1].group)b++;else if(a>0&&!shots()[a-1].group)a--}
 groupDialog(null,a,b)
}
function groupDialog(g,a=g?.first,b=g?.last){
 const usedNames=new Set(groups().map(row=>row.group.name));
 let n=groups().length+1;while(usedNames.has('第 '+pad(n)+' 幕'))n++;
 const options=sel=>shots().map((s,i)=>`<option value="${i}" ${sel===i?'selected':''}>${code(i)}　${esc(s.name||stamp(ftime(s.start)))}</option>`).join('');
 dialog(g?'编辑镜头组':'将连续镜头打组',`<div class="groupForm">
 <label>组名<input id="groupName" value="${esc(g?.group.name||'第 '+pad(n)+' 幕')}" maxlength="60" placeholder="例如，收拾行李" autocomplete="off"></label>
 <div class="ends"><label>从<select id="groupStart">${options(a)}</select></label><label>到<select id="groupEnd">${options(b)}</select></label></div>
 <div id="groupDetail" role="status"></div>
 <div class="tip">组内仍可逐镜编排。${g?'修改首尾镜头可调整组的范围。':'也可在时间线上按住 Shift 连选，按 Ctrl + G 打组。'}</div></div>`,
 `${g?'<button id="ungroup" class="outline">解除分组</button><div class="space"></div>':''}<button id="cancelGroup" class="outline">取消</button><button class="primary" id="commitGroup">${g?'保存修改':'创建组'}</button>`);
 const name=$('#groupName'),start=$('#groupStart'),end=$('#groupEnd'),info=$('#groupDetail'),save=$('#commitGroup');
 function check(){
  const first=+start.value,last=+end.value;
  const clash=shots().slice(first,last+1).find(s=>s.group&&s.group.id!==g?.group.id);
  const error=!name.value.trim()?'请填写组名':first>last?'结束镜头要在起始镜头之后':first===last&&!(g&&g.first===g.last)?'请选择至少两个相邻镜头':clash?'与「'+clash.group.name+'」重叠。请调整范围或先解除该组。':'';
  info.classList.toggle('warning',!!error);save.disabled=!!error;
  info.textContent=error||groupRange({first,last})+'　·　'+(last-first+1)+' 镜　·　'+groupTime({first,last});
  return !error
 }
 name.oninput=start.onchange=end.onchange=check;check();name.select();name.focus();
 name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();save.click()}};
 on('#cancelGroup',()=>dlg.close());on('#ungroup',()=>{dlg.close();ungroup(g)});
 save.onclick=()=>{
  if(!check())return;
  const first=+start.value,last=+end.value,group={id:g?.group.id||id(),name:name.value.trim()};
  if(g&&first===g.first&&last===g.last&&group.name===g.group.name){dlg.close();return}
  record();shots().forEach((s,i)=>{
   if(i>=first&&i<=last)s.group=group;
   else if(s.group?.id===group.id)delete s.group
  });
  folded.delete(group.id);clearPicks();chosenAct=chosenCut=null;
  dlg.close();changed();toast('「'+group.name+'」　'+groupRange({first,last})+'　·　'+(last-first+1)+' 镜')
 }
}
function groupMenu(g,anchor){
 if(!g)return;
 menu(anchor,[['Layers','选中整组',()=>pickGroup(g,true)],['Pencil','编辑组名与范围',()=>groupDialog(g)],['Frame','整组设为选段',()=>selectGroupRange(g)],['Repeat','循环试听整组',()=>selectGroupRange(g,true)],null,['X','解除分组',()=>ungroup(g),'Ctrl Shift G']],true)
}
function renderGroups(rows){
 let markup='';
 for(const g of rows){
  const x=Math.max(0,fraction(ftime(shots()[g.first].start))),end=Math.min(1,fraction(displayEnd(g.last)));
  if(x>=end)continue;
  const px=(end-x)*tracks.clientWidth;
  markup+=`<button class="groupBar" style="left:${x*100}%;width:${(end-x)*100}%" data-group="${g.first}" data-to="${g.last}" title="${esc(g.group.name)}　${groupRange(g)}　${groupTime(g)} · 单击选组 · 双击编辑 · 右击更多">
  ${px>=42?'<b>'+pad(g.order)+'</b>':''}<strong>${esc(g.group.name)}</strong>
  ${px>=155?'<span>'+(g.last-g.first+1)+' 镜</span>':''}${px>=65?'<i class="groupMenu">'+icon('Ellipsis')+'</i>':''}</button>`
 }
 $('#groupLane').innerHTML=markup;
 syncPicks()
}
on('#groupBtn',groupCommand);

const openBoardNotes=new WeakSet();
function renderBoard(){
 const rows=blocks(),count=rows.filter(g=>g.group).length;
 const card=(s,i)=>{
  const open=openBoardNotes.has(s),name=esc(s.name.trim()||'未命名镜头');
  return `<article data-shot="${i}" class="${index===i?'current':''}${open?' isReading':''}">
   <button class="sceneImg boardJump" aria-label="编辑 ${code(i)} ${name}" title="返回编辑 · ${code(i)}">
    ${srcImg(s)?'<img alt="" draggable="false">':'<span>'+esc(bodyText(s).slice(0,24)||'黑场')+'</span>'}<b>${code(i)}</b></button>
   <button class="chooseShot" title="选择镜头，按 Shift 连选" aria-label="选择 ${code(i)}">${icon('Check')}</button>
   <div class="row"><b class="readName">${name}</b>${readingButton(open,'boardNote'+i)}<span class="muted">${curDur(i).toFixed(2)} s</span></div>
   <p id="boardNote${i}" class="readBody" tabindex="${open?'0':'-1'}">${esc(s.desc||s.caption||'暂未填写画面说明')}</p>
   <p class="muted">${stamp(ftime(s.start))}　/　${esc(s.scale)}　/　${esc(s.motion)}　${i<shots().length-1?'→ '+transitions[s.transition.type]:''}</p></article>`
 };
 const block=g=>{
  const closed=g.group&&folded.has(g.group.id);
  const wall=closed?'':`<div class="wall">${shots().slice(g.first,g.last+1).map((s,k)=>card(s,k+g.first)).join('')}</div>`;
  if(!g.group)return `<section class="loose">${count?'<div class="actHead muted">未分组　'+groupRange(g)+'</div>':''}${wall}</section>`;
  return `<section class="act" data-first="${g.first}"><div class="actHead">
   <button class="actTitle" aria-expanded="${!closed}" title="展开或收起本组">${icon(closed?'ChevronRight':'ChevronDown')}<b>${pad(g.order)}</b><strong>${esc(g.group.name)}</strong></button>
   <span class="muted">${groupRange(g)}　/　${g.last-g.first+1} 镜　/　${groupTime(g)}</span>
   <div class="space"></div><button data-do="range" title="回到时间线并选中整组的入点和出点">${icon('Frame')}设为选段</button>
   <button data-do="edit">${icon('Pencil')}编辑组</button><button data-do="more" class="icon" title="更多选项">${icon('Ellipsis')}</button>
  </div>${wall}</section>`
 };
 $('#board').innerHTML=`<div class="boardTools"><div class="row"><h1>分镜总览</h1><span class="muted">${esc(P.title)}　/　${count} 组　/　${shots().length} 镜　/　${stamp(buffer.duration)}</span><div class="space"></div>
 <button id="boardGroup" class="outline" title="选相邻镜头打组　Ctrl + G">${icon('Layers')}<span>打组</span><b hidden></b></button><button class="outline" id="bulk">${icon('ImagePlus')}连续配图</button><button class="dark" id="return">${icon('CornerDownLeft')}返回编辑</button></div>
 <div class="row"><p class="tip">点击缩略图编辑该镜头。勾选右上角或按住 Ctrl 多选，按住 Shift 连选。按住 Shift 拖入多张图片可依次配图。</p><div class="space"></div><b id="selectionInfo" role="status"></b></div></div>${rows.map(block).join('')}`;
 on('#return',()=>editAtShot(index));on('#bulk',()=>openImages(index,true));on('#boardGroup',groupCommand);
 for(const im of $$('#board .boardJump img'))im.src=srcImg(shots()[+im.closest('[data-shot]').dataset.shot]);
 fitReadingButtons($('#board'));
 $$('#board article[data-shot]').forEach(b=>b.onclick=e=>{
  if(busy||activeDrag)return;
  const i=+b.dataset.shot,read=e.target.closest('.readMore');
  if(read){if(e.detail<=1)toggleReading(read,shots()[i],openBoardNotes);return}
  if(e.target.closest('.chooseShot')||e.ctrlKey||e.metaKey||e.shiftKey)return pickShot(i,e);
  if(!e.target.closest('.boardJump'))return;
  clearPicks();editAtShot(i);pickAnchor=i
 });
 $$('.act').forEach(el=>{
  const g=containing(+el.dataset.first),key=g.group.id;
  el.querySelector('.actTitle').onclick=()=>{
   const old=el.getBoundingClientRect().top;
   if(folded.has(key))folded.delete(key);else folded.add(key);
   renderBoard();
   const currentAct=$('.act[data-first="'+g.first+'"]');
   $('#board').scrollTop+=currentAct.getBoundingClientRect().top-old;
   currentAct.querySelector('.actTitle').focus({preventScroll:true})
  };
  el.querySelector('[data-do="range"]').onclick=()=>selectGroupRange(g);
  el.querySelector('[data-do="edit"]').onclick=()=>groupDialog(g);
  el.querySelector('[data-do="more"]').onclick=e=>groupMenu(g,e.currentTarget)
 });
 syncPicks()
}
