// Projected rig angles in degrees. These describe the animation controls,
// not the painted shoe axis. Positive pitch points the toe towards the floor.
import {pose as v2} from './review/v2/motion.js'
import {pose as current} from '../src/motion.js'
import {writeFileSync} from 'node:fs'
const deg=value=>value*180/Math.PI
const rows=['referenceFrame,version,leg,shoePitchDeg,pitchChangeDeg,projectedKneeBendDeg,torsoLeanDeg,headTiltDeg,wristX,wristY']
for (const [name,pose] of [['v2',v2],['v3',current]]) {
  for (const leg of ['near','far']) {
    let previous
    for (let i=0;i<28;i++) {
      const p=pose('jump',i/28)
      const {hip,knee,ankle,footAngle,wrist}=p[leg]
      const segment=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])
      const bend=segment(hip,knee)-segment(knee,ankle)
      const torso=segment(p.neck,p.hip)
      const change=i?deg(footAngle-previous).toFixed(2):''
      const measures=[deg(Math.atan2(Math.sin(bend),Math.cos(bend))),-deg(torso),deg(p.headAngle),...wrist]
      rows.push([i+63,name,leg,deg(footAngle).toFixed(2),change,...measures.map(v=>v.toFixed(2))].join(','))
      previous=footAngle
    }
  }
}
writeFileSync(new URL('./jump-profile.csv',import.meta.url),rows.join('\n')+'\n')
