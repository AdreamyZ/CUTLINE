// Range-local time is always measured from the accompanying WAV. Frame ends are exclusive.
const Delivery=(()=>{
 'use strict';
 const pad=n=>String(n).padStart(2,'0');
 const clock=value=>{const cs=Math.round(100*value);return pad(Math.floor(cs/6000))+':'+pad(Math.floor(cs/100)%60)+'.'+pad(cs%100)};
 const short=v=>Number(v.toFixed(6));
 const hint=v=>v&&v!=='未设置'?v:undefined;
 const levels={
  free:{label:'自由发挥',summary:'保留主题与情绪，AI 可重排镜头、节奏和转场。',
   guide:'以音乐、整体创作意图和段落情绪为主。图和时间只作灵感线索，可增减、拆并、调换镜头，重新设计动作时机、构图和衔接。'},
  guided:{label:'遵循编排',summary:'保留音乐段落与对应内容，允许微调切点和拍法。',
   guide:'保留各音乐段落的主要内容、顺序与情绪。时间点可以微调，构图、运镜、辅助镜头和转场可重新设计。'},
  strict:{label:'严格还原',summary:'锁定切点与动作帧，遵循已明确的构图、运镜和转场。',
   guide:'严格遵循镜头顺序、起止帧和动作帧，保留作者写明的画面、构图、景别、运镜及已确认的转场方式与时长。未填写或标为待复核的部分请单独提出建议。'}
 };
 function brief(m,pages,options,video){
  const key=Object.hasOwn(levels,options.level)?options.level:'guided',mode=levels[key],strict=key==='strict';
  const sec=f=>short(f/m.fps);
  const len=short((m.shots.at(-1).sampleOut-m.shots[0].sampleIn)/m.sampleRate);
  return {
   schema:'cutline/creative-brief/2',title:m.title,artist:m.artist||undefined,revision:m.revision||undefined,
   direction:options.intent?.trim()||undefined,
   reference_level:key,reference_label:mode.label,
   guidance:mode.guide+' 不把空镜的占位提示当成画面文字。未填写的内容不代表作者已经作出决定。',
   time_basis:'时间从随附音乐的 0 秒开始，帧从 0 开始，结束不含。加上 source_start_frame 即为原工程帧。board_cell 从每页左上角按行从 1 开始。',
   width:m.width,height:m.height,fps:m.fps,source_start_frame:m.origin,frames:m.frames,duration_seconds:len,
   music:m.master,boards:pages,reference_video:video||undefined,
   shots:m.shots.map(s=>{
    const t=s.transition,suggest={
     framing:hint(s.scale),camera:hint(s.motion),
     transition:t&&(strict||t.type!=='cut'||t.note)&&!t.review?{type:t.type,idea:t.note||t.title,frames:strict?t.frames:undefined}:undefined
    };
    return {shot:s.code,id:s.id,group:s.group?.name,name:s.name||undefined,
     time:[sec(s.start),Math.min(len,sec(s.end))],frames:[s.start,s.end],
     intent:s.desc||undefined,on_screen_text:s.caption||undefined,has_artwork:s.visual,board:s.page,board_cell:s.cell,
     action_cues:s.actions.length?s.actions.map(a=>({time:sec(a.frame),frame:a.frame,local_frame:a.frame-s.start,description:a.text,required:strict})):undefined,
     timing_required:strict,transition_needs_review:t?.review||undefined,
     [strict?'requirements':'suggestions']:key!=='free'&&Object.values(suggest).some(Boolean)?suggest:undefined}
   })
  }
 }
 const font=(size,bold=false)=>(bold?'700 ':'400 ')+size+'px HOS,'+DISTRIBUTION.family;
 function lines(c,t,x,y,w,n,h){
  let row=0,txt='',chars=Array.from((t||'').trim().replace(/\s+/g,' '));
  for(let j=0;j<chars.length;j++){
   const ch=chars[j];
   if(c.measureText(txt+ch).width>w){
    if(row===n-1){while(txt&&c.measureText(txt+'…').width>w)txt=Array.from(txt).slice(0,-1).join('');txt+='…';break}
    c.fillText(txt,x,y+row*h);row++;txt=''
   }
   txt+=ch
  }
  c.fillText(txt,x,y+row*h)
 }
 async function boards({m,shotList,drawShot,add,check,progress,pause}){
  await document.fonts.ready;
  const count=m.shots.length,cols=count<=1?1:count<=4?2:count<=9?3:4,per=cols===4?16:cols*cols,
   pages=[],nw=Math.ceil(count/per),gap=24,margin=40,cw=cols===1?1160:cols===2?800:cols===3?660:552,
   ph=Math.round(cw*(m.height>m.width?(cols===1?1.06:.86):.5625)),ch=ph+169;
  const page=document.createElement('canvas'),tile=document.createElement('canvas');
  page.width=margin*2+cols*cw+(cols-1)*gap;
  const scale=Math.min(cw/m.width,ph/m.height);
  tile.width=Math.max(1,Math.round(m.width*scale));tile.height=Math.max(1,Math.round(m.height*scale));
  const d=tile.getContext('2d',{alpha:false});
  try{
   for(let p=0;p<nw;p++){
    check();const start=p*per,rows=m.shots.slice(start,start+per),file='board_'+pad(p+1)+'.jpg';
    pages.push(file);page.height=144+Math.ceil(rows.length/cols)*ch+54;
    const c=page.getContext('2d',{alpha:false}),w=page.width;
    c.fillStyle='white';c.fillRect(0,0,w,page.height);c.fillStyle='#ffdb21';c.fillRect(margin,32,10,42);
    c.fillStyle='#1e3241';c.font=font(36,true);lines(c,m.title,margin+26,65,w-480,1,42);
    c.font=font(22,true);c.textAlign='right';c.fillText('分镜表     '+pad(p+1)+' / '+pad(nw),w-margin,64);c.textAlign='left';
    c.fillStyle='#506775';c.font=font(20);c.fillText([m.width+' × '+m.height,m.fps+' FPS',count+' 镜','工程起点 '+clock(m.origin/m.fps),'下方时间从选段起点计算'].join('     /     '),margin,108);
    for(let n=0;n<rows.length;n++){
     const s=rows[n],source=shotList[start+n],x=margin+n%cols*(cw+gap),y=144+Math.floor(n/cols)*ch;
     s.page=file;s.cell=n+1;s.visual=Boolean(hasArtwork(source));
     c.fillStyle='#ebf0f3';c.fillRect(x,y,cw,ph);
     if(s.visual){drawShot(d,source,false);c.drawImage(tile,x+Math.round((cw-tile.width)/2),y+Math.round((ph-tile.height)/2))}
     else{c.fillStyle='#647d8b';c.font=font(25);c.textAlign='center';c.fillText('待配图',x+cw/2,y+ph/2+8);c.textAlign='left'}
     const yy=y+ph+12;
     c.fillStyle='#233947';c.fillRect(x,yy,77,34);c.fillStyle='white';c.font='bold 21px Consolas,monospace';c.textAlign='center';c.fillText(s.code,x+38,yy+24,71);c.textAlign='left';
     c.fillStyle='#162e40';c.font=font(24,true);lines(c,s.name||'未命名镜头',x+88,yy+25,cw-92,1,29);
     c.fillStyle='#50697b';c.font=font(19);
     lines(c,clock(s.start/m.fps)+' – '+clock(Math.min(s.end/m.fps,(s.sampleOut-m.shots[0].sampleIn)/m.sampleRate))+(s.group?'   /   '+s.group.name:'')+(s.actions.length?'    ◆ '+s.actions.length+' 动作':''),x,yy+62,cw,1,24);
     c.fillStyle='#344c5b';c.font=font(22);lines(c,s.desc||s.caption,x,yy+98,cw,2,31);
     progress(.54+.4*(start+n+1)/count,'排版分镜表 · '+s.code);await pause();check()
    }
    c.fillStyle='#c9d6df';c.fillRect(margin,page.height-49,w-2*margin,1);c.fillStyle='#41596a';c.font=font(18,true);c.fillText('CUTLINE     /     '+rows[0].code+' – '+rows.at(-1).code,margin,page.height-18);
    const blob=await new Promise(ok=>page.toBlob(ok,'image/jpeg',.91));
    if(!blob)throw Error('分镜表生成失败，请缩小导出范围。');
    check();add(file,new Uint8Array(await blob.arrayBuffer()))
   }
   return pages
  }finally{page.width=tile.width=1}
 }
 // Final Cut Pro 7 interchange. The same WAV supplies every cut, with frame-accurate source in/out.
 function rateOf(fps){
  const ntsc=[23.976,29.97,47.952,59.94,119.88].includes(fps);
  if(!ntsc&&!Number.isInteger(fps))return null;
  return '<rate><timebase>'+Math.round(fps)+'</timebase><ntsc>'+(ntsc?'TRUE':'FALSE')+'</ntsc></rate>'
 }
 const escapeXml=s=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
 const tag=(n,v)=>'<'+n+'>'+v+'</'+n+'>';
 function timelineXML(m,annotate){
  const pr=m.target==='pr', rate=rateOf(m.fps);
  if(!rate)throw Error('时间线 XML 需整数帧率或常用 NTSC 帧率。请先检查项目设置。');
  const dur=n=>tag('duration',n),name=n=>tag('name',escapeXml(n));
  const dim=tag('width',m.width)+tag('height',m.height)+'<anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio><fielddominance>none</fielddominance>';
  const video=tag('samplecharacteristics',rate+dim),audio=tag('samplecharacteristics','<depth>16</depth>'+tag('samplerate',m.sampleRate));
  const tc=tag('timecode',rate+'<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat>');
  const mark=(at,n,note)=>tag('marker',name(n)+tag('comment',escapeXml(note))+tag('in',at)+tag('out',-1));
  const marks=m.shots.flatMap(s=>[mark(s.start,[s.code,s.group?.name,s.name].filter(Boolean).join('  '),s.desc),...s.actions.map(a=>mark(a.frame,'◆ '+a.text,s.code))]).join('');
  const used=new Set();
  function file(path,id,length,pic,alpha){
   if(used.has(id))return '<file id="'+id+'"/>';
   used.add(id);
   const content=pic?tag('video',video+dur(length)+'<stillframe>TRUE</stillframe>'+tag('alphatype',alpha?'straight':'none')):tag('audio',audio+tag('channelcount',m.channels));
   return '<file id="'+id+'">'+name(path.split('/').pop())+tag('pathurl','file://localhost/'+path)+rate+dur(length)+tc+tag('media',content)+'</file>'
  }
  function bounds(s,pic){
   return '<enabled>TRUE</enabled>'+dur(pic?s.end-s.start:m.frames)+rate+tag('start',s.start)+tag('end',s.end)+tag('in',pic?0:s.start)+tag('out',pic?s.end-s.start:s.end)
  }
  function vtrack(top){
   return tag('track',m.shots.map((s,i)=>{
    const id=(top?'note-':'board-')+(i+1);
    return '<clipitem id="'+id+'">'+name(s.code+'  '+(top?'画面说明':s.name||'待配图'))+bounds(s,true)+
     '<stillframe>TRUE</stillframe><anamorphic>FALSE</anamorphic><pixelaspectratio>square</pixelaspectratio>'+tag('alphatype',top?'straight':'none')+
     file(top?s.overlay:s.plate,'file-'+id,s.end-s.start,true,top)+'</clipitem>'
   }).join('')+'<enabled>TRUE</enabled><locked>FALSE</locked>')
  }
  const channels=Array.from({length:m.channels},(_,i)=>i+1),stereo=m.channels===2;
  const atracks=channels.map(ch=>{
   const attrs=pr?' premiereTrackType="'+(stereo?'Stereo':'Mono')+'" currentExplodedTrackIndex="'+(ch-1)+'" totalExplodedTrackCount="'+m.channels+'"':'';
   return '<track'+attrs+'>'+m.shots.map((s,i)=>{
    const cid=n=>'sound-'+(i+1)+'-'+n;
    const links=stereo?channels.map(n=>tag('link',tag('linkclipref',cid(n))+'<mediatype>audio</mediatype>'+tag('trackindex',n)+tag('clipindex',i+1)+'<groupindex>1</groupindex>')).join(''):'';
    const extra=pr?' premiereChannelType="'+(stereo?'stereo':'mono')+'"':'';
    return '<clipitem id="'+cid(ch)+'"'+extra+'>'+name(s.code+'  音乐')+bounds(s,false)+file(m.master,'file-master',m.frames,false,false)+
     tag('sourcetrack','<mediatype>audio</mediatype>'+tag('trackindex',ch))+links+'</clipitem>'
   }).join('')+'<enabled>TRUE</enabled><locked>FALSE</locked>'+tag('outputchannelindex',ch)+'</track>'
  }).join('');
  const media=tag('video',tag('format',video)+vtrack(false)+(annotate?vtrack(true):''))+tag('audio',tag('numOutputChannels',m.channels)+tag('format',audio)+atracks);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="cutline-1">'+
    name(m.title+(m.revision?' · '+m.revision:''))+dur(m.frames)+rate+tc+tag('media',media)+marks+'</sequence></xmeml>'
 }
 // Browsers cannot know where a ZIP will be unpacked. An offline helper can
 // create absolute file URLs after extraction, without executing scripts on the host.
 function relink(text,base){
  const data=fromBytes(new TextEncoder().encode(text));
  return '<!doctype html><meta charset="utf-8"><title>CUTLINE 本地素材定位</title><style>body{font:16px/1.7 "HarmonyOS Sans SC",sans-serif;color:#203445;margin:10vh auto;padding:24px;max-width:650px}button{font:inherit;font-weight:bold;background:#ffdc23;border:none;padding:10px 20px;border-radius:5px;cursor:pointer}p{overflow-wrap:anywhere}</style>'+
   '<h2>按解压位置生成时间线</h2><p>请把本页与 media 文件夹放在一起。选择下方按钮，将新下载的 XML 导入 '+base+'。音乐和图片留在这里即可，移动文件夹后可重新生成。</p><p id="dir"></p><button id="save">下载已定位的 XML</button>'+
   '<script>const here=new URL("./",location.href);document.getElementById("dir").textContent=decodeURIComponent(here.pathname);const b=document.getElementById("save");if(here.protocol!=="file:"){b.disabled=true;b.textContent="请解压后从本机打开本页"}'+
   'b.onclick=()=>{const xml=new TextDecoder().decode(Uint8Array.from(atob("'+data+'"),x=>x.charCodeAt(0)));const prefix=here.href.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");const body=xml.split("<pathurl>file://localhost/media/").join("<pathurl>"+prefix+"media/");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([body],{type:"application/xml"}));a.download="'+base+'_linked.xml";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}<\/script>'
 }
 async function timeline({m,shotList,drawShot,add,check,progress,pause,toBytes,options}){
  const pr=m.target==='pr',base=pr?'Premiere':'Resolve',title=pr?'Premiere Pro':'DaVinci Resolve';
  const canvas=document.createElement('canvas');canvas.width=m.width;canvas.height=m.height;
  const c=canvas.getContext('2d');if(!c)throw Error('无法创建画布，请检查项目尺寸。');
  try{
   for(let i=0;i<m.shots.length;i++){
    check();const s=m.shots[i],src=shotList[i],stem='media/'+s.code;
    progress(.54+.42*i/m.shots.length,'整理画面 · '+s.code);
    drawShot(c,src,false);
    s.plate=stem+'_board.png';add(s.plate,await toBytes(canvas,'png'));
    if(options.annotations){
     check();c.clearRect(0,0,m.width,m.height);reviewTitle(c,src);
     s.overlay=stem+'_note.png';add(s.overlay,await toBytes(canvas,'png'))
    }
    await pause()
   }
  }finally{canvas.width=1}
  check();const xml=timelineXML(m,options.annotations);
  add(base+'.xml',xml);
  add('定位素材.html',relink(xml,base));
  add('README.txt','\uFEFF'+[title+' · '+m.title+'    '+m.fps+' FPS    '+m.frames+' 帧',
   '完整解压，保留 media 目录。为避免脱机，推荐双击「定位素材.html」下载带本机绝对路径的 XML。也可直接导入 '+base+'.xml 后定位 media 内的素材。',
   pr?'Premiere Pro 中选择「文件 → 导入」，打开生成的序列并另存项目。':'在 Resolve 中选择导入时间线，选择 XML 和关联媒体，请核对项目帧率。',
   'V1 一镜一图，替换时只换画面、保留长度。'+(options.annotations?'V2 为独立的镜号与说明，可以关闭。':''),
   '音乐片段引用同一份 MASTER.wav，立体声包含左右声道。请勿再把母带叠放播放。',
   '转场只保留在 shots.csv 中。若软件忽略标记，可从该表查看精确帧号。移动素材后可重新定位。',
   '请检查起止、最后一帧及声音。自定义文字与图形保留在合成图中。'].join('\r\n'))
 }
 return {boards,brief,timeline,rateOf,levels}
})();
