const {chromium}=require('playwright'),{buildSync}=require('esbuild'),fs=require('fs');
const src=buildSync({stdin:{contents:'export * from "./src/character.js"; export * from "./src/wardrobe.js"',resolveDir:process.cwd()},bundle:true,write:false,format:"iife",globalName:"Rig"}).outputFiles[0].text;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 let page=await browser.newPage();await page.setContent('<canvas/>'); await page.addScriptTag({content:src});
 for(let [name,cases,w,h,s,z] of [
 ['boys',Array.from({length:5},(_,i)=>[i,'idle',0]),300,580,1.06,5],
 ['actions',['walk','run','jump'].flatMap((a,i)=>Array.from({length:7},(_,k)=>[i+1,a,k/7])),212,338,.48,7],
 ['jump',Array.from({length:8},(_,i)=>[4,'jump',i/8]),285,454,.63,4]]) {
 let out=await page.evaluate(([cases,w,h,s,z])=>{
 let cv=document.querySelector("canvas");cv.width=w*z;cv.height=h*Math.ceil(cases.length/z);let c=cv.getContext('2d');
 c.fillStyle='#f9f6ef';c.fillRect(0,0,cv.width,cv.height);
 cases.forEach(([id,action,t],i)=>{c.save();c.translate(w*(i%z+.5),h*(Math.floor(i/z)+1)-17);
 c.fillStyle='#c4baba';c.fillRect(-w/2,0,w,1);c.scale(s,s);c.translate(-256,-710);Rig.drawFrame(c,action,t,Rig.looks[id]);c.restore()});
 return cv.toDataURL()
 },[cases,w,h,s,z]);fs.writeFileSync('qa/'+name+'.png',Buffer.from(out.split(',')[1],'base64'))
 }
 }finally{await browser.close()}
})();
