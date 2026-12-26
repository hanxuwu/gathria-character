const { buildSync }=require('esbuild')
const { chromium }=require('playwright')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const {spawn,execFileSync}=require('node:child_process')
const {once}=require('node:events')
const source=buildSync({entryPoints:['tools/presentation.js'],write:false,format:'iife',bundle:true,globalName:'Reel'}).outputFiles[0].text
const spec=require('../assets/kling/index.json')
const save=(file,str)=>fs.writeFileSync(file,Buffer.from(str,'base64'))
async function main(){
 const indexSHA256=sha('index.html')
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'})
 let encoder
 try{
  const page=await browser.newPage({offline:true})
  await page.addScriptTag({content:source})
  for(const style of spec.styles){
    const files=Object.values(spec.sheets[style]).map(({file})=>[file,fs.readFileSync('assets/kling/'+file).toString('base64')])
    await page.evaluate(assets=>Reel.assets(assets),Object.fromEntries(files))
  }
  fs.mkdirSync('out',{recursive:true})
  fs.mkdirSync('qa/review',{recursive:true})
  save('out/Astra-Looks.png',await page.evaluate(()=>Reel.board()))
  save('out/Astra-Contacts.png',await page.evaluate(()=>Reel.contacts()))
  await page.evaluate(()=>Reel.setup())
  const chunks=[[],[],[],[],[]]
  function clip(chapter,i,action,count,repeats=1,hold=1,firstSegment){
    for(let j=0;j<count*repeats;j++)chunks[chapter].push({chapter,i,action,j:j%count,speed:1/hold,hold,
      segment:firstSegment==null?undefined:firstSegment+Math.floor(j/count)})
  }
  // Chapter 0 has one walking lap per outfit. It matches the last walking
  // lap of the live sequence, then both runs. Slow-motion chapters stay raw.
  clip(0,0,'idle',48,1,1,0)
  for(let i=0;i<5;i++){
    clip(0,i,'walk',18,1,1,2);clip(0,i,'run',18,2,1,3);clip(0,i,'jump',28,1,1,5)
  }
  clip(1,1,'run',18,1,4)
  clip(2,2,'jump',28,1,4)
  clip(3,3,'jump',28,1,4)
  for(let i=0;i<5;i++)clip(4,i,'run',18,1,2)
  const schedule=chunks.map(group=>group.map((entry,j)=>({...entry,progress:(j+1)/group.length})))
  for(const [chapter,idx] of [[0,48+18+4],[1,4],[2,11],[3,3],[4,4*18+4]]){
   const params=schedule[chapter][idx]
   save('qa/review/sample-'+chapter+'.png',await page.evaluate(p=>Reel.frame({...p,poster:true}),params))
  }
  if(process.argv.includes('--still'))return
  const stage='qa/review/picture.mp4'
  const opts=['-v','error','-y','-f','image2pipe','-framerate','24','-c:v','mjpeg','-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:v','libx264','-threads','4','-crf','15','-preset','fast','-force_key_frames','expr:eq(n,458)+eq(n,530)+eq(n,642)+eq(n,754)',stage]
  encoder=spawn('ffmpeg',opts,{stdio:['pipe','ignore','inherit']})
  const finished=once(encoder,'close')
  let total=0
  const starts=[]
  for(const group of schedule){
    starts.push(total)
    for(const params of group){
      const data=Buffer.from(await page.evaluate(p=>Reel.frame(p),params),'base64')
      for(let repeat=0;repeat<params.hold;repeat++){
        if(!encoder.stdin.write(data))await once(encoder.stdin,'drain')
        total++
      }
    }
    console.log('chapter',starts.length,'complete',total,'frames')
  }
  encoder.stdin.end()
  const [code]=await finished
  if(code!==0)throw Error('ffmpeg returned '+code)
  const chapters=['全身动作','跑步摆臂','跳跃收腿','起跳与落地神态','领口与袖口']
  const meta=[';FFMETADATA1','title=Kling V7 × Astra V3']
  starts.forEach((start,k)=>meta.push('[CHAPTER]','TIMEBASE=1/24','START='+start,'END='+(starts[k+1]||total),'title='+chapters[k]))
  execFileSync('ffmpeg',['-v','error','-y','-i',stage,'-f','ffmetadata','-i','pipe:0','-map','0:v:0','-map_metadata','1','-map_chapters','1','-c','copy','-movflags','+faststart','out/Astra-V3-vs-Kling.mp4'],{input:meta.join('\n')+'\n'})
  const sha256=sha('out/Astra-V3-vs-Kling.mp4')
  fs.writeFileSync('qa/reel.json',JSON.stringify({indexSHA256,sha256,fps:24,width:1920,height:1080,total,
    chapterStartFrames:starts,chapterStartSeconds:starts.map(f=>+(f/24).toFixed(3))},null,2))
  console.log('frames',total)
 } finally{
   if(encoder&&encoder.exitCode==null)encoder.kill()
   await browser.close()
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
