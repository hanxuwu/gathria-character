// Run from project root with project dev dependencies. Compact comparison strips
// show Kling / earlier rig / current rig at the same phase, 2 native px per px.
const { chromium } = require('playwright')
const { buildSync } = require('esbuild')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const catalog = require('../assets/kling/index.json')
// Approximate centers of the visible fists, manually read from chalk-sailor
// rects on the 512x768 canvas. Far-hand fragments hidden by the shirt are
// omitted. Use the same proxy on both rigs, 14 px distal to each wrist.
const fists=[
  [253,528,298,536],[281,509],[299,487],[314,473],[317,468],[314,478],
  [303,500],[287,522],[256,535,312,537],[226,533,338,516],
  [196,526,350,493],[174,516,354,472],[159,507,353,461],
  [154,507,350,460],[158,515,349,473],[173,530,345,495],
  [196,539,335,525],[227,540,317,539]
]
// Near and far fists on the same sailor sheet, first grounded sample
// through final recovery. Include the two frames returning to rest.
const landing={
  80:[138,512,428,535],81:[165,560,409,567],82:[190,565,392,572],
  83:[204,556,380,566],84:[210,545,369,556],85:[214,535,360,547],
  86:[217,528,356,540],87:[222,524,351,537],88:[219,524,350,536],
  89:[212,515,354,516],90:[204,499,355,482]
}
// Near and far fists from the shared crouch to the last frame before
// the original apex. The cheek partially hides the far fist at 66–67.
const launch={
  66:[134,460,402,482],67:[140,484,395,483],68:[174,495,369,470],
  69:[182,453,351,449],70:[179,416,338,416],71:[170,395,335,385],
  72:[160,372,343,355]
}
const launchLabels=['launchX','launchY','launchFarX','launchFarY']
const runLabels=['nearX','nearY','farX','farY']
const jumpLabels=['landingX','landingY','landingFarX','landingFarY']
// Keep the old 80–90 recovery window. The reach also starts before
// contact, so compare the fists from 77 through the first fold at 83.
const impact={
  77:[110,343,385,324],78:[122,380,402,363],79:[134,438,421,456],
  80:landing[80],81:landing[81],82:landing[82],83:landing[83]
}
const impactLabels=['impactX','impactY','impactFarX','impactFarY']
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']})
  try {
    const page=await browser.newPage()
    for (const [name,dir] of [['Earlier','qa/review/v2'],['Current','src']]) {
      const src=buildSync({stdin:{contents:`export * from "./${dir}/motion.js"; export * from "./${dir}/character.js"; export * from "./${dir}/wardrobe.js"`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:name}).outputFiles[0].text
      await page.addScriptTag({content:src})
    }
    const rows=['action,frame,feature,kling,v2,v3']
    for(const action of ['run','jump']){
      const style=Number(process.env.LOOK || 0)
      const {file,rects}=catalog.sheets[catalog.styles[style]][action]
      const url='data:image/webp;base64,'+fs.readFileSync('assets/kling/'+file).toString('base64')
      const frames=catalog.actions[action].frames
      const data=await page.evaluate(async ({url,rects,action,frames,style})=>{
        const im=new Image()
        im.src=url
        await im.decode()
        const raw=document.createElement('canvas')
        raw.width=512
        raw.height=768
        const ctx=raw.getContext('2d',{willReadFrequently:true})
        const sole=(measureOutline,referenceFloor)=>{
          const pixels=ctx.getImageData(0,0,512,768).data
          // Measure the bottom band of both boots in native coordinates.
          // Require three opaque samples on each axis to reject stray edges.
          const solid=(x,y)=>pixels[(y*512+x)*4+3]>=128
          for(let y=767;y>=0;--y) {
            let n=0
            for(let x=0;x<512 && n<3;++x) if(solid(x,y)) n++
            if(n<3)continue
            const columns=[]
            for(let x=0;x<512;x++){
              let hits=0
              for(let j=y;j>y-24 && j>=0;j--)if(solid(x,j) && ++hits===3){
                columns.push(x)
                break
              }
            }
            if(!columns.length)throw Error('empty sole band')
            const result={soleClearance:710-(y+1),soleLeft:columns[0],soleRight:columns.at(-1)}
            if(measureOutline){
              const base=referenceFloor??y
              // Use the same rows for both characters. The front shin
              // crosses this band before the hand reaches it on recovery.
              result.outline=Array.from({length:56},(_,i)=>{
                const row=base-134+i
                for(let x=511;x>=2;x--){
                  if(solid(x,row) && solid(x-1,row) && solid(x-2,row))return x
                }
                throw Error('missing trouser outline at row '+row)
              })
            }
            return result
          }
          throw Error('empty frame')
        }
        const centers=frames.map((_,i)=>[Earlier,Current].map(rig=>{
          const p=rig.pose(action,i/frames.length)
          return [p.near,p.far].flatMap(l=>l.wrist.map((w,d)=>Math.round(w+14*(w-l.elbow[d])/44)))
        }))
        const soles=action==='jump' && frames.map((_,i)=>{
          const t=i/frames.length
          const compareShin=frames[i]>=75 && frames[i]<=80
          let referenceFloor
          return [null,Earlier,Current].map(rig=>{
            ctx.clearRect(0,0,512,768)
            const [x,y,w,h,a,b]=rects[i]
            if(rig) rig.drawFrame(ctx,action,t,rig.looks[style])
            else ctx.drawImage(im,x,y,w,h,a,b,w,h)
            const measures=sole(compareShin,referenceFloor)
            if(!rig)referenceFloor=709-measures.soleClearance
            return measures
          })
        })
        const cv=document.createElement('canvas')
        const jump=action==='jump', cols=jump?7:6, w=206,h=jump?376:302
        cv.width=w*cols
        cv.height=h*3*frames.length/cols
        const c=cv.getContext('2d')
        for(let i=0;i<frames.length;i++) for(let j=0;j<3;j++){
          c.save()
          c.translate((i%cols)*w,(3*Math.floor(i/cols)+j)*h)
          c.fillStyle=['#ebe6dc','#f7f3ef','#e7f0e8'][j]
          c.fillRect(0,0,w-1,h)
          c.beginPath();c.rect(0,0,w,h);c.clip()
          c.fillStyle='#3e4957'
          c.font='bold 13px sans-serif'
          c.fillText(['K','V2','V3'][j]+' '+frames[i],4,16)
          c.translate(w*.5,h-8)
          c.scale(.5,.5)
          c.translate(-256,-710)
          c.fillStyle='#d2c9c1'
          c.fillRect(0,710,512,1)
          if(!j) {
            const [x,y,w,h,a,b]=rects[i]
            c.drawImage(im,x,y,w,h,a,b,w,h)
          } else {
            const rig=j===1?Earlier:Current
            rig.drawFrame(c,action,i/frames.length,rig.looks[style])
          }
          c.restore()
        }
        return {img:cv.toDataURL(),centers,soles}
      },{url,rects,action,frames,style})
      fs.writeFileSync('qa/kinetics-'+action+'.png',Buffer.from(data.img.split(',')[1],'base64'))
      if(style===0) data.centers.forEach((values,i)=>{
        const lift=action==='jump' && launch[frames[i]]
        const ref=action==='run'?fists[i]:lift||landing[frames[i]]
        const labels=action==='run'?runLabels:lift?launchLabels:jumpLabels
        if(ref) labels.forEach((label,k)=>{
          rows.push([action,frames[i],label,ref[k]??'',values[0][k],values[1][k]].join(','))
        })
        const reach=action==='jump' && impact[frames[i]]
        if(reach) impactLabels.forEach((label,k)=>{
          rows.push([action,frames[i],label,reach[k],values[0][k],values[1][k]].join(','))
        })
        if(data.soles)for(const key of ['soleClearance','soleLeft','soleRight']){
          rows.push([action,frames[i],key,...data.soles[i].map(s=>s[key])].join(','))
        }
      })
      if(data.soles){
        const errors=[]
        for(const [f,limit] of [[75,7],[76,7],[77,4],[78,6],[79,7],[80,14]]){
          const [ref,,current]=data.soles[frames.indexOf(f)]
          const dx=ref.outline.map((x,i)=>Math.abs(current.outline[i]-x))
          const mean=dx.reduce((sum,x)=>sum+x,0)/dx.length
          assert.ok(mean<=limit && Math.max(...dx)<(f===77||f===78?10:22),
            'trouser outline at '+f+' (mean '+mean+', max '+Math.max(...dx)+')')
          errors.push(mean.toFixed(2))
        }
        console.log('Trouser outline MAE (75–80)',errors.join(' '))
      }
      if(style===0 && data.soles){
        const errors=[]
        for(const f of [69,70,71,72]){
          const [ref,,current]=data.soles[frames.indexOf(f)]
          assert.ok(Math.abs(current.soleClearance-ref.soleClearance)<=3,'takeoff height at '+f)
          for(const key of ['soleLeft','soleRight']){
            const dx=Math.abs(current[key]-ref[key])
            assert.ok(dx<=(f===69 ? (key==='soleLeft'?43:65) : 18),key+' at '+f)
            errors.push(dx)
          }
        }
        const mean=errors.reduce((sum,v)=>sum+v,0)/errors.length
        assert.ok(mean<=16.5,'boots drift forward during tuck')
        console.log('Takeoff contour MAE (69–72)',mean)
        const apex=[73,74,75].flatMap(f=>{
          const [ref,,current]=data.soles[frames.indexOf(f)]
          return ['soleLeft','soleRight'].map(key=>Math.abs(current[key]-ref[key]))
        })
        assert.ok(Math.max(...apex)<=13 && apex.reduce((s,x)=>s+x,0)/apex.length<=6.5,
          'shoe contours drift at the apex')
        const descent=[]
        for(const f of [74,75,76,77,78,79]){
          const [ref,,current]=data.soles[frames.indexOf(f)]
          const tolerance=f===75 || f===76 ? 1 : 3
          assert.ok(Math.abs(current.soleClearance-ref.soleClearance)<=tolerance,'descent height at '+f)
          for(const key of ['soleLeft','soleRight']){
            const dx=Math.abs(current[key]-ref[key])
            if(f===75 && key==='soleLeft')assert.ok(dx<=3,'near heel drifts at 75')
            if(f>=76)assert.ok(dx<=(f===79?12:10),key+' before contact at '+f)
            descent.push(dx)
          }
        }
        const average=descent.reduce((sum,v)=>sum+v,0)/descent.length
        assert.ok(average<=4,'boots drift forward on descent')
        console.log('Descent contour MAE (74–79)',average)
      }
    }
    if(rows.length>1) {
      fs.writeFileSync('qa/kinetics.csv',rows.join('\n')+'\n')
      for(const label of [...runLabels,'soleClearance',...launchLabels,...jumpLabels,...impactLabels]) {
        const samples=rows.map(s=>s.split(',')).filter(r=>r[2]===label&&r[3]!=='')
        const mae=k=>samples.reduce((total,r)=>total+Math.abs(r[k]-r[3]),0)/samples.length
        console.log(label,samples.length,mae(4).toFixed(2),mae(5).toFixed(2))
        if(label==='soleClearance'){
          assert.equal(samples.length,28)
          assert.ok(mae(5)<=2.1,'jump height drift')
        }
        if(label.startsWith('launch')){
          assert.equal(samples.length,7)
          const limits={launchX:3,launchY:11,launchFarX:9,launchFarY:10}
          assert.ok(mae(5)<limits[label],label+' takeoff drift')
          if(label==='launchY'){
            const crouch=samples.find(r=>+r[1]===66)
            assert.ok(Math.abs(crouch[5]-crouch[3])<=10,'near fist drops at the shared crouch')
          }
        }
        if(label.startsWith('impact')){
          assert.equal(samples.length,7)
          const limits={impactX:5.5,impactY:5,impactFarX:4,impactFarY:5.5}
          assert.ok(mae(5)<limits[label],label+' impact drift')
        }
        if(label.startsWith('landing')){
          assert.equal(samples.length,11)
          const limits={landingX:6,landingY:26,landingFarX:11,landingFarY:15}
          assert.ok(mae(5)<limits[label],label+' recovery drift')
          if(label==='landingFarX'){
            const recovery=samples.filter(r=>+r[1]>=85&&+r[1]<=88)
            assert.equal(recovery.length,4)
            assert.ok(recovery.every(r=>Math.abs(r[5]-r[3])<=8),'far hand remains extended')
          }
        }
        if(label.startsWith('far')){
          assert.equal(samples.length,11)
          assert.ok(mae(5)<(label==='farX'?2.7:1.8),label+' stride drift')
        }
      }
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
