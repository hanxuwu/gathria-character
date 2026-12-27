import {pose, periods, solveLeg, roll, gait, curve, launchRise, launchArmOffset} from './motion.js'
import {expressionAt} from './head.js'

// Segment, not action, determines which stride leads into the next clip.
// Single-clip playback, original comparison frames and baked clips stay raw.
export const playlist=['idle','walk','walk','run','run','jump']
const mix=(a,b,u)=>a+(b-a)*u
const point=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u)]
const ease=u=>u*u*(3-2*u)
const angle=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])
const end=([x,y],a,len)=>[x+len*Math.sin(a),y+len*Math.cos(a)]
function sample(action,t,options) {
  return {body:pose(action,t,options),face:expressionAt(action,t)}
}

function pole(m){
  if(!m.kneeDepth)return 0
  const [x,y]=point(m.hip,m.ankle,.5)
  return Math.atan2(m.kneeDepth,Math.hypot(m.knee[0]-x,m.knee[1]-y))
}

// In the running approach the near shoulder rises before the forearm
// straightens. Ease the shoulder back down to the shared crouch.
// [frame relative to 63, rotation offset in radians, tangent per frame]
const gatherForearm=[
  [-2,0],[-1,.06447,.06928],[0,.11045,.01406],
  [.6,.08669,-.09961],[1.1,.00925,-.27952],[1.6,-.125994,-.187462],
  [2,-.14922,.088905],[2.45,-.058298,.223316],[3,0]
]
// Ease the leading foot back sooner in the last stride, then slow it
// through contact. Only the horizontal reach changes. The existing sole
// roll and ground clearance set the instant the foot takes the load.
// [frame relative to 63, x offset in px, tangent in px/frame]
const leadX=[[-6,0],[-2.7,-7],[-1,-.7,5.5],[.72,5.5],[3,0]]
// Trailing boot offsets in px and radians. Frame -1 is the last stride,
// 0 is the first jump frame. Ease the ankle forward while the toe is still
// pointing down, then unroll behind the planted shin. At 3 both the
// offsets and their derivatives vanish at the shared crouch.
const gatherX=[
  [-2,0],[-1,1.7094,-8.207],[-.3,-6.7612,-9.9723],[0,-9.4418,-7.474],
  [.55,-11.2107,2.7316],[1.35,-6.5035,6.2859],[1.95,-2.1675,6.1966],[3,0]
]
const gatherY=[
  [-2,0],[-1,1.0292,-5.4372],[-.3,1.2053,4.3279],[0,2.349,3.8934],
  [.55,3.5066,-.2372],[1.35,.9857,-2.8775],[1.95,-.0622,-1.4957],[3,0]
]
const gatherRoll=[
  [-2,0],[-1,.095535,.044542],[-.3,.046985,-.155836],[0,.005334,-.101771],
  [.55,-.058944,-.09568],[1.35,-.040114,.024146],[1.95,-.009992,.042252],[3,0]
]
function shoulderRise(f){
  if(f==null || f<=-3.25 || f>=3)return 0
  const u=Math.min(1,(f+3.25)/3.25),v=Math.min(1,(3-f)/1.9)
  return 12*u*u*u*(10+u*(6*u-15))*v*v*v*(4-3*v)
}

// Interpolate rotations, then rebuild rigid bones. Project the knee toward
// the viewer as the stance opens from profile to the three-quarter rest.
function blend(from,to,u,{feet,drive=0,freeSwing=false,gatherFrame}={}) {
  const {body:a,face}=from, b=to.body
  const hip=point(a.hip,b.hip,u)
  const tilt=mix(angle(a.neck,a.hip),angle(b.neck,b.hip),u)
  const lean=mix(tilt,-.32,drive)
  // Bring the far shoulder forward one frame before the chest folds.
  // The near arm finishes its original backswing. Both offsets and their
  // tangents return to zero at the shared crouch (frame 66).
  const reach=gatherFrame!=null && gatherFrame>-2 ?
    curve(gatherFrame,[[-2,0],[-1,.5,1],[0,1],[1,1],[3,0]]) : 0
  const dip=gatherFrame!=null && gatherFrame>-1 ?
    curve(gatherFrame,[[-1,0],[1.24,.14],[3,0]]) : 0
  const neck=end(hip,lean-dip,-128)
  const rise=shoulderRise(gatherFrame)+launchRise(gatherFrame,true)
  function limb(side) {
    const l=a[side],r=b[side],floor=side==='near'?710:698
    const socket=point(l.hip,r.hip,u)
    let footAngle=mix(l.footAngle,r.footAngle,u)
    const ankle=feet?feet(side,footAngle):point(l.ankle,r.ankle,u)
    if(!feet){
      const base=roll(0,floor,footAngle)[1]
      const height=m=>roll(0,floor,m.footAngle)[1]-m.ankle[1]
      // Interpolate clearance over the rolling sole when approaching stance.
      // During free swing the ankle can pass level without changing pivots.
      if(!freeSwing || side==='near')ankle[1]=base-mix(height(l),height(r),u)
      else ankle[1]=Math.min(ankle[1],base)
    }
    if(side==='near' && gatherFrame!=null)ankle[0]+=curve(gatherFrame,leadX)
    if(side==='far' && gatherFrame!=null){
      // Hold the trailing heel up while the leading foot takes the load.
      // The toe rolls down sooner than the ankle swings past the shin.
      // Both offsets and their tangents vanish at either end of the cut.
      const hold=curve(gatherFrame,[[-6,0],[-3,.5,.22],[-.3,1],[1.7,.32,-.47],[3,0]])
      const pitch=curve(gatherFrame,[[-6,0],[-4,.28,.23],[-3,.44,.04],
        [-2,.30,-.31],[-1,0,-.14],[0,0]])
      ankle[0]-=65*hold
      ankle[1]-=42*hold
      footAngle+=.4*hold+pitch
      if(gatherFrame>-2){
        ankle[0]+=curve(gatherFrame,gatherX)
        ankle[1]+=curve(gatherFrame,gatherY)
        footAngle+=curve(gatherFrame,gatherRoll)
      }
    }
    const leg=solveLeg(socket,ankle,footAngle,Math.cos(mix(pole(l),pole(r),u)))
    const shoulder=point(l.shoulder,r.shoulder,u)
    // The last push retains the opposed arms of a running takeoff.
    shoulder[0]+=86*(Math.sin(tilt)-Math.sin(lean))
    shoulder[1]+=86*(Math.cos(tilt)-Math.cos(lean))
    const near=side==='near'
    if(!near && reach){
      shoulder[0]+=10.25*reach
      shoulder[1]+=5*reach
    }
    const rotation=(p,q,key)=>mix(mix(angle(l[p],l[q]),angle(r[p],r[q]),u),key,drive)
    let upper=rotation('shoulder','elbow',near?-1.84:.98)
    let forearm=rotation('elbow','wrist',near?-1.39:2.52)
    if(near && rise){
      shoulder[1]-=rise
      if(gatherFrame>-2)forearm+=curve(gatherFrame,gatherForearm)
    }
    if(near && gatherFrame!=null && gatherFrame>-1 && gatherFrame<3){
      // Carry the backswing into the crouch. Rotate both bones together
      // to keep the elbow bend and blend out before the shared jump.
      const lift=curve(gatherFrame,[[-1,0],[0,-.08849,-.19803],[1.55,-.422432,.044135],
        [2.54,-.129347,.44028],[3,0]])
      upper+=lift
      forearm+=lift
      // Use the time of the running clip after blending, so the
      // standing anticipation is not sampled a second time.
      const [arm,hand]=launchArmOffset(gatherFrame,true)
      upper+=arm
      forearm+=hand
    }
    if(!near && gatherFrame!=null && gatherFrame>-3){
      // Let the running swing finish, then lift the elbow first. The
      // forearm follows through as the face dips towards the fist.
      upper+=curve(gatherFrame,[[-3,0],[-1.4,-.251,.096],[0,.126,.24],
        [1.5,.198,-.212],[2.4,.026,-.094],[3,0]])
      forearm+=curve(gatherFrame,[[-3,0],[-1.4,-.099,.071],[0,-.031,.013],
        [1.5,.165,.147],[2.4,.059,-.23],[3,0]])
    }
    const elbow=end(shoulder,upper,55)
    return {...leg,shoulder,elbow,wrist:end(elbow,forearm,44)}
  }
  // Cut blends end before the jump's landing tuck.
  const body={hip,neck,head:neck,headAngle:mix(mix(a.headAngle,b.headAngle,u),.18,drive),
    hair:mix(a.hair,b.hair,u),scarf:mix(a.scarf,b.scarf,u),near:limb('near'),far:limb('far')}
  if(rise)body.shoulderRise=rise
  for(const k of Object.keys(face))face[k]=mix(face[k],to.face[k],u)
  return {body,face}
}

export function sampleSequence(segment,t) {
  const action=playlist[segment],frames=periods[action]*24
  const remaining=(1-t)*frames
  if(segment===0&&t*frames<3){
    const u=t*frames/3
    return sample('idle',t*u*(2-u))
  }
  if(segment===0 && remaining<8){
    // The back boot rolls into push-off as the other takes a short first
    // step. Match the walking belt's speed at the first heel strike.
    const x=1-remaining/8,u=ease(x)
    const {reach,stride}=gait.walk
    const foot=(side,a)=>{
      if(side==='near'){
        const travel=208-(236+reach-stride*.5)
        return roll(208-travel*x**(8*stride/(18*travel)),710,a)
      }
      const advance=(262+reach-286)*u+8*stride/18*x*x*(1-x)
      // Track the heel through the whole step, even when the toe dips.
      const lift=26*(4*x*(1-x))**2
      return [286+advance-17*(1-Math.cos(a))+31*Math.sin(a),
        698-lift-31*Math.cos(a)+17*Math.sin(a)]
    }
    return blend(sample('idle',t),sample('walk',-(1-x*x)*4/18),u,{feet:foot})
  }
  if((segment===2&&remaining<8)||(segment===3&&t*frames<3)){
    // Walk and run open on different feet. Align the support leg before
    // blending the two strides, then release the phase offset smoothly.
    const f=segment===2?-remaining:t*frames, u=ease((f+8)/11)
    return blend(sample('walk',(f-4.2*u)/18),sample('run',(f+4.2*(1-u))/18),u,{freeSwing:true})
  }
  if((segment===4&&remaining<6)||(segment===5&&t*frames<3)){
    // Load the leading leg while the rear foot is still coming through.
    // Rejoin the existing crouch before push-off, without a rest frame.
    const f=segment===4?-remaining:t*frames,u=ease((f+6)/9)
    const gather=curve(f,[[-6,0],[0,1.32,.44],[3,3,1]])
    const drive=curve(f,[[-6,0],[-4,0],[.15,1],[3,0]])
    // Sample the arm rotations without also adding the standing shoulder roll.
    const jump=sample('jump',gather/28,{blending:true})
    const frame=blend(sample('run',(f-2.4*u)/18),jump,u,{drive,gatherFrame:f})
    // Keep nodding into the crouch as the forward drive fades. Rejoin
    // the raw jump at frame 66 with matching pitch and angular velocity.
    if(f>-2)frame.body.headAngle+=curve(f,[[-2,0],[.05,-.014],[1.75,.031],[3,0]])
    // The body starts gathering early. Keep one blink across the cut,
    // joining the closed jump lids at zero velocity before frame 66.
    frame.face.blink=curve(f,[[-6,0],[-2,0],[0,.446,.26],[2.12,1],[3,1]])
    return frame
  }
  return sample(action,t)
}
