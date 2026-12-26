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
  const out={hip:body.hip,neck:body.neck}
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
const rearBoot=[]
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
      const {ankle:[x,y],footAngle:a}=body.far
      const heel=[x-17*Math.cos(a)-31*Math.sin(a),y-17*Math.sin(a)+31*Math.cos(a)]
      rearBoot.push({heel,toe:cur['far.toe'],ankle:body.far.ankle})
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
assert.ok(at(0).ankle[0]<205 && gaps[0]>40 && gaps[1]>20 && gaps[2]>4 && Math.abs(gaps[3])<1e-6)
assert.ok(at(-3).toe[0]<at(-3).ankle[0],'trailing shoe turns forward too early')
const diff=p=>p.slice(1).map(([x,y],i)=>[(x-p[i][0])*sub,(y-p[i][1])*sub])
const peakNorm=p=>Math.max(...p.map(v=>Math.hypot(...v)))
const limits={}
for(const joint of ['ankle','toe','heel']){
  const velocity=diff(rearBoot.map(p=>p[joint]))
  const speed=peakNorm(velocity),acceleration=peakNorm(diff(velocity))
  limits[joint]={speed,acceleration}
  assert.ok(speed<65 && acceleration<50,joint+' snaps in the run-to-jump transition')
  assert.ok(velocity.slice(5*sub).every(([vx,vy])=>vx>=-1e-6 && vy>=-1e-6),
    joint+' reverses before landing')
}
result.rearBoot={units:'px, px/frame and px/frame² at 24 Hz',gaps,peaks:limits}
console.log(JSON.stringify(result,null,2))
writeFileSync(new URL('./sequence.json',import.meta.url),JSON.stringify(result,null,2)+'\n')
assert(result.peakBoneError.value<1e-6&&result.penetration.value<1e-6)
assert(result.cutSpeed.value<1800&&result.cutStride.value<65)
assert(result.forwardSlip.value<1e-6)
assert(result.faceStep.value<.04)
for(const step of result.cutSteps){
  assert(step.value<(step.segment%2?40:55))
}
