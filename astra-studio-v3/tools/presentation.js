import {drawFrame} from '../src/character.js';
import {drawSide,count,sheet} from '../src/compare.js';
import {looks} from '../src/wardrobe.js';
import {looks as oldLooks} from '../qa/review/v2/wardrobe.js';
import {drawFrame as oldFrame} from '../qa/review/v2/character.js';
import {pose as earlierPose} from '../qa/review/v2/motion.js';
import {pose} from '../src/motion.js';
import {playlist} from '../src/sequence.js';
import catalog from '../assets/kling/index.json';

const labels={idle:'待机',walk:'行走',run:'跑步',jump:'跳跃'};
const white='#ffffff', ink='#222039', accent='#694ae5', muted='#77758c', edge='#dfdeeb';
const cv=document.createElement('canvas'), c=cv.getContext('2d',{alpha:false,willReadFrequently:true});
const sprites={}, plates=new Map();
function table(w,h) { cv.width=w;cv.height=h }
function rect(x,y,w,h,col,r=0){
 c.fillStyle=col;
 if(r){c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}else c.fillRect(x,y,w,h)
}
function dot(x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()}
function type(str,x,y,size,w=500,col=ink,align='left',family='Arial, "Noto Sans CJK SC", sans-serif'){
 c.textBaseline='middle';c.textAlign=align;c.fillStyle=col;c.font=w+' '+size+'px '+family;
 c.fillText(str,x,y);
}
function title(note){
 c.save();c.translate(45,29);c.scale(1.23,1.23);
 c.fillStyle=accent;
 c.fill(new Path2D('M18 3a2.6 2.6 0 0 1 4 .1l4 10.8 10.7 4.2a2.2 2.2 0 0 1 0 4L26 26.3l-4 10.6a2.4 2.4 0 0 1-4 0L13.7 26 3 22a2.4 2.4 0 0 1 0-4l10.8-4.2Z'));
 c.fillStyle=white;c.fill(new Path2D('M20 11 22.5 17.5 29 20 22.5 22.5 20 29 17.6 22.5 11 20 17.6 17.5Z'));
 c.fillStyle='#ffab46';c.fill(new Path2D('M32 1.5 33.7 6 38 7.5 33.7 9 32 13.5 30.4 9 26 7.5 30.4 6Z'));
 c.restore();
 type('Astra',104,55,38,750);type('Studio',206,55,38,400);
 rect(352,37,2,33,edge);type(note,384,54,24,500,muted)
}
function ground(x,y,w){rect(x,y,w,1,'#b6b4ce95')}
function divider(x,y,h){for(let j=0;j<h;j+=16)rect(x,y+j,1,8,'#b6b4cebd')}
function field(w,h){
 const g=c.createLinearGradient(0,106,w,h);
 g.addColorStop(0,'#faf9fc');g.addColorStop(.55,'#f5f6fb');g.addColorStop(1,'#f1efff');
 rect(0,106,w,h-106,g);rect(0,0,w,106,white);
 rect(0,105,w,1,edge);
 for(let y=120;y<h;y+=26)for(let x=14;x<w;x+=26)dot(x,y,1.18,'#b0aeca4d')
}
function badge(x,y,i){
 rect(x,y,40,40,i?'#e3dcff':'#e8e8f1',11);
 type(i?'B':'A',x+20,y+21,21,700,i?accent:'#66627b','center');
}
function tones(x,y,look){
 [look.base,look.ink,look.trim].forEach((t,i)=>{dot(x+i*30,y,11,'#57406a19');dot(x+i*30,y,10,t)})
}
function character(x,y,s,side,look,action,phase){
 c.save();c.translate(x,y);c.scale(s,s);c.translate(-256,-710);
 drawSide(c,side,sprites[sheet(look,action).file],action,phase,look);c.restore();
}
async function image(src){
 const a=new Image();a.src=src;await a.decode();return a
}
export async function assets(files){
 for(const [file,data] of Object.entries(files))sprites[file]=await image('data:image/webp;base64,'+data);
}
export function board(){
 table(1820,1260);
 field(1820,1260);title('五套服装对照');
 type('同一站姿基准  /  待机首帧',1762,54,21,500,muted,'right');
 for(let i=0;i<5;i++){
   const x=360+i*320,l=looks[i];
   if(i)divider(x-160,130,1095);
   type(l.name,x,159,26,700,ink,'center');tones(x-30,204,l);
 }
 for(let j=0;j<2;j++){
   const y=700+510*j;
   ground(200,y,1590);
   badge(54,y-303,j);
   type(j?'Astra':'Kling',54,y-230,35,700);
   type(j?'骨骼版':'V7 原版',54,y-186,22,500,muted);
   for(let i=0;i<5;i++)character(373+i*320,y,.875,j?'rig':'reference',looks[i],'idle',0);
 }
 return cv.toDataURL('image/png').split(',')[1];
}

const W=1920, H=1080, TOP=96, END=942, floorY=875;
const headings=['全身动作','跑步摆臂','跳跃收腿','起跳与落地神态','领口与袖口'];
const pad=n=>String(n).padStart(2,'0');
const track=[];
export function setup(){
  table(W,H);
  for(const chapter of headings.keys()){
    const n=chapter===0||chapter===4?2:3, width=W/n;
    field(W,END);
    rect(0,TOP,W,10,'#f9f9fc');
    rect(0,0,W,TOP,white);
    rect(0,TOP-1,W,1,edge);
    rect(0,END,W,H-END,white);
    if(chapter===0||chapter===2)ground(0,floorY,W);
    for(let k=0;k<n;k++){
      const x=width*(k+.5), current=k===n-1;
      if(k>0)divider(width*k,TOP,END-TOP);
      const name=k===0?'Kling V7':current?'Astra V3':'Astra V2';
      const col=current?accent:ink;
      type(name,x-49,50,36,700,col,'center');
      rect(x+49,29,87,39,current?'#eee9ff':'#eeeef4',10);
      type(k===0?'原版':current?'新版':'上一版',x+92,49,21,600,current?accent:muted,'center');
    }
    rect(46,980,68,52,'#eeeaff',13);
    type(pad(chapter+1),80,1007,27,700,accent,'center');
    type(headings[chapter],135,1006,32,700);
    const tile=document.createElement('canvas');tile.width=W;tile.height=H;
    tile.getContext('2d').drawImage(cv,0,0);
    plates.set(chapter,tile)
  }
  // Follow the bald reference's skull in the face close-up. All crops are
  // rigid camera translations at a common zoom. Never warp the source.
  const S=sheet(looks[3],'jump');
  const scratch=document.createElement('canvas');scratch.width=512;scratch.height=768;
  const sc=scratch.getContext('2d',{willReadFrequently:true});
  for(const [sx,sy,w,h,dx,dy] of S.rects){
    sc.clearRect(0,0,512,768);sc.drawImage(sprites[S.file],sx,sy,w,h,dx,dy,w,h);
    const pix=sc.getImageData(0,0,512,768).data;
    let top=768, left=512, right=0;
    for(let y=0;y<768&&y<top+110;y++)for(let x=0;x<512;x++){
      if(pix[4*(512*y+x)+3]<176)continue;
      top=Math.min(y,top);
      if(y>top+55){left=Math.min(x,left);right=Math.max(x,right)}
    }
    track.push([(left+right)/2,top+123]);
  }
}

function camera(chapter,which,action,j,t){
  if(chapter===3){
    if(which==='kling')return [...track[j],2.22];
    const {neck,head=neck,headAngle:r}=(which==='v2'?earlierPose:pose)(action,t);
    const [x,y]=head;
    return [x-12+100*Math.sin(r),y-61,2.22];
  }
  if(chapter===4)return [256,pose(action,t).neck[1]+44,2.68];
  if(chapter===1)return [256,386,1.82];
  return [256,710,1.13]
}
export function frame({chapter,i,action,j,speed,progress,poster=false,segment}){
 const look=looks[i], n=count(action), phase=j/n;
 const lineup=chapter===0||chapter===4?['kling','v3']:['kling','v2','v3'];
 const width=W/lineup.length;
 c.drawImage(plates.get(chapter),0,0);
 for(const [k,which] of lineup.entries()){
   const [x,y,z]=camera(chapter,which,action,j,phase);
   c.save();
   c.beginPath();c.rect(k*width+1,TOP,width-2,END-TOP);c.clip();
   c.translate((k+.5)*width,chapter===0||chapter===2?floorY:(TOP+END)*.5);
   c.scale(z,z);c.translate(-x,-y);
   drawSide(c,which==='v3'?'rig':'reference',sprites[sheet(look,action).file],action,phase,which==='v2'?oldLooks[look.i]:look,
     which==='v2'?{previous:oldFrame}:which==='v3'?{segment}:{});
   c.restore();
 }
 const band=(W-8*4)/headings.length;
 for(const p of headings.keys()){
   const x=p*(band+8)
   rect(x,END,band,7,p<chapter?'#ad9af2':'#e4e2ef')
   if(p===chapter)rect(x,END,progress*band,7,accent)
 }
 tones(500,1006,look);type(look.name,601,1007,29,600);
 rect(843,988,2,35,edge);
 // Both runs repeat the same Kling frames, but the second leads into
 // takeoff. Identify the lap without renumbering either animation.
 const lap=chapter===0&&action==='run' ? segment-playlist.indexOf(action)+1 : 0;
 if(chapter===0){
   if(playlist[segment]!==action)throw new Error('Wrong reel segment for '+action);
   type(action==='idle'?'按进度对齐':'动作连播',301,1007,23,500,muted);
 }
 type(lap?'跑步 · 第 '+lap+' 圈':labels[action],966,1007,28,600,ink,'center');
 rect(1080,981,108,49,'#f2f1f8',13);
 type(speed+'×',1134,1007,25,600,'#5b5972','center');
 type('第',1240,1007,25,500,muted);
 type(pad(j+1),1290,1009,32,700,ink,'left','monospace');
 type('/ '+n+' 帧',1349,1007,25,500,muted);
 const native=catalog.actions[action].frames;
 type('Kling 帧号',1770,1007,23,500,muted,'right');
 type(String(native[Math.floor(phase*native.length+1e-7)]).padStart(3,'0'),1866,1008,27,600,muted,'right','monospace');
 return cv.toDataURL(poster?'image/png':'image/jpeg',.965).split(',')[1];
}

// Same raster and clearance rule as the jump rows of qa/kinetics.csv.
export function contacts(){
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=768;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const look=looks[0], base=sheet(look,'jump');
 const cols=[454,842,1230];
 table(1450,1380);field(1450,1380);title('起跳与落地');
 type('海风水手   /   鞋底离地高度，单位为原图像素',1404,54,22,500,muted,'right');
 for(const [k,x] of cols.entries()){
   type(['Kling V7','Astra V2','Astra V3'][k],x,151,31,700,k===2?accent:ink,'center');
   if(k)divider(x-194,134,1206);
 }
 for(const [row,id] of [69,78].entries()){
   const f=catalog.actions.jump.frames.indexOf(id), phase=f/count('jump');
   const floor=660+row*592;
   const [sx,sy,w,h,dx,dy]=base.rects[f];
   const heights=[];
   ground(260,floor,1164);
   if(row)rect(31,floor-514,1388,1,edge);
   rect(48,floor-264,106,46,'#eae5ff',14);
   type('第 '+id+' 帧',101,floor-241,20,700,accent,'center');
   type(row?'落地前':'起跳后',48,floor-174,36,700);
   type('动作第 '+(f+1)+' 帧',48,floor-123,21,500,muted);
   for(const [k,x] of cols.entries()){
     ctx.clearRect(0,0,512,768);
     if(!k)ctx.drawImage(sprites[base.file],sx,sy,w,h,dx,dy,w,h);
     else if(k===1)oldFrame(ctx,'jump',phase,oldLooks[0]);
     else drawFrame(ctx,'jump',phase,look);
     const pixels=ctx.getImageData(0,0,512,768).data;
     let bottom=768;
     for(;bottom>0;bottom--){
       let n=0;
       for(let i=0;i<512;i++)if(pixels[((bottom-1)*512+i)*4+3]>=128)n++;
       if(n>=3)break;
     }
     const value=710-bottom;
     heights.push(value);
     const z=.85,col=k===2?accent:ink;
     c.drawImage(canvas,x-256*z,floor-710*z,512*z,768*z);
     const top=floor-value*z;
     rect(x-128,top,256,1.6,col);
     rect(x+128,top,1.6,floor-top,col);
     rect(x+121,floor-1,16,2,col);
     const offset=value-heights[0];
     type(value+' px',x,floor+34,28,700,col,'center');
     if(k)type(offset===0?'与原版相同':(offset>0?'高 ':'低 ')+Math.abs(offset)+' px',x,floor+67,19,500,muted,'center');
   }
 }
 return cv.toDataURL('image/png').split(',')[1];
}
