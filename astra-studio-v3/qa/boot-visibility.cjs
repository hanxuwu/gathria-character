// Track the trailing boot as it passes behind the planted leg. Run from
// the project root, optionally with RIG_DIR pointing to a prior V3 build.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {build}=require('esbuild')
const {chromium}=require('playwright')

function measure(flip){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const c=canvas.getContext('2d',{willReadFrequently:true})
  function area(){
    const {data}=c.getImageData(0,0,128,128)
    let count=0
    for(let i=3;i<data.length;i+=4)if(data[i]>=128)count++
    return count
  }
  let exposed
  const band=document.createElement('canvas')
  band.width=512;band.height=131
  const edge=band.getContext('2d',{willReadFrequently:true})
  // Match the native 570–700 row band used to compare the leg outline
  // with the sailor reference. Ignore isolated antialiasing pixels.
  function trailingEdge(body,options,look){
    edge.reset()
    edge.translate(0,-570)
    Rig.drawCharacter(edge,body,look,options)
    const {data}=edge.getImageData(0,0,512,131)
    for(let x=0;x<512;x++){
      let hits=0
      const u=flip?511-x:x
      for(let y=0;y<131;y++)if(data[(y*512+u)*4+3]>=128 && ++hits===3)return x
    }
    throw Error('Missing leg outline')
  }
  // Paint only the far shoe. All other layers erase it in draw order.
  // Take the denominator after the far trouser cuff has covered its boot.
  globalThis.layer=(name,args,draw)=>{
    if(args[0]===edge)return draw(...args)
    const far=args.at(-1)
    if(name==='shoe' && far){
      c.save()
      c.globalCompositeOperation='source-over'
      draw(...args)
      c.restore()
    }else{
      draw(...args)
      if(name==='leg' && far)exposed=area()
    }
  }
  return Rig.looks.map(look=>{
    const outline=[]
    function sample(i){
      const f=i/8,segment=f<0?4:5,t=f<0?1+f/18:f/28
      const {body,face}=Rig.sampleSequence(segment,t)
      const options={...face,flip}
      if(f===-1 || f===0)outline.push(trailingEdge(body,options,look))
      const [x,y]=body.far.ankle
      c.reset()
      c.translate(64-Math.round(flip?512-x:x),64-Math.round(y))
      c.globalCompositeOperation='destination-out'
      exposed=0
      Rig.drawCharacter(c,body,look,options)
      const visible=area()
      if(!exposed || visible>exposed)throw Error('Missing far boot mask')
      return {f,exposed,visible,fraction:+(visible/exposed).toFixed(5)}
    }
    const samples=Array.from({length:33},(_,i)=>sample(i-8))
    // Kling 69–81. The rear boot passes behind the near shin a second
    // time as the legs fold, then emerges before landing.
    const tuck=Array.from({length:97},(_,i)=>sample(i+6*8))
    return {look:look.id,samples,tuck,outline,flip}
  })
}

async function main(){
  const dir=path.resolve(process.env.RIG_DIR||'src')
  const script=await build({
    stdin:{contents:'export * from "./sequence.js";export * from "./character.js";export * from "./wardrobe.js"',resolveDir:dir},
    bundle:true,write:false,format:'iife',globalName:'Rig',
    plugins:[{name:'boot-mask',setup(b){
      b.onLoad({filter:/\/character\.js$/},({path})=>{
        const source=fs.readFileSync(path,'utf8')
        return {contents:source.replace(/function (shoe|leg)\s*\(/g,
          'function $1(...args){return globalThis.layer("$1",args,_$1)} function _$1(')}
      })
    }}]
  })
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try{
    const page=await browser.newPage({offline:true})
    await page.addScriptTag({content:script.outputFiles[0].text})
    const cases=[...await page.evaluate(measure,false),...await page.evaluate(measure,true)]
    fs.writeFileSync(process.argv[2]||'qa/boot-visibility.json',JSON.stringify(cases,null,2)+'\n')
    assert.equal(cases.length,10)
    for(const {look,samples,tuck,outline,flip} of cases){
      const values=samples.map(s=>s.fraction)
      const low=values.indexOf(Math.min(...values))
      console.log(look,flip?'left':'right',outline,'56/63/64/65/66',values.filter((_,i)=>i%8===0),'minimum at',samples[low].f)
      if(process.env.RIG_DIR)continue
      assert.ok(tuck[8].fraction>.985 && tuck[16].fraction>.68,
        look+' rear boot obscured too early at frames 70–71')
      assert.ok(tuck.every(s=>s.fraction>.50) && tuck[24].fraction>.525 && tuck[40].fraction>.66,
        look+' rear boot disappears behind the knee during the tuck')
      // Measure the painted area as well as the ratio through the fold.
      // A high ratio can also mean the cuff covered most of the shoe.
      const fold=tuck.slice(0,49)
      assert.ok(fold.every((s,i)=>s.visible>1180 && s.exposed>2280 &&
        (!i || Math.abs(s.visible-fold[i-1].visible)<125)),
        look+' rear boot shrinks or flickers during the tuck')
      // Check absolute area through frames 77 and 78 in both directions.
      assert.ok(tuck.slice(64,73).every(s=>s.fraction>.98 && s.visible>2280 && s.exposed>2300),
        look+' rear boot hidden on descent')
      for(let i=1;i<tuck.length;i++)
        assert.ok(Math.abs(tuck[i].fraction-tuck[i-1].fraction)<.055,
          look+' rear boot flickers during tuck at '+(63+tuck[i].f))
      // The reference moves back between 56 and 63. Keep the end of
      // the run stable while reducing how far ahead the gather starts.
      if(look==='chalk-sailor'){
        assert.ok(Math.abs(outline[0]-159)<=20 && Math.abs(outline[1]-98)<=53,
          'rear outline drifts at the cut')
      }
      assert.ok(values[0]>.95 && values[8]>.97 && values[24]>.6 && values[32]>.85,
        look+' rear boot arrives too early or remains hidden')
      assert.ok(Math.abs(samples[low].f-1)<.4 && values[low]>.15 && values[low]<.4,
        look+' rear boot should pass behind the shin near frame 64')
      for(let i=1;i<values.length;i++){
        const delta=values[i]-values[i-1]
        assert.ok(Math.abs(delta)<.16 && delta*(i<=low?-1:1)>-.01,
          look+' rear boot flickers at jump offset '+samples[i].f)
      }
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
