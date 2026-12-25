// Compare actual production button downloads with the independent Node renders.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const { values } = parseArgs({
  options: { revision: { type: "string", default: "v6" } },
});
assert(["v6", "v7"].includes(values.revision), "Use --revision v6 or v7");
const detail = values.revision === "v7";
const directory = detail ? "kling-studio-detail-fit" : "kling-studio-jaw-fit";
const read = (path) => readFile(resolve(root, path.replace(/^\//, "")));
const load = async (path) => JSON.parse(await read(path));
const catalogPath = `docs/${directory}/catalog.json`;
const releasePath = `docs/${directory}/release.json`;
const catalog = await load(catalogPath);
const release = await load(releasePath);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pins = new Map();
async function pin(path, expected) {
  const digest = sha(await read(path));
  if (expected) assert.equal(digest, expected, `Stale browser input: ${path}`);
  if (pins.has(path))
    assert.equal(digest, pins.get(path), `Changed input: ${path}`);
  pins.set(path, digest);
  return digest;
}
const reports = new Map();
if (detail) {
  await pin("scripts/verify-studio-jaw-ui.mjs");
  await pin(catalogPath);
  await pin(releasePath);
  const summaryPath = `.review-tmp/${directory}/summary-all.json`;
  const summary = await load(summaryPath);
  await pin(summaryPath);
  assert.equal(summary.cases, 16);
  assert.equal(summary.allTechnicalChecksPassed, true);
  for (const [path, digest] of Object.entries(summary.codeSha256))
    await pin(path, digest);
  for (const item of summary.reports) {
    await pin(item.report, item.reportSha256);
    const report = await load(item.report);
    assert.deepEqual(report.codeSha256, summary.codeSha256);
    for (const [path, digest] of Object.entries(report.inputsSha256))
      await pin(path, digest);
    reports.set(item.id, { report, reportSha256: item.reportSha256 });
  }
  assert.equal(reports.size, 16);
  const builtFiles = (
    await readdir(resolve(root, "dist"), { recursive: true })
  ).filter((path) => /\.(?:html|js|css)$/.test(path));
  assert(builtFiles.includes("workbench.html"));
  for (const path of builtFiles) await pin(`dist/${path}`);
}
const check = expect.configure({ timeout: 120_000 });
const results = [];
const errors = [];
const server = await preview({
  root,
  preview: { host: "127.0.0.1", port: 0, open: false },
});
try {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  try {
    for (const group of catalog.groups.filter((g) => g.character === "male")) {
      const page = await browser.newPage({
        baseURL: server.resolvedUrls.local[0],
      });
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) errors.push(response.url());
      });
      const panel = page.locator(
        '[data-testid="side-session"][data-active="true"]',
      );
      const control = (id) => panel.getByTestId(id);
      const stage = control("side-stage");
      const ready = async () => {
        await check(control("side-playground")).toHaveAttribute(
          "aria-busy",
          "false",
        );
        await expect(panel.getByRole("alert")).toHaveCount(0);
      };
      await page.goto(
        `/workbench.html?mode=side-view&character=male&collection=${group.collection}&look=${group.presets[0].id}`,
      );
      await ready();
      await control("side-playback-mode").selectOption("source");
      if ((await stage.getAttribute("data-paused")) === "false")
        await control("side-play-pause").click();
      await control("side-action-jump").click();
      if (detail) {
        await control("side-facing-right").click();
        for (const guide of ["side-ground", "side-comparison", "side-anchors"])
          await control(guide).check();
      }
      for (const preset of group.presets) {
        const shirt = release.items.find(
          (item) => item.id === preset.selection.top,
        );
        assert(shirt, `Missing release item: ${preset.id}`);
        const report =
          reports.get(preset.id)?.report ??
          (await load(`.review-tmp/${directory}/${preset.id}/report.json`));
        assert.equal(report.comparison.afterGarment.sha256, shirt.sha256);
        assert.deepEqual(report.comparison.afterSelection, preset.selection);
        const button = control("side-look-" + preset.id);
        await button.click();
        await ready();
        await check(button).toHaveAttribute("aria-pressed", "true");
        await check(control("side-top")).toHaveValue(shirt.id);
        if (detail) {
          await check(control("side-playback-mode")).toHaveValue("source");
          await check(control("side-facing-right")).toHaveAttribute(
            "aria-pressed",
            "true",
          );
          for (const guide of [
            "side-ground",
            "side-comparison",
            "side-anchors",
          ])
            await check(control(guide)).toBeChecked();
        }
        await check(control("studio-matching-original")).toHaveAttribute(
          "href",
          `./workbench.html?character=male&mode=wardrobe&outfit=${preset.id}`,
        );
        const digest = createHash("sha256");
        const frameIds = detail
          ? [
              ...new Set([...shirt.frames.map((frame) => frame.frameId), 98]),
            ].sort((a, b) => a - b)
          : shirt.frames.map((frame) => frame.frameId);
        const checkedFrames = [];
        const hashes = new Map(
          report.frameHashes.map((frame) => [frame.frameId, frame]),
        );
        for (const frameId of frameIds) {
          const action = detail
            ? ["idle", "walk", "run", "jump"].find((name) =>
                report.sourceActions[name]?.frames.includes(frameId),
              )
            : "jump";
          assert(action, `No source action for ${preset.id} frame ${frameId}`);
          const position = report.sourceActions[action].frames.indexOf(frameId);
          assert(position >= 0);
          if (detail) {
            await control(`side-action-${action}`).click();
            await check(stage).toHaveAttribute("data-action", action);
            const count = report.sourceActions[action].frames.length;
            await check(stage).toHaveAttribute(
              "data-frame-count",
              String(count),
            );
            await check(control("side-frame")).toHaveAttribute(
              "max",
              String(count - 1),
            );
          }
          await control("side-frame").fill(String(position));
          await check(stage).toHaveAttribute("data-frame-id", String(frameId));
          await check(stage).toHaveAttribute("data-paused", "true");
          const waiting = page.waitForEvent("download");
          await control("side-export-png").click();
          const download = await waiting;
          assert.equal(await download.failure(), null);
          const bytes = await readFile(await download.path());
          assert.equal(
            sha(bytes),
            hashes.get(frameId)?.pngSha256,
            `${preset.id} frame ${frameId}`,
          );
          digest.update(bytes);
          checkedFrames.push({ frameId, action, pngSha256: sha(bytes) });
          await ready();
        }
        results.push({
          id: preset.id,
          matchedPngs: frameIds.length,
          concatenatedPngSha256: digest.digest("hex"),
          ...(detail
            ? {
                reportSha256: reports.get(preset.id).reportSha256,
                frames: checkedFrames,
                guidesEnabledAndExcludedFromNativePng: true,
              }
            : {}),
        });
        console.log(preset.id, frameIds.length, "native PNGs matched");
      }
      await page.close();
    }
    assert.equal(results.length, 16);
    assert.deepEqual(errors, []);
    for (const [path, digest] of pins)
      assert.equal(
        sha(await read(path)),
        digest,
        `Changed during browser verification: ${path}`,
      );
    await writeFile(
      resolve(root, `docs/${directory}/browser.json`),
      JSON.stringify(
        {
          releaseSha256: sha(await read(releasePath)),
          browser: browser.version(),
          frameIds: detail
            ? [
                ...new Set(
                  results.flatMap((result) =>
                    result.frames.map((frame) => frame.frameId),
                  ),
                ),
              ].sort((a, b) => a - b)
            : release.items[0].frames.map((f) => f.frameId),
          ...(detail
            ? {
                sourceNativeActions: true,
                facing: "right",
                inputsSha256: Object.fromEntries(
                  [...pins].sort(([a], [b]) => a.localeCompare(b)),
                ),
              }
            : { sourceJump: true }),
          matchedOriginalLinks: results.length,
          errors,
          results,
        },
        null,
        2,
      ) + "\n",
    );
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
