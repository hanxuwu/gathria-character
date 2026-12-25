#!/usr/bin/env node
/** Production-compositor evidence for the existing daily repair and cuff study. */
import {build} from 'esbuild';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const code=String.raw`
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createWardrobeProject,selectWardrobeGarment,exportWardrobeProject,importWardrobeProject} from './src/wardrobe/project.ts';
import {createWardrobeCompositor} from './src/wardrobe/compositor.ts';
import {encodeSourceRgbaPng} from './src/core/baked-source.ts';
const out='docs/core-look-release/male',temp='/tmp/core-look-release/male';mkdirSync(out,{recursive:true});mkdirSync(temp,{recursive:true});
const bytes=(p:string)=>new Uint8Array(readFileSync(p));const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const sourcePath='docs/kling-motion/exports/male.character.zip',registrationPath='docs/kling-wardrobe/registration/male-full-outfits-v1.json';const source=bytes(sourcePath),registration=bytes(registrationPath);const only=process.env.CORE_MALE_LOOK;const results=only&&existsSync(out+'/runtime-review.json')?JSON.parse(readFileSync(out+'/runtime-review.json','utf8')).results.filter(r=>r.id!==only):[];
const cases=[{id:'day',before:'docs/kling-wardrobe/garments/male/teal-camp-shirt-v4.zip',after:'docs/kling-wardrobe/garments/male/teal-camp-shirt-v5.zip',bottom:'docs/kling-wardrobe/garments/male/ochre-chinos-v1.zip',changed:[59]}, {id:'wedding-study',before:'docs/kling-wardrobe/garments/male/navy-suit-jacket-v6.zip',after:'docs/core-look-release/male/assets/navy-core-cuff-v1.zip',bottom:'docs/kling-wardrobe/garments/male/navy-suit-trousers-v1.zip',shoes:'docs/kling-wardrobe/garments/male-full-outfits-v1/brown-shoes.zip',changed:[89]}];
for(const look of cases.filter(c=>!only||c.id===only)){
 const editions=[];const images=new Map<number,Uint8Array>();
 for(const edition of ['before','after']){
  const path=look[edition],data=bytes(path),banks=[data,bytes(look.bottom),...(look.shoes?[bytes(look.shoes)]:[])];let project=await createWardrobeProject(source,registration,banks);for(const g of project.items)project=selectWardrobeGarment(project,g.manifest.slot,g.manifest.id);const compositor=await createWardrobeCompositor(project);const dir=temp+'/'+look.id+'/'+edition;mkdirSync(dir,{recursive:true});const frames=[];
  for(const f of compositor.sourceManifest.frames){const frame=compositor.renderFrame(f.id);writeFileSync(dir+'/'+f.id+'.png',encodeSourceRgbaPng(frame));let changed=0;const before=images.get(f.id);if(before){for(let p=0;p<frame.pixels.length;p+=4){assert.equal(before[p+3],frame.pixels[p+3],'changed alpha');if(before[p]!==frame.pixels[p]||before[p+1]!==frame.pixels[p+1]||before[p+2]!==frame.pixels[p+2])changed++;}}else images.set(f.id,new Uint8Array(frame.pixels));frames.push({frameId:f.id,rgbaSha256:sha(frame.pixels),changedPixels:changed});}
  if(edition==='after'){
   const saved=await exportWardrobeProject(project),reopened=await importWardrobeProject(saved);assert.deepEqual(reopened.document,project.document);assert.deepEqual(reopened.source,project.source);assert.deepEqual(reopened.registrationBytes,project.registrationBytes);const r=await createWardrobeCompositor(reopened);for(const f of frames)assert.equal(sha(r.renderFrame(f.frameId).pixels),f.rgbaSha256);r.dispose();writeFileSync(temp+'/'+look.id+'/project.wardrobe.zip',saved);
  }
  writeFileSync(temp+'/actions.json',JSON.stringify(compositor.sourceManifest.animations,null,2));editions.push({edition,id:project.document.selection.top,path,sha256:sha(data),selection:project.document.selection,frames});compositor.dispose();console.log(look.id,edition,frames.length,'production frames');
 }
 const changed=editions[1].frames.filter(f=>f.changedPixels).map(f=>({frameId:f.frameId,changedPixels:f.changedPixels}));assert.deepEqual(changed.map(f=>f.frameId),look.changed);results.push({...look,editions,changed,allAlphaExact:true,allOtherFramesExact:true,savedProjectAllNativeFramesExact:true,sourceAndRegistrationExact:true});
}
writeFileSync(out+'/runtime-review.json',JSON.stringify({format:'gathria-core-male-revision-review',version:1,source:{path:sourcePath,sha256:sha(source)},registration:{path:registrationPath,sha256:sha(registration)},method:'Unmodified production reader/compositor over native source frames. Day V5 is existing art. Wedding study changes only frame89 and is not a published replacement.',temp,results},null,2)+'\n');
`;
process.chdir(root);const result=await build({stdin:{contents:code,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'esm',write:false});await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
