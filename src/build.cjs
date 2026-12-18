const fs=require('fs'),path=require('path');
process.chdir(__dirname);
const read=(s)=>fs.readFileSync(s,'utf8');
const crypto=require('crypto');
const icons=['icons','fflate','webm-muxer','mp4-muxer'];
const light=process.argv.includes('--lite');
const root=process.env.CUTLINE_FONT_DIR||'fonts';
const licenses=Object.fromEntries(icons.map((n,i)=>[i?n:'Lucide',read('lib/'+(i?n:'lucide')+'-LICENSE.txt')]));
const family='"HarmonyOS Sans SC","PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC","Source Han Sans SC","WenQuanYi Micro Hei",system-ui,sans-serif';
function verified(file,hash){
 const buf=fs.readFileSync(file);
 if(crypto.createHash('sha256').update(buf).digest('hex')!==hash)throw Error('Unexpected font or license file: '+file);
 return buf
}
function face(kind,hash,weights){
 const source=light?(kind==='Regular'?'local("HarmonyOS Sans SC"),local("HarmonyOS_Sans_SC_Regular")':'local("HarmonyOS Sans SC Bold"),local("HarmonyOS_Sans_SC_Bold")'):
 'url(data:font/ttf;base64,'+verified(path.join(root,'HarmonyOS_Sans_SC_'+kind+'.ttf'),hash).toString('base64')+') format("truetype")';
 return '@font-face{font-family:HOS;src:'+source+';font-style:normal;font-weight:'+weights+';font-display:swap}'
}
if(!light)licenses['HarmonyOS Sans Fonts']=verified('lib/HarmonyOS-LICENSE.txt','327e0147d4a3ca2d89e81abce45b210576b0f9fe2b29d900f64b58039f12a102').toString();
const fontCSS=[face('Regular','8b193c486e7fd959598d209e3974b5f3838f07384239a9f4d05d45d06e6116ae','100 549'),
 face('Bold','705136d8e45591b6451da444f1c926b12b77536158f0bff744529b87010df3ee','550 1000')].join('\n');
const cfg={light,licenses,family};
const script=(txt)=>'<script>'+txt.replace(/<\/script/gi,'<\\/script')+'<\/script>';
let head=read('shell.tpl').replace('/* STYLE */',()=>read('style.css')+'\n'+read('projects.css')+'\n'+read('writing.css')+'\n'+read('canvas.css')+'\n'+read('single-track.css')+'\n'+read('sound.css')+'\n'+read('settings.css')+'\n'+read('workspace.css')+'\n'+read('studio.css')+'\n'+read('export.css')+'\n'+read('welcome.css'));
let libs=icons.map(n=>script(read('lib/'+n+'.js'))).join('\n');
let modules=['analyze','delivery','handoff','video','editor','timeline','workspace','groups','library','script-list','art','art-color','canvas-ui','canvas-tools','sequence','single-track','sound-ui','sound-lane','duration','settings','welcome','tabs','files','joins','project'].map(n=>process.argv.includes('--preview')&&!fs.existsSync(n+'.js')?'':read(n+'.js'));
head=head.replace('/* INTERFACE FONTS */',()=>fontCSS).replaceAll('HOS,"Microsoft YaHei",sans-serif','HOS,'+family);
const res=head.replace('<!-- JS -->',()=>[libs,script('const DISTRIBUTION='+JSON.stringify(cfg)),...modules.map(script)].join('\n'));
if(/data:(?:audio|video)\/|data:image\/(?:jpeg|png);base64,[a-zA-Z0-9+/]{64}|\bEMBED\b/.test(res))throw Error('Unexpected embedded media');
const output=process.env.CUTLINE_OUTPUT||('../CUTLINE v0.1.0'+(light?' 轻量版':'')+'.html');
fs.writeFileSync(output,res,{flag:process.env.CUTLINE_OUTPUT?'w':'wx'});
console.log(output,Buffer.byteLength(res),'bytes');
