// Track the trailing boot as it passes behind the planted leg. Run from
// the project root, optionally with RIG_DIR pointing to a prior V3 build.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {build}=require('esbuild')
const {chromium}=require('playwright')

function measure(){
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
  // Paint only the far shoe. All other layers erase it in draw order.
  // Take the denominator after the far trouser cuff has covered its boot.
  globalThis.layer=(name,args,draw)=>{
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
    const samples=[]
    for(let i=-8;i<=24;i++){
      const f=i/8,segment=f<0?4:5,t=f<0?1+f/18:f/28
      const {body,face}=Rig.sampleSequence(segment,t)
      const [x,y]=body.far.ankle
      c.reset()
      c.translate(64-Math.round(x),64-Math.round(y))
      c.globalCompositeOperation='destination-out'
      exposed=0
      Rig.drawCharacter(c,body,look,face)
      const visible=area()
      if(!exposed || visible>exposed)throw Error('Missing far boot mask')
      samples.push({f,exposed,visible,fraction:+(visible/exposed).toFixed(5)})
    }
    return {look:look.id,samples}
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
    const cases=await page.evaluate(measure)
    fs.writeFileSync(process.argv[2]||'qa/boot-visibility.json',JSON.stringify(cases,null,2)+'\n')
    assert.equal(cases.length,5)
    for(const {look,samples} of cases){
      const values=samples.map(s=>s.fraction)
      const low=values.indexOf(Math.min(...values))
      console.log(look,'56/63/64/65/66',values.filter((_,i)=>i%8===0),'minimum at',samples[low].f)
      if(process.env.RIG_DIR)continue
      assert.ok(values[0]>.95 && values[8]>.85 && values[24]>.6 && values[32]>.85,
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
