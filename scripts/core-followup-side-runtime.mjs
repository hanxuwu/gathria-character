// Actual importer/compositor/save/export proof for the isolated female sleeve revision.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import {build} from 'esbuild';
const root=resolve('.'),temp='/tmp/core-followup-side';
const out='docs/core-look-followup/side';
const bytes=async p=>new Uint8Array(await readFile(resolve(root,p)));
const sha=b=>createHash('sha256').update(b).digest('hex');
const recipe=JSON.parse(await readFile('artwork/core-look-followup/side/fit-controls.json','utf8'));
const server=await createServer({root,server:{middlewareMode:true},appType:'custom'});
try {
const project=await server.ssrLoadModule('/src/wardrobe/project.ts');
const comp=await server.ssrLoadModule('/src/wardrobe/compositor.ts');
const png=await server.ssrLoadModule('/src/core/baked-source.ts');
const pack=await server.ssrLoadModule('/src/core/pack.ts');
const {resolveGameplayMotion,readGameplayMotion}=await server.ssrLoadModule('/src/core/gameplay-motion.ts');
const bundle=await build({entryPoints:[resolve(root,'src/wardrobe/action-flow-gif.ts')],bundle:true,platform:'node',format:'esm',write:false});
const {buildWardrobeRunJumpSequence,exportWardrobeRunJumpGif}=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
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
const exported=await comp.exportWardrobeCharacterPack(reopened,{name:'Kling female side · painted sleeve root review',gameplayMotion:motion});
const archive=pack.readPortableCharacterPackArchive(exported);assert.deepEqual(archive.manifest.animations,motion.actions);assert.deepEqual(readGameplayMotion(archive.manifest,archive.config),motion);
const images=[archive.png,...(archive.additionalPngs??[])].map(bytes=>png.decodeSourceRgbaPng(bytes));
for(const frame of archive.manifest.frames){const image=images[frame.page??0],expected=ra.renderFrame(frame.id);for(let y=0;y<frame.height;y++){const offset=((frame.y+y)*image.width+frame.x)*4;assert.deepEqual(image.pixels.subarray(offset,offset+frame.width*4),expected.pixels.subarray(y*frame.width*4,(y+1)*frame.width*4));}}
await writeFile(`${temp}/female.wardrobe.zip`,saved);await writeFile(`${temp}/female.character.zip`,exported);
const flowGifs=[];
for(const facing of ['right','left'])for(const [label,renderer]of [['before',rb],['after',ra]]){
 const gif=await exportWardrobeRunJumpGif(renderer,motion,facing);const path=`${out}/review/gameplay-run-jump-run-${label}-${facing}.gif`;await writeFile(path,gif);flowGifs.push({label,facing,path,sha256:sha(gif),bytes:gif.length});
}
const generatorSha256=sha(await bytes('scripts/core-followup-side-runtime.mjs'));
const codeSha256=Object.fromEntries(await Promise.all(['src/wardrobe/project.ts','src/wardrobe/compositor.ts','src/core/gameplay-motion.ts','src/core/gameplay-motion-profiles.json','src/wardrobe/action-flow-gif.ts','src/core/baked-source.ts','src/core/pack.ts'].map(async p=>[p,sha(await bytes(p))])));
const report={generatorSha256,codeSha256,fitRecipeSha256:sha(await bytes('artwork/core-look-followup/side/fit-controls.json')),donors:recipe.donors,protectedChangedPixels:recipe.records.reduce((n,r)=>n+r.protectedChangedPixels,0),independentExportGameplayMetadataExact:true,format:'gathria-female-side-sleeve-root-production-check',version:1,passed:true,sourceSha256:sha(src),registrationSha256:sha(reg),candidatePath:recipe.candidate,candidateSha256:sha(candidate),frames:after.archive.manifest.frames.length,changed,unchangedFrames:after.archive.manifest.frames.length-changed.length,animations:after.archive.manifest.animations,saveReopenAllFramesExact:true,independentExportAllFramesExact:true,projectSha256:sha(saved),characterPackSha256:sha(exported),scope:'Actual source-bound material candidate; all native frames and existing source-bound gameplay route retained. Raw jump strip is diagnostic; actual production run-jump-run GIFs and independent pack carry the existing one-shot gameplay profile.',gameplayProfileId:motion.id,gameplayMotion:motion,sequence,flowGifs};
await writeFile(`${out}/runtime-report.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,frames:report.frames,changed:changed.length,unchanged:report.unchangedFrames}));rc.dispose();ra.dispose();rb.dispose();
}finally{await server.close();}
