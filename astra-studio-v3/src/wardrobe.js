import {paint,local,lattice} from './paint.js';

// Each jacket is a separate panel pattern with an independently fitted sleeve.
// Palette order: lit edge, base, shade, ink, trim, trouser light/dark, footwear.
export const looks=[
  ['chalk-sailor','海风水手','Sea breeze','#e0f4ff','#94b9e8','#597bb2','#283869','#fff9e8','#46587b','#1b2440','ivory'],
  ['coral-bowling','珊瑚球手','Coral club','#ffb17c','#ef6d45','#ac3e32','#612337','#ffedbf','#334768','#151d32','red'],
  ['olive-ranger','森林巡游','Forest scout','#e6d5a3','#acaa65','#71732f','#423726','#ffe593','#80654a','#362633','brown'],
  ['celestial-chart','午夜星图','Midnight sky','#495886','#27325b','#131e44','#10152e','#f8d680','#414970','#131931','navy'],
  ['royal-acanthus','鸢尾王子','Royal iris','#ae6fb3','#7e3f90','#481d60','#351432','#ffd979','#54325b','#1e142f','brown'],
].map(([id,name,en,light,base,dark,ink,trim,leg,shade,boot],i)=>({i,id,name,en,light,base,dark,ink,trim,leg,shade,boot}));
const gold='#ffdc7e',pearl='#fff6dd',deep='#192044';

function star(c,p,x,y,r,n=4,col=gold){
  const [a,b]=p.pos(x,y);
  local(c,a,b,0,()=>{
    c.beginPath();
    for(let i=0;i<2*n;i++){
      const d=i%2 ? .33*r:r, u=i*Math.PI/n;
      c[i?'lineTo':'moveTo'](Math.sin(u)*d,-Math.cos(u)*d);
    }
    c.closePath();c.fillStyle=col;c.fill();
  });
}
function stud(p,x,y,r=3) {
  p.dot(x+.2,y+1.4,r+.7,r+.5,'#190c3766');
  p.dot(x,y,r,r,p.grad(0,y-r,0,y+r,'#fffed1','#ffcf58','#994e25'),'#562735',.8);
  p.dot(x-r*.27,y-r*.42,r*.48,r*.28,'#ffffdb');
}

function sailor(c,p) {
  const {path,line,grad}=p;
  path('M-39 19 Q-26 7 -12 6 Q16 21 34 27 L46 21 L58 44 Q40 51 24 65 Q-3 46 -41 37 Z',grad(0,10,0,65,'#384675','#182348','#253163'),deep,1.6);
  path('M-23 9 Q5 20 30 21 L43 20 L24 56 Z',grad(-2,11,17,50,'#7191ba','#d8e7ff'),deep,1.3);
  line('M-40 26 Q-6 32 24 55 Q37 43 53 37 M-40 32 Q-5 38 24 60 Q37 48 55 41',pearl,2.35);
  line('M-52 108 Q-21 121 47 112 M-53 114 Q-11 126 50 118','#334675',2);
}

// The knot follows the collar point. Only the fabric hanging below it pivots.
function sailorTie(c,p,swing) {
  local(c,...p.pos(24,56),0,()=>{
    const q=paint(c);
    c.save();
    c.rotate(swing*.15);
    q.path('M-3 -3 Q-22 4 -17 34 Q-6 32 2 6 C9 19 20 24 26 24 Q23 3 6 -3 Z',q.grad(-18,25,22,1,'#1d2554','#495489','#1d2448'),deep,1.5);
    q.line('M-13 22 Q-10 12 -4 6 M9 6 L19 17','#8298c5',1.7);
    c.restore();
    q.path('M-10 -6 Q-3 -9 9 -7 L8 3 Q4 7 -5 5 Z',q.grad(1,-9,0,5,'#505e96','#1d2448'),deep,1.7);
    q.dot(0,-2,1.9,1.9,pearl);
  });
}
function bowling(c,p) {
  const {path,line,grad,dot}=p;
  path('M-31 8 Q-5 18 0 55 L-6 137 L-64 135 L-56 8 Z',grad(-56,42,-3,44,'#1f2343','#313754','#1b253e'),deep,1);
  path('M48 19 Q37 36 50 132 L78 134 L74 33 Z',deep);
  line('M-23 8 Q-1 38 -3 62 L-7 133 M48 23 Q39 46 51 130',pearl,4.5);
  line('M17 16 Q27 35 27 67 L26 139','#772435',2.4);
  line('M13 12 Q23 34 23 67 L22 133','#ffa174',1.2);
  for(let i=0;i<4;i++){const y=52+i*20;dot(21,y,3.5,3.5,deep,'#6f2730');dot(20,y-1,1.4,1.3,'#7c8aaa')}
  path('M-15 4 Q-11 2 2 6 L23 31 L38 15 L43 20 L40 41 L24 34 L6 47 Z',grad(0,9,16,42,'#ffcd82','#fff0cb','#f5b675'),'#6b3030',1.8);
  line('M6 27 L10 40 L22 32','#ad5941',1.4);
  dot(36,57,7.8,7,'#ffedc7','#88452c',1.5);
  line('M32 54 L34 56 M38 57 L39 60','#733227',1.4);
  line('M30 71 L44 68 M31 76 L41 74',pearl,2.4);
}
function ranger(c,p) {
  const {path,line,grad,dot}=p;
  path('M-39 8 L2 11 L30 43 L57 22 L34 4 L-2 0 Z','#4b5229','#372d1d',1.6);
  path('M-28 12 L-15 4 L22 21 L10 39 L4 26 Z M29 24 L38 41 L45 18 L34 9 Z',grad(0,4,0,39,'#e5d698','#969753'),'#423e22',1.4);
  line('M21 21 Q28 48 26 115','#505125',3);
  line('M25 28 Q32 50 30 115','#dcc684',1.3);
  for(let i=0;i<4;i++)stud(p,25,45+i*17,2.7);
  for(const k of [-22,35]){
    local(c,...p.pos(k,46),k<0?.08:-.1,()=>{
      const q=paint(c);
      c.scale(k<0?1:.7,1);
      q.path('M0 0 L34 -2 L34 28 Q23 40 1 31 Z',q.grad(0,14,35,14,'#6b6c3d','#c9c077','#848249'),'#535026',1.4);
      q.line('M16 11 L16 30','#666338',2.2);
      q.path('M-1 -2 L35 -4 L35 6 L17 12 L-1 7 Z','#d0bf7a','#58421e',1.4);stud(q,17,6,3.2);
    });
  }
  path('M-68 100 Q-5 117 68 105 L68 119 Q0 132 -67 115 Z',grad(1,101,0,121,'#3e291e','#80503a','#382226'),'#483026',1.7);
  path('M12 108 L36 107 L36 123 L12 124 Z',gold,'#402227',1.4);
  path('M16 111 L32 110 L32 120 L16 121 Z','#7a4827');
  line('M27 115 L36 115',gold,2);
}
function night(c,p) {
  const {path,line,grad,dot}=p;
  path('M-53 38 Q-9 16 57 54 Q78 78 32 99 C-12 120 -52 105 -50 89 C-43 57 20 42 46 72','transparent','#bd924288',1);
  line('M-61 60 Q-20 111 52 37 M-38 140 Q-15 78 65 65','#eabd5caa',1.2);
  for(let j=0;j<32;j++){
    const x=-44+(31*j)%94,y=39+((j*j*13+3*j)%80);
    dot(x,y,j%3===0?1.15:.7,.9,'#fff5b9');
  }
  for(const [x,y,r] of [[-8,67,6],[8,104,9],[44,98,6],[-24,110,4],[37,52,3.5]])star(c,p,x,y,r);
  line('M21 21 Q29 62 26 130','#0f1025',6);
  line('M19 22 Q27 58 24 135',gold,1.25);
  path('M-28 10 L-19 -3 Q4 12 23 16 L24 32 Q-8 23 -28 10 M26 32 L30 12 L41 12 L41 21 Z',grad(-23,5,33,33,'#44567e','#101632'),gold,1.3);
  for(let i=0;i<5;i++)stud(p,29,39+i*18,2.7);
  line('M29 43 Q40 63 57 37 M29 43 Q48 55 60 40',gold,1.15);
  line('M-55 112 Q-1 124 60 115',gold,1.8);
}
function royal(c,p) {
  const {path,line,grad,dot}=p;
  path('M-22 10 L27 78 L53 11 Z',grad(0,3,0,69,'#ebca9d','#fff7e5','#cba77a'),gold,1.6);
  path('M-41 17 L-17 4 L29 67 L-4 48 L1 38 Z M32 61 L55 38 L50 32 L60 23 L42 12 Z',grad(0,17,0,57,'#5a226e','#391748'),gold,1.6);
  line('M25 67 Q29 94 24 137 M-18 11 L7 37 M-49 113 Q-4 130 60 115',gold,2);
  for(let i=0;i<3;i++){
    const y=76+i*15;
    line('M9 '+y+' Q28 '+(y+5)+' 44 '+y,gold,1.7);stud(p,10,y,3.35);stud(p,41,y,3.2);
  }
  line('M-29 108 C-5 96 -35 83 -18 72 C-7 64 0 83 -10 82 Q-16 81 -12 76 M-14 100 Q-39 83 -25 70 M-17 92 Q-12 97 -7 90 M-12 106 Q-1 94 0 103',gold,2.4);
  star(c,p,-9,62,6);
}

// The collar facing sits on the skin side of the shoulder seam. Keep
// the clasp rigid, even when the cloth below it stretches.
export function frontTrim(c,look,warp) {
  const p=paint(c);
  const seam='M-23 10 Q-9 15 22 22 Q29 23 33 16';
  p.line(seam,look.ink,2.2);
  p.line('M-22 12 Q-7 18 21 24 Q30 25 34 18',
      [deep,'#b75334','#66612b',gold,gold][look.i],1.45);
  if(look.i!==4)return;
  local(c,...warp(25,31),0,()=>{
    const {path,grad,dot,line}=paint(c);
    path('M-6 -6 Q-21 -15 -24 -4 Q-29 20 -3 8 L11 24 L8 9 Q21 15 20 1 Q19 -11 6 -5 Z',
      grad(0,-13,0,15,'#ffd679','#fff0ae','#c28329'),'#5a243b',1.55);
    line('M-19 -4 Q-10 -4 -6 2 M9 2 L16 -2 M-16 7 L-9 3','#c48536',1.25);
    dot(0,0,8,8,gold,'#9a4930',1.6);
    dot(0,0,5.3,5.6,grad(-2,-6,2,6,'#7ef7e7','#00557a'));dot(-2,-2,2,1.7,'white');
  });
}

export function jacket(c,look,deform,swing=0) {
  const p=paint(c,deform),{path,line,grad,inside}=p;
  const {light,base,dark,ink}=look;
  const shape='M-21 8 Q-44 10 -54 33 Q-55 59 -51 77 Q-56 108 -60 119 Q-41 131 1 131 Q42 131 58 124 L56 105 C61 89 70 63 55 39 Q46 21 27 12 Q10 14 -21 8 Z';
  path(shape,grad(-56,70,61,52,dark,base,light,base,dark),ink,3);
  inside(shape,()=>{
    [sailor,bowling,ranger,night,royal][look.i](c,p);
    path('M-51 54 Q-22 89 17 93 Q-8 101 -49 85 Q-16 102 -5 107 Q-46 100 -59 112 L-66 80 Z','#21183130');
    path('M57 75 Q46 93 10 101 Q55 98 61 90 Z','#1a13341e');
    path('M-65 108 Q-10 134 67 112 L67 139 L-65 136 Z',grad(2,109,1,132,'#1e113200','#1e113248'));
    path('M-50 17 Q-1 41 62 28 L50 -10 L-40 -17 Z',grad(0,4,2,42,'#36102887','#2b102100'));
    line('M-52 120 Q-7 134 56 122','#fffcf271',1.1);
    line('M-12 91 Q10 89 26 82','#fffeff3a',2);
    // Shirt folds and highlights stay behind the loose scarf.
    if(look.i===0)sailorTie(c,p,swing);
  });
}

// The cuff is always carried by the upper arm; elbow rotation only changes
// the inner fold. Its end sits on top of continuous skin, hiding the joint.
export function sleeve(c,look,near,fold=0) {
  const {base,light,dark,ink,trim,i}=look;
  const p=paint(c),{path,line,dot,grad,inside}=p;
  const shape='M-27 30 C-28 -1 -22 -26 0 -27 C21 -28 26 -12 28 28 Q4 38 -27 30 Z';
  path(shape,grad(-26,6,24,-3,dark,base,light,base,dark),ink,2.1);
  inside(shape,()=>{
    path('M-29 14 Q-23 -21 8 -28 L-32 -36 Z','#ffffff40');
    path('M-24 34 Q-14 10 -18 1 Q-3 25 -13 33 Z','#26173725');
    path('M13 34 Q22 18 20 -1 Q34 23 25 32 Z','#20133750');
    if (fold>0) {
      c.save();c.globalAlpha*=Math.min(1,fold);
      path('M28 4 Q19 14 1 17 Q16 18 28 15 Z','#27172b4b');
      line('M11 17 Q18 17 25 14','#fff8e34c',1.25);
      c.restore();
    }
    if(i===1)path('M-34 19 Q0 26 38 17 L38 38 L-38 40 Z',deep);
    if(i===2)path('M-32 19 Q1 27 36 18 L37 33 L-33 37 Z','#595a32');
    if(i===4)path('M-34 13 Q5 24 36 13 L36 41 L-35 39 Z','#4a1b56');
    line('M-29 25 Q-4 33 31 23',trim,i===0?5:2.3);
    if(i===0||i===4)line('M-29 18 Q-4 26 31 16',i===0?deep:trim,2);
    path('M-29 28 Q-1 35 30 25 L30 36 L-29 40 Z','#140b3133');
    if(!near){path(shape,'#3610301c');return}
    if(i===2) {
      dot(0,-1,14,14,'#675626',gold,1.65);
      dot(0,-1,11.5,11.5,'#a68844','#423522',.9);
      local(c,0,-1,.34,()=>star(c,p,0,0,13.5,4,pearl));
      star(c,p,0,-1,8,4,'#e5a534');dot(0,-1,2,2,'#735231');
    }
    if(i===1){
      dot(1,-1,12,12,pearl,deep,1.8);
      line('M-9 -6 Q1 -3 -7 8 M10 -7 Q1 -4 8 8','#d54433',1.45);
      dot(1,-1,10,10,null,'#cf622a',.8);
    }
    if(i===3){star(c,p,1,-3,12);star(c,p,-11,8,4);star(c,p,14,4,5)}
    if(i===4){line('M-12 -2 L-11 6 L11 6 L12 -2 L5 1 L0 -9 L-5 1 Z',gold,2.5);stud(p,0,-10,2)}
  });
}

export function pattern(nearLift,farLift,bodyTwist,shoulderRise=0) {
  return lattice(126,126,6,7,(x,y)=>{
    const t=y/128, armWeight=Math.exp(-(((y-38)/42)**2));
    const lift=nearLift*Math.max(0,-x/60)+farLift*Math.max(0,x/60);
    // Anchor the collar, blending outwards across the shoulder and down
    // into the torso. Only the outside edge carries the full arm pull.
    const d=Math.min(1,Math.max(0,(Math.abs(x)-23)/38,(y-30)/43));
    const weight=d*d*(3-2*d);
    // Pull only the two outer columns toward the sleeve. Anchor the collar and hem.
    const pull=x < -21 && y<90 ? .7*shoulderRise*Math.min(1,(-x-21)/21)*(1-y/90)**2 : 0;
    return [x - .3*pull + weight*(Math.sin(t*Math.PI)*bodyTwist + 2*lift*armWeight),
      y - pull + weight*(-7*lift*armWeight - 3.5*lift*t*t + x*bodyTwist*.012*t)];
  });
}
