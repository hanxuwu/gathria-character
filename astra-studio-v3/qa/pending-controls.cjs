// Exercise the real split player while its new WebP is still in transit.
// The slider addresses the pending clip, both canvases stay on the visible pair.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto'),{chromium}=require('playwright')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const body=fs.readFileSync('index.html'),url='https://localhost/'
const report={indexSHA256:sha(body),tests:[],errors:[]}
async function check(browser,sequence,from,to,restart=false) {
  const p=await browser.newPage({offline:true,viewport:{width:1080,height:750}})
  const gate=Promise.withResolvers()
  const count={idle:48,walk:18,run:18,jump:28},n=count[to]
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>report.errors.push(e.message))
  await p.route('**/*',async route=>{
    const req=route.request().url()
    if(req===url)return route.fulfill({contentType:'text/html; charset=utf-8',body})
    const name=req.slice((url+'assets/kling/').length)
    if(!req.startsWith(url+'assets/kling/')||!/^[a-z-]+\.webp$/.test(name))return route.abort()
    if(name==='chalk-sailor-'+to+'.webp')await gate.promise
    return route.fulfill({contentType:'image/webp',path:'assets/kling/'+name})
  })
  const ready=()=>p.waitForSelector('#reference[aria-busy=false]')
  const click=action=>p.click('[data-action='+action+']')
  const read=()=>p.evaluate(()=>{
    const $=s=>document.querySelector(s)
    return {clip:$('[data-action][aria-pressed=true]').dataset.action,frame:+$('#current').textContent,
      total:+$('#total').textContent,max:+$('#seek').max,value:+$('#seek').value,
      lap:$('#info').textContent.match(/\d\/2/)?.[0],paused:$('#play').title==='播放',flip:$('#flip').ariaPressed==='true'}
  })
  const png=async()=>{
    await p.click('#export')
    const [file]=await Promise.all([p.waitForEvent('download'),p.click('[data-type=png]')])
    assert.equal(file.suggestedFilename(),'astra-chalk-sailor-'+to+'-'+n+'.png')
    return sha(fs.readFileSync(await file.path()))
  }
  try{
    await p.goto(url,{waitUntil:'domcontentloaded'});await ready()
    if(sequence){await p.keyboard.press('s');await ready()}
    if(from!=='idle'){await click(from);await ready()}
    // Start at the old upper bound. Simply clamping max to a smaller
    // value would leave the thumb at End and suppress the input event.
    await p.focus('#seek');await p.keyboard.press('End')
    const prior=await read()
    assert.equal(prior.frame,count[from])
    await click(to)
    await p.waitForSelector('#reference[aria-busy=true]')
    const requested=await read()
    assert.equal(requested.max,n);assert.equal(requested.value,1)
    await p.focus('#seek');await p.keyboard.press('End')
    await p.keyboard.press('f')
    const held=await read()
    assert.deepEqual(held,{...prior,max:n,value:n,flip:true})
    if(!sequence){
      await p.keyboard.press('l')
      await p.keyboard.press('ArrowRight')
      assert.deepEqual(await read(),held,'pending clip wrapped at End')
    }
    const pendingHash=await png()
    if(restart){
      if(sequence)await p.keyboard.press('l')
      await p.keyboard.press('Space')
    }
    gate.resolve();await ready()
    if(restart)await p.waitForFunction(()=>+document.querySelector('#current').textContent>1 && +document.querySelector('#current').textContent<28)
    const displayed=await read()
    assert.equal(displayed.clip,restart&&sequence?'idle':to)
    assert.equal(displayed.paused,!restart)
    assert(displayed.flip)
    if(!restart){
      assert.equal(displayed.frame,n);assert.equal(displayed.value,n);assert.equal(displayed.total,n)
      if(sequence&&to==='walk')assert.equal(displayed.lap,'1/2')
      assert.equal(await png(),pendingHash)
    }
    report.tests.push({sequence,from,to,restart,held,displayed,pendingHash})
  }finally{gate.resolve();await p.close()}
}
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try{
    for(const sequence of [false,true]){
      await check(browser,sequence,'idle','walk')
      await check(browser,sequence,'run','jump')
      await check(browser,sequence,'idle','jump',true)
    }
    assert.deepEqual(report.errors,[])
    report.passed=true
    console.log(report.tests.length,'pending seek / mirrored PNG / restart cases passed')
  }finally{
    fs.writeFileSync('qa/pending-controls.json',JSON.stringify(report,null,2)+'\n')
    await browser.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
