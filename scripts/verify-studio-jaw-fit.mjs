#!/usr/bin/env node
// Fresh production renders and lossless export checks. Defaults to V5/V6.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const { values } = parseArgs({
  options: {
    revision: { type: "string", default: "v6" },
    collection: { type: "string" },
    look: { type: "string" },
    shard: { type: "string" },
    merge: { type: "boolean", default: false },
    "allowed-changed-frames": {
      type: "string",
    },
  },
});
assert(["v6", "v7"].includes(values.revision), "Use --revision v6 or v7");
const detail = values.revision === "v7";
const editions = detail ? ["v6", "v7"] : ["v5", "v6"];
const directories = detail
  ? ["kling-studio-jaw-fit", "kling-studio-detail-fit"]
  : ["kling-studio-seam-finish", "kling-studio-jaw-fit"];
const releasePath = detail ? `docs/${directories[1]}/release.json` : null;
assert(
  !detail || values["allowed-changed-frames"] === undefined,
  "V7 scope comes from its per-style release rows",
);
const shard = values.shard?.split("/").map(Number);
if (shard)
  assert(
    shard.length === 2 &&
      shard.every(Number.isSafeInteger) &&
      shard[1] > 0 &&
      shard[0] >= 0 &&
      shard[0] < shard[1],
    "Use zero-based --shard INDEX/COUNT",
  );
assert(
  !values.merge || (!values.look && !values.collection && !shard),
  "Merge checks all sixteen looks",
);
let allowed = detail
  ? null
  : new Set(
      (
        values["allowed-changed-frames"] ??
        "68,70,80,81,82,83,84,85,86,87,102,103"
      )
        .split(",")
        .map((id) => {
          assert(
            /^\d+$/.test(id),
            "Allowed frame IDs must be comma-separated integers",
          );
          const frame = Number(id);
          assert(frame >= 0 && frame < 107);
          return frame;
        }),
    );
const output = resolve(root, `.review-tmp/${directories[1]}`);
const catalogPaths = directories.map(
  (directory) => `docs/${directory}/catalog.json`,
);
const read = async (path) =>
  new Uint8Array(await readFile(resolve(root, path.replace(/^\//, ""))));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const json = (path, value) =>
  writeFile(path, JSON.stringify(value, null, 2) + "\n");
const catalogs = await Promise.all(
  catalogPaths.map(async (path) =>
    JSON.parse(new TextDecoder().decode(await read(path))),
  ),
);
const release = detail
  ? JSON.parse(new TextDecoder().decode(await read(releasePath)))
  : null;
const releaseScopes = new Map();
if (release) {
  assert.equal(release.items.length, 16);
  for (const item of release.items) {
    assert(!releaseScopes.has(item.id), `Duplicate release item ${item.id}`);
    const frames = item.frames.map((frame) => frame.frameId);
    assert.equal(new Set(frames).size, frames.length, item.id);
    assert(
      frames.every((id) => Number.isSafeInteger(id) && id >= 0 && id < 107),
    );
    releaseScopes.set(item.id, new Set(frames.sort((a, b) => a - b)));
  }
  allowed = new Set(
    [...releaseScopes.values()]
      .flatMap((frames) => [...frames])
      .sort((a, b) => a - b),
  );
  for (const [path, digest] of Object.entries(release.inputsSha256))
    assert.equal(sha(await read(path)), digest, `Release input ${path}`);
}
const maleGroups = (catalog) =>
  catalog.groups.filter((group) => group.character === "male");
assert.equal(
  maleGroups(catalogs[1]).flatMap((group) => group.presets).length,
  16,
);
assert.deepEqual(
  maleGroups(catalogs[1])
    .map((group) => group.collection)
    .sort(),
  maleGroups(catalogs[0])
    .map((group) => group.collection)
    .sort(),
);
assert.equal(
  new Set(
    maleGroups(catalogs[1]).flatMap((group) =>
      group.presets.map((preset) => preset.id),
    ),
  ).size,
  16,
);
const bundle = await build({
  stdin: {
    contents: [
      "wardrobe/project",
      "wardrobe/compositor",
      "core/pack",
      "core/baked-source",
      "core/gameplay-motion",
    ]
      .map((name) => `export * from "./src/${name}.ts";`)
      .join("\n"),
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
    "scripts/verify-studio-jaw-fit.mjs",
    ...catalogPaths,
    ...(release ? [releasePath, ...Object.keys(release.inputsSha256)] : []),
    ...Object.keys(bundle.metafile.inputs).filter((path) => path !== "<stdin>"),
  ]),
].sort();
const codeSha256 = Object.fromEntries(
  await Promise.all(
    codePaths.map(async (path) => [path, sha(await read(path))]),
  ),
);
const baseCommit = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const runtime = {
  engine: "esbuild-node",
  node: process.version,
  bundleSha256: sha(bundle.outputFiles[0].contents),
};
const allCases = maleGroups(catalogs[1]).flatMap((group) =>
  group.presets.map((preset) => ({ group, preset })),
);
const selectedCases = allCases
  .filter(
    ({ group, preset }) =>
      (!values.collection || values.collection === group.collection) &&
      (!values.look || values.look === preset.id),
  )
  .filter((_, index) => !shard || index % shard[1] === shard[0]);
const selectedIds = new Set(selectedCases.map(({ preset }) => preset.id));
assert(selectedIds.size > 0, `No matching ${editions[1]} looks`);
const representatives = new Set(
  detail
    ? []
    : [
        "studio32-chalk-sailor",
        "studio32-cocoa-leather",
        "studio32-celestial-chart",
      ],
);
const reports = [];
await mkdir(output, { recursive: true });

function differences(before, after) {
  assert.equal(before.width, after.width);
  assert.equal(before.height, after.height);
  assert.equal(before.pixels.length, after.pixels.length);
  let changedPixels = 0,
    alphaChangedPixels = 0,
    x0 = after.width,
    y0 = after.height,
    x1 = -1,
    y1 = -1;
  for (let pixel = 0; pixel < after.width * after.height; pixel++) {
    const at = pixel * 4;
    if (before.pixels[at + 3] !== after.pixels[at + 3]) alphaChangedPixels++;
    if (
      before.pixels[at] !== after.pixels[at] ||
      before.pixels[at + 1] !== after.pixels[at + 1] ||
      before.pixels[at + 2] !== after.pixels[at + 2] ||
      before.pixels[at + 3] !== after.pixels[at + 3]
    ) {
      changedPixels++;
      const x = pixel % after.width,
        y = Math.floor(pixel / after.width);
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  return {
    changedPixels,
    alphaChangedPixels,
    changedBounds:
      x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 },
  };
}
function crop(image, box, scale = 2) {
  const width = box.width * scale,
    height = box.height * scale,
    pixels = new Uint8Array(width * height * 4);
  if (scale === 1) {
    assert(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + width <= image.width &&
        box.y + height <= image.height,
    );
    for (let y = 0; y < height; y++) {
      const offset = ((box.y + y) * image.width + box.x) * 4;
      pixels.set(
        image.pixels.subarray(offset, offset + width * 4),
        y * width * 4,
      );
    }
    return { width, height, pixels, colorChunks: image.colorChunks };
  }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sx = box.x + Math.floor(x / scale),
        sy = box.y + Math.floor(y / scale);
      if (sx < 0 || sy < 0 || sx >= image.width || sy >= image.height) continue;
      pixels.set(
        image.pixels.subarray(
          (sy * image.width + sx) * 4,
          (sy * image.width + sx) * 4 + 4,
        ),
        (y * width + x) * 4,
      );
    }
  return { width, height, pixels, colorChunks: image.colorChunks };
}
function joined(rows) {
  const width = rows[0][0].width * 2,
    height = rows.reduce((n, pair) => n + pair[0].height, 0),
    pixels = new Uint8Array(width * height * 4);
  let top = 0;
  for (const pair of rows) {
    assert.equal(pair[0].width, pair[1].width);
    assert.equal(pair[0].height, pair[1].height);
    for (let col = 0; col < 2; col++)
      for (let y = 0; y < pair[col].height; y++)
        pixels.set(
          pair[col].pixels.subarray(
            y * pair[col].width * 4,
            (y + 1) * pair[col].width * 4,
          ),
          ((top + y) * width + col * pair[col].width) * 4,
        );
    top += pair[0].height;
  }
  return { width, height, pixels, colorChunks: rows[0][0].colorChunks };
}
{
  const projectApi = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`
  );
  const {
    createWardrobeCompositor,
    exportWardrobeCharacterPack,
    resolveGameplayMotion,
    readGameplayMotion,
    readPortableCharacterPackArchive,
    encodeSourceRgbaPng,
    decodeSourceRgbaPng,
  } = projectApi;
  async function compact(report) {
    const path = resolve(output, report.id, "report.json");
    return {
      id: report.id,
      changedFrameIds: report.changedFrameIds,
      changedFrames: report.changedFrameIds.length,
      unchangedFrames: report.unchangedFrames,
      changedPixels: report.frameHashes.reduce(
        (total, frame) => total + frame.changedPixels,
        0,
      ),
      nativeFrames: 107,
      beforeGarment: report.comparison.beforeGarment,
      afterGarment: report.comparison.afterGarment,
      beforeAggregateSha256: report.beforeAggregateSha256,
      afterAggregateSha256: report.afterAggregateSha256,
      renderedFrameHashesSha256: report.renderedFrameHashesSha256,
      elapsedMs: report.elapsedMs,
      report: relative(root, path),
      reportSha256: sha(await readFile(path)),
    };
  }
  for (const group of maleGroups(catalogs[1]).filter(
    (group) => !values.collection || values.collection === group.collection,
  )) {
    const oldGroup = maleGroups(catalogs[0]).find(
      (previous) => previous.collection === group.collection,
    );
    assert(oldGroup);
    assert.equal(group.sourceSha256, oldGroup.sourceSha256);
    assert.equal(group.registrationSha256, oldGroup.registrationSha256);
    assert.deepEqual(
      group.items.filter((item) => item.slot !== "top"),
      oldGroup.items.filter((item) => item.slot !== "top"),
    );
    assert.deepEqual(
      group.presets.map((preset) => preset.id).sort(),
      oldGroup.presets.map((preset) => preset.id).sort(),
    );
    for (const preset of group.presets) {
      if (!selectedIds.has(preset.id)) continue;
      const beforePreset = oldGroup.presets.find(
        (previous) => previous.id === preset.id,
      );
      assert(beforePreset);
      assert(preset.selection.top.endsWith(`-${editions[1]}`));
      assert.equal(
        preset.selection.top.replace(
          new RegExp(`-${editions[1]}$`),
          `-${editions[0]}`,
        ),
        beforePreset.selection.top,
      );
      assert.deepEqual(
        { ...preset.selection, top: null },
        { ...beforePreset.selection, top: null },
      );
      const lookAllowed = release
        ? releaseScopes.get(preset.selection.top)
        : allowed;
      if (release) {
        assert(lookAllowed, `${preset.id}: missing release scope`);
        const item = release.items.find(
          (item) => item.id === preset.selection.top,
        );
        assert.equal(item.previousId, beforePreset.selection.top);
        const catalogItem = group.items.find(
          (candidate) => candidate.id === preset.selection.top,
        );
        assert(catalogItem);
        for (const key of ["id", "slot", "url", "sha256", "bytes"])
          assert.equal(
            item[key],
            catalogItem[key],
            `${preset.id}: release ${key}`,
          );
      }
      if (values.merge) {
        const path = resolve(output, preset.id, "report.json");
        const report = JSON.parse(await readFile(path, "utf8"));
        assert.equal(report.id, preset.id);
        assert.deepEqual(report.codeSha256, codeSha256);
        assert.deepEqual(report.runtime, runtime);
        assert.deepEqual(
          report.allowedChangedFrames,
          lookAllowed ? [...lookAllowed] : null,
        );
        assert.equal(report.nativeFrames, 107);
        assert.equal(report.frameHashes.length, 107);
        assert.equal(
          sha(JSON.stringify(report.frameHashes)),
          report.renderedFrameHashesSha256,
        );
        for (const key of [
          "pngDecodedRgbaExact",
          "savedProjectAllFramesPixelExact",
          "sourceRegistrationAndEmbeddedGarmentsByteExact",
          "deterministicResaveExact",
          "independentPackAllFramesPixelExact",
          "independentGameplayAndGeometryExact",
          "independentFacingAndSourceIdentityExact",
        ])
          assert.equal(report.roundTrip[key], true);
        assert.deepEqual(report.comparison.afterSelection, preset.selection);
        for (const [path, digest] of Object.entries(report.inputsSha256))
          assert.equal(
            sha(await read(path)),
            digest,
            `${preset.id}: stale input ${path}`,
          );
        for (const frame of report.frameHashes) {
          assert.equal(
            sha(
              await read(
                `${report.comparison.afterFrameDirectory}/${frame.frameId}.png`,
              ),
            ),
            frame.pngSha256,
          );
          assert.equal(
            sha(
              await read(
                `${report.comparison.beforeFrameDirectory}/${frame.frameId}.png`,
              ),
            ),
            frame.beforePngSha256,
          );
        }
        for (const file of [
          report.roundTrip.editableProject,
          report.roundTrip.characterPack,
          ...report.visualComparison.artifacts,
        ])
          assert.equal(sha(await read(file.file)), file.sha256);
        reports.push(await compact(report));
        continue;
      }
      const started = performance.now();
      const folder = resolve(output, preset.id),
        beforeDirectory = resolve(folder, "before-frames"),
        afterDirectory = resolve(folder, "frames");
      await Promise.all([
        mkdir(beforeDirectory, { recursive: true }),
        mkdir(afterDirectory, { recursive: true }),
      ]);
      const selected = (g, p) =>
        g.items.filter((item) => Object.values(p.selection).includes(item.id));
      const beforeItems = selected(oldGroup, beforePreset),
        afterItems = selected(group, preset);
      for (const item of afterItems.filter(
        (item) => item.id !== preset.selection.top,
      ))
        assert.deepEqual(
          beforeItems.find((before) => before.id === item.id),
          item,
        );
      const sourcePath = "docs/kling-side-workspace/assets/male.source.zip",
        registrationPath =
          "artwork/kling-side-expansion/templates/male.registration.json";
      const inputPaths = [
        ...new Set([
          sourcePath,
          registrationPath,
          ...beforeItems.map((item) => item.url),
          ...afterItems.map((item) => item.url),
        ]),
      ];
      const inputs = new Map(
        await Promise.all(
          inputPaths.map(async (path) => [path, await read(path)]),
        ),
      );
      const inputsSha256 = Object.fromEntries(
        [...inputs].map(([path, bytes]) => [path, sha(bytes)]),
      );
      assert.equal(inputsSha256[sourcePath], group.sourceSha256);
      assert.equal(inputsSha256[registrationPath], group.registrationSha256);
      for (const item of [...beforeItems, ...afterItems])
        assert.equal(inputsSha256[item.url], item.sha256, item.id);
      async function make(items, selection) {
        let project = await projectApi.createWardrobeProject(
          inputs.get(sourcePath),
          inputs.get(registrationPath),
          items.map((item) => inputs.get(item.url)),
        );
        for (const [slot, id] of Object.entries(selection))
          project = projectApi.selectWardrobeGarment(project, slot, id);
        assert.deepEqual(project.document.selection, selection);
        assert.equal(project.appearanceBank, undefined);
        return project;
      }
      let project = await make(afterItems, preset.selection),
        beforeProject = await make(beforeItems, beforePreset.selection);
      let renderer = await createWardrobeCompositor(project),
        beforeRenderer = await createWardrobeCompositor(beforeProject);
      try {
        assert.deepEqual(renderer.manifest, beforeRenderer.manifest);
        const native = renderer.sourceManifest.frames;
        assert.equal(native.length, 107);
        assert.equal(new Set(native.map((frame) => frame.id)).size, 107);
        const motion = resolveGameplayMotion(
          project.archive.manifest,
          project.document.sourceSha256,
          project.archive.config,
        );
        const beforeMotion = resolveGameplayMotion(
          beforeProject.archive.manifest,
          beforeProject.document.sourceSha256,
          beforeProject.archive.config,
        );
        assert(motion);
        assert.deepEqual(motion, beforeMotion);
        assert.equal(motion.actions.jump.loop, false);
        const frameHashes = [],
          jawRows = [],
          cropRecords = [],
          visualArtifacts = [];
        async function visualPng(name, image) {
          const path = resolve(folder, name),
            bytes = encodeSourceRgbaPng(image);
          await writeFile(path, bytes);
          visualArtifacts.push({
            file: relative(root, path),
            sha256: sha(bytes),
            width: image.width,
            height: image.height,
          });
        }
        const beforeAggregate = createHash("sha256"),
          afterAggregate = createHash("sha256");
        for (const frame of native) {
          const before = beforeRenderer.renderFrame(frame.id),
            after = renderer.renderFrame(frame.id),
            stats = differences(before, after);
          if (stats.changedPixels && lookAllowed)
            assert(
              lookAllowed.has(frame.id),
              `${preset.id}: changed frame ${frame.id} outside allowed set`,
            );
          const afterPng = encodeSourceRgbaPng(after);
          // Compare every raw pixel above, but do not recompress identical baseline.
          const beforePng = stats.changedPixels
            ? encodeSourceRgbaPng(before)
            : afterPng;
          await Promise.all([
            writeFile(resolve(beforeDirectory, `${frame.id}.png`), beforePng),
            writeFile(resolve(afterDirectory, `${frame.id}.png`), afterPng),
          ]);
          beforeAggregate.update(`${frame.id}:`).update(before.pixels);
          afterAggregate.update(`${frame.id}:`).update(after.pixels);
          frameHashes.push({
            frameId: frame.id,
            width: after.width,
            height: after.height,
            beforeRgbaSha256: sha(before.pixels),
            rgbaSha256: sha(after.pixels),
            beforePngSha256: sha(beforePng),
            pngSha256: sha(afterPng),
            ...stats,
          });
          if (
            representatives.has(preset.id) &&
            ((frame.id >= 80 && frame.id <= 87) ||
              frame.id === 102 ||
              frame.id === 103)
          ) {
            const points = project.registration.frames.find(
              (row) => row.frameId === frame.id,
            ).points;
            const box = {
              x: Math.round(points.neck.x) - 55,
              y: Math.round(points.neck.y) - 60,
              width: 120,
              height: 100,
            };
            jawRows.push([crop(before, box), crop(after, box)]);
            cropRecords.push({
              frameId: frame.id,
              region: "jaw",
              box,
              scale: 2,
            });
            if (frame.id === 80) {
              const arms = [
                points.nearElbow,
                points.nearWrist,
                points.farElbow,
                points.farWrist,
              ];
              const xs = arms.map((point) => point.x),
                ys = arms.map((point) => point.y);
              const armBox = {
                x: Math.floor(Math.min(...xs)) - 24,
                y: Math.floor(Math.min(...ys)) - 24,
                width:
                  Math.ceil(Math.max(...xs)) - Math.floor(Math.min(...xs)) + 48,
                height:
                  Math.ceil(Math.max(...ys)) - Math.floor(Math.min(...ys)) + 48,
              };
              const pair = joined([
                [crop(before, armBox), crop(after, armBox)],
              ]);
              await visualPng("forearms-80-v5-left-v6-right.png", pair);
              cropRecords.push({
                frameId: 80,
                region: "forearms",
                box: armBox,
                scale: 2,
              });
            }
          }
        }
        const changedFrameIds = frameHashes
          .filter((frame) => frame.changedPixels)
          .map((frame) => frame.frameId);
        assert(
          changedFrameIds.length > 0,
          `${preset.id}: ${editions[1]} must have an actual rendered correction`,
        );
        const pngReviewIds = detail
          ? [...lookAllowed, ...changedFrameIds, 98]
          : changedFrameIds;
        const pngDecodedFrameIds = [
          ...new Set(pngReviewIds.flatMap((id) => [id - 1, id, id + 1])),
        ]
          .filter((id) => native.some((frame) => frame.id === id))
          .sort((a, b) => a - b);
        for (const id of pngDecodedFrameIds) {
          const decoded = decodeSourceRgbaPng(
            new Uint8Array(
              await readFile(resolve(afterDirectory, `${id}.png`)),
            ),
          );
          const expected = frameHashes.find((frame) => frame.frameId === id);
          assert.deepEqual(
            [decoded.width, decoded.height],
            [expected.width, expected.height],
          );
          assert.equal(
            sha(decoded.pixels),
            expected.rgbaSha256,
            `${preset.id}: PNG roundtrip ${id}`,
          );
        }
        if (jawRows.length)
          await visualPng(
            "jaw-80-87-102-103-v5-left-v6-right.png",
            joined(jawRows),
          );
        beforeRenderer.dispose();
        beforeRenderer = null;
        beforeProject = null;
        const saved = await projectApi.exportWardrobeProject(project);
        await writeFile(resolve(folder, "project.wardrobe.zip"), saved);
        let reopened = await projectApi.importWardrobeProject(saved);
        assert.deepEqual(reopened.document, project.document);
        assert.deepEqual(reopened.source, project.source);
        assert.deepEqual(reopened.registrationBytes, project.registrationBytes);
        assert.equal(reopened.items.length, project.items.length);
        for (const item of project.items)
          assert.deepEqual(
            reopened.items.find((copy) => copy.manifest.id === item.manifest.id)
              ?.bytes,
            item.bytes,
          );
        assert.deepEqual(
          await projectApi.exportWardrobeProject(reopened),
          saved,
        );
        let reopenedRenderer = await createWardrobeCompositor(reopened);
        try {
          for (const frame of frameHashes)
            assert.equal(
              sha(reopenedRenderer.renderFrame(frame.frameId).pixels),
              frame.rgbaSha256,
              `${preset.id}: reopened ${frame.frameId}`,
            );
        } finally {
          reopenedRenderer.dispose();
          reopenedRenderer = null;
          reopened = null;
        }
        const baked = await exportWardrobeCharacterPack(project, {
          gameplayMotion: motion,
        });
        await writeFile(resolve(folder, "export.character.zip"), baked);
        let pack = readPortableCharacterPackArchive(baked);
        assert.deepEqual(pack.manifest.animations, motion.actions);
        assert.deepEqual(
          readGameplayMotion(pack.manifest, pack.config),
          motion,
        );
        for (const key of ["anchor", "frames", "scale", "facing"])
          assert.deepEqual(pack.manifest[key], renderer.manifest[key]);
        assert.equal(
          pack.config.characterId,
          project.archive.config.characterId,
        );
        assert.deepEqual(pack.config.source, project.archive.config.source);
        assert.deepEqual(
          pack.config.derivation.frames,
          project.archive.config.derivation.frames,
        );
        const expected = new Map(
            frameHashes.map((frame) => [frame.frameId, frame]),
          ),
          seen = new Set();
        const pages = [pack.png, ...(pack.additionalPngs ?? [])];
        for (let pageId = 0; pageId < pages.length; pageId++) {
          const page = decodeSourceRgbaPng(pages[pageId]);
          for (const frame of pack.manifest.frames.filter(
            (frame) => (frame.page ?? 0) === pageId,
          )) {
            const decoded = crop(
              page,
              {
                x: frame.x,
                y: frame.y,
                width: frame.width,
                height: frame.height,
              },
              1,
            );
            assert.equal(
              sha(decoded.pixels),
              expected.get(frame.id)?.rgbaSha256,
              `${preset.id}: independent pack ${frame.id}`,
            );
            seen.add(frame.id);
          }
        }
        assert.equal(seen.size, 107);
        pack = null;
        for (const [path, digest] of Object.entries(inputsSha256))
          assert.equal(
            sha(await read(path)),
            digest,
            `${path}: changed during verification`,
          );
        const report = {
          format: `gathria-studio-${detail ? "detail" : "jaw"}-fit-runtime`,
          version: 1,
          id: preset.id,
          collection: group.collection,
          baseCommit,
          codeSha256,
          runtime,
          elapsedMs: performance.now() - started,
          inputsSha256,
          comparison: {
            beforeGarment: beforeItems.find(
              (item) => item.id === beforePreset.selection.top,
            ),
            afterGarment: afterItems.find(
              (item) => item.id === preset.selection.top,
            ),
            beforeSelection: beforePreset.selection,
            afterSelection: preset.selection,
            beforeFrameDirectory: relative(root, beforeDirectory),
            afterFrameDirectory: relative(root, afterDirectory),
            sourceAndRegistrationExact: true,
            otherGarmentsExact: true,
            anchorAndManifestExact: true,
            originalHairAndFace: true,
          },
          nativeFrames: 107,
          changedFrameIds,
          unchangedFrames: 107 - changedFrameIds.length,
          allowedChangedFrames: lookAllowed ? [...lookAllowed] : null,
          actions: motion.actions,
          sourceActions: renderer.sourceManifest.animations,
          anchor: renderer.manifest.anchor,
          frameHashes,
          renderedFrameHashesSha256: sha(JSON.stringify(frameHashes)),
          beforeAggregateSha256: beforeAggregate.digest("hex"),
          afterAggregateSha256: afterAggregate.digest("hex"),
          roundTrip: {
            pngDecodedRgbaExact: true,
            pngDecodedFrameIds,
            pngAllNativeFramesWritten: true,
            savedProjectAllFramesPixelExact: true,
            sourceRegistrationAndEmbeddedGarmentsByteExact: true,
            deterministicResaveExact: true,
            independentPackAllFramesPixelExact: true,
            independentGameplayAndGeometryExact: true,
            independentFacingAndSourceIdentityExact: true,
            editableProject: {
              file: relative(root, resolve(folder, "project.wardrobe.zip")),
              sha256: sha(saved),
              bytes: saved.length,
            },
            characterPack: {
              file: relative(root, resolve(folder, "export.character.zip")),
              sha256: sha(baked),
              bytes: baked.length,
            },
          },
          visualComparison: {
            columns: editions.map((edition) => edition.toUpperCase()),
            jawRows: jawRows.length
              ? [80, 81, 82, 83, 84, 85, 86, 87, 102, 103]
              : [],
            crops: cropRecords,
            artifacts: visualArtifacts,
            note: "Integer 2x crops of actual production RGBA. No repainting, interpolation, or visual acceptance inferred.",
          },
          visualAcceptance: "separate-manual-review",
        };
        await json(resolve(folder, "report.json"), report);
        reports.push(await compact(report));
        console.log(
          `${preset.id}: 107 ${editions.join("/").toUpperCase()} PNGs, editable reopens, independent pack exact; ${changedFrameIds.length} changed frames`,
        );
      } finally {
        beforeRenderer?.dispose();
        renderer.dispose();
        project = null;
        beforeProject = null;
        global.gc?.();
      }
    }
  }
  const expectedCases = selectedIds.size;
  assert(expectedCases > 0);
  assert.equal(reports.length, expectedCases);
  for (const [path, digest] of Object.entries(codeSha256))
    assert.equal(
      sha(await read(path)),
      digest,
      `${path}: code changed during verification`,
    );
  const summary = {
    format: `gathria-studio-${detail ? "detail" : "jaw"}-fit-runtime-summary`,
    version: 1,
    producer: "scripts/verify-studio-jaw-fit.mjs",
    baseCommit,
    codeSha256,
    runtime,
    allTechnicalChecksPassed: true,
    allowedChangedFrames: allowed ? [...allowed] : null,
    cases: reports.length,
    nativeFrames: reports.length * 107,
    freshlyReconstructedBaselineFrames: reports.length * 107,
    scope: `Fresh ${editions.join("/").toUpperCase()} production compositor, PNG decode, editable project save/reopen and independent atlas decode. Browser and visual review are separate.`,
    reports,
  };
  await json(
    resolve(
      output,
      `summary-${shard ? `shard-${shard[0]}-of-${shard[1]}` : (values.look ?? values.collection ?? "all")}.json`,
    ),
    summary,
  );
  console.log(
    JSON.stringify({
      passed: true,
      cases: reports.length,
      nativeFrames: summary.nativeFrames,
    }),
  );
}
