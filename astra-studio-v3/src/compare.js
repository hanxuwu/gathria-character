import {pose, periods} from './motion.js';
import {drawFrame} from './character.js';
import catalog from '../assets/kling/index.json';

export const count = action => Math.round(periods[action] * 24);
export const sheet = (look,action) => catalog.sheets[look.id][action];
export const rowIndex = (t,n) => Math.max(0,Math.min(n-1,Math.floor(t*n+1e-7)));

// Render at the authors' common native scale with the same pivot (256,710).
export function drawSide(c,side,img,action,t,look,options={}) {
  const airborne = action==='jump' ? Math.max(0,Math.min(1,(540-pose(action,t).hip[1])/170)) : 0;
  c.save();
  c.translate(256,710);
  c.scale(114-30*airborne,13-3*airborne);
  const shadow = c.createRadialGradient(0,0,0,0,0,1);
  shadow.addColorStop(0,'#4b385d42');shadow.addColorStop(1,'#56487500');
  c.globalAlpha=1-airborne*.7;c.fillStyle=shadow;c.fillRect(-1,-1,2,2);
  c.restore();
  if (side==='rig') drawFrame(c,action,t,look,options);
  else if(options.previous) options.previous(c,action,t,look,{flip:options.flip});
  else if(img) {
    const {rects}=sheet(look,action);
    const [x,y,w,h,dx,dy]=rects[rowIndex(t,rects.length)];
    c.save();
    if (options.flip) { c.translate(512,0); c.scale(-1,1) }
    c.imageSmoothingEnabled=true;
    c.imageSmoothingQuality='high';
    c.drawImage(img,x,y,w,h,dx,dy,w,h);
    c.restore();
  }
}
