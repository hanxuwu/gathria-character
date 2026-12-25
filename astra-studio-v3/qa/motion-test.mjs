import {pose,periods,gait} from '../src/motion.js'
import {strict as assert} from 'node:assert'
const N=6000
const dist=([x,y],[a,b])=>Math.hypot(x-a,y-b)
for(const action in periods) {
  assert.deepEqual(pose(action,0),pose(action,1))
  for(const key of ['near','far']) {
    const floor=key==='near'?710:698
    const stride=gait[action]?.stride || 0
    const duty=gait[action]?.duty || 1
    const strike=stride?((gait[action].strike+(key==='near'?0:.5))%1):0
    let short=Infinity,long=0,at=0,err=0,slip=0,air=Infinity,top=Infinity,speed=0,prev
    for(let i=0;i<N;i++) {
      const t=i/N,p=pose(action,t+strike),leg=p[key]
      assert.ok(Math.abs(p.hair)<=1)
      const {knee,kneeDepth,hip,ankle,footAngle:f,elbow,shoulder,wrist}=leg
      const d=dist(hip,ankle)
      if(action==='idle') {
        const bend=dist(knee,hip.map((v,i)=>(v+ankle[i])/2))
        assert.ok(bend>4&&bend<8,"Rest knee offset must stay subtle")
      }
      short=Math.min(short,d)
      if(d>long){long=d;at=t}
      if(prev) speed=Math.max(speed,dist(knee,prev)*N/periods[action])
      prev=knee
      err=Math.max(err,Math.abs(Math.hypot(dist(hip,knee),kneeDepth)-74),Math.abs(Math.hypot(dist(knee,ankle),kneeDepth)-74),
        Math.abs(dist(shoulder,elbow)-55),Math.abs(dist(elbow,wrist)-44),Math.abs(dist(p.hip,p.neck)-128))
      const c=Math.cos(f),s=Math.sin(f),x=f<0?-17:42
      const clearance=floor-ankle[1]-31*c-x*s
      air=Math.min(air,clearance)
      const contact=action==='jump' ? t<=.20||t>=.58 : t<=duty
      if(contact) {
        const base=stride?249+(key==='near'?-13:13)+gait[action].reach:(key==="near"?208:286)
        slip=Math.max(slip,Math.abs(clearance),Math.abs(ankle[0]+x*(c-1)-31*s+t*stride-base))
      }
      top=Math.min(top,p.neck[1]-212*Math.cos(p.headAngle)-122*Math.abs(Math.sin(p.headAngle)))
    }
    console.log(action,key,{short,long,at,err,slip,air,top,speed})
    if(err>1e-6||slip>1e-6||air< -1e-6||top<14)process.exitCode=1
  }
}
// Single jump starts/ends in the idle rest pose. A toe pivot comes off the
// ground smoothly, then stops again on landing before the heel comes down.
assert.deepEqual(pose('idle',0),pose('jump',0))
for(const key of ['near','far']) {
  function toe(t) {
    const {ankle:[x,y],footAngle:a}=pose('jump',t)[key]
    return [x+42*Math.cos(a)-31*Math.sin(a),y+42*Math.sin(a)+31*Math.cos(a)]
  }
  for(const time of [.2,.58]) {
    const h=1e-7
    assert.ok(dist(toe(time-h),toe(time+h))/(2*h)<.1)
  }
}
