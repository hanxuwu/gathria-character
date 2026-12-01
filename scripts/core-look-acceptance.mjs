#!/usr/bin/env node
/** Production-renderer core-look round trips and actual GIF/CharacterPack evidence.
 * No browser/UI capture is claimed by this command. --cases re-runs only named cases;
 * --reuse-valid only reuses evidence matching every source/art/code digest.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { createServer } from 'vite';
import { build } from 'esbuild';
import { parseGIF, decompressFrames } from 'gifuct-js';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const { values } = parseArgs({ options: {
  plan: { type: 'string', default: 'docs/core-look-release/acceptance-plan.json' },
  out: { type: 'string', default: 'docs/core-look-release/acceptance' },
  temporary: { type: 'string', default: '.review-tmp/core-look-release' },
  cases: { type: 'string' },
  'reuse-valid': { type: 'boolean', default: false },
} });
const out = resolve(root, values.out), temp = resolve(root, values.temporary);
const local = p => { const path = resolve(root, p.replace(/^\//, '')); assert(path.startsWith(root + sep), 'Repository asset path escaped'); return path; };
const read = async p => new Uint8Array(await readFile(local(p)));
const sha = b => createHash('sha256').update(b).digest('hex');
const json = (p, v) => writeFile(p, JSON.stringify(v, null, 2) + '\n');
const relative = p => p.startsWith(root + sep) ? p.slice(root.length + 1) : p;
const planPath = resolve(root, values.plan), plan = JSON.parse(await readFile(planPath, 'utf8'));
assert.equal(plan.version, 1); assert(Array.isArray(plan.cases) && plan.cases.length);
const requested = values.cases?.split(',');
const cases = plan.cases.filter(c => !requested || requested.includes(c.id));
assert(cases.length && new Set(plan.cases.map(c => c.id)).size === plan.cases.length);
if (requested) assert.equal(cases.length, new Set(requested).size);
await mkdir(out, { recursive: true }); await mkdir(temp, { recursive: true });
const codePaths = [
  'scripts/core-look-acceptance.mjs', 'src/wardrobe/project.ts', 'src/wardrobe/compositor.ts',
  'src/wardrobe/contract.ts', 'src/wardrobe/protection.ts', 'src/wardrobe/neckline-permissions.ts',
  'src/wardrobe/action-gif.ts', 'src/wardrobe/action-flow-gif.ts', 'src/appearance/render.ts',
  'src/core/gameplay-motion.ts', 'src/core/gameplay-motion-profiles.json', 'src/core/gameplay-motion-legacy-profiles.json',
  'src/core/pack.ts', 'src/core/baked-source.ts',
  'src/core/bounded-archive.ts', 'src/core/bounded-inflate.ts',
  'artwork/core-look-followup/neckline/female-core-collar-occlusion-v1.json',
];
const codeSha256 = Object.fromEntries(await Promise.all(codePaths.map(async p => [p, sha(await read(p))])));
const baseCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const server = await createServer({ root, server: { middlewareMode: true } });
const records = [];
function inspectGif(bytes, frames, fps, loop) {
  const parsed = parseGIF(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const decoded = decompressFrames(parsed, true);
  assert.equal(decoded.length, frames.length);
  const delays = frames.map((_, i) => (Math.floor((i + 1) * 100 / fps + .5) - Math.floor(i * 100 / fps + .5)) * 10);
  assert.deepEqual(decoded.map(f => f.delay), delays);
  assert.equal(Buffer.from(bytes).includes(Buffer.from('NETSCAPE2.0')), loop);
  for (const f of decoded) assert.deepEqual(f.dims, { top: 0, left: 0, width: parsed.lsd.width, height: parsed.lsd.height });
  return { decoded, width: parsed.lsd.width, height: parsed.lsd.height, delays };
}
function verifyMirrors(a, b) {
  assert.equal(a.width, b.width); assert.equal(a.height, b.height); assert.equal(a.decoded.length, b.decoded.length);
  for (let n = 0; n < a.decoded.length; n++) {
    const right = a.decoded[n].patch, left = b.decoded[n].patch;
    for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
      const r = (y * a.width + x) * 4, l = (y * a.width + a.width - 1 - x) * 4;
      for (let channel = 0; channel < 4; channel++) if (right[r + channel] !== left[l + channel]) assert.fail(`GIF reflection mismatch at ${n}:${x},${y}`);
    }
  }
}
try {
  const { createWardrobeProject, selectWardrobeGarment, addWardrobeAppearanceBank, selectWardrobeAppearance, exportWardrobeProject, importWardrobeProject } = await server.ssrLoadModule('/src/wardrobe/project.ts');
  const { createWardrobeCompositor, exportWardrobeCharacterPack } = await server.ssrLoadModule('/src/wardrobe/compositor.ts');
  const { resolveGameplayMotion, readGameplayMotion } = await server.ssrLoadModule('/src/core/gameplay-motion.ts');
  const { readPortableCharacterPackArchive } = await server.ssrLoadModule('/src/core/pack.ts');
  const { encodeSourceRgbaPng, decodeSourceRgbaPng } = await server.ssrLoadModule('/src/core/baked-source.ts');
  const bundle = await build({ stdin: { contents: 'export * from "./src/wardrobe/action-gif.ts"; export * from "./src/wardrobe/action-flow-gif.ts";', resolveDir: root }, bundle: true, platform: 'node', format: 'esm', write: false });
  const { exportWardrobeActionGif, exportWardrobeRunJumpGif, buildWardrobeRunJumpSequence } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
  for (const c of cases) {
    assert(/^[a-z0-9-]+$/.test(c.id)); assert(['male', 'female'].includes(c.character)); assert(['original', 'side'].includes(c.view));
    const folder = resolve(out, c.id), artifacts = resolve(temp, c.id); await mkdir(folder, { recursive: true }); await mkdir(artifacts, { recursive: true });
    const inputs = [c.sourceUrl, c.registrationUrl, ...c.garments.map(g => typeof g === 'string' ? g : g.url), ...(c.appearance ? [c.appearance.url] : [])];
    const inputsSha256 = Object.fromEntries(await Promise.all(inputs.map(async p => [p, sha(await read(p))])));
    const inputSignature = sha(JSON.stringify({ case: c, inputsSha256, codeSha256 }));
    if (values['reuse-valid']) {
      try {
        const old = JSON.parse(await readFile(resolve(folder, 'report.json'), 'utf8'));
        if (old.inputSignature === inputSignature) {
          for (const file of [...old.gifs, ...old.nativePreviews]) assert.equal(sha(await readFile(resolve(out, file.file))), file.sha256);
          for (const f of [old.roundTrip.editableProject, old.roundTrip.characterPack]) assert.equal(sha(await readFile(resolve(root, f.file))), f.sha256);
          records.push(old); console.log(`${c.id}: reuse exact matching inputs/code/artifacts`); continue;
        }
      } catch { /* Missing/incomplete/stale evidence is rendered again. */ }
    }
    const source = await read(c.sourceUrl), registration = await read(c.registrationUrl);
    if (c.sourceSha256) assert.equal(sha(source), c.sourceSha256); if (c.registrationSha256) assert.equal(sha(registration), c.registrationSha256);
    const banks = await Promise.all(c.garments.map(async g => { const data = await read(typeof g === 'string' ? g : g.url); if (g.sha256) assert.equal(sha(data), g.sha256); return data; }));
    let project = await createWardrobeProject(source, registration, banks);
    for (const [slot, id] of Object.entries({ top: null, bottom: null, fullBody: null, shoes: null, ...c.selection })) project = selectWardrobeGarment(project, slot, id);
    if (c.appearance) { project = await addWardrobeAppearanceBank(project, await read(c.appearance.url)); project = selectWardrobeAppearance(project, c.appearance.selection); }
    assert.deepEqual(project.document.selection, c.selection);
    const motion = resolveGameplayMotion(project.archive.manifest, project.document.sourceSha256, project.archive.config); assert(motion, `${c.id}: no reviewed gameplay profile`);
    assert.equal(motion.characterId, c.character); assert.equal(motion.view, c.view); assert.equal(motion.actions.jump.loop, false);
    const renderer = await createWardrobeCompositor(project);
    try {
      const hashes = [], digest = createHash('sha256');
      for (const f of renderer.sourceManifest.frames) { const im = renderer.renderFrame(f.id); const h = sha(im.pixels); hashes.push({ frameId: f.id, rgbaSha256: h, width: im.width, height: im.height }); digest.update(`${f.id}:`); digest.update(im.pixels); }
      const record = { id: c.id, character: c.character, view: c.view, name: c.name ?? c.id, baseCommit, inputSignature, inputsSha256, codeSha256, selection: project.document.selection, appearance: project.document.appearance ?? null, sourceSha256: sha(source), registrationSha256: sha(registration), garments: project.items.map(g => ({ id: g.manifest.id, sha256: g.sha256 })), profileId: motion.id, actions: motion.actions, nativeFrames: hashes.length, nativeFrameAggregateSha256: digest.digest('hex'), frameHashes: hashes, gifs: [], nativePreviews: [], visualAcceptance: 'requires-manual-art-review' };
      const saved = await exportWardrobeProject(project); await writeFile(resolve(artifacts, 'project.wardrobe.zip'), saved);
      let reopened = await importWardrobeProject(saved); assert.deepEqual(reopened.document, project.document); assert.deepEqual(reopened.source, project.source); assert.deepEqual(reopened.registrationBytes, project.registrationBytes);
      let reopenedRenderer = await createWardrobeCompositor(reopened);
      try { for (const h of hashes) assert.equal(sha(reopenedRenderer.renderFrame(h.frameId).pixels), h.rgbaSha256, `${c.id} reopened frame ${h.frameId}`); } finally { reopenedRenderer.dispose(); reopenedRenderer = null; reopened = null; }
      global.gc?.();
      const baked = await exportWardrobeCharacterPack(project, { gameplayMotion: motion }); await writeFile(resolve(artifacts, 'export.character.zip'), baked);
      let independent = readPortableCharacterPackArchive(baked); assert.deepEqual(independent.manifest.animations, motion.actions); assert.deepEqual(readGameplayMotion(independent.manifest, independent.config), motion); assert.deepEqual(independent.manifest.anchor, renderer.manifest.anchor);
      const expected = new Map(hashes.map(h => [h.frameId, h])); const checked = new Set();
      const atlasBytes = [independent.png, ...(independent.additionalPngs ?? [])];
      for (let pi = 0; pi < atlasBytes.length; pi++) {
        let page = decodeSourceRgbaPng(atlasBytes[pi]);
        for (const f of independent.manifest.frames.filter(f => (f.page ?? 0) === pi)) {
          const pixels = new Uint8Array(f.width * f.height * 4);
          for (let y = 0; y < f.height; y++) pixels.set(page.pixels.subarray(((f.y + y) * page.width + f.x) * 4, ((f.y + y) * page.width + f.x + f.width) * 4), y * f.width * 4);
          assert.equal(sha(pixels), expected.get(f.id)?.rgbaSha256, `${c.id} independent atlas frame ${f.id}`); checked.add(f.id);
        }
        page = null; global.gc?.();
      }
      assert.equal(checked.size, hashes.length); independent = null;
      record.roundTrip = { savedProjectAllFramesPixelExact: true, sourceAndRegistrationByteExact: true, independentPackAllFramesPixelExact: true, independentGameplayMetadataExact: true, anchorExact: true, editableProject: { file: relative(resolve(artifacts, 'project.wardrobe.zip')), bytes: saved.length, sha256: sha(saved) }, characterPack: { file: relative(resolve(artifacts, 'export.character.zip')), bytes: baked.length, sha256: sha(baked) } };
      console.log(`${c.id}: ${hashes.length} native frames, project reopen and independent pack exact`);
      const previewIds = [...new Set([motion.actions.idle.frames[0], motion.actions.run.frames[Math.floor(motion.actions.run.frames.length / 4)], motion.actions.jump.frames[0], motion.actions.jump.frames[Math.floor(motion.actions.jump.frames.length / 2)], motion.actions.jump.frames.at(-1), ...(c.reviewFrameIds ?? [])])];
      for (const id of previewIds) { assert(expected.has(id)); const bytes = encodeSourceRgbaPng(renderer.renderFrame(id)); const file = `${c.id}/frame-${id}-native.png`; await writeFile(resolve(out, file), bytes); record.nativePreviews.push({ file, frameId: id, sha256: sha(bytes), rgbaSha256: expected.get(id).rgbaSha256 }); }
      const sequence = buildWardrobeRunJumpSequence(motion); record.runJumpSequence = sequence;
      for (const [name, clip] of [...Object.entries(motion.actions), ['run-jump-run', { frames: sequence.frames.map(f => f.frameId), fps: sequence.fps, loop: false }]]) {
        const decoded = [];
        for (const facing of ['right', 'left']) {
          const bytes = name === 'run-jump-run' ? await exportWardrobeRunJumpGif(renderer, motion, facing) : await exportWardrobeActionGif(renderer, name, facing, { gameplayMotion: motion });
          const inspection = inspectGif(bytes, clip.frames, clip.fps, clip.loop); decoded.push(inspection);
          const file = `${c.id}/${name}-${facing}.gif`; await writeFile(resolve(out, file), bytes);
          record.gifs.push({ file, action: name, facing, bytes: bytes.length, sha256: sha(bytes), sourceFrameIds: clip.frames, fps: clip.fps, loop: clip.loop, encodedDurationsMs: inspection.delays, encodedDurationMs: inspection.delays.reduce((a, b) => a + b, 0), width: inspection.width, height: inspection.height });
        }
        verifyMirrors(...decoded); console.log(`${c.id}: ${name} both facings, ${clip.frames.length} positions, timing/reflection checked`);
      }
      record.gifChecks = { allFramesDecode: true, sourcePositionCountExact: true, cumulativeCentisecondTimingExact: true, jumpAndRunJumpAreOneShot: true, everyLeftRightDecodedFrameExactMirror: true };
      for (const [p, h] of Object.entries(inputsSha256)) assert.equal(sha(await read(p)), h, `${p}: changed during acceptance`);
      await json(resolve(folder, 'report.json'), record); records.push(record);
    } finally { renderer.dispose(); project = null; global.gc?.(); }
  }
  for (const [p, h] of Object.entries(codeSha256)) assert.equal(sha(await read(p)), h, `${p}: code changed during acceptance; rerun stable code`);
  const summary = { format: 'gathria-core-look-release-acceptance', version: 1, producer: 'scripts/core-look-acceptance.mjs', baseCommit, plan: relative(planPath), planSha256: sha(await readFile(planPath)), codeSha256, scope: 'Actual production compositor and exporters. All native frames, editable save/reopen, independent baked atlas parsing, source-bound gameplay actions and decoded GIF reflection/timing. No browser interaction or visual perfection is inferred.', completePlan: records.length === plan.cases.length, cases: records.length, nativeFrames: records.reduce((n, r) => n + r.nativeFrames, 0), actionGifs: records.reduce((n, r) => n + r.gifs.length, 0), allTechnicalChecksPassed: true, records: records.map(r => ({ id: r.id, inputSignature: r.inputSignature, report: `${r.id}/report.json`, nativeFrames: r.nativeFrames, gifs: r.gifs.length, wardrobeSha256: r.roundTrip.editableProject.sha256, packSha256: r.roundTrip.characterPack.sha256 })) };
  await json(resolve(out, requested ? `summary-${requested.join('--')}.json` : 'summary.json'), summary); console.log(JSON.stringify({ cases: summary.cases, nativeFrames: summary.nativeFrames, gifs: summary.actionGifs }));
} finally { await server.close(); }
