const {chromium}=require('playwright')
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const catalog=require('../assets/kling/index.json')
const source=path.resolve(process.argv[2]||path.join(__dirname,'../out/Astra-Studio.html'))
async function main(){
 const body=fs.readFileSync(source),url='https://localhost/Astra-Studio.html'
 const errors=[],browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900},offline:true})
 page.on('pageerror',e=>errors.push(String(e)))
 await page.route('**/*',route=>{
   if(route.request().url()===url)return route.fulfill({contentType:'text/html; charset=utf-8',body})
   errors.push(route.request().url().slice(0,90));return route.abort()
 })
 await page.addInitScript(({sheets,styles})=>{
  const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage,clear=proto.clearRect
  const ids=new WeakMap(),prefixes=new Map()
  let last
  proto.clearRect=function(...args){
   if(this.canvas.id==='reference')last=null
   return clear.apply(this,args)
  }
  proto.drawImage=function(img,...args){
   if(this.canvas.id==='reference' && args.length===8 && img instanceof HTMLImageElement){
    if(!ids.has(img)){
     if(!prefixes.size)for(const e of document.querySelectorAll('[id^=asset-]'))prefixes.set(e.textContent.slice(0,180),e.id.slice(6))
     ids.set(img,prefixes.get(img.src.split(',',2)[1]?.slice(0,180))||'unknown')
    }
    last={file:ids.get(img),src:args.slice(0,4).join()}
   }
   return draw.call(this,img,...args)
  }
  const $=s=>document.querySelector(s),tiny=document.createElement('canvas')
  tiny.width=tiny.height=48
  const c=tiny.getContext('2d',{willReadFrequently:true})
  function blank(el){
   if(!el.width||!el.height)return true
   c.clearRect(0,0,48,48);c.drawImage(el,0,0,48,48)
   return !c.getImageData(0,0,48,48).data.some((v,i)=>i%4===3&&v>180)
  }
  window.samples=[]
  window.capture=()=>{
   const look=[...document.querySelectorAll('.outfit')].findIndex(e=>e.ariaPressed==='true')
   const action=$('[data-action][aria-pressed=true]').dataset.action
   const {file,rects}=sheets[styles[look]][action]
   const f=Number($('#current').textContent),n=Number($('#total').textContent),paused=$('#play').title==='播放'
   const start=Math.floor((f-1)*rects.length/n),end=paused?start+1:Math.ceil(f*rects.length/n)
   const left=blank($('#reference')),right=blank($('#rig'))
   const wrongSheet=!left&&last?.file!==file
   const wrongFrame=!left&&!wrongSheet&&!rects.slice(start,end).some(r=>r.slice(0,4).join()===last?.src)
   return {left,right,wrongSheet,wrongFrame,look:look+1,action,f,paused,actual:last?.file}
  }
  function monitor(){
   if(window.phase)samples.push({...capture(),phase:window.phase})
   requestAnimationFrame(monitor)
  }
  document.addEventListener('DOMContentLoaded',monitor)
 },catalog)
 await page.goto(url)
 const phase=name=>page.evaluate(x=>window.phase=x,name)
 const press=async(keys,delay)=>{for(const key of keys){await page.keyboard.press(key);await page.waitForTimeout(delay)}}
 await page.waitForFunction(()=>!capture().left&&!capture().right)
 await phase('cold');await press(']2]3]4]',320)
 await phase('rapid');await press('1]]2[3]4[[2]]3[',25);await page.waitForTimeout(450)
 const seek=()=>page.locator('#seek').evaluate(e=>{e.value=10;e.dispatchEvent(new Event('input'))})
 await seek()
 const paused=[]
 await phase('paused')
 for(const key of ']]]]][[[[['){
  await page.keyboard.press(key)
  await page.waitForFunction(()=>{const v=capture();return !v.left&&!v.right&&!v.wrongSheet&&!v.wrongFrame},null,{timeout:3000}).catch(()=>{})
  await page.waitForTimeout(85)
  paused.push(await page.evaluate(()=>{
   const data=document.querySelector('#rig').getContext('2d'),cv=data.canvas
   let hash=0
   for(const v of data.getImageData(0,0,cv.width,cv.height).data)hash=Math.imul(hash^v,16777619)
   return {...capture(),hash}
  }))
 }
 await phase(null)
 const samples=await page.evaluate(()=>window.samples)
 const results={}
 for(const phase of ['cold','rapid','paused']){
  const group=samples.filter(s=>s.phase===phase)
  results[phase]={frames:group.length}
  for(const k of ['left','right','wrongSheet','wrongFrame']){
   let streak=0,max=0
   for(const s of group)max=Math.max(max,streak=s[k]?streak+1:0)
   results[phase][k]={frames:group.filter(s=>s[k]).length,maxConsecutive:max}
  }
 }
 const stable=paused.every(s=>s.paused&&s.action==='run'&&s.f===10&&!s.wrongSheet&&!s.wrongFrame&&!s.left&&!s.right&&s.hash===paused.find(x=>x.look===s.look).hash)&&new Set(paused.map(s=>s.hash)).size===5
 const report={source:path.relative(__dirname,source),sha256:crypto.createHash('sha256').update(body).digest('hex'),results,stable,paused,errors}
 fs.writeFileSync(path.join(__dirname,'live-switch.json'),JSON.stringify(report,null,2)+'\n')
 console.log(JSON.stringify(results),{stable,errors})
 if(!stable||errors.length||Object.values(results).some(v=>!v.frames||v.left.frames||v.right.frames||v.wrongSheet.frames||v.wrongFrame.frames))process.exitCode=1
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
