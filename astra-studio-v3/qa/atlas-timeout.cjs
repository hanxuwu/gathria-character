// Exercise the split player against a real WebP whose decode settles late.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try{
    const p=await browser.newPage({offline:true})
    const errors=[]
    p.on('pageerror',err=>errors.push(err.message))
    p.setDefaultTimeout(6000)
    await p.clock.install()
    await p.addInitScript(()=>{
      const decode=HTMLImageElement.prototype.decode
      window.attempts=0
      HTMLImageElement.prototype.decode=async function(){
        if(!this.src.endsWith('/chalk-sailor-jump.webp')||++window.attempts>1)return decode.call(this)
        await decode.call(this)
        window.stale=this
        await new Promise(resolve=>window.finishLate=resolve)
      }
      window.read=()=>{
        const $=s=>document.querySelector(s)
        const filled=id=>{
          const cv=$(id)
          return cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data.some((v,i)=>i%4===3&&v>128)
        }
        return [$('[data-action][aria-pressed=true]').dataset.action,+$('#current').textContent,
          +$('#seek').value,$('#play').title,filled('#reference'),filled('#rig')]
      }
    })
    const url='https://localhost/'
    await p.route('**/*',route=>{
      const request=route.request().url()
      if(request===url)return route.fulfill({path:'index.html',contentType:'text/html; charset=utf-8'})
      const name=request.slice(url.length)
      if(!request.startsWith(url)||!/^assets\/kling\/[a-z-]+\.webp$/.test(name))return route.abort()
      return route.fulfill({path:name,contentType:'image/webp'})
    })
    await p.goto(url)
    const ready=()=>p.waitForSelector('#reference[aria-busy=false]')
    const read=()=>p.evaluate(()=>window.read())
    await ready()
    await p.click('[data-action=jump]')
    await p.waitForFunction(()=>!!window.finishLate)
    await p.keyboard.press('Space')
    for(let n=0;n<6;n++)await p.keyboard.press('ArrowRight')
    assert.equal((await read())[0],'idle')
    await p.clock.fastForward(10_500)
    await ready()
    assert.deepEqual(await read(),['jump',7,7,'播放',false,true])
    assert(await p.evaluate(()=>window.stale.src.startsWith('data:image/gif;')))
    await p.waitForSelector('#message:not([hidden])')
    assert.match(await p.textContent('#message'),/超时.*重试/)
    await p.click('#next')
    assert.deepEqual(await read(),['jump',8,8,'播放',false,true])
    await p.click('#play')
    await p.waitForFunction(()=>+document.querySelector('#current').textContent>8)
    await p.locator('#seek').evaluate(el=>{el.value=8;el.dispatchEvent(new Event('input'))})
    await p.click('.outfit[aria-pressed=true]')
    await ready()
    assert.deepEqual(await read(),['jump',8,8,'播放',true,true])
    assert.equal(await p.evaluate(()=>window.attempts),2)
    assert.equal(await p.isVisible('#message'),false)
    const before=await p.evaluate(()=>document.querySelector('#reference').toDataURL())
    await p.evaluate(()=>window.finishLate())
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>done())))
    assert.deepEqual(await read(),['jump',8,8,'播放',true,true])
    assert(before===await p.evaluate(()=>document.querySelector('#reference').toDataURL()))

    // Restart and save before the next animation callback. The frame counter,
    // slider, rendered pose and downloaded PNG must all agree immediately.
    const save=async restart=>{
      const [d,state]=await Promise.all([p.waitForEvent('download'),p.evaluate(restart=>{
        const click=s=>document.querySelector(s).click()
        if(restart)click('#play')
        click('#export');click('[data-type=png]')
        if(restart)click('#play')
        return window.read()
      },restart)])
      assert.deepEqual(state,['jump',1,1,'播放',true,true])
      assert.equal(d.suggestedFilename(),'astra-chalk-sailor-jump-01.png')
      return fs.readFileSync(await d.path())
    }
    await p.focus('#seek');await p.keyboard.press('End')
    assert.equal((await read())[1],28)
    const replay=await save(true)
    await p.focus('#seek');await p.keyboard.press('Home')
    assert(replay.equals(await save(false)))
    assert.deepEqual(errors,[])
    console.log('Atlas timeout, step, retry, late arrival and immediate replay PNG passed')
  }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
