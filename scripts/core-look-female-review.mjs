#!/usr/bin/env node
/** Review existing V9 core recommendations against V8 using the production compositor. */
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const code=String.raw`
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createWardrobeProject,selectWardrobeGarment} from './src/wardrobe/project.ts';
import {createWardrobeCompositor} from './src/wardrobe/compositor.ts';
import {encodeSourceRgbaPng} from './src/core/baked-source.ts';
const out='docs/core-look-release/female',temp='/tmp/core-look-release/female';mkdirSync(out,{recursive:true});mkdirSync(temp,{recursive:true});
const bytes=(p:string)=>new Uint8Array(readFileSync(p));const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const sourcePath='docs/kling-motion/exports/female.character.zip',registrationPath='docs/kling-wardrobe/registration/female.json';const source=bytes(sourcePath),registration=bytes(registrationPath);const results=[];
for(const look of [{id:'day',prefix:'coral-daydress'},{id:'wedding',prefix:'ivory-wedding-dress'}]){
 const editions=[];const images=new Map<number,Uint8Array>();
 for(const revision of [8,9]){
  const id=look.prefix+'-v'+revision,path='docs/kling-wardrobe/garments/female/'+id+'.zip';const data=bytes(path);let project=await createWardrobeProject(source,registration,[data]);project=selectWardrobeGarment(project,'fullBody',id);const compositor=await createWardrobeCompositor(project);const dir=temp+'/'+look.id+'/v'+revision;mkdirSync(dir,{recursive:true});const frames=[];
  for(const f of compositor.sourceManifest.frames){const frame=compositor.renderFrame(f.id);writeFileSync(dir+'/'+f.id+'.png',encodeSourceRgbaPng(frame));let changed=0;const before=images.get(f.id);if(before){for(let p=0;p<frame.pixels.length;p+=4){assert.equal(before[p+3],frame.pixels[p+3],'changed alpha');if(before[p]!==frame.pixels[p]||before[p+1]!==frame.pixels[p+1]||before[p+2]!==frame.pixels[p+2])changed++;}}else images.set(f.id,new Uint8Array(frame.pixels));frames.push({frameId:f.id,rgbaSha256:sha(frame.pixels),changedPixels:changed});}
  writeFileSync(temp+'/actions.json',JSON.stringify(compositor.sourceManifest.animations,null,2));editions.push({revision,id,path,sha256:sha(data),frames});compositor.dispose();console.log(look.id,'v'+revision,frames.length,'production frames');
 }
 const changed=editions[1].frames.filter(f=>f.changedPixels).map(f=>({frameId:f.frameId,changedPixels:f.changedPixels}));assert.deepEqual(changed.map(f=>f.frameId),[55,63]);results.push({...look,editions,changed,allAlphaExact:true,allOtherFramesExact:true});
}
writeFileSync(out+'/runtime-review.json',JSON.stringify({format:'gathria-core-female-existing-revision-review',version:1,source:{path:sourcePath,sha256:sha(source)},registration:{path:registrationPath,sha256:sha(registration)},method:'Unchanged currently selectable V8/V9 archives, actual production reader and compositor. V9 is promoted as a core selection rather than re-created. No new source, ownership or neckline permissions.',temp,results,limits:['V9 changes only the crossing-arm bodice color in source poses55 and63. It does not repair the protected mixed skin/old-cloth neckline of90/102.','Source motion blur, hard waist/skirt shapes and other existing art limits remain.']},null,2)+'\n');
`;
process.chdir(root);const result=await build({stdin:{contents:code,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'esm',write:false});await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
