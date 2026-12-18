// Preserve private drafts from previous .cutline archives without exposing them on the canvas.
function projectImageKeys(p){
 const st=p.story;
 return [...new Set([...p.shots.flatMap(s=>s.refs),...(st?.cards||[]).map(c=>c.ref),...(st?.take?.list||[]).map(c=>c.ref)].filter(Boolean))]
}
function validateStory(p,imgs,duration){
 const st=p.story;if(!st)return;
 const cap=projectFrames(samplesFromTime(duration),p.fps);
 const valid=f=>Number.isInteger(f)&&f>=0&&f<cap;
 const bad=()=>{throw Error('工程的创作卡片、参考图或试排时间不完整')};
 if(typeof st.raw!=='string'||typeof st.notes!=='string'||!Array.isArray(st.cards))bad();
 function verify(c){
  if(!c||typeof c.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(c.id)||!['act','title','desc','action','transition','source'].every(k=>typeof c[k]==='string'))bad();
  if(c.anchor!=null&&!valid(c.anchor))bad();
  if(c.ref!=null&&(!Object.hasOwn(imgs,c.ref)||!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(imgs[c.ref])))bad()
 }
 st.cards.forEach(verify);
 if(new Set(st.cards.map(c=>c.id)).size!==st.cards.length)bad();
 const t=st.take;
 if(!t)return;
 if(!Array.isArray(t.list)||!t.list.length||!Array.isArray(t.marks)||!Number.isInteger(t.end)||t.end>cap||t.limit!=null&&(!Number.isInteger(t.limit)||t.limit<t.end||t.limit>cap))bad();
 t.list.forEach((c,i)=>{verify(c);if(!valid(c.start)||c.start>=t.end||i&&c.start<=t.list[i-1].start)bad()});
 if(t.marks.some(m=>!valid(m.frame)||m.frame<t.list[0].start||m.frame>=t.end||typeof m.text!=='string'))bad()
}
function scaleStory(p,align,total){
 const st=p.story;if(!st)return;
 for(const c of st.cards)if(c.anchor!=null)c.anchor=align(c.anchor);
 const t=st.take;if(!t)return;
 for(const c of t.list){
  c.start=align(c.start);
  if(c.anchor!=null)c.anchor=align(c.anchor)
 }
 for(const m of t.marks)m.frame=align(m.frame);
 t.end=align(t.end);if(t.limit!=null)t.limit=align(t.limit);
 if(!t.list.length||t.end>total||t.list.some((v,i)=>v.start>=t.end||i>0&&v.start<=t.list[i-1].start)||t.marks.some(m=>m.frame>=t.end||m.frame<t.list[0].start)){
  throw Error('这个帧率会合并旧版试排时间点，请调高帧率。')
 }
}

// Design coordinates follow the pixel grid of the currently active project.
let AW=1920,AH=1080;
const DEG=Math.PI/180,artUnit=()=>Math.min(AW,AH)/1080;
const shapeNames={rect:'矩形',round:'圆角矩形',ellipse:'椭圆',triangle:'三角形',diamond:'菱形',hex:'六边形',star:'星形',arrow:'箭头',line:'直线',bubble:'对话框',heart:'爱心',cross:'十字'};
const artColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
function validateArt(s){
 const a=s.art;if(a==null)return;
 const fail=()=>{throw Error('画布图层的类型、位置或素材不完整')};
 if(!artColor(a.bg)||!Array.isArray(a.layers))fail();
 const ids=new Set(),num=(v,min=-1000000,max=1000000)=>Number.isFinite(v)&&v>=min&&v<=max;
 for(const l of a.layers){
  if(!l||typeof l.id!=='string'||!/^[\w-]+$/.test(l.id)||ids.has(l.id)||!num(l.x)||!num(l.y)||!num(l.turn,-3600,3600)||!num(l.alpha,0,100)||!num(l.w,.00001)||!num(l.h,.00001))fail();
  ids.add(l.id);
  if(l.kind==='image'){
   if(!s.refs.includes(l.ref))fail();continue
  }
  if(!artColor(l.fill)||!artColor(l.stroke)||!num(l.sw,0,10000))fail();
  if(l.kind==='shape'){
   if(!Object.hasOwn(shapeNames,l.shape)||l.radius!=null&&!num(l.radius,0))fail()
  }else if(l.kind==='text'){
   if(l.strokeSize!=null&&!num(l.strokeSize,0,10000))fail();
   if(typeof l.text!=='string'||typeof l.family!=='string'||!num(l.size,.001,40000)||!num(l.leading,.25,10)||!num(l.tracking,-10000,20000)||!artColor(l.backColor)||!['left','center','right'].includes(l.align))fail()
  }else if(l.kind==='pen'){
   if(!Array.isArray(l.nodes)||l.nodes.length<2||l.nodes.some(p=>!p||!['x','y','a','b','c','d'].every(k=>num(p[k]))))fail()
  }else fail()
 }
}
function layerBase(kind,w,h){
 return {id:id(),kind,x:AW/2,y:AH/2,w,h,turn:0,alpha:100,hidden:false,locked:false,fill:'#ffdf00',solid:true,stroke:'#202e39',sw:0}
}
function newText(value='输入文字'){
 return {...layerBase('text',Math.min(AW*.86,1360*artUnit()),Math.min(AH*.86,900*artUnit())),text:value,family:'HarmonyOS Sans SC',size:Math.max(1,Math.round(100*artUnit())),leading:1.26,tracking:0,align:'center',vertical:false,bold:true,italic:false,fill:'#ffffff',back:false,backColor:'#15212d',auto:true}
}
function newShape(type){
 const sizes={ellipse:[430,430],triangle:[480,414],diamond:[440,440],hex:[470,408],star:[460,440],arrow:[640,230],line:[630,1],cross:[400,400],heart:[460,420],bubble:[620,400]};
 const l={...layerBase('shape',...(sizes[type]||[600,350]).map(t=>Math.max(1,t*artUnit()))),shape:type,radius:type==='round'?56*artUnit():0};
 if(type==='line'){l.solid=false;l.sw=12*artUnit();l.stroke='#ffdf00'}
 return l
}
function fitArtImage(l,mode='cover'){
 const im=bitmaps[l.ref];if(!im)return l;
 const r=(mode==='cover'?Math.max:Math.min)(AW/im.width,AH/im.height)*(mode==='small'?.56:1);
 l.w=clamp(im.width*r,1,90000);l.h=clamp(im.height*r,1,90000);
 l.x=AW/2;l.y=AH/2;l.turn=0;l.frameFit=mode;return l
}
function imageLayer(ref,mode){
 return fitArtImage({...layerBase('image',AW,AH),ref},mode)
}
function initArt(s){
 if(s.art)return s.art;
 const a=s.art={version:2,bg:'#000000',layers:[]};
 const image=s.mode==='image'&&s.refs.length;
 for(let i=s.refs.length-1;i>=0;i--){
  const l=imageLayer(s.refs[i],s.fit||'cover');l.hidden=!image||i!==0;
  a.layers.push(l)
 }
 const value=s.caption||(s.mode==='text'&&!s.showNote?s.desc||s.name:'');
 if(value?.trim()){
  const l=newText(value);Object.assign(l,{size:50*artUnit(),w:AW*1700/1920,leading:1.35,back:!!image,backColor:'#000000',hidden:s.mode==='black'});
  let box=textLayout(l);
  while(box.h>AH*.89&&l.size>15*artUnit()){l.size-=2*artUnit();box=textLayout(l)}
  if(s.pos==='bottom'&&s.mode!=='text')l.y=AH*936/1080-box.h/2+l.size*l.leading/2;
  a.layers.push(l)
 }
 return a
}
const layerTitle=l=>l.kind==='text'?(l.text.trim().split('\n')[0].slice(0,36)||'空白文字'):l.kind==='image'?'参考图':l.kind==='pen'?(l.closed?'闭合路径':'钢笔路径'):shapeNames[l.shape];
function migrateShot(s){
 if(!s.art){initArt(s);return}
 if(s.art.version===2)return;
 s.art.version=2;
 // V8 linked notes have a source marker. Edited copies are ordinary artwork.
 const layers=s.art.layers,linked=layers.filter(l=>l.kind==='text'&&l.source==='desc');
 const stockCopy=l=>l.kind==='text'&&l.text===s.desc&&l.text.trim()&&l.x===960&&l.y===540&&l.size===52&&l.w===1640&&l.h===900&&l.auto&&l.back&&l.backColor==='#15212d'&&l.family==='HarmonyOS Sans SC'&&l.fill==='#ffffff'&&l.bold&&!l.italic&&!l.vertical&&l.align==='center'&&l.leading===1.26&&!l.tracking&&!l.sw&&!l.turn&&l.alpha===100&&!l.locked&&!l.hidden;
 // V8 allowed repeated clicks, even on a shot that already had a linked note.
 const notes=new Set([...linked,...layers.filter(stockCopy)]);
 if(!notes.size)return;
 s.showNote=[...notes].some(l=>!l.hidden);
 s.art.layers=layers.filter(l=>!notes.has(l));
 syncArt(s)
}
function descriptionChanged(s,key){
 if(key==='desc')noteLayouts.delete(s)
}
function syncArt(s){
 const a=initArt(s),shown=a.layers.filter(l=>!l.hidden);
 s.refs=[...new Set([...a.layers.filter(l=>l.kind==='image'&&!l.hidden),...a.layers.filter(l=>l.kind==='image'&&l.hidden)].map(l=>l.ref))];
 s.caption=shown.filter(l=>l.kind==='text').map(l=>l.text).join('\n');
 s.mode=shown.some(l=>l.kind==='image')?'image':shown.length?'text':s.mode==='black'?'black':'text';
 invalidatePoster(s);checkShotGuidance(s)
}
function installPicture(s,ref,replace){
 const a=initArt(s);
 const old=a.layers.find(l=>l.kind==='image'&&(replace==='base'?!l.hidden:l.id===replace));
 if(old&&replace!=='base'){
  const im=bitmaps[ref],ratio=Math.min(old.w/im.width,old.h/im.height);
  old.ref=ref;old.hidden=false;old.w=Math.max(1,im.width*ratio);old.h=Math.max(1,im.height*ratio);syncArt(s);return old
 }
 if(old)old.hidden=true;
 const overlay=replace!=='base'&&a.layers.some(l=>l.kind==='image'&&!l.hidden);
 const l=imageLayer(ref,overlay?'small':'cover');
 if(overlay)a.layers.push(l);else a.layers.unshift(l);
 syncArt(s);return l
}
function mergeArt(a,b){
 const dest=initArt(a),from=initArt(b);
 for(const src of from.layers){
  const l=structuredClone(src);l.id=id();l.hidden=true;delete l.source;
  dest.layers.push(l)
 }
 syncArt(a)
}
const hasImg=s=>s.art?s.art.layers.some(l=>l.kind==='image'&&!l.hidden):s.mode==='image'&&s.refs.length;
const hasArtwork=s=>s.mode==='black'||(s.art?(s.art.bg!=='#000000'||s.art.layers.some(l=>!l.hidden&&(l.kind!=='text'||l.text.trim()))):!!(s.refs.length||s.caption||s.mode==='text'&&(s.desc||s.name)));
const hasPicture=s=>noteVisible(s)||hasArtwork(s);
const bodyText=s=>s.mode==='black'?'':s.caption||(noteVisible(s)?s.desc:'');
const artPosters=new WeakMap(),layoutCache=new WeakMap();
function artSignature(s){
 const json=JSON.stringify([AW,AH,initArt(s)]);let h=2166136261;
 for(let i=0;i<json.length;i++)h=Math.imul(h^json.charCodeAt(i),16777619);
 return s.id+'-'+(h>>>0)
}
function invalidatePoster(s){artPosters.delete(s)}
function srcImg(s){
 if(!s||!hasArtwork(s))return null;
 const saved=artPosters.get(s);if(saved)return saved;
 const a=initArt(s),ls=a.layers.filter(l=>!l.hidden);
 if(ls.length===1&&ls[0].kind==='image'){
  const l=ls[0];if(l.x===AW/2&&l.y===AH/2&&l.turn===0&&l.alpha===100&&Math.abs(l.w-AW)<.1&&Math.abs(l.h-AH)<.1)return media[l.ref]
 }
 const canvas=document.createElement('canvas');Object.assign(canvas,scaledCanvasSize(AW,AH,512));
 // Each card and timeline block already has its own legible shot label.
 drawShot(canvas.getContext('2d'),s,false);const data=canvas.toDataURL('image/jpeg',.88);
 artPosters.set(s,data);return data
}

// Text layout uses design pixels even when the preview is resized.
const artMeasure=document.createElement('canvas').getContext('2d');
const artSegmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
function glyphs(t){return artSegmenter?Array.from(artSegmenter.segment(t),p=>p.segment):Array.from(t)}
function fontStack(name){
 const clean=String(name).replace(/["'\\\n\r]/g,'').slice(0,140);
 return (clean==='HarmonyOS Sans SC'?'':'"'+clean+'",')+'HOS,'+DISTRIBUTION.family
}
function fontSpec(l){return (l.italic?'italic ':'')+(l.bold?'700 ':'400 ')+l.size+'px '+fontStack(l.family)}
function textLayout(l){
 const key=[l.family,l.size,l.bold,l.italic,l.w,l.h,l.auto,l.tracking,l.leading,l.vertical,l.text].join('\x00');
 const saved=layoutCache.get(l);if(saved?.key===key)return saved;
 const c=artMeasure;c.font=fontSpec(l);c.letterSpacing='0px';
 const line=l.size*l.leading,track=l.tracking,step=Math.max(1,l.size+track);
 const limit=l.vertical?l.h:l.w,rows=[];
 function push(chars,len){rows.push({chars,span:Math.max(1,len)})}
 for(const part of l.text.replace(/\r\n?/g,'\n').split('\n')){
  let cur=[],total=0;
  for(const ch of glyphs(part)){
   const m=l.vertical?l.size:c.measureText(ch).width;
   if(cur.length&&total+track+m>limit+.5){push(cur,total);cur=[];total=0}
   if(cur.length)total+=track;
   cur.push({ch,x:total,w:m});total+=m
  }
  push(cur,total)
 }
 const longest=rows.reduce((n,r)=>Math.max(n,r.span),l.size*.5),along=l.auto?Math.min(limit,longest):limit;
 const box={key,line,step,rows,w:l.vertical?rows.length*line:along,h:l.vertical?along:rows.length*line};
 layoutCache.set(l,box);return box
}
function paintText(c,l){
 const b=textLayout(l);c.font=fontSpec(l);c.textBaseline='middle';c.textAlign='center';c.letterSpacing='0px';
 const align=l.align==='left'?0:l.align==='right'?1:.5;
 // All strokes go beneath all fills, even with overlapping letters or lines.
 function pass(kind){
  b.rows.forEach((r,i)=>{
   const base=-(l.vertical?b.h:b.w)/2+((l.vertical?b.h:b.w)-r.span)*align;
   const cross=(i+.5-b.rows.length/2)*b.line*(l.vertical?-1:1);
   if(kind==='back'){
    if(!r.chars.length)return;
    if(l.vertical)c.fillRect(cross-b.line/2-3*artUnit(),base-10*artUnit(),b.line+6*artUnit(),r.span+20*artUnit());
    else c.fillRect(base-10*artUnit(),cross-b.line/2-3*artUnit(),r.span+20*artUnit(),b.line+6*artUnit());
    return
   }
   for(const part of r.chars){
    const pos=base+part.x+part.w/2;
    const x=l.vertical?cross:pos,y=(l.vertical?pos:cross)+l.size*.045;
    if(kind==='stroke')c.strokeText(part.ch,x,y);else c.fillText(part.ch,x,y)
   }
  })
 }
 if(l.back){c.save();c.globalAlpha*=.78;c.fillStyle=l.backColor;pass('back');c.restore()}
 if(l.sw>0){c.lineJoin='round';c.lineWidth=l.sw*2;c.strokeStyle=l.stroke;pass('stroke')}
 c.fillStyle=l.fill;pass('fill')
}
const layerBox=l=>l.kind==='text'?textLayout(l):l;
const pathNode=(x,y,a=0,b=0,c=0,d=0)=>({x,y,a,b,c,d});
function pathNodes(l){
 const W=l.w,H=l.h,x=W/2,y=H/2,K=.55228475;
 if(l.kind==='pen')return l.nodes.map(n=>pathNode(n.x*W,n.y*H,n.a*W,n.b*H,n.c*W,n.d*H));
 const poly=arr=>arr.map(([i,j])=>pathNode(i*x,j*y));
 switch(l.shape){
 case 'ellipse':return [pathNode(x,0,0,-K*y,0,K*y),pathNode(0,y,K*x,0,-K*x,0),pathNode(-x,0,0,K*y,0,-K*y),pathNode(0,-y,-K*x,0,K*x,0)];
 case 'triangle':return poly([[0,-1],[1,1],[-1,1]]);
 case 'diamond':return poly([[0,-1],[1,0],[0,1],[-1,0]]);
 case 'hex':return poly([[-.5,-1],[.5,-1],[1,0],[.5,1],[-.5,1],[-1,0]]);
 case 'arrow':return poly([[-1,-.31],[.28,-.31],[.28,-1],[1,0],[.28,1],[.28,.31],[-1,.31]]);
 case 'bubble':return poly([[-1,-1],[1,-1],[1,.55],[-.18,.55],[-.57,1],[-.52,.55],[-1,.55]]);
 case 'line':return poly([[-1,0],[1,0]]);
 case 'cross':return poly([[-.3,-1],[.3,-1],[.3,-.3],[1,-.3],[1,.3],[.3,.3],[.3,1],[-.3,1],[-.3,.3],[-1,.3],[-1,-.3],[-.3,-.3]]);
 case 'heart':return [pathNode(0,y,0,0,-x*.3,-y*.35),pathNode(-x,-y*.4,0,y*.58,0,-y*.69),pathNode(0,-y*.69,-x*.37,-y*.54,x*.37,-y*.54),pathNode(x,-y*.4,0,-y*.69,0,y*.58),pathNode(0,y,x*.3,-y*.35)];
 case 'star':return Array.from({length:10},(_,i)=>{const t=Math.PI*(i/5-.5),r=i%2?.44:1;return pathNode(Math.cos(t)*r*x,Math.sin(t)*r*y)});
 default:{
  const r=clamp(l.radius||0,0,Math.min(x,y)),k=r*K;
  if(!r)return poly([[-1,-1],[1,-1],[1,1],[-1,1]]);
  return [pathNode(-x+r,-y,-k),pathNode(x-r,-y,0,0,k),pathNode(x,-y+r,0,-k),pathNode(x,y-r,0,0,0,k),pathNode(x-r,y,k),pathNode(-x+r,y,0,0,-k),pathNode(-x,y-r,0,k),pathNode(-x,-y+r,0,0,0,-k)]
 }
 }
}
const closedLayer=l=>l.kind==='pen'?l.closed:l.shape!=='line';
function makePath(ns,closed){
 const p=new Path2D();if(!ns.length)return p;p.moveTo(ns[0].x,ns[0].y);
 for(let i=1;i<ns.length+(closed?1:0);i++){
  const m=ns[i-1],n=ns[i%ns.length];
  if(m.c||m.d||n.a||n.b)p.bezierCurveTo(m.x+m.c,m.y+m.d,n.x+n.a,n.y+n.b,n.x,n.y);
  else p.lineTo(n.x,n.y)
 }
 if(closed)p.closePath();return p
}
function paintLayer(c,l){
 if(l.hidden)return;
 c.save();c.translate(l.x,l.y);c.rotate(l.turn*DEG);c.globalAlpha*=l.alpha/100;
 if(l.kind==='image'){
  const im=bitmaps[l.ref];if(im)c.drawImage(im,-l.w/2,-l.h/2,l.w,l.h)
 }else if(l.kind==='text')paintText(c,l);
 else{
  const p=makePath(pathNodes(l),closedLayer(l));c.lineCap='round';c.lineJoin='round';
  if(closedLayer(l)&&l.solid){c.fillStyle=l.fill;c.fill(p)}
  if(l.sw){c.lineWidth=l.sw;c.strokeStyle=l.stroke;c.stroke(p)}
 }
 c.restore()
}
// A single project switch, shared by every shot. The former per-shot field is
// only used by the legacy artwork importer above.
const noteLayouts=new WeakMap();
const notesEnabled=()=>P?.showDescriptions!==false;
const noteVisible=s=>!!(notesEnabled()&&s?.desc?.trim());
const noteCode=s=>s.code||code(at(s.start));
const noteWidthFraction=(w,h)=>w<h ? .82 : w/h<1.4 ? .73 : .61;

// The live monitor is a separate DOM overlay to stay sharp at small sizes.
// Give each new line the same left edge, independent of the shot number.
const numberLabel=$('#shotBug'),noteLabel=$('#shotCaption'),notesToggle=$('#showNotes');
function fitMonitorNote(){
 if(!$('#film').clientWidth||!$('#film').clientHeight)return;
 const w=$('#film').clientWidth,h=$('#film').clientHeight;
 const base=clamp(Math.round(Math.min(w,h)*.037),12,21);
 const maxH=Math.max(26,h*.48);
 const banner=$('#monitor');
 banner.style.maxWidth=noteWidthFraction(w,h)*100+'%';
 const style=banner.style;
 style.setProperty('--note-size',base+'px');
 if(noteLabel.hidden)return;
 style.setProperty('--note-lines','unset');
 const needed=noteLabel.scrollHeight;
 const size=needed>maxH?Math.max(11,Math.floor(base*Math.sqrt(maxH/needed))):base;
 style.setProperty('--note-size',size+'px');
 style.setProperty('--note-lines',Math.max(1,Math.floor((maxH-8)/(size*1.48))));
}
function showMonitorNote(s,i){
 const visible=notesEnabled(),desc=visible?s.desc.trim():'';
 const id=code(i);
 if(notesToggle.getAttribute('aria-pressed')!==String(visible)||!notesToggle.dataset.ready){
  notesToggle.setAttribute('aria-pressed',String(visible));
  notesToggle.innerHTML=icon(visible?'Eye':'EyeOff')+'画面说明';
  notesToggle.title=(visible?'隐藏':'显示')+'全部镜头的画面说明，保留镜号';
  notesToggle.setAttribute('aria-label',notesToggle.title);notesToggle.dataset.ready='1'
 }
 if(numberLabel.textContent===id&&noteLabel.textContent===desc)return;
 numberLabel.textContent=id;noteLabel.textContent=desc;noteLabel.hidden=!desc;
 fitMonitorNote()
}
new ResizeObserver(fitMonitorNote).observe($('#film'));
on('#showNotes',()=>{
 if(!current||busy||activeDrag)return;
 record();P.showDescriptions=!notesEnabled();
 display(true);renderStrip();refreshTransitionThumbs();scheduleSave()
});

// Off-screen previews and rendered frames keep the same safe right margin.
// Compose one label after the transition, never blend the two captions.
function shotNote(s,force=false){
 if(!s.desc?.trim()||(!force&&!noteVisible(s)))return null;
 const saved=noteLayouts.get(s),label=noteCode(s);
 if(saved?.raw===s.desc&&saved.width===AW&&saved.height===AH&&saved.label===label)return saved;
 const k=artUnit(),left=38*k,top=34*k,height=76*k;
 const badge=(68+28*label.length)*k,gap=5*k,pad=19*k;
 const maxW=Math.min(AW*noteWidthFraction(AW,AH),1760*k);
 const t={text:s.desc.trim().replace(/\n{3,}/g,'\n\n'),family:'HarmonyOS Sans SC',bold:true,italic:false,vertical:false,
  fill:'#ffffff',size:48*k,align:'left',leading:1.40,tracking:0,back:false,sw:0,stroke:'#000000',
  w:Math.max(52*k,maxW-badge-gap-2*pad),h:AH*.49,auto:true};
 let box=textLayout(t);
 while(t.size>16*k&&box.h>t.h){
  t.size=Math.max(16*k,Math.floor(t.size/k*Math.sqrt(t.h/box.h))*k-k);box=textLayout(t)
 }
 if(box.h>AH*.88){t.text=t.text.replace(/[\r\n]+/g,'　');box=textLayout(t)}
 const x0=left+badge+gap,h=Math.max(height,box.h+10*k);
 const note={raw:s.desc,width:AW,height:AH,label,t,box,k,left,top,badge,height,pad,x0,h,x:x0+pad+box.w/2,y:top+h/2};
 noteLayouts.set(s,note);return note
}
function drawNote(c,note){
 if(!note)return;
 const {t,box,x,y,k,left,top,badge,height,pad,x0,h,label}=note;
 c.save();
 c.fillStyle='rgba(29,42,53,.93)';c.fillRect(left,top,badge,height);
 c.fillStyle='#ffdf00';c.fillRect(left,top,8*k,height);
 c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';
 c.font='bold '+(44*k)+'px Consolas,monospace';
 c.fillText(label,left+badge/2+4*k,top+height/2+2*k);
 c.fillStyle='rgba(26,36,45,.84)';c.fillRect(x0,top,box.w+2*pad,h);
 c.translate(x,y);paintText(c,t);c.restore()
}
// Output annotations are independent from the live monitor and authored artwork.
function reviewTitle(c,s){
 const n=shotNote(s,true);
 c.save();c.scale(c.canvas.width/AW,c.canvas.height/AH);
 if(n)drawNote(c,n);
 else{
  const k=artUnit(),label=noteCode(s),w=(68+28*label.length)*k;
  c.fillStyle='rgba(29,42,53,.93)';c.fillRect(38*k,34*k,w,76*k);
  c.fillStyle='#ffdf00';c.fillRect(38*k,34*k,8*k,76*k);
  c.font='bold '+(44*k)+'px Consolas,monospace';c.textAlign='center';c.textBaseline='middle';c.fillStyle='white';
  c.fillText(label,38*k+w/2+4*k,74*k)
 }
 c.restore()
}
function drawFrameTitle(c,s){
 if(c===monitor||!noteVisible(s))return;
 c.save();c.scale(c.canvas.width/AW,c.canvas.height/AH);
 drawNote(c,shotNote(s));c.restore()
}
function renderArt(c,s){
 const a=initArt(s);c.save();c.scale(c.canvas.width/AW,c.canvas.height/AH);
 c.imageSmoothingQuality='high';c.fillStyle=a.bg;c.fillRect(0,0,AW,AH);
 for(const l of a.layers)paintLayer(c,l);
 c.restore()
}
const blendPlate=document.createElement('canvas');
function drawShot(c,s,withTitle=true){
 if(c.globalAlpha===1)renderArt(c,s);
 else{
  // Dissolve the composited plate once, so translucent shapes do not fade twice.
  if(blendPlate.width!==c.canvas.width||blendPlate.height!==c.canvas.height){blendPlate.width=c.canvas.width;blendPlate.height=c.canvas.height}
  renderArt(blendPlate.getContext('2d'),s);c.drawImage(blendPlate,0,0)
 }
 if(withTitle)drawFrameTitle(c,s)
}
