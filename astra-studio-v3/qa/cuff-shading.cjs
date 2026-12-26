// Compare the tone just below the near cuff during elbow flexion.
// Optional positional arguments: renderer directory and report file.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {chromium}=require('playwright'), {buildSync}=require('esbuild')
const dir=path.resolve(process.argv[2]||'src')
const output=process.argv[3]||'qa/cuff-shading.json'
async function main(){
  const contents=['motion','wardrobe','character','paint'].map(n=>'export * from "./'+n+'.js"').join(';')
  const script=buildSync({stdin:{contents,resolveDir:dir},write:false,bundle:true,format:'iife',globalName:'Rig'})
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try{
    const page=await browser.newPage({offline:true})
    await page.addScriptTag({content:script.outputFiles[0].text})
    const measure=(action,frames,count)=>page.evaluate(({action,frames,count})=>{
      const canvas=document.createElement('canvas')
      canvas.width=200;canvas.height=92
      const c=canvas.getContext('2d',{willReadFrequently:true}),rows=[]
      // Rotate the whole render into upper-arm coordinates. Keep the
      // hand, forearm, cuff and all occluding layers in their normal order.
      for(const look of Rig.looks)for(const frame of frames)for(const flip of [false,true]){
        const t=frame/count,{near:{shoulder,elbow}}=Rig.pose(action,t)
        const a=Rig.angle(shoulder,elbow)
        c.reset();c.translate(100,-80);c.scale(4,4)
        c.rotate(flip?a:-a)
        c.translate(flip?shoulder[0]-512:-shoulder[0],-shoulder[1])
        Rig.drawFrame(c,action,t,look,{flip})
        const {data}=c.getImageData(0,0,200,92)
        const green=(x,y)=>{
          const u=flip?99-4*x:100+4*x,v=4*y-80
          const i=4*(v*200+u)
          if(data[i+3]!==255||data[i]<190)throw Error('Outside skin at '+[look.id,frame,x,y])
          return data[i+1]
        }
        let peak=0
        for(let x=14;x<18;x++)for(let y=34;y<=37;y++)
          peak=Math.max(peak,Math.abs(green(x+1,y)-green(x,y)))
        rows.push({look:look.id,frame,flip,peak})
      }
      return rows
    },{action,frames,count})
    const summary=rows=>({samples:rows.length,peak:Math.max(...rows.map(r=>r.peak)),rows})
    const result={units:'Final green channel, 0–255. Maximum horizontal difference per design pixel, near upper arm x=14..18 y=34..37, 4x rendering. Run and jump indices start at zero.',
      ...summary(await measure('run',[1,2,5.5,7],18)),
      jump:summary(await measure('jump',[5.5,6.25,6.5,7],28))}
    fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n')
    for(const [name,data] of [['run',result],['jump',result.jump]]){
      console.log(output,name,data.samples,data.peak)
      assert.equal(data.samples,40)
      assert(data.peak<=16,'Abrupt vertical edge under the near cuff during '+name)
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
