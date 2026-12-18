// A color drag is one edit. Keep a temporary paint sample until the user accepts it.
function colorSample(el,s,obj,key){
 const a=s.art,bg=key==='bg',indexAtStart=index,doc=P;
 const original=obj[key].toLowerCase(),layer=bg?null:{...obj},slot=bg?-1:a.layers.indexOf(obj);
 let value=original,raf=0,done=false,shown=false,under=null,over=null;
 const valid=()=>!done&&P===doc&&shots()[indexAtStart]===s&&s.art===a&&(bg||a.layers[slot]===obj);
 // Cache the static content separately on either side of the selected layer.
 // No thumbnails, image encodes, project snapshots or writes in the drag loop.
 function plate(list,background){
  if(!list.length)return null;
  const canvas=document.createElement('canvas');canvas.width=monitor.canvas.width;canvas.height=monitor.canvas.height;
  const c=canvas.getContext('2d');c.scale(canvas.width/AW,canvas.height/AH);c.imageSmoothingQuality='high';
  if(background){c.fillStyle=background;c.fillRect(0,0,AW,AH)}
  for(const item of list)paintLayer(c,item);
  return canvas
 }
 function drawSample(){
  raf=0;
  if(!valid()||index!==indexAtStart||view!=='work'||playing)return;
  if(!shown){
   under=slot>0?plate(a.layers.slice(0,slot),a.bg):null;
   over=plate(a.layers.slice(slot+1),null);shown=true
  }
  if(under)monitor.drawImage(under,0,0);
  else{monitor.fillStyle=bg?value:a.bg;monitor.fillRect(0,0,monitor.canvas.width,monitor.canvas.height)}
  if(layer){
   layer[key]=value;
   if(key==='stroke'&&!layer.sw&&layer.kind!=='text')layer.sw=5;
   monitor.save();monitor.scale(monitor.canvas.width/AW,monitor.canvas.height/AH);paintLayer(monitor,layer);monitor.restore()
  }
  if(over)monitor.drawImage(over,0,0);
  prevFrameKey=null
 }
 function preview(color){
  if(!valid()||!artColor(color)||value===color)return;
  value=color;el.value=value;
  if(!raf)raf=requestAnimationFrame(drawSample)
 }
 function finish(cancel=false){
  if(done)return;
  cancelAnimationFrame(raf);
  const ok=valid();done=true;under=over=null;
  if(!ok)return;
  const edit=!cancel&&value!==original;
  if(edit){
   record();obj[key]=value;
   if(key==='stroke'&&!obj.sw&&obj.kind!=='text'){
    obj.sw=5;
    const width=$('#selectedArt [data-prop="sw"]');if(width&&activeArt()===obj)width.value=5
   }
   invalidatePoster(s)
  }
  el.value=obj[key];
  if(view==='work'&&indexAtStart===index&&(edit||shown)){
   display(true);
   if(edit&&activeArt()===obj)layerThumbnail($('.layerRow.selected canvas'),obj)
  }
  if(edit){
   if(view==='work'){renderStrip();scriptPoster(indexAtStart);refreshTransitionThumbs()}
   scheduleSave()
  }
 }
 return {preview,finish,original}
}
function bindArtColor(el,s,obj,key){
 let sample=null;
 function finish(){
  if(!sample)return;
  const prev=sample;sample=null;prev.finish()
 }
 el.onfocus=()=>{if(playing)pause()};
 el.oninput=()=>{
  if(!obj||el.matches(':disabled')||!el.isConnected||s!==shot())return;
  sample??=colorSample(el,s,obj,key);sample.preview(el.value)
 };
 el.onchange=()=>{if(!sample&&obj[key]!==el.value)el.oninput();finish()};
 el.onblur=finish;
 el.onclick=e=>{
  if(e.shiftKey)return; // Shift-click keeps the native picker available.
  e.preventDefault();finish();openArtColor(el,s,obj,key)
 };
}

// Keep the picker in the dock or over the inspector, clear of the image being graded.
function hueParts(hex,fallback=0){
 const n=parseInt(hex.slice(1),16);
 const r=(n>>16)/255,g=(n>>8&255)/255,b=(n&255)/255;
 const v=Math.max(r,g,b),d=v-Math.min(r,g,b);
 const h=!d?fallback:((v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4)*60+360)%360;
 return {h,s:v?d/v:0,v}
}
function hueHex({h,s,v}){
 function component(n){
  const k=(n+h/60)%6;
  return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0')
 }
 return '#'+component(5)+component(3)+component(1)
}
function openArtColor(el,s,obj,key){
 if(!el.isConnected||el.matches(':disabled')||activeDrag||busy||!current||s!==shot())return;
 if(playing)pause();
 if(popExit)closePop();
 const sample=colorSample(el,s,obj,key),orig=sample.original;
 let hsv=hueParts(orig);
 const title=esc(el.getAttribute('aria-label'));
 pop(el,`<div id="artPicker" role="dialog" aria-label="${title}取色器">
  <div class="colorBar"><b>${title}</b><span class="space"></span>
  <button id="oldInk" aria-label="恢复原色" title="恢复原色" style="background-color:${orig}"></button><span id="newInk" title="当前颜色"></span>
  ${typeof EyeDropper==='function'?'<button class="icon" id="eyeInk" title="吸取屏幕颜色" aria-label="吸取屏幕颜色"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="m12.5 6.5 3.8-3.8a3.3 3.3 0 0 1 4.7 4.7l-3.8 3.8M10.5 5l8.8 8.8M12 7l-9 9v3l-1 3 3-1h3l9-9"/></svg></button>':''}
  </div>
  <div id="inkSV" role="group" tabindex="0" aria-label="饱和度与明度。左右调饱和度，上下调明度"><i></i></div>
  <input id="inkHue" type="range" min="0" max="360" step="0.1" aria-label="色相">
  <div class="colorBar"><label class="codeInk"><span>#</span><input id="inkHex" aria-label="十六进制色值" maxlength="7" spellcheck="false" autocomplete="off"></label>
  <span class="space"></span><button id="cancelInk" title="取消 · Esc">取消</button><button id="applyInk" class="primary" title="确定 · Enter">确定</button></div>
 </div>`);
 const p=$('#pop'),picker=$('#artPicker'),hue=$('#inkHue'),sv=$('#inkSV'),marker=sv.firstElementChild,input=$('#inkHex');
 const inspector=$('#inspector'),dock=inspector.offsetWidth?inspector:$('#artPanel'),rect=dock.getBoundingClientRect(),origin=el.getBoundingClientRect();
 const top=clamp(origin.top+origin.height/2-p.offsetHeight/2,rect.top+6,Math.max(rect.top+6,rect.bottom-p.offsetHeight-6));
 p.style.left=clamp(Math.round(rect.left+(rect.width-p.offsetWidth)/2),6,innerWidth-p.offsetWidth-6)+'px';
 p.style.top=clamp(Math.round(top),6,innerHeight-p.offsetHeight-6)+'px';
 el.setAttribute('aria-expanded','true');
 const exit=cancel=>{
  el.setAttribute('aria-expanded','false');
  const final=cancel?null:readHex(true);
  if(final)sample.preview(final);
  sample.finish(!final)
 };
 popExit=exit;
 function update(skipInput=false){
  const hex=hueHex(hsv);
  if(!skipInput)input.value=hex.slice(1).toUpperCase();
  input.removeAttribute('aria-invalid');
  hue.value=hsv.h;sv.style.backgroundColor='hsl('+hsv.h+' 100% 50%)';
  marker.style.left=hsv.s*100+'%';marker.style.top=(1-hsv.v)*100+'%';
  marker.style.backgroundColor=hex;$('#newInk').style.backgroundColor=hex;
  sample.preview(hex)
 }
 function readHex(final){
  let val=input.value.trim().replace(/^#/,'');
  if(final&&/^[\da-f]{3}$/i.test(val))val=[...val].map(c=>c+c).join('');
  return /^[\da-f]{6}$/i.test(val)?'#'+val.toLowerCase():null
 }
 function parseInput(final){
  const value=readHex(final);
  if(!value){
   if(final){input.setAttribute('aria-invalid','true');input.focus();input.select()}
   return false
  }
  hsv=hueParts(value,hsv.h);update(!final);return true
 }
 input.oninput=()=>{input.removeAttribute('aria-invalid');parseInput(false)};
 input.onfocus=()=>input.select();
 hue.oninput=()=>{hsv.h=+hue.value;update()};
 hue.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();hsv.h=clamp(hsv.h+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*(e.shiftKey?10:1),0,360);update()
 };
 let area=null,pointer=null;
 function adjust(e){
  hsv.s=clamp((e.clientX-area.left)/area.width,0,1);
  hsv.v=clamp(1-(e.clientY-area.top)/area.height,0,1);
  update()
 }
 sv.onpointerdown=e=>{
  if(e.button||pointer!=null)return;
  e.preventDefault();sv.focus({preventScroll:true});pointer=e.pointerId;
  sv.setPointerCapture(pointer);area=sv.getBoundingClientRect();adjust(e)
 };
 sv.onpointermove=e=>{if(pointer===e.pointerId)adjust(e)};
 sv.onpointerup=e=>{if(pointer===e.pointerId){adjust(e);pointer=null}};
 sv.onlostpointercapture=sv.onpointercancel=()=>{pointer=null};
 sv.onkeydown=e=>{
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();const step=e.shiftKey?.1:.01;
  hsv.s=clamp(hsv.s+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),0,1);
  hsv.v=clamp(hsv.v+(e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0),0,1);update()
 };
 on('#oldInk',()=>{hsv=hueParts(orig);update()});
 on('#cancelInk',()=>closePop(true));
 on('#applyInk',()=>{if(parseInput(true))closePop()});
 on('#eyeInk',async()=>{
  try{
   const {sRGBHex}=await new EyeDropper().open();
   if(popExit===exit&&artColor(sRGBHex)){hsv=hueParts(sRGBHex,hsv.h);update()}
  }catch(e){if(e.name!=='AbortError')toast('这个浏览器暂时无法吸色，请直接输入色值')}
 });
 picker.onkeydown=e=>{
  e.stopPropagation();
  if(e.key==='Enter'&&!e.isComposing&&!e.target.closest('button')){e.preventDefault();$('#applyInk').click()}
  else if(e.key==='Tab'){
   const fields=[...picker.querySelectorAll('button,input,[tabindex="0"]')],i=fields.indexOf(e.target);
   if(e.shiftKey&&i===0||!e.shiftKey&&i===fields.length-1){
    e.preventDefault();fields[e.shiftKey?fields.length-1:0].focus()
   }
  }
 };
 update();sv.focus({preventScroll:true})
}
window.addEventListener('keydown',e=>{
 if(!popExit||e.isComposing)return;
 if(e.key==='Escape'){
  e.preventDefault();e.stopImmediatePropagation();closePop(true)
 }
},true);
