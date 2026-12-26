// Check the continuous rig separately from the painted soles in kinetics.cjs.
import assert from 'node:assert/strict'
import {pose, periods} from '../src/motion.js'
import {sampleSequence} from '../src/sequence.js'
import {pose as previous, periods as previousPeriods} from './review/v2/motion.js'

assert.deepEqual(periods, previousPeriods)
// This isolation check is specific to the first revision.
if (process.argv.includes('--kickoff')) for (const action of ['idle', 'walk', 'run']) {
  for (let i=0; i<240; ++i) assert.deepEqual(pose(action,i/240),previous(action,i/240))
}

function clearance({ankle:[,y],footAngle:a},floor) {
  return floor-y-42*Math.sin(a)-31*Math.cos(a)
}

const sides=['near','far']
const separation=p=>p.far.ankle[0]-p.near.ankle[0]
const last={near:-Infinity,far:-Infinity}, apex={near:0,far:0}
const lastPitch={near:Infinity,far:Infinity}
let minGap=Infinity
for (let i=2000; i<=5800; ++i) {
  const t=i/10000, body=pose('jump',t), old=previous('jump',t)
  const gap=body.far.knee[0]-body.near.knee[0]
  const atApex=t>=.36 && t<=.39
  if(atApex)assert.ok(Math.abs(separation(body)-separation(old))<1e-10,'ankles splay at apex')
  minGap=Math.min(minGap,gap)
  assert.ok(gap>49,`knees too close at ${t}`)
  for (const side of sides) {
    const floor=side==='near'?710:698
    const h=clearance(body[side],floor)
    if (i>2000 && i<5800) assert.ok(h>0,`${side} toe grounded at ${t}`)
    if (h<last[side]) {
      if (!apex[side]) apex[side]=(i-1)/10000
    } else {
      assert.ok(!apex[side],`${side} toe bounced before contact at ${t}`)
    }
    last[side]=h
    // The soles should level out through descent, with no toe jab between frames.
    if(t>=.39){
      const angle=body[side].footAngle
      assert.ok(angle>=-1e-8 && angle<=lastPitch[side]+1e-8, `${side} shoe reversed at ${t}`)
      lastPitch[side]=angle
    }
    if (atApex) {
      // The near shoe levels earlier. Keep the V2 ankle elevations,
      // far pitch and near arm. The far shoulder dips as the elbow folds
      // toward the ribs. Check its reach against Kling below.
      const {ankle:[x,y],knee,kneeDepth,footAngle,...fixed}=body[side]
      const {ankle:[ox,oy],knee:oldKnee,kneeDepth:oldDepth,footAngle:oldAngle,...base}=old[side]
      if (side==='near') {
        const advance=oldAngle-footAngle
        assert.ok(advance>.03 && advance<.095,'near shoe pitch at apex')
        const {drape,...rig}=fixed
        assert.ok(drape>=16 && drape<=18,'near trouser fold at apex')
        assert.deepEqual(rig,base)
      } else {
        assert.equal(footAngle,oldAngle)
        assert.deepEqual(fixed.hip,base.hip)
        const [dx,dy]=fixed.shoulder.map((v,k)=>v-base.shoulder[k])
        assert.ok(dx>=-8.01 && dx<-6 && dy>4 && dy<=5.51,'far shoulder at apex')
        for(const [a,b,length] of [['shoulder','elbow',55],['elbow','wrist',44]]){
          assert.ok(Math.abs(Math.hypot(...fixed[b].map((x,k)=>x-fixed[a][k]))-length)<1e-9,
            'far arm length at apex')
        }
      }
      assert.equal(y,oy)
      assert.ok(ox-x>20 && ox-x<21.1,side+' ankle leaves the tuck')
      assert.ok(kneeDepth>25 && kneeDepth<46 && knee[0]<oldKnee[0] && kneeDepth>oldDepth,
        side+' knee projects past the original tuck')
    }
  }
}
for (const t of Object.values(apex)) assert.ok(t>.36 && t<.39)
for (const [frame,target] of [[69,31],[70,86],[77,90],[78,35]]) {
  const h=clearance(pose('jump',(frame-63)/28).near,710)
  assert.ok(Math.abs(h-target)<3,`Kling ${frame} toe height ${h}`)
}
// Project each 3D knee bend onto the same screen plane used by the renderer.
function flexion(leg) {
  const tilt=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])
  return (tilt(leg.hip,leg.knee)-tilt(leg.knee,leg.ankle))*180/Math.PI
}
const jumpFrame=n=>pose('jump',(n-63)/28)
const extension=flexion(jumpFrame(69).near)
assert.ok(extension>5 && extension<45,'near knee must extend before the tuck')
assert.ok(flexion(jumpFrame(70).near)>extension+15,'tuck must follow extension')
for(const side of sides){
  assert.ok(Math.abs(jumpFrame(78)[side].footAngle)<Math.PI/18,`${side} shoe still pointed before landing`)
}
console.log({minGap,apex,extension,landingPitch:jumpFrame(78).near.footAngle*180/Math.PI})

const sub=512
const diff=points=>points.slice(1).map((p,i)=>p.map((v,k)=>(v-points[i][k])*sub))
const peak=rows=>Math.max(...rows.map(v=>Math.hypot(...v)))

// Check the turn into profile between samples as well as at contact.
const profiles=Array.from({length:6*sub+1},(_,i)=>{
  const k=74+i/sub, {near,far}=jumpFrame(k)
  const width=near.bootProfile ?? 0
  assert.equal(width,far.bootProfile ?? 0)
  assert.ok(width>=0 && width<=.055)
  if(k<=75 || k>=79)assert.equal(width,0)
  if(k>=76 && k<=78)assert.ok(width>=.03)
  return [width]
})
const profileRate=diff(profiles)
assert.ok(peak(profileRate)<.09 && peak(diff(profileRate))<.24,'boot projection snaps')
console.log({profileRate:peak(profileRate),profileAccel:peak(diff(profileRate))})

// Check the visible boot as well as the unprojected ankle and toe.
// A subpixel reversal of the heel can be hidden between export frames.
const descentBoots=Array.from({length:4*sub+1},(_,i)=>jumpFrame(75+i/sub))
for(const [x,y] of [[-24,9],[0,-12],[-20,14],[-17,31],[42,31]]){
  const track=descentBoots.map(({far})=>{
    const u=x*Math.cos(far.footAngle)-y*Math.sin(far.footAngle)
    return [far.ankle[0]+u+(u-45)*(far.bootProfile||0)+(far.bootShift||0)]
  })
  const direction=diff(track).map(([v])=>Math.sign(v)).filter(Boolean)
  assert.deepEqual(direction.filter((s,i)=>s!==direction[i-1]),[1,-1],
    'far shoe recoils at '+[x,y])
}
for(const [i,{far,near}] of descentBoots.entries()){
  const gap=near.hip[1]-far.hip[1]
  assert.ok(gap>=2 && gap<=10,'hip planes cross')
  if(i%sub===0)assert.equal(Math.abs(far.bootShift||0),0)
  if(i===0 || i===4*sub)assert.equal(gap,10)
}
// Check the fabric separately from the rig. A smooth knee can still
// leave a one-frame crease as the shin passes in front of the thigh.
const fabric=Array.from({length:12*sub+1},(_,i)=>jumpFrame(68+i/sub))
for(const [side,start,end] of [['near',69,79.25],['far',68,73]]){
  const panel=fabric.map(body=>[body[side].drape??0])
  const panelRate=diff(panel)
  assert.ok(panel.every(([v],i)=>v>=0 && v<=18 &&
    (v===0 || (68+i/sub>start && 68+i/sub<end))), side+' panel outside the flight window')
  assert.ok(peak(panelRate)<14 && peak(diff(panelRate))<18,side+' trouser panel snaps')
  console.log({side,panelRate:peak(panelRate),panelAccel:peak(diff(panelRate))})
}
// The far knee turns toward the camera while the toe still supports
// the body. Do not let the projected bend invert or the cuff jump.
const release=Array.from({length:3*sub+1},(_,i)=>jumpFrame(67+i/sub).far)
const hem=release.map(leg=>[leg.hemRise??0])
const hemVelocity=diff(hem)
const front=release.map(({hip:[x,y],knee:[a,b],ankle:[u,v]})=>
  ((a-x)*(v-y)-(b-y)*(u-x))/Math.hypot(u-x,v-y))
assert.ok(Math.min(...front)>.2 && Math.min(...front)<1,'far knee projection at push-off')
assert.ok(hem[0][0]===0 && hem.at(-1)[0]===0 && hem.every(([v])=>v>=0 && v<=1.5)
  && hem[2*sub][0]>1.3,'far cuff misses the turn')
assert.ok(peak(hemVelocity)<2.5 && peak(diff(hemVelocity))<6.5,'far cuff snaps')
console.log({minKneeProjection:Math.min(...front),hemRate:peak(hemVelocity),hemAccel:peak(diff(hemVelocity))})
// Check the rotation itself: moving the toe smoothly does not rule out
// an abrupt change of pitch over a moving ankle.
const shoePitch=Array.from({length:5*sub+1},(_,i)=>[jumpFrame(72+i/sub).near.footAngle*180/Math.PI])
const shoeRate=diff(shoePitch)
assert.ok(shoeRate.every(([v])=>v<0) && peak(shoeRate)<19 && peak(diff(shoeRate))<16,
  'near shoe stalls or snaps during descent')
console.log({shoeRate:peak(shoeRate),shoeAccel:peak(diff(shoeRate))})
// From Kling 63 to 73 a standing jump has an extra dip of the near
// hand. The far fist rises without a second dip past the cheek.
for(const continuous of [false,true]){
  const poses=Array.from({length:10*sub+1},(_,i)=>{
    const t=i/(28*sub)
    return continuous?sampleSequence(5,t).body:pose('jump',t)
  })
  for(const side of sides){
    const near=side==='near'
    const arm=poses.map(body=>{
      const {elbow,wrist}=body[side]
      const fist=wrist.map((w,d)=>w+14*(w-elbow[d])/44)
      return {elbow,wrist,fist}
    })
    if(near && continuous)assert.ok(arm[sub].fist[1]<470 && arm[2*sub].fist[1]<490,
      'near fist drops during the approach')
    if(near){
      // The standing swing starts low. Both approaches meet at Kling 66,
      // then the hand folds in toward the waist as the shoulder unloads.
      const [x,y]=arm[3*sub].fist
      assert.ok(continuous ? arm[0].fist[1]<470 : arm[0].fist[1]>550,'lost launch distinction')
      assert.ok(Math.abs(x-134)<4 && Math.abs(y-460)<10,'near fist drift at frame 66')
      assert.ok(Math.abs(arm[4*sub].fist[1]-484)<1.3,'near fist drift at frame 67')
      // A smooth wrist path can hide the elbow unfolding and refolding
      // between keys. The standing launch closes continuously. The
      // running approach extends once before it closes.
      const angle=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])
      const flex=poses.slice(0,5*sub+1).map(({near:{shoulder,elbow,wrist}})=>
        [(angle(elbow,wrist)-angle(shoulder,elbow))*180/Math.PI])
      const rate=diff(flex),signs=rate.map(([v])=>Math.sign(v)).filter(Boolean)
      assert.deepEqual(signs.filter((v,i)=>!i || v!==signs[i-1]),continuous?[-1,1]:[1],
        'near elbow reverses during the wind-up')
      assert.ok(peak(diff(rate))<65,'near elbow bends abruptly during the wind-up')
      assert.ok(poses[3*sub].shoulderRise>0 && !poses[5*sub].shoulderRise,'shoulder release')
    }
    for(const joint of ['elbow','wrist','fist']){
      const velocity=diff(arm.map(p=>p[joint]))
      const label=(continuous?'running':'standing')+' takeoff '+side+' '+joint
      if(near){
        // Opposing shoulder and forearm rotations can hide an elbow
        // reversal or a spike in acceleration behind a smooth fist.
        const accelLimit=joint==='elbow'?51:continuous?78:98
        assert.ok(peak(velocity)<(continuous?49:61) && peak(diff(velocity))<accelLimit,
          label+' snaps')
      }else{
        // Compression ends at 66. Check the extension separately so its
        // peaks cannot hide behind the faster standing wind-up.
        const extension=velocity.slice(3*sub)
        assert.ok(peak(velocity)<60 && peak(diff(velocity))<(continuous?55:106),label+' snaps')
        assert.ok(peak(extension)<(joint==='elbow'?57:44) && peak(diff(extension))<46,
          label+' snaps during push-off')
      }
      if(!near && joint==='elbow')continue
      const turns=[0,1].map(d=>{
        const signs=velocity.map(v=>Math.sign(v[d])).filter(Boolean)
        return signs.filter((s,i)=>i && s!==signs[i-1]).length
      })
      const expected=joint==='elbow'?[3,1]:near?[2,continuous?2:3]:(continuous?[3,2]:[2,1])
      assert.deepEqual(turns,expected,label+' reverses unexpectedly')
    }
  }
}

// Track the whole flight across the seam between the launch and impact
// checks. The shoulder draws back as the elbow leads the forward swing.
// Both axes of every landmark must turn just once in this interval.
const flight={neck:[],eye:[],shoulder:[],elbow:[],wrist:[],fist:[]}
for(let i=5*sub;i<=16*sub;i++){
  const {headAngle:a,head:[x,y],neck,far}=pose('jump',i/(28*sub))
  flight.neck.push(neck)
  flight.eye.push([x+50.5*Math.cos(a)+64*Math.sin(a),y+50.5*Math.sin(a)-64*Math.cos(a)])
  for(const key of ['shoulder','elbow','wrist'])flight[key].push(far[key])
  flight.fist.push(far.wrist.map((w,k)=>w+14*(w-far.elbow[k])/44))
}
for(const [name,points] of Object.entries(flight)){
  const v=diff(points)
  for(const axis of [0,1]){
    const signs=v.map(p=>Math.sign(p[axis])).filter(Boolean)
    assert.deepEqual(signs.filter((s,i)=>!i||s!==signs[i-1]),[-1,1],
      name+' reverses in flight on axis '+axis)
  }
  // Bound the combined torso and head motion during the push. Each
  // can be smooth in isolation while the visible eye still jerks.
  if(name==='eye'){
    const rise=v.slice(0,3*sub)
    assert.ok(peak(rise)<80 && peak(diff(rise))<49,'eye snaps during takeoff')
  }
  const apex=v.slice(3*sub,9.75*sub)
  const limit={neck:21,eye:22,shoulder:30,elbow:35,wrist:39,fist:45}[name]
  assert.ok(peak(diff(apex))<limit,name+' snaps during the tuck')
  if(name==='neck')assert.ok(apex.every(([x])=>x>.25),'neck stalls before descent')
}

// Follow the head itself through the tuck. A smooth eye trajectory
// can hide a second nod when the head and torso turn in opposite ways.
const tilt=Array.from({length:8*sub+1},(_,i)=>[jumpFrame(69+i/sub).headAngle*180/Math.PI])
const tiltRate=diff(tilt)
const signs=tiltRate.map(([v])=>Math.sign(v)).filter(Boolean)
assert.deepEqual(signs.filter((v,i)=>!i||v!==signs[i-1]),[-1,1],
  'head nods twice through the tuck')
const acrossApex=tiltRate.slice(2*sub)
assert.ok(peak(acrossApex)<4.5 && peak(diff(acrossApex))<6.5,'head snaps at the apex')

// Approximate far fist centres on the 512 x 768 sailor reference.
// Check position as well as visibility, including the approach to the cheek.
for(const [frame,x,y] of [[72,343,355],[73,350,325],[74,359,301],[75,364,291],[76,373,298],[77,385,324]]){
  const [u,v]=flight.fist[(frame-68)*sub]
  assert.ok(Math.hypot(x-u,y-v)<6,'far fist drift at '+frame)
}

// The head leads the collar on ascent. Resolve the two motions separately
// so a forward snap cannot be hidden by a smooth vertical trajectory.
const lead=Array.from({length:7*sub+1},(_,i)=>{
  const {head,neck}=jumpFrame(67+i/sub)
  return head.map((x,k)=>x-neck[k])
})
for(const axis of [0,1]){
  const offsets=lead.map(p=>[axis ? -p[axis] : p[axis]])
  const v=diff(offsets)
  const signs=v.map(([x])=>Math.sign(x)).filter(Boolean)
  assert.deepEqual(signs.filter((s,i)=>!i||s!==signs[i-1]),[1,-1],'head recoils during lift')
  assert.ok(offsets[0][0]===0 && offsets.at(-1)[0]===0 && peak(offsets)<(axis?6:4),
    'head separates from collar during lift')
  assert.ok(peak(v)<3.5 && peak(diff(v))<4.5,'head snaps relative to neck during lift')
}

// A horizontal toe reversal is easy to miss in a 24 Hz contact sheet.
// Include the heel as well: it can move faster than the ankle as it turns.
function legTraces(poses,side){
  const traces={knee:[],ankle:[],heel:[],toe:[]}
  for(const body of poses){
    const {ankle,knee,footAngle:a}=body[side]
    const sole=p=>[ankle[0]+p*Math.cos(a)-31*Math.sin(a),ankle[1]+p*Math.sin(a)+31*Math.cos(a)]
    traces.knee.push(knee)
    traces.ankle.push(ankle)
    traces.heel.push(sole(-17))
    traces.toe.push(sole(42))
  }
  return traces
}
// Watch the turn out of profile before the toe lifts. The projected
// knee can look smooth even when its out-of-plane velocity jumps.
const support=Array.from({length:2*sub+1},(_,i)=>jumpFrame(66+i/sub))
for(const side of sides){
  const depth=support.map(p=>[p[side].kneeDepth])
  const velocity=diff(depth)
  assert.ok(depth.every(([z])=>z>5) && peak(velocity)<50 && peak(diff(velocity))<550,
    side+' knee snaps in depth as the heels rise')
  assert.ok(peak(diff(diff(support.map(p=>p[side].knee))))<85,
    side+' knee jerks during compression')
}
const launch=Array.from({length:5*sub+1},(_,i)=>jumpFrame(68+i/sub))
// A shoulder can drop or reverse even with a smooth fist. Track the arm
// angle through release, and the shoulder relative to the rising neck.
const armPitch=launch.map(({near:{shoulder:[x,y],elbow:[u,v]}})=>
  [Math.atan2(u-x,v-y)*180/Math.PI])
const armRate=diff(armPitch)
const turns=armRate.map(([v])=>Math.sign(v)).filter(Boolean)
assert.deepEqual(turns.filter((v,i)=>!i||v!==turns[i-1]),[1,-1],
  'near shoulder reverses on release')
assert.ok(peak(armRate)<26 && peak(diff(armRate))<46,'near upper arm snaps during lift')
const raised=launch.slice(sub,3*sub+1)
assert.ok(raised.every(({near,neck,shoulderRise})=>
  near.shoulder[1]-neck[1]<48 && shoulderRise>0 && shoulderRise<=9),
  'near sleeve and shoulder lag behind the collar during lift')
for(const side of sides){
  // Before the first airborne export, the knee can flick forward and
  // back even though the ankle moves monotonically. Check the projected
  // knee and its depth separately through that short release.
  if(side==='far'){
    const airborne=launch.slice(Math.ceil(.6*sub))
    const rate=diff(airborne.map(p=>[p.far.footAngle*180/Math.PI]))
    // A brief pause under the crossing shin is hard to see at 24 Hz.
    const crossing=rate.slice(sub,Math.floor(2.6*sub))
    assert.ok(crossing.every(([v])=>v>.45) && peak(rate)<14 && peak(diff(rate))<38,
      'far boot stalls or snaps as the knees fold')
    const signs=rate.map(([v])=>Math.sign(v)).filter(Boolean)
    assert.deepEqual(signs.filter((v,i)=>!i||v!==signs[i-1]),[1,-1],
      'far shoe pitch reverses during lift')
  }
  const lift=launch.slice(0,sub+1)
  const depth=lift.map(p=>[p[side].kneeDepth])
  assert.ok(peak(diff(diff(depth)))<1850,side+' knee jerks out of plane at push-off')
  const contact=lift.slice(0,Math.ceil(.6*sub)).concat(jumpFrame(68.6))
  const [x,y]=side==='near' ? [250,710] : [328,698]
  assert.ok(legTraces(contact,side).toe.every(([u,w])=>Math.hypot(u-x,w-y)<1e-8),
    side+' toe slides at push-off')
  for(const [point,trace] of Object.entries(legTraces(launch,side))){
    const v=diff(trace),acc=diff(v)
    const label=side+' '+point
    assert.ok(peak(v)<96 && peak(acc)<1450,label+' snaps at push-off')
    assert.ok(peak(acc.slice(sub))<175 && peak(acc.slice(3.75*sub))<55,
      label+' jerks during tuck or recovery')
    if(point==='heel' || point==='toe'){
      // A high upward speed at release can hide a second, horizontal
      // snap as the feet pull back. Check the two components separately.
      // A heel can brake and reaccelerate while still moving backwards.
      // From toe release to peak retraction the pull should build steadily.
      const pull=v.slice(Math.ceil(.6*sub),2*sub).map(([vx])=>-vx)
      const fastest=pull.indexOf(Math.max(...pull))
      assert.ok(fastest>.5*sub && fastest<sub,label+' mistimed retraction')
      let high=0
      for(const speed of pull.slice(0,fastest+1)){
        high=Math.max(high,speed)
        assert.ok(high-speed<.25,label+' hesitates before peak retraction')
      }
      assert.ok(v.every(([vx])=>vx > -65) && peak(acc.slice(sub))<151,
        label+' brakes too sharply as the legs fold')
    }
    if(point==='knee'){
      const limit=side==='far' ? 840 : 1000
      assert.ok(peak(acc.slice(0,sub-1))<limit,label+' accelerates too sharply at push-off')
      assert.ok(v.slice(0,sub).every(([vx,vy])=>vx<0 && vy<0),label+' recoils at push-off')
      const rise=v.slice(sub) // from frame 69 through 73
      const back=rise.findIndex(([vx])=>vx>=0)
      assert.ok(back>0 && back<sub && rise.slice(back).every(([vx])=>vx>=0) &&
        rise.every(([,vy])=>vy<0),label+' doubles back as the boots fold')
    }
    if(point==='toe'){
      const swing=v.slice(Math.ceil(.6*sub)) // ground contact ends at 68.6
      const turn=swing.findIndex(([vx])=>vx>0)
      assert.ok(turn>sub && turn<2.5*sub && swing.slice(turn).every(([vx])=>vx>=0),
        label+' reverses during tuck')
    }
  }
}

// Follow the entire turn, including the point around 70.56 where a
// pole interpolated directly to 1 could stop abruptly in depth.
const foldStart=69, touchdown=.58
const fold=Array.from({length:(81-foldStart)*sub+1},(_,i)=>jumpFrame(foldStart+i/sub))
for(const side of sides){
  // Changing leg extension can hide a reversal of the knee rotation
  // even when depth itself remains monotonic. Recover the angle about
  // the hip-to-ankle axis from the signed normal and the depth.
  const pole=fold.map(p=>{
    const {hip:[x,y],ankle:[u,v],knee:[a,b],kneeDepth:z}=p[side]
    const normal=((a-x)*(v-y)-(b-y)*(u-x))/Math.hypot(u-x,v-y)
    return [Math.atan2(z,normal)]
  })
  const rotation=diff(pole)
  // A knee can stall between frames without changing direction. Measure
  // angular speed in radians per frame during the crossing of the boots.
  if(side==='far'){
    const crossing=rotation.slice((72.25-foldStart)*sub,(74.25-foldStart)*sub)
    assert.ok(crossing.every(([speed])=>speed>.003),'far knee stalls across the tuck')
  }
  const turns=rotation.map(([v])=>Math.sign(v)).filter(Boolean)
  assert.deepEqual(turns.filter((s,i)=>!i||s!==turns[i-1]),[-1,1,-1],
    side+' knee rotation reverses during tuck or extension')
  const depth=fold.map(p=>p[side].kneeDepth)
  const first=depth.indexOf(Math.max(...depth.slice(0,sub)))
  const low=depth.indexOf(Math.min(...depth.slice(sub,3*sub)),sub)
  const top=depth.indexOf(Math.max(...depth.slice(3*sub)),3*sub)
  const turn=foldStart+top/sub
  assert.ok(first>0 && first<.5*sub && Math.abs(low/sub-2)<.2,
    side+' knee changes direction at the wrong time during lift')
  assert.ok(depth[low]>12 && depth[low]<27 && depth[top]>depth[low]+3,
    side+' knee should turn partway back to profile before the tuck')
  assert.ok(Math.abs(turn-(side==='far'?75.85:74.3))<.35,side+' knee turns at the wrong time')
  // Both knees are still turned at touchdown. Check the return to
  // profile through compression, without a second turn as the feet plant.
  assert.ok(depth[(78-foldStart)*sub]>28 && depth[(79-foldStart)*sub]>20,
    side+' knee opens too early before landing')
  assert.ok(pose('jump',touchdown)[side].kneeDepth>20,side+' knee straightens before contact')
  assert.equal(depth.at(-1),0)
  const v=diff(depth.map(z=>[z])),acc=diff(v)
  assert.ok(v.every(([vz],i)=>(i<first || (i>=low && i<top)) ? vz>=0 : vz<=0),
    side+' knee twists back during tuck')
  // Keep a margin from zero through extension. A slow stall in
  // depth can precede a visible reversal between frames 78 and 79.
  const extension=v.slice((76-foldStart)*sub,(80-foldStart)*sub)
  assert.ok(extension.every(([vz])=>vz<-.1),side+' knee stalls in depth before landing')
  assert.ok(peak(v)<35 && peak(acc)<115 && peak(acc.slice(sub))<55,side+' knee snaps in depth')
}

// Cover the whole descent, including the brief knee reversal that used
// to occur between Kling 78 and 79. Ignore zero velocity at rest.
const descent=Array.from({length:8*sub+1},(_,i)=>jumpFrame(73+i/sub))
assert.ok(descent.every(p=>p.far.knee[0]-p.near.knee[0]>50),'knees merge during descent')
for(const side of sides){
  for(const [point,trace] of Object.entries(legTraces(descent,side))){
    const v=diff(trace),label=side+' '+point
    const signs=axis=>{
      const moving=v.map(p=>Math.sign(p[axis])).filter(Boolean)
      return moving.filter((s,i)=>s!==moving[i-1])
    }
    const knee=point==='knee'
    assert.deepEqual(signs(0),knee?[1,-1,1,-1]:[1,-1],label+' reverses sideways on landing')
    assert.deepEqual(signs(1),knee?[-1,1,-1]:[-1,1],label+' bounces on landing')
    assert.ok(peak(v)<66 && peak(diff(v))<110,label+' snaps on landing')
    // Bound the unfolding leg separately: a sharp turn in the air
    // could otherwise be hidden by the much larger impact acceleration.
    if(side==='near'){
      const unfold=v.slice(0,4*sub) // Kling 73 through 77
      const accel=peak(diff(unfold))
      assert.ok(accel<(knee?40:51),label+' jerks during extension')
      if(point==='ankle')assert.ok(unfold.slice(sub,3*sub).every(([vx])=>vx>.3),
        'near ankle stalls before the foot comes down')
    }
    // The two soles plant at phase 0.58. Check through the deepest bend.
    if(!knee)assert.equal(peak(v.slice(Math.ceil((touchdown*28-10)*sub))),0,label+' slides after contact')
  }
}

// A single extension and fold through impact. The wrist can reverse
// even when the fist appears smooth, so check both trajectories.
const impact=Array.from({length:11*sub+1},(_,i)=>jumpFrame(74+i/sub))
const degrees=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI
for(const side of sides){
  const traces={wrist:[],fist:[],elbow:[],upper:[],bend:[]}
  for(const p of impact){
    const {shoulder,elbow,wrist}=p[side]
    const upper=degrees(shoulder,elbow)
    traces.wrist.push(wrist)
    traces.elbow.push(elbow)
    traces.fist.push(wrist.map((v,k)=>v+14*(v-elbow[k])/44))
    traces.upper.push([upper])
    traces.bend.push([degrees(elbow,wrist)-upper])
  }
  const extension=Math.min(...traces.bend.flat())
  assert.ok(extension>12 && extension<21,side+' elbow locks or fails to reach')
  for(const [name,points] of Object.entries(traces)){
    const v=diff(points),acc=peak(diff(v))
    const signs=v.map(([x])=>Math.sign(x)).filter(Boolean)
    assert.equal(signs.filter((s,i)=>i && s!==signs[i-1]).length,1,
      side+' '+name+' reverses on approach')
    const [speedLimit,accLimit]={
      elbow:[68,47],wrist:[80,51],fist:[83,61],upper:[22,30],bend:[47,34]
    }[name]
    assert.ok(peak(v)<speedLimit && acc<accLimit,side+' '+name+' jerks at impact')
  }
}

// A pose can match the sampled fist positions but snap between them.
// Follow the same wrist extrapolation as kinetics.cjs, through the loop.
let lastFist,peakReturn=0,peakBend=0
for(let i=17*sub;i<=28*sub;i++){
  const {shoulder,elbow,wrist}=pose('jump',i/(28*sub)).near
  const angle=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])
  const fist=wrist.map((w,d)=>w+14*(w-elbow[d])/44)
  peakBend=Math.max(peakBend,angle(elbow,wrist)-angle(shoulder,elbow))
  if(i>23*sub)peakReturn=Math.max(peakReturn,sub*Math.hypot(fist[0]-lastFist[0],fist[1]-lastFist[1]))
  lastFist=fist
}
assert.ok(peakReturn<24,'near fist snaps on return to rest')
assert.ok(peakBend<2.5,'elbow overfolds on landing')
console.log({peakReturn,peakBend})

// The far fist follows the compression and rises with the torso. Track the
// elbow separately, since opposing rotations can hide a jerk at the wrist.
const farTrace=[],elbowTrace=[]
for(let i=16*sub;i<=28*sub;i++){
  const {elbow,wrist}=pose('jump',i/(28*sub)).far
  elbowTrace.push(elbow)
  farTrace.push(wrist.map((w,d)=>w+14*(w-elbow[d])/44))
}
const farSpeed=diff(farTrace),farAccel=diff(farSpeed)
const recovery=farSpeed.slice(sub) // Kling frame 80 through rest
const vertical=recovery.map(v=>Math.sign(v[1])).filter(Boolean)
assert.ok(recovery.every(v=>v[0]<=1e-6),'far fist rebounds forward after touch-down')
assert.equal(vertical.filter((s,i)=>i&&s!==vertical[i-1]).length,2,'extra vertical reversal')
const settleSpeed=peak(farSpeed.slice(-6*sub)),settleAccel=peak(farAccel.slice(-6*sub))
const elbowAccel=peak(diff(diff(elbowTrace)))
assert.ok(settleSpeed<30 && settleAccel<24,'far fist snaps into the resting pose')
assert.ok(peak(farAccel)<48,'far fist jerks at impact')
assert.ok(elbowAccel<48,'far elbow jerks at impact')
console.log({settleSpeed,settleAccel,impactAccel:peak(farAccel),elbowAccel})

// The head follows the body down. Keep one nod and a small counter-motion
// before the standing seam. Bound the return separately from the faster fall.
const pitch=[],chin=[],tuck=[]
const landingPaths={neck:[],head:[],eye:[]}
for(let i=11*sub;i<=28*sub;i++){
  const {headAngle:a,head:[x,y],neck}=pose('jump',i/(28*sub))
  tuck.push([x-neck[0],y-neck[1]])
  if(i<=22*sub){
    landingPaths.neck.push(neck)
    landingPaths.head.push([x,y])
    // Fixed near-eye landmark. The exported iris is checked separately.
    landingPaths.eye.push([x+50.5*Math.cos(a)+64*Math.sin(a),y+50.5*Math.sin(a)-64*Math.cos(a)])
  }
  if(i<13*sub)continue
  pitch.push([a*180/Math.PI])
  chin.push([x+90*Math.cos(a)+9*Math.sin(a),y+90*Math.sin(a)-9*Math.cos(a)])
}
// A smooth neck can still hide a small head recoil as the torso brakes.
for(const [name,path] of Object.entries(landingPaths)){
  const velocity=diff(path)
  for(const axis of [0,1]){
    const signs=velocity.map(v=>Math.sign(v[axis])).filter(Boolean)
    assert.deepEqual(signs.filter((s,i)=>!i||s!==signs[i-1]),[1,-1],
      name+' doubles back during landing on axis '+axis)
  }
}
// The head settles toward the collar just once, then travels forward as
// the torso brakes. Check the entire sweep, including the subframe seams.
const relative=diff(tuck)
for(const k of [0,1]){
  const signs=relative.map(v=>Math.sign(v[k])).filter(Boolean)
  assert.equal(signs[0],1)
  assert.equal(signs.filter((s,i)=>i && s!==signs[i-1]).length,1,'extra head recoil')
}
assert.ok(tuck.every(([x,y],i)=>x>=0 && x<=7 && y>=0 && y<=10 &&
  (i>sub/2 && i<11*sub || (x===0 && y===0))),'head escapes the landing window')
assert.ok(peak(relative)<5 && peak(diff(relative))<6,'head snaps relative to the collar')
const rotation=diff(pitch),jawVelocity=diff(chin)
const bottom=rotation.findIndex(([v])=>v<0)
const rebound=rotation.findIndex(([v],i)=>i>bottom && v>0)
assert.ok(bottom>5.5*sub && bottom<6.2*sub && pitch[bottom][0]>18 && pitch[bottom][0]<21,
  'head misses the landing compression')
assert.ok(rebound>14*sub && pitch[rebound][0]>-.5 && rotation.slice(rebound).every(([v])=>v>=0),
  'head bounces during recovery')
assert.ok(peak(rotation)<6.3 && peak(rotation.slice(6*sub))<5 && peak(diff(rotation))<7,
  'head turns too abruptly')
assert.ok(peak(jawVelocity)<68 && peak(diff(jawVelocity))<45,'chin snaps on landing')
console.log({nodFrame:76+bottom/sub,peakPitch:pitch[bottom][0],returnSpeed:peak(rotation.slice(6*sub)),
  angularAccel:peak(diff(rotation)),chinAccel:peak(diff(jawVelocity))})
