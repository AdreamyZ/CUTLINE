/* CUTLINE · Music handoff. Plain JS for local file:// use; fflate is bundled by the HTML builder. */
(() => {
  'use strict';
  const transName = {cut:'硬切',dissolve:'叠化',black:'淡黑',white:'淡白',wipe:'左至右划像',custom:'自定义'};
  const num = (i) => String(i+1).padStart(3,'0');
  const plain = (v) => String(v ?? '').replace(/\0/g,'').replace(/\r\n?/g,'\n');
  const pause = () => new Promise(resolve => setTimeout(resolve, 0));
  function packShots(list, fps, rate, totalSamples, overlap) {
    if (!Array.isArray(list) || !list.length || !Number.isFinite(fps) || fps<1 || fps>240) throw Error('请先选择有效的镜头和项目帧率。');
    const begin = list[0].start;
    const sample = frame => Math.max(0, Math.min(totalSamples, Math.round(frame*rate/fps)));
    const shots = list.map((s,i) => {
      if (!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end<=s.start||(i && s.start!==list[i-1].end))
        throw Error('导出需要连续的镜头，检查第 '+ (i+1)+' 镜的起止位置。');
      const code = plain(s.code)||'S'+num(i);
      const mode = s.mode || (s.refs?.length?'image':'text');
      const t = s.transition || {};
      const kind = Object.hasOwn(transName,t.type) ? t.type : 'cut';
      const requested = Math.max(0, Math.round(Number(t.frames)||0));
      const n = i<list.length-1 && kind!=='cut' ? requested : 0;
      const start = s.start-begin, end = s.end-begin;
      const sampleIn = sample(s.start), sampleOut = sample(s.end);
      if (sampleOut<=sampleIn) throw Error(code+' 没有对应的音乐采样，请检查歌曲长度。');
      return {
        id:plain(s.id),code, group:s.group?{id:plain(s.group.id),name:plain(s.group.name)}:null, name:plain(s.name), desc:plain(s.desc), scale:plain(s.scale), motion:plain(s.motion),
        caption:plain(s.caption), canvas:!!s.art, mode, showNote:noteVisible(s), pos:s.pos==='bottom'?'bottom':'center',
        fit:s.fit==='contain'?'contain':'cover', refs:[], plate:null,
        sourceStart:s.start,sourceEnd:s.end, start,end, viewStart:start,viewEnd:end,
        sampleIn, sampleOut, wav:'audio/'+num(i)+'_'+(code.replace(/[^A-Za-z0-9_-]/g,'').slice(0,36)||'shot')+'.wav',
        actions:(s.actions||[]).filter(a=>Number.isFinite(a.frame)&&a.frame>=s.start&&a.frame<s.end)
          .map(a=>({sourceFrame:a.frame, frame:a.frame-begin,text:plain(a.text)||'动作'})),
        transition:i===list.length-1 ? null : {
          type:kind,title:transName[kind],frames:n,requestedFrames:requested,note:plain(t.note),
          start:end-Math.floor(n/2), end:end+Math.ceil(n/2), center:end, review:!!t.reviewSource, applied:overlap && kind!=='custom' && n>0
        }
      };
    });
    // Preserve the user's chosen cuts. Never slide or overlap edits to make a transition fit.
    let occupied = 0;
    for (let i=0;i<shots.length-1;i++) {
      const s=shots[i], next=shots[i+1], t=s.transition;
      if (t.applied && (t.start<Math.max(occupied,s.start) || t.end>next.end || t.frames<2)) {
        t.applied=false; t.warning='转场窗口重叠、越界或过短。已保留说明，按硬切交接。';
      }
      if (!t.applied) continue;
      occupied=t.end;
      if (t.type==='dissolve'||t.type==='wipe') {
        s.viewEnd=t.end; next.viewStart=t.start;
      }
    }
    for (const s of shots) {
      const t=s.transition, a=s.actions;
      const motion=[s.scale,s.motion].filter(Boolean).join(' · ');
      s.brief = [s.code+'  '+s.name, s.group && '镜头组  '+s.group.name, motion, s.desc,
        s.caption && '画面文字  '+s.caption,
        ...a.map(m=>'镜内第 '+(m.frame-s.start)+' 帧（从 0 起）  '+m.text),
        overlap && t && '接下一镜  '+t.title+(t.frames?' '+t.frames+' 帧':'')+'  '+t.note, t?.warning]
        .filter(Boolean).join('\n');
    }
    return shots;
  }

  function sheet(m) {
    const quote = v => {
      let t=plain(v);
      if (/^[\s]*[=+\-@]/.test(t)) t="'"+t;  // Text cells must not become spreadsheet formulas.
      return '"'+t.replaceAll('"','""')+'"';
    };
    const rows=[['镜号','名称','幕','工程起帧','工程尾帧（含）','选段起帧','选段尾帧（含）','帧数','帧率','时长（秒）','选段开始（秒）','选段结束（秒）','景别','运镜','画面说明','画面内文字','动作（工程帧 / 镜内帧，从 0 开始）','转场到下一镜','转场帧数','转场说明','待复核','音频','画面','镜头 ID']];
    for (const s of m.shots) {
      const t=s.transition;
      rows.push([s.code,s.name,s.group?.name,s.sourceStart,s.sourceEnd-1,s.start,s.end-1,s.end-s.start,m.fps,
        ((s.end-s.start)/m.fps).toFixed(5),(s.start/m.fps).toFixed(5),(s.end/m.fps).toFixed(5),
        s.scale,s.motion,s.desc,s.caption,s.actions.map(a=>a.sourceFrame+' / '+(a.frame-s.start)+'  '+a.text).join('\n'),
        t?.title,t?.frames,t?.note,t?.review?'是':'',s.wav||m.master||'',s.plate||s.page||'',s.id]);
    }
    return '\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
  }
  function guide(m) {
    const basic=[
      'CUTLINE  /  '+m.title+'    '+m.shots.length+' 镜    '+m.width+' × '+m.height+'    '+m.fps+' FPS',
      '导出从工程第 '+m.origin+' 帧开始，长度 '+m.frames+' 帧。帧号从 0 开始。CSV 尾帧包含在镜头内，JSON 的 end 不含。',
      'WAV 为 '+m.sampleRate+' Hz、'+m.channels+' 声道的 16 位混音。分段无转场重叠，末尾保留到实际最后一个采样。',''
    ];
    if(m.target==='wav')return basic.concat('按顺序播放 audio 中的分镜文件。时间、动作和分组见 shots.csv。').join('\r\n');
    const app=m.target==='ae'?[
      'After Effects   /   文件 → 脚本 → 运行脚本文件 → CUTLINE_AE_v0_1_0.jsx',
      '打开带 [v0.1.0] 的「00 总合成」。每镜一层，最底部只有一条静音备用混音。双击任意镜头进入小合成查看画面和底部 WAV。',
      '「项目」面板的源素材文件夹只是素材清单，无需拖进总合成。请勿再用之前下载的旧脚本。',
      '默认播放各预合成内部的分镜 WAV，总合成底部的 master.wav 静音。改听母带时请先关闭预合成的音频，避免叠音。',
      '转场意图单独记录在 shots.csv 和 manifest.json，合成中不生成转场效果。',
      '文字默认显示原排版字形图，改字时关闭该层并打开相邻的可编辑文字。顶部说明可独立隐藏。'
    ]:[
      'Blender   /   在脚本工作区的文本编辑器打开 Import_Blender.py，按 Alt + P。',
      '在新建场景的视频序列编辑器中查看。时间线从 1 开始，默认播放 master.wav。分镜 WAV 静音。',
      'plates 保留分镜画面，refs 为原图。显示图层和路径记录在 manifest.json，文字说明见 shots.csv。'
    ];
    return basic.concat('请完整解压，保持素材目录结构。',app,'生成后另存工程，并保留本目录中的素材。').join('\r\n');
  }

  // Each frame boundary is rounded once on the source's sample grid. Adjacent clips share that index.
  function wavHeader(samples, channels, rate) {
    const bytes = samples*channels*2;
    if (bytes > 0xffffffff-36) throw Error('音频超出单个 WAV 的大小限制，请分段导出。');
    const a=new Uint8Array(44), v=new DataView(a.buffer);
    for (const [k,t] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]) for(let j=0;j<t.length;j++) a[k+j]=t.charCodeAt(j);
    for (const [k,n] of [[4,bytes+36],[16,16],[24,rate],[28,rate*channels*2],[40,bytes]]) v.setUint32(k,n,true);
    for (const [k,n] of [[20,1],[22,channels],[32,channels*2],[34,16]]) v.setUint16(k,n,true);
    return a;
  }

  function imageBytes(url) {
    if (typeof url!=='string'||!/^data:image\/(jpe?g|png);base64,/i.test(url)) throw Error('参考图格式异常，请重新导入 JPEG 或 PNG。');
    const bytes=atob(url.slice(url.indexOf(',')+1));
    const a = new Uint8Array(bytes.length);
    for (let i=0; i<a.length;i++) a[i]=bytes.charCodeAt(i);
    return [a, a[0]===137?'png':'jpg'];
  }
  function toBytes(canvas,ext) {
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
      if (!blob) {reject(Error('无法生成分镜图，请检查可用内存。'));return;}
      blob.arrayBuffer().then(b=>resolve(new Uint8Array(b)),reject);
    },ext==='png'?'image/png':'image/jpeg',.96));
  }

  window.exportHandoff = async function({project, buffer, shotList, images,drawShot,progress=()=>{},signal,target,options={},reference=null,originSample=0,sourceLength=buffer.length}) {
    const F=window.fflate;
    if(!F?.Zip) throw Error('未载入 ZIP 打包组件。');
    const layered=target==='ae'||target==='blender', xml=target==='pr'||target==='resolve';
    const full=layered||target==='ai'||xml, splitAudio=layered||target==='wav';
    if(!full&&target!=='board'&&!splitAudio)throw Error('未知导出类型。');
    const check=()=>{if(signal?.aborted) throw new DOMException('导出已取消','AbortError');};
    check();
    if (!buffer?.length) throw Error('请等音乐载入完成。');
    const rate=buffer.sampleRate, fps=Number(project.fps), channelCount=Math.min(2,buffer.numberOfChannels);
    const channels=target==='board'?[]:Array.from({length:channelCount},(_,i)=>buffer.getChannelData(i));
    const shots=packShots(shotList,fps,rate,sourceLength,target==='blender');
    if(!splitAudio)for(const s of shots)s.wav=null;
    const m={
      schema:'cutline/1',target,revision:options.revision||null,title:plain(project.title)||'编排稿',artist:plain(project.artist),fps,
      width:project.width||1920,height:project.height||1080, origin:shots[0].sourceStart,frames:shots[shots.length-1].end,
      sampleRate:rate,channels:channelCount,master:xml?'media/MASTER.wav':target==='ai'?'music.wav':full?'master.wav':null,shots
    };
    const pieces=[];let done=false;
    const zip=new F.Zip((error,data,final)=>{if (error) throw error;pieces.push(data);done=final;});
    const file=path=>{const entry=new F.ZipPassThrough(path);zip.add(entry);return entry;};
    const add=(path,data)=>file(path).push(typeof data==='string'?F.strToU8(data):data,true);
    const first=shots[0].sampleIn, last=shots[shots.length-1].sampleOut;
    const total=(last-first)*(Number(full)+Number(splitAudio));
    if(target!=='board'&&(first<originSample||last-originSample>buffer.length))throw Error('导出音频范围超出原曲。');
    let appended=0, tick=performance.now();
    async function wav(path,start,end,msg) {
      const entry=file(path);
      entry.push(wavHeader(end-start,channelCount,rate),false);
      for (let p=start;p<end;) {
        check();
        const limit=Math.min(end,p+131072), pcm=new Uint8Array((limit-p)*channelCount*2);
        let offset=0;
        for(let j=p;j<limit;j++) for(let k=0;k<channelCount;k++){
          const v=Math.max(-1,Math.min(1,channels[k][j-originSample]));
          const q=Math.round(v<0?v*32768:v*32767);
          pcm[offset++]=q & 255;pcm[offset++]=q>>8;
        }
        entry.push(pcm,limit===end);
        appended+=limit-p;p=limit;
        if (performance.now()-tick>22||appended===total) {
          progress((full ? .54 : .97)*appended/total,msg);
          await pause();tick=performance.now();
        }
      }
    }
    try {
      progress(0,target==='board'?'准备图片分镜表':'准备分镜音频');await pause();
      if(full) await wav(m.master,first,last,'写入编排音乐');
      if(splitAudio)for(const s of shots) await wav(s.wav,s.sampleIn,s.sampleOut,'切分音乐 · '+s.code);
      check();
      if(target==='board'||target==='ai'){
        const pages=await Delivery.boards({m,shotList,drawShot,add,check,progress,pause});
        if(target==='ai'){
          const video=reference?'preview.'+reference.ext:null;
          if(reference){
            const entry=file(video);
            for(let i=0;i<reference.blob.size;i+=1048576){
              check();const end=Math.min(i+1048576,reference.blob.size);
              entry.push(new Uint8Array(await reference.blob.slice(i,end).arrayBuffer()),end===reference.blob.size)
            }
          }
          add('storyboard.json',JSON.stringify(Delivery.brief(m,pages,options,video),null,2));
        }else add('shots.csv',sheet(m))
      }
      if(xml){
        await Delivery.timeline({m,shotList,drawShot,add,check,progress,pause,toBytes,options});
      }
      if(layered) {
        const seen=new Map(), canvas=document.createElement('canvas');
        canvas.width=m.width;canvas.height=m.height;
        const ctx=canvas.getContext('2d',{alpha:false});
        const labelCanvas=document.createElement('canvas');
        labelCanvas.width=m.width;labelCanvas.height=m.height;
        const labels=labelCanvas.getContext('2d');
        if(!ctx||!drawShot||!labels) throw Error('分镜画布暂时不可用。');
        await document.fonts.ready;
        for(let i=0;i<shots.length;i++) {
          check();
          const s=shots[i], original=shotList[i];
          progress(.54+.42*i/shots.length,'整理图文 · '+s.code);
          for(const key of original.refs||[]){
            if(!Object.prototype.hasOwnProperty.call(images,key)) throw Error(s.code+' 的参考图丢失，请重新关联。');
            if(!seen.has(key)) {
              const [bytes,ext]=imageBytes(images[key]);
              const path='refs/ref_'+num(seen.size)+'.'+ext;
              add(path,bytes);seen.set(key,path);
            }
            s.refs.push(seen.get(key));
          }
          if(original.art){
            s.art={width:m.width,height:m.height,bg:original.art.bg,layers:[]};
            for(const source of original.art.layers) {
              check();
              const o=structuredClone(source);
              o.name=layerTitle(source);
              if(o.kind==='image')o.file=seen.get(o.ref);
              else if(o.kind==='text') {
                const b=textLayout(source);
                o.lines=b.rows.map(r=>r.chars.map(v=>v.ch).join('')).join('\n');
                const offset=(o.align==='left'?-1:o.align==='right'?1:0)*((o.vertical?b.h:b.w)-b.rows.reduce((n,row)=>Math.max(n,row.span),0))/2;
                const center=toWorld(o,o.vertical?0:offset,o.vertical?offset:0);
                o.textX=center.x;o.textY=center.y;
                // One transparent plate per type layer preserves local fonts, vertical layout and backing.
                labels.clearRect(0,0,m.width,m.height);
                labels.save();
                paintLayer(labels,{...source,hidden:false});
                labels.restore();
                o.file='layers/'+num(i)+'_'+num(s.art.layers.length)+'.png';
                add(o.file,await toBytes(labelCanvas,'png'));
              }else{
                o.vertices=pathNodes(source).map(({x,y,a,b,c,d})=>[x,y,a,b,c,d]);o.closed=closedLayer(source);
              }
              s.art.layers.push(o);
            }
            // A description never participates in the shot's layer order.
            const note=target==='ae'?shotNote(original,true):null;
            if(note){
              const file='notes/'+num(i)+'.png';
              labels.clearRect(0,0,m.width,m.height);
              labels.save();
              drawNote(labels,note);labels.restore();
              add(file,await toBytes(labelCanvas,'png'));
              s.note={...note.t,file,name:'画面说明',textX:note.x,textY:note.y,turn:0,alpha:100,
                lines:note.box.rows.map(r=>r.chars.map(v=>v.ch).join('')).join('\n')};
            }
          }
          const ext = s.art?'png':s.mode==='image'&&s.refs.length?'jpg':'png';
          s.plate='plates/'+num(i)+'.'+ext;
          ctx.save();ctx.fillStyle='#000';ctx.fillRect(0,0,m.width,m.height);
          drawShot(ctx,original,target==='blender');ctx.restore();
          add(s.plate,await toBytes(canvas,ext));await pause();
        }
        canvas.width=canvas.height=labelCanvas.width=labelCanvas.height=1;
        const json=JSON.stringify(m);
        const ascii=json.replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
        add('manifest.json',JSON.stringify(m,null,2));
        if(target==='ae')add('CUTLINE_AE_v0_1_0.jsx','\uFEFF#target aftereffects\r\n('+importAE.toString()+')('+ascii+');\r\n');
        else add('Import_Blender.py',blender);
      }
      check(); progress(.98,'写入镜头表');await pause();check();
      if(splitAudio||xml)add('shots.csv',sheet(m));
      if(splitAudio)add('README.txt','\uFEFF'+guide(m));
      zip.end();
      if(!done) throw Error('ZIP 尚未写入完成。');
      const result=new Blob(pieces,{type:'application/zip'});
      progress(1,'打包完成');return result;
    } catch(err) { if(!done)zip.terminate();throw err; }
  };

  // This function is embedded verbatim in the portable JSX. Keep it ExtendScript (ES3) compatible.
  function importAE(P) {
    var root = new File($.fileName).parent, fps=P.fps, w=P.width, h=P.height;
    var master, media, segments, references, boards, bucket, solids={}, imported={}, acts={}, i,j,s,layer;
    function f(rel) { return new File(root.fullName+'/'+rel); }
    function duration(frames){ return frames/fps; }
    function folder(name,parent){
      var d=app.project.items.addFolder(name);
      if(parent)d.parentFolder=parent;
      return d;
    }
    function clean(str){
      return String(str).replace(/[\x00-\x1f]/g,' ').substr(0,100);
    }
    function item(path,dest) {
      if(!imported[path]) {
        var opt=new ImportOptions(f(path));
        opt.sequence=false;
        imported[path]=app.project.importFile(opt);
        imported[path].parentFolder=dest;
      }
      return imported[path];
    }
    function tr(l,what){return l.property('ADBE Transform Group').property('ADBE '+what);}
    function put(l,from,to){
      l.startTime=duration(from);
      l.inPoint=duration(from);
      l.outPoint=duration(to);
      return l;
    }
    function solid(c,white,n){
      var key=white?'white':'black', col=white?[1,1,1]:[0,0,0], l;
      if(solids[key])l=c.layers.add(solids[key],c.duration);
      else {
        l=c.layers.addSolid(col,'CUTLINE '+key,w,h,1,c.duration);
        solids[key]=l.source;
        solids[key].parentFolder=media;
      }
      l.name=n;
      return put(l,0,Math.round(c.duration*fps));
    }

    function typeLayer(c,name,content,size,x,y,left,backing) {
      if(!content)return;
      var l=c.layers.addText(String(content).replace(/\n/g,'\r'));
      put(l,0,Math.round(c.duration*fps));
      l.name=name;
      var prop=l.property('ADBE Text Properties').property('ADBE Text Document');
      var td=prop.value;
      td.resetCharStyle();
      try {td.font='HarmonyOS_Sans_SC_Bold';}catch(fontError){}
      td.fontSize=size; td.applyFill=true; td.fillColor=[1,1,1]; td.applyStroke=false;
      td.justification=left?ParagraphJustification.LEFT_JUSTIFY:ParagraphJustification.CENTER_JUSTIFY;
      prop.setValue(td);
      var r=l.sourceRectAtTime(0,false);
      var factor=Math.min(1,(w-112)/Math.max(1,r.width),(left?h-120:2*Math.min(y,h-y)-32)/Math.max(1,r.height));
      var sw=r.width*factor, sh=r.height*factor;
      tr(l,'Anchor Point').setValue([r.left+r.width*.5,r.top+r.height*.5]);
      tr(l,'Scale').setValue([100*factor,100*factor]);
      var xy=[x+(left?sw/2:0),y+(left?sh/2:0)];
      tr(l,'Position').setValue(xy);
      if(backing){
        var base=solid(c,false,name+' 底色');
        tr(base,'Scale').setValue([100*(sw+32)/w,100*(sh+22)/h]);
        tr(base,'Position').setValue(xy);
        tr(base,'Opacity').setValue(88);
        base.moveAfter(l);
      }
    }
    function color(hex) {
      return [parseInt(hex.substr(1,2),16)/255,parseInt(hex.substr(3,2),16)/255,parseInt(hex.substr(5,2),16)/255];
    }
    function place(l,o,x,y,visible,baked) {
      tr(l,'Position').setValue([x,y]);
      tr(l,'Rotate Z').setValue(baked?0:o.turn);
      tr(l,'Opacity').setValue(baked?100:o.alpha);
      l.enabled=visible;
      l.locked=!!o.locked;
    }
    function geometry(c,o) {
      var l=c.layers.addShape(), contents=l.property('ADBE Root Vectors Group'), shape=new Shape(), q, point;
      var v=[],a=[],b=[];
      for(q=0;q<o.vertices.length;q++){
        point=o.vertices[q];
        v.push([point[0],point[1]]);
        a.push([point[2],point[3]]);
        b.push([point[4],point[5]]);
      }
      shape.vertices=v;shape.inTangents=a;shape.outTangents=b;shape.closed=!!o.closed;
      contents.addProperty('ADBE Vector Shape - Group').property('ADBE Vector Shape').setValue(shape);
      if(o.sw>0){
        var line=contents.addProperty('ADBE Vector Graphic - Stroke');
        line.property('ADBE Vector Stroke Color').setValue(color(o.stroke));
        line.property('ADBE Vector Stroke Width').setValue(o.sw);
        try {
          line.property('ADBE Vector Stroke Line Cap').setValue(2);
          line.property('ADBE Vector Stroke Line Join').setValue(2);
        }catch(jointError){}
      }
      if(o.solid&&o.closed)contents.addProperty('ADBE Vector Graphic - Fill').property('ADBE Vector Fill Color').setValue(color(o.fill));
      tr(l,'Anchor Point').setValue([0,0]);
      tr(l,'Scale').setValue([100,100]);
      return l;
    }
    function editable(c,o,len) {
      var l=put(c.layers.addText(String(o.lines||o.text||' ').replace(/\n/g,'\r')),0,len);
      l.name=clean('可编辑文字 · '+o.name);
      l.enabled=false;
      l.comment='修改此文字前，关闭相邻的字形图层并打开本层。原字体 '+o.family+(o.vertical?'，原稿为竖排。':'。');
      try{
        var prop=l.property('ADBE Text Properties').property('ADBE Text Document'), td=prop.value;
        td.resetCharStyle();
        try{td.font=o.family==='HarmonyOS Sans SC'?'HarmonyOS_Sans_SC_Regular':o.family;}catch(fontError){}
        td.fontSize=o.size;td.applyFill=true;td.fillColor=color(o.fill);td.applyStroke=!!o.sw;
        if(o.sw){td.strokeWidth=o.sw*2;td.strokeColor=color(o.stroke);td.strokeOverFill=false;}
        td.fauxBold=!!o.bold;td.fauxItalic=!!o.italic;
        td.justification=o.align==='left'?ParagraphJustification.LEFT_JUSTIFY:o.align==='right'?ParagraphJustification.RIGHT_JUSTIFY:ParagraphJustification.CENTER_JUSTIFY;
        td.tracking=Math.round(1000*o.tracking/o.size);td.autoLeading=false;td.leading=o.leading*o.size;
        prop.setValue(td);
        var r=l.sourceRectAtTime(0,false);
        tr(l,'Anchor Point').setValue([r.left+r.width*.5,r.top+r.height*.5]);
        tr(l,'Scale').setValue([100,100]);
      }catch(textStyleError){l.comment+=' 可根据字形图层校正字体和排版。';}
      place(l,o,o.textX,o.textY,false);
    }
    function layered(c,s,len){
      var k,o,l,ref,back=put(c.layers.addSolid(color(s.art.bg),'画布底色',w,h,1,duration(len)),0,len);
      back.source.parentFolder=media;
      for(k=0;k<s.art.layers.length;k++) {
        o=s.art.layers[k];
        if(o.kind==='text'){
          editable(c,o,len);
          l=c.layers.add(item(o.file,references),duration(len));
          l.comment='保留原排版。要改字，请先关闭此层，再开启相邻的可编辑文字层。';
          tr(l,'Anchor Point').setValue([o.x,o.y]);
        } else if(o.kind==='image') {
          ref=item(o.file,references);
          l=c.layers.add(ref,duration(len));
          tr(l,'Anchor Point').setValue([ref.width/2,ref.height/2]);
          tr(l,'Scale').setValue([100*o.w/ref.width,100*o.h/ref.height]);
        } else l=geometry(c,o);
        put(l,0,len);
        l.name=clean((o.kind==='text'?'字形 · ':'')+o.name);
        place(l,o,o.x,o.y,!o.hidden,o.kind==='text');
      }
      if(s.note){
        editable(c,s.note,len);
        var notePic=put(c.layers.add(item(s.note.file,references),duration(len)),0,len);
        tr(notePic,'Anchor Point').setValue([w/2,h/2]);
        tr(notePic,'Position').setValue([w/2,h/2]);
        notePic.name='画面说明 · 左上角';
        notePic.comment=s.desc;notePic.enabled=!!s.showNote;notePic.locked=true;
      }
    }
    function board(s) {
      var len=s.end-s.start, title=clean(s.code+'  '+s.name), c=app.project.items.addComp(title,w,h,1,duration(len),fps);
      var groupId=s.group?'group_'+s.group.id:'';
      if(groupId&&!acts[groupId])acts[groupId]=folder(clean(s.group.name),boards);
      c.parentFolder=groupId?acts[groupId]:boards;c.displayStartTime=0;
      c.comment=s.brief;
      if(s.art){
        try {layered(c,s,len);}
        catch(boardError){
          for(var k=1;k<=c.numLayers;k++){
            var partial=c.layer(k);partial.locked=false;partial.enabled=false;
          }
          var plate=put(c.layers.add(item(s.plate,references),duration(len)),0,len);
          plate.name='画布合成图 · '+s.code;plate.comment='部分属性不受支持，已使用合成图。'+boardError.toString();
          c.comment+='\r'+plate.comment;
        }
      } else {
        solid(c,false,'黑底');
        if(s.mode==='image' && s.refs.length) {
          var ref=item(s.refs[0],references), pic=put(c.layers.add(ref,duration(len)),0,len);
          var scale=100*(s.fit==='contain'?Math.min(w/ref.width,h/ref.height):Math.max(w/ref.width,h/ref.height));
          tr(pic,'Scale').setValue([scale,scale]);
          tr(pic,'Position').setValue([w/2,h/2]);
          pic.name='主参考图';
        }
        var body=s.mode==='text'?(s.caption||s.desc||s.name):s.caption;
        if(s.mode!=='black') {
          typeLayer(c,'画面文字',body,h*50/1080,w/2,s.pos==='bottom'&&s.mode!=='text'?h*936/1080:h/2,false,s.mode==='image');
          if(s.showNote)typeLayer(c,'制作说明',s.desc,h*48/1080,w*56/1920,h*70/1080,true,s.mode==='image');
        }
      }
      // Add a raw WAV only after all picture layers, never an audio precomp.
      var sourceWav=item(s.wav,segments);
      if(!(sourceWav instanceof FootageItem)||!sourceWav.hasAudio||sourceWav.hasVideo)throw Error(s.code+' 分段 WAV 未作为纯音频导入。');
      var sound=put(c.layers.add(sourceWav),0,len);
      sound.name=s.code+'  分段音乐.wav';sound.audioEnabled=true;
      sound.moveToEnd();
      var cues={},idx,act,at,key;
      for(idx=0;idx<s.actions.length;idx++){
        act=s.actions[idx];at=act.frame-s.start;key='at'+at;
        if(!cues[key])cues[key]={at:at,labels:[]};
        cues[key].labels.push(act.text);
      }
      for(key in cues)if(cues.hasOwnProperty(key)){
        var track=c.markerProperty||sound.property('ADBE Marker');
        track.setValueAtTime(duration(cues[key].at),new MarkerValue(cues[key].labels.join('\r')));
      }
      return {comp:c,wav:sourceWav};
    }
    function assertTree(parts,masterTrack){
      // Check the actual project tree, including simultaneous tracks and accidental extra layers.
      if(master.numLayers!==parts.length+1||masterTrack.index!==master.numLayers||masterTrack.audioEnabled)
        throw Error('总合成应当仅有镜头合成和最底部的一条静音母带。');
      for(var n=0;n<parts.length;n++){
        var shot=P.shots[n],outer=master.layer(n+1),part=parts[n],c=part.comp;
        if(!(outer.source instanceof CompItem)||outer.source.id!==c.id||!outer.audioEnabled)
          throw Error(shot.code+' 应当是总合成中的有声镜头合成。');
        if(Math.abs(outer.inPoint*fps-shot.start)>.51||Math.abs(outer.outPoint*fps-shot.end)>.51)
          throw Error(shot.code+' 在总合成中的起止帧不正确。');
        var bottom=c.layer(c.numLayers);
        if(c.numLayers<2||!(bottom.source instanceof FootageItem)||bottom.source.id!==part.wav.id||!bottom.audioEnabled||Math.abs(bottom.inPoint*fps)>.51)
          throw Error(shot.code+' 缺少位于镜头底部、从零帧起播的独立 WAV。');
        for(var j=1;j<c.numLayers;j++){
          var other=c.layer(j);
          if(other.hasAudio)throw Error(shot.code+' 检测到额外音轨，请核对底部 WAV。');
        }
      }
    }
    function mark(s) {
      if(master.markerProperty)master.markerProperty.setValueAtTime(duration(s.start),new MarkerValue(clean(s.code+'  '+(s.group?'['+s.group.name+']  ':'')+s.name)));
    }
    var missing=[];
    function need(path){if(!f(path).exists)missing.push(path);}
    need(P.master);
    for(i=0;i<P.shots.length;i++) {
      s=P.shots[i];need(s.wav);
      for(j=0;j<s.refs.length;j++)need(s.refs[j]);
      if(s.art){
        need(s.plate);if(s.note)need(s.note.file);
        for(j=0;j<s.art.layers.length;j++)if(s.art.layers[j].file)need(s.art.layers[j].file);
      }
    }
    if(missing.length){alert('请将 ZIP 完整解压，缺少文件\r'+missing.slice(0,12).join('\r')); return;}
    if(!app.project)app.newProject();
    app.beginUndoGroup('CUTLINE  导入分镜');
    try{
      bucket=folder('CUTLINE  '+clean(P.title));
      bucket=folder('CUTLINE v0.1.0  '+clean(P.title));
      boards=folder('01  镜头合成',bucket);
      var assets=folder('02  源素材',bucket);
      segments=folder('分段 WAV 原件',assets);
      media=folder('备用母带与底色',assets);
      references=folder('图片与图层',assets);
      var parts=[];
      for(i=0;i<P.shots.length;i++){
        s=P.shots[i];
        for(j=0;j<s.refs.length;j++)item(s.refs[j],references);
        parts.push(board(s));
      }
      // The master is built exclusively from the completed shots and one muted mix.
      master=app.project.items.addComp('00  总合成 · '+clean(P.title)+'  [v0.1.0]',w,h,1,duration(P.frames),fps);
      master.parentFolder=bucket;master.displayStartTime=0;
      master.comment='工程起帧 '+P.origin+'   /   '+P.fps+' fps。双击镜头合成，最底层是该镜的 WAV。';
      var masterTrack=put(master.layers.add(item(P.master,media)),0,P.frames);
      masterTrack.name='完整混音 · 静音备用';masterTrack.audioEnabled=false;
      for(i=P.shots.length-1;i>=0;i--){
        s=P.shots[i];
        layer=put(master.layers.add(parts[i].comp),s.start,s.end);
        layer.name=parts[i].comp.name;layer.comment=s.brief;layer.audioEnabled=true;
        mark(s);
      }
      masterTrack.moveToEnd();
      assertTree(parts,masterTrack);
      master.openInViewer();
    }catch(error){
      alert('导入未完成，可在 AE 中撤销本次导入。\r'+error.toString()+'\r行号 '+error.line);
    }finally{app.endUndoGroup();}
  }

  const blender = String.raw`# -*- coding: utf-8 -*-
"""CUTLINE. Open the extracted .py in Blender's Text Editor, then Run Script."""
import bpy
import json
from pathlib import Path


def folder():
    active = getattr(bpy.context.space_data, "text", None)
    candidates = [getattr(active, "filepath", None), globals().get("__file__")]
    for source in candidates:
        if source:
            candidate = Path(bpy.path.abspath(source)).resolve().parent
            if (candidate / "manifest.json").is_file():
                return candidate
    raise FileNotFoundError("请完整解压交接包，再从 Blender 文本编辑器中直接打开 Import_Blender.py。")


def key(obj, field, at, value):
    setattr(obj, field, value)
    # A nested crop property can be keyed on its Scene with the full RNA path.
    try:
        owner = obj.id_data
        path = obj.path_from_id(field)
        if owner and path and owner.keyframe_insert(data_path=path, frame=1+at):
            return
    except (AttributeError, RuntimeError, ValueError, TypeError):
        pass
    obj.keyframe_insert(data_path=field, frame=1+at)


def run():
    root = folder()
    with (root/"manifest.json").open(encoding="utf-8-sig") as f:
        p = json.load(f)
    if p.get("schema") != "cutline/1":
        raise ValueError("需要 CUTLINE v1 的 manifest.json")

    def source(rel):
        path = (root / rel).resolve()
        if root not in path.parents or not path.is_file():
            raise FileNotFoundError("未找到交接包内的素材  " + str(rel))
        return str(path)

    def label(desc):
        return desc.replace("\n", " ").encode("utf-8")[:62].decode("utf-8", errors="ignore")

    for s in p["shots"]:
        source(s["wav"])
        source(s["plate"])
    source(p["master"])
    sc = bpy.data.scenes.new(label("CUTLINE  "+p["title"]))
    sc.render.fps = round(p["fps"])
    sc.render.fps_base = sc.render.fps / p["fps"]
    sc.render.resolution_x = p["width"]
    sc.render.resolution_y = p["height"]
    sc.render.resolution_percentage = 100
    sc.frame_start = 1
    sc.frame_end = p["frames"]
    if hasattr(sc.render, "use_sequencer"):
        sc.render.use_sequencer = True
    try:
        sc.view_settings.view_transform = "Standard"
    except (TypeError, ValueError):
        pass
    ed = sc.sequence_editor_create()
    strips = ed.strips if hasattr(ed, "strips") else ed.sequences

    def marker(frame, caption):
        return sc.timeline_markers.new(label(caption), frame=1+frame)

    def fade(t, name):
        n = t["frames"]
        start = t["start"]+1
        # Blender 5.0 replaced frame_end with length.
        params = {"length": n} if bpy.app.version >= (5,0,0) else {"frame_end": start+n}
        strip = strips.new_effect(label(name), "COLOR", 5, start, **params)
        strip.color = (1.,1.,1.) if t["type"] == "white" else (0.,0.,0.)
        strip.blend_type = "ALPHA_OVER"
        for frame in range(t["start"], t["end"]+1):
            if frame <= t["center"]:
                value = (frame-t["start"]) / max(1, t["center"]-t["start"])
            else:
                value = (t["end"]-frame) / max(1, t["end"]-t["center"])
            key(strip,"blend_alpha",frame,value)

    strips.new_sound("MASTER  音乐母带", source(p["master"]), 1, 1)
    boards = []
    notes = ["CUTLINE   /   "+p["title"], "歌曲起帧 "+str(p["origin"])+"   /   总场首帧 1", ""]
    for i,s in enumerate(p["shots"]):
        tag = label(s["code"]+"  "+s["name"])
        audio = strips.new_sound(label(s["code"]+"  分段音乐"), source(s["wav"]), 2, s["start"]+1)
        audio.mute = True
        shot = strips.new_image(tag,source(s["plate"]),3+(i%2),s["viewStart"]+1)
        length = s["viewEnd"]-s["viewStart"]
        if hasattr(shot, "duration"):
            shot.duration = length
        else:
            shot.frame_final_duration = length
        shot.blend_type = "ALPHA_OVER"
        boards.append(shot)
        marker(s["start"],s["code"]+"  ["+s["group"]["name"]+"]  "+s["name"] if s.get("group") else tag)
        notes.extend(["总场 "+str(s["start"]+1)+" 至 "+str(s["end"])+" 帧",s["brief"],""])
        for act in s["actions"]:
            marker(act["frame"],s["code"]+"  动作  "+act["text"])
        t = s["transition"]
        if not t:
            continue
        if t["applied"]:
            marker(t["start"],s["code"]+"  "+t["title"]+" 开始  "+t["note"])
            marker(t["end"]-1,s["code"]+"  "+t["title"]+" 结束")
        elif t["note"] or t["type"] != "cut":
            marker(s["end"]-1,s["code"]+"  "+t["title"]+"  "+t["note"])

    # Only animate the upper strip. The lower strip remains opaque throughout the overlap.
    for i,s in enumerate(p["shots"][:-1]):
        t = s["transition"]
        if not t or not t["applied"]:
            continue
        if t["type"] in ("black","white"):
            fade(t,s["code"]+"  "+t["title"])
            continue
        incoming_on_top = i % 2 == 0
        top = boards[i+1] if incoming_on_top else boards[i]
        for frame in range(t["start"],t["end"]+1):
            mix = (frame-t["start"]) / t["frames"]
            visible = mix if incoming_on_top else 1.0-mix
            if t["type"] == "dissolve":
                key(top,"blend_alpha",frame,visible)
            elif t["type"] == "wipe":
                field = "max_x" if incoming_on_top else "min_x"
                amount = min(p["width"]-1, round((1.0-visible)*p["width"]))
                key(top.crop,field,frame,amount)
                if visible == 0:
                    key(top,"blend_alpha",frame,0.)
                elif visible <= 1/t["frames"]+0.00001:
                    key(top,"blend_alpha",frame,1.)

    block = bpy.data.texts.new(label(sc.name+"  镜头记录"))
    block.write("\n".join(notes))
    sc.frame_set(1)
    if bpy.context.window:
        bpy.context.window.scene = sc
    print("CUTLINE 已创建场景", sc.name, "镜头数",len(boards))


if __name__ == "__main__":
    run()
`;
})();
