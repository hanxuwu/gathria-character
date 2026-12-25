const { chromium } = require('playwright')
const { buildSync } = require('esbuild')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const bundle = buildSync({
  stdin: {contents:'export * from "./src/head.js"; export * from "./src/motion.js"', resolveDir: process.cwd()},
  bundle:true, write:false, format:'iife',globalName:'Rig'
}).outputFiles[0].text
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']})
 try {
  const page=await browser.newPage()
  await page.addScriptTag({content:bundle})
  const {expressionAt}=await import('../src/head.js')
  for(const [action,n,cols] of [['idle',48,8],['walk',18,6],['run',18,6],['jump',28,7]]){
   const sequence = Array.from({length:n}, (_,i)=>expressionAt(action,i/n))
   assert.deepEqual(expressionAt(action,0),expressionAt(action,1))
   for (const e of sequence){
    assert(Object.values(e).every(Number.isFinite))
    assert(e.blink>=0 && e.blink<=1)
    if (['walk','run'].includes(action))assert.equal(e.blink,0)
   }
   if (action==='jump'){
    assert.deepEqual(sequence[0], expressionAt('idle',0))
    assert.deepEqual(sequence.at(-1), sequence[0])
    const {sampleSequence}=await import('../src/sequence.js')
    const standalone=f=>expressionAt('jump',f/n)
    const continuous=f=>f<0 ? sampleSequence(4,1+f/18).face : sampleSequence(5,f/n).face
    // The last running stride leads into a single blink. These bounds are
    // eyelid control values, not the visible area of the rendered iris.
    assert(continuous(0).blink>.39 && continuous(0).blink<.50)
    for(const at of [standalone,continuous]){
     assert(at(1).blink>.68 && at(1).blink<.82)
     assert(at(2).blink>.985 && at(3).blink>.985)
     assert(at(4).blink>.78 && at(4).blink<.90)
     assert(at(5).blink>.13 && at(5).blink<.25)
     assert(at(18).squint>.23 && at(18).squint<.32)
     let prev=at(at===standalone?0:-2)
     for(let i=(at===standalone?0:-2)*128;i<=27*128;i++){
      const f=i/128,e=at(f)
      assert(e.blink>=0 && e.blink<=1 && e.squint>=0 && e.squint<.32)
      assert(f<=3 ? e.blink>=prev.blink : e.blink<=prev.blink)
      if(f>=6)assert.equal(e.blink,0)
      if(f>=14)assert(f<=18.5 ? e.squint>=prev.squint : e.squint<=prev.squint)
      if(f>=3 && at===continuous)assert.deepEqual(e,standalone(f))
      prev=e
     }
    }
   }
   const result=await page.evaluate(([action,n,cols])=>{
    const canvas=document.createElement('canvas')
    canvas.width=184*cols
    canvas.height=180*Math.ceil(n/cols)
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#e1dee8'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    for(let i=0;i<n;i++){
     const t=i/n,{headAngle,hair}=Rig.pose(action,t)
     ctx.save()
     ctx.translate(184*(i%cols),180*Math.floor(i/cols))
     ctx.beginPath()
     ctx.rect(0,0,180,176)
     ctx.clip()
     ctx.save()
     ctx.translate(118,65)
     ctx.rotate(headAngle)
     ctx.translate(-49,65)
     Rig.drawHead(ctx,{...Rig.expressionAt(action,t),bounce:hair})
     ctx.restore()
     ctx.fillStyle='white'
     ctx.fillText(String(i+1).padStart(2,'0'),4,13)
     ctx.restore()
    }
    return canvas.toDataURL()
   },[action,n,cols])
   fs.writeFileSync('qa/expression-'+action+'.png',Buffer.from(result.split(',')[1],'base64'))
   console.log(action,n,'frames, fully closed eyes in frames', sequence.flatMap((e,i)=>e.blink>.98 ? [i+1] : []))
  }
 }finally{await browser.close()}
})()
