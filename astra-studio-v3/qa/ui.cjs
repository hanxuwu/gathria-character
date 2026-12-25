const {chromium}=require('playwright')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const main=async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},offline:true})
  const errors=[],requests=[],cases=[],html=fs.readFileSync('out/Astra-Studio.html')
  const url='https://localhost/Astra-Studio.html'
  page.on('pageerror',err=>errors.push(String(err)))
  await page.route('**/*',route=>{
    if(route.request().url()===url)return route.fulfill({contentType:'text/html; charset=utf-8',body:html})
    requests.push(route.request().url().substring(0,100));return route.abort()
  })
  await page.goto(url)
  const click=target=>page.locator(target).click({timeout:5000})
  const screenshot=name=>page.screenshot({path:'qa/ui-'+name+'.png',fullPage:true})
  const gotoFrame=i=>page.locator('#seek').evaluate((el,v)=>{
    el.value=v;el.dispatchEvent(new Event('input'))
  },i)
  const filled=async()=>{
    await page.waitForFunction(()=>document.querySelector('#reference').getAttribute('aria-busy')==='false'&&['reference','rig'].every(id=>{
      const cv=document.getElementById(id),c=cv.getContext('2d')
      const px=c.getImageData(0,0,cv.width,cv.height).data
      for(let j=3;j<px.length;j+=124)if(px[j]>200)return true
      return false
    }),undefined,{timeout:6000})
  }
  const current=async()=>Number(await page.textContent('#current'))
  const isPressed=async id=>(await page.getAttribute(id,'aria-pressed'))==='true'
  const size=async(w,h)=>{
    await page.setViewportSize({width:w,height:h})
    await page.waitForTimeout(80)
    const overflow=await page.evaluate(()=>document.body.scrollWidth>innerWidth)
    assert.equal(overflow,false,'horizontal overflow at '+w)
    await filled()
  }
  await gotoFrame(1);await filled();await screenshot('desk')
  await size(390,844);await screenshot('mobile')
  await size(320,640);await screenshot('small')
  assert.ok(!await page.isVisible('#message'))
  await size(1280,720);await screenshot('laptop')
  await size(840,860);await screenshot('tablet')
  await size(1440,900)
  for(const [action,n] of Object.entries({idle:48,walk:18,run:18,jump:28})){
    await click('[data-action='+action+']');await filled()
    assert.equal(await page.textContent('#total'),String(n))
    const f={idle:2,walk:10,run:17,jump:12}[action]
    await gotoFrame(f)
    for(let i=0;i<5;i++){
      await page.locator('.outfit').nth(i).click()
      await filled()
      assert.equal(await current(),f);assert.equal(await page.getAttribute('#play','title'),'播放')
      const frames=await page.evaluate(()=>['reference','rig'].map(id=>document.getElementById(id).toDataURL()))
      const hashes=frames.map(value=>createHash('sha256').update(value).digest('hex').slice(0,12))
      assert.ok(cases.every(c=>c.left!==hashes[0] && c.right!==hashes[1]))
      cases.push({action,look:i+1,frame:f,left:hashes[0],right:hashes[1]})
    }
  }
  await screenshot('jump')
  const pixels=()=>page.evaluate(()=>['reference','rig'].map(id=>document.getElementById(id).toDataURL()))
  const before=await pixels()
  await click('#baseline');await filled()
  const history=await pixels()
  assert.equal(await current(),12)
  assert.equal(await page.textContent('#baseline-name'),'Astra V2')
  assert.ok(history[0]!==before[0]&&history[1]===before[1])
  await screenshot('versions')
  await page.keyboard.press('c');await filled()
  const initial=await pixels()
  assert.equal(await current(),12)
  assert.equal(await page.textContent('#baseline-name'),'Astra V1')
  assert.ok(initial[0]!==history[0]&&initial[1]===before[1])
  await page.keyboard.press('c');await filled()
  const restored=await pixels()
  assert.equal(await page.textContent('#baseline-name'),'Kling V7')
  assert.ok(restored[0]===before[0]&&restored[1]===before[1])
  await click('#next');assert.equal(await current(),13)
  await page.keyboard.press('ArrowLeft');assert.equal(await current(),12)
  await page.keyboard.press('b');assert.ok(await isPressed('#bones'))
  await page.keyboard.press('f');assert.ok(await isPressed('#flip'))
  await click('#solo');assert.ok(!await page.isVisible('#left'))
  await click('#expand');await screenshot('skeleton')
  await page.keyboard.press('Escape');assert.ok(!await isPressed('#expand'))
  await click('#duo');await filled()
  await page.keyboard.press('l');assert.ok(!await isPressed('#loop'))
  await page.selectOption('#speed','2')
  await gotoFrame(24);await click('#play')
  await page.waitForFunction(()=>document.querySelector('#play').title==='播放')
  assert.equal(await current(),28)
  await page.evaluate(()=>{
    window.transitions=[]
    new MutationObserver(()=>{
      window.transitions.push(document.querySelector('#actions [aria-pressed=true]').dataset.action)
    }).observe(document.querySelector('#actions'),{attributes:true,subtree:true,attributeFilter:['aria-pressed']})
  })
  await click('#sequence')
  await page.waitForFunction(()=>document.querySelector('[data-action=walk]').ariaPressed==='true')
  await page.locator('.outfit').nth(1).click()
  await page.waitForFunction(()=>document.querySelector('#play').title==='播放',undefined,{timeout:12000})
  assert.deepEqual(await page.evaluate(()=>window.transitions),['idle','walk','run','jump'])
  assert.equal(await current(),28);await click('#sequence')
  await click('#help');assert.ok(await page.isVisible('#guide'));await click('#close')
  await click('#export');assert.ok(await page.isVisible('#formats'));await page.keyboard.press('Escape')
  assert.ok(!await page.isVisible('#formats'))
  await click('#loop');await click('#flip');await click('#bones')
  await page.selectOption('#speed','1')
  await click('[data-action=walk]')
  await page.keyboard.press('3')
  await page.evaluate(()=>{for(const b of document.querySelectorAll('.outfit'))b.click()})
  await filled()
  assert.ok(await isPressed('[data-action=run]'))
  assert.ok(await isPressed('.outfit:last-child'))
  assert.equal(await page.getAttribute('#play','title'),'暂停')
  const timing=await page.evaluate(()=>new Promise(resolve=>{
    const list=[]
    const tick=t=>{list.push(t);if(list.length<61)requestAnimationFrame(tick);else resolve(list)}
    requestAnimationFrame(tick)
  }))
  const solo=fs.readFileSync('out/Astra-Solo.html')
  await page.route('https://localhost/Astra-Solo.html',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:solo}))
  await page.goto('https://localhost/Astra-Solo.html')
  await page.waitForSelector('#rig');assert.ok(!await page.isVisible('#left'))
  assert.ok(!await page.isVisible('#duo'));assert.ok(await isPressed('#solo'))
  await page.keyboard.press('3')
  await page.locator('.outfit').nth(2).click();await gotoFrame(16)
  assert.equal(await current(),16);await screenshot('solo')
  assert.ok(await page.evaluate(()=>{
    const cv=document.getElementById('rig')
    return cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data.some((n,i)=>i%4===3&&n>240)
  }))
  const report={sha256:createHash('sha256').update(html).digest('hex'),soloSHA256:createHash('sha256').update(solo).digest('hex'),viewports:['1440x900','1280x720','840x860','390x844','320x640'],cases,
    checks:'Kling / V2 / V1 swap preserving V3 pixels, switch & preserve frame, scrub, step, bones, flip, single, expand, loop off, speed, sequence, help, export menu, rapid switches, playback, solo build',
    requests,errors,sampleHz:Math.round(60000/(timing.at(-1)-timing[0])*10)/10}
  fs.writeFileSync('qa/ui.json',JSON.stringify(report,null,2))
  console.log(cases.length+' cases',report.sampleHz,'hz',errors,requests)
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
