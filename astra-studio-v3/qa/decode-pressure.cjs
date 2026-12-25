// Simulate stale, slow WebP responses with local fixtures. Count decode() calls,
// not network requests (the browser can coalesce requests to the same URL).
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {chromium}=require('playwright')
const {sheets,styles}=require('../assets/kling/index.json')
const ref=require('./reference.json')
const html=fs.readFileSync(process.argv[2]||'index.html')
const output=process.argv[3]||'qa/decode-pressure.json'
const files=new Map(styles.flatMap(id=>Object.entries(sheets[id]).map(([clip,s])=>{
 const [w,h]=ref.styles[id].sheets[clip].size
 return [s.file,w*h*4]
})))
const origin='https://localhost/'
const active='chalk-sailor-idle.webp',latest='royal-acanthus-jump.webp'
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 const blocks=new Map([...files.keys()].filter(f=>f!==active).map(f=>[f,Promise.withResolvers()]))
 const stagger=process.argv.includes('--stagger')
 const errors=[],report={sha256:createHash('sha256').update(html).digest('hex'),stagger,errors}
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1152,height:720}})
  page.setDefaultTimeout(9500)
  page.on('pageerror',e=>errors.push(String(e)))
  await page.route('**/*',async route=>{
    const url=route.request().url()
    if(url===origin)return route.fulfill({contentType:'text/html; charset=utf-8',body:html})
    const name=url.slice((origin+'assets/kling/').length)
    if(!url.startsWith(origin+'assets/kling/')||!files.has(name)){errors.push(url);return route.abort()}
    if(blocks.has(name))await blocks.get(name).promise
    await route.fulfill({contentType:'image/webp',path:'assets/kling/'+name})
  })
  await page.addInitScript(weights=>{
    const proto=HTMLImageElement.prototype,decode=proto.decode,byFile=new Map()
    const s=window.stats={calls:[],peak:0,sameFilePeak:0,inFlight:0,uniqueMaxMiB:0}
    proto.decode=function(){
      const name=this.src.split('/').pop()
      s.calls.push(name)
      const count=(byFile.get(name)||0)+1
      byFile.set(name,count)
      s.peak=Math.max(s.peak,++s.inFlight)
      s.sameFilePeak=Math.max(s.sameFilePeak,count)
      const bytes=[...byFile.keys()].reduce((sum,key)=>sum+weights[key],0)
      s.uniqueMaxMiB=Math.max(s.uniqueMaxMiB,+((bytes/1048576).toFixed(2)))
      return decode.call(this).finally(()=>{
        s.inFlight--
        if(byFile.get(name)===1)byFile.delete(name)
        else byFile.set(name,byFile.get(name)-1)
      })
    }
    window.read=()=>{
      const $=id=>document.querySelector(id)
      return [$('.outfit[aria-pressed=true] .name').textContent,$('[data-action][aria-pressed=true]').dataset.action,
        +$('#current').textContent,$('#play').title,$('#flip').ariaPressed]
    }
  },Object.fromEntries(files))
  await page.goto(origin,{waitUntil:'domcontentloaded'})
  const ready=()=>page.waitForSelector('#reference[aria-busy=false]')
  await ready()
  // Hold a mixture of distinct requests open. Repeat to detect eviction of
  // in-flight entries. Each batch selects the first four outfits in sequence.
  if(stagger){
    // Wait for each distinct file to start, forcing displacement rather
    // than coalescing a whole burst in the same browser turn.
    await page.keyboard.press('Space')
    for(const [i,k] of [[0,'2'],[0,'3'],[0,'4'],[1,'4'],[2,'4'],[3,'4'],[4,'4']]){
      const file=sheets[styles[i]][['idle','walk','run','jump'][k-1]].file
      if(i)await page.keyboard.press(']')
      else await page.keyboard.press(k)
      await page.waitForFunction(name=>stats.calls.includes(name),file)
    }
    for(const key of ['f','Space',...Array(6).fill('ArrowRight')])await page.keyboard.press(key)
  }else await page.evaluate(()=>{
    const key=key=>document.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}))
    key(' ')
    for(let round=0;round<2;round++)for(const look of [...document.querySelectorAll('.outfit')].slice(0,4)){
      look.click()
      for(const a of ['2','3','4'])key(a)
    }
    document.querySelectorAll('.outfit')[4].click()
    key('f');key(' ')
    for(let i=0;i<6;i++)key('ArrowRight')
  })
  await page.waitForFunction(file=>stats.calls.includes(file),latest)
  report.held=await page.evaluate(()=>({state:read(),...stats}))
  blocks.get(latest).resolve()
  await ready()
  report.presented=await page.evaluate(()=>read())
  for(const gate of blocks.values())gate.resolve()
  await page.waitForFunction(()=>stats.inFlight===0)
  await page.waitForTimeout(700)
  report.settled=await page.evaluate(()=>read())
  report.units='Peak counts simultaneous unresolved image.decode() calls. MiB sums the RGBA size of distinct pending files, not browser memory.'
  console.log(output,report.held,report.presented,report.settled)
  assert.deepEqual(report.presented,['鸢尾王子','jump',7,'播放','true'])
  assert.deepEqual(report.settled,report.presented)
  assert.equal(report.held.state[0],'海风水手')
  assert.equal(report.held.state[1],'idle')
  assert.deepEqual(errors,[])
  assert.equal(report.held.sameFilePeak,1)
  assert(report.held.peak<=3)
  report.passed=true
 }finally{
  for(const gate of blocks.values())gate.resolve()
  fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n')
  await browser.close()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
