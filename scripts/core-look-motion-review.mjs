#!/usr/bin/env node
/** Source-bound gameplay acceptance. Uses production controller/compositor/exporter.
 * Optional --cases JSON [{id,sourceUrl,registrationUrl,garments:[url],selection}]
 * lets the release review reuse this with finalized, source-compatible clothing.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {createServer} from 'vite';
import {build} from 'esbuild';
const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const {values}=parseArgs({options:{out:{type:'string',default:'docs/core-look-release/motion'},cases:{type:'string'},'qa-only':{type:'boolean',default:false}}});
const out=resolve(root,values.out);await mkdir(out+'/review',{recursive:true});
const read=async p=>new Uint8Array(await readFile(resolve(root,p.replace(/^\//,''))));
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n');
const inventory=JSON.parse(await readFile(resolve(root,'docs/wardrobe-coverage/inventory.json'),'utf8'));
const groupIds=['original-male','original-female','side-tailored-male','side-tailored-female','side-landing-candidate-male'];
const defaults=groupIds.map(id=>{const g=inventory.groups.find(x=>x.id===id);assert(g);return{id:id.replace('side-tailored-','side-'),sourceUrl:g.sourceUrl,registrationUrl:g.registrationUrl,sourceSha256:g.sourceSha256,registrationSha256:g.registrationSha256,garments:[],selection:{top:null,bottom:null,fullBody:null,shoes:null}}});
const cases=values.cases?JSON.parse(await readFile(resolve(root,values.cases),'utf8')):defaults;
const server=await createServer({root,server:{middlewareMode:true}});
const records=[];
try{
 const {createWardrobeProject,selectWardrobeGarment}=await server.ssrLoadModule('/src/wardrobe/project.ts');
 const {createWardrobeCompositor}=await server.ssrLoadModule('/src/wardrobe/compositor.ts');
 const {encodeSourceRgbaPng}=await server.ssrLoadModule('/src/core/baked-source.ts');
 const motion=await server.ssrLoadModule('/src/core/gameplay-motion.ts');
 const {resolveGameplayMotion,createGameplayState,requestGameplayAction,advanceGameplayMotion,gameplayFrameId,gameplayFramePosition,gameplayTransitionWait}=motion;
 const bundle=await build({entryPoints:[resolve(root,'src/wardrobe/action-flow-gif.ts')],bundle:true,platform:'node',format:'esm',write:false});
 const {buildWardrobeRunJumpSequence,exportWardrobeRunJumpGif}=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
 for(const c of cases){
  const source=await read(c.sourceUrl),registration=await read(c.registrationUrl);
  if(c.sourceSha256)assert.equal(sha(source),c.sourceSha256);
  if(c.registrationSha256)assert.equal(sha(registration),c.registrationSha256);
  const banks=await Promise.all((c.garments??[]).map(read));
  let project=await createWardrobeProject(source,registration,banks);
  for(const [slot,id]of Object.entries(c.selection??{}))if(id)project=selectWardrobeGarment(project,slot,id);
  const profile=resolveGameplayMotion(project.archive.manifest,project.document.sourceSha256,project.archive.config);assert(profile);
  const dt=1000/profile.actions.run.fps,runTicks=profile.actions.run.frames.length;
  const scenarios=[];
  for(let phase=0;phase<runTicks;phase++)for(const fraction of [0,0.25,0.75])for(const intent of ['idle','walk','run']){
   let state={...createGameplayState('run'),elapsedMs:(phase+fraction)*dt};
   state=requestGameplayAction(state,'jump',profile);
   const wait=gameplayTransitionWait(profile,state);assert(wait!==null);
   const originalRequested=structuredClone(state);
   let step=0,airTransitions=0,returned=false,previous=state.action,lastFrame=gameplayFrameId(profile,state),repeatRequests=0;
   while(step++<1000){
    if(state.action==='jump'||state.leadIn?.from==='jump'||state.pending==='jump'){
     const before=structuredClone(state);state=requestGameplayAction(state,'jump',profile);assert.deepEqual(state,before);repeatRequests++;
    }
    if(state.action==='jump'&&airTransitions===0){airTransitions=1;state=requestGameplayAction(state,intent,profile);}
    state=advanceGameplayMotion(profile,state,dt/4);
    assert(Number.isFinite(state.elapsedMs));const frame=gameplayFrameId(profile,state);assert(project.archive.manifest.frames.some(f=>f.id===frame));
    if(previous!=='jump'&&state.action==='jump'&&airTransitions>0&&returned)throw Error('A second jump was invented');
    if(airTransitions&&state.action!=='jump'&&!state.leadIn){assert.equal(state.action,intent);returned=true;break;}
    previous=state.action;lastFrame=frame;
   }
   assert(returned,`${c.id} phase ${phase}+${fraction} intent ${intent} did not return`);
   const final=advanceGameplayMotion(profile,state,runTicks*dt*2);assert.equal(final.action,intent);assert.equal(final.pending,null);assert(!final.leadIn);
   // Same accepted request, one large delta vs irregular browser-frame chunks.
   const total=4321.987;let directSeconds=0,chunkSeconds=0;
   const integrate=(counter,seg)=>{counter.value+=seg.durationMs;};
   const a={value:0},b={value:0};
   const direct=advanceGameplayMotion(profile,originalRequested,total,s=>integrate(a,s));
   let chunked=structuredClone(originalRequested),elapsed=0,iteration=0;
   const chunks=[7.7,16.667,43.9,0.25,83.333,11.1];
   while(elapsed<total){const delta=Math.min(chunks[iteration++%chunks.length],total-elapsed);chunked=advanceGameplayMotion(profile,chunked,delta,s=>integrate(b,s));elapsed+=delta;}
   for(const key of ['action','pending','returnAction','jumpFrom'])assert.equal(chunked[key],direct[key]);
   assert.equal(gameplayFrameId(profile,chunked),gameplayFrameId(profile,direct));assert(Math.abs(chunked.elapsedMs-direct.elapsedMs)<1e-6);assert(Math.abs(a.value-b.value)<1e-6);assert(Math.abs(a.value-total)<1e-6);
   scenarios.push({phase,fraction,landingIntent:intent,initialApproachWaitMs:wait,returnObservedAfterMs:step*dt/4,repeatedJumpRequestsIgnored:repeatRequests,largeVsChunkedTimeExactWithinMs:1e-6});
  }
  const sequence=buildWardrobeRunJumpSequence(profile);assert.equal(sequence.frames[0].frameId,profile.actions.run.frames[0]);assert(sequence.frames.at(-1).frameId===profile.actions.run.frames.at(-1));
  const groups=[];for(const f of sequence.frames){if(groups.at(-1)?.action===f.action)groups.at(-1).ticks++;else groups.push({action:f.action,ticks:1});}
  assert.deepEqual(groups.map(g=>g.action),['run','jump','run']);
  const record={id:c.id,character:profile.characterId,view:profile.view,profileId:profile.id,sourceUrl:c.sourceUrl,sourceSha256:sha(source),registrationUrl:c.registrationUrl,registrationSha256:sha(registration),selection:project.document.selection,garments:(c.garments??[]).map((url,i)=>({url,sha256:sha(banks[i])})),scenarioCount:scenarios.length,maxApproachWaitMs:Math.max(...scenarios.map(s=>s.initialApproachWaitMs)),scenarios,standaloneJump:{frames:profile.actions.jump.frames.length,fps:profile.actions.jump.fps,loop:profile.actions.jump.loop},sequence,actionGroups:groups,gifs:[],landingFrames:[]};
  if(!values['qa-only']){
   const compositor=await createWardrobeCompositor(project);
   try{
    for(const facing of ['right','left']){
     const bytes=await exportWardrobeRunJumpGif(compositor,profile,facing);
     const filename=`review/${c.id}-run-jump-run-${facing}.gif`;await writeFile(resolve(out,filename),bytes);
     record.gifs.push({facing,file:filename,bytes:bytes.length,sha256:sha(bytes),producer:'production exportWardrobeRunJumpGif; not a UI download or screen recording'});
    }
    const jumpEnd=sequence.frames.findIndex((f,i)=>f.action==='run'&&sequence.frames[i-1]?.action==='jump');assert(jumpEnd>0);
    for(let tick=jumpEnd-3;tick<jumpEnd+8;tick++){
     const f=sequence.frames[tick];const im=compositor.renderFrame(f.frameId);const bytes=encodeSourceRgbaPng(im);const filename=`review/${c.id}-landing-${tick}-native.png`;await writeFile(resolve(out,filename),bytes);record.landingFrames.push({tick,frameId:f.frameId,action:f.action,timeMs:tick*dt,file:filename,sha256:sha(bytes),rgbaSha256:sha(im.pixels),width:im.width,height:im.height});
    }
   }finally{compositor.dispose();}
  }
  records.push(record);console.log(`${c.id}: ${scenarios.length} input-phase cases, ${sequence.frames.length} production-controller ticks, ${record.gifs.length} GIFs`);
 }
 const code=['src/core/gameplay-motion.ts','src/core/gameplay-motion-profiles.json','src/core/gameplay-motion-legacy-profiles.json','src/wardrobe/action-flow-gif.ts','src/wardrobe/action-gif.ts'];
 const report={format:'gathria-core-look-motion-acceptance',version:1,sourceCommit:'e01fada2568bfb42808d6c90d9d89ce2451237a4',generator:'scripts/core-look-motion-review.mjs',generatorSha256:sha(await read('scripts/core-look-motion-review.mjs')),method:'Source-bound all native run phases at 0/0.25/0.75 ticks, three landing intents, repeated jump requests, large-vs-irregular delta partitions, and actual production controller/compositor/exporter. Static and encoded timing checks do not establish seamless artwork.',runtimeChanged:false,codeSha256:Object.fromEntries(await Promise.all(code.map(async p=>[p,sha(await read(p))]))),summary:{sources:records.length,inputPhaseScenarios:records.reduce((n,r)=>n+r.scenarioCount,0),gifs:records.reduce((n,r)=>n+r.gifs.length,0),allScenariosPassed:true},records};
 await json(resolve(out,'acceptance.json'),report);
 console.log(JSON.stringify(report.summary));
}finally{await server.close();}
