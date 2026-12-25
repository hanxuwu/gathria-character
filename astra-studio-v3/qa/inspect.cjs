// Review sheets at the same sample instants as V7.
const fs=require('node:fs'),{chromium}=require('playwright'),{buildSync}=require('esbuild')
const catalog=require('../assets/kling/index.json')
const pre=process.argv.includes('--old'),dir=pre?'qa/review/initial':'src'
const src=buildSync({stdin:{contents:['character','motion','wardrobe'].map(s=>'export * from "./'+dir+'/'+s+'.js"').join(';'),resolveDir:process.cwd()},format:'iife',globalName:'A',write:false,bundle:true}).outputFiles[0].text
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
  const page=await browser.newPage({offline:true});await page.addScriptTag({content:src})
  fs.mkdirSync('qa/review',{recursive:true})
  const save=(name,data)=>fs.writeFileSync('qa/review/'+(pre?'old-':'')+name+'.jpg',Buffer.from(data,'base64'))
  for(const [action,n,cols] of [['run',18,6],['jump',28,7]]){
   const {file,rects}=catalog.sheets['chalk-sailor'][action]
   const data=fs.readFileSync('assets/kling/'+file).toString('base64')
   for(let start=0;start<n;start+=cols*2){
    const result=await page.evaluate(async({rects,data,action,n,cols,start})=>{
     const cv=document.createElement('canvas'),c=cv.getContext('2d')
     const image=new Image();image.src='data:image/webp;base64,'+data;await image.decode()
     const w=194,h=action==='run'?298:357
     cv.width=w*cols;cv.height=h*2*Math.min(2,(n-start)/cols)
     c.fillStyle='#f8f7fd';c.fillRect(0,0,cv.width,cv.height)
     for(let j=start;j<Math.min(n,start+cols*2);j++)for(let i=0;i<2;i++){
       const [sx,sy,b,d,x,y]=rects[j]
       c.save();c.translate((j%cols)*w,(2*Math.floor((j-start)/cols)+i)*h)
       c.fillStyle=i?'#6753cf':'#53606a';c.font='bold 15px Arial';c.fillText((i?'A':'K')+(1+j),8,20)
       c.fillStyle='#bbbace';c.fillRect(0,h-7,w,1);c.translate(w/2,h-7);c.scale(.51,.51);c.translate(-256,-710)
       if(!i)c.drawImage(image,sx,sy,b,d,x,y,b,d)
       else A.drawFrame(c,action,j/n,A.looks[0])
       c.restore()
     }
     return cv.toDataURL('image/jpeg',.94).split(',')[1]
    },{rects,data,action,n,cols,start})
    save(action+'-'+start,result)
   }
  }
  const garment=await page.evaluate(()=>{
    const frames=[['idle',0],['run',1/18],['run',6/18],['run',10/18],['run',15/18],['jump',4/28],['jump',11/28],['jump',18/28]]
    const cv=document.createElement('canvas'),c=cv.getContext('2d')
    const w=235,h=185;cv.width=w*frames.length;cv.height=h*5;c.fillStyle='#def5f5';c.fillRect(0,0,cv.width,cv.height)
    frames.forEach(([action,t],j)=>A.looks.forEach((l,i)=>{
      c.save();c.translate(j*w,i*h);c.beginPath();c.rect(1,1,w-2,h-2);c.clip()
      const {neck}=A.pose(action,t)
      c.translate(134,28);c.scale(1.12,1.12);c.translate(-neck[0],-neck[1])
      A.drawFrame(c,action,t,l);c.restore()
    }))
    return cv.toDataURL('image/jpeg',.98).split(',')[1]
  })
  save('seams',garment)
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
