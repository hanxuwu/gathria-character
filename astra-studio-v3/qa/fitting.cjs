// From the project root: node qa/fitting.cjs
// Compare with the preserved renderer: node qa/fitting.cjs --initial
// Check all six playback segments: node qa/fitting.cjs --sequence [--midpoint]
// Browser-side instrumentation runs only in memory. No source edits or assets.
const fs = require('node:fs'), path = require('node:path')
const {build} = require('esbuild'), {chromium} = require('playwright')
const initial = process.argv.includes('--initial')
const midpoint = process.argv.includes('--midpoint')
const continuous = process.argv.includes('--sequence')
if(continuous && (initial || process.argv.includes('--compare')))
  throw Error('--sequence cannot be combined with --initial or --compare')
const dir = path.resolve(__dirname, initial ? 'review/initial' : '../src')
const base = path.join(__dirname, 'fitting' + (initial ? '-initial' : continuous ? '-sequence' : '') + (midpoint ? '-midpoint' : ''))
async function bundle(folder=dir, globalName='Rig') {
  const files=['character','wardrobe','motion']
  if(continuous)files.push('sequence')
  return (await build({
    stdin:{contents:files.map(k=>'export * from "./'+k+'.js"').join(';'),resolveDir:folder},
    bundle:true, write:false, format:'iife', globalName,
    plugins:[{name:'capture-layers', setup(b) {
      b.onLoad({filter:/(character|wardrobe|head)\.js$/}, ({path})=>{
        const raw = fs.readFileSync(path,'utf8')
        return {contents:raw.replace(/function (jacket|sleeve|arm|leg|drawHead|frontTrim)\s*\(/g,
          (_,name)=>`function ${name}(...args){return globalThis.fitting('${name}',args,_${name})}
          function _${name}(`)}
      })
    }}]
  })).outputFiles[0].text
}

function compare(){
  // Same crop relative to the neck, at matched exported frame indices.
  globalThis.fitting=(_,args,draw)=>draw(...args)
  const sheet=document.createElement('canvas')
  const w=264,h=188
  sheet.width=4*w;sheet.height=3*h
  const c=sheet.getContext('2d')
  c.fillStyle='#faf7f0';c.fillRect(0,0,sheet.width,sheet.height)
  const shots=[['idle',0,48],['walk',0,18],['run',7,18],['jump',19,28]]
  for(const [col,[action,i,n]] of shots.entries())for(const [row,rig] of [Old,Rig,Rig].entries()){
    const id=row===2?col:4,look=rig.looks[id]
    const body=rig.pose(action,i/n)
    c.save();c.translate(w*col,h*row)
    c.beginPath();c.rect(1,1,w-2,h-28);c.clip()
    c.translate(w/2,25);c.scale(1.52,1.52)
    c.translate(-body.neck[0],-body.neck[1])
    rig.drawFrame(c,action,i/n,look)
    c.restore()
    c.fillStyle='#282036';c.font='bold 13px sans-serif';c.textAlign='center'
    c.fillText((row===0?'Initial':'Revised')+'  /  '+look.en+'  /  '+action+' '+i,(col+.5)*w,(row+1)*h-9)
  }
  return sheet.toDataURL()
}

function scan({midpoint,continuous,initial}) {
  const W=400,H=416
  function layer(){
    const cv=document.createElement('canvas')
    cv.width=W;cv.height=H
    return cv.getContext('2d',{willReadFrequently:true})
  }
  const names=['main','drawHead','neck','jacket','jacketInk','frontTrim','near','far',
    'nearSleeve','farSleeve','nearSleeveInk','farSleeveInk','clasp']
  const layers=Object.fromEntries(names.map(name=>[name,layer()]))
  const all=Object.values(layers), main=layers.main
  let scope, shape, warp, order, gemIndex, neckIndex, look, sequence, tie
  // Capture original Canvas transforms, clipping, layers and submission order.
  // The first filled path of each clothing panel is the cloth itself, followed
  // by its outline and then its decoration. Keep both kinds of ink separate.
  globalThis.fitting=(fn,args,draw)=>{
    const prev=scope,prevShape=shape
    if(fn==='jacket'){
      warp=args[2]
      tie=look.i===0 && !initial ? {inverse:main.getTransform().inverse()} : null
    }
    scope=fn==='arm'?(args[3]?'far':'near'):fn==='sleeve'?(args[2]?'nearSleeve':'farSleeve'):fn
    shape=null
    const value=draw(...args)
    scope=prev;shape=prevShape
    return value
  }
  const ctx=new Proxy(main,{
    set(_,key,value){for(const target of all)target[key]=value;return true},
    get(_,key){
      if(key==='fill'||key==='stroke')return (...args)=>{
        main[key](...args)
        if(scope==='leg')return
        let dest=scope
        if(scope==='jacket'||scope.endsWith('Sleeve')){
          if(!shape)shape=args[0]
          if(args[0]!==shape)dest+='Ink'
        }
        layers[dest][key](...args)
        order++
        if(!sequence[scope])sequence[scope]=order
        if(scope==='neck')neckIndex=order
        // Identify the navy outlines by their design weights. Work in
        // shirt coordinates so rotation and horizontal mirroring cancel.
        if(scope==='jacket' && tie){
          const save=part=>{tie[part]={order,m:tie.inverse.multiply(main.getTransform())}}
          if(key==='stroke' && main.strokeStyle==='#192044'){
            if(Math.abs(main.lineWidth-1.5)<.001)save('tails')
            if(Math.abs(main.lineWidth-1.7)<.001){
              save('knot')
              // Only the sailor and prince use this mask, never together.
              layers.clasp.fill(...args)
              layers.clasp.stroke(...args)
            }
          }
          if(key==='fill' && main.fillStyle==='#fff6dd')save('pearl')
          if(key==='stroke' && main.lineWidth===2)tie.lastFold=order
        }
        // The royal brooch's outer circular rim. Flood its interior for QA.
        if(look.i===4 && key==='stroke' && main.strokeStyle==='#9a4930'){
          gemIndex=order
          layers.clasp.fill(...args)
          layers.clasp.stroke(...args)
        }
      }
      const item=main[key]
      if(typeof item!=='function')return item
      if(key.startsWith('create')||key.startsWith('get'))return item.bind(main)
      return (...args)=>{for(const dest of all)dest[key](...args)}
    }
  })
  const checks={frames:0,looks:Rig.looks.map(l=>l.id),clips:{idle:48,walk:18,run:18,jump:28},
    units:'512×768 native pixels, frame numbers zero based. Coverage alpha >=128, holes alpha <240. Peak examples show first occurrence.',
    min:{},max:{},failures:{},observations:{}}
  const clips=continuous?Rig.playlist:Object.keys(checks.clips)
  if(continuous){
    if(clips.join(',')!=='idle,walk,walk,run,run,jump')throw Error('Unexpected playback order')
    checks.playlist=clips
    checks.units+=' The fourth coordinate is the zero-based playlist segment.'
  }
  let frame,action,segment
  const key=()=>{
    const point=[look.id,action,frame+(midpoint?.5:0)]
    if(continuous)point.push(segment)
    return point
  }
  checks.sampling=midpoint?'Mirrored, between consecutive 24 fps samples':'Right-facing, 24 fps'
  function record(type,name,value) {
    if(!Number.isFinite(value))throw Error(name+' invalid at '+key())
    const old=checks[type][name]
    if(!old || (type==='min'?value<old.value:value>old.value))
      checks[type][name]={value,at:key()}
  }
  function event(type,name,count){
    if(!count)return
    const e=checks[type][name]??={frames:0,peak:0}
    e.frames++
    if(count>e.peak){e.peak=count;e.at=key()}
  }
  const min=(n,v)=>record('min',n,v),max=(n,v)=>record('max',n,v)
  const fail=(n,v)=>event('failures',n,v)
  const note=(n,v)=>event('observations',n,v)
  for(look of Rig.looks) for([segment,action] of clips.entries()) for(frame=0;frame<checks.clips[action];frame++){
    const phase=key()[2]/checks.clips[action]
    const p=continuous?Rig.sampleSequence(segment,phase).body:Rig.pose(action,phase)
    const toScreen=x=>midpoint?512-x:x
    const ox=W/2-Math.round(toScreen(p.hip[0])),oy=184-Math.round(p.hip[1])
    warp=null;scope='neck';shape=null;order=neckIndex=gemIndex=0;sequence={}
    for(const dest of all){
      dest.resetTransform()
      dest.clearRect(0,0,W,H)
      dest.translate(ox,oy)
    }
    const options={flip:midpoint}
    if(continuous)options.segment=segment
    Rig.drawFrame(ctx,action,phase,look,options)
    const expected=['far','farSleeve','jacket','near','nearSleeve','drawHead']
    if(!expected.every((name,k)=>sequence[name]>(sequence[expected[k-1]]||0)))
      throw Error('Unexpected layer order at '+key())
    const data={}
    for(const name of names)data[name]=layers[name].getImageData(0,0,W,H).data
    const at=(x,y)=>{
      const u=Math.floor(toScreen(x))+ox, v=Math.floor(y)+oy
      if(u<0||v<0||u>=W||v>=H)throw Error('Probe outside capture at '+key())
      return (u+v*W)*4+3
    }
    function local(a,b){
      const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)
      return (x,y)=>at(a[0]+(x*dy+y*dx)/d,a[1]+(y*dy-x*dx)/d)
    }
    const {neck,jacket,drawHead,clasp,main:rgba}=data
    let collarGap=0
    const collar=local(p.neck,p.hip)
    // A narrow band from the inside of the jaw to the chest. Verify the
    // two buried overlaps independently so a sleeve cannot conceal a break.
    for(let x=-14;x<=18;x++){
      let jaw=0,edge=0
      for(let y=-27;y<=35;y++){
        const i=collar(x,y)
        if(neck[i]>=128){jaw+=drawHead[i]>=128;edge+=jacket[i]>=128}
        if(Math.max(neck[i],drawHead[i],jacket[i],data.frontTrim[i])<128 || rgba[i]<240)collarGap++
      }
      min('jawNeckDepth',jaw);min('neckCoatDepth',edge)
      if(!jaw||!edge)collarGap++
    }
    fail('openCollar',collarGap)
    // During lift the back of the neck is exposed beyond the central
    // collar band. Measure contact with the head and visible neck length
    // against the jacket and trim, independent of sleeve occlusion.
    const gathering=continuous && ((segment===4 && frame>=16)||(segment===5 && frame<3))
    if(!initial && (gathering || (action==='jump' && frame>=4 && frame<=11))){
      for(let x=-19;x<=-15;x++){
        let buried=0,exposed=0
        for(let y=-27;y<=22;y++){
          const i=collar(x,y)
          if(neck[i]>=128){
            if(drawHead[i]>=128)buried++
            else if(Math.max(jacket[i],data.frontTrim[i])<128)exposed++
          }
        }
        min('napeDepth',buried)
        max('napeExposure',exposed)
        fail('detachedNape',buried<12 || exposed>21 ? 1:0)
      }
    }
    for(const side of ['near','far']){
      const {shoulder,elbow,wrist,knee,ankle,hip}=p[side]
      const sleeve=data[side+'Sleeve'],skin=data[side],arm=local(shoulder,elbow)
      let root=0,leak=0,cuffHoles=0,jointHoles=0
      for(let x=-20;x<=20;x++)for(let y=-20;y<=25;y++){
        const i=arm(x,y)
        if(x*x+y*y<=400 && sleeve[i]>=128 && jacket[i]>=128)root++
        if(y>=0 && Math.abs(x)<=18 && skin[i]>=128 && sleeve[i]<128)leak++
      }
      min(side+'RootOverlapArea',root)
      // The chest rotates between the raised sleeves during compression.
      // Keep most of each 20 px shoulder disc inside the jacket.
      fail(side+'RootDetached',root<(gathering?900:80)?1:0)
      fail(side+'UpperArmExposed',leak)
      for(let x=-14;x<=14;x++){
        let under=0,hem=-1
        for(let y=20;y<=44;y++){
          const i=arm(x,y)
          if(sleeve[i]>=128){hem=y;under+=skin[i]>=128}
          if(Math.max(sleeve[i],skin[i])<128 || rgba[i]<240)cuffHoles++
        }
        min('hemDepth',hem);max('hemDepth',hem)
        min('skinUnderHem',under)
        if(hem<26||hem>40||under<6)cuffHoles++
      }
      fail(side+'CuffGapsOrMisalignment',cuffHoles)
      for(const [a,b,r] of [[shoulder,elbow,11],[elbow,wrist,11],[hip,knee,12],[knee,ankle,12]]){
        const sample=local(a,b)
        for(let y=0;y<=Math.hypot(a[0]-b[0],a[1]-b[1]);y++)
          for(let x=-r;x<=r;x++)if(rgba[sample(x,y)]<240)jointHoles++
      }
      for(const q of [shoulder,elbow,wrist,knee,ankle]){
        for(let x=-12;x<=12;x++)for(let y=-12;y<=12;y++)
          if(x*x+y*y<=144&&rgba[at(q[0]+x,q[1]+y)]<240)jointHoles++
      }
      fail(side+'JointHoles',jointHoles)
    }
    for(const panel of ['jacket','nearSleeve','farSleeve']){
      const base=data[panel],ink=data[panel+'Ink']
      let outside=0,area=0
      for(let i=3;i<base.length;i+=4)if(ink[i]>=128){
        area++
        outside+=base[i]<128
      }
      min(panel+'PrintArea',area)
      max(panel+'PrintSpill',outside)
      fail(panel+'InkOutside',outside);fail(panel+'MissingInk',area<30?1:0)
    }
    const pts=warp.points
    if(p.shoulderRise>0){
      // Compare the rendered grid against the same pose with no shoulder pull.
      // The sleeve side must follow the shoulder without moving the collar or hem.
      const lift=arm=>Math.max(0,1-(arm.elbow[1]-arm.shoulder[1])/55)
      const neutral=Rig.pattern(lift(p.near),lift(p.far),(p.near.shoulder[0]-p.neck[0]+31)*.11).points
      const follow=(neutral[0][1][1]-pts[0][1][1])/p.shoulderRise
      min('shoulderFollow',follow);max('shoulderFollow',follow)
      fail('detachedShoulder',follow<.5 || follow>.85?1:0)
      // A positive Jacobian alone cannot detect stretched print along the shoulder.
      const edge=grid=>Math.hypot(...grid[0][1].map((x,k)=>x-grid[0][2][k]))
      const stretch=edge(pts)/edge(neutral)
      max('shoulderEdgeRatio',stretch)
      fail('stretchedShoulder',stretch>1.25?stretch:0)
      let drift=0
      for(const [j,row] of pts.entries())for(const [i,[x,y]] of row.entries()){
        if(i<2 && j<5)continue
        const [a,b]=neutral[j][i]
        drift=Math.max(drift,Math.hypot(x-a,y-b))
      }
      max('shoulderAnchorDrift',drift)
      fail('shoulderPullOutsideSeam',drift>1e-7?drift:0)
    }
    // Bilinear cell Jacobian extrema occur at the corners.
    for(let j=1;j<pts.length;j++)for(let k=1;k<pts[j].length;k++){
      for(const row of [j-1,j])for(const col of [k-1,k]){
        const a=pts[row][k],b=pts[row][k-1],c=pts[j][col],d=pts[j-1][col]
        const det=(a[0]-b[0])*(c[1]-d[1])-(a[1]-b[1])*(c[0]-d[0])
        min('gridCellJacobian',+det.toFixed(2));fail('foldedPattern',det<=0?1:0)
      }
    }
    // During landing, the jaw must clear the front seams, knot and brooch.
    // A passing arm can hide them naturally, so compare the layers directly.
    if(!initial && action==='jump' && frame>=14){
      // Empty native rows between the jaw and the closest part of each
      // decoration in the same column. Check both sides of foot contact.
      if(frame<=18){
        const bottom=new Int16Array(W).fill(-1)
        for(let y=0,i=3;y<H;y++)for(let x=0;x<W;x++,i+=4)
          if(drawHead[i]>=128)bottom[x]=y
        function clearance(part,layer,limit){
          let gap=H
          for(let x=0;x<W;x++){
            if(bottom[x]<0)continue
            for(let y=0;y<H;y++)if(layer[4*(y*W+x)+3]>=128){
              gap=Math.min(gap,y-bottom[x]-1)
              break
            }
          }
          min('landing'+part+'Gap',gap)
          fail('tightLanding'+part,gap<limit || gap===H?1:0)
        }
        clearance('Trim',data.frontTrim,1)
        if(look.i===0 || look.i===4)clearance(look.i===0?'Knot':'Brooch',clasp,look.i===0?28:8)
      }
      let trim=0,hidden=0,area=0,covered=0
      for(let i=3;i<jacket.length;i+=4){
        if(data.frontTrim[i]>=128){trim++;hidden+=drawHead[i]>=128}
        if(clasp[i]>=128){area++;covered+=drawHead[i]>=128}
      }
      min('landingTrimArea',trim)
      max('headOverLandingTrim',hidden)
      fail('missingLandingTrim',trim?0:1)
      fail('headOverLandingTrim',hidden)
      if(look.i===0 || look.i===4){
        const part=look.i===0?'Knot':'Brooch'
        min('landing'+part+'Area',area)
        max('headOverLanding'+part,covered)
        fail('missingLanding'+part,area?0:1)
        fail('headOverLanding'+part,covered)
      }
    }
    if(sequence.frontTrim){
      let spill=0
      const pts=[]
      for(let y=0;y<=60;y++)for(let x=-40;x<=69;x++){
        const i=collar(x,y)
        if(data.frontTrim[i]>=128 && Math.max(neck[i],jacket[i])<128)pts.push([x,y])
      }
      for(let i=3;i<jacket.length;i+=4)if(data.frontTrim[i]>=128 && Math.max(neck[i],jacket[i])<128)spill++
      if(spill>(checks.max.frontTrimSpill?.value||0))checks.trimPeakLocalXY=pts
      max('frontTrimSpill',spill)
      fail('floatingCollarTrim',spill)
    }
    if(tie){
      const {tails,knot,pearl,lastFold}=tie
      if(!tails||!knot||!pearl||!lastFold)throw Error('Sailor trim not found at '+key())
      fail('tieLayerOrder',lastFold<tails.order && tails.order<knot.order && knot.order<pearl.order?0:1)
      const [x,y]=warp(24,56)
      for(const [part,{m},angle] of [['tails',tails,p.scarf*.15],['knot',knot,0],['pearl',pearl,0]]){
        const expected=new DOMMatrix().translate(x,y).rotate(angle*180/Math.PI)
        const error=Math.max(...['a','b','c','d','e','f'].map(k=>Math.abs(m[k]-expected[k])))
        max(part+'TransformError',+error.toFixed(7))
        fail(part+'OffAnchor',error>.0001?1:0)
      }
    }
    if(look.i===4){
      let area=0,covered=0,arm=0,head=0
      for(let i=3;i<clasp.length;i+=4)if(clasp[i]>=128){
        area++
        covered+=gemIndex<neckIndex && neck[i]>=128
        arm+=Math.max(data.near[i],data.nearSleeve[i])>=128
        head+=drawHead[i]>=128
      }
      min('broochArea',area)
      fail('missingOrClippedBrooch',area<210?1:0)
      fail('neckCoversBrooch',covered)
      note('nearArmCoversBrooch',arm);note('headCoversBrooch',head)
    }
    checks.frames++
  }
  return checks
}

;(async()=>{
  const script=await bundle()
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try{
    const page=await browser.newPage()
    await page.addScriptTag({content:script})
    if(!initial && process.argv.includes('--compare')){
      await page.addScriptTag({content:await bundle(path.join(__dirname,'review/initial'),'Old')})
      fs.writeFileSync(base+'.png',Buffer.from((await page.evaluate(compare)).split(',')[1],'base64'))
    }
    const result=await page.evaluate(scan,{midpoint,continuous,initial})
    const output=JSON.stringify(result,null,2)+'\n'
    fs.writeFileSync(base+'.json',output)
    console.log(JSON.stringify(result))
    if(result.frames!==(continuous?740:560)||Object.keys(result.failures).length)process.exitCode=1
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
