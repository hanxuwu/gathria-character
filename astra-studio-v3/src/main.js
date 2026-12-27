import {drawFrame,thumbnail} from './character.js';
import {periods} from './motion.js';
import {playlist} from './sequence.js';
import {looks} from './wardrobe.js';
import {count,drawSide,sheet,rowIndex} from './compare.js';
import {makeGif} from './gif.js';
import {makePack} from './pack.js';
import {icon} from './icons.js';
import {atlasCache} from './atlas.js';

const $=s=>document.querySelector(s);
const all=s=>Array.from(document.querySelectorAll(s));
const pressed=(el,flag)=>el.setAttribute('aria-pressed',String(flag));
const pad=n=>String(n).padStart(2,'0');
const actions=all('[data-action]');
const seek=$('#seek'), play=$('#play'), stage=$('#stage');
const original=$('#reference'), rig=$('#rig');
const menu=$('#formats'), download=$('#export'), guide=$('#guide');
// Use each renderer's original wardrobe, even after later palette changes.
function snapshot({drawFrame},{looks}){
  return (c,clip,phase,item,options)=>drawFrame(c,clip,phase,looks[item.i],options);
}
const baselines=WITH_HISTORY ? [null,
  snapshot(require('../qa/review/v2/character.js'),require('../qa/review/v2/wardrobe.js')),
  snapshot(require('../qa/review/initial/character.js'),require('../qa/review/initial/wardrobe.js'))
] : [null];
const names=['Kling V7','Astra V2','Astra V1'];
let baseline=0;
let look=looks[0], action='idle', t=0, playing=true, loop=true;
let single=false, flip=false, bones=false, speed=1, large=false;
let sequence=false, segment=0;
let atlas, loadId=0, lastTime, lastFrame=-1, request=0;
const cache=atlasCache(()=>{
  const keep=[sheet(target,targetAction()).file,sheet(look,action).file];
  if(sequence)keep.push(sheet(look,nextWarmClip()).file);
  return keep;
});
// Keep user intent separate from the last fully decoded, visible pair. Keyboard
// bursts advance from the latest request, never from a late decode callback.
let target=look, targetBase=0, pendingClip=null;
const targetAction=()=>pendingClip?.action||action;

all('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
const buttons=looks.map(item=>{
  const el=document.createElement('button');
  el.className='outfit';
  el.style.setProperty('--sample',['#e6effa','#fcece5','#f1efdb','#ebeaf6','#f7e9f9'][item.i]);
  el.innerHTML='<span class="photo"><canvas width="384" height="320"></canvas></span>'+
    '<span><span class="name">'+item.name+'</span><span class="en" lang="en">'+item.en+'</span>'+
    '<span class="dyes">'+[item.base,item.ink,item.trim].map(color=>'<i style="background:'+color+'"></i>').join('')+
    '</span></span><span class="check">'+icon('check')+'</span>';
  const c=el.querySelector('canvas').getContext('2d');
  c.scale(2,2);thumbnail(c,item);
  el.onclick=()=>choose(item);
  el.onpointerenter=el.onfocus=()=>{if(!single&&!targetBase)warm(item,targetAction())};
  $('#closet').append(el);
  return el;
});

function updateInfo() {
  const lap=action==='walk'||action==='run' ? ' '+(segment-playlist.indexOf(action)+1)+'/2' : '';
  $('#info').textContent=(single?'Astra 单人预览':'同步对照')+' · '+look.name+(sequence?' · 连播'+lap:'');
}
function choose(item) {
  target=item;
  reference();
}
function present(image) {
  atlas=image;
  baseline=targetBase;
  look=target;
  original.setAttribute('aria-busy','false');
  $('#baseline-name').textContent=names[baseline];
  original.setAttribute('aria-label',baseline?names[baseline]:'Kling 侧视原版');
  buttons.forEach((el,i)=>pressed(el,i===look.i));
  if(pendingClip){
    ({action,t,segment}=pendingClip);
    // Don't drop a tick at every preloaded cut. A slow decode still freezes
    // the pair, since only time after presentation contributes to playback.
    lastTime=pendingClip.advance && playing ? performance.now() : null;
    pendingClip=null;
    lastFrame=-1;
    $('#total').textContent=count(action);
    actions.forEach(el=>pressed(el,el.dataset.action===action));
  }
  updateInfo();refresh();schedule();
}
function nextWarmClip(){
  return playlist.slice(segment+1).find(a=>a!==action)||'idle';
}
function warm(item,clip){
  if(!document.hidden)return cache.warm(sheet(item,clip).file);
}
async function reference() {
  const serial=++loadId, message=$('#message');
  message.hidden=true;
  if(pendingClip)syncSeek(pendingClip.action,pendingClip.t);
  if(single||targetBase){present(null);return}
  const {file}=sheet(target,targetAction());
  original.setAttribute('aria-busy','true');
  const timer=setTimeout(()=>{
    if(serial===loadId){message.textContent='正在载入 Kling 原版…';message.hidden=false}
  },230);
  try {
    // Coalesce cold misses during a burst. Hits and already-running
    // decodes, including preloaded sequence cuts, never wait here.
    if(cache.busy(file)){
      await new Promise(resolve=>setTimeout(resolve,36));
      if(serial!==loadId)return;
    }
    const img=await cache.load(file);
    clearTimeout(timer);
    if(serial!==loadId)return;
    message.hidden=true;
    present(img);
    if(sequence){
      if(loop||segment<playlist.length-1)warm(look,nextWarmClip());
      return;
    }
    // Jump sheets are twice as large. Prefetch just the two adjacent
    // outfits for bracket navigation, leaving space for an action change.
    const order=action==='jump'?[1,-1]:[1,-1,2,-2];
    for(const step of order){
      await new Promise(resolve=>setTimeout(resolve,100));
      if(serial!==loadId||document.hidden||sequence)return;
      await warm(looks[(look.i+step+looks.length)%looks.length],action);
    }
  } catch(err) {
    if(serial!==loadId)return;
    // The editable rig remains usable if an external sheet is missing.
    present(null);
    message.textContent=err?.name==='TimeoutError'
      ? '对照帧载入超时，请点选服装重试。'
      : '对照帧载入失败，请检查素材文件或使用完整离线版。';
    message.hidden=false;
  } finally { clearTimeout(timer) }
}

let labelSpace=0;
function renderCanvas(canvas) {
  const {width:w,height:h}=canvas;
  if(!w||!h)return;
  const c=canvas.getContext('2d');
  c.resetTransform();c.clearRect(0,0,w,h);
  if(canvas===original&&!atlas&&!baseline)return;
  const jumping=sequence||action==='jump';
  const scale=Math.min(h*(jumping?.80/660:.74/515),w/388,
    Math.max(1,h*.90-labelSpace)/(jumping?660:525));
  c.translate(w/2,h*.90);
  c.scale(scale,scale);c.translate(-256,-710);
  drawSide(c,canvas.id,atlas,action,t,look,{flip,bones,previous:baselines[baseline],
    segment:sequence && canvas===rig ? segment : undefined});
}
function resize() {
  const dpr=Math.min(2,window.devicePixelRatio||1);
  // Keep the same zoom and ground on both sides. Reserve space for the
  // reference selector on short stages even when the character is airborne.
  const box=stage.getBoundingClientRect();
  labelSpace=box.height<440 ? dpr*(5+Math.max(...all('.pane .tag')
    .map(tag=>tag.getBoundingClientRect().bottom-box.top))) : 0;
  for(const el of [rig,original]){
    const {width,height}=el.getBoundingClientRect();
    el.width=Math.round(width*dpr);el.height=Math.round(height*dpr);
  }
  refresh();
}
// While decoding, the slider controls the requested clip. The frame
// counter and both canvases still describe the last visible pair.
function syncSeek(clip,phase) {
  const n=count(clip), f=rowIndex(phase,n);
  if(+seek.max!==n)seek.max=n;
  seek.value=f+1;seek.style.setProperty('--progress',100*f/(n-1)+'%');
}
function refresh() {
  if(!single)renderCanvas(original);
  renderCanvas(rig);
  const n=count(action), f=rowIndex(t,n);
  if(lastFrame!==f){
    lastFrame=f;
    if(!pendingClip)syncSeek(action,t);
    $('#current').textContent=pad(f+1);
  }
}
function tick(now) {
  request=0;
  if(!playing||document.hidden||pendingClip)return;
  if(lastTime!=null)t+=Math.min(Math.max(0,now-lastTime),250)*.001*speed/periods[action];
  lastTime=now;
  if(t>=1){
    if(sequence&&(segment<playlist.length-1||loop)){
      const over=(t-1)*periods[action];
      const index=(segment+1)%playlist.length;
      const next=playlist[index];
      if(action!==next){
        t=1-1/count(action);
        pendingClip={action:next,t:over/periods[next],segment:index,advance:true};
        reference();return;
      }
      segment=index;t=over/periods[next];updateInfo();
    }
    else if(loop)t%=1;
    else {t=1-1/count(action);setPlaying(false)}
  }
  refresh();
  schedule();
}
function schedule() {
  if(!request && playing && !document.hidden && !pendingClip)request=requestAnimationFrame(tick);
}
function setPlaying(value) {
  playing=value;lastTime=null;
  play.innerHTML=icon(playing?'pause':'play');
  play.title=playing?'暂停':'播放';play.setAttribute('aria-label',play.title);
  schedule();
}
function selectedFrame() {
  return pendingClip?rowIndex(pendingClip.t,count(pendingClip.action)):lastFrame;
}
function togglePlay() {
  if(playing){jumpTo(selectedFrame());return}
  if(selectedFrame()===count(targetAction())-1){
    if(sequence&&(pendingClip?.segment??segment)===playlist.length-1){changeAction('idle');return}
    if(!sequence){
      if(pendingClip){pendingClip.t=0;syncSeek(pendingClip.action,0)}
      else {t=0;refresh()}
    }
  }
  setPlaying(!playing);
}
function jumpTo(f) {
  const n=count(targetAction());
  setPlaying(false);
  if(sequence&&(f<0||f>=n)){
    const index=(pendingClip?.segment??segment)+(f<0?-1:1);
    if(loop||(index>=0&&index<playlist.length)){
      const next=(index+playlist.length)%playlist.length;
      const clip=playlist[next];
      pendingClip={action:clip,t:f<0?1-1/count(clip):0,segment:next};
      reference();return;
    }
  }
  // Cross internal sequence cuts first. Only a looping clip or playlist
  // should wrap from the last frame to the first (and vice versa).
  const frame=loop ? ((f%n)+n)%n : Math.max(0,Math.min(n-1,f));
  const phase=frame/n;
  if(pendingClip){pendingClip.t=phase;syncSeek(pendingClip.action,phase);return}
  t=phase;
  refresh();
}
function changeAction(next) {
  pendingClip={action:next,t:0,segment:playlist.indexOf(next)};
  setPlaying(true);reference();
}
function setSingle(value){
  if(single===value)return;
  single=value;
  stage.classList.toggle('single',value);
  pressed($('#solo'),single);pressed($('#duo'),!single);
  updateInfo();reference();resize();
}
$('#duo').onclick=()=>setSingle(false);
$('#solo').onclick=()=>setSingle(true);
$('#baseline').onclick=()=>{
  if(single)return;
  targetBase=(targetBase+1)%baselines.length;
  reference();
};
$('#sequence').onclick=function(){
  pressed(this,sequence=!sequence);
  updateInfo();
  if(sequence)changeAction('idle');
  else refresh();
};
$('#bones').onclick=function(){pressed(this,bones=!bones);refresh()};
$('#flip').onclick=function(){pressed(this,flip=!flip);refresh()};
$('#loop').onclick=function(){pressed(this,loop=!loop)};
$('#expand').onclick=function(){
  large=document.body.classList.toggle('large');
  this.innerHTML=icon(large?'compress':'expand');
  this.title=large?'退出放大':'放大预览';this.setAttribute('aria-label',this.title);
  pressed(this,large);resize();
};
actions.forEach(el=>el.onclick=()=>changeAction(el.dataset.action));
play.onclick=togglePlay;
$('#prev').onclick=()=>jumpTo(selectedFrame()-1);
$('#next').onclick=()=>jumpTo(selectedFrame()+1);
seek.oninput=()=>jumpTo(Number(seek.value)-1);
$('#speed').onchange=e=>{speed=Number(e.target.value)};
document.addEventListener('visibilitychange',()=>{lastTime=null;schedule()});
new ResizeObserver(resize).observe(stage);
window.addEventListener('resize',resize);

function showMenu(open) {
  menu.hidden=!open;download.setAttribute('aria-expanded',String(open));
}
download.onclick=()=>showMenu(menu.hidden);
document.addEventListener('click',e=>{if(!e.target.closest('.menuBox'))showMenu(false)});
$('#help').onclick=()=>guide.showModal();
$('#close').onclick=()=>guide.close();
guide.onclick=e=>{if(e.target===guide)guide.close()};
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||guide.open)return;
  if(e.key==='Escape'){
    if(!menu.hidden)showMenu(false);
    else if(large)$('#expand').click();
    return;
  }
  if(e.target.tagName==='SELECT'||!menu.hidden)return;
  const key=e.key.toLowerCase();
  const controls={
    ' ':togglePlay,arrowleft:()=>jumpTo(selectedFrame()-1),arrowright:()=>jumpTo(selectedFrame()+1),c:()=>$('#baseline').click(),
    '[':()=>choose(looks[(target.i+4)%5]),']':()=>choose(looks[(target.i+1)%5]),
    b:()=>$('#bones').click(),f:()=>$('#flip').click(),l:()=>$('#loop').click(),s:()=>$('#sequence').click()
  };
  const fn=controls[key]||(/^[1-4]$/.test(key)&&(()=>actions[Number(key)-1].click()));
  if(fn){e.preventDefault();fn()}
});

let noticeTimeout;
function notice(text,millis=0,short='') {
  const el=$('#notice');el.hidden=false;el.textContent=text;
  // In compact layouts show progress on the export button. Keep the full
  // status available to screen readers, and always show actionable errors.
  el.classList.toggle('brief',!!short);
  if(short)download.dataset.status=short;
  else delete download.dataset.status;
  clearTimeout(noticeTimeout);
  if(millis)noticeTimeout=setTimeout(()=>{
    el.hidden=true;delete download.dataset.status;
  },millis);
}
async function save(type) {
  showMenu(false);
  if(download.disabled)return;
  download.disabled=true;
  // Exports use the user's selection, even when the comparison is still loading.
  const chosen=target, clip=targetAction(), phase=pendingClip?.t??t, mirror=flip, n=count(clip);
  const id='astra-'+chosen.id;
  const progress=value=>{
    const percent=Math.round(100*value)+'%';
    notice('正在导出 '+chosen.name+' · '+percent,0,percent);
  };
  try{
    let blob, file=id+'-'+clip;
    if(type==='png'){
      const canvas=document.createElement('canvas');
      canvas.width=512;canvas.height=768;
      // Live playback interpolates between frames. Sample the numbered frame
      // just like pause and step, including the appropriate sequence segment.
      const frame=rowIndex(phase,n);
      drawFrame(canvas.getContext('2d'),clip,frame/n,chosen,{flip:mirror,
        segment:sequence ? pendingClip?.segment??segment : undefined});
      blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      file+='-'+pad(frame+1)+'.png';
    }else if(type==='gif'){
      blob=await makeGif({draw:(c,p)=>drawFrame(c,clip,p,chosen,{flip:mirror}),count:n,progress});
      file+='.gif';
    }else{
      blob=await makePack({draw:(c,a,p)=>drawFrame(c,a,p,chosen),name:'Astra · '+chosen.name,id,progress});
      file=id+'-v3.zip';
    }
    if(!blob)throw new Error('未能生成图像');
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url;a.download=file;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    notice('导出完成 · '+file,3200,'完成');
  }catch(e){notice('导出失败 · '+e.message,6200)}
  finally{download.disabled=false}
}
all('[data-type]').forEach(el=>el.onclick=()=>save(el.dataset.type));
if(document.body.hasAttribute('data-solo')){
  $('#duo').hidden=true;
  setSingle(true);
}
choose(look);resize();schedule();
