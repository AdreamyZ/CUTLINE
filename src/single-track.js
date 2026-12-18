// Silence is one ordinary, fixed-length soundtrack. 12 kHz represents a whole
// millisecond exactly. Convert to the common project rate before editing.
const QUIET_RATE=12000;
const isQuiet=(p=P)=>!!p&&(p.sequence?!p.sequence.clips.some(c=>c.at<(p.sequence.durationSamples??Infinity)):!!p.silentSamples);
const validQuietLength=n=>Number.isSafeInteger(n)&&n>0&&n*4<=SOUND_LIMIT;
const trackFrames=(b,rate)=>Math.ceil(b.length*rate/b.sampleRate);
// Older silent projects used an 8-bit PCM WAV. Verify it before converting.
function quietWavMatches(bytes,n){
 if(!validQuietLength(n)||bytes?.length!==44+n+(n%2))return false;
 const header=new DataView(bytes.buffer,bytes.byteOffset,44);
 if(header.getUint32(0)!==0x52494646||header.getUint32(8)!==0x57415645||header.getUint16(20,true)!==1||
    header.getUint16(22,true)!==1||header.getUint32(24,true)!==QUIET_RATE||header.getUint16(34,true)!==8||header.getUint32(40,true)!==n)return false;
 for(let i=44;i<n+44;i++)if(bytes[i]!==128)return false;
 return true
}
function parseQuiet(text){
 let s=text.trim().replaceAll('：',':').replace(/[，,]/g,'.').replace(/\s*(?:s|秒)$/i,'');
 if(!/^(?:\d+:){0,2}(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(s))return 0;
 const parts=s.split(':').map(Number);
 if(parts.slice(1).some(v=>v>=60))return 0;
 const seconds=parts.reduce((n,v)=>n*60+v,0);
 return Math.round(seconds*QUIET_RATE)
}
function quietClock(n){
 const ms=Math.round(n*1000/QUIET_RATE);
 return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+(ms%1000?'.'+String(ms%1000).padStart(3,'0').replace(/0+$/,''):'')
}
function minimumTrackFrames(p=P){
 let lastFrame=p.shots[p.shots.length-1].start;
 for(const m of p.actions)lastFrame=Math.max(lastFrame,m.frame);
 for(const c of p.story?.cards||[])if(c.anchor!=null)lastFrame=Math.max(lastFrame,c.anchor);
 const take=p.story?.take;
 if(take){
  lastFrame=Math.max(lastFrame,take.end-1,(take.limit||0)-1);
  for(const c of take.list)if(c.anchor!=null)lastFrame=Math.max(lastFrame,c.anchor)
 }
 return lastFrame+1
}
function showTrackTools(){
 const quiet=isQuiet();
 const badge=$('#song .album'),symbol=quiet?'VolumeX':'AudioLines';
 if(badge.dataset.i!==symbol){badge.dataset.i=symbol;badge.innerHTML=icon(symbol)}
 $('#modeSel').hidden=$('#recTools').hidden=quiet;
 $('#soundCount').hidden=soundClips().length<2;
 $('#soundCount').textContent=soundClips().length+' 段';
 $('#song').classList.toggle('multiple',soundClips().length>1);
 $('#song').title=P.title+(quiet?' · 静音轨':' · '+soundClips().length+' 段音频')+' · 项目设置';
 $('#song').setAttribute('aria-label',$('#song').title);
 $('#artist').hidden=quiet||soundClips().length>1
}

function quietDialog(){
 if(busy||activeDrag)return;
 const name=uniqueProjectName('未命名分镜'),rate=30,minSamples=Math.ceil(QUIET_RATE/rate);
 dialog('新建静音工程',`<div id="quietForm">
  <label>工程名称<input id="quietName" maxlength="80" value="${esc(name)}" autocomplete="off"></label>
  <label>项目时长<input id="quietInput" type="text" aria-describedby="quietHint" autocomplete="off" maxlength="24" placeholder="例如 90 或 01:30"></label>
  <div id="quietHint" role="status"></div>
  <div class="quietNote">${icon('VolumeX',17)}<span>按 C 切镜，拖末镜右边缘调整时长。随时可以添加音频。</span></div>
 </div>`,`<button class="outline" id="quietCancel">取消</button><button class="primary" id="quietApply">创建工程</button>`);
 const field=$('#quietInput'),hint=$('#quietHint'),apply=$('#quietApply');
 function value(){
  const n=parseQuiet(field.value);
  const cap=Math.ceil(n*rate/QUIET_RATE),empty=!field.value.trim();
  const valid=validQuietLength(n)&&n>=minSamples;
  const message=!n?'请输入秒数或分:秒，最多三位小数。':!validQuietLength(n)?'时长超出可用范围。':'时长至少为一帧。';
  field.setAttribute('aria-invalid',!empty&&!valid);
  hint.classList.toggle('warn',!empty&&!valid);
  hint.textContent=empty?'可用秒数或分:秒，精确到毫秒。':valid?'总时长 '+quietClock(n)+'　·　'+rate+' FPS　·　'+cap+' 帧':message;
  apply.disabled=!valid;
  return valid?n:0
 }
 field.oninput=value;value();
 on('#quietCancel',()=>dlg.close());
 $('#quietForm').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply.click()}};
 on('#quietApply',()=>{
  const n=value();if(!n)return;
  const project=createProject(uniqueProjectName($('#quietName').value.trim()||name),'');
  project.sequence={...newSequence(),silenceEnd:n*(SOUND_RATE/QUIET_RATE)};
  dlg.close();
  projectTask('创建静音轨…',()=>activateRecord(newRecord(project,{modified:true}),{
   project,media:{},audio:null,ui:{zoomSec:n/QUIET_RATE}
  }))
 });
 field.focus();field.select()
}
