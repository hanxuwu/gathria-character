// Actual production UI, no mocked assets or injected application state.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { unzipSync } from 'fflate';
const origin = process.env.CORE_UI_ORIGIN ?? 'http://127.0.0.1:5192';
const out = new URL('./', import.meta.url);
const temp = '/tmp/core-look-followup/side-ui';
const sha = b => createHash('sha256').update(b).digest('hex');
await mkdir(temp, {recursive:true});
const browser = await chromium.launch();
const report = {format:'gathria-core-side-real-ui', version:1, origin, browser:browser.version(), errors:[], screenshots:[], downloads:[]};
const acceptance = JSON.parse(await readFile(new URL('../acceptance/female-side-daily/report.json',out), 'utf8'));
const jumpPosition = acceptance.actions.jump.frames.indexOf(60);
assert(jumpPosition >= 0);
report.jumpPosition = jumpPosition;
report.gameplayProfile = acceptance.profileId;
const side = page => page.locator('[data-testid="side-session"][data-active="true"]');
async function ready(page) {
  await expect(side(page).getByTestId('side-playground')).toHaveAttribute('aria-busy','false',{timeout:180000});
  await expect(side(page).getByTestId('side-stage')).toBeVisible();
  await expect(side(page).getByRole('alert')).toHaveCount(0);
}
async function pose(page) {
  const panel=side(page), stage=panel.getByTestId('side-stage');
  if (await stage.getAttribute('data-paused')==='false') await panel.getByTestId('side-play-pause').click();
  await panel.getByTestId('side-action-jump').click();
  await panel.getByTestId('side-frame').fill(String(jumpPosition));
  await expect(stage).toHaveAttribute('data-frame-id','60');
  await expect(stage).toHaveAttribute('data-paused','true');
  await expect(panel.getByTestId('side-top')).toHaveValue('core-side-female-sleeve-root-v2');
  await expect(panel.getByTestId('side-collection')).toHaveValue('core-daily');
  return stage;
}
async function capture(page,stage,name) {
  const file=name+'-canvas.png'; await stage.screenshot({path:new URL(file,out).pathname});
  report.screenshots.push({file,sha256:sha(await readFile(new URL(file,out)))});
  await page.screenshot({path:new URL(name+'-workbench.png',out).pathname});
}
async function save(page,id,name) {
  const pending=page.waitForEvent('download',{timeout:180000}); await side(page).getByTestId(id).click();
  const download=await pending; assert.equal(await download.failure(),null);
  const path=temp+'/'+name; await download.saveAs(path); const data=await readFile(path);
  report.downloads.push({file:name,bytes:data.length,sha256:sha(data)}); return path;
}
async function pageContext() {
  const context=await browser.newContext({viewport:{width:1440,height:1080},acceptDownloads:true});
  const page=await context.newPage();page.setDefaultTimeout(180000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`)});
  return {context,page};
}
try {
  const first=await pageContext();
  await first.page.goto(origin+'/workbench.html?character=female&mode=side-view&collection=core-daily&look=female-side-day');
  await ready(first.page);const stage=await pose(first.page);
  await capture(first.page,stage,'female-side-day-native60');
  const originalCanvas=await stage.evaluate(c=>c.toDataURL());
  const project=await save(first.page,'side-save-project','female-side-day.wardrobe.zip');
  const embedded=unzipSync(new Uint8Array(await readFile(project)), {filter:f=>f.name==='document.json'||/^item-\d+\.zip$/.test(f.name)});
  const document=JSON.parse(new TextDecoder().decode(embedded['document.json']));
  const itemIndex=document.items.findIndex(i=>i.id==='core-side-female-sleeve-root-v2');
  assert(itemIndex>=0);
  report.actualDownloadedGarmentSha256=sha(embedded[`item-${itemIndex}.zip`]);
  assert.equal(report.actualDownloadedGarmentSha256,document.items[itemIndex].sha256);
  assert.equal(report.actualDownloadedGarmentSha256,sha(await readFile(new URL('../side/assets/female-sleeve-root.garment.zip',out))));
  const png=await save(first.page,'side-export-png','female-side-day-native60.png');
  await first.context.close();
  const reopened=await pageContext();
  await reopened.page.goto(origin+'/workbench.html?character=female&mode=side-view');
  await ready(reopened.page);
  await side(reopened.page).getByTestId('side-project-input').setInputFiles(project);
  await expect(side(reopened.page).getByTestId('side-top')).toHaveValue('core-side-female-sleeve-root-v2',{timeout:180000});
  await ready(reopened.page); const restored=await pose(reopened.page);
  assert.equal(await restored.evaluate(c=>c.toDataURL()),originalCanvas);
  const restoredPng=await save(reopened.page,'side-export-png','female-side-day-native60-reopened.png');
  assert.equal(sha(await readFile(png)),sha(await readFile(restoredPng)));
  await capture(reopened.page,restored,'female-side-day-reopened-native60');
  assert.equal(report.errors.length,0);
  report.freshContextReopenExactSelectionAndCanvas=true;
  report.freshContextNativePngByteExact=true;
  report.scope='Production side core entry, original head, source pose60; real UI save and native PNG downloads; fresh-context import recognizes core-daily and restores exact garment selection/canvas/PNG. Independent all-frame CharacterPack proof is in ../acceptance/female-side-daily/report.json.';
  report.garmentSha256=sha(await readFile(new URL('../side/assets/female-sleeve-root.garment.zip',out)));
  await writeFile(new URL('side-browser-check.json',out),JSON.stringify(report,null,2)+'\n');
  await reopened.context.close();console.log('Side production UI: new bank, pose60, save/fresh reopen/canvas/native PNG exact.');
} finally {await browser.close();}
