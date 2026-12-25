const {buildSync}=require('esbuild'),{chromium}=require('playwright'),fs=require('fs')
;(async()=>{
 const src=buildSync({stdin:{contents:'export * from "./src/character.js"; export * from "./src/wardrobe.js"; export * from "./src/motion.js"',resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'R',write:false}).outputFiles[0].text
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
 const page=await browser.newPage({offline:true});await page.addScriptTag({content:src})
 for(const [a,fsamp,s] of [['run',[1,3,4,6,10,12,13,15],1.6],['jump',[2,3,7,9,11,14,16,19],1.32]]){
  const data=await page.evaluate(([a,fsamp,s])=>{
   const cv=document.createElement('canvas');cv.width=1920;cv.height=(a==='run'?375:532)*2;const c=cv.getContext('2d')
   c.fillStyle='#eeeefa';c.fillRect(0,0,cv.width,cv.height)
   fsamp.forEach((j,i)=>{
     const phase=j/(a==='run'?18:28),{neck}=R.pose(a,phase);
     c.save();c.translate((i%4)*480,(i>>2)*(cv.height/2));c.beginPath();c.rect(1,1,478,cv.height/2-2);c.clip()
     c.translate(254,65);c.scale(s,s);c.translate(-neck[0],-neck[1])
     R.drawFrame(c,a,phase,R.looks[i%2?4:0]);c.restore()
   });return cv.toDataURL().split(',')[1]
  },[a,fsamp,s]);fs.writeFileSync('qa/review/detail-'+a+'.png',Buffer.from(data,'base64'))
 }
 }finally{await browser.close()}
})()
