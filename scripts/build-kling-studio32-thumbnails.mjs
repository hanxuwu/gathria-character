// Derive gallery thumbnails from verified production PNGs, preserving old rows.
// The actual UI verifier then downloads and byte-compares every native PNG.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const collection = "docs/kling-studio-32";
const prefix = "studio32-";
const baseCommit = "1fd9f74b1bbe29bcd347ca9fb08a484b213714ec";
const indexPath = "src/wardrobe/outfit-previews/index.json";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const bytes = (path) => readFile(resolve(root, path.replace(/^\//, "")));
const json = async (path) => JSON.parse(await bytes(path));
const reportPath = resolve(root, collection, "thumbnails/report.json");
await mkdir(resolve(root, collection, "thumbnails"), { recursive: true });
await writeFile(
  reportPath,
  JSON.stringify(
    { version: 1, passed: false, startedAt: new Date().toISOString() },
    null,
    2,
  ) + "\n",
);
const catalogBytes = await bytes("docs/kling-wardrobe/catalog.json");
const catalog = JSON.parse(catalogBytes);
const baseline = JSON.parse(
  execFileSync("git", ["show", `${baseCommit}:${indexPath}`], { cwd: root }),
);
const current = await json(indexPath);
assert.deepEqual(
  current.previews.filter((row) => !row.presetId.startsWith(prefix)),
  baseline.previews,
  "Do not rewrite existing thumbnails or their bindings",
);
for (const row of baseline.previews) {
  assert.equal(
    sha(await bytes(`src/wardrobe/outfit-previews/${row.file}`)),
    row.thumbnailSha256,
  );
  assert.equal(sha(await bytes(row.nativeFile)), row.nativeSha256);
}
const additions = [];
const server = await createServer({
  root,
  appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false },
});
const { decodeSourceRgbaPng } = await server.ssrLoadModule(
  "/src/core/baked-source.ts",
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--disable-dev-shm-usage"],
});
try {
  const page = await browser.newPage();
  for (const group of [
    "male-day",
    "male-evening",
    "female-day",
    "female-evening",
  ]) {
    const release = await json(`${collection}/${group}/release.json`);
    assert.equal(release.items.length, 8);
    const entry = catalog.characters.find((c) => c.key === release.character);
    assert(entry);
    const registrationBytes = await bytes(entry.registrationUrl);
    const registration = JSON.parse(registrationBytes);
    for (const item of release.items) {
      const proof = await json(
        `${collection}/acceptance/${group}/${item.id}/report.json`,
      );
      assert.equal(proof.passed, true);
      assert.equal(proof.id, item.id);
      assert.deepEqual(proof.preset, item.preset);
      assert.equal(proof.sourceSha256, registration.sourceSha256);
      assert.equal(proof.registrationSha256, sha(registrationBytes));
      for (const record of [proof.inputsSha256, proof.codeSha256]) {
        assert(record && Object.keys(record).length > 0);
        for (const [path, expected] of Object.entries(record)) {
          assert.equal(
            sha(await bytes(path)),
            expected,
            `Stale acceptance evidence: ${path}`,
          );
        }
      }
      const acceptedInputs = new Map();
      for (const [path, hash] of Object.entries(proof.inputsSha256)) {
        const normalized = path.replace(/^\//, "");
        if (acceptedInputs.has(normalized))
          assert.equal(acceptedInputs.get(normalized), hash);
        acceptedInputs.set(normalized, hash);
      }
      assert.equal(
        acceptedInputs.get(entry.sourceUrl.replace(/^\//, "")),
        registration.sourceSha256,
      );
      assert.equal(
        acceptedInputs.get(entry.registrationUrl.replace(/^\//, "")),
        sha(registrationBytes),
      );
      const native = proof.nativeThumbnail;
      assert.equal(native.frameId, 0);
      assert.equal(native.stage, "clothes-only");
      assert.equal(native.presetId, item.preset.id);
      const nativeBytes = await bytes(native.file);
      assert.equal(sha(nativeBytes), native.sha256);
      const frameZero = proof.clothesOnly.frameHashes.find(
        (row) => row.frameId === 0,
      );
      assert(frameZero);
      assert.equal(
        sha(decodeSourceRgbaPng(nativeBytes).pixels),
        frameZero.rgbaSha256,
      );
      const preset = entry.presets.find((p) => p.id === item.preset.id);
      assert.deepEqual(preset, item.preset);
      const result = await page.evaluate(async (base64) => {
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
          nativeWidth: image.width,
          nativeHeight: image.height,
        };
      }, nativeBytes.toString("base64"));
      assert.equal(result.nativeWidth, native.width);
      assert.equal(result.nativeHeight, native.height);
      const thumbnail = Buffer.from(result.png, "base64");
      const file = `${entry.key}-${preset.id}.png`;
      await writeFile(
        resolve(root, "src/wardrobe/outfit-previews", file),
        thumbnail,
      );
      const ids = new Set(Object.values(preset.selection).filter(Boolean));
      const items = entry.items.filter((item) => ids.has(item.id));
      assert.equal(items.length, ids.size);
      const publishedGarment = items.find((garment) => garment.id === item.id);
      assert(publishedGarment);
      assert.equal(publishedGarment.url.replace(/^\//, ""), item.file);
      assert.equal(publishedGarment.sha256, item.sha256);
      for (const garment of items) {
        assert.equal(sha(await bytes(garment.url)), garment.sha256);
        assert.equal(
          acceptedInputs.get(garment.url.replace(/^\//, "")),
          garment.sha256,
          `Selected garment is not bound to the accepted rendering: ${garment.id}`,
        );
      }
      additions.push({
        character: entry.key,
        presetId: preset.id,
        name: preset.name,
        selection: preset.selection,
        sourceSha256: registration.sourceSha256,
        registrationSha256: sha(registrationBytes),
        items: items.map(({ id, sha256 }) => ({ id, sha256 })),
        file,
        thumbnailSha256: sha(thumbnail),
        thumbnailBytes: thumbnail.length,
        nativeFile: native.file,
        nativeSha256: sha(nativeBytes),
        nativeBytes: nativeBytes.length,
        sourceFrame: 0,
        width: result.width,
        height: result.height,
        nativeWidth: result.nativeWidth,
        nativeHeight: result.nativeHeight,
      });
    }
  }
  assert.equal(additions.length, 32);
  const previews = [...baseline.previews, ...additions];
  assert.equal(
    new Set(previews.map((p) => `${p.character}/${p.presetId}`)).size,
    previews.length,
  );
  assert.equal(
    previews.length,
    catalog.characters.reduce(
      (n, c) =>
        n +
        c.presets.filter((p) => Object.values(p.selection).some(Boolean))
          .length,
      0,
    ),
  );
  assert.equal(
    sha(await bytes("docs/kling-wardrobe/catalog.json")),
    sha(catalogBytes),
  );
  const producedAt = new Date().toISOString();
  const report = {
    version: 1,
    passed: true,
    producedAt,
    baseCommit,
    previousPreviews: baseline.previews.length,
    previousRowsAndFilesExact: true,
    additions: additions.length,
    total: previews.length,
    catalogSha256: sha(catalogBytes),
    recipe:
      "Verified production clothes-only idle frame 0 PNG; Chrome Canvas smooth scale to width 176, unchanged transparency, no crop or repaint. Actual workbench downloads are independently compared in ui/report.json.",
    previews: additions,
  };
  await mkdir(resolve(root, collection, "thumbnails"), { recursive: true });
  await writeFile(
    resolve(root, indexPath),
    JSON.stringify(
      {
        ...baseline,
        producedAt,
        finishedAt: producedAt,
        commitAtCapture: baseCommit,
        catalogSha256: report.catalogSha256,
        recipe: report.recipe,
        previews,
      },
      null,
      2,
    ) + "\n",
  );
  // Publish success only after both the thumbnails and their runtime index exist.
  await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
  console.log(
    JSON.stringify({
      added: additions.length,
      total: previews.length,
      oldRowsExact: true,
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
