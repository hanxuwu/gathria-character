// Run after qa/test-exports.cjs. Navigate the real offline player and compare
// downloads with both the animated pose and the unmodified single-action pack.
const {chromium}=require('playwright')
const {buildSync}=require('esbuild')
const fs=require('node:fs'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const sha=b=>createHash('sha256').update(b).digest('hex')
const source=fs.readFileSync('out/Astra-Studio.html')
const reference=require('./exports/report.json')
const report={htmlSHA256:sha(source),checks:[],downloads:[],errors:[]}
const compiled=buildSync({stdin:{contents:'export * from "./src/character.js"; export * from "./src/wardrobe.js"',resolveDir:process.cwd()},write:false,bundle:true,format:'iife',globalName:'Check'}).outputFiles[0].text
async function main(){
  assert.equal(reference.htmlSHA256,report.htmlSHA256)
  assert.equal(reference.passed,true)
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
  try{
    const p=await browser.newPage({offline:true,viewport:{width:1280,height:800}})
    const url='https://localhost/Astra-Studio.html'
    p.on('pageerror',e=>report.errors.push(e.message))
    await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html; charset=utf-8',body:source}):r.abort())
    await p.goto(url)
    await p.addScriptTag({content:compiled})
    const seek=n=>p.locator('#seek').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input'))},n)
    const ready=()=>p.waitForSelector('#reference[aria-busy=false]')
    const press=async key=>{await p.keyboard.press(key);await ready()}
    async function check(action,frame,lap=''){
      const state=await p.evaluate(()=>{
        const $=s=>document.querySelector(s)
        return [$('button[data-action][aria-pressed=true]').dataset.action,+$('#current').textContent,
          $('#info').textContent.match(/\d\/2/)?.[0]||'',$('#play').title,$('#sequence').ariaPressed]
      })
      assert.deepEqual(state,[action,frame,lap,'播放','true'])
      report.checks.push(state.slice(0,3))
    }
    async function save(type){
      await p.click('#export')
      const [d]=await Promise.all([p.waitForEvent('download',{timeout:45000}),p.click('[data-type='+type+']')])
      const hash=sha(fs.readFileSync(await d.path()))
      report.downloads.push({file:d.suggestedFilename(),sha256:hash,
        sequence:await p.locator('#sequence').getAttribute('aria-pressed')==='true',
        flip:await p.locator('#flip').getAttribute('aria-pressed')==='true'})
      return hash
    }
    async function still(segment,action,index,count,flip){
      const expected=await p.evaluate(({segment,action,index,count,flip})=>{
        const c=document.createElement('canvas')
        c.width=512;c.height=768
        Check.drawFrame(c.getContext('2d'),action,index/count,Check.looks[4],{segment,flip})
        const rendered=c.toDataURL()
        if(action==='jump' && segment===5){
          // The running and standing takeoffs meet at Kling frame 66.
          c.getContext('2d').reset()
          Check.drawFrame(c.getContext('2d'),action,index/count,Check.looks[4],{flip})
          if((c.toDataURL()===rendered)!==(index>=3))
            throw Error('Unexpected takeoff overlap at Kling frame '+(63+index))
        }
        return rendered.split(',')[1]
      },{segment,action,index,count,flip})
      assert.equal(await save('png'),sha(Buffer.from(expected,'base64')))
    }
    const hashRig=async()=>sha(await p.locator('#rig').evaluate(el=>el.toDataURL()))
    await ready()
    await press('s')
    // Loop off clamps only the ends of the whole sequence, not internal cuts.
    await press('l')
    await seek(1);await press('ArrowLeft')
    assert.equal(await p.textContent('#current'),'01')
    await seek(48);await check('idle',48)
    await press('ArrowRight');await check('walk',1,'1/2')
    await press('ArrowLeft');await check('idle',48)
    await press('l')
    // Resume from the last frame: a reset to frame 1 would need two seconds.
    await p.keyboard.press('Space')
    await p.waitForSelector('[data-action=walk][aria-pressed=true]',{timeout:1450})
    await seek(18);await check('walk',18,'1/2')
    await press('ArrowRight');await check('walk',1,'2/2')
    await seek(18);await press('ArrowRight');await check('run',1,'1/2')
    await press('ArrowLeft');await check('walk',18,'2/2')
    await press('ArrowRight');await seek(18)
    await press('ArrowRight');await check('run',1,'2/2')
    await seek(18)
    const hashes=new Set()
    for(let i=0;i<5;i++){
      await p.locator('.outfit').nth(i).click()
      await ready();await check('run',18,'2/2')
      hashes.add(await hashRig())
    }
    assert.equal(hashes.size,5)
    const rig=await hashRig()
    for(let i=0;i<3;i++){await press('c');assert.equal(await hashRig(),rig)}
    await still(4,'run',17,18,false)
    for(const type of ['gif','pack'])assert.equal(await save(type),reference.downloads[type].sha256)
    await press('ArrowRight');await check('jump',1)
    await press('f');await still(5,'jump',0,28,true)
    // Include the rear boot crossing at Kling 64, then the blink handoff
    // and first two opening frames, tuck, apex, descent, nod and recovery.
    const jumpSamples=[1,3,4,5,7,10,11,12,13,14,15,16,17,18,19,20,21,25,27]
    for(const i of [1,2,...jumpSamples.slice(1)]){
      await seek(i+1);await check('jump',i+1);await still(5,'jump',i,28,true)
    }
    await seek(1)
    await press('ArrowLeft');await check('run',18,'2/2')
    await press('f');assert.equal(await hashRig(),rig)
    await press('ArrowRight');await seek(28)
    await press('l');await press('ArrowRight');await check('jump',28)
    await press('l');await press('ArrowRight');await check('idle',1)
    await press('ArrowLeft');await check('jump',28)
    await press('s');await seek(1)
    await still(undefined,'jump',0,28,false)
    for(const i of jumpSamples){
      await seek(i+1);await still(undefined,'jump',i,28,false)
    }
    assert.deepEqual(report.errors,[])
    report.passed=true
    console.log(report.checks.length,'steps and switches, PNG poses and exact GIF / ZIP verified')
  }finally{await browser.close()}
}
main().catch(e=>{report.passed=false;report.error=e.stack;console.error(e);process.exitCode=1})
  .finally(()=>fs.writeFileSync('qa/sequence-ui.json',JSON.stringify(report,null,2)+'\n'))
