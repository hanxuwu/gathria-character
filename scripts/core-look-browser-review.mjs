#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const origin = process.env.CORE_REVIEW_ORIGIN ?? 'http://127.0.0.1:5180';
const out = resolve(root, 'docs/core-look-release/acceptance/browser');
const downloads = resolve(root, '.review-tmp/core-look-release/browser');
await mkdir(out, { recursive: true });
await mkdir(downloads, { recursive: true });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const startedAt = new Date().toISOString();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1560, height: 1080 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(180000);
const pageErrors = [], consoleMessages = [];
page.on('console', message => consoleMessages.push({ type: message.type(), text: message.text() }));
context.on('page', p => p.on('pageerror', e => pageErrors.push(e.message)));
page.on('pageerror', e => pageErrors.push(e.message));
const screenshot = async (p, name, locator) => {
  const path = resolve(out, name);
  await (locator ?? p).screenshot({ path, ...(locator ? {} : { fullPage: true }) });
  return { file: `browser/${name}`, sha256: sha(await readFile(path)) };
};
const download = async (button, name) => {
  const event = page.waitForEvent('download', { timeout: 180000 });
  await button.click();
  const result = await event;
  assert.equal(await result.failure(), null);
  const path = resolve(downloads, name);
  await result.saveAs(path);
  console.log(`Downloaded ${name}`);
  return path;
};
const snapshots = [];
let server;
try {
  await page.goto(`${origin}/workbench.html?character=male&mode=wardrobe&look=male-original-day`);
  const panel = page.locator('#wardrobe-panel');
  await expect(panel.getByRole('status')).toContainText('selected', { timeout: 60000 });
  await expect(panel.getByLabel('Top', { exact: true })).toHaveValue('teal-camp-shirt-v5', { timeout: 10000 });
  await expect(panel.getByLabel('Bottom', { exact: true })).toHaveValue('ochre-chinos-v1');
  const pause = panel.getByRole('button', { name: 'Pause wardrobe animation', exact: true });
  if (await pause.count()) await pause.click();
  await panel.getByLabel('Wardrobe action', { exact: true }).selectOption('run');
  await panel.getByLabel('Wardrobe facing', { exact: true }).selectOption('left');
  await panel.getByLabel('Wardrobe frame', { exact: true }).fill('4');
  const canvas = panel.getByTestId('wardrobe-preview');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('data-frame-id', '55');
  const beforeCanvas = await canvas.evaluate(c => c.toDataURL());
  snapshots.push(await screenshot(page, '01-core-look-selected.png', panel));
  const savedPath = await download(panel.getByRole('button', { name: /Save wardrobe/ }), 'male-original-daily.wardrobe.zip');
  await panel.getByRole('button', { name: 'Original', exact: true }).click();
  await expect(panel.getByLabel('Top', { exact: true })).toHaveValue('');
  await expect(panel.getByLabel('Bottom', { exact: true })).toHaveValue('');
  await panel.getByLabel('Open wardrobe project file', { exact: true }).setInputFiles(savedPath);
  await expect(panel.getByRole('status')).toContainText('Saved outfit and action settings restored', { timeout: 180000 });
  await expect(panel.getByLabel('Top', { exact: true })).toHaveValue('teal-camp-shirt-v5');
  await expect(panel.getByLabel('Bottom', { exact: true })).toHaveValue('ochre-chinos-v1');
  await expect(panel.getByLabel('Wardrobe action', { exact: true })).toHaveValue('run');
  await expect(panel.getByLabel('Wardrobe facing', { exact: true })).toHaveValue('left');
  await panel.getByLabel('Wardrobe frame', { exact: true }).fill('4');
  await expect.poll(() => canvas.evaluate(c => c.toDataURL())).toBe(beforeCanvas);
  snapshots.push(await screenshot(page, '02-saved-project-reopened.png', panel));
  snapshots.push(await screenshot(page, '05-reopened-native-frame-display.png', canvas));
  const pngPath = await download(panel.getByRole('button', { name: 'Save current PNG', exact: true }), 'male-run-left-frame55.png');
  const packPath = await download(panel.getByRole('button', { name: 'Export CharacterPack', exact: true }), 'male-original-daily.character.zip');
  await page.close();
  const player = await context.newPage();
  player.setDefaultTimeout(180000);
  await player.goto(`${origin}/player.html`);
  await player.locator('#player-zip').setInputFiles(packPath);
  await expect(player.getByRole('status')).toContainText('Loaded:', { timeout: 180000 });
  const playerPause = player.getByRole('button', { name: 'Pause animation', exact: true });
  if (await playerPause.count()) await playerPause.click();
  await player.getByRole('button', { name: 'Run', exact: true }).click();
  await player.getByRole('button', { name: 'Left', exact: true }).click();
  await player.locator('#player-frame').fill('4');
  const playerCanvas = player.getByTestId('consumer-canvas');
  await expect(playerCanvas).toHaveAttribute('data-frame-id', '55');
  await expect(playerCanvas).toBeVisible();
  snapshots.push(await screenshot(player, '03-independent-player-imported.png'));
  snapshots.push(await screenshot(player, '04-independent-player-frame.png', playerCanvas));

  // Inspect the actual files downloaded by UI, not a separately generated stand-in.
  server = await createServer({ root, server: { middlewareMode: true } });
  const { importWardrobeProject } = await server.ssrLoadModule('/src/wardrobe/project.ts');
  const { createWardrobeCompositor } = await server.ssrLoadModule('/src/wardrobe/compositor.ts');
  const { readPortableCharacterPackArchive } = await server.ssrLoadModule('/src/core/pack.ts');
  const { decodeSourceRgbaPng } = await server.ssrLoadModule('/src/core/baked-source.ts');
  const { resolveGameplayMotion, readGameplayMotion } = await server.ssrLoadModule('/src/core/gameplay-motion.ts');
  const savedBytes = new Uint8Array(await readFile(savedPath));
  const packBytes = new Uint8Array(await readFile(packPath));
  const pngBytes = new Uint8Array(await readFile(pngPath));
  const reopened = await importWardrobeProject(savedBytes);
  const expectedSelection = { top: 'teal-camp-shirt-v5', bottom: 'ochre-chinos-v1', fullBody: null, shoes: null };
  assert.deepEqual(reopened.document.selection, expectedSelection);
  assert.deepEqual(reopened.document.preview, { action: 'run', facing: 'left' });
  const renderer = await createWardrobeCompositor(reopened);
  let checked = 0;
  try {
    const native = renderer.renderFrame(55), downloaded = decodeSourceRgbaPng(pngBytes);
    assert.equal(downloaded.width, native.width); assert.equal(downloaded.height, native.height);
    for (let y = 0; y < native.height; y++) for (let x = 0; x < native.width; x++) for (let c = 0; c < 4; c++) {
      if (native.pixels[(y * native.width + x) * 4 + c] !== downloaded.pixels[(y * native.width + native.width - 1 - x) * 4 + c]) assert.fail('Actual UI PNG is not the selected native frame reflected left');
    }
    const pack = readPortableCharacterPackArchive(packBytes);
    const motion = resolveGameplayMotion(reopened.archive.manifest, reopened.document.sourceSha256, reopened.archive.config);
    assert.deepEqual(readGameplayMotion(pack.manifest, pack.config), motion);
    assert.deepEqual(pack.manifest.anchor, renderer.manifest.anchor);
    const pages = [pack.png, ...(pack.additionalPngs ?? [])];
    for (let pi = 0; pi < pages.length; pi++) {
      const atlas = decodeSourceRgbaPng(pages[pi]);
      for (const f of pack.manifest.frames.filter(f => (f.page ?? 0) === pi)) {
        const pixels = new Uint8Array(f.width * f.height * 4);
        for (let y = 0; y < f.height; y++) pixels.set(atlas.pixels.subarray(((f.y + y) * atlas.width + f.x) * 4, ((f.y + y) * atlas.width + f.x + f.width) * 4), y * f.width * 4);
        assert.equal(sha(pixels), sha(renderer.renderFrame(f.id).pixels)); checked++;
      }
    }
    assert.equal(checked, renderer.sourceManifest.frames.length);
  } finally { renderer.dispose(); }
  assert.deepEqual(pageErrors, []);
  const report = {
    version: 1, startedAt, completedAt: new Date().toISOString(), browser: await browser.version(), origin,
    scope: 'Real unmocked browser UI: exact core deep link; actual project download; switch to Original; actual saved file reimport; selected frame canvas equality; actual PNG and CharacterPack downloads; close workbench; independent player actual pack import and run/left/source-frame 55 display.',
    selection: expectedSelection, preview: reopened.document.preview, sourceFrameId: 55,
    reopenedCanvasExactlyMatches: true, downloadedPngExactlyMirrorsSourceFrame: true,
    downloadedPackAllFramesPixelExact: checked, downloadedPackGameplayAndAnchorExact: true,
    independentPlayerSourceFrame: await playerCanvas.getAttribute('data-frame-id'), screenshots: snapshots, pageErrors,
    downloads: await Promise.all([savedPath, packPath, pngPath].map(async p => { const b = await readFile(p); return { file: p.slice(root.length + 1), bytes: b.length, sha256: sha(b) }; })),
    limitations: 'Canvas equality applies to the wardrobe before/after reopen at the same paused frame. Independent player has its own stage guides and scale, so its screenshot is visually reviewed separately; the actual downloaded pack was also independently extracted and checked for all native frames. Browser validation covers male original daily, not every six-look UI combination.'
  };
  await writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ passed: true, nativeFrames: checked, screenshots: snapshots.length }));
} catch (error) {
  const active = context.pages().at(-1);
  if (active && !active.isClosed()) {
    await active.screenshot({ path: resolve(out, 'failure.png'), fullPage: true }).catch(() => {});
    await writeFile(resolve(out, 'failure.json'), JSON.stringify({ error: String(error), pageErrors, consoleMessages, url: active.url(), body: await active.locator('body').innerText() }, null, 2));
  }
  throw error;
} finally { await browser.close(); await server?.close(); }
