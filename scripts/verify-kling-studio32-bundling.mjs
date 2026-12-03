/** Check real asset globs and, optionally, the final built archive bytes. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { globSync } from "tinyglobby";

const root = fileURLToPath(new URL("../", import.meta.url));
const { values } = parseArgs({
  options: { dist: { type: "boolean" }, output: { type: "string" } },
});
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const bytes = (path) => readFile(resolve(root, path.replace(/^\//, "")));
const save = async (value) => {
  if (!values.output) return;
  const path = resolve(root, values.output);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2) + "\n");
};
await save({ version: 1, passed: false });
const modulePath = "src/wardrobe/catalog-assets.ts";
const moduleBytes = await bytes(modulePath);
const match = moduleBytes
  .toString("utf8")
  .match(/const bundled = import\.meta\.glob<string>\(\s*(\[[\s\S]*?\]),/);
assert(match, "Cannot locate the actual wardrobe import.meta.glob patterns");
const patterns = [...match[1].matchAll(/"([^"\n]+)"/g)].map((m) => m[1]);
const bundled = new Set(
  globSync(patterns, {
    cwd: resolve(root, "src/wardrobe"),
    expandDirectories: false,
    absolute: true,
  }),
);
const rejected =
  "docs/kling-studio-32/assets/female-day/studio32-city-houndstooth-v1.zip";
const accepted =
  "docs/kling-studio-32/assets/female-day/city-v2/studio32-city-houndstooth-v1.zip";
assert(!bundled.has(resolve(root, rejected)));
assert(bundled.has(resolve(root, accepted)));
const catalogPath = "docs/kling-wardrobe/catalog.json";
const catalogBytes = await bytes(catalogPath);
const catalog = JSON.parse(catalogBytes);
const items = catalog.characters.flatMap((character) => character.items);
for (const item of items)
  assert(
    bundled.has(resolve(root, item.url.replace(/^\//, ""))),
    `Registered garment URL is not bundled: ${item.url}`,
  );
const newItems = items.filter((item) => item.id.startsWith("studio32-"));
const rejectedBytes = await bytes(rejected);
const acceptedBytes = await bytes(accepted);
const rejectedSha = sha(rejectedBytes);
const acceptedSha = sha(acceptedBytes);
assert.notEqual(rejectedSha, acceptedSha);
const report = {
  format: "gathria-studio32-bundling-check",
  version: 1,
  passed: false,
  stage: values.dist ? "production-build" : "static-glob",
  runtimeModule: { file: modulePath, sha256: sha(moduleBytes) },
  catalog: { file: catalogPath, sha256: sha(catalogBytes) },
  registeredOriginalViewGarments: items.length,
  registeredStudioGarments: newItems.length,
  allRegisteredGarmentUrlsMatchActualGlobs: true,
  acceptedCity: { file: accepted, sha256: acceptedSha, includedByGlob: true },
  rejectedCity: {
    file: rejected,
    sha256: rejectedSha,
    excludedByGlob: true,
    retainedOnlyForBeforeEvidence: true,
  },
};
if (values.dist) {
  assert.equal(newItems.length, 32, "Publish the final 32 before build checks");
  assert.equal(items.length, 142);
  const city = newItems.find(
    (item) => item.id === "studio32-city-houndstooth-v1",
  );
  assert.equal(city.url, "/" + accepted);
  assert.equal(city.sha256, acceptedSha);
  assert(!items.some((item) => item.url === "/" + rejected));
  const built = new Map();
  for (const file of globSync("dist/**/*.zip", { cwd: root })) {
    const digest = sha(await bytes(file));
    if (!built.has(digest)) built.set(digest, []);
    built.get(digest).push(file);
  }
  assert(built.size > 0, "No production ZIP files found; build first");
  for (const item of items) {
    assert.equal(sha(await bytes(item.url)), item.sha256);
    assert(built.has(item.sha256), `Missing built garment: ${item.id}`);
  }
  assert(built.has(acceptedSha));
  assert(!built.has(rejectedSha), "Rejected comparison ZIP entered dist");
  report.production = {
    allRegisteredGarmentArchiveBytesPresent: true,
    registeredArchiveCount: items.length,
    acceptedCityFiles: built.get(acceptedSha),
    rejectedCityArchiveAbsent: true,
  };
}
assert.equal(sha(await bytes(modulePath)), report.runtimeModule.sha256);
assert.equal(sha(await bytes(catalogPath)), report.catalog.sha256);
report.passed = true;
await save(report);
console.log(JSON.stringify(report, null, 2));
