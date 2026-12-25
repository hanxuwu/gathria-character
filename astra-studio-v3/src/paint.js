// Bone-local paint helpers. The same paths can also be bound to a bilinear
// lattice. Splines are carried by their control points, not raster-stretched.
const shapes = new Map();
function buildPath(d, warp) {
  if (typeof d !== 'string') return d;
  if (!warp) return new Path2D(d);
  if (!shapes.has(d)) {
    const coords = d.match(/[MLCQZ]|-?(?:\d+\.?\d*|\.\d+)/g);
    const cmds = [];
    for (let i=0;i<coords.length;) {
      const kind=coords[i++];
      const n={M:2,L:2,C:6,Q:4,Z:0}[kind];
      if (n===undefined) throw new Error('Unexpected pattern vertex: '+kind+' / '+d);
      cmds.push([kind,...coords.slice(i,i+n).map(Number)]);
      i+=n;
    }
    shapes.set(d,cmds);
  }
  const path=new Path2D();
  for(const [cmd,x,y,a,b,u,v] of shapes.get(d)) {
    switch(cmd) {
      case 'M':path.moveTo(...warp(x,y));break;
      case 'L':path.lineTo(...warp(x,y));break;
      case 'Q':path.quadraticCurveTo(...warp(x,y),...warp(a,b));break;
      case 'C':path.bezierCurveTo(...warp(x,y),...warp(a,b),...warp(u,v));break;
      case 'Z':path.closePath();break;
    }
  }
  return path;
}
export function paint(c,warp=null) {
  c.lineJoin='round';c.lineCap='round';
  const pos=(x,y)=>warp ? warp(x,y) : [x,y];
  function path(d,f,s,w=1) {
    const p=buildPath(d,warp);
    if(f){c.fillStyle=f;c.fill(p)}
    if(s&&w>0){c.lineWidth=w;c.strokeStyle=s;c.stroke(p)}
    return p;
  }
  const line=(d,s,w=1)=>path(d,null,s,w);
  function dot(x,y,rx,ry,f,s,w=1,rot=0) {
    const p=new Path2D();
    p.ellipse(...pos(x,y),rx,ry,rot,0,Math.PI*2);
    return path(p,f,s,w);
  }
  function stops(g,colors) {
    colors.forEach((col,i)=>Array.isArray(col)?g.addColorStop(...col):g.addColorStop(i/(colors.length-1),col));
    return g;
  }
  const grad=(a,b,x,y,...cols)=>stops(c.createLinearGradient(a,b,x,y),cols);
  const rad=(x,y,r,...cols)=>stops(c.createRadialGradient(x,y,0,x,y,r),cols);
  function inside(d,draw) {
    c.save();c.clip(buildPath(d,warp));draw();c.restore();
  }
  return {path,line,dot,grad,rad,inside,pos};
}
export function local(c,x,y,angle,draw) {
  c.save();c.translate(x,y);if(angle)c.rotate(angle);draw();c.restore();
}
export const mix=(a,b,k)=>a+(b-a)*k;
export const len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
export const angle=(a,b)=>Math.atan2(a[0]-b[0],b[1]-a[1]);
export function bone(c,a,b,draw) {local(c,...a,angle(a,b),()=>draw(len(a,b)))}
export function lattice(w,h,cols,rows,fn) {
  const points = Array.from({length:rows+1},(_,j)=>Array.from({length:cols+1},(_,i)=>fn((i/cols-.5)*w,j*h/rows)));
  const warp=(x,y)=>{
    const xx=(x/w+.5)*cols, yy=y/h*rows;
    const i=Math.max(0,Math.min(cols-1,Math.floor(xx))), j=Math.max(0,Math.min(rows-1,Math.floor(yy)));
    const a=points[j][i], b=points[j][i+1], d=points[j+1][i], e=points[j+1][i+1];
    return [0,1].map(k=>mix(mix(a[k],b[k],xx-i),mix(d[k],e[k],xx-i),yy-j));
  };
  warp.points=points;
  return warp;
}
