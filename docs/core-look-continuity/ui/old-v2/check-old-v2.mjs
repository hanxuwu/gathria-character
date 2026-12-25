import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire('/workspace/gathria-character/package.json');
const {chromium,expect}=require('@playwright/test'),{unzipSync}=require('fflate');
const out='/tmp/core-look-continuity-integration',source='/tmp/core-look-followup/side-ui/female-side-day.wardrobe.zip';
const sha=b=>createHash('sha256').update(b).digest('hex');
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:1080},acceptDownloads:true});
const page=await context.newPage();page.setDefaultTimeout(180000);
const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
const panel=()=>page.locator('[data-testid="side-session"][data-active="true"]');
async function ready(){await expect(panel().getByTestId('side-playground')).toHaveAttribute('aria-busy','false',{timeout:180000});await expect(panel().getByRole('alert')).toHaveCount(0)}
async function pose(){const s=panel().getByTestId('side-stage');if(await s.getAttribute('data-paused')==='false')await panel().getByTestId('side-play-pause').click();await panel().getByTestId('side-action-idle').click();await expect(s).toHaveAttribute('data-action','idle');await panel().getByTestId('side-action-jump').click();await expect(s).toHaveAttribute('data-action','jump');await panel().getByTestId('side-frame').fill('2');await expect(s).toHaveAttribute('data-frame-position','2');await expect(s).toHaveAttribute('data-frame-id','60');await expect(s).toHaveAttribute('data-paused','true');return s}
async function save(id,name){const event=page.waitForEvent('download',{timeout:180000});await panel().getByTestId(id).click();const d=await event;assert.equal(await d.failure(),null);const p=out+'/'+name;await d.saveAs(p);return new Uint8Array(await readFile(p))}
try{
 await page.goto('http://127.0.0.1:5196/workbench.html?character=female&mode=side-view');await ready();
 await panel().getByTestId('side-project-input').setInputFiles(source);
 await expect(panel().getByTestId('side-top')).toHaveValue('core-side-female-sleeve-root-v2',{timeout:180000});await ready();
 await expect(panel().getByTestId('side-collection')).toHaveValue('core-daily');await expect(panel().getByTestId('side-look-daily')).toBeEnabled();
 const before=await pose();const originalCanvas=await before.evaluate(c=>c.toDataURL());const pngBefore=await save('side-export-png','before-native60.png');
 await panel().getByTestId('side-look-original').click();await ready();await expect(panel().getByTestId('side-top')).toHaveValue('');await expect(panel().getByTestId('side-look-daily')).toBeEnabled();
 await panel().getByTestId('side-look-daily').click();await ready();await expect(panel().getByTestId('side-top')).toHaveValue('core-side-female-sleeve-root-v2');
 const after=await pose();assert.equal(await after.evaluate(c=>c.toDataURL()),originalCanvas);const pngAfter=await save('side-export-png','restored-native60.png');assert.equal(sha(pngBefore),sha(pngAfter));
 const saved=await save('side-save-project','restored-v2.wardrobe.zip');
 const baseline=unzipSync(new Uint8Array(await readFile(source))),restored=unzipSync(saved);
 assert.deepEqual(Object.keys(restored),Object.keys(baseline));
 const doc=JSON.parse(new TextDecoder().decode(restored['document.json'])),old=JSON.parse(new TextDecoder().decode(baseline['document.json']));
 assert.deepEqual(doc.selection,old.selection);assert.deepEqual(doc.items,old.items);assert.equal(doc.sourceSha256,old.sourceSha256);assert.equal(doc.registrationSha256,old.registrationSha256);
 for(const name of Object.keys(baseline).filter(p=>p!=='document.json'))assert.equal(sha(restored[name]),sha(baseline[name]),name);
 assert(!requests.some(url=>url.includes('female-continuous-sleeve.garment.zip')));assert.equal(errors.length,0);
 await page.screenshot({path:out+'/old-v2-restored-workbench.png'});
 const report={format:'gathria-core-continuity-old-v2-browser-proof',version:1,browser:browser.version(),origin:'http://127.0.0.1:5196',sourceProject:source,sourceProjectSha256:sha(await readFile(source)),actualV2OnlySave:true,originalToDailyRestoresV2:true,sourceFrameId:60,nativePngByteExact:true,nativePngSha256:sha(pngAfter),canvasExact:true,allEmbeddedArchivesAndRegistrationExact:true,embeddedFiles:Object.keys(baseline).filter(p=>p!=='document.json').map(path=>({path,sha256:sha(restored[path])})),noV3NetworkRequest:true,errors,requests:requests.filter(p=>p.includes('.zip')),codeSha256:Object.fromEntries(await Promise.all(['src/side-view/catalog.ts','src/side-view/SideViewPlayground.tsx'].map(async p=>[p,sha(await readFile('/workspace/gathria-character/'+p))])))};
 await writeFile(out+'/old-v2-browser-proof.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,nativePngSha256:report.nativePngSha256,embeddedFiles:report.embeddedFiles.length}));
}finally{await context.close();await browser.close()}
