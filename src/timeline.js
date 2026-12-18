const tracks=$('#tracks'),axis=$('#axis'),strip=$('#strip'),overview=$('#overview');
const boundOffset=x=>clamp(x,0,Math.max(0,buffer.duration-zoomSec)), fraction=t=>(t-offset)/zoomSec, pct=t=>(fraction(t)*100)+'%', atClient=x=>offset+clamp((x-tracks.getBoundingClientRect().left)/tracks.clientWidth,0,1)*zoomSec;
const filtered=()=>analysis.candidates.filter(c=>!P.ignored.includes(c.time)&&!shots().some(s=>Math.abs(ftime(s.start)-c.time)<.23)&&!P.actions.some(a=>Math.abs(ftime(a.frame)-c.time)<.18));
function candidates(){
 let spacing=[5,2.65,1.05][density],arr=[];
 for(let c of filtered().sort((a,b)=>b.score-a.score)){if(arr.every(e=>Math.abs(e.time-c.time)>=spacing))arr.push(c)}
 return arr.sort((a,b)=>a.time-b.time)
}
function sizeCanvas(el){
 const w=el.clientWidth,h=el.clientHeight,d=Math.min(window.devicePixelRatio||1,2);
 // The browser rounds each edge independently. Matching that grid avoids a resampled 1 px waveform.
 const rect=el.getBoundingClientRect();
 const pw=Math.max(1,Math.round(rect.right*d)-Math.round(rect.left*d));
 const ph=Math.max(1,Math.round(rect.bottom*d)-Math.round(rect.top*d));
 if(el.width!==pw)el.width=pw;if(el.height!==ph)el.height=ph;
 const c=el.getContext('2d');
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,pw,ph);
 c.scale(pw/(w||1),ph/(h||1));
 return {w,h,c}
}
function moveHead(){
 if(labelFrame!==null&&frame!==labelFrame)hidePointLabel();
 const x=fraction(sec()),margin=.50001/fps()/zoomSec;$('#head').style.left=clamp(x*100,0,100)+'%';$('#head').style.visibility=x>=-margin&&x<=1+margin?'visible':'hidden';
 $('#head i').style.left=x<.005?'0':x>.995?'-12px':'-6px';$('#overview b').style.left=100*sec()/buffer.duration+'%';
}
function bars(c,w,top,h,t0,dt,small=false){
 // Single-sided peak envelope. All samples still contribute to the visible peak.
 const {peakRate,peaks}=analysis;
 if(!peaks.length){
  c.fillStyle=small?'#a1acb5':'#a2afb9';
  c.fillRect(0,top+Math.floor(h*.63),w,1);return
 }
 const stride=small?2:clamp(Math.round(w/dt/24),2,4),ink=small?1:stride===2?1:stride===3?1.45:2;
 const {a:sx,d:sy}=c.getTransform(),width=Math.max(1,Math.round(ink*sx))/sx;
 const base=Math.round((top+h-1)*sy)/sy,scale=peakRate*dt/w,start=t0*peakRate;
 const from=small?-1:fraction(ftime(shot().start))*w,to=small?-1:fraction(ftime(endAt(index)))*w;
 let prev='';
 for(let x=0;x<w;x+=stride){
  const a=Math.floor(start+x*scale),b=Math.min(peaks.length,Math.max(a+1,Math.ceil(start+Math.min(w,x+stride)*scale)));
  let peak=0;for(let i=a;i<b;i++)peak=Math.max(peak,peaks[i]);
  const color=small?'#8b98a3':x>=from&&x<to?'#2c3e4c':'#687986';
  if(prev!==color){c.fillStyle=color;prev=color}
  const amp=Math.max(1,Math.round(Math.pow(peak,1.13)*Math.max(1,h-3)));
  const v=Math.round(amp*sy)/sy;c.fillRect(Math.round(x*sx)/sx,base-v,width,v)
 }
}
function spectrum(c,w,y,h){
 let {bands,specRate,spec}=analysis;const im=c.createImageData(w,bands);
 for(let x=0;x<w;x++)for(let j=0;j<bands;j++){
 let a=Math.floor((offset+zoomSec*x/w)*specRate),val=spec[a*bands+j]/255||0,k=((bands-j-1)*w+x)*4;
 im.data[k]=48+200*Math.pow(val,1.8);im.data[k+1]=60+159*Math.pow(val,2);im.data[k+2]=72+2*val;im.data[k+3]=255}
 let tmp=document.createElement('canvas');tmp.width=w;tmp.height=bands;tmp.getContext('2d').putImageData(im,0,0);
 c.drawImage(tmp,0,y,w,h)
}
function visibleCues(){
 if(!suggest)return [];
 const list=[],w=tracks.clientWidth;
 let prev=-20;
 for(const cue of candidates()){
  const f=frameAt(cue.time),time=ftime(f),x=w*fraction(time);
  if(x<0||x>w)continue;
  if(x-prev<18){if(f!==frame)continue;list.pop()}
  list.push({cue,f,time});prev=x
 }
 return list
}
function renderWave(visible=visibleCues()){
 const mini=compactReview(),layout=mini?{}:laneLayout();
 const {w,h,c}=sizeCanvas($('#waveform'));
 const rest=Math.max(0,h-rulerH),wh=layout.showSpec?rest-clamp(Math.floor(rest*.35),30,Math.max(34,rest-layout.count*47)):rest;
 c.fillStyle=mini?'#f7f9fa':'#f3f6f8';c.fillRect(0,rulerH,w,rest);
 const d=[.05,.1,.2,.5,1,2,3,5,10,15,20,30,60,120,300,600].find(z=>w*z/zoomSec>=90)||900;
 c.font='12px Consolas,monospace';c.textBaseline='top';
 for(let k=Math.ceil(offset*5/d);k*d/5<=offset+zoomSec;k++){
  const t=k*d/5,px=Math.round(w*fraction(t)),big=k%5===0;
  c.fillStyle=big?'#9aaab5':'#b8cad6';c.fillRect(px,big?18:23,1,big?10:5);
  if(big){
   const label=stamp(t).slice(0,d<1?8:5);
   c.fillStyle='#4a6071';c.fillText(label,px<16?px+1:Math.min(px-15,w-c.measureText(label).width-3),1);
   if(mini)continue;
   c.fillStyle='#12171d0e';c.fillRect(px,rulerH,1,rest)
  }
 }
 c.fillStyle='#d8dcdf';c.fillRect(0,rulerH-1,w,1);
 if(mini){
  const band=strip.clientHeight;
  bars(c,w,rulerH+band+6,Math.max(4,rest-band-10),offset,zoomSec,true);
  visibleRecommendations=[];return
 }
  if(isQuiet())bars(c,w,rulerH,wh,offset,zoomSec);
 renderAudioLane(layout,wh);
 if(layout.showSpec)spectrum(c,w,rulerH+wh,rest-wh);
 c.fillStyle='#ccd1d5';c.fillRect(0,h-1,w,1);
 visibleRecommendations=visible.map(v=>v.f);
 let text='';
 for(const {cue,time,f} of visible){
  const label='推荐切点　'+stamp(time)+'　'+cue.reason;
  text+=`<button class="cue rec" style="left:${pct(time)}" title="${esc(label)}" aria-label="${esc(label)}" data-frame="${f}" data-rec="${cue.time}"><i></i></button>`
 }
 P.actions.forEach((a,i)=>{
  const t=ftime(a.frame);if(fraction(t)<0||fraction(t)>1)return;
  const label='动作　'+stamp(t)+'　'+a.text;
  text+=`<button class="cue action ${chosenAct===a?'sel':''}" data-act="${i}" style="left:${pct(t)}" title="${esc(label)}" aria-label="${esc(label)}"></button>`
 });
 if($('#cues')._markup===text)return;
 $('#cues')._markup=text;
 $('#cues').innerHTML=text;
 $$('[data-rec]').forEach(el=>el.onpointerdown=e=>{e.stopPropagation();recPop(el,+el.dataset.rec)});
 $$('[data-act]').forEach(el=>el.onpointerdown=e=>{e.stopPropagation();editAction(P.actions[+el.dataset.act])})
}
// Reuse visible image nodes while panning. Rebuilding data URLs on every drag frame is costly.
const clipSources=new WeakMap();
function refreshClipLabel(s){
 if(view!=='work'||!s)return;
 const i=shots().indexOf(s),el=strip.querySelector('[data-shot="'+i+'"]');
 if(!el)return;
 const src=clipSources.get(el),empty=!src&&!hasPicture(s);
 const text=el.querySelector('.txt'),title=el.querySelector('.filmMeta strong'),w=el.clientWidth,slim=compactReview();
 el.classList.toggle('empty',empty);el.classList.toggle('typeClip',!src&&!empty);
 title.textContent=s.name||(!src&&bodyText(s).slice(0,28))||'';
 title.hidden=slim?w<98:!s.name||w<134||!src;
 text.hidden=slim||!!src||w<(empty?76:62);
 text.textContent=empty?(s.name||'待编排'):bodyText(s).slice(0,15)
}
function renderStrip(){
 const live=new Map([...strip.children].map(el=>[+el.dataset.shot,el]));
 let cuts='',w=tracks.clientWidth;
 const slim=compactReview(),joining=tab==='trans'&&shots()[joinIndex()+1],activeJoin=joining?joinIndex():-1;
 shots().forEach((s,i)=>{
  const a=fraction(ftime(s.start)),b=fraction(displayEnd(i));if(a>=1||b<=0)return;
  const left=Math.max(0,a),len=Math.min(b,1)-left,pixels=len*w,src=srcImg(s);
  const empty=!src&&!hasPicture(s),label=empty?(s.name||'待编排'):bodyText(s).slice(0,15);
  let el=live.get(i);
  if(!el){
   el=document.createElement('div');el.dataset.shot=el.dataset.i=i;
   el.innerHTML='<div class="plate"><div class="txt"></div><b class="id">'+code(i)+'</b><div class="filmMeta"><strong></strong><span class="len"></span></div></div>';strip.append(el)
  }
  live.delete(i);
  el.className='clip'+(index===i?' current':'')+(empty?' empty':src?' imageClip':' typeClip')+(picked.has(i)?' picked':'')+(pixels<74?' tiny':'')+(i%2?' evenShot':'');
  el.style.setProperty('--g',Math.min(3,pixels*.075)+'px');
  el.style.setProperty('--rad',Math.min(10,pixels*.22)+'px');
  el.style.left=left*100+'%';el.style.width=len*100+'%';
  el.title=code(i)+' '+s.name+' · '+stamp(ftime(s.start))+' - '+stamp(displayEnd(i))+(s.group?'　/　'+s.group.name:'')+'　·　Shift 连选 / Ctrl 多选';
  if(clipSources.get(el)!==src){
   el.querySelector('img')?.remove();
   if(src){const im=document.createElement('img');im.draggable=false;im.src=src;el.querySelector('.plate').prepend(im)}
   clipSources.set(el,src)
  }
  const txt=el.querySelector('.txt'),length=el.querySelector('.len');
  const title=el.querySelector('.filmMeta strong');
  txt.hidden=slim||!!src||pixels<(empty?76:62);el.querySelector('.id').hidden=pixels<42+Math.max(0,code(i).length-3)*7;length.hidden=pixels<85;
  if(slim)length.hidden=pixels<148;
  const cardTitle=s.name||(!src&&bodyText(s).slice(0,28))||'';
  title.hidden=slim?pixels<98:!s.name||pixels<134||!src;
  if(!title.hidden&&title.textContent!==cardTitle)title.textContent=cardTitle;
  if(!txt.hidden&&txt.textContent!==label)txt.textContent=label;
  if(!length.hidden){
   const value=(displayEnd(i)-ftime(s.start)).toFixed(2)+' s';
   if(length.textContent!==value)length.textContent=value
  }
  el.classList.toggle('atEnd',i===shots().length-1&&b<=1.00001);
  if(!slim&&i&&a>=0&&a<1){
   const t=shots()[i-1].transition.type;
   const shorter=Math.min(curDur(i),curDur(i-1))*w/zoomSec;
   const active=activeJoin===i-1,review=!!shots()[i-1].transition.reviewSource;
   const hint=code(i-1)+' → '+code(i)+' · '+transitions[t]+' · '+(review?'说明待复核 · ':'')+'点击设计转场，左右拖动调整切点';
   cuts+=`<div class="bound ${chosenCut===i?'selected':''} ${active?'atJoin':''} ${shorter<28?'dense':shorter<70?'compact':''}" data-cut="${i}" style="left:${a*100}%;--hit:${clamp(shorter*.30,3,11)}px" title="拖动调切点 · 选中后用方向键微调，Delete 合并">${shorter>48||active?`<button class="joint ${t==='cut'?'':'active'} ${review?'checkNote':''}" aria-pressed="${active}" title="${hint}" aria-label="${hint}">${icon(t==='cut'?'Plus':'ArrowLeftRight')}</button>`:''}</div>`
  }
 });
 for(const el of live.values())el.remove();
 if(activeJoin>=0&&!slim&&effective(activeJoin)>0){
  const n=effective(activeJoin),f=endAt(activeJoin)-Math.floor(n/2);
  const a=Math.max(0,fraction(ftime(f))),b=Math.min(1,fraction(ftime(f+n)));
  if(b>a)cuts+=`<div id="transitionSpan" aria-hidden="true" style="left:${a*100}%;width:${(b-a)*100}%"></div>`
 }
 $('#edges').innerHTML=cuts
}
let overviewCache=null;
function renderTimeline(visible){
 if(!analysis||view==='board')return;
 showTrackTools();
 const rows=groups();
 const grouped=!compactReview()&&!!rows.length;
 if(tracks.classList.contains('grouped')!==grouped){tracks.classList.toggle('grouped',grouped);fitPanes()}
 renderWave(visible);renderStrip();renderGroups(grouped?rows:[]);renderProjectEnd();moveHead();
 const trackNames=$('#trackNames');
 trackNames.style.setProperty('--film-h',strip.offsetHeight+'px');
 trackNames.style.setProperty('--names-h',$('#groupLane').offsetHeight+'px');
 trackNames.classList.toggle('hasGroups',grouped);
 const mode=$('#modeButton');
 if(mode.dataset.spec!==String(spectral)){
  mode.dataset.spec=String(spectral);
  mode.innerHTML=icon(spectral?'ChartNoAxesColumn':'AudioWaveform')+(spectral?'频谱':'波形')+icon('ChevronDown',14)
 }
 updateToolHint();
 const mini=$('#mini'),dims=[mini.clientWidth,mini.clientHeight,devicePixelRatio].join('/');
 if(!compactReview()&&(overviewCache?.analysis!==analysis||overviewCache.dims!==dims)){
  const {w,h,c}=sizeCanvas(mini);bars(c,w,0,h,0,buffer.duration,true);
  overviewCache={analysis,dims}
 }
 let r=$('#window');r.style.left=offset/buffer.duration*100+'%';r.style.width=zoomSec/buffer.duration*100+'%';
 $('#zoom').value=1000*Math.log(buffer.duration/zoomSec)/Math.max(.001,Math.log(buffer.duration/minZoom()));
 $('#zoom').style.setProperty('--zoom-fill',(+$('#zoom').value/10)+'%');
 $('#spec').classList.toggle('active',spectral);$('#wave').classList.toggle('active',!spectral);$('#snap').classList.toggle('on',snap);$('#suggest').classList.toggle('active',suggest);
 $('#snap').setAttribute('aria-pressed',snap);$('#suggest').setAttribute('aria-pressed',suggest);
  $('#stats').innerHTML=`<i class="dot"></i>${rows.length?rows.length+' 组 · ':''}${shots().length} 镜${P.actions.length?' · '+P.actions.length+' 动作':''} · ${isQuiet()?'静音轨':analysis.bpm?analysis.bpm+' BPM':'自由节奏'}`;
 showProjectFormat();
 drawRegion()
}
function drawRegion(){
 $('#region').textContent=rangeIn===null&&rangeOut===null?'设置选段   I / O':(rangeIn===null?'入点':stamp(ftime(rangeIn)))+' - '+(rangeOut===null?'出点':stamp(ftime(rangeOut)));
 let s=$('#selection');s.style.display=rangeIn===null&&rangeOut===null?'none':'block';s.style.left=pct(ftime(rangeIn??0));s.style.width=((rangeOut??last())-(rangeIn??0))/fps()/zoomSec*100+'%';
}
function snapped(f,off){
 if(!snap||off)return f;
 let tol=Math.min(.13,7*zoomSec/tracks.clientWidth),nearest=f;for(let t of [...analysis.beats,...(suggest?analysis.candidates.map(c=>c.time):[])]){let dist=Math.abs(t-ftime(f));if(dist<tol){tol=dist;nearest=frameAt(t)}}return nearest
}
function splitAt(f=frame,save=true){
 let k=at(f);if(f<=shots()[k].start||f>=endAt(k)){if(save)toast('这里已有切点，请移动播放头');return false}
 if(save)record();audioSelection=null;if(soundRange)hideAudioRange();clearPicks();let a=shots()[k];delete a.audioTail;delete a.openEnd;let b=blank(f);if(a.group)b.group=a.group;b.transition=a.transition;a.transition=freshTr();
 shots().splice(k+1,0,b);chosenCut=k+1;chosenAct=null;
 checkJoin(k+1);
 if(save){tab='shot';if(looping)stopLoop();frame=f;inspectStill=b;resetCanvasUI();changed()}
 return true
}
function merge(i,confirmed=false){
 audioSelection=null;hideAudioRange();
 if(!i||!shots()[i])return toast('请先选择一个切点');
 const left=shots()[i-1].group,right=shots()[i].group;
 if(!confirmed&&left&&right&&left.id!==right.id)return confirmAction('合并不同组的镜头？','合并的镜头将归入左侧「'+left.name+'」，其余镜头保留原组。','合并',()=>merge(i,true));
 pause();stopLoop();clearPicks();record();let b=shots().splice(i,1)[0],a=shots()[i-1];
 if(!hasPicture(a)&&!a.art?.layers.length&&!a.desc&&!a.name){Object.assign(a,{...b,start:a.start,id:a.id})}
 else{mergeArt(a,b);a.desc=[...new Set([a.desc,b.desc].filter(Boolean))].join('\n');a.transition=b.transition}
 if(left||right)a.group=left||right;
 checkShotGuidance(a);
 chosenCut=chosenAct=null;tab='shot';changed();toast('已合并镜头，Ctrl + Z 可撤销')
}
function removeSelected(ripple=false){
 if(soundRange&&!$('#audioRangeBar').hidden)return editRange(ripple===true?'join':'gap');
 if(ripple===true&&!selectedAudio())return toast('请先选择需要移除的音频片段');
 if(selectedAudio())return removeSound(selectedAudio(),ripple===true);
 if(picked.size)return toast('按 Esc 退出多选，再选择需要合并的切点');if(chosenAct&&P.actions.includes(chosenAct)){record();P.actions=P.actions.filter(a=>a!==chosenAct);chosenAct=null;changed()}else merge(chosenCut||index)}
function shiftCut(i,f){
 let s=shots()[i];if(!i||!s)return;
 s.start=clamp(f,shots()[i-1].start+1,endAt(i)-1);if(isPadding(s))P.sequence.pictureEnd=s.start;frame=s.start;index=i;changed()
}
function step(n){
 pause();if(chosenCut&&shots()[chosenCut]&&tab==='shot'&&frame===shots()[chosenCut].start){record();shiftCut(chosenCut,frame+n);position(frame,true)}else{chosenCut=null;seek(frame+n)}
}
function addMark(f=frame,ask=false){
 audioSelection=null;hideAudioRange();clearPicks();
 let a=P.actions.find(a=>a.frame===f);if(!a){record();a={frame:f,text:'动作 '+pad(P.actions.length+1)};P.actions.push(a)}
 chosenAct=a;chosenCut=null;changed(false);if(ask||!playing)editAction(a);else toast('已记录动作　'+stamp(ftime(f)))
}
function editAction(a){
 clearPicks();pause();chosenAct=a;chosenCut=null;seek(a.frame);renderTimeline();
 let r=tracks.getBoundingClientRect();pop({left:r.left+fraction(ftime(a.frame))*r.width-110,top:r.top+axis.clientHeight-16,bottom:r.top+axis.clientHeight},`<div class="popinner"><b>镜内动作　${stamp(ftime(a.frame))}</b><input id="markText" maxlength="150" value="${esc(a.text)}"><div class="row"><button class="outline" id="removeAct">删除动作</button><span class="space"></span><button class="primary" id="saveAct">完成</button></div></div>`,true);
 bindText('#markText',a,'text');$('#markText').select();$('#markText').onkeydown=e=>{if(e.key==='Enter'){closePop();renderTimeline()}};
 on('#saveAct',()=>{closePop();renderTimeline()});on('#removeAct',()=>{closePop();removeSelected()})
}
function recPop(el,t){
 clearPicks();let r=el.getBoundingClientRect();pause();stopLoop();chosenCut=chosenAct=null;seek(frameAt(t));renderTimeline();
 let cf=analysis.candidates.find(x=>x.time===t);pop(r,`<div class="popinner"><div class="row">${icon('Sparkles')}<b>建议切点　${stamp(ftime(frameAt(t)))}</b><div class="space"></div><button class="icon" id="recPlay" title="试听前后各两秒">${icon('Play')}</button></div><p>${esc(cf.reason)}</p><div class="row"><button id="accept" class="primary">切镜</button><button id="action" class="outline">标动作</button><button id="ignore">忽略</button></div></div>`,true);
 let f=frameAt(t);on('#recPlay',()=>{if(looping){pause();stopLoop();seek(f)}else loop(Math.max(0,f-Math.round(2*fps())),Math.min(last(),f+Math.round(2*fps())));$('#recPlay').innerHTML=icon(looping?'Pause':'Play')});
 function reset(){pause();stopLoop();seek(f);closePop()}
 on('#accept',()=>{reset();splitAt(f)});on('#action',()=>{reset();addMark(f,true)});on('#ignore',()=>{reset();record();P.ignored.push(t);changed(false)})
}
function suggestMenu(){
 let cs=candidates();pop($('#suggest'),`<div class="popinner"><div class="row"><b>推荐切点</b><span class="space"></span><label><input id="vis" type="checkbox" ${suggest?'checked':''}>显示建议 <kbd>R</kbd></label></div>
 <div class="seg">${['舒展','均衡','紧凑'].map((t,i)=>`<button class="${i===density?'active':''}" data-den="${i}">${t}</button>`).join('')}</div>
 <p>带菱形的标记是推荐点。按 Shift + ↑ / ↓ 跳到相邻推荐点，点击标记可试听、切镜或标动作。${P.ignored.length?'已忽略 '+P.ignored.length+' 处。':''}</p>
 <button id="mass" class="dark">为${multipleRange()?'选段':'全曲'}补充切点</button>
 <button id="recover" class="outline" ${P.ignored.length?'':'disabled'}>恢复被忽略的建议</button></div>`,true);
 $('#vis').onchange=e=>toggleRecommendations(e.target.checked);
 $$('[data-den]').forEach(b=>b.onclick=()=>{density=+b.dataset.den;suggest=true;renderTimeline();suggestMenu()});
 on('#recover',()=>{record();P.ignored=[];changed(false);suggestMenu()});
 on('#mass',()=>{
 let interval=[3.7,1.75,.8][density],a=multipleRange()?rangeIn:0,b=multipleRange()?rangeOut:last();
 let fs=cs.map(v=>frameAt(v.time)).filter(f=>f>a&&f<b&&Math.min(f-shots()[at(f)].start,endAt(at(f))-f)>=interval*fps());
 if(!fs.length){closePop();return toast('当前范围没有符合镜长的建议')}
 confirmAction('补充 '+fs.length+' 个切点？','保留现有切点和左侧镜头内容，新分出的镜头将留空。可以一次撤销整批操作。','应用建议',()=>{record();fs.forEach(f=>splitAt(f,false));chosenCut=null;changed()})
 })
}
function minZoom(){return Math.min(.75,buffer.duration)}
function zoomTo(z,x=.5){let old=offset+zoomSec*x;zoomSec=clamp(z,minZoom(),buffer.duration);offset=boundOffset(old-zoomSec*x);renderTimeline()}
function zoomPlay(z){let x=fraction(sec());zoomTo(z,x<0||x>=1?.5:x)}
$('#zoom').oninput=e=>zoomPlay(buffer.duration*(minZoom()/buffer.duration)**(+e.target.value/1000));
on('#minus',()=>zoomPlay(zoomSec*1.5));on('#plus',()=>zoomPlay(zoomSec/1.5));
on('#fit',()=>{if(zoomSec>=buffer.duration-.005){zoomSec=Math.min(36.75,buffer.duration);offset=boundOffset(sec()-zoomSec*.28);renderTimeline()}else zoomTo(buffer.duration)});
on('#snap',()=>{snap=!snap;renderTimeline()});on('#wave',()=>{spectral=false;renderTimeline()});on('#spec',()=>{spectral=true;renderTimeline()});
on('#modeButton',()=>{
 const btn=$('#modeButton');
 menu(btn,[[!spectral?'Check':'AudioWaveform','波形',()=>$('#wave').click()],[spectral?'Check':'ChartNoAxesColumn','波形与频谱',()=>$('#spec').click()]],true);
 btn.setAttribute('aria-expanded','true');popExit=()=>btn.setAttribute('aria-expanded','false')
});
$('#edges').addEventListener('click',e=>{
 if(e.detail===0&&e.target.closest('.joint'))openJoin(+e.target.closest('[data-cut]').dataset.cut-1)
});
on('#cut',()=>splitAt());on('#delete',removeSelected);on('#mark',()=>addMark());on('#suggest',suggestMenu);
function setRegion(k){if(k===0){rangeIn=frame;if(rangeOut!==null&&rangeIn>=rangeOut)rangeOut=null}
 else if(k===1){rangeOut=frame===last()-1?last():Math.max(1,frame);if(rangeIn===null||rangeIn>=rangeOut)rangeIn=0}
 else if(k===2){rangeIn=shot().start;rangeOut=endAt(index)}else{rangeIn=rangeOut=null}
 stopLoop();if(k===1||k===2)revealAudioRegion();else hideAudioRange();renderTimeline()}
on('#region',()=>menu($('#region'),[['ArrowRight','设为入点',()=>setRegion(0),'I'],['ArrowLeftRight','设为出点',()=>setRegion(1),'O'],['Frame','选中当前镜头',()=>setRegion(2)],['X','清除选段',()=>setRegion(-1)]],true));
function drag(e,mv,done){
 if(activeDrag)return;
 activeDrag=true;e.preventDefault();
 const host=e.currentTarget,pointer=e.pointerId;
 if(document.activeElement?.matches('input,textarea,select,[contenteditable]'))document.activeElement.blur();
 const move=ev=>{if(ev.pointerId===pointer)mv(ev)};
 const up=ev=>{
  if(ev.pointerId!==undefined&&ev.pointerId!==pointer)return;
  activeDrag=false;
  window.removeEventListener('pointermove',move);
  window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);
  window.removeEventListener('blur',up);host.removeEventListener('lostpointercapture',up);
  if(host.hasPointerCapture?.(pointer))host.releasePointerCapture(pointer);
  done?.(ev);
  if(dirty&&current)persist()
 };
 window.addEventListener('pointermove',move);
 window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
 window.addEventListener('blur',up);host.addEventListener('lostpointercapture',up);
 try{host.setPointerCapture(pointer)}catch{}
}
// Scroll continuously while a real drag is held at either edge, even without additional mouse events.
function edgeDrag(e,update,done,extent=null,maxDrift=null,threshold=2){
 const origin=e.clientX;
 let point=e,moved=false,raf=0,prev=0;
 const drift=()=>{
  const r=tracks.getBoundingClientRect(),zone=Math.min(52,Math.max(26,r.width*.033));
  const left=clamp((r.left+zone-point.clientX)/zone,0,1),right=clamp((point.clientX-r.right+zone)/zone,0,1);
  return (right*right-left*left)*(maxDrift??zoomSec*.68)
 };
 function tick(time){
  raf=0;const delta=drift(),dt=clamp((time-prev)/1000,0,.05);
  prev=time;
  if(!delta||!activeDrag)return;
  const limit=Math.max(0,(extent?extent(point):buffer.duration)-zoomSec);
  const next=clamp(offset+delta*dt,0,limit);
  if(next!==offset){offset=next;update(point,true)}
  if(delta<0?offset>0:offset<limit)raf=requestAnimationFrame(tick)
 }
 drag(e,m=>{
  if(!moved&&Math.abs(m.clientX-origin)<threshold)return;
  point=m;moved=true;update(m,false);
  if(!raf&&drift()){prev=performance.now();raf=requestAnimationFrame(tick)}
 },ev=>{
  cancelAnimationFrame(raf);done?.(ev)
 })
}
let visibleRecommendations=[];
function headTarget(x,off,recFrames=visibleRecommendations){
 hidePointLabel();
 const t=atClient(x),f=frameAt(t);
 let hit=f,label='',dist=9.01;
 if(snap&&!off){
  const check=(k,title)=>{
   let pos=ftime(k),pixels=Math.abs(t-pos)*tracks.clientWidth/zoomSec;
   if(pos>=offset-1e-7&&pos<=offset+zoomSec+1e-7&&pixels<dist){hit=k;label=title;dist=pixels}
  };
  const i=at(f);
  check(shots()[i].start,code(i)+' 起点');
  if(shots()[i+1])check(shots()[i+1].start,code(i+1)+' 起点');
  else check(last()-1,'工程末帧');
  for(const c of soundClips()){
   check(frameAt(sampleSeconds(c.at)),'音频起点');
   check(frameAt(sampleSeconds(clipEnd(c))),'音频终点')
  }
  if(suggest)for(const k of recFrames)check(k,'推荐切点')
 }
 const head=$('#head'),badge=$('#head span');
 head.classList.toggle('stuck',!!label);badge.hidden=!label;badge.textContent=label;
 if(label)badge.classList.toggle('left',fraction(ftime(hit))>.84)
 return hit
}
function toggleRecommendations(enabled=!suggest){
 if(isQuiet())return toast('静音轨没有节拍建议，可以直接按 C 切镜');
 hidePointLabel();
 suggest=enabled;
 if($('#vis'))$('#vis').checked=suggest;
 renderTimeline()
}
// Navigation uses the whole song and the same filtered, frame-aligned points as the ruler.
let pointLabelTimer=0,labelFrame=null;
function hidePointLabel(){
 if(labelFrame===null)return;
 clearTimeout(pointLabelTimer);labelFrame=null;
 $('#head span').hidden=true
}
function showPointLabel(name){
 hidePointLabel();
 const badge=$('#head span');
 badge.textContent=name+'  '+stamp(sec());
 badge.classList.toggle('left',fraction(sec())>.78);badge.hidden=false;
 labelFrame=frame;pointLabelTimer=setTimeout(hidePointLabel,1450)
}
function jumpPoint(direction,kind='cut'){
 if(kind==='rec'&&isQuiet())return toast('静音轨没有推荐切点，用 ↑ ↓ 跳转已切点');
 if(!analysis||view==='board'||busy||activeDrag)return;
 closePop();
 let target=null,isRec=false;
 const consider=(f,rec)=>{
  if((f-frame)*direction<=0)return;
  if(target===null||(f-target)*direction<0){target=f;isRec=rec}
 };
 if(kind!=='rec')for(const s of shots())consider(s.start,false);
 if(kind==='rec'||kind==='both'&&suggest)for(const v of candidates())consider(frameAt(v.time),true);
 if(target===null){
  const what=kind==='rec'?'推荐切点':kind==='cut'||!suggest?'已切点':'切点';
  return toast((direction>0?'后面':'前面')+'没有更多'+what)
 }
 if(isRec)suggest=true;
 clearPicks();stopLoop();tab='shot';chosenAct=chosenCut=null;
 const relative=fraction(ftime(target));
 if(relative<.04||relative>.96)offset=boundOffset(ftime(target)-zoomSec*(direction>0?.32:.68));
 seek(target,false);renderProps();renderTimeline();
 if(!playing)showPointLabel(isRec?'推荐切点':code(index)+' 起点')
}
on('#prevRec',()=>jumpPoint(-1,'rec'));on('#nextRec',()=>jumpPoint(1,'rec'));
let scrubSource,scrubLast=0;
function scrub(f){
 if(!volume||!soundClips().some(soundAudible)||performance.now()-scrubLast<55)return;scrubLast=performance.now();
 audioOutput();if(scrubSource)try{scrubSource.stop()}catch{}
 let g=ctx.createGain();g.connect(ctx.destination);g.gain.setValueAtTime(.01,ctx.currentTime);g.gain.linearRampToValueAtTime(.48,ctx.currentTime+.006);g.gain.linearRampToValueAtTime(0,ctx.currentTime+.08);
 scrubSource=ctx.createBufferSource();scrubSource.buffer=sequencePCM(samplesAt(f),samplesAt(f)+samplesFromTime(.083));scrubSource.connect(g);scrubSource.start()
}
$('#timeline').addEventListener('wheel',e=>{
 if(busy||!analysis||view==='board')return;
 e.preventDefault();if(activeDrag)return;
 closePop();
 if(e.altKey&&!e.ctrlKey&&!e.metaKey&&e.target.closest('#audioLane.overflow')){audioLane.scrollTop+=e.deltaY;return}
 const r=tracks.getBoundingClientRect(),unit=e.deltaMode===1?18:e.deltaMode===2?r.width*.75:1;
 const dx=e.deltaX*unit,dy=e.deltaY*unit;
 if(e.ctrlKey||e.metaKey){
  zoomTo(zoomSec*Math.exp(clamp(dy||dx,-180,180)*.002),clamp((e.clientX-r.left)/r.width,0,1))
 }else{
  const next=boundOffset(offset+(Math.abs(dx)>Math.abs(dy)?dx:dy)*zoomSec/r.width);
  if(offset!==next){offset=next;renderTimeline()}
 }
},{passive:false});
function grabCut(e,cut){
  clearPicks();audioSelection=null;hideAudioRange();
  const k=+cut.dataset.cut,joint=!!e.target.closest('.joint');
  const delta=joint?ftime(shots()[k].start)-atClient(e.clientX):0;
  const selectCut=()=>{
   pause();stopLoop();tab='shot';chosenCut=k;chosenAct=null;seek(shots()[k].start,false);renderProps();renderTimeline()
  };
  if(!joint)selectCut();else pause();
  let moved=false;
  return edgeDrag(e,m=>{
   if(!moved){if(joint)selectCut();record();moved=true}
   const target=snapped(frameAt(atClient(m.clientX)+delta),m.altKey);
   if(target!==shots()[k].start)shiftCut(k,target)
  },ev=>{
   if(joint&&!moved&&ev.type==='pointerup')showTrans(k-1)
  },null,null,joint?5:2)
}
tracks.onpointerdown=e=>{
 if(e.button===2||activeDrag||busy||!analysis)return;
 const tx=e.clientX,t=atClient(tx),o=offset,cut=e.target.closest('.bound'),clip=e.target.closest('.clip'),bar=e.target.closest('.groupBar');
 if((e.shiftKey||e.ctrlKey||e.metaKey)&&e.button===0&&(clip||cut&&e.clientY>=strip.getBoundingClientRect().top)){
  e.preventDefault();document.activeElement?.blur();
  return pickShot(clip?+clip.dataset.shot:at(Math.floor(t*fps())),e)
 }
 if(e.button===1||(e.shiftKey&&!bar)){
  return drag(e,a=>{offset=boundOffset(o+(tx-a.clientX)/tracks.clientWidth*zoomSec);renderTimeline()})
 }
 if(bar){
  const g=containing(+bar.dataset.group);
  if(e.target.closest('.groupMenu'))return groupMenu(g,bar);
  pickGroup(g);return
 }
 clearPicks();
 if(cut)return grabCut(e,cut);
 if(clip){
  pause();let k=+clip.dataset.shot;
  if(ftime(shots()[k].start)<offset){stopLoop();chosenCut=chosenAct=null;tab='shot';position(frameAt(t));renderProps();renderTimeline()}else go(k);
  pickAnchor=k;return
 }
 const was=playing;pause();stopLoop();chosenAct=chosenCut=null;tab='shot';
 seek(headTarget(tx,e.altKey),false);renderProps();renderTimeline();
 edgeDrag(e,(m,scrolled)=>{
  const visible=scrolled?visibleCues():undefined;
  const f=headTarget(m.clientX,m.altKey,visible?.map(v=>v.f));
  if(f!==frame){position(f,false,scrolled);scrub(f)}
  if(scrolled)renderTimeline(visible)
 },ev=>{
  $('#head').classList.remove('stuck');$('#head span').hidden=true;
  renderTimeline();if(was&&ev.type==='pointerup')startAudio()
 })
}
tracks.ondblclick=e=>{
 if(compactReview())return;
 const bar=e.target.closest('.groupBar');
 if(bar)return groupDialog(containing(+bar.dataset.group));
 if(e.ctrlKey||e.metaKey||e.shiftKey)return;
 const cl=e.target.closest('.clip');
 if(cl)return openImages(+cl.dataset.shot);
 if(!e.target.closest('button,.bound,#groupLane'))splitAt(frame)
};
tracks.oncontextmenu=e=>{
 e.preventDefault();const el=e.target.closest('.bound'),bar=e.target.closest('.groupBar'),clip=e.target.closest('.clip');
 const anchor={left:e.clientX,top:e.clientY,bottom:e.clientY};
 if(bar)return groupMenu(containing(+bar.dataset.group),anchor);
 if(el){
  let i=+el.dataset.cut;
  return menu(anchor,[['ArrowLeftRight','编辑转场',()=>showTrans(i-1)],['Trash2','删除这个切点',()=>merge(i)]],true)
 }
 let options=[];
 if(clip){
  const i=+clip.dataset.shot,g=containing(i);
  if(!picked.has(i)){clearPicks();picked.add(i);pickAnchor=i;syncPicks()}
  if(g&&picked.size===1)return groupMenu(g,anchor);
  options=[['Layers',picked.size>1?'所选镜头打组':'选择范围打组',groupCommand,'Ctrl G'],null]
 }
 pause();seek(frameAt(atClient(e.clientX)));
 menu(anchor,[...options,['Scissors','在此切镜',()=>splitAt()],['Diamond','添加动作',()=>addMark()],['ArrowRight','设为入点',()=>setRegion(0)],['ArrowLeftRight','设为出点',()=>setRegion(1)]],true)
}
overview.onpointerdown=e=>{
 let rect=overview.getBoundingClientRect(),get=x=>clamp((x-rect.left)/rect.width,0,1)*buffer.duration,x0=e.clientX;
 let target=e.target,handle=target.tagName==='I',win=$('#window');
 if(!handle&&!target.closest('#window')){offset=boundOffset(get(x0)-zoomSec/2);renderTimeline()}
 let old=offset,z=zoomSec;drag(e,m=>{
 let dt=get(m.clientX)-get(x0);
 if(handle&&target===win.firstElementChild){offset=clamp(old+dt,0,old+z-minZoom());zoomSec=old+z-offset}
 else if(handle){zoomSec=clamp(z+dt,minZoom(),buffer.duration-offset)}
 else offset=boundOffset(old+dt);renderTimeline()})}
overview.ondblclick=e=>{pause();seek(frameAt((e.clientX-overview.getBoundingClientRect().left)/overview.clientWidth*buffer.duration))}
window.addEventListener('keydown',e=>{
 if(dlg.open||busy||!analysis||e.isComposing||activeDrag)return;
 let k=e.key.toLowerCase();
 if(k==='escape'){if(soundRange)clearAudioRange();audioSelection=null;hidePointLabel();closePop();pause();stopLoop();if(tab==='trans'){tab='shot';renderProps();display(true)}chosenAct=chosenCut=null;clearPicks(true);renderTimeline();return}
 if(e.target.id==='vis'&&k==='r'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(!e.repeat)toggleRecommendations();return}
 if(e.target.closest('input:not([type="range"]),textarea,select,[contenteditable]'))return;
 if(e.ctrlKey||e.metaKey){
  if(k==='g'){
   e.preventDefault();if(e.repeat)return;closePop();
   return e.shiftKey?ungroup(activeGroup()):groupCommand()
  }
  if(k==='z'||k==='y'){e.preventDefault();undo(k==='y'||e.shiftKey)}return}
 if(view==='board')return;
 if(k===' '&&e.target.matches('button:focus-visible')&&e.target.closest('#edges'))return;
 if(e.altKey)return;
 const direction=k==='arrowup'||e.code==='BracketLeft'||k==='['||k==='【'?-1:k==='arrowdown'||e.code==='BracketRight'||k===']'||k==='】'?1:0;
 if(direction){
  e.preventDefault();
  if(!e.repeat)jumpPoint(direction,k.startsWith('arrow')?(e.shiftKey?'rec':'cut'):'both');
  return
 }
 if(e.repeat&&!k.startsWith('arrow'))return;
 let f={' ':switchPlay,'c':()=>e.shiftKey?splitMusic():splitAt(),'m':()=>addMark(),'r':()=>toggleRecommendations(),'i':()=>setRegion(0),'o':()=>setRegion(1),'g':()=>$('#guideBtn').click(),'l':toggleLoop,'f':fullscreen,'arrowright':()=>step(e.shiftKey?5:1),'arrowleft':()=>step(e.shiftKey?-5:-1),'delete':()=>removeSelected(e.shiftKey),'backspace':()=>removeSelected(e.shiftKey),'home':()=>go(0),'end':()=>seek(last()-1),'+':()=>zoomPlay(zoomSec/1.5),'=':()=>zoomPlay(zoomSec/1.5),'-':()=>zoomPlay(zoomSec*1.5),'?':help,'s':()=>$('#snap').click()}[k];
 if(f){e.preventDefault();closePop();f()}
})

function updateToolHint(){
 const tip=$('#toolHint');
 let msg='';
 if(!picked.size){
  if(soundRange)msg='拖选可留静音或删除。局部淡出可在两端按 Shift + C 切开，再拖右上角';
  else if(audioSelection)msg='拖上角调淡入淡出　·　拖两侧裁切　·　Shift + C 切音频';
  else if(tab==='trans'&&shots()[joinIndex()+1]){
   const i=joinIndex(),n=effective(i),before=Math.floor(n/2),name=transitions[shots()[i].transition.type];
   msg='接缝 '+code(i)+' → '+code(i+1)+' · '+name;
   if(n)msg+=' '+n+' 帧 · '+(n%2?'前 '+before+' 帧，后 '+(n-before)+' 帧':'两侧各 '+before+' 帧')
  }
 }
 if(tip.textContent!==msg)tip.textContent=msg;
 tip.hidden=!msg;$('#status .tips').hidden=!!msg
}
