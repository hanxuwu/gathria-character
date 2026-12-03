// Actual importer/compositor/save/export proof for the complete native run sleeve revision.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import {build} from 'esbuild';
const root=resolve('.'),temp='/tmp/core-continuity-side';
const out='docs/core-look-continuity/side';
const bytes=async p=>new Uint8Array(await readFile(resolve(root,p)));
const sha=b=>createHash('sha256').update(b).digest('hex');
const recipe=JSON.parse(await readFile('artwork/core-look-continuity/side/fit-controls.json','utf8'));
const server=await createServer({root,server:{middlewareMode:true,hmr:false},appType:'custom'});
try {
const project=await server.ssrLoadModule('/src/wardrobe/project.ts');
const comp=await server.ssrLoadModule('/src/wardrobe/compositor.ts');
const png=await server.ssrLoadModule('/src/core/baked-source.ts');
const pack=await server.ssrLoadModule('/src/core/pack.ts');
const {resolveGameplayMotion,readGameplayMotion,createGameplayState,advanceGameplayMotion,requestGameplayAction,gameplayFrameId,gameplayFramePosition}=await server.ssrLoadModule('/src/core/gameplay-motion.ts');
const bundle=await build({stdin:{contents:'export * from "./src/wardrobe/action-flow-gif.ts"; export * from "./src/wardrobe/action-gif.ts";',resolveDir:root},bundle:true,platform:'node',format:'esm',write:false});
const {buildWardrobeRunJumpSequence,exportWardrobeRunJumpGif,exportWardrobeActionGif}=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const src=await bytes('docs/kling-side-workspace/assets/female.source.zip'),reg=await bytes('artwork/kling-side-expansion/templates/female.registration.json');
assert.equal(sha(src),recipe.sourceSha256);assert.equal(sha(reg),recipe.registrationSha256);
const candidate=await bytes(recipe.candidate),beforeBytes=await bytes(recipe.baseline),bottom=await bytes('docs/kling-side-expansion/assets/female-skirt.garment.zip');
assert.equal(sha(candidate),recipe.candidateSha256);assert.equal(sha(beforeBytes),recipe.baselineSha256);
let after=await project.createWardrobeProject(src,reg,[candidate,bottom]),before=await project.createWardrobeProject(src,reg,[beforeBytes,bottom]);
const bid=after.items.find(x=>x.manifest.slot==='bottom').manifest.id;
after=project.selectWardrobeGarment(project.selectWardrobeGarment(after,'top',recipe.id),'bottom',bid);
before=project.selectWardrobeGarment(project.selectWardrobeGarment(before,'top',before.items.find(x=>x.manifest.slot==='top').manifest.id),'bottom',bid);
for(const donor of recipe.donors??[])assert.equal(sha(await bytes(donor.path)),donor.sha256);
const motion=resolveGameplayMotion(after.archive.manifest,after.document.sourceSha256,after.archive.config);assert(motion);assert.equal(motion.actions.jump.loop,false);
const sequence=buildWardrobeRunJumpSequence(motion);
const ra=await comp.createWardrobeCompositor(after),rb=await comp.createWardrobeCompositor(before);
await mkdir(temp,{recursive:true});const changed=[];
for(const frame of after.archive.manifest.frames){
 const a=ra.renderFrame(frame.id),b=rb.renderFrame(frame.id);const eq=Buffer.from(a.pixels).equals(Buffer.from(b.pixels));
 assert.equal(eq,!Object.hasOwn(recipe.frames,String(frame.id)),`unexpected frame delta ${frame.id}`);
 if(!eq)changed.push({frameId:frame.id,beforeRgbaSha256:sha(b.pixels),afterRgbaSha256:sha(a.pixels)});
 {
  await writeFile(`${temp}/${frame.id}-after.png`,png.encodeSourceRgbaPng(a));await writeFile(`${temp}/${frame.id}-before.png`,png.encodeSourceRgbaPng(b));
 }
}
const saved=await project.exportWardrobeProject(after),reopened=await project.importWardrobeProject(saved);
assert.deepEqual(reopened.document.selection,after.document.selection);
const rc=await comp.createWardrobeCompositor(reopened);
for(const frame of after.archive.manifest.frames)assert.deepEqual(rc.renderFrame(frame.id).pixels,ra.renderFrame(frame.id).pixels);
const exported=await comp.exportWardrobeCharacterPack(reopened,{name:'Kling female side · continuous puff sleeve review',gameplayMotion:motion});
const archive=pack.readPortableCharacterPackArchive(exported);assert.deepEqual(archive.manifest.animations,motion.actions);assert.deepEqual(readGameplayMotion(archive.manifest,archive.config),motion);
const images=[archive.png,...(archive.additionalPngs??[])].map(bytes=>png.decodeSourceRgbaPng(bytes));
for(const frame of archive.manifest.frames){const image=images[frame.page??0],expected=ra.renderFrame(frame.id);for(let y=0;y<frame.height;y++){const offset=((frame.y+y)*image.width+frame.x)*4;assert.deepEqual(image.pixels.subarray(offset,offset+frame.width*4),expected.pixels.subarray(y*frame.width*4,(y+1)*frame.width*4));}}
await writeFile(`${temp}/female.wardrobe.zip`,saved);await writeFile(`${temp}/female.character.zip`,exported);
const flowGifs=[];
for(const facing of ['right','left'])for(const [label,renderer]of [['before',rb],['after',ra]]){
 const gif=await exportWardrobeRunJumpGif(renderer,motion,facing);const path=`${out}/review/gameplay-run-jump-run-${label}-${facing}.gif`;await writeFile(path,gif);flowGifs.push({label,facing,path,sha256:sha(gif),bytes:gif.length});
}
const runGifs=[];
for(const facing of ['right','left'])for(const [label,renderer]of [['before',rb],['after',ra]]){
 const gif=await exportWardrobeActionGif(renderer,'run',facing,{gameplayMotion:motion});const path=`${out}/review/run-${label}-${facing}.gif`;await writeFile(path,gif);runGifs.push({label,facing,path,sha256:sha(gif),bytes:gif.length});
}
// Phase requests exercise the same native controller as the workbench. Only
// the requested tick changes; frame selection, landing, cadence and rendering
// remain production logic. No invented bridge or timing conceals a sleeve seam.
function phaseSequence(offset){
 const frames=[],fps=motion.actions.run.fps,dt=1000/fps,ticks=motion.actions.run.frames.length;
 let state=createGameplayState('run');
 const sample=()=>{frames.push({action:state.action,frameId:gameplayFrameId(motion,state),durationMs:dt,leadIn:!!state.leadIn});state=advanceGameplayMotion(motion,state,dt);};
 for(let n=0;n<ticks+offset;n++)sample();
 state=requestGameplayAction(state,'jump',motion);state=advanceGameplayMotion(motion,state,0);
 let jumped=false,returned=0;
 for(;frames.length<600;){
  if(state.action==='jump')jumped=true;
  else if(jumped){assert.equal(state.action,'run');if(!state.leadIn){if(returned>=ticks&&gameplayFramePosition(motion,state)===0)break;returned++;}}
  sample();
 }
 assert(jumped&&returned>=ticks&&frames.length<600);
 const crossing=frames.findIndex((f,i)=>f.action==='jump'&&i&&frames[i-1].action==='run');
 assert(crossing>0);const boundary=[frames[crossing-1].frameId,frames[crossing].frameId];assert.deepEqual(boundary,offset===6?[40,54]:[46,57]);
 return {offset,jumpRequestTick:ticks+offset,fps,durationMs:frames.length*dt,frames,boundary};
}
const phaseFlows=[];
for(const offset of [6,12]){
 const seq=phaseSequence(offset),gifs=[];
 for(const [label,renderer]of [['before',rb],['after',ra]]){
  const sequenceRenderer={manifest:{...renderer.manifest,animations:{...renderer.manifest.animations,run:{frames:seq.frames.map(f=>f.frameId),fps:seq.fps,loop:false}}},renderFrame:id=>renderer.renderFrame(id)};
  const gif=await exportWardrobeActionGif(sequenceRenderer,'run','right');const path=`${out}/review/phase-${offset}-${label}-right.gif`;await writeFile(path,gif);gifs.push({label,path,sha256:sha(gif),bytes:gif.length});
 }
 phaseFlows.push({...seq,gifs});
}
const generatorSha256=sha(await bytes('scripts/core-continuity-side-runtime.mjs'));
const codeSha256=Object.fromEntries(await Promise.all(['src/wardrobe/project.ts','src/wardrobe/compositor.ts','src/core/gameplay-motion.ts','src/core/gameplay-motion-profiles.json','src/wardrobe/action-flow-gif.ts','src/core/baked-source.ts','src/core/pack.ts','src/wardrobe/neckline-permissions.ts','src/wardrobe/protection.ts','artwork/wardrobe-coverage/neckline-profiles-v1.json'].map(async p=>[p,sha(await bytes(p))])));
const report={generatorSha256,codeSha256,fitRecipeSha256:sha(await bytes('artwork/core-look-continuity/side/fit-controls.json')),donors:recipe.donors,protectedChangedPixels:recipe.records.reduce((n,r)=>n+r.protectedChangedPixels,0),independentExportGameplayMetadataExact:true,format:'gathria-female-side-continuous-sleeve-production-check',version:1,passed:true,sourceSha256:sha(src),registrationSha256:sha(reg),candidatePath:recipe.candidate,candidateSha256:sha(candidate),frames:after.archive.manifest.frames.length,changed,unchangedFrames:after.archive.manifest.frames.length-changed.length,animations:after.archive.manifest.animations,saveReopenAllFramesExact:true,independentExportAllFramesExact:true,projectSha256:sha(saved),characterPackSha256:sha(exported),scope:'Actual source-bound material candidate; all native frames and existing source-bound gameplay route retained. Raw jump strip is diagnostic; actual production run-jump-run GIFs and independent pack carry the existing one-shot gameplay profile.',gameplayProfileId:motion.id,gameplayMotion:motion,sequence,flowGifs,runGifs,phaseFlows};
assert.equal(sha(await bytes(recipe.candidate)),recipe.candidateSha256);assert.equal(sha(await bytes('docs/kling-side-workspace/assets/female.source.zip')),recipe.sourceSha256);assert.equal(sha(await bytes('artwork/kling-side-expansion/templates/female.registration.json')),recipe.registrationSha256);
await writeFile(`${out}/runtime-report.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,frames:report.frames,changed:changed.length,unchanged:report.unchangedFrames}));rc.dispose();ra.dispose();rb.dispose();
}finally{await server.close();}
