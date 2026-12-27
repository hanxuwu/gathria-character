import {sampleSequence} from './sequence.js';
import {paint,local,bone,angle,len} from './paint.js';
import {jacket,sleeve,pattern,frontTrim} from './wardrobe.js';
import {drawHead,expressionAt} from './head.js';
import {pose} from './motion.js';

const skinInk='#682424', shoeInk='#361f2e', gold='#ffda81';
function shoe(c,look,far) {
  const {path,line,grad,dot}=paint(c);
  const colors={
    ivory:['#fffefd','#fff0e3','#dcbfbf','#aa8075','#695369'],
    red:['#fff7e5','#fff0dd','#e9b0a2','#b77864','#bb402c'],
    brown:['#d98651','#ae5f32','#804327','#673523','#4c271e'],
    navy:['#47578e','#243864','#1a2545','#0e1432',gold],
  }[look.boot], [hi,mid,lo,bottom,stripe]=colors;
  const sole=look.boot==='ivory'||look.boot==='red';
  path('M-24 9 Q-28 26 -19 29 Q-13 31 22 30 C38 30 41 31 44 27 Q48 21 49 14 L37 10 Z',
       grad(0,11,0,31,lo,sole?'#ffede0':'#875236',sole?'#c19288':'#402323'),shoeInk,2.6);
  path('M-24 18 Q-26 -8 -19 -19 Q0 -12 18 -16 L28 1 C35 4 52 5 49 16 Q45 26 14 25 Q-19 25 -24 18 Z',
       grad(0,-14,4,26,bottom,mid,hi,mid,lo),shoeInk,2.3);
  line('M-22 20 Q5 31 44 23',sole?'#fff7f2':'#d9905d',1.7);
  path('M-21 -9 Q10 -1 21 -8 L30 4 Q14 1 3 16 L-20 14 Z',
       grad(-5,-10,-6,16,'#32152866','#42306913'),null);
  line('M4 17 Q13 2 30 4',stripe,1.55);
  line('M14 0 L25 -1 M18 5 L29 3',sole?'#a8745d':'#4b2530',2.9);
  line('M14 -1 L25 -2 M18 4 L29 2',sole?'#fff9e8':gold,1.9);
  if(look.i===1)line('M-12 -1 L0 8 L10 -2',stripe,5.5);
  if(look.i===3||look.i===4){line('M-22 1 L11 1',gold,2.5);dot(2,1,3.6,3.2,gold,shoeInk)}
  if(look.i===2)line('M-18 27 L-16 28 M-9 28 L-6 30 M-2 28 L0 30 M8 28 L10 30 M19 28 L21 29','#4e3023',2);
  dot(38,10,8,2.4,'#fff9f057',null,0,.2);
  if(far)path('M-23 7 Q-23 27 44 22 Q39 30 -18 24 Z','#24102e1d');
}

function leg(c,l,look,far) {
  const {leg,shade}=look;
  const p=paint(c);
  const stroke=far?'#171629':'#16162b';
  local(c,...l.ankle,0,()=>{
    // Anchor the outer heel or toe. Project horizontally in screen
    // space so shoe pitch cannot lift or lower the sole.
    if(l.bootProfile){
      const pivot=far ? 45 : -30;
      c.transform(1+l.bootProfile,0,0,1,-pivot*l.bootProfile+(l.bootShift||0),0);
    }
    if(l.footAngle)c.rotate(l.footAngle);
    shoe(c,look,far);
  });
  // Let the back of the trouser leg billow while the pocket, front
  // edge and knee stay on the bone. At rest the back is a straight line.
  const slack=l.drape || 0;
  // The far leg folds behind the near knee. Let the extra fabric
  // continue down the calf and taper it before the shoe opening.
  const shinScale=1-(l.hemRise||0)/72;
  const calf=far ? slack*.75 : 0;
  const hem=far ? slack*.25 : 0;
  // Take in just the front outline, keeping the seam and cuff fixed.
  const pinch=l.tension||0;
  // Let the cloth follow the kneecap while it draws in below the bend.
  const fold=l.kneeFold||0;
  const kneeInset=pinch-.5*fold;
  const seat=29+slack*.35;
  const back=slack ? `C${-24-5/3-slack*.75} 46 ${-29+5/3-slack} 23 -${seat} 0 Z` : 'Z';
  // Joined thigh and shin outlines are laid down before the fabric fill.
  for(let pass=0;pass<2;pass++){
    const draw=(a,b,upper)=>bone(c,a,b,d=>{
      // Keep the shin attached at the knee as the cuff lifts off the boot.
      c.scale(1,(upper ? d : d*shinScale)/72);
      const {path,grad,line,dot}=paint(c);
      const shape=upper?
        `M-${seat} 0 Q-26 -27 0 -28 Q${33-pinch} -26 ${32-pinch} 2 C${31-pinch+fold} 34 ${26-pinch+fold} 48 ${23-kneeInset} 72 Q21 94 1 95 C-23 95 -23 79 -24 69 `+back:
        `M-24 -3 Q-20 -24 1 -23 Q${22-kneeInset} -18 ${23-kneeInset} -3 Q${25-pinch-fold} 24 ${20-2*pinch} 53 L23 62 Q15 73 -19 68 Q-23 65 ${-20-hem} 55 C${-25-calf} 30 ${-26-calf} 14 -24 -3 Z`;
      if(!pass){path(shape,stroke,stroke,4.2);return}
      path(shape,far?grad(-30,0,31,6,stroke,shade,leg,shade):grad(-31-(upper?slack*.45:0),0,32,3,shade,leg,leg,shade));
      if(upper) {
        line('M-13 2 L-12 51 Q-10 62 -13 69','#fbdabe19',1.2);
        path(`M-${seat+1} -4 Q-3 20 ${30-pinch} 8 L${30-pinch} -4 Q-2 -15 -${seat+1} -4 Z`,'#0b0d2b50');
        path('M-22 49 Q-4 63 12 53 L-21 60 Z','#09062237');
        if(look.i===2) {
          path('M-19 14 L12 15 L11 40 Q-7 47 -18 38 Z','#76563f','#462c27',1.4);
          path('M-20 14 L13 14 L12 22 L-5 26 L-20 21 Z','#997659','#452b28',1.4);dot(-4,21,2.6,2.2,gold);
        }
      } else {
        path('M-24 21 Q-9 19 9 3 Q-3 17 -22 29 M-17 47 Q-8 40 22 39 Q-7 44 -17 47 M-20 57 Q-4 63 20 55 Q0 68 -20 60','#0e0c262f');
        line('M-19 62 Q-8 69 20 62','#ffffff22',1.5);
        line('M-21 60 Q-22 65 -15 67 M-20 22 Q-11 24 -1 18','#ffffff12',2.2);
      }
    });
    draw(l.hip,l.knee,true);draw(l.knee,l.ankle,false);
    if(pass)p.dot(...l.knee,22,21,p.rad(...l.knee,21,leg+'66',leg+'00'));
  }
  if(look.i>=3) {
    // Run one seam along both bones, rounding its bend inside the knee.
    const point=(a,b,t)=>{
      const dx=b[0]-a[0], dy=b[1]-a[1], k=-9/len(a,b);
      return [a[0]+dx*t-dy*k,a[1]+dy*t+dx*k];
    };
    const thigh=t=>point(l.hip,l.knee,t), shin=t=>point(l.knee,l.ankle,t*shinScale);
    const seam=new Path2D();
    seam.moveTo(...thigh(.03));seam.lineTo(...thigh(.72));
    seam.bezierCurveTo(...thigh(1.06),...shin(-.06),...shin(.28));
    seam.lineTo(...shin(.81));
    p.line(seam,(look.i===4?'#e3ab69':'#6c82bf')+(far?'9a':'e8'),2.3);
  }
}
function fingers(c,far,clench) {
  const {path,grad,line,rad,dot}=paint(c);
  c.scale(far?.87:1,1-clench*.07);
  const hand='M-15 -4 Q-26 7 -21 21 C-19 28 -15 31 -11 30 Q-5 36 1 32 Q8 36 13 30 Q23 30 21 20 Q29 12 15 -5 Z';
  path(hand,grad(-4,-6,6,36,'#ffc299','#ffcfaa','#ffb485','#e46646'));
  path('M-14 -4 Q-26 7 -21 21 C-19 28 -15 31 -11 30 Q-5 36 1 32 Q8 36 13 30 Q23 30 21 20 Q29 12 15 -5',null,skinInk,2.25);
  dot(-5,11,16,13,rad(-5,9,18,'#ffe3bd','#ffdab500'));
  line('M-11 30 Q-15 26 -13 20 M1 32 Q-3 27 -2 22 M13 30 Q9 27 10 21','#9d3a2e',1.6);
  path('M19 22 Q14 27 9 21 C4 17 7 9 12 7 Q20 4 21 12 Z',grad(4,10,21,23,'#ff9965','#ffd4ae','#ec885d'));
  line('M21 20 Q16 25 12 22 Q6 19 10 13','#96392a',1.6);
  line('M-7 23 Q-4 25 -4 28 M4 25 L7 28','#ffe0bf',2.4);
}
function arm(c,l,look,far) {
  const {shoulder:a,elbow:b,wrist:d}=l;
  const rot=angle(b,d);
  const bend=Math.max(0,Math.min(1,(1-Math.cos(angle(a,b)-rot))*.94));
  for(let pass=0;pass<2;pass++) {
    const part=(start,end,upper)=>bone(c,start,end,dist=>{
      c.scale(1,dist/(upper?55:44));
      const {path,grad,rad}=paint(c);
      const shape=upper?'M-21 6 Q0 -14 20 6 L19 55 C19 77 -20 79 -20 55 Z':
        'M-20 0 C-20 -23 19 -24 19 0 C23 23 14 30 16 48 Q4 55 -15 47 Q-20 25 -20 0 Z';
      const skin=path(shape,pass?grad(-21,0,21,1,far?'#db6244':'#ed825b',far?'#ffb781':'#ffbf91',far?'#ffbd8c':'#ffd4ad','#ffb58a','#e67346'):skinInk,pass?null:skinInk,4.1);
      if(pass) {
        // Both bone ends share a single highlight centred on the joint.
        const joint=rad(0,upper?55:0,27,far?'#ffb485b0':'#ffd0a5b0',
          [.60,far?'#ffb485bf':'#ffbf93bf'],[.78,'#ffb58a72'],'#ffb58a00');
        path(skin,joint);
      }
    });
    part(a,b,true);part(b,d,false);
  }
  // At deep flexion the near fist passes in front of its cuff.
  if(far)local(c,...d,rot,()=>fingers(c,far,bend));
  bone(c,a,b,()=>{
    const p=paint(c);
    // Feather the contact shadow within the upper arm. A hard edge here
    // becomes visible across the forearm as it folds back under the cuff.
    c.save();
    c.scale(1,.7);
    p.dot(0,40,19,19,p.rad(0,40,19,'#64102ac4','#9e232400'));
    c.restore();
    sleeve(c,look,!far,bend);
  });
  if(!far)local(c,...d,rot,()=>fingers(c,far,bend));
}

function skeleton(c,pose,warp,rot) {
  c.save();
  c.lineWidth=2.5;c.strokeStyle='#37f9ea';c.fillStyle='#13292d';
  c.lineJoin='round';c.lineCap='round';c.shadowColor='#071d46';c.shadowBlur=3;
  local(c,...pose.neck,rot,()=>{
    const grid=warp.points;
    c.strokeStyle='#7df1e4bd';c.lineWidth=1;
    for(const row of [...grid,...grid[0].map((_,i)=>grid.map(r=>r[i]))]){
      c.beginPath();row.forEach(p=>c.lineTo(...p));c.stroke();
    }
  });
  const chain=(...pts)=>{
    c.beginPath();pts.forEach(p=>c.lineTo(...p));c.stroke();
    pts.forEach(p=>{c.beginPath();c.arc(...p,4.2,0,Math.PI*2);c.fill();c.stroke()});
  };
  const head=pose.head??pose.neck;
  chain(pose.hip,pose.neck,[head[0]+Math.sin(pose.headAngle)*100,head[1]-Math.cos(pose.headAngle)*100]);
  for(const l of [pose.far,pose.near]){
    chain(pose.hip,l.hip,l.knee,l.ankle,[l.ankle[0]+40*Math.cos(l.footAngle),l.ankle[1]+40*Math.sin(l.footAngle)]);
    chain(pose.neck,l.shoulder,l.elbow,l.wrist);
  }
  c.restore();
}

// Stateful playback and deterministic sampling (exports) use this same renderer.
export function drawCharacter(c,body,look,options={}) {
  const {neck,hip,near,far,headAngle,hair}=body;
  const rot=angle(neck,hip);
  const lift=l=>Math.max(0,1-(l.elbow[1]-l.shoulder[1])/55);
  const warp=pattern(lift(near),lift(far),(near.shoulder[0]-neck[0]+31)*.11,body.shoulderRise);
  c.save();
  if(options.flip){c.translate(512,0);c.scale(-1,1)}
  leg(c,far,look,true);
  // In profile the returning hand passes behind the pelvis and near thigh.
  arm(c,far,look,true);
  const {dot,grad,path,rad}=paint(c);
  dot(hip[0],hip[1]+5,53,34,grad(...hip,hip[0]+15,hip[1]+37,look.leg,look.shade),look.shade,1.8);
  leg(c,near,look,false);
  local(c,...neck,rot,()=>{
    jacket(c,look,warp,body.scarf??hair);
    path('M-22 -31 Q-14 -2 -24 10 Q-9 15 22 22 Q30 22 33 16 L25 9 L26 -30 Z',grad(0,-2,0,21,'#872331','#ed885e','#ffc69e'),skinInk,1.8);
    path('M-16 5 Q-2 8 21 8 L27 13 Q5 15 -16 5 Z','#be492c48');
    frontTrim(c,look,warp);
  });
  arm(c,near,look,false);
  local(c,...(body.head??neck),headAngle,()=>drawHead(c,{...options,bounce:hair}));
  if(options.bones)skeleton(c,body,warp,rot);
  c.restore();
}
export function drawFrame(c,action,t,look,options={}) {
  const phase=t-Math.floor(t);
  if(options.segment!=null){
    const {body,face}=sampleSequence(options.segment,phase);
    return drawCharacter(c,body,look,{...face,...options});
  }
  const body=pose(action,phase);
  drawCharacter(c,body,look,{...expressionAt(action,phase),...options});
}
export function thumbnail(c,look) {
  c.save();
  c.translate(96,18);
  const fixed=pattern(.25,.25,0);
  local(c,48,38,-.60,()=>sleeve(c,look,false));
  jacket(c,look,fixed);
  frontTrim(c,look,fixed);
  local(c,-49,39,.61,()=>sleeve(c,look,true));
  c.restore();
}
