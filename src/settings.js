// Editing coordinates are project pixels. Audio positions always stay in 48 kHz samples.
const validDimension=n=>Number.isInteger(n)&&n>=16&&n<=8192;
const validProjectRate=n=>Number.isFinite(n)&&n>=1&&n<=240&&Math.abs(n*1000-Math.round(n*1000))<1e-7;
// Count frames whose first rounded audio sample lies before the exclusive end.
// This keeps the last frame stable at fractional rates such as 23.976 and 29.97.
const projectFrames=(samples,hz)=>Math.max(0,Math.ceil((samples-.5)*hz/SOUND_RATE-1e-10));
function scaledCanvasSize(w,h,longest){
 const k=longest/Math.max(w,h);
 return {width:Math.max(1,Math.round(w*k)),height:Math.max(1,Math.round(h*k))}
}
function videoSizes(w,h){
 const sizes=[[w,h]];
 for(const edge of [2160,1080,720]){
  const k=edge/Math.min(w,h);
  if(k>=1)continue;
  const pair=[w,h].map(v=>Math.max(2,Math.round(v*k/2)*2));
  if(pair[0]<sizes.at(-1)[0]&&pair[1]<sizes.at(-1)[1])sizes.push(pair)
 }
 return sizes
}
function aspectName(w,h){
 let a=w,b=h;while(b)[a,b]=[b,a%b];
 return w/a+'∶'+h/a
}
function showProjectFormat(){
 const button=$('#fps'),label=P.width+' × '+P.height,rate=fps()+' FPS',key=label+' · '+rate;
 if(button.dataset.format===key)return;
 button.dataset.format=key;
 button.innerHTML=`<span>${label}</span>${rate}`;
 button.title='项目设置 · '+key+' · 点击修改分辨率、帧率和总时长';
 button.setAttribute('aria-label','项目设置，'+label+'，'+rate)
}
function syncProjectCanvas(){
 AW=P.width;AH=P.height;
 const ratio=AW/AH;
 document.documentElement.style.setProperty('--project-aspect',String(ratio));
 document.documentElement.classList.toggle('tallCanvas',ratio<1.4);
 const scale=Math.min(1,4096/Math.max(AW,AH),Math.sqrt(8847360/(AW*AH)));
 const w=Math.max(1,Math.round(AW*scale)),h=Math.max(1,Math.round(AH*scale));
 const c=monitor.canvas;
 if(c.width!==w||c.height!==h){
  c.width=w;c.height=h;prevFrameKey=null
 }
 Object.assign($('#scriptPeek canvas'),scaledCanvasSize(AW,AH,640));
 c.setAttribute('aria-label','分镜画布 '+AW+' × '+AH);
 hideScriptPeek();showProjectFormat()
}
// Keep the center of each element at its relative position. Scale images,
// strokes and paths uniformly. A centered frame-filling image stays covered.
function resizeArtwork(p,w,h){
 const ow=p.width,oh=p.height,sx=w/ow,sy=h/oh;
 if(ow===w&&oh===h)return;
 const k=Math.min(w,h)/Math.min(ow,oh);
 for(const s of p.shots){
  for(const l of s.art?.layers||[]){
   const centered=!l.turn&&Math.abs(l.x-ow/2)<.01&&Math.abs(l.y-oh/2)<.01;
   const fitted=l.kind==='image'&&centered&&(Math.abs(l.w-ow)<.05||Math.abs(l.h-oh)<.05);
   const cover=fitted&&(l.frameFit??s.fit)!=='contain'&&l.w>=ow-.05&&l.h>=oh-.05;
   const factor=fitted?(cover?Math.max:Math.min)(w/l.w,h/l.h):k;
   l.x*=sx;l.y*=sy;
   if(l.kind==='text'){
    // The box can wrap to its new safe width. Glyph proportions stay unchanged.
    l.w*=l.auto?sx:k;l.h*=l.auto?sy:k;
    l.size*=k;l.tracking*=k
   }else{
    l.w*=factor;l.h*=factor
   }
   for(const prop of ['sw','strokeSize','radius'])if(l[prop]!=null)l[prop]*=k
  }
 }
 p.width=w;p.height=h
}
function checkSettings(values){
 const {width,height,hz,samples}=values;
 if(!validDimension(width))return {field:'pwidth',error:'宽度请输入 16 到 8192 之间的整数。'};
 if(!validDimension(height))return {field:'pheight',error:'高度请输入 16 到 8192 之间的整数。'};
 if(!validProjectRate(hz))return {field:'projectFps',error:'帧率请输入 1 到 240 之间的数值，最多三位小数。'};
 if(!Number.isSafeInteger(samples)||samples<1)return {field:'projectDuration',error:'请输入正数时长，如 90 或 01:30.500。'};
 if(samples>SOUND_LIMIT)return {field:'projectDuration',error:'时长超出范围，最长为 '+quietClock(Math.floor(SOUND_LIMIT/48)*12)+'。'};
 const total=projectFrames(samples,hz),scale=hz/P.fps;
 const align=f=>Math.round(f*scale);
 let prev=-1;
 for(const [i,s] of P.shots.entries()){
  const next=align(s.start);
  if(next<=prev)return {field:'projectFps',error:code(i-1)+' 和 '+code(i)+' 在这个帧率下会重合，请调高帧率。'};
  prev=next
 }
 let needed=prev+1;
 for(const act of P.actions)needed=Math.max(needed,align(act.frame)+1);
 for(const card of P.story?.cards||[])if(card.anchor!=null)needed=Math.max(needed,align(card.anchor)+1);
 const take=P.story?.take;
 if(take){
  needed=Math.max(needed,align(take.end),align(take.limit||0));
  for(const part of take.list)if(part.anchor!=null)needed=Math.max(needed,align(part.anchor)+1)
 }
 const minSamples=Math.round(needed*SOUND_RATE/hz);
 if(total<needed||samples!==buffer.length&&samples<Math.min(minSamples,buffer.length)){
  const minText=quietClock(Math.ceil(minSamples/48)*12);
  return {field:'projectDuration',error:'为保留末镜和已有标记，总时长至少需要 '+minText+'。'}
 }
 return {total,scale,align,lastStart:prev}
}
function commitSettings(values,plan){
 const {title,artist,width,height,hz,samples}=values;
 const timeChanged=samples!==buffer.length,hzChanged=hz!==P.fps;
 const dimensionsChanged=width!==P.width||height!==P.height;
 if(!timeChanged&&!hzChanged&&!dimensionsChanged&&title===P.title&&artist===(P.artist||''))return;
 const {align,total}=plan;
 const p=structuredClone(P),q=p.sequence;
 p.title=title;p.artist=artist;
 if(dimensionsChanged)resizeArtwork(p,width,height);
 if(hzChanged){
  p.fps=hz;
  for(const s of p.shots){
   s.start=align(s.start);
   if(s.transition.frames>0)s.transition.frames=Math.max(2,align(s.transition.frames))
  }
  for(const a of p.actions)a.frame=align(a.frame);
  scaleStory(p,align,total);
  q.blockFrames=Math.max(1,align(q.blockFrames));
  if(q.pictureEnd){
   // Legacy frame-based padding has a fixed length in seconds.
   q.silenceEnd=Math.max(q.silenceEnd||0,Math.round(q.pictureEnd*samplesPerFrame(P)));
   q.pictureEnd=0
  }
 }
 if(timeChanged)Object.assign(q,{durationSamples:samples,pictureEnd:0,silenceEnd:0});
 // No active project state is touched until the complete candidate is valid.
 validate(p,media,sampleSeconds(samples));
 const result=timeChanged?compileSound(p,soundBank):null;
 const oldZoom=zoomSec,oldSeconds=buffer.duration,oldFrames=last();
 const focus=clamp(align(frame),0,total-1);
 const inFrame=rangeIn===null?null:align(rangeIn);
 const outFrame=rangeOut===null?null:rangeOut===oldFrames&&hzChanged?projectFrames(buffer.length,hz):align(rangeOut);
 const action=P.actions.indexOf(chosenAct);
 pause();stopLoop();closePop();hidePointLabel();
 if(scrubSource)try{scrubSource.stop()}catch{}
 record();resetCanvasUI();P=p;
 chosenAct=p.actions[action]||null;inspectStill=null;
 if(result)useSound(result);
 frame=focus;index=at(frame);
 if(hzChanged||timeChanged){
  hideAudioRange();
  rangeIn=inFrame;rangeOut=outFrame;
  if(rangeIn!==null&&rangeIn>=total)rangeIn=rangeOut=null;
  if(rangeOut!==null)rangeOut=Math.min(total,rangeOut);
  if(rangeOut!==null&&rangeOut<=(rangeIn??0))rangeIn=rangeOut=null;
  if(oldZoom>=oldSeconds-.00001){zoomSec=buffer.duration;offset=0}
  else{zoomSec=clamp(oldZoom,minZoom(),buffer.duration);offset=boundOffset(offset)}
 }
 syncProjectCanvas();rememberGuidance();changed()
}
function projectSettings(focus='pwidth'){
 if(!current||busy||activeDrag||!P)return;
 const initial=quietClock(buffer.length*QUIET_RATE/SOUND_RATE);
 const formats=[
  ['横屏',[[1280,720,'720p'],[1920,1080,'1080p'],[2560,1440,'1440p'],[3840,2160,'4K UHD']]],
  ['竖屏',[[720,1280,'9∶16'],[1080,1920,'9∶16'],[2160,3840,'9∶16']]],
  ['方形与其他画幅',[[1080,1080,'1∶1'],[1080,1350,'4∶5'],[1080,1440,'3∶4'],[1440,1080,'4∶3'],[1920,800,'2.4∶1'],[2048,1080,'DCI 2K'],[4096,2160,'DCI 4K']]]
 ];
 const rates=[12,15,23.976,24,25,29.97,30,48,50,59.94,60,120];
 function preset(id,label,options){
  return '<span class="psPreset"><select id="'+id+'" aria-label="'+label+'预设"><option value="" hidden disabled selected>常用预设</option>'+options+'</select>'+icon('ChevronDown')+'</span>'
 }
 const sizes=preset('sizePreset','分辨率',formats.map(([label,items])=>'<optgroup label="'+label+'">'+items.map(([w,h,name])=>'<option value="'+w+'x'+h+'">'+w+' × '+h+'　'+name+'</option>').join('')+'</optgroup>').join(''));
 const frameRates=preset('ratePreset','帧率',rates.map(v=>'<option value="'+v+'">'+v+' FPS</option>').join(''));
 dialog('项目设置',`<form id="projectSettingsForm" autocomplete="off" novalidate>
  <div class="psIdentity">
   <label>项目名称<input id="pname" maxlength="80" value="${esc(P.title)}" required></label>
   <label>歌手<input id="part" maxlength="60" value="${esc(P.artist||'')}" placeholder="选填"></label>
  </div>
  <div class="psFormat">
   <div class="psRow"><label for="pwidth">分辨率</label><span id="psAspect"></span><span class="space"></span>${sizes}</div>
   <div class="psSize">
    <label class="psField"><span>宽</span><input id="pwidth" aria-label="画面宽度" inputmode="numeric" value="${P.width}" required><span>px</span></label>
    <button type="button" id="swapSize" title="交换宽高" aria-label="交换宽高">${icon('ArrowLeftRight')}</button>
    <label class="psField"><span>高</span><input id="pheight" aria-label="画面高度" inputmode="numeric" value="${P.height}" required><span>px</span></label>
   </div>
  </div>
  <div class="psTimes">
   <div><div class="psRow"><label for="projectFps">帧率</label><span class="space"></span>${frameRates}</div>
    <label class="psField"><input id="projectFps" aria-label="帧率" inputmode="decimal" value="${P.fps}" required><span>FPS</span></label></div>
   <div><div class="psRow"><label for="projectDuration">总时长</label></div>
    <label class="psField"><input id="projectDuration" aria-label="总时长" value="${initial}" placeholder="90 或 01:30" required><span id="psTimeUnit">分:秒</span></label></div>
  </div>
  <div id="psFeedback" role="status" aria-live="polite"><span id="psTotal"></span><span id="psHint"></span></div>
 </form>`,`<button id="psCancel" class="outline">取消</button><button id="rn" type="submit" form="projectSettingsForm" class="primary">应用</button>`);
 const form=$('#projectSettingsForm'),width=$('#pwidth'),height=$('#pheight'),rate=$('#projectFps'),duration=$('#projectDuration');
 const parse=(el,pattern)=>{
  const s=el.value.trim().replace(/[，,]/g,'.');
  return pattern.test(s)?Number(s):NaN
 };
 function refresh(){
  const text=duration.value.trim();
  const v={title:$('#pname').value.trim()||'未命名',artist:$('#part').value.trim(),
   width:parse(width,/^\d+$/),height:parse(height,/^\d+$/),hz:parse(rate,/^\d+(?:\.\d{1,3})?$/),
   samples:text===initial?buffer.length:parseQuiet(text)*(SOUND_RATE/QUIET_RATE)};
  const plan=checkSettings(v);
  const colons=(text.match(/[:：]/g)||[]).length;
  $('#psTimeUnit').textContent=!text||colons===1?'分:秒':colons===2?'时:分:秒':'秒';
  const validSize=validDimension(v.width)&&validDimension(v.height);
  $('#psAspect').textContent=validSize?aspectName(v.width,v.height):'';
  for(const el of [width,height,rate,duration])el.setAttribute('aria-invalid',String(el.id===plan.field));
  const hint=$('#psHint'),feedback=$('#psFeedback');
  feedback.classList.toggle('invalid',!!plan.error);
  $('#rn').disabled=!!plan.error;
  $('#psTotal').textContent=plan.error?'':plan.total.toLocaleString('zh-CN')+' 帧';
  const lastTime=plan.error?'':stamp(sampleSeconds(v.samples)-plan.lastStart/v.hz);
  hint.textContent=plan.error||(v.samples!==buffer.length?'末镜 '+lastTime+(v.hz!==P.fps?'，切点将对齐新帧率。':'，前面的切点不动。'):
   v.hz!==P.fps?'镜头、动作和转场将按时间对齐到新帧率。':
   v.width!==P.width||v.height!==P.height?(v.width*P.height===v.height*P.width?'画布和图层将按相同比例缩放。':'铺满画面的图片会居中裁切，图层保持比例。'):'总时长可填秒数或分秒，如 90 或 01:30。');
  return {v,plan}
 }
 for(const el of [width,height,rate,duration]){
  el.setAttribute('aria-describedby','psFeedback');
  el.addEventListener('focus',()=>el.select())
 }
 form.oninput=e=>{if(e.target.tagName!=='SELECT')refresh()};
 // Choosing a preset fills the same editable fields. It never commits the dialog.
 $('#sizePreset').onchange=e=>{
  if(!e.target.value)return;
  [width.value,height.value]=e.target.value.split('x');e.target.value='';refresh()
 };
 $('#ratePreset').onchange=e=>{
  if(!e.target.value)return;
  rate.value=e.target.value;e.target.value='';refresh()
 };
 on('#swapSize',()=>{[width.value,height.value]=[height.value,width.value];refresh()});
 on('#psCancel',()=>dlg.close());
 form.onsubmit=e=>{
  e.preventDefault();
  const {v,plan}=refresh();
  if(plan.error){$('#'+plan.field).focus();return}
  try{commitSettings(v,plan);dlg.close()}
  catch(error){$('#psFeedback').classList.add('invalid');$('#psTotal').textContent='';$('#psHint').textContent=error.message}
 };
 refresh();const el=$('#'+focus);el.focus();el.select()
}
