// Run with node qa/test-exports.cjs from the studio root after the offline build.
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { createRequire } = require('node:module')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const parent = path.resolve(__dirname, '../..')
const source = process.env.GATHRIA_ROOT ? path.resolve(process.env.GATHRIA_ROOT)
  : fs.existsSync(path.join(parent, 'src/core/pack.ts')) ? parent : path.join(parent, 'gathria-character')
const load = createRequire(path.join(source, 'package.json'))
const { zipSync, unzipSync } = load('fflate')
const { buildSync } = load('esbuild')
const { chromium } = load('playwright')
const html = path.resolve(__dirname, '../out/Astra-Studio.html')
const results = path.join(__dirname, 'exports')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const { styles } = require('../assets/kling/index.json')
const samples = {idle:22, walk:10, run:16, jump:7} // 1-based, as shown in the player
const report = { offline: true, action:'run', downloads:{}, outfits:{}, errors:[], network:[] }
const reader = buildSync({
  entryPoints: [path.join(source,'src/core/pack.ts')], bundle:true, format:'iife',
  write:false, globalName:'OriginalPack'
}).outputFiles[0].text
const { readPortableCharacterPackArchive } = new Function(reader + '; return OriginalPack')()

async function verifyPack(browser, file, id, name) {
  const bytes = fs.readFileSync(file)
  const { manifest:m, config } = readPortableCharacterPackArchive(bytes)
  assert.equal(m.schemaVersion,3)
  assert.equal(config.characterId,'astra-'+id)
  assert.equal(m.name,'Astra · '+name)
  assert.equal(m.frames.length,112)
  assert.equal(m.anchor.x,256)
  assert.equal(m.anchor.y,710)
  assert.equal(m.facing.native,'right')
  assert.equal(m.facing.left,'mirror-x')
  assert.deepEqual(m.frames.map(f=>f.id),Array.from({length:112},(_,i)=>i))
  const actions = {}
  let offset = 0
  for(const [a,n] of Object.entries({idle:48,walk:18,run:18,jump:28})) {
    const clip = m.animations[a]
    assert.deepEqual(clip.frames,Array.from({length:n},(_,i)=>offset+i))
    offset+=n
    assert.equal(clip.fps,24)
    assert.equal(clip.loop,a!=='jump')
    actions[a]={count:n, fps:clip.fps, loop:clip.loop}
  }
  const files = unzipSync(bytes)
  const names = ['manifest.json', ...[m.spritesheet,...m.additionalSheets].map(s=>s.file)]
  const snapshot = Object.fromEntries(names.map(k=>[k,files[k]]))
  const hash = sha(zipSync(snapshot,{level:0,mtime:new Date(2000,0,1)}))
  assert.equal(hash,config.source.sha256)

  const page = await browser.newPage({offline:true})
  await page.setContent('<input type="file">')
  await page.addScriptTag({content:reader})
  await page.locator('input').setInputFiles(file)
  const pages = await page.evaluate(async()=>{
    const pack = await OriginalPack.loadPortableCharacterPack(document.querySelector('input').files[0])
    const sizes = pack.images.map(im=>[im.width,im.height])
    OriginalPack.releaseCharacterImages(pack.images)
    return sizes
  })
  assert.deepEqual(pages, Array(4).fill([3584,3072]))
  await page.close()
  return {name:m.name,id:config.characterId,version:m.schemaVersion,frameCount:m.frames.length,
    actions,anchor:m.anchor,verifiedSourceSHA256:hash,decodedPages:pages,
    readers:['readPortableCharacterPackArchive','loadPortableCharacterPack']}
}

async function download(page,type,expected,destination,whileSaving){
  await page.click('#export')
  const pending=page.waitForEvent('download',{timeout:45000})
  await page.click('[data-type='+type+']')
  if(whileSaving)await whileSaving()
  const file=await pending
  assert.equal(file.suggestedFilename(),expected)
  await file.saveAs(destination)
  assert.equal(await file.failure(),null)
  const data=fs.readFileSync(destination)
  return {filename:expected,bytes:data.length,sha256:sha(data)}
}

async function main() {
  fs.mkdirSync(results,{recursive:true})
  report.htmlSHA256=sha(fs.readFileSync(html))
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try {
    report.browser=browser.version()
    const page=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true,offline:true})
    page.on('pageerror',e=>report.errors.push(e.message))
    page.on('request',req=>{if(/^https?:/.test(req.url()) && req.url()!==report.localRoute) report.network.push(req.url())})
    try {
      await page.goto(pathToFileURL(html).href)
      report.transport='file://'
    } catch(error) {
      if(!error.message.includes('ERR_BLOCKED_BY_ADMINISTRATOR')) throw error
      report.fileError='ERR_BLOCKED_BY_ADMINISTRATOR'
      report.transport='Playwright offline in-memory route'
      report.localRoute='https://localhost/Astra-Studio.html'
      await page.route(report.localRoute, r=>r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync(html)}))
      await page.goto(report.localRoute)
    }
    const outfits=page.locator('.outfit')
    await outfits.nth(4).waitFor()
    assert.equal(await outfits.count(),5)
    for(const [i,id] of styles.entries()){
      const folder=path.join(results,id)
      fs.mkdirSync(folder,{recursive:true})
      const name=await outfits.nth(i).locator('.name').textContent()
      const row=report.outfits[id]={name,actions:{}}
      await outfits.nth(i).click()
      await page.waitForSelector('.outfit:nth-child('+(i+1)+')[aria-pressed=true]')
      for(const [clip,f] of Object.entries(samples)){
        await page.click('[data-action='+clip+']')
        await page.waitForSelector('[data-action='+clip+'][aria-pressed=true]')
        await page.locator('#seek').evaluate((el,frame)=>{
          el.value=frame;el.dispatchEvent(new Event('input'))
        },f)
        assert.equal(+(await page.textContent('#current')),f)
        const base='astra-'+id+'-'+clip
        row.actions[clip]={
          png:await download(page,'png',base+'-'+String(f).padStart(2,'0')+'.png',path.join(folder,clip+'.png')),
          gif:await download(page,'gif',base+'.gif',path.join(folder,clip+'.gif'))
        }
      }
      // A pack always faces right. Change the preview while it is being baked.
      await page.click('#flip')
      const zip=path.join(folder,'character.zip')
      row.archive=await download(page,'pack','astra-'+id+'-v3.zip',zip,async()=>{
        await page.evaluate(i=>{
          const $=s=>document.querySelector(s)
          if(!$('#export').disabled)throw new Error('Expected active export')
          document.querySelectorAll('.outfit')[(i+1)%5].click()
          $('[data-action=walk]').click()
          $('#flip').click()
        },i)
        await page.setViewportSize(i%2 ? {width:1440,height:960} : {width:390,height:844})
      })
      await page.waitForSelector('.outfit:nth-child('+((i+1)%5+1)+')[aria-pressed=true]')
      await page.waitForSelector('[data-action=walk][aria-pressed=true]')
      assert.equal(await page.getAttribute('#flip','aria-pressed'),'false')
      await page.click('#play')
      row.pack=await verifyPack(browser,zip,id,name)
      row.pixels=JSON.parse(execFileSync(process.env.PYTHON||'python3',
        [path.join(__dirname,'export-pixels.py'),folder,JSON.stringify(samples)],{encoding:'utf8'}))
      console.log(id,row.pack.frameCount,'pack frames and four PNG/GIF pairs verified')
      // Preserve paths and report fields consumed by the sequence regression.
      if(id==='royal-acanthus'){
        report.outfit=await outfits.nth(i).innerText()
        report.pack=row.pack
        report.pixels={...row.pixels.actions.run,verifiedPackFrames:row.pixels.verifiedPackFrames}
        report.downloads={...row.actions.run,pack:row.archive}
        for(const ext of ['png','gif','zip'])
          fs.copyFileSync(ext==='zip'?zip:path.join(folder,'run.'+ext),path.join(results,'run.'+ext))
      }
    }
    await page.close()
    assert.equal(new Set(Object.values(report.outfits).map(r=>r.archive.sha256)).size,5)
    assert.deepEqual(report.network,[])
    assert.deepEqual(report.errors,[])
    report.passed=true
  }finally{await browser.close()}
}
main().catch(e=>{report.passed=false;report.error=e.stack;console.error(e);process.exitCode=1})
  .finally(()=>{fs.writeFileSync(path.join(results,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('passed',report.passed)})
