#!/usr/bin/env node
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
import {encodeSourceRgbaPng,decodeSourceRgbaPng} from './src/core/baked-source.ts';
const out='docs/core-look-release/female/waist-v10',temp='/tmp/core-look-release/female/wedding/v10';mkdirSync(temp,{recursive:true});
const bytes=(p:string)=>new Uint8Array(readFileSync(p));const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const source=bytes('docs/kling-motion/exports/female.character.zip'),registration=bytes('docs/kling-wardrobe/registration/female.json');
const paths=['docs/kling-wardrobe/garments/female/ivory-wedding-dress-v9.zip','docs/core-look-release/female/assets/ivory-wedding-dress-v10.zip'];
const projects=await Promise.all(paths.map(async(path,i)=>selectWardrobeGarment(await createWardrobeProject(source,registration,[bytes(path)]),'fullBody','ivory-wedding-dress-v'+(9+i))));
const [before,after]=await Promise.all(projects.map(createWardrobeCompositor));assert.deepEqual(before.sourceManifest,after.sourceManifest);
const checks=[];
for(const f of after.sourceManifest.frames){
 const a=before.renderFrame(f.id),b=after.renderFrame(f.id);let count=0;for(let p=0;p<a.pixels.length;p+=4){if(a.pixels[p]!==b.pixels[p]||a.pixels[p+1]!==b.pixels[p+1]||a.pixels[p+2]!==b.pixels[p+2]||a.pixels[p+3]!==b.pixels[p+3])count++;}
 assert.equal(count>0,f.id>=99&&f.id<=107,'changed frame '+f.id);
 if(f.id>=83&&f.id<=121){const candidate=decodeSourceRgbaPng(bytes('/tmp/core-look-release/female/waist-v10/'+f.id+'.png'));assert.deepEqual(b.pixels,candidate.pixels,'candidate and production '+f.id);}
 writeFileSync(temp+'/'+f.id+'.png',encodeSourceRgbaPng(b));
 if(f.id===102)writeFileSync(out+'/wedding-v10-frame102-runtime.png',encodeSourceRgbaPng(b));
 checks.push({frameId:f.id,changedPixels:count,beforeRgbaSha256:sha(a.pixels),afterRgbaSha256:sha(b.pixels)});
}
before.dispose();after.dispose();
writeFileSync(out+'/runtime-review.json',JSON.stringify({format:'gathria-female-waist-v10-production-review',version:1,garment:{path:paths[1],sha256:sha(bytes(paths[1]))},sourceManifestAndClockExact:true,changedFrameIds:checks.filter(x=>x.changedPixels).map(x=>x.frameId),untouchedFrames:checks.filter(x=>!x.changedPixels).length,checks},null,2)+'\n');console.log('verified',checks.length,'production frames; changes99-107 only');
`;
process.chdir(root);const result=await build({stdin:{contents:code,resolveDir:root,loader:'ts'},bundle:true,platform:'node',format:'esm',write:false});await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
