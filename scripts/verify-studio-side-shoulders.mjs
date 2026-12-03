#!/usr/bin/env node
// Actual compositor/exporter evidence for the 32 matched side-view outfits.
// All native frames are retained locally for review GIFs. No browser/visual pass is inferred.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { createServer } from "vite";
import { build } from "esbuild";
const root = fileURLToPath(new URL("../", import.meta.url));
const { values } = parseArgs({
  options: {
    character: { type: "string", default: "male" },
    collection: { type: "string" },
    "reuse-valid": { type: "boolean", default: false },
  },
});
assert(!values.character || ["male", "female"].includes(values.character));
const out = resolve(root, "docs/kling-studio-shoulders/acceptance"),
  temp = resolve(root, ".review-tmp/kling-studio-shoulders");
await mkdir(out, { recursive: true });
await mkdir(temp, { recursive: true });
const sha = (b) => createHash("sha256").update(b).digest("hex");
const read = async (p) =>
  new Uint8Array(await readFile(resolve(root, p.replace(/^\//, ""))));
const json = (p, v) => writeFile(p, JSON.stringify(v, null, 2) + "\n");
const catalogPath = "docs/kling-studio-shoulders/catalog.json";
const catalog = JSON.parse(await readFile(resolve(root, catalogPath), "utf8"));
const bundle = await build({
  stdin: {
    contents:
      'export * from "./src/wardrobe/project.ts"; export * from "./src/wardrobe/compositor.ts"; export * from "./src/wardrobe/action-flow-gif.ts"; export * from "./src/core/pack.ts";',
    resolveDir: root,
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  metafile: true,
});
const codePaths = [
  ...new Set([
    "scripts/verify-studio-side-shoulders.mjs",
    catalogPath,
    ...Object.keys(bundle.metafile.inputs).filter((p) => p !== "<stdin>"),
  ]),
].sort();
const codeSha256 = Object.fromEntries(
  await Promise.all(codePaths.map(async (p) => [p, sha(await read(p))])),
);
const baseCommit = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const { buildWardrobeRunJumpSequence } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`
);
const server = await createServer({
  root,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
const records = [];
try {
  const {
    createWardrobeProject,
    selectWardrobeGarment,
    exportWardrobeProject,
    importWardrobeProject,
  } = await server.ssrLoadModule("/src/wardrobe/project.ts");
  const { createWardrobeCompositor, exportWardrobeCharacterPack } =
    await server.ssrLoadModule("/src/wardrobe/compositor.ts");
  const { resolveGameplayMotion, readGameplayMotion } =
    await server.ssrLoadModule("/src/core/gameplay-motion.ts");
  const { readPortableCharacterPackArchive } =
    await server.ssrLoadModule("/src/core/pack.ts");
  const { encodeSourceRgbaPng, decodeSourceRgbaPng } =
    await server.ssrLoadModule("/src/core/baked-source.ts");
  for (const group of catalog.groups.filter(
    (g) =>
      (!values.character || g.character === values.character) &&
      (!values.collection || g.collection === values.collection),
  ))
    for (const preset of group.presets) {
      const id = preset.id,
        folder = resolve(out, id),
        artifacts = resolve(temp, id);
      await mkdir(folder, { recursive: true });
      await mkdir(resolve(artifacts, "frames"), { recursive: true });
      const sourceUrl = `docs/kling-side-workspace/assets/${group.character}.source.zip`;
      const registrationUrl = `artwork/kling-side-expansion/templates/${group.character}.registration.json`;
      const items = group.items.filter((i) =>
        Object.values(preset.selection).includes(i.id),
      );
      const paths = [sourceUrl, registrationUrl, ...items.map((i) => i.url)];
      const inputsSha256 = Object.fromEntries(
        await Promise.all(paths.map(async (p) => [p, sha(await read(p))])),
      );
      const inputSignature = sha(
        JSON.stringify({ preset, inputsSha256, codeSha256 }),
      );
      if (values["reuse-valid"])
        try {
          const old = JSON.parse(
            await readFile(resolve(folder, "report.json"), "utf8"),
          );
          assert.equal(old.inputSignature, inputSignature);
          for (const f of old.frameHashes)
            assert.equal(
              sha(await read(`${old.temporary}/frames/${f.frameId}.png`)),
              f.pngSha256,
            );
          for (const file of [
            old.roundTrip.editableProject,
            old.roundTrip.characterPack,
          ])
            assert.equal(sha(await read(file.file)), file.sha256);
          records.push(old);
          console.log(`${id}: exact evidence reused`);
          continue;
        } catch {
          /* incomplete evidence is recreated */
        }
      const source = await read(sourceUrl),
        registration = await read(registrationUrl),
        banks = await Promise.all(items.map((i) => read(i.url)));
      assert.equal(sha(source), group.sourceSha256);
      assert.equal(sha(registration), group.registrationSha256);
      items.forEach((item, i) =>
        assert.equal(sha(banks[i]), item.sha256, `${item.id}: catalog hash`),
      );
      let project = await createWardrobeProject(source, registration, banks);
      for (const [slot, item] of Object.entries(preset.selection))
        project = selectWardrobeGarment(project, slot, item);
      assert.deepEqual(project.document.selection, preset.selection);
      const motion = resolveGameplayMotion(
        project.archive.manifest,
        project.document.sourceSha256,
        project.archive.config,
      );
      assert(motion);
      assert.equal(motion.characterId, group.character);
      assert.equal(motion.view, "side");
      assert.equal(motion.actions.jump.loop, false);
      const renderer = await createWardrobeCompositor(project);
      try {
        const frameHashes = [],
          aggregate = createHash("sha256");
        const reviewIds =
          group.character === "male" ? [0, 42, 67, 73] : [0, 34, 60, 73];
        for (const f of renderer.sourceManifest.frames) {
          const frame = renderer.renderFrame(f.id),
            png = encodeSourceRgbaPng(frame);
          frameHashes.push({
            frameId: f.id,
            width: frame.width,
            height: frame.height,
            rgbaSha256: sha(frame.pixels),
            pngSha256: sha(png),
          });
          aggregate.update(`${f.id}:`);
          aggregate.update(frame.pixels);
          await writeFile(resolve(artifacts, `frames/${f.id}.png`), png);
          if (reviewIds.includes(f.id))
            await writeFile(resolve(folder, `frame-${f.id}-native.png`), png);
        }
        const saved = await exportWardrobeProject(project);
        await writeFile(resolve(artifacts, "project.wardrobe.zip"), saved);
        let reopened = await importWardrobeProject(saved);
        assert.deepEqual(reopened.document, project.document);
        assert.deepEqual(reopened.source, project.source);
        assert.deepEqual(reopened.registrationBytes, project.registrationBytes);
        let rr = await createWardrobeCompositor(reopened);
        try {
          for (const f of frameHashes)
            assert.equal(
              sha(rr.renderFrame(f.frameId).pixels),
              f.rgbaSha256,
              `${id}: reopened ${f.frameId}`,
            );
        } finally {
          rr.dispose();
          rr = null;
          reopened = null;
        }
        global.gc?.();
        const baked = await exportWardrobeCharacterPack(project, {
          gameplayMotion: motion,
        });
        await writeFile(resolve(artifacts, "export.character.zip"), baked);
        let pack = readPortableCharacterPackArchive(baked);
        assert.deepEqual(pack.manifest.animations, motion.actions);
        assert.deepEqual(
          readGameplayMotion(pack.manifest, pack.config),
          motion,
        );
        assert.deepEqual(pack.manifest.anchor, renderer.manifest.anchor);
        const expected = new Map(frameHashes.map((f) => [f.frameId, f]));
        const seen = new Set();
        const pages = [pack.png, ...(pack.additionalPngs ?? [])];
        for (let pi = 0; pi < pages.length; pi++) {
          let page = decodeSourceRgbaPng(pages[pi]);
          for (const f of pack.manifest.frames.filter(
            (f) => (f.page ?? 0) === pi,
          )) {
            const pixels = new Uint8Array(f.width * f.height * 4);
            for (let y = 0; y < f.height; y++)
              pixels.set(
                page.pixels.subarray(
                  ((f.y + y) * page.width + f.x) * 4,
                  ((f.y + y) * page.width + f.x + f.width) * 4,
                ),
                y * f.width * 4,
              );
            assert.equal(
              sha(pixels),
              expected.get(f.id)?.rgbaSha256,
              `${id}: independent pack ${f.id}`,
            );
            seen.add(f.id);
          }
          page = null;
          global.gc?.();
        }
        assert.equal(seen.size, frameHashes.length);
        pack = null;
        const temporary = `.review-tmp/kling-studio-shoulders/${id}`;
        const record = {
          id,
          name: preset.name,
          character: group.character,
          collection: group.collection,
          baseCommit,
          inputSignature,
          inputsSha256,
          codeSha256,
          selection: preset.selection,
          profileId: motion.id,
          actions: motion.actions,
          anchor: renderer.manifest.anchor,
          runJumpSequence: buildWardrobeRunJumpSequence(motion),
          nativeFrames: frameHashes.length,
          nativeFrameAggregateSha256: aggregate.digest("hex"),
          frameHashes,
          temporary,
          roundTrip: {
            savedProjectAllFramesPixelExact: true,
            sourceAndRegistrationByteExact: true,
            independentPackAllFramesPixelExact: true,
            independentGameplayMetadataExact: true,
            anchorExact: true,
            editableProject: {
              file: `${temporary}/project.wardrobe.zip`,
              bytes: saved.length,
              sha256: sha(saved),
            },
            characterPack: {
              file: `${temporary}/export.character.zip`,
              bytes: baked.length,
              sha256: sha(baked),
            },
          },
          visualAcceptance: "separate-manual-review",
        };
        for (const [p, h] of Object.entries(inputsSha256))
          assert.equal(
            sha(await read(p)),
            h,
            `${p}: changed during acceptance`,
          );
        await json(resolve(folder, "report.json"), record);
        records.push(record);
        console.log(
          `${id}: ${frameHashes.length} native frames, saved/reopened and independent pack exact`,
        );
      } finally {
        renderer.dispose();
        project = null;
        global.gc?.();
      }
    }
  for (const [p, h] of Object.entries(codeSha256))
    assert.equal(sha(await read(p)), h, `${p}: code changed during acceptance`);
  await json(
    resolve(
      out,
      `summary-${values.collection ?? values.character ?? "all"}.json`,
    ),
    {
      format: "gathria-studio32-side-acceptance",
      version: 1,
      producer: "scripts/verify-studio-side-shoulders.mjs",
      baseCommit,
      codeSha256,
      allTechnicalChecksPassed: true,
      cases: records.length,
      nativeFrames: records.reduce((n, r) => n + r.nativeFrames, 0),
      scope:
        "Production compositor, every native frame, self-contained project save/reopen, independent atlas decode, anchors and gameplay metadata. Browser and art review are separate.",
      records: records.map((r) => ({
        id: r.id,
        inputSignature: r.inputSignature,
        report: `${r.id}/report.json`,
        nativeFrames: r.nativeFrames,
      })),
    },
  );
} finally {
  await server.close();
}
