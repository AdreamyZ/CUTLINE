// All pointer coordinates are converted back to design space before hit testing.
const artSurface=$('#preview'),controlSurface=$('#handles'),hitCanvas=document.createElement('canvas').getContext('2d');
const artFactor=()=>AW/Math.max(1,artSurface.getBoundingClientRect().width);
function artPoint(e){
 const b=artSurface.getBoundingClientRect();
 return {x:(e.clientX-b.left)*AW/b.width,y:(e.clientY-b.top)*AH/b.height}
}
function rotateVec(x,y,angle){
 const sin=Math.sin(angle*DEG),cos=Math.cos(angle*DEG);
 return {x:x*cos-y*sin,y:x*sin+y*cos}
}
const toLocal=(l,p)=>rotateVec(p.x-l.x,p.y-l.y,-l.turn);
function toWorld(l,x,y){const p=rotateVec(x,y,l.turn);p.x+=l.x;p.y+=l.y;return p}
function pointDist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function layerHit(l,p){
 if(l.hidden||l.locked||!l.alpha)return false;
 const q=toLocal(l,p),b=layerBox(l);
 if(l.kind==='text'||l.kind==='image')return Math.abs(q.x)<=b.w*.5&&Math.abs(q.y)<=b.h*.5;
 const path=makePath(pathNodes(l),closedLayer(l));hitCanvas.lineWidth=Math.max(12*artFactor(),l.sw);
 return closedLayer(l)&&l.solid&&hitCanvas.isPointInPath(path,q.x,q.y)||hitCanvas.isPointInStroke(path,q.x,q.y)
}
function findLayer(p){return initArt(shot()).layers.findLast(l=>layerHit(l,p))}
function layerGrips(l){
 const b=layerBox(l),f=artFactor(),w=b.w/2,h=b.h/2,out=[];
 const inset=6*f,fit=l.kind==='image'&&!l.turn;
 const add=(x,y,cursor)=>{
  const pos=toWorld(l,x*w,y*h);
  if(fit){
   if(x)pos.x=clamp(pos.x,inset,AW-inset);
   if(y)pos.y=clamp(pos.y,inset,AH-inset)
  }
  out.push({...pos,xDir:x,yDir:y,cursor})
 };
 if(l.shape==='line'||l.kind==='pen'&&b.h<4*f){add(-1,0,'ew-resize');add(1,0,'ew-resize')}
 else if(l.kind==='pen'&&b.w<4*f){add(0,-1,'ns-resize');add(0,1,'ns-resize')}
 else{
  add(-1,-1,'nwse-resize');add(1,-1,'nesw-resize');add(1,1,'nwse-resize');add(-1,1,'nesw-resize');
  if(b.h>22*f&&(l.kind!=='text'||!l.vertical)){add(-1,0,'ew-resize');add(1,0,'ew-resize')}
  if(b.w>22*f&&(l.kind!=='text'||l.vertical)){add(0,-1,'ns-resize');add(0,1,'ns-resize')}
 }
 let spin=toWorld(l,0,-h-23*f);
 if(spin.y<inset&&!l.turn)spin.y=Math.max(0,l.y-h)+29*f;
 if(spin.x>inset&&spin.x<AW-inset&&spin.y>=inset&&spin.y<AH-inset)out.push({...spin,spin:true,cursor:'grab'});
 return out
}
function gripAt(l,p){
 if(!l||l.hidden||l.locked)return;
 const b=layerBox(l),f=artFactor();
 if(pointDist(l,p)<5*f&&Math.min(b.w,b.h)<18*f)return;
 return layerGrips(l).find(h=>pointDist(h,p)<8*f)
}
function showPenHelp(msg){
 const hint=$('#penToolHelp');
 if(hint&&hint.textContent!==msg)hint.textContent=msg
}
function drawControls(){
 const enabled=canvasEditing(),active=activeArt(),pen=artUI.pen,edit=artUI.editing&&active;
 $('#film').classList.toggle('artActive',enabled);
 $('#film').classList.toggle('penActive',!!pen);
 controlSurface.hidden=!enabled;
 if(!enabled){showPenHelp('');return}
 const r=artSurface.getBoundingClientRect(),f=AW/Math.max(r.width,1),D=devicePixelRatio||1;
 const w=Math.max(1,Math.round(r.width*D)),h=Math.max(1,Math.round(r.height*D));
 if(controlSurface.width!==w||controlSurface.height!==h){controlSurface.width=w;controlSurface.height=h}
 const c=controlSurface.getContext('2d');
 c.setTransform(w/AW,0,0,h/AH,0,0);c.clearRect(0,0,AW,AH);
 const yellow='#ffe004',dark='#273743',white='#ffffff';
 function dot(p,round=false,color=white,big=false){
  const a=(big?5:3.6)*f;c.beginPath();
  if(round)c.arc(p.x,p.y,a,0,Math.PI*2);else c.rect(p.x-a,p.y-a,2*a,2*a);
  c.fillStyle=color;c.strokeStyle=dark;c.lineWidth=1.25*f;c.fill();c.stroke()
 }
 function segment(a,b,color=yellow){
  c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.strokeStyle=color;c.lineWidth=f;c.stroke()
 }
 if(pen||edit){
  const ns=pen?pen.nodes:penWorldNodes(active),nodes=ns.slice();
  if(pen?.pointer&&ns.length&&!activeDrag)nodes.push(pathNode(pen.pointer.x,pen.pointer.y));
  showPenHelp(pen?(ns.length?'点击起点闭合　·　Enter 完成　·　Esc 取消':'点按画直线　·　按住拖动拉出曲线'):'点线加节点　·　Alt 拖出曲线　·　回车完成');
  const path=makePath(nodes,!!edit&&active.closed);
  c.strokeStyle=dark;c.lineWidth=3.7*f;c.stroke(path);c.strokeStyle=yellow;c.lineWidth=1.65*f;c.stroke(path);
  for(const [i,p] of ns.entries()){
   for(const [x,y] of [[p.a,p.b],[p.c,p.d]]){
    if(!x&&!y)continue;
    const q={x:p.x+x,y:p.y+y};segment(p,q);dot(q,true,white)
   }
   dot(p,!!pen&&i===0,i===artUI.point||i===0&&pen?yellow:white,i===0&&pen)
  }
  return
 }
 showPenHelp('');
 if(!active||active.hidden||active.locked)return;
 const l=active,b=layerBox(l);
 c.save();c.translate(l.x,l.y);c.rotate(l.turn*DEG);
 c.strokeStyle='#213747b8';c.lineWidth=3*f;c.strokeRect(-b.w/2,-b.h/2,b.w,b.h);
 c.strokeStyle=yellow;c.lineWidth=1.4*f;c.strokeRect(-b.w/2,-b.h/2,b.w,b.h);c.restore();
 for(const g of layerGrips(l)){
  if(g.spin)segment(toWorld(l,0,-b.h/2),g);
  dot(g,g.spin,g.spin?yellow:white,g.spin)
 }
 c.setLineDash([6*f,3*f]);
 if(artUI.snapX!=null)segment({x:artUI.snapX,y:0},{x:artUI.snapX,y:AH},'#00e5f5');
 if(artUI.snapY!=null)segment({x:0,y:artUI.snapY},{x:AW,y:artUI.snapY},'#00e5f5')
 c.setLineDash([])
}
new ResizeObserver(()=>{if(P&&canvasEditing())drawControls()}).observe(artSurface);
function moveArt(l,x,y,free){
 const b=layerBox(l),c=Math.abs(Math.cos(l.turn*DEG)),s=Math.abs(Math.sin(l.turn*DEG));
 function snap(v,n,r,key){
  artUI[key]=null;
  if(!free)for(const [pos,guide] of [[n/2,n/2],[r,0],[n-r,n]]){
   if(Math.abs(v-pos)<=5*artFactor()){artUI[key]=guide;return pos}
  }
  return clamp(v,Math.min(r,20)-r,n+r-Math.min(r,20))
 }
 l.x=snap(x,AW,(c*b.w+s*b.h)/2,'snapX');l.y=snap(y,AH,(s*b.w+c*b.h)/2,'snapY')
}
function resizeArt(l,orig,grip,start,p,e){
 const b=layerBox(orig),dx=grip.xDir,dy=grip.yDir;
 const d=rotateVec(p.x-start.x,p.y-start.y,-orig.turn),k=e.altKey?2:1;
 let w=dx?clamp(b.w+d.x*dx*k,8,20000):b.w,h=dy?clamp(b.h+d.y*dy*k,8,20000):b.h;
 const text=l.kind==='text';
 if(dx&&dy&&(text||((l.kind==='image')!==e.shiftKey))){
  const factor=clamp((w*b.w+h*b.h)/(b.w*b.w+b.h*b.h),Math.max(8/b.w,8/b.h),20000/Math.max(b.w,b.h));
  w=orig.w*factor;h=orig.h*factor;
  if(text){l.size=clamp(Math.round(orig.size*factor),1,Math.max(900,Math.min(AW,AH)));l.tracking=clamp(orig.tracking*factor,-Math.max(30,30*artUnit()),Math.max(180,180*artUnit()));l.w=clamp(w,8,20000);l.h=clamp(h,8,20000)}
 }
 if(text){
  if(!dy||!dx){l.auto=false;if(dy)l.h=h;else l.w=w}
  const z=textLayout(l);w=z.w;h=z.h
 }else{l.w=w;l.h=h}
 const center=rotateVec(dx*(w-b.w)/2,dy*(h-b.h)/2,orig.turn);
 if(!e.altKey){l.x=orig.x+center.x;l.y=orig.y+center.y}else{l.x=orig.x;l.y=orig.y}
}
function paintTransform(l){
 updateImageFit(l);
 for(const el of $$('#selectedArt input[type=number]')){
  const value=l[el.dataset.prop];if(value!=null&&document.activeElement!==el)el.value=+value.toFixed(2)
 }
 display(true)
}
function dragLayer(e,l,p,g){
 const original=structuredClone(l),a0=Math.atan2(p.y-l.y,p.x-l.x)/DEG;
 let moved=false;
 drag(e,m=>{
  const q=artPoint(m);if(!moved&&pointDist(p,q)<1.5*artFactor())return;
  if(!moved){moved=true;artUI.drag=true;record()}
  if(g?.spin){
   let t=original.turn+Math.atan2(q.y-l.y,q.x-l.x)/DEG-a0;
   if(m.shiftKey)t=Math.round(t/15)*15;
   l.turn=Math.round((((t+540)%360)-180)*10)/10
  }else if(g)resizeArt(l,original,g,p,q,m);
  else moveArt(l,original.x+q.x-p.x,original.y+q.y-p.y,m.altKey);
  paintTransform(l)
 },()=>{
  artUI.drag=false;artUI.snapX=artUI.snapY=null;
  if(moved){artChanged(false);const auto=$('[data-toggle="auto"]');if(auto){auto.classList.toggle('on',!!l.auto);auto.setAttribute('aria-pressed',!!l.auto)}}
 })
}

// Pen nodes store local anchors and two relative cubic handles.
// Finishing a stroke normalizes it once, so subsequent resizes are reversible.
function startPen(){
 resetCanvasUI();focusCanvas();artUI.pen={nodes:[],pointer:null};
 renderArtPanel();revealArtControls();display(true)
}
function backPen(){
 if(!artUI.pen||activeDrag)return;
 const nodes=artUI.pen.nodes;nodes.pop();artUI.point=nodes.length-1;drawControls()
}
function setPenNodes(l,nodes){
 let x1=Infinity,x2=-Infinity,y1=Infinity,y2=-Infinity;
 for(const n of nodes)for(const [x,y] of [[n.x,n.y],[n.x+n.a,n.y+n.b],[n.x+n.c,n.y+n.d]]){
  x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y)
 }
 l.x=(x1+x2)/2;l.y=(y1+y2)/2;l.w=Math.max(1,x2-x1);l.h=Math.max(1,y2-y1);l.turn=0;
 l.nodes=nodes.map(n=>pathNode((n.x-l.x)/l.w,(n.y-l.y)/l.h,n.a/l.w,n.b/l.h,n.c/l.w,n.d/l.h))
}
function penWorldNodes(l){
 return pathNodes(l).map(n=>{
  const p=toWorld(l,n.x,n.y),a=rotateVec(n.a,n.b,l.turn),b=rotateVec(n.c,n.d,l.turn);
  return pathNode(p.x,p.y,a.x,a.y,b.x,b.y)
 })
}
function penLayer(nodes,closed){
 const l={...layerBase('pen',1,1),closed,solid:closed,stroke:closed?'#243446':'#ffdf00',sw:closed?0:9*artUnit()};
 setPenNodes(l,nodes);return l
}
function finishPen(closed){
 if(!artUI.pen||activeDrag)return;
 const ns=artUI.pen.nodes;
 if(ns.length<(closed?3:2))return toast(closed?'闭合形状至少需要三个锚点':'请至少画两个锚点，或按 Esc 取消');
 addArt(penLayer(ns,closed))
}
// Commit a usable open path before moving to another shot, tool, document or export.
// Keep the original pointer target alive until its own handler has received the gesture.
function leavePen(){
 if(!artUI.pen||activeDrag)return;
 const ns=artUI.pen.nodes,s=shot(),save=ns.length>1&&s.id===artUI.owner;
 resetCanvasUI();
 if(save){
  record();initArt(s).layers.push(penLayer(ns,false));syncArt(s);scriptPoster(index);refreshTransitionThumbs();scheduleSave();
  requestAnimationFrame(()=>{if(P&&view==='work'&&!activeDrag)renderStrip()})
 }
 renderArtPanel();display(true)
}
function drawPenPoint(e,p){
 const pen=artUI.pen,ns=pen.nodes,last=ns.at(-1);
 if(ns.length>2&&pointDist(p,ns[0])<9*artFactor())return finishPen(true);
 if(last&&pointDist(p,last)<4*artFactor()){
  if(ns.length>=2){finishPen(false);artUI.justFinished=e.timeStamp}
  return
 }
 if(last&&e.shiftKey){
  const a=Math.round(Math.atan2(p.y-last.y,p.x-last.x)/(Math.PI/4))*Math.PI/4,d=pointDist(p,last);
  p.x=last.x+Math.cos(a)*d;p.y=last.y+Math.sin(a)*d
 }
 const n=pathNode(p.x,p.y);ns.push(n);artUI.point=ns.length-1;pen.pointer=null;drawControls();
 drag(e,m=>{
  const q=artPoint(m),x=q.x-p.x,y=q.y-p.y;
  n.a=-x;n.b=-y;n.c=x;n.d=y;drawControls()
 },()=>drawControls())
}
function editPen(l){
 if(l.hidden||l.locked)return toast('先显示并解锁路径');
 if(activeArt()!==l)pickCanvasLayer(l);
 artUI.editing=!artUI.editing;artUI.point=-1;renderArtPanel();display(true)
}
// Insert a point on the nearest segment without changing the original curve.
// Locate it in canvas pixels, then subdivide the cubic with de Casteljau's algorithm.
function insertPenNode(l,nodes,p){
 let hit=null,best=7*artFactor();
 const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
 for(let i=0;i<nodes.length-(l.closed?0:1);i++){
  const a=nodes[i],b=nodes[(i+1)%nodes.length];
  const c={x:a.x+a.c,y:a.y+a.d},d={x:b.x+b.a,y:b.y+b.b};
  const curved=!!(a.c||a.d||b.a||b.b);
  const count=curved?clamp(Math.ceil((pointDist(a,c)+pointDist(c,d)+pointDist(d,b))/(5*artFactor())),12,160):1;
  let prev=a;
  for(let j=1;j<=count;j++){
   const t=j/count,u=1-t;
   const q={x:u*u*u*a.x+3*u*u*t*c.x+3*u*t*t*d.x+t*t*t*b.x,y:u*u*u*a.y+3*u*u*t*c.y+3*u*t*t*d.y+t*t*t*b.y};
   const x=q.x-prev.x,y=q.y-prev.y;
   const f=clamp(((p.x-prev.x)*x+(p.y-prev.y)*y)/(x*x+y*y||1),0,1);
   const dist=pointDist(p,mix(prev,q,f));
   if(dist<best){best=dist;hit={a,b,c,d,i,t:(j-1+f)/count,curved}}
   prev=q
  }
 }
 if(!hit)return false;
 const {a,b,c,d,i,t,curved}=hit;
 let n;
 if(curved){
  const ac=mix(a,c,t),cd=mix(c,d,t),db=mix(d,b,t),s=mix(ac,cd,t),r=mix(cd,db,t),v=mix(s,r,t);
  a.c=ac.x-a.x;a.d=ac.y-a.y;b.a=db.x-b.x;b.b=db.y-b.y;
  n=pathNode(v.x,v.y,s.x-v.x,s.y-v.y,r.x-v.x,r.y-v.y)
 }else{const v=mix(a,b,t);n=pathNode(v.x,v.y)}
 nodes.splice(i+1,0,n);
 changeArt(()=>{setPenNodes(l,nodes);artUI.point=i+1});return true
}
function changePenNode(e,p,l){
 const nodes=penWorldNodes(l);
 let hit=null,d=10*artFactor();
 nodes.forEach((n,i)=>{
  for(const [part,x,y] of [['node',0,0],['in',n.a,n.b],['out',n.c,n.d]]){
   if(part!=='node'&&!x&&!y)continue;
   const r=pointDist(p,{x:n.x+x,y:n.y+y});
   if(r<d){d=r;hit={part,i}}
  }
 });
 if(!hit){if(!insertPenNode(l,nodes,p)){artUI.point=-1;drawControls()}return}
 const {i,part}=hit,n=nodes[i],old={...n};artUI.point=i;drawControls();
 let moved=false;
 drag(e,m=>{
  const q=artPoint(m),dx=q.x-p.x,dy=q.y-p.y;
  if(!moved){moved=true;record()}
  if(part==='node'&&!e.altKey){n.x=old.x+dx;n.y=old.y+dy}
  else if(part==='in'){
   n.a=old.a+dx;n.b=old.b+dy;
   if(!m.altKey){n.c=-n.a;n.d=-n.b}
  }else{
   n.c=part==='node'?dx:old.c+dx;n.d=part==='node'?dy:old.d+dy;
   if(!m.altKey||part==='node'){n.a=-n.c;n.b=-n.d}
  }
  setPenNodes(l,nodes);paintTransform(l)
 },()=>{if(moved)artChanged(false)})
}
function deletePenNode(l){
 const points=penWorldNodes(l);
 if(artUI.point<0)return toast('先点选要删除的节点');
 if(points.length<=(l.closed?3:2))return toast('节点过少。请退出节点编辑后删除整层');
 changeArt(()=>{points.splice(artUI.point,1);setPenNodes(l,points);artUI.point=-1})
}
function overDescription(p){
 if(!noteVisible(shot())||artUI.pen||artUI.editing||playing||tab!=='shot'&&!canvasEditing())return false;
 const box=$('#shotCaption').getBoundingClientRect(),film=artSurface.getBoundingClientRect();
 const x=film.left+p.x*film.width/AW,y=film.top+p.y*film.height/AH;
 return x>=box.left&&x<box.right&&y>=box.top&&y<box.bottom
}
function focusDescription(){
 clearCanvasSelection();
 if($('#inspector').hidden)togglePane('side',true);
 if(tab!=='shot'){tab='shot';renderProps();display(true)}
 $('#props').scrollTop=0;$('#desc')?.focus()
}
artSurface.addEventListener('pointermove',e=>{
 if(!P||busy||view!=='work'||activeDrag)return;
 if(playing||reviewMode()&&artFolded||tab!=='shot'&&!canvasEditing()){artSurface.style.cursor='pointer';return}
 const p=artPoint(e);
 if(artUI.pen){artSurface.style.cursor='crosshair';artUI.pen.pointer=p;drawControls();return}
 if(artUI.editing){artSurface.style.cursor='crosshair';return}
 const g=gripAt(activeArt(),p);artSurface.style.cursor=g?g.cursor:overDescription(p)?'text':findLayer(p)?'move':'default'
});
artSurface.addEventListener('pointerleave',()=>{if(artUI.pen){artUI.pen.pointer=null;drawControls()}});
artSurface.onpointerdown=e=>{
 if(!P||busy||activeDrag||e.button!==0||dlg.open)return;
 if(playing||reviewMode()&&artFolded||tab!=='shot'&&!canvasEditing()||document.fullscreenElement){switchPlay();return}
 if(document.activeElement?.matches('textarea,input,select,[contenteditable]'))document.activeElement.blur();
 e.preventDefault();closePop();
 const p=artPoint(e),current=activeArt();
 if(artUI.pen)return drawPenPoint(e,p);
 if(artUI.editing&&current)return changePenNode(e,p,current);
 const g=gripAt(current,p);
 if(!g&&overDescription(p)){focusDescription();return}
 const layer=g?current:findLayer(p);
 if(!layer){clearCanvasSelection();return}
 if(layer!==current)pickCanvasLayer(layer);
 dragLayer(e,layer,p,g)
};
artSurface.ondblclick=e=>{
 if(!P||busy||artUI.pen||playing||reviewMode()&&artFolded||tab!=='shot'&&!canvasEditing()||e.timeStamp-(artUI.justFinished??-1000)<450)return;
 if(overDescription(artPoint(e))){focusDescription();return}
 const l=activeArt();
 if(l?.kind==='text'){if(artFolded)foldArtPane(false);$('#artText')?.focus();$('#artText')?.select()}
 else if(l?.kind==='pen')editPen(l);
 else if(!l)fullscreen()
};
// Only a random token goes to the operating system clipboard. The independent
// layer snapshot belongs to one open CUTLINE project and never leaves this page.
const copyLayerFromMenu=(()=>{
 let copied=null,requested=null;
 const type='application/x-cutline-layer';
 const editable='input:not([type=range]),textarea,select,[contenteditable]';
 const canUse=e=>!!(P&&current&&view==='work'&&tab==='shot'&&!(reviewMode()&&artFolded)&&!playing&&!busy&&!activeDrag&&!dlg.open&&!artUI.pen&&
   e.clipboardData&&!e.defaultPrevented&&!e.target.closest?.(editable)&&!document.activeElement?.closest(editable));
 document.addEventListener('copy',e=>{
  if(!canUse(e)||!requested&&document.getSelection()?.isCollapsed===false)return;
  const layer=requested||activeArt();
  if(!layer||!initArt(shot()).layers.includes(layer))return;
  const token=id(),data=e.clipboardData;
  // Some browsers drop custom MIME data. A marker, without any artwork or
  // project text, also identifies that same copy in the HTML clipboard format.
  data.setData(type,token);data.setData('text/html','<!--cutline-layer:'+token+'-->');
  e.preventDefault();
  copied={owner:current,layer:structuredClone(layer),token,width:AW,height:AH,fit:shot().fit};
  toast('已复制图层，可切镜后按 Ctrl + V 粘贴')
 });
 document.addEventListener('paste',e=>{
  if(!copied||copied.owner!==current||!canUse(e))return;
  const data=e.clipboardData;
  if(data.files?.length||Array.from(data.types||[]).some(t=>t==='Files'||t.startsWith('image/')))return;
  if(data.getData(type)!==copied.token&&!data.getData('text/html').includes('<!--cutline-layer:'+copied.token+'-->'))return;
  e.preventDefault();
  const l=copyArtLayer(copied.layer);
  if(l.kind==='image'&&(!media[l.ref]||!bitmaps[l.ref]))return toast('原图已不可用，请重新复制图层');
  if(copied.width!==AW||copied.height!==AH){
   resizeArtwork({width:copied.width,height:copied.height,shots:[{fit:copied.fit,art:{layers:[l]}}]},AW,AH)
  }
  addArt(l)
 });
 return layer=>{
  const before=copied;requested=layer;
  try{document.execCommand('copy')}catch{}finally{requested=null}
  if(before===copied){pickCanvasLayer(layer);toast('已选中图层，按 Ctrl + C 复制')}
 }
})();
function showLayerMenu(anchor,l){
 const layers=initArt(shot()).layers,k=layers.indexOf(l);
 if(k<0)return;
 const items=[
  ['Copy','复制图层（可跨镜）',()=>copyLayerFromMenu(l),'Ctrl C'],
  ['Files','在本镜创建副本',()=>layerCommand('duplicate',l),'Ctrl D']
 ];
 if(!l.locked){
  if(k<layers.length-1)items.push(['ArrowUp','上移一层',()=>layerCommand('up',l)]);
  if(k>0)items.push(['ArrowDown','下移一层',()=>layerCommand('down',l)]);
  if(l.kind==='image')items.push(['Image','替换图片',()=>layerCommand('replace',l)])
 }
 items.push([l.locked?'LockKeyholeOpen':'LockKeyhole',l.locked?'解锁图层':'锁定图层',()=>layerCommand('lock',l)]);
 if(activeArt()===l)items.push(['X','取消选择',clearCanvasSelection,'Esc']);
 if(!l.locked)items.push(null,['Trash2','删除图层',()=>layerCommand('delete',l),'Delete']);
 menu(anchor,items)
}
artSurface.oncontextmenu=e=>{
 if(!P||busy||reviewMode()&&artFolded||tab!=='shot'&&!canvasEditing()||playing)return;
 e.preventDefault();
 if(artUI.pen)return backPen();
 if(overDescription(artPoint(e)))return focusDescription();
 const l=findLayer(artPoint(e));if(!l)return;
 pickCanvasLayer(l);
 showLayerMenu({left:e.clientX,top:e.clientY,bottom:e.clientY},l)
};
document.addEventListener('pointerdown',e=>{
 if(!P||busy||dlg.open||activeDrag||view!=='work')return;
 if(artUI.pen&&!e.target.closest('#artPanel,#preview,.splitter,#guideBtn,.dockBar,#layoutBtn,#dockMenu'))leavePen();
 if(e.target.closest('#timeline,#transport,#panelNav .tab,#board,#projectBar,#workTab,#allTab')&&(artUI.selected||artUI.pen||artUI.focus))clearCanvasSelection()
},true);
document.addEventListener('click',e=>{
 if(artUI.pen&&e.target.closest('#artPanel button,#artPanel input[type=color]')&&!e.target.closest('#penTool,.penGuide,.dockHide'))leavePen()
},true);
window.addEventListener('keydown',e=>{
 if(artUI.pen&&!activeDrag&&!busy&&!dlg.open&&((e.ctrlKey||e.metaKey)&&/^[so]$/i.test(e.key)||e.altKey&&/^[1-9]$/.test(e.key)))leavePen();
 if(!P||dlg.open||e.isComposing||view!=='work'||busy)return;
 const k=e.key.toLowerCase(),command=e.ctrlKey||e.metaKey;
 if(e.target.closest('input,textarea,select,[contenteditable]')){
  if(k==='escape'&&e.target.closest('#artPanel')){e.preventDefault();e.stopImmediatePropagation();e.target.cancelSize?.();e.target.blur()}
  else if(command&&['s','o'].includes(k)&&e.target.cancelSize)e.target.blur();
  return
 }
 if(!$('#pop').hidden){if(k==='escape'){closePop(true);e.stopImmediatePropagation();e.preventDefault()}return}
 const l=activeArt();if(!artUI.pen&&!l&&!artUI.focus)return;
 const eat=()=>{e.preventDefault();e.stopImmediatePropagation()};
 if(activeDrag){eat();return}
 if(artUI.pen){
  if(k===' '){leavePen();return}
  eat();if(e.repeat)return;
  if(k==='escape')clearCanvasSelection();
  else if(k==='enter')finishPen(e.shiftKey);
  else if(k==='backspace'||k==='delete'||command&&k==='z')backPen();
  return
 }
 if(k==='escape'){eat();if(l&&artUI.editing)editPen(l);else clearCanvasSelection();return}
 if(k==='backspace'||k==='delete'){
  eat();if(!e.repeat&&l){if(artUI.editing)deletePenNode(l);else layerCommand('delete')}return
 }
 if(!l)return;
 if(k==='enter'&&artUI.editing){eat();editPen(l);return}
 if(command&&k==='d'){eat();if(!e.repeat)layerCommand('duplicate');return}
 if(k.startsWith('arrow')&&!command&&!e.altKey){
  eat();if(l.locked)return;
  if(!e.repeat)record();
  const d=e.shiftKey?10:1;
  l.x=clamp(l.x+(k==='arrowright'?d:k==='arrowleft'?-d:0),-20000,20000);
  l.y=clamp(l.y+(k==='arrowdown'?d:k==='arrowup'?-d:0),-20000,20000);
  paintTransform(l);artChanged(false)
 }
},true);
