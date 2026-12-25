// Run with node qa/bounds.cjs [path-to-project-with-playwright-and-esbuild].
const path = require('node:path')
const {createRequire} = require('node:module')
const fs = require('node:fs')
const root = path.resolve(__dirname,'..')
const load = createRequire(path.resolve(process.argv[2] || root,'package.json'))
const {chromium} = load('playwright')
const {buildSync} = load('esbuild')
const source = buildSync({
  stdin: {contents:'export * from "./src/character.js"; export * from "./src/wardrobe.js"; export * from "./src/motion.js"', resolveDir:root},
  format:'iife',globalName:'Rig',bundle:true,write:false
}).outputFiles[0].text

function measure() {
  const clips={idle:48,walk:18,run:18,jump:28}
  const pad=32,w=512+2*pad,h=768+2*pad
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.translate(pad,pad)
  const queue=new Int32Array(w*h)
  const mask=new Uint8Array(w*h)
  const summary={size:[512,768],fps:24,looks:Rig.looks.map(l=>l.id),frames:0,
    convention:'Inclusive pixel coordinates, alpha > 0. Frames are zero-based per action. Gaps measured from each look’s resting bottom pixel.',
    actions:{},warnings:[]}
  function scan(action,t,look) {
    ctx.clearRect(-pad,-pad,w,h)
    Rig.drawFrame(ctx,action,t,look)
    const rgba=ctx.getImageData(0,0,w,h).data
    let left=w,right=-1,top=h,bottom=-1
    for(let i=0;i<w*h;i++) {
      const a=rgba[4*i+3]
      mask[i]=+(a>=128)
      if(!a)continue
      const x=i%w-pad,y=Math.floor(i/w)-pad
      if(x<left)left=x
      if(x>right)right=x
      if(y<top)top=y
      if(y>bottom)bottom=y
    }
    if(left<=0||top<=0||right>=511||bottom>=767||right<left)
      summary.warnings.push({issue:'edge contact or blank',action,t,look:look.id,left,right,top,bottom})
    // Eight-connected opaque components. Ignore isolated antialiasing flecks.
    let components=0
    for(let i=0;i<mask.length;i++){
      if(!mask[i])continue
      mask[i]=0
      queue[0]=i
      let tail=1
      for(let j=0;j<tail;j++) {
        const center=queue[j]
        for(let row=center-w;row<=center+w;row+=w) {
          for(let n=row-1;n<=row+1;n++) if(mask[n]) {
            mask[n]=0;queue[tail++]=n
          }
        }
      }
      if(tail>=24)components++
    }
    if(components!==1)summary.warnings.push({issue:'disconnected silhouette',action,t,look:look.id,components})
    return {left,right,top,bottom,rgba}
  }
  function delta(a,b) {
    let overlap=0,union=0
    for(let i=3;i<a.length;i+=4){
      const x=a[i]>=128,y=b[i]>=128
      overlap+=x&&y;union+=x||y
    }
    return +(1-overlap/union).toFixed(4)
  }
  for(const [action,count] of Object.entries(clips)){
    const stat={left:512,right:-1,top:768,bottom:-1,framesPerLook:count,
      maxSilhouetteChange:0,peakTransition:[],lastToFirstChange:0}
    summary.actions[action]=stat
    const gaps=[]
    for(const look of Rig.looks){
      let first,prev
      const clearance=[]
      for(let i=0;i<count;i++){
        const frame=scan(action,i/count,look)
        summary.frames++
        stat.left=Math.min(frame.left,stat.left)
        stat.right=Math.max(frame.right,stat.right)
        stat.top=Math.min(frame.top,stat.top)
        stat.bottom=Math.max(frame.bottom,stat.bottom)
        if(!i)first=frame
        else {
          const d=delta(prev.rgba,frame.rgba)
          if(d>stat.maxSilhouetteChange){
            stat.maxSilhouetteChange=d
            stat.peakTransition=[i-1,i]
          }
        }
        if(action==='jump')clearance.push(first.bottom-frame.bottom)
        prev=frame
      }
      if(action==='jump')gaps.push(clearance)
      const seam=delta(first.rgba,prev.rgba)
      stat.lastToFirstChange=Math.max(stat.lastToFirstChange,seam)
      if(seam>stat.maxSilhouetteChange*1.2+.01)
        summary.warnings.push({issue:'abrupt loop seam',action,look:look.id,seam})
    }
    if(action==='jump') {
      const gap=gaps[0].map((_,i)=>Math.min(...gaps.map(g=>g[i])))
      const air=gap.flatMap((y,i)=>y>2?[i]:[])
      stat.minClearanceByFrame=gap
      stat.airborneAbove2px={first:air[0],last:air.at(-1),count:air.length,seconds:air.length/24,peakPx:Math.max(...gap),peakFrame:gap.indexOf(Math.max(...gap))}
      if(!air.length||air.length!==air.at(-1)-air[0]+1||gap.at(-1)>2)
        summary.warnings.push({issue:'unexpected jump contact'})
    }
    if(Math.abs(count/24-Rig.periods[action])>1e-8)summary.warnings.push({issue:'period mismatch',action})
  }
  const {idle,walk,run,jump}=summary.actions
  summary.observations={
    rollingSolePixelsBelowRest:{walk:walk.bottom-idle.bottom,run:run.bottom-idle.bottom},
    highestMotionJumpFrames:jump.peakTransition,
    note:'Rotating shoe outlines can extend below the resting baseline. Jump frame indices refer to the two samples with the largest silhouette change. These are review points, not clipping failures.'
  }
  summary.continuity='Silhouette change is 1 minus intersection over union at alpha >=128. Last-to-first includes jump recovery. Connected component checks ignore flecks under 24 px.'
  return summary
}

async function main() {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
  try {
    const page=await browser.newPage()
    await page.addScriptTag({content:source})
    const result=await page.evaluate(measure)
    const text=JSON.stringify(result,null,2)+'\n'
    fs.writeFileSync(path.join(__dirname,'bounds.json'),text)
    console.log(text)
    if(result.frames!==560||result.warnings.length)process.exitCode=1
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
