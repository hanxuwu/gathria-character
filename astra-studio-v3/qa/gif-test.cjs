const path=require('node:path'), fs=require('node:fs')
const load=require
const {chromium}=load('playwright'), {buildSync}=load('esbuild')
const src=buildSync({stdin:{contents:'export * from "./src/gif.js"; export * from "./src/character.js"; export * from "./src/wardrobe.js"',resolveDir:process.cwd()},nodePaths:(process.env.NODE_PATH||'').split(':').filter(Boolean),bundle:true,write:false,format:"iife",globalName:"Rig"}).outputFiles[0].text;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try {
    const page=await browser.newPage()
    await page.setContent('<html></html>')
    await page.addScriptTag({content:src})
    for(const [action,count,index] of [['jump',28,4],['idle',48,0],['walk',18,1],['run',18,3]]){
      const start=Date.now()
      const encoded=await page.evaluate(async ([action,count,index])=>{
        let last=0,frames=0
        const blob=await Rig.makeGif({count,draw(c,t){
          if(t!==frames++/count) throw Error('Phase mismatch')
          Rig.drawFrame(c,action,t,Rig.looks[index])
        },progress(p){if(p<last)throw Error('Progress mismatch');last=p}})
        if(last!==1 || frames!==count || blob.type!=='image/gif')throw Error('Incomplete')
        return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob)})
      },[action,count,index])
      const data=Buffer.from(encoded,'base64')
      fs.writeFileSync('qa/gif-'+action+'.gif',data)
      console.log(action,data.length,Date.now()-start)
    }
  }finally{await browser.close()}
})()
