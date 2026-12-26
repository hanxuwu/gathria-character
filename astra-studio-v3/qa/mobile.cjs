// Offline Chromium with a touch screen, rotated without reloading the player.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const report={errors:[],pages:[]}
const screens=[[320,568],[375,667],[390,844],[568,320],[800,320],[844,390]]
const url='https://localhost/'

async function exercise(browser,solo){
  const file=solo?'Astra-Solo.html':'Astra-Studio.html'
  const body=fs.readFileSync('out/'+file)
  const row={file,sha256:sha(body),screens:[],pngPairs:[],endFrames:[]}
  report.pages.push(row)
  const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,deviceScaleFactor:2,
    acceptDownloads:true,viewport:{width:320,height:568}})
  p.setDefaultTimeout(10000)
  p.on('pageerror',err=>report.errors.push(String(err)))
  await p.route('**/*',r=>r.request().url()===url?
    r.fulfill({contentType:'text/html;charset=utf-8',body}):r.abort())
  await p.goto(url)
  const tap=s=>p.locator(s).tap()
  const ready=()=>p.waitForSelector('#reference[aria-busy=false]',{state:'attached'})
  const settle=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const frame=n=>p.locator('#seek').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input'))},n)
  const client=await p.context().newCDPSession(p)
  // Count non-transparent character pixels underneath the label rectangles.
  const inspect=()=>p.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect()
    const covered=[]
    for(const pane of document.querySelectorAll('.pane')){
      const cv=pane.querySelector('canvas')
      if(!cv.width)continue
      const box=cv.getBoundingClientRect(),tag=pane.querySelector('.tag').getBoundingClientRect()
      const dx=cv.width/box.width,dy=cv.height/box.height
      const region=cv.getContext('2d').getImageData(Math.floor((tag.x-box.x)*dx),
        Math.floor((tag.y-box.y)*dy),Math.ceil(tag.width*dx),Math.ceil(tag.height*dy))
      let count=0
      for(let i=3;i<region.data.length;i+=4)if(region.data[i]>96)count++
      covered.push(count)
    }
    const bottom=Math.max(rect('aside').bottom,rect('#workspace').bottom)
    return {covered,frame:+document.querySelector('#current').textContent,
      width:document.documentElement.scrollWidth,stageHeight:rect('#stage').height,
      bottom,footer:rect('footer').top,track:rect('#seek').width}
  })
  await ready()
  await tap('[data-action=jump]');await ready();await frame(12)
  for(const [width,height] of screens){
    await p.setViewportSize({width,height})
    await p.evaluate(()=>scrollTo(0,0))
    await settle()
    const state=await inspect()
    assert.equal(state.width,width)
    assert.equal(state.frame,12)
    assert.ok(state.bottom<=state.footer+.1)
    if(width>height)assert.ok(state.bottom<=height)
    if(width<=390)assert.ok(state.track>width*.7)
    assert.deepEqual(state.covered,solo?[0]:[0,0])
    if(!solo){
      if(width===568||width===320)await p.screenshot({path:'qa/mobile-'+width+'.png',scale:'css'})
      for(const expected of ['Astra V2','Astra V1','Kling V7']){
        await tap('#baseline');await ready()
        assert.equal(await p.textContent('#baseline-name'),expected)
        assert.deepEqual((await inspect()).covered,[0,0])
      }
    }
    await tap('#flip')
    assert.deepEqual((await inspect()).covered,state.covered)
    await tap('#expand');await settle()
    assert.equal((await inspect()).frame,12)
    await tap('#expand');await tap('#flip');await settle()
    row.screens.push({width,height,...state})
  }
  await p.setViewportSize({width:320,height:568});await settle()
  const {x,y,width,height}=await p.locator('#seek').boundingBox()
  // Try a real drag below the painted rail, within the larger touch target.
  for(let i=0;i<=6;i++)await client.send('Input.dispatchTouchEvent',{
    type:i?'touchMove':'touchStart',touchPoints:[{x:x+7+(width-9)*i/6,y:y+height/2+10,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await settle()
  assert.equal(await p.textContent('#current'),'28')
  // The last pose must survive a stray tap and a reference change.
  await tap('#loop')
  await tap('#next')
  assert.equal(await p.textContent('#current'),'28')
  for(const version of solo?['Solo']:['Kling V7','Astra V2','Astra V1']){
    if(version.startsWith('Astra')){await tap('#baseline');await ready()}
    if(!solo)assert.equal(await p.textContent('#baseline-name'),version)
    assert.equal(await p.locator('#seek').inputValue(),'28')
    await tap('#export')
    const [d]=await Promise.all([p.waitForEvent('download'),tap('[data-type=png]')])
    row.touchDownload=d.suggestedFilename()
    assert.equal(row.touchDownload,'astra-chalk-sailor-jump-28.png')
    assert.equal(await d.failure(),null)
    row.endFrames.push({version,sha256:sha(fs.readFileSync(await d.path()))})
  }
  if(!solo){await tap('#baseline');await ready()}
  await tap('#loop')
  await tap('#next');assert.equal(await p.textContent('#current'),'01')
  await tap('#prev');assert.equal(await p.textContent('#current'),'28')
  await tap('#prev');assert.equal(await p.textContent('#current'),'27')
  await tap('.outfit:nth-child(5)');await ready()
  assert.equal(await p.getAttribute('.outfit:nth-child(5)','aria-pressed'),'true')
  assert.equal(await p.locator('#notice').evaluate(e=>e.hidden),false)
  // Save and pause within one JS task. No animation callback can advance the
  // player between the two clicks. A second save must reproduce those bytes.
  const png=async freeze=>{
    const [file,f]=await Promise.all([p.waitForEvent('download'),p.evaluate(freeze=>{
      const $=s=>document.querySelector(s)
      const f=$('#current').textContent
      $('#export').click()
      $('[data-type=png]').click()
      if(freeze)$('#play').click()
      return f
    },freeze)])
    return {name:file.suggestedFilename(),f,sha256:sha(fs.readFileSync(await file.path()))}
  }
  await tap('#flip')
  for(const clip of ['idle','walk','run','jump']){
    await tap('[data-action='+clip+']');await ready()
    await p.waitForFunction(()=>+document.querySelector('#current').textContent>=4)
    await settle()
    assert.equal(await p.getAttribute('#play','title'),'暂停')
    const first=await png(true)
    assert.equal(first.name,'astra-royal-acanthus-'+clip+'-'+first.f+'.png')
    assert.equal(await p.getAttribute('#play','title'),'播放')
    assert.deepEqual(await png(false),first)
    row.pngPairs.push({clip,...first})
    // Both touch and keyboard steps should clamp for every non-looping clip.
    await tap('#loop')
    const last=await p.locator('#seek').getAttribute('max')
    for(const [n,button,key] of [[1,'#prev','ArrowLeft'],[Number(last),'#next','ArrowRight']]){
      await frame(n)
      await tap(button)
      assert.equal(+await p.textContent('#current'),n)
      await p.keyboard.press(key)
      assert.equal(+await p.textContent('#current'),n)
      assert.equal(+await p.locator('#seek').inputValue(),n)
    }
    await tap('#loop')
  }
  await p.close()
  console.log(file,row.screens.length,'viewports, touch scrub, change after export and',row.pngPairs.length,'mirrored PNG pairs passed')
}

async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try{
    report.browser=b.version()
    for(const solo of [false,true])await exercise(b,solo)
    const hashes=report.pages.flatMap(page=>page.endFrames.map(f=>f.sha256))
    assert.equal(hashes.length,4)
    assert.equal(new Set(hashes).size,1,'Reference selection affected the saved V3 pose')
    assert.deepEqual(report.errors,[])
    report.passed=true
  }finally{await b.close()}
}
main().catch(e=>{report.passed=false;report.error=e.stack;console.error(e);process.exitCode=1})
  .finally(()=>fs.writeFileSync('qa/mobile.json',JSON.stringify(report,null,2)+'\n'))
