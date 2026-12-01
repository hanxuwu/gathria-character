// Incremental, source-bound standing previews for newly added catalog presets.
// Historical preview rows and files are never replaced by this script.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "src/wardrobe/outfit-previews");
const evidenceArg = process.argv.indexOf("--evidence-dir");
if (evidenceArg >= 0 && !process.argv[evidenceArg + 1])
  throw new Error(
    "--evidence-dir requires a repository-relative output directory",
  );
const evidence = resolve(
  root,
  evidenceArg >= 0
    ? process.argv[evidenceArg + 1]
    : "docs/core-look-release/thumbnails",
);
assert(
  relative(root, evidence).startsWith("docs/"),
  "Thumbnail evidence must remain under the repository docs directory",
);
const indexPath = resolve(output, "index.json");
const catalogPath = resolve(root, "docs/kling-wardrobe/catalog.json");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const localPath = (url) => resolve(root, url.replace(/^\//, ""));
const rel = (path) => relative(root, path).replaceAll("\\", "/");
const json = (path, value) =>
  writeFile(path, JSON.stringify(value, null, 2) + "\n");
const catalogBytes = await readFile(catalogPath);
const catalog = JSON.parse(catalogBytes);
const indexBytes = await readFile(indexPath);
const index = JSON.parse(indexBytes);
const retainedRows = structuredClone(index.previews);
const oldKeys = new Set(
  index.previews.map((row) => `${row.character}:${row.presetId}`),
);
assert.equal(oldKeys.size, index.previews.length, "Duplicate preview key");
const pending = [];
for (const character of catalog.characters) {
  for (const preset of character.presets) {
    if (!Object.values(preset.selection).some(Boolean)) continue;
    if (!oldKeys.has(`${character.key}:${preset.id}`))
      pending.push({ character, preset });
  }
}
if (!pending.length) {
  console.log("All catalog presets already have previews; no files changed.");
  process.exit(0);
}
await mkdir(resolve(evidence, "native"), { recursive: true });
const recipe =
  "Production createWardrobeCompositor.renderFrame at idle frame 0, right, original head; encoded with the same encodeSourceRgbaPng call as Save current PNG. Not a UI download. Browser Canvas downsamples that native PNG to width 176 with proportional height and high-quality smoothing; no crop, repaint, recolor or per-pose recentering.";
const report = {
  format: "gathria-incremental-outfit-previews",
  version: 1,
  producedAt: new Date().toISOString(),
  generator: "scripts/core-look-thumbnails.mjs",
  generatorSha256: sha(await readFile(fileURLToPath(import.meta.url))),
  commitAtCapture: execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).trim(),
  catalogSha256: sha(catalogBytes),
  previousIndexSha256: sha(indexBytes),
  retainedPreviewCount: retainedRows.length,
  recipe,
  codeSha256: Object.fromEntries(
    await Promise.all(
      [
        "src/wardrobe/compositor.ts",
        "src/wardrobe/project.ts",
        "src/core/baked-source.ts",
      ].map(async (path) => [path, sha(await readFile(resolve(root, path)))]),
    ),
  ),
  previews: [],
};
const server = await createServer({ root, server: { middlewareMode: true } });
let browser;
try {
  const { createWardrobeProject, selectWardrobeGarment } =
    await server.ssrLoadModule("/src/wardrobe/project.ts");
  const { createWardrobeCompositor } = await server.ssrLoadModule(
    "/src/wardrobe/compositor.ts",
  );
  const { encodeSourceRgbaPng } = await server.ssrLoadModule(
    "/src/core/baked-source.ts",
  );
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  for (const { character, preset } of pending) {
    assert(/^[a-z0-9-]+$/.test(character.key));
    assert(/^[a-z0-9-]+$/.test(preset.id));
    const ids = new Set(Object.values(preset.selection).filter(Boolean));
    const items = character.items.filter((item) => ids.has(item.id));
    assert.equal(items.length, ids.size, `${preset.id}: missing catalog item`);
    const [source, registration, ...banks] = await Promise.all([
      readFile(localPath(character.sourceUrl)),
      readFile(localPath(character.registrationUrl)),
      ...items.map((item) => readFile(localPath(item.url))),
    ]);
    for (let i = 0; i < items.length; i++) {
      // The runtime only shows a thumbnail when its binding equals the catalog.
      assert.equal(
        sha(banks[i]),
        items[i].sha256,
        `${items[i].id}: catalog must contain the actual garment SHA-256`,
      );
    }
    let project = await createWardrobeProject(source, registration, banks);
    for (const [slot, id] of Object.entries(preset.selection)) {
      if (id) project = selectWardrobeGarment(project, slot, id);
    }
    assert.deepEqual(project.document.selection, preset.selection);
    const renderer = await createWardrobeCompositor(project);
    try {
      const sourceFrame = project.archive.manifest.animations.idle.frames[0];
      const image = renderer.renderFrame(sourceFrame);
      const native = encodeSourceRgbaPng(image);
      const file = `${character.key}-${preset.id}.png`;
      const nativePath = resolve(evidence, "native", file);
      await writeFile(nativePath, native);
      const scaled = await page.evaluate(async (base64) => {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 176;
        canvas.height = Math.round((image.height * 176) / image.width);
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        return {
          png: canvas.toDataURL().split(",")[1],
          width: canvas.width,
          height: canvas.height,
        };
      }, Buffer.from(native).toString("base64"));
      const thumbnail = Buffer.from(scaled.png, "base64");
      await writeFile(resolve(output, file), thumbnail);
      const row = {
        character: character.key,
        presetId: preset.id,
        name: preset.name,
        selection: preset.selection,
        sourceSha256: sha(source),
        registrationSha256: sha(registration),
        items: items.map((item, i) => ({ id: item.id, sha256: sha(banks[i]) })),
        file,
        thumbnailSha256: sha(thumbnail),
        thumbnailBytes: thumbnail.length,
        nativeFile: rel(nativePath),
        nativeSha256: sha(native),
        nativeBytes: native.length,
        sourceFrame,
        width: scaled.width,
        height: scaled.height,
        nativeWidth: image.width,
        nativeHeight: image.height,
        captureMethod: recipe,
      };
      assert.equal(row.sourceSha256, project.document.sourceSha256);
      assert.equal(row.registrationSha256, project.document.registrationSha256);
      report.previews.push(row);
      console.log(character.key, preset.id, sourceFrame, thumbnail.length);
    } finally {
      renderer.dispose();
    }
  }
  // A second capture or catalog edit must not be silently overwritten.
  assert.equal(sha(await readFile(indexPath)), sha(indexBytes));
  assert.equal(sha(await readFile(catalogPath)), sha(catalogBytes));
  index.previews.push(...report.previews);
  assert.deepEqual(index.previews.slice(0, retainedRows.length), retainedRows);
  const reportFile = `capture-${report.catalogSha256.slice(0, 12)}.json`;
  index.incrementalCaptures ??= [];
  index.incrementalCaptures.push({
    report: rel(resolve(evidence, reportFile)),
    catalogSha256: report.catalogSha256,
    count: report.previews.length,
    recipe,
  });
  // Keep original capture metadata intact; incremental row provenance is explicit.
  await json(indexPath, index);
  report.finishedAt = new Date().toISOString();
  report.resultingIndexSha256 = sha(await readFile(indexPath));
  await json(resolve(evidence, reportFile), report);
  console.log(
    `Added ${report.previews.length} previews; retained ${retainedRows.length} existing rows and files.`,
  );
} finally {
  await browser?.close();
  await server.close();
}
