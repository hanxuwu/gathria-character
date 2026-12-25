// Hold the newest sheet and an obsolete one. Save before either has decoded,
// then compare the PNG byte-for-byte with a second save after both arrive.
const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const origin='https://localhost/'
async function run(){
  const html=fs.readFileSync('index.html'),errors=[]
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  const holds=new Map(['chalk-sailor-run.webp','royal-acanthus-jump.webp'].map(name=>[name,Promise.withResolvers()]))
  try {
    const page=await browser.newPage({offline:true})
    page.setDefaultTimeout(6500)
    page.on('pageerror',e=>errors.push(String(e)))
    await page.route('**/*',async route=>{
      const url=route.request().url()
      if(url===origin)return route.fulfill({contentType:'text/html; charset=utf-8',body:html})
      const name=url.slice((origin+'assets/kling/').length)
      if(!url.startsWith(origin+'assets/kling/')||!/^[a-z-]+\.webp$/.test(name)){
        errors.push(url);return route.abort()
      }
      if(holds.has(name))await holds.get(name).promise
      return route.fulfill({contentType:'image/webp',path:'assets/kling/'+name})
    })
    const state=()=>page.evaluate(()=>({
      clip:document.querySelector('[data-action][aria-pressed=true]').dataset.action,
      look:document.querySelector('.outfit[aria-pressed=true] .name').textContent,
      frame:Number(document.querySelector('#current').textContent),
      paused:document.querySelector('#play').title==='播放'
    }))
    const save=async()=>{
      await page.click('#export')
      const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-type=png]')])
      return {file:file.suggestedFilename(),hash:sha(fs.readFileSync(await file.path()))}
    }
    const ready=()=>page.waitForSelector('#reference[aria-busy=false]')
    await page.goto(origin);await ready()
    await page.keyboard.press('Space')
    const before=await state()
    const old=page.waitForRequest('**/chalk-sailor-run.webp')
    await page.keyboard.press('3');await old
    await page.keyboard.press('[')
    const latest=page.waitForRequest('**/royal-acanthus-jump.webp')
    await page.keyboard.press('4');await latest
    await page.keyboard.press('Space')
    for(let i=0;i<6;i++)await page.keyboard.press('ArrowRight')
    const pending=await save()
    assert.equal(pending.file,'astra-royal-acanthus-jump-07.png')
    assert.deepEqual(await state(),before)
    holds.get('royal-acanthus-jump.webp').resolve()
    await ready()
    const displayed=await state()
    assert.deepEqual(displayed,{clip:'jump',look:'鸢尾王子',frame:7,paused:true})
    const obsolete=page.waitForResponse('**/chalk-sailor-run.webp')
    holds.get('chalk-sailor-run.webp').resolve()
    await (await obsolete).finished()
    await page.waitForTimeout(250)
    assert.deepEqual(await state(),displayed)
    assert.deepEqual(await save(),pending)
    assert.deepEqual(errors,[])
    const report={indexSHA256:sha(html),before,displayed,pending,identicalAfterLateResponse:true,errors}
    fs.writeFileSync('qa/pending-export.json',JSON.stringify(report,null,2)+'\n')
    console.log(report)
  }finally{
    for(const gate of holds.values())gate.resolve()
    await browser.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
