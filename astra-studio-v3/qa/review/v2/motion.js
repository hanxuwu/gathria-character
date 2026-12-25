// Motion in screen coordinates. One cycle includes both left and right steps.
export const periods = { idle: 2, walk: .75, run: .75, jump: 28/24 }
export const gait = {
  walk: { strike: .5, duty: .58, stride: 313, reach: 79 },
  run: { strike: .85, duty: .33, stride: 510, reach: 70 }
}
const { sin, cos, PI } = Math
const wrap = t => t - Math.floor(t)
const wave = t => cos(2*PI*t)
const link = ([x,y], angle, length) => [x+length*sin(angle), y+length*cos(angle)]

// Cubic Hermite keys [phase, value, velocity per cycle]. Missing tangents
// imply a stationary extremum. The takeoff/landing tangents match gravity.
function curve(t, keys) {
  for (let i=1; i<keys.length; ++i) {
    const [a,x,v=0] = keys[i-1], [b,y,w=0] = keys[i]
    if (t>b) continue
    const d=b-a, u=(t-a)/d
    return x+(y-x)*u*u*(3-2*u)+d*u*(1-u)*(v*(1-u)-w*u)
  }
  return keys.at(-1)[1]
}

// The knee lies on a circle perpendicular to the hip-ankle line. In
// three-quarter rest the knee pole faces the camera, turning into profile
// during propulsion. Keep its depth for checking lengths before projection.
const restPole=.20
function solveLeg(hip, ankle, footAngle, pole=1) {
  const dx=ankle[0]-hip[0], dy=ankle[1]-hip[1]
  const d=Math.hypot(dx,dy)
  const radius=Math.sqrt(Math.max(0,74*74-.25*d*d))
  const kneeDepth=radius*Math.sqrt(1-pole*pole)
  const h=radius*pole/d
  const knee=[hip[0]+dx*.5+dy*h, hip[1]+dy*.5-dx*h]
  return { hip, knee, kneeDepth, ankle, footAngle }
}

// As the boot rolls, its heel or toe remains fixed to the moving belt.
function roll(x,y,a) {
  const pivot=a<0 ? -17 : 42
  return [x+pivot*(1-cos(a))+31*sin(a), y-31*cos(a)-pivot*sin(a)]
}
function step(p,run,hip,side) {
  const {stride,duty,reach}=run?gait.run:gait.walk
  const lane=249+side*13, floor=704-side*6
  const heel=run?-.33:-.23, toe=run?.97:.78
  const lift=reach-stride*duty
  let a, ankle
  if(p<=duty) {
    a=curve(p,[[0,heel],[run?.075:.09,0],[run?.18:.39,0],[duty,toe]])
    ankle=roll(lane+reach-p*stride,floor,a)
  } else {
    const [x0,y0]=roll(lift,0,toe), [x1,y1]=roll(reach,0,heel)
    const s=(1-duty), u=(p-duty)/s, v=-stride*s
    const x=curve(u,[[0,x0,v],[.18,run?-108:-84],[.53,run?-6:-13,run?390:286],[.87,run?87:77],[1,x1,v]])
    const y=curve(u,run ?
      [[0,y0],[.31,-99],[.68,-87,66],[.905,-69,315],[1,y1]] :
      [[0,y0],[.31,-73],[.64,-61,61],[1,y1]])
    a=curve(u,[[0,toe],[.23,run?1.35:1.05],[.63,run?.08:.22,-3],[.87,heel-.09],[1,heel]])
    ankle=[lane+x,floor+y]
  }
  return solveLeg(hip,ankle,a)
}

const height=138, take=.27, land=.71, span=land-take, speed=4*height/span
function leap(t) {
  const u=(t-take)/span
  const y=t<take ? curve(t,[[0,544],[.16,604],[take,534,-speed]]) :
    t<land ? 534-4*height*u*(1-u) :
    curve(t,[[land,534,speed],[.79,598],[.887,584,-96],[.975,543],[1,544]])
  const x=curve(t,[[0,249],[.155,224],[take,246,62],[.65,259],[land,253,-227],[.79,225],[.893,232,80],[.978,250],[1,249]])
  const lean=curve(t,[[0,-.047],[.17,.43],[.33,-.08],[.5,.038],[.65,-.055],[.79,.46],[.896,.31,-1.5],[.982,-.06],[1,-.047]])
  const headAngle=curve(t,[[0,0],[.19,.245],[.365,-.113],[.655,.035],[.798,.269],[.903,.16,-1.35],[.987,-.019],[1,0]])
  const hair=curve(t,[[0,0],[.123,-.57],[.218,1],[.395,-.44],[.605,-.73],[.738,-1],[.828,.99],[.896,.08],[.972,-.33],[1,0]])
  return {x,y,lean,headAngle,hair}
}
function jumpLeg(t,hip,side) {
  const near=side<0, x=near?208:286, floor=near?710:698
  const a=curve(t,[[0,0],[.235,0],[.27,.37,9],[.396,near?1.14:.94],[.5,near?.8:.66,-5],[.642,.15],[.71,.37],[.757,0],[1,0]])
  if (t<=take || t>=land) {
    const pole=curve(t,[[0,restPole],[.165,1],[.866,1],[.987,restPole],[1,restPole]])
    return solveLeg(hip,roll(x,floor,a),a,pole)
  }
  const [x0,y0]=roll(x,floor,.37)
  // The toe leaves and meets the ground with zero world velocity.
  const vx=(42*sin(.37)+31*cos(.37))*9-62
  const vy=(31*sin(.37)-42*cos(.37))*9+speed
  const dy0=y0-534-(near?3:-7)
  // Start folding at the hip before the apex, then move the ankles
  // forward under the torso. Keep the feet in separate depth lanes.
  const dx=curve(t,[[take,x0-(246+side*22),vx],[.30,near?3:36],
    [.369,near?-23:8],[.48,near?-6:26,170],
    [.576,near?5:34],[.68,near?-10:21],[land,x0-(253+side*22),227]])
  const dy=curve(t,[[take,dy0,vy],[.282,dy0+5],
    [.367,near?80:86,near?-570:-415],[.468,near?53:68],
    [.523,near?70:80,365],[.642,dy0+10,55],
    [.68,dy0+12],[land,dy0,-speed]])
  return solveLeg(hip,[hip[0]+dx,hip[1]+dy],a)
}

function jumpArm(t,near) {
  const upper=near ?
    [[0,-.34],[.144,-1.78],[.335,-.93],[.438,-1.28,-3],[.61,-1.88],
      [.731,-1.64,4],[.828,-.94],[.968,-.32],[1,-.34]] :
    [[0,.19],[.14,.93],[.321,.31],[.436,.69,5],[.604,1.36],
      [.795,.56],[.884,.59],[1,.19]]
  const bend=near ?
    [[0,.19],[.14,.51],[.33,1.18],[.45,1.05,-3],[.604,.32],
      [.749,.7,5],[.865,1.39],[1,.19]] :
    [[0,.17],[.148,1.15],[.327,1.24],[.475,1.42],[.6,1.1],
      [.79,.95],[.897,1.22],[1,.17]]
  return [curve(t,upper),curve(t,bend)]
}
export function pose(action, phase) {
  const run=action==='run', jump=action==='jump', move=run||action==='walk'
  // Retime the anticipation and recovery around a constant-gravity flight.
  const t=jump ? curve(wrap(phase),[
    [0,0,1.4],[.2,.27,.44/.38],[.58,.71,.44/.38],[.68,.803,.55],[1,1,.55]
  ]) : wrap(phase)
  const p=move?wrap(t-gait[action].strike):0
  let x,y,lean,headAngle,hair
  if (jump) ({x,y,lean,headAngle,hair}=leap(t))
  else if (move) {
    x=249+1.8*wave(p+.09)
    y=run ? 541+14*wave(2*(p-.145)) : 542+6*wave(2*(p-.095))
    lean=run?.139+.032*wave(2*(p-.197)):.019+.023*wave(2*(p-.159))
    headAngle=(run?.024:.004)+(run?.029:.022)*wave(2*(p-.214))
    hair=(run?.95:.6)*wave(2*(p-.217))
  } else {
    x=249+2.7*sin(2*PI*t)
    y=544+2.7*sin(2*PI*t)+.65*sin(4*PI*t)
    lean=-.047+.019*sin(2*PI*t)
    headAngle=.026*sin(2*PI*t)-.009*sin(4*PI*t)
    hair=.18*sin(2*PI*t)
  }
  const hip=[x,y], neck=link(hip,-lean,-128)
  function limb(side) {
    const near=side<0, q=wrap(p+(near?0:.5))
    // Match the vertical offset between the two foot planes.
    const socket=[x+side*(move?13:22)+(move?(run?10:6)*wave(q):0), y+(near?3:-7)]
    const leg=move?step(q,run,socket,side):jump?jumpLeg(t,socket,side):
      solveLeg(socket,near?[208,679]:[286,667],0,restPole)
    // Kling V7 run 43 and 52 mark opposite fist extremes. Shoulder
    // rotation is small. The elbow drives, then the forearm follows.
    const pump=2*PI*(q-(.15+4/18))
    const swing=run?cos(pump):move?-wave(q-.005):0
    // The rear elbow follows the back of the rib cage. At maximum return,
    // tuck the forearm behind the waist so it doesn't rise above the collar.
    const behind=run&&!near ? Math.max(0,-swing)**2 : 0
    const shoulder=[x+86*sin(lean)+side*(move?22:35)+swing*(run?14:16)+6*behind,
      y-86*cos(lean)-side*2-(move?4*swing:0)]
    let upper,bend
    if(jump) [upper,bend]=jumpArm(t,near)
    else if(run) {
      // The far fist spends longer in view beyond the chest in profile.
      // Drive both absolute angles, keeping the wrist with the forearm.
      upper=near ? -.755+.865*cos(pump)+.238*cos(2*pump-.22) :
        -.78+1.09*cos(pump+.13)-.205*cos(2*pump-.06)-.092*cos(3*pump+.34)+.56*behind
      const forearm=near ? .90+1.105*cos(pump+.04)-.055*sin(2*pump) :
        1.09+1.17*cos(pump+.17)-.25*cos(2*pump-.39)+.08*cos(3*pump+.36)+.47*behind
      bend=forearm-upper
    } else if(move) {
      upper=-.18-.91*wave(q-.016)
      bend=.424-.252*wave(q-.095)
    } else {
      upper=(near?-.34:.19)+.043*sin(2*PI*t)*side
      bend=(near?.19:.17)+.033*sin(2*PI*t)
    }
    const elbow=link(shoulder,upper,55)
    const wrist=link(elbow,upper+bend,44)
    return {...leg,shoulder,elbow,wrist}
  }
  return {hip,neck,headAngle,hair,near:limb(-1),far:limb(1)}
}
