// From project root: [RIG_DIR=night/run-check/before] node qa/hand-visibility.cjs [report.json]
const fs = require('node:fs')
const path = require('node:path')
const {build} = require('esbuild')
const {chromium} = require('playwright')
const dir = path.resolve(process.env.RIG_DIR || path.join(__dirname,'../src'))
const output = process.argv[2] || path.join(__dirname,'hand-visibility.json')
const {styles,actions:{run:{frames},jump:{frames:jumpFrames}}} = require('../assets/kling/index.json')

async function bundle(){
  const result = await build({
    stdin:{contents:'export * from "./character.js"; export * from "./wardrobe.js"; export * from "./motion.js"',resolveDir:dir},
    bundle:true,write:false,format:'iife',globalName:'Rig',
    plugins:[{name:'fist-mask',setup(b){
      b.onLoad({filter:/\/character\.js$/},({path})=>{
        const raw=fs.readFileSync(path,'utf8')
        return {contents:raw.replace(/function fingers\s*\(/,
          'function fingers(...args){return globalThis.capture(args,drawFingers)} function drawFingers(')}
      })
    }}]
  })
  return result.outputFiles[0].text
}

function measure({frames,jumpFrames,style}){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=768
  const c=canvas.getContext('2d',{willReadFrequently:true})
  const look=Rig.looks.find(l=>l.id===style)
  const round=x=>+x.toFixed(3)
  function read(){
    const {data,width}=c.getImageData(0,0,canvas.width,canvas.height)
    let area=0,x=0,y=0
    for(let i=3,p=0;i<data.length;i+=4,p++)if(data[i]>=128){
      area++
      x+=p%width+.5
      y+=Math.floor(p/width)+.5
    }
    return {area,centroid:area?[round(x/area),round(y/area)]:null}
  }

  // Render once per side. Preserve the renderer's transforms, clips, gradients
  // and alpha. Only the target's first fill contributes to its base mask.
  // Later paint erases that mask, including the other hand and its ink.
  let target,inside,full
  globalThis.capture=(args,draw)=>{
    if(args[1]!==target)return draw(...args)
    if(full)throw Error('Duplicate fist')
    inside=true
    draw(...args)
    inside=false
    if(!full?.area)throw Error('Missing fist base fill')
  }
  const ctx=new Proxy(c,{
    set(obj,k,v){obj[k]=v;return true},
    get(obj,k){
      if(k==='fill'||k==='stroke'||k==='fillRect'||k==='strokeRect'||k==='drawImage'){
        return (...args)=>{
          if(inside){
            if(!full && k==='fill'){
              c.fill(...args)
              full=read()
            }
          }else if(full){
            c.save()
            c.globalCompositeOperation='destination-out'
            c[k](...args)
            c.restore()
          }
        }
      }
      const value=obj[k]
      return typeof value==='function'?value.bind(obj):value
    }
  })
  function hand(t,far,limb,action='run',segment){
    c.reset()
    target=far
    inside=false
    full=null
    Rig.drawFrame(ctx,action,t,look,{segment})
    if(!full)throw Error('Missing fingers call')
    const visible=read()
    if(visible.area>full.area)throw Error('Visible area exceeds mask')
    return {elbow:limb?.elbow.map(round),wrist:limb?.wrist.map(round),
      full,visible,visibleFraction:+(visible.area/full.area).toFixed(5)}
  }
  // Check the continuous swing too: at playback rates above 24 Hz, a
  // stray flash just before or after the rear extreme is easy to miss.
  // Keep chronological order across the last-to-first frame boundary.
  const sweep=(from,to)=>Array.from({length:(to-from)*8+1},(_,i)=>{
    const offset=(from-frames[0]+i/8)%frames.length
    const klingFrame=frames[0]+offset,t=offset/frames.length
    const {visibleFraction}=hand(t,true,Rig.pose('run',t).far)
    return {klingFrame,visibleFraction}
  })
  // Continue past the last export sample up to the idle seam. The far
  // hand can slide behind the hip while the last pose is relaxing.
  const landing=Array.from({length:(jumpFrames.at(-1)+1-80)*8+1},(_,i)=>{
    const klingFrame=80+i/8,t=(klingFrame-jumpFrames[0])/jumpFrames.length
    const {visibleFraction}=hand(t,true,Rig.pose('jump',t).far,'jump')
    return {jumpFrame:klingFrame-jumpFrames[0],visibleFraction}
  })
  // Offset zero is the first jumping frame of continuous playback.
  // The cheek can briefly occlude the far knuckles during the blink.
  const gather=Array.from({length:5*8+1},(_,i)=>{
    const f=i/8-2
    const {visibleFraction}=f<0
      ?hand(1+f/frames.length,true,null,'run',4)
      :hand(f/jumpFrames.length,true,null,'jump',5)
    return {jumpFrame:f,visibleFraction}
  })
  // Quarter frames include the deepest bend, where the wrist comes
  // closest to the cuff. Only the first three poses differ in playback.
  const lift=(steps,segment)=>Array.from({length:steps},(_,i)=>{
    const {visibleFraction}=hand(i/(4*jumpFrames.length),false,null,'jump',segment)
    return {jumpFrame:i/4,visibleFraction}
  })
  // Both hands should remain clear of the sleeves and face from
  // descent until the elbows have folded back alongside the waist.
  const impact=Array.from({length:10*8+1},(_,i)=>{
    const klingFrame=74+i/8,t=(klingFrame-jumpFrames[0])/jumpFrames.length
    return {klingFrame,near:hand(t,false,null,'jump').visibleFraction,
      far:hand(t,true,null,'jump').visibleFraction}
  })
  // The standalone jump starts behind the hip, then shares the running
  // takeoff from frame 66. Follow the far fist until the original apex.
  const farLaunch=Array.from({length:10*8+1},(_,i)=>{
    const jumpFrame=i/8
    const {visibleFraction}=hand(jumpFrame/jumpFrames.length,true,null,'jump')
    return {jumpFrame,visibleFraction}
  })
  return {
    action:'run',look:look.id,
    landing,gather,nearLaunch:lift(41),nearApproach:lift(12,5),
    farLaunch,impact,
    rearSweep:sweep(41,45),
    emerge:sweep(46,49),
    withdraw:sweep(55,58),
    units:'512x768 native px, origin top left, +y down. Area counts pixels with alpha >=128. Centroid is mean pixel center [x,y], null at zero area.',
    method:'Full = first fingers fill only, excluding outline. Visible = full after removing subsequent paint outside that fingers call. klingFrame labels timing only.',
    frames:frames.map((klingFrame,frame)=>{
      const t=frame/frames.length,p=Rig.pose('run',t)
      return {frame,klingFrame,near:hand(t,false,p.near),far:hand(t,true,p.far)}
    })
  }
}

;(async()=>{
  const script=await bundle()
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try{
    const page=await browser.newPage({offline:true})
    await page.addScriptTag({content:script})
    const cases=[]
    for(const style of styles)cases.push(await page.evaluate(measure,{frames,jumpFrames,style}))
    const [report,...others]=cases
    report.others=others
    fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n')
    for(const test of cases){
      const fraction=n=>test.frames.find(f=>f.klingFrame===n).far.visibleFraction
      const near=Math.min(...test.frames.map(f=>f.near.visibleFraction))
      const sweep=test.rearSweep.map(s=>s.visibleFraction)
      const peak=sweep.indexOf(Math.max(...sweep))
      const rearFrames=[39,42,43,44,47,56]
      console.log(test.look,'min near',near,'far at',rearFrames.join('/'),rearFrames.map(fraction).join('/'))
      // Old rigs are comparison data. Only enforce the current renderer's checks.
      if(process.env.RIG_DIR)continue
      if([...test.nearLaunch,...test.nearApproach].some(s=>s.visibleFraction<.999))
        throw Error('Near fist clipped by the cuff during takeoff: '+test.look)
      if(test.impact.length!==81 || test.impact.some(p=>p.near<.999 || p.far<.99))
        throw Error('Fist clipped on descent or impact: '+test.look)
      const farLift=test.farLaunch.map(s=>s.visibleFraction)
      if(farLift.length!==81 || farLift[0]!==test.landing.at(-1).visibleFraction ||
         farLift.slice(0,5).some((v,i)=>i && v<farLift[i-1]) || Math.min(...farLift.slice(4))<.99)
        throw Error('Far fist fails to clear the hip or disappears at takeoff: '+test.look)
      const gather=test.gather.map(s=>s.visibleFraction)
      const low=gather.indexOf(Math.min(...gather))
      if(gather[low]<.89 || gather[low]>.99 || Math.abs(test.gather[low].jumpFrame)>.5 ||
         gather.some((v,i)=>i>0 && (v-gather[i-1])*(i<=low?-1:1)<-.01))
        throw Error('Far fist flashes or crosses the face during the blink: '+test.look)
      const landing=test.landing.map(s=>s.visibleFraction)
      if(landing.length!==89 || Math.min(...landing.slice(0,73))<.99 ||
         Math.min(...landing)<.85 || landing.some((v,i)=>i>0 && v-landing[i-1]>.01))
        throw Error('Far hand disappears or flashes while recovering: '+test.look)
      if(test.frames.length!==18 || near<.999 ||
         fraction(39)<.24 || fraction(47)<.60 || fraction(56)<.84 ||
         test.frames.slice(9,17).some(f=>f.far.visibleFraction<.96))
        throw Error('Unexpected running hand occlusion: '+test.look)
      for(const [samples,direction] of [[test.emerge,1],[test.withdraw,-1]]){
        for(let i=1;i<samples.length;i++){
          const delta=samples[i].visibleFraction-samples[i-1].visibleFraction
          if(direction*delta<-.01)
            throw Error('Far fist flickers at '+test.look+' '+samples[i].klingFrame)
        }
      }
      if(fraction(41) || fraction(45) || fraction(42)<.04 ||
         fraction(43)<=fraction(42) || fraction(43)>.5 ||
         fraction(44)<=0 || fraction(44)>=fraction(42) ||
         Math.abs(test.rearSweep[peak].klingFrame-43)>.5 ||
         sweep.some((v,i)=>i>0 && (v-sweep[i-1])*(i<=peak?1:-1)<-.01))
        throw Error('Expected a single brief glimpse of the rear fist: '+test.look)
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
