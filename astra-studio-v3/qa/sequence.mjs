// Native 24 Hz timing, with fine substeps to catch discontinuities between frames.
import assert from 'node:assert/strict'
import {periods,pose} from '../src/motion.js'
import {expressionAt} from '../src/head.js'
import {playlist,sampleSequence} from '../src/sequence.js'
import {writeFileSync} from 'node:fs'

assert.deepEqual(playlist,['idle','walk','walk','run','run','jump'])
const frames=playlist.map(action=>Math.round(24*periods[action]))
assert.deepEqual(frames,[48,18,18,18,18,28])
const sub=128,distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const peak=()=>({value:0})
const result={frames,sub,units:'Native px and px/s. Frame numbers within each segment start at zero.',
  altered:[],cutSteps:[],peakSpeed:peak(),peakStride:peak(),peakBoneError:peak(),
  cutSpeed:peak(),cutStride:peak(),penetration:peak(),forwardSlip:peak(),faceStep:peak()}
const record=(item,value,joint,segment,frame)=>{
  assert(Number.isFinite(value))
  if(value>item.value)Object.assign(item,{value,joint,segment,frame})
}
function points(body) {
  const out={hip:body.hip,neck:body.neck,head:body.head}
  for(const side of ['near','far']){
    const limb=body[side],a=limb.footAngle
    for(const k of ['wrist','elbow','shoulder','knee','ankle'])out[side+'.'+k]=limb[k]
    out[side+'.toe']=[limb.ankle[0]+42*Math.cos(a)-31*Math.sin(a),
      limb.ankle[1]+42*Math.sin(a)+31*Math.cos(a)]
  }
  return out
}
let prev,prevFace,lastFrame
const contacts={}
const rearBoot=[],leadingBoot=[]
const gather=[]
const backswing=[]
for(let i=0;i<=playlist.length;i++){
  const segment=i%playlist.length,action=playlist[segment],n=frames[segment]
  const changed=[]
  for(let j=0;j<(i===playlist.length?1:n*sub);j++){
    const frame=j/sub,t=frame/n
    // The native jump has intentionally faster extension and landing. Keep
    // it in the overall extrema but bound the transitions independently.
    const inCut=segment!==5||frame<=3
    const {body,face}=sampleSequence(segment,t)
    const cur=points(body)
    if((segment===4 && frame>=12)||(segment===5 && frame<=3)){
      const {shoulder,elbow,wrist}=body.near
      const angle=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI
      const forearm=angle(elbow,wrist)
      backswing.push({shoulder,elbow,wrist,forearm,bend:forearm-angle(shoulder,elbow),
        fist:wrist.map((v,k)=>v+14*(v-elbow[k])/44)})
    }
    if((segment===4 && frame>=15)||(segment===5 && frame<=3)){
      const {far:{elbow,wrist},neck:[x,y],headAngle:a}=body
      const fist=wrist.map((v,d)=>v+14*(v-elbow[d])/44)
      // A fixed point on the lower cheek in neck-local coordinates.
      const chin=[x+90*Math.cos(a)+9*Math.sin(a),y+90*Math.sin(a)-9*Math.cos(a)]
      // Fixed eye landmark in head space. The painted lid can close.
      const eye=[x+50.5*Math.cos(a)+64*Math.sin(a),y+50.5*Math.sin(a)-64*Math.cos(a)]
      gather.push({fist,wrist,elbow,pitch:a,eye,gap:distance(fist,chin)})
    }
    if((segment===4 && frame>=12)||(segment===5 && frame<=3)){
      const {ankle:[x,y],footAngle:a}=body.far
      const heel=[x-17*Math.cos(a)-31*Math.sin(a),y-17*Math.sin(a)+31*Math.cos(a)]
      rearBoot.push({heel,toe:cur['far.toe'],ankle:body.far.ankle,knee:body.far.knee,roll:a*180/Math.PI})
    }
    if(j%sub===0){
      const raw={body:pose(action,t),face:expressionAt(action,t)}
      if(JSON.stringify(raw)!==JSON.stringify({body,face}))changed.push(frame)
      // Neither the jump from push-off through recovery nor a full
      // unmodified walking lap can be affected by the transitions.
      if(segment===1 || segment===5&&frame>=3)assert.deepEqual({body,face},raw)
      if(lastFrame){
        const cut=peak()
        for(const k of Object.keys(cur)){
          const d=distance(cur[k],lastFrame[k])
          record(result.peakStride,d,k,segment,frame)
          if(inCut)record(result.cutStride,d,k,segment,frame)
          if(!j)record(cut,d,k,segment,frame)
        }
        if(!j)result.cutSteps.push(cut)
      }
      lastFrame=cur
    }
    if(prev){
      for(const key of Object.keys(cur)){
        const speed=24*sub*distance(cur[key],prev[key])
        record(result.peakSpeed,speed,key,segment,frame)
        if(inCut)record(result.cutSpeed,speed,key,segment,frame)
      }
      for(const key of Object.keys(face))
        record(result.faceStep,Math.abs(face[key]-prevFace[key]),key,segment,frame)
    }
    prev=cur;prevFace=face
    const bone=(name,len,target)=>record(result.peakBoneError,Math.abs(len-target),name,segment,frame)
    bone('spine',distance(body.hip,body.neck),128)
    for(const side of ['near','far']){
      const l=body[side],a=l.footAngle,pivot=a<0?-17:42
      bone(side+'.upperArm',distance(l.shoulder,l.elbow),55)
      bone(side+'.forearm',distance(l.elbow,l.wrist),44)
      for(const k of ['hip','ankle'])bone(side+'.knee-'+k,Math.hypot(distance(l.knee,l[k]),l.kneeDepth),74)
      const gap=(side==='near'?710:698)-l.ankle[1]-31*Math.cos(a)-pivot*Math.sin(a)
      record(result.penetration,-gap,side,segment,frame)
      // Remove the boot's own roll. A planted sole can only move
      // backward on the treadmill or remain still during the gather.
      const x=l.ankle[0]-31*Math.sin(a)-pivot*(1-Math.cos(a))
      if(gap<1e-7&&contacts[side]!=null)
        record(result.forwardSlip,(x-contacts[side])*sub*24,side,segment,frame)
      if(side==='near' && ((segment===4 && frame>=12)||(segment===5 && frame<=3)))
        leadingBoot.push({gap,x,ankle:l.ankle,knee:l.knee})
      contacts[side]=gap<1e-7?x:null
    }
  }
  if(i<playlist.length)result.altered.push(changed)
}
// One trailing swing across two clips. Frame zero is Kling 63. Bound the
// heel as well as the toe, since rotation can hide an abrupt stop at either end.
assert.equal(rearBoot.length,9*sub+1)
const at=f=>rearBoot[(6+f)*sub]
const gaps=[0,1,2,3].map(f=>698-at(f).toe[1])
assert.ok(at(0).ankle[0]<187 && gaps[0]>40 && gaps[1]>22 && gaps[2]>5 && Math.abs(gaps[3])<1e-6)
assert.ok(at(-3).toe[0]<at(-3).ankle[0],'trailing shoe turns forward too early')
// Check rotation independently of translation. A fast toe roll can be
// hidden by slowing the ankle down for the same few substeps.
const rollRate=rearBoot.slice(1).map((p,i)=>(p.roll-rearBoot[i].roll)*sub)
const roll={
  speed:Math.max(...rollRate.map(Math.abs)),
  acceleration:Math.max(...rollRate.slice(1).map((v,i)=>Math.abs(v-rollRate[i])*sub))
}
assert.ok(rollRate.slice(4*sub).every(v=>v<=1e-6) && roll.speed<26 && roll.acceleration<34,
  'trailing boot reverses or rotates too quickly')
const diff=p=>p.slice(1).map(([x,y],i)=>[(x-p[i][0])*sub,(y-p[i][1])*sub])
const peakNorm=p=>Math.max(...p.map(v=>Math.hypot(...v)))
// The lead sole touches down halfway between 55 and 56. After removing
// rotation around the pivot it should slow continuously into the crouch.
assert.equal(leadingBoot.length,9*sub+1)
const landing=leadingBoot.findIndex(p=>p.gap<1e-7)
assert.equal(landing,4.5*sub)
const stance=leadingBoot.slice(landing)
assert.ok(stance.every(p=>Math.abs(p.gap)<1e-7),'leading foot lifts during the gather')
const drift=stance.slice(1).map((p,i)=>(stance[i].x-p.x)*sub)
assert.ok(Math.max(...drift)<21,'leading sole retreats too quickly after contact')
assert.ok(drift.every((v,i)=>v>=-1e-6 && (!i || v<=drift[i-1]+1e-6)),
  'leading sole accelerates or reverses after contact')
const leadPeaks={}
for(const joint of ['ankle','knee']){
  const v=diff(leadingBoot.map(p=>p[joint]))
  const speed=peakNorm(v),acceleration=peakNorm(diff(v))
  assert.ok(speed<35 && acceleration<26,'leading '+joint+' snaps during the last stride')
  leadPeaks[joint]={speed,acceleration}
}
result.leadingBoot={units:'px/frame and px/frame² at 24 Hz',peakDrift:Math.max(...drift),leadPeaks}
// The shared jump pose contributes to the last six running frames.
// Check both sides of the join, including the last substeps before 66.
assert.equal(backswing.length,9*sub+1)
const nearPeaks={}
for(const joint of ['elbow','wrist','fist']){
  const v=diff(backswing.map(p=>p[joint]))
  const turns=[0,1].map(axis=>{
    const signs=v.map(p=>Math.sign(p[axis])).filter(Boolean)
    return signs.filter((s,i)=>i && s!==signs[i-1]).length
  })
  assert.deepEqual(turns,joint==='elbow'?[3,4]:[3,3],joint+' turns during the backswing')
  const acceleration=peakNorm(diff(v))
  assert.ok(acceleration<(joint==='elbow'?51:78),joint+' snaps before the shared crouch')
  nearPeaks[joint]={acceleration,turns}
}
// Near shoulder and projected fist at 63–65. The hand tracks the reference
// while the elbow closes just once on the way to the shared crouch.
const approach=[6,7,8].map(i=>backswing[i*sub])
assert.ok(approach.every(({shoulder,fist},i)=>Math.abs(shoulder[1]-[470,483,506][i])<3 &&
  Math.abs(fist[1]-[461,455,453][i])<[4,4,3][i]),'shoulder or fist drifted during the gather')
const angular={}
for(const joint of ['forearm','bend']){
  const speed=backswing.slice(1).map((p,i)=>(p[joint]-backswing[i][joint])*sub)
  const signs=speed.map(Math.sign).filter(Boolean)
  const turns=signs.filter((s,i)=>i && s!==signs[i-1]).length
  const acceleration=Math.max(...speed.slice(1).map((v,i)=>Math.abs(v-speed[i])*sub))
  assert.ok(turns<=(joint==='bend'?1:3) && acceleration<(joint==='bend'?60:45),joint+' reverses or snaps')
  angular[joint]={turns,acceleration}
}
result.backswing={units:'px/frame² and degrees/frame² at 24 Hz, direction changes',nearPeaks,angular,approach}
const limits={}
for(const joint of ['ankle','toe','heel','knee']){
  const velocity=diff(rearBoot.map(p=>p[joint]))
  const speed=peakNorm(velocity),acceleration=peakNorm(diff(velocity))
  const step=distance(at(-1)[joint],at(0)[joint])
  limits[joint]={speed,acceleration,step}
  assert.ok(step<29,joint+' moves too far between the final running step and jump')
  assert.ok(speed<65 && acceleration<50,joint+' snaps in the run-to-jump transition')
  if(joint==='knee'){
    const swing=velocity.slice(5*sub)
    const vertical=swing.map(([,vy])=>Math.sign(vy)).filter(Boolean)
    assert.ok(swing.every(([vx])=>vx>0),'rear knee doubles back during the gather')
    assert.deepEqual(vertical.filter((v,i)=>!i||v!==vertical[i-1]),[1,-1],
      'rear knee should dip once as it passes the shin')
    continue
  }
  assert.ok(velocity.slice(5*sub).every(([vx,vy])=>vx>=-1e-6 && vy>=-1e-6),
    joint+' reverses before landing')
}
result.rearBoot={units:'px, px/frame and px/frame² at 24 Hz',gaps,peaks:limits,
  roll:{units:'degrees/frame and degrees/frame²',...roll}}
// Track the nod and arm together. The unmodified jump has a small inward
// velocity at the join, so bound the overshoot rather than locking the hand.
assert.equal(gather.length,6*sub+1)
assert.ok(gather.every((p,i)=>!i || p.pitch>=gather[i-1].pitch),'head lifts during compression')
// The head continues forward into the blink, then settles back once
// before meeting the standing pose. Check between frames as well.
const eyeVelocity=diff(gather.map(p=>p.eye))
const eyeTurns=eyeVelocity.flatMap(([x],i)=>i && x*eyeVelocity[i-1][0]<0?[i/sub-3]:[])
assert.ok(eyeVelocity.every(([,y])=>y>0) && eyeTurns.length===2 &&
  eyeTurns[0]>0 && eyeTurns[0]<1 && eyeTurns[1]>2 && eyeTurns[1]<3,
  'eye landmark lifts or turns too early in the crouch')
const eyeSpeed=peakNorm(eyeVelocity),eyeAcceleration=peakNorm(diff(eyeVelocity))
assert.ok(eyeSpeed<22 && eyeAcceleration<44,'head snaps through the blink')
const gapsAtJump=gather.slice(3*sub).map(p=>p.gap)
const overshoot=Math.max(...gapsAtJump)-gapsAtJump.at(-1)
assert.ok(Math.min(...gapsAtJump)>14 && gapsAtJump[sub]<28 && gapsAtJump[2*sub]<41 &&
  overshoot<3.5,'far fist leaves the cheek too early or swings back')
const armPeaks={}
for(const joint of ['elbow','wrist','fist']){
  const velocity=diff(gather.map(p=>p[joint]))
  const speed=peakNorm(velocity),acceleration=peakNorm(diff(velocity))
  armPeaks[joint]={speed,acceleration}
  assert.ok(speed<38 && acceleration<(joint==='elbow'?42:55),joint+' snaps during compression')
}
result.gather={units:'degrees, px, px/frame and px/frame² at 24 Hz',
  eyeTurns,eyeSpeed,eyeAcceleration,
  pitch:gather.filter((_,i)=>i%sub===0).map(p=>p.pitch*180/Math.PI),
  chinDistance:gapsAtJump.filter((_,i)=>i%sub===0),overshoot,armPeaks}
console.log(JSON.stringify(result,null,2))
writeFileSync(new URL('./sequence.json',import.meta.url),JSON.stringify(result,null,2)+'\n')
assert(result.peakBoneError.value<1e-6&&result.penetration.value<1e-6)
assert(result.cutSpeed.value<1800&&result.cutStride.value<65)
assert(result.forwardSlip.value<1e-6)
assert(result.faceStep.value<.04)
for(const step of result.cutSteps){
  assert(step.value<(step.segment%2?40:55))
}
