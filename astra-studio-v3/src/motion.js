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

// Far arm corrections in radians over the 18-frame stride. Ease the elbow
// back just as the fist clears the hem, then let the forearm lead the
// return. Both offsets and velocities reach zero at the loop boundary.
const farUpperOffset=[[7,0],[8,0,-.046],[9.4,-.10],[12,.04],[14.4,0],
  [15.85,-.034],[17.2,.025],[18,0]]
const farForearmOffset=[[7,0],[8,0],[9.6,.026],[12,-.021],[14.6,.052],
  [16.55,-.10],[18,0]]

// Cubic Hermite keys [phase, value, velocity per cycle]. Missing tangents
// imply a stationary extremum. The takeoff/landing tangents match gravity.
export function curve(t, keys) {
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
export function solveLeg(hip, ankle, footAngle, pole=1) {
  const dx=ankle[0]-hip[0], dy=ankle[1]-hip[1]
  const d=Math.hypot(dx,dy)
  const radius=Math.sqrt(Math.max(0,74*74-.25*d*d))
  const kneeDepth=radius*Math.sqrt(1-pole*pole)
  const h=radius*pole/d
  const knee=[hip[0]+dx*.5+dy*h, hip[1]+dy*.5-dx*h]
  return { hip, knee, kneeDepth, ankle, footAngle }
}

// As the boot rolls, its heel or toe remains fixed to the moving belt.
export function roll(x,y,a) {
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
// During push-off the pelvis rises relative to the flight arc. Leg
// extension and a forward lean lower it again as the soles level out.
function pelvisOffset(t) {
  return curve(t,[[0,0],[.12,0],[.225,-11],[take,-7,140],[.33,-14],[.45,0],
    [.5,0],[.66,23,160],[land,28],[.81,0]])
}
// Start the nod before contact. Match the angle and derivative of the
// final flight segment, then ease out of the nod at the idle seam.
const flightPitch=[[0,0],[.19,.245],[.365,-.113],[.655,.035]]
const nodStart=0.61
const nodPhase=(nodStart-.365)/.29
const landingPitch=[[nodStart,curve(nodStart,flightPitch),6*nodPhase*(1-nodPhase)*.148/.29],
  [.642,.065,1.91],[.70,.206,2.52],[.752,.326,1.48],[.797,.362],
  [.858,.3052,-.873],[.914,.2215,-2.672],[.963,.0536,-3.747],[.987,-.0018],[1,0]]

// The torso settles between the ankles as the soles level out. Use
// separate offsets so the feet retain their original arc and contacts.
const compression=[[.5,0],[.58,3.84,110.4],[.655,12],[.69,11.04,-62.4],
  [.736,7.2,-105.6],[.828,0]]
function landingOffset(t,keys) {
  return t<=.5 || t>=.828 ? 0 : curve(t,keys)
}
function leap(t) {
  const u=(t-take)/span
  const arc=t<take ? curve(t,[[0,544],[.16,604],[take,534,-speed]]) :
    t<land ? 534-4*height*u*(1-u) :
    curve(t,[[land,534,speed],[.79,598],[.887,584,-96],[.975,543],[1,544]])
  const y=arc+pelvisOffset(t)+landingOffset(t,compression)
  const x=curve(t,[[0,249],[.155,224],[take,246,62],[.65,259],[land,253,-227],[.79,225],[.893,232,80],[.978,250],[1,249]])
  const lean=curve(t,[[0,-.047],[.17,.43],[.33,-.08],[.5,.038],[.65,.115,2],[.79,.46],[.896,.31,-1.5],[.982,-.06],[1,-.047]])
  const headAngle=curve(t,t<=nodStart?flightPitch:landingPitch)
  // The sailor scarf retains its original timing. The forelock trails
  // the head through push-off and settles over a slightly longer arc.
  const scarf=curve(t,[[0,0],[.123,-.57],[.218,1],[.395,-.44],[.605,-.73],[.738,-1],[.828,.99],[.896,.08],[.972,-.33],[1,0]])
  const hair=curve(t,[[0,0],[.106,-.52],[.244,.94],[.395,-.44],[.605,-.73],[.732,-.96],[.842,.93],[.908,.065],[.972,-.30],[1,0]])
  return {x,y,arc,lean,headAngle,hair,scarf}
}
// Start the backward pull and vertical release together.
const release=.2732

// Ease the angle itself through the fold. Interpolating its cosine up
// to 1 stopped the knee in depth while it was still turning in profile.
// As the legs extend, keep them turned towards the camera until just
// before contact. Return to profile as the knees absorb the impact.
const launchPole=.32, launchAngle=Math.acos(launchPole), profileReturn=.766
// During the tuck the near knee turns out of profile early enough
// for the far shoe to remain visible beneath the shin.
const nearTurn=[[.286,launchAngle],[.338,.8,-16],[.374,.49],[.42,.66,1.1],
  [.45,.675,1],[.515,.78],[.65,1.1],[profileReturn,0]]
const farTurn=[[.286,launchAngle],[.374,.465],[.45,.47],[.65,1.2],[profileReturn,0]]
function jumpPole(t,near) {
  if(t<=.286){
    // Let the knees turn away from profile as the heels rise. Keeping
    // the pole just below 1 at full compression avoids a cusp in depth
    // when solveLeg takes the square root of 1 - pole².
    const turn=curve(t,[[0,restPole],[.165,1],[.217,.64,-7],[.286,launchPole]])
    return turn-.02*pulse(t,.151,.17,.22)
  }
  if(t<profileReturn){
    // Let the near leg unfold first. The extra turn of the far knee
    // peaks before the main turn so depth keeps decreasing as the
    // shin straightens. Both offsets vanish before the soles plant.
    const fold=near ? .125*pulse(t,.59,.645,.698)
      : .245*pulse(t,.6,.658,.698)+.05*pulse(t,.61,.649,.69)
    // Turn the near knee into profile more gently so the shin clears
    // the pointing far boot. Both ankles stay on their flight paths.
    const tuck=near ? .034*pulse(t,.286,.33,.4) : .08*pulse(t,.286,.332,.448)
    // Keep turning the far knee while the near shin crosses the boot.
    // The two knees reach the tightest part of the fold at different times.
    const turn=near ? 0 : .13*pulse(t,.375,.455,.55)
    return cos(curve(t,near?nearTurn:farTurn)+fold-tuck+turn)
  }
  return curve(t,[[profileReturn,1],[.866,1],[.987,restPole],[1,restPole]])
}
// Match value and tangent where the two feet start to separate.
const descent=.494
function anklePath(side,x) {
  const near=side<0, a=near?-6:26, b=near?5:34
  // Roll the far heel up a little more. Use the same angle for the
  // grounded pivot and the origin of the airborne trajectory.
  const pitch=near ? .67 : .715
  // Keep pulling through the first airborne pose. A zero tangent at
  // .287 makes the heel brake and speed up again before the tuck.
  const tuckOffset=[[take,0],
    [release,near ? -1.08 : -1.55,near ? -630 : -910],
    [.287,near ? -5.4 : -8.33,near ? -165 : -175],
    [.328,-21.075,near ? -835 : -775],[.367,-24,220],[.44,-20,-40],[.49,-21],[.56,-10,180],[.64,0]]
  const up=[[take,roll(x,0,pitch)[0]-(246+side*22),-62],[.325,near?-30:3],
    [.369,near?-23:8],[.48,a,170],[.576,b]]
  const u=(descent-.48)/(.576-.48)
  const rate=6*u*(1-u)*(b-a)/(.576-.48)+170*(1-u)*(1-3*u)
  // The far boot reaches forward while the near heel comes back. Both
  // cancel the pelvis velocity at impact so the soles plant without slip.
  const down=[[descent,curve(descent,up),rate],
    ...(near ? [[.52,-4,-106],[.60,-14,-95],[.66,-19,-98]]
             : [[.52,29,-28],[.60,24,-20],[.66,22,-65]]),
    [land,x-(253+side*22),227]]
  return {x,pitch,tuckOffset,dx:t=>curve(t,t<=descent?up:down)}
}
const nearAnkle=anklePath(-1,208), farAnkle=anklePath(1,286)
function jumpLeg(t,hip,side,arc) {
  const near=side<0, {x,pitch,tuckOffset,dx}=near?nearAnkle:farAnkle, floor=near?710:698
  // Push off the toe, then lower the heel continuously on descent.
  // The knee turns partly towards the camera before the airborne tuck.
  // Level the near shoe as the leg unfolds. Keep its ankle on the
  // flight path and rejoin the shared pitch before contact.
  const returnPitch=near ? [.527,.49,-7.6] : [.5,.66,-5]
  // The far toe points down earlier, then eases into the apex without
  // changing the planted toe, the near boot or either landing angle.
  const liftPitch=near ? [[.396,1.14]] :
    [[.287,.742,3],[.334,.912,.35],[.369,.922,.27],[.396,.94]]
  const a=curve(t,[[0,0],[near ? .185 : .182,0],[take,pitch],...liftPitch,
    returnPitch,[.61,.16,-3],[land,0],[1,0]])
  // Start drawing the far knee back while its toe is still planted.
  // Ease the projection through lift without moving the ankle or sole.
  const pull=near ? 0 : .08*pulse(t,.2,.286,.327)
  // Turn both knees towards the camera through extension. Return to
  // the tuck before the near shin crosses the far boot.
  const turn=pulse(t,.21,.278,.327)
  const pole=jumpPole(t,near)-pull-(near ? .135 : .23)*turn
  // As the far knee faces the viewer, let the cuff ride up the shin.
  // Use the same turn for the planted and airborne parts of the motion.
  function solve(ankle) {
    const leg=solveLeg(hip,ankle,a,pole)
    if(!near && turn>0)leg.hemRise=1.5*turn
    return leg
  }
  if (t<=take || t>=land) {
    return solve(roll(x,floor,a))
  }
  const [,y0]=roll(x,floor,pitch)
  // The ankle follows the flight arc independently of the torso. At
  // both contacts cancel the arc velocity to keep the world toe still.
  const lane=near?3:-7, dy0=y0-534-lane, dy1=floor-31-534-lane
  // Ease the change in vertical velocity as the toe leaves the ground.
  const dy=curve(t,[[take,dy0,speed],
    [release,dy0+(near ? .565 : .83),near ? -873 : -724],
    [.287,dy0-(near ? 11 : 9),near ? -765 : -705],
    [.328,near?97.7:99.3,-340],
    [.367,near?80:86,near?-570:-415],[.468,near?53:68],
    [.523,near?70:80,365],[.576,near?107:110,760],[.618,near?139:137,730],
    [.66,near?162:160,240],[.684,near?161:159,-390],[land,dy1,-speed]])
  // As the near toe levels, let the heel trail and lower a little.
  // Ease in after the apex and rejoin the ankle path before the shin
  // straightens, with no added velocity or acceleration at either end.
  const drop=near ? settle((t-.5)/.046)*settle((.607-t)/.061) : 0
  const ankle=[hip[0]+dx(t)+curve(t,tuckOffset)-2.05*drop,arc+lane+dy+3.1*drop]
  return solve(ankle)
}

// Far arm offsets in radians. Keep the reach for balance at contact, then
// tuck the elbow beside the ribs while the fist stays forward. Both offsets
// and their velocities vanish at contact and at the standing loop seam.
const recoveryUpper=[[land,0],[.744,.053,3.6],[.78,.165],[.84,-.26,-8],
  [.905,-.434],[.953,-.151,5.92],[1,0]]
const recoveryBend=[[land,0],[.744,-.107,-6.35],[.78,-.30],[.84,.27,9],
  [.90,.46],[.95,.29,-7],[1,0]]

// One rotation curve per joint carries the near arm from the standing
// wind-up through push-off. The elbow leads, with the forearm folding
// towards the waist. The original flight curves resume at .438 and .45.
const nearJumpUpper=[[0,-.34],[.026,-.478089,-10.913077],[.065,-1.148395,-19.771102],
  [.105,-1.887552,-17.889801],[.144,-2.451006,-8.072128],[.183,-2.505076,2.555682],
  [.228,-2.33127,4.36672],[.28,-2.05607,8.15546],[.339,-1.69762,.56516],
  [.39,-1.44979,4.89032],[.438,-1.28,-3],[.61,-1.88],
  [land,-1.71655093,3.29156038],[.781,-1.74],[.842,-1.58,3],[.898,-1.31,6.7],
  [.953,-.68,12],[1,-.34]]
const nearJumpBend=[[0,.19],[.034,.254648,4.481141],[.082,.580981,4.357765],
  [.12,.720535,3.829298],[.162,1.015222,7.66499],[.197,1.30417,11.665599],
  [.244,2.02686,13.4415],[.29,2.34994,3.29317],[.35,2.03498,-8.49874],
  [.399,1.44314,-14.3531],[.45,1.05,-3],[.604,.32],
  [land,.528107176,3.79755463],[.76,1.23,20.5],[.814,2.15,8],
  [.873,2.38],[.915,2.155,-12],[.958,1.1,-31],[1,.19]]

// Guide the far fist past the cheek, then draw the elbow back as the
// feet tuck. Let both offsets settle before the existing apex pose.
const farLaunchUpper=[[.068,0],[.1065,.1668,8.2085],[.14,.416,5.8303],
  [.197,.4813,-3.9441],[.245,.1252,-7.7952],[.305,-.1193,-3.2466],
  [.37,-.3019,-1.5284],[.403,-.2251,6.299],[.45,0]]
const farLaunchBend=[[.068,0],[.1065,-.1238,-8.2346],[.148,-.4782,-5.1564],
  [.197,-.306,12.2999],[.245,.4218,10.9635],[.305,.4306,-2.8346],
  [.37,.404,.742],[.403,.2998,-8.0249],[.45,0]]

// As the shoulders drop, extend both hands for balance. Keep a slight
// elbow bend at full reach and ease back into the standing recovery.
const nearReach=[[.5,0],[.57,.013,-.039],[.62,-.0149,-1.095],[.67,-.0456,-.563],
  [.71,-.1566,-5.049],[.744,-.2632,-.823],[.78,-.1962,4.17],[.828,0]]
const nearFlex=[[.5,0],[.57,-.0127,-.29],[.62,-.0421,-.755],[.67,-.1253,-1.264],
  [.71,.0222,8.678],[.744,.2024,2.581],[.78,.1913,-3.409],[.828,0]]
const farReach=[[.5,0],[.57,.0324,1.87],[.62,.2292,5.489],[.67,.3742,-.934],
  [.71,.3653,.486],[.744,.3164,-3.402],[.78,.1406,-5.56],[.828,0]]
const farFlex=[[.5,0],[.57,-.0248,-2.115],[.62,-.293,-8.39],[.67,-.6402,-2.351],
  [.71,-.6663,-.199],[.744,-.5754,5.467],[.78,-.2928,8.986],[.828,0]]

function jumpArm(t,near) {
  // Keep the elbow behind the ribs through impact. The near fist folds
  // back to the waist before the arm relaxes into the loop's standing pose.
  const upper=near ? nearJumpUpper :
    [[0,.19],[.14,.93],[.321,.31],[.436,.69,5],[.604,1.36],
      [.795,.56],[.884,.59],[1,.19]]
  const bend=near ? nearJumpBend :
    [[0,.17],[.148,1.15],[.327,1.24],[.475,1.42],[.6,1.1],
      [.79,.95],[.897,1.22],[1,.17]]
  // Keep the arms open for balance as the shoulders follow the pelvis
  // down. Release the reach after support returns to the feet.
  const brace=t<=.5 ? 0 : curve(t,near ?
    [[.5,0],[.632,-.17,-2],[.71,-.28],[.828,0]] :
    [[.5,0],[.65,.24,2],[.71,.3],[.828,0]])
  const arm=curve(t,upper)+brace+landingOffset(t,near?nearReach:farReach)
  const flex=curve(t,bend)+landingOffset(t,near?nearFlex:farFlex)
  if(!near && t>.068 && t<.45)return [arm+curve(t,farLaunchUpper),flex+curve(t,farLaunchBend)]
  if(near || t<=land)return [arm,flex]
  return [arm+curve(t,recoveryUpper),flex+curve(t,recoveryBend)]
}
// The neck base carries the shirt and shoulders. Tuck the chin on descent,
// then let the head travel forward a little as the torso brakes. Use clip
// frames here so the tuck settles just before foot contact at frame 16.24.
// Each end of a pulse has zero velocity and acceleration.
function settle(u) {
  return u<=0 ? 0 : u>=1 ? 1 : u*u*u*(10+u*(6*u-15))
}
// A rotation or translation in clip frames or normalized phase. Position, speed and
// acceleration match the original path at both ends.
function pulse(f,start,peak,end) {
  return settle((f-start)/(peak-start))*settle((end-f)/(end-peak))
}
function jumpHead(neck,f) {
  // Lead the rising torso slightly, then settle back onto the collar
  // before the flight apex. Keep the head pitch and gaze independent.
  if(f>4 && f<10.8){
    return [neck[0]+3.85*pulse(f,4,7,9.5),neck[1]-5.8*pulse(f,4,7.2,10.8)]
  }
  if(f<=11.5 || f>=22)return neck
  const down=8*settle((f-11.5)/4.62)*settle((21.5-f)/4.8)
  const forward=6.94*settle((f-15.77545)/2.75503)*settle((22-f)/3.46952)
  return [neck[0]+forward,neck[1]+down]
}

// Load the shoulder into the common crouch at frame 3. The running
// approach is already leading with that shoulder, so it joins later.
export function launchRise(f,running=false) {
  if(f==null || f<=(running?1:.36) || f>=5)return 0
  return 7*curve(f,running ? [[1,0],[2,.22,.62],[3,1],[5,0]] :
    [[.36,0],[3,1],[5,0]])
}

// The elbow leads the wrist into the crouch. Both launches meet at
// frame 3 (Kling 66) with the same angle and angular velocity. Each key
// is [frame, offset from the original rotation in radians, slope].
const upperRelease=[[3,0,.1364],[3.5,.0176],[4,0],[5,0]]
const foreRelease=[[3,-.0567,-.0961],[3.5,-.0724,.0076],[4,-.0342,.0931],[5,0]]
const upperWindup=[
  [0,0],[.65,-.003,-.0105],[1.25,-.0164,-.0102],[1.8,-.0576,-.0601],
  [2.4,-.0577,-.0067],...upperRelease
]
const foreWindup=[
  [0,0],[.65,-.0117,-.0259],[1.25,-.0094,.0024],[1.8,.0209,.026],
  [2.4,0,-.0639],...foreRelease
]
const upperGather=[[1.2,0],[1.8,-.04],[2.4,-.012],upperRelease[0]]
const foreGather=[[1.2,0],[1.8,-.0148,-.0117],[2.4,-.0163],foreRelease[0]]
export function launchArmOffset(frame,running=false) {
  const gather=running && frame<3
  if(frame<=(gather?1.2:0) || frame>=5)return [0,0]
  return [curve(frame,gather?upperGather:upperWindup),
          curve(frame,gather?foreGather:foreWindup)]
}

export function pose(action, phase, {blending=false}={}) {
  const run=action==='run', jump=action==='jump', move=run||action==='walk'
  const cycle=wrap(phase)
  const jumpFrame=jump ? cycle*28 : 0
  const windup=blending ? 0 : jumpFrame
  const rise=launchRise(windup)
  // Retime the anticipation and recovery around a constant-gravity flight.
  const t=jump ? curve(cycle,[
    [0,0,1.4],[.2,.27,.44/.38],[.58,.71,.44/.38],[.68,.803,.55],[1,1,.55]
  ]) : cycle
  const p=move?wrap(t-gait[action].strike):0
  let x,y,arc,lean,headAngle,hair,scarf
  if (jump) ({x,y,arc,lean,headAngle,hair,scarf}=leap(t))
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
  // Let the chin follow the last part of the ascent, then let
  // the gaze lead the head back toward the landing.
  if(jump)headAngle-=.042*pulse(jumpFrame,7.5,10.5,12.5)
  // Draw the torso back during the tuck. On descent let the
  // pelvis sink and the spine straighten, then tip forward as the soles
  // plant at frame 16.24. Keep shoulder and ankle trajectories independent.
  const carry=jump ? .042*settle((jumpFrame-15.62)/2.2)*settle((21-jumpFrame)/3.18)
    -.116*pulse(jumpFrame,7,11,14.6)
    -.035*settle((jumpFrame-13)/2.45)*settle((17.72-jumpFrame)/2.38) : 0
  const brace=jump ? settle((jumpFrame-13)/3.2)*settle((18-jumpFrame)/2.2) : 0
  // The pelvis leads the ascent while the arms keep their original
  // swing. Solve both legs from the rising hips to the existing ankles.
  // Finish the push before the knees fold. Let the shorter lift fade
  // without shifting the feet or changing the flight apex.
  const riseHip=jump
    ? 7*pulse(jumpFrame,4.6,6.6,10)+3*pulse(jumpFrame,5.35,6.35,7.47)
    : 0
  const hip=[x,y+7*brace-riseHip], neck=link(hip,-lean-carry,-128)
  function limb(side) {
    const near=side<0, q=wrap(p+(near?0:.5))
    // The pelvis levels as the far leg comes forward. Move the socket
    // and the flight arc together so the knee keeps its turn in depth.
    const level=jump && !near ? 8*settle((jumpFrame-12)/1.3)*settle((16-jumpFrame)/1.4) : 0
    const socket=[x+side*(move?13:22)+(move?(run?10:6)*wave(q):0), hip[1]+(near?3:-7)+level]
    const leg=move?step(q,run,socket,side):jump?jumpLeg(t,socket,side,arc+level):
      solveLeg(socket,near?[208,679]:[286,667],0,restPole)
    // Kling V7 run 43 and 52 mark opposite fist extremes. Shoulder
    // rotation is small. The elbow drives, then the forearm follows.
    const pump=2*PI*(q-(.15+4/18))
    const swing=run?cos(pump):move?-wave(q-.005):0
    // The rear elbow follows the rib cage. Bias the return just before
    // the rear extreme so the knuckles emerge behind the waist, then tuck in.
    const behind=run&&!near ? Math.max(0,-swing)**2 : 0
    const shoulder=[x+86*sin(lean)+side*(move?22:35)+swing*(run?14:16)+6*behind,
      y-86*cos(lean)-side*2-(move?4*swing:0)]
    // From standing the shoulder rolls in before the elbow swings back.
    // The running approach supplies its own shoulder path in the blend.
    if(near && windup){
      if(windup>.28 && windup<3)shoulder[0]+=10*curve(windup,[[.28,0],[1.7,1],[3,0]])
      shoulder[1]-=rise
    }
    let upper,bend
    if(jump) [upper,bend]=jumpArm(t,near)
    else if(run) {
      // A smooth periodic swing fitted to visible hand positions. The
      // near elbow leads the backswing. On return the far hand clears
      // the hem before the forearm passes behind the body again.
      const lead=near ? 0 : sin(pump)
      upper=near ?
        -.7953+.9194*cos(pump+.0516)+.2375*cos(2*pump-.5845)-.0452*cos(3*pump-1.155) :
        -.6594+1.041*cos(pump+.1277)-.3663*cos(2*pump-.1374)+.0451*cos(3*pump+.2356)+(.6465-lead*(.1395+.2349*lead))*behind
      let forearm=near ?
        .8943+1.1827*cos(pump+.0524)-.0895*cos(2*pump-1.1595)-.0423*cos(3*pump-1.073) :
        1.1051+1.1582*cos(pump+.1366)-.2947*cos(2*pump-.6638)+.1226*cos(3*pump+.3887)+(.0995-lead*(.2791+.3192*lead))*behind
      const frame=t*18
      if(!near && frame>7) {
        upper+=curve(frame,farUpperOffset)
        forearm+=curve(frame,farForearmOffset)
      }
      bend=forearm-upper
    } else if(move) {
      upper=-.18-.91*wave(q-.016)
      bend=.424-.252*wave(q-.095)
    } else {
      upper=(near?-.34:.19)+.043*sin(2*PI*t)*side
      bend=(near?.19:.17)+.033*sin(2*PI*t)
    }
    // Dip the far shoulder while the elbow leads the tuck. Folding the
    // forearm a little later brings the knuckles to the cheek without
    // pulling the whole sleeve behind the chest. Release before contact.
    if(jump && !near){
      shoulder[0]-=8*pulse(jumpFrame,7.35,11.3,14.95)
      shoulder[1]+=5.5*pulse(jumpFrame,7,10.6,12.4)
      upper-=.27*pulse(jumpFrame,7.1,9.7,13.5)
      bend+=.435*pulse(jumpFrame,7.2,10.15,14.7)
    }
    // Keep the forearm lifted as the elbow leaves the shared crouch.
    // Let it settle before the hand starts moving up with the torso.
    if(near && jump && jumpFrame>2 && jumpFrame<5)
      bend-=curve(jumpFrame,[[2,0],[3.3,.022],[5,0]])
    if(near && windup>0 && windup<5){
      // The rig stores a relative bend. Apply each rotation only once.
      const [arm,forearm]=launchArmOffset(windup)
      upper+=arm
      bend+=forearm-arm
    }
    const elbow=link(shoulder,upper,55)
    const wrist=link(elbow,upper+bend,44)
    // Rotate the near shoulder around the elbow on release. The forearm
    // keeps its original swing and the upper arm stays 55 pixels long.
    if(jump && near && jumpFrame>4 && jumpFrame<10){
      const angle=upper+.16*pulse(jumpFrame,4,7.3,10)
      shoulder[0]=elbow[0]-55*sin(angle)
      shoulder[1]=elbow[1]-55*cos(angle)
    }
    return {...leg,shoulder,elbow,wrist}
  }
  const head=jump ? jumpHead(neck,jumpFrame) : neck
  const body={hip,neck,head,headAngle,hair,scarf:scarf??hair,near:limb(-1),far:limb(1)}
  // The outer panel takes up the shoulder movement after the crouch.
  // Let it relax before the apex, without lifting the collar or hem.
  const clothRise=rise+(jump ? 8*pulse(jumpFrame,5,7.25,10) : 0)
  if(clothRise)body.shoulderRise=clothRise
  // The near thigh fills out as the shin folds underneath it. Hold
  // the fabric through the apex and ease into the existing landing
  // fold without shifting the cuff, the pocket or either leg.
  if(jump && jumpFrame>6 && jumpFrame<16.2)
    body.near.drape=17*settle((jumpFrame-6)/2.5)*settle((14-jumpFrame)/2.15)
      +11*pulse(jumpFrame,12,14.3,16.2)
  // The far leg gathers first. Release the fold as the near shin
  // passes across it, keeping the knee and ankle trajectories intact.
  if(jump && jumpFrame>5 && jumpFrame<10)
    body.far.drape=16*pulse(jumpFrame,5,7.4,10)
  // As the feet swing into profile, show a little more of each instep.
  // Ease back to the planted view before touchdown.
  if(jump && jumpFrame>12 && jumpFrame<16){
    const sideView=settle((jumpFrame-12)/1.2)*settle((16-jumpFrame)/1.5)
    body.near.bootProfile=body.far.bootProfile=.05*sideView
    // Compensate the small sideways recoil of the projected heel as
    // the shoe turns out and back. Zero at each authored frame.
    body.far.bootShift=-.3*pulse(jumpFrame,12,12.4,13)+(15-jumpFrame)*pulse(jumpFrame,14,15,16)
  }
  // The front of the far leg draws taut as the knee extends.
  if(jump && jumpFrame>13 && jumpFrame<16){
    body.far.tension=2.2*pulse(jumpFrame,13,14.55,16)
    body.far.kneeFold=2.4*pulse(jumpFrame,13,14.2,15.8)
  }
  return body
}
