// Actual production UI, no mocked assets or injected application state.
// Run only after the final production build is served at CORE_UI_ORIGIN.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";
import { unzipSync } from "fflate";
const root = fileURLToPath(new URL("../../../", import.meta.url));
const origin = process.env.CORE_UI_ORIGIN ?? "http://127.0.0.1:5192";
const out = new URL("./", import.meta.url);
const temp = "/tmp/core-look-continuity/side-ui";
const sha = (b) => createHash("sha256").update(b).digest("hex");
const bytes = async (p) => new Uint8Array(await readFile(p));
const candidateId = "core-side-female-continuous-sleeve-v3";
const oldId = "core-side-female-sleeve-root-v2";
const bankPath =
  "docs/core-look-continuity/side/assets/female-continuous-sleeve.garment.zip";
const expectedBankSha =
  "b9ea8b9729a6e9266558ef516b068566b69b8bc836cc646dfba1abdbe20ea0d4";
const sourceFrameId = 41;
const check = expect.configure({ timeout: 180000 });
const codePaths = [
  "dist/workbench.html",
  "src/side-view/catalog.ts",
  "src/side-view/SideViewPlayground.tsx",
  "src/wardrobe/compositor.ts",
  "src/wardrobe/project.ts",
  "src/core/gameplay-motion.ts",
  "src/core/gameplay-motion-profiles.json",
  bankPath,
];
const fingerprint = async () =>
  Object.fromEntries(
    await Promise.all(
      codePaths.map(async (p) => [p, sha(await readFile(resolve(root, p)))]),
    ),
  );
await mkdir(temp, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--disable-dev-shm-usage"],
});
const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
});
const report = {
  format: "gathria-core-continuous-side-real-ui",
  version: 1,
  startedAt: new Date().toISOString(),
  origin,
  browser: browser.version(),
  codeSha256: await fingerprint(),
  errors: [],
  screenshots: [],
  downloads: [],
};
const runtime = JSON.parse(
  await readFile(new URL("../side/runtime-report.json", out), "utf8"),
);
assert.equal(runtime.candidateSha256, expectedBankSha);
const runPosition =
  runtime.gameplayMotion.actions.run.frames.indexOf(sourceFrameId);
assert(runPosition >= 0);
report.runPosition = runPosition;
report.sourceFrameId = sourceFrameId;
report.gameplayProfile = runtime.gameplayProfileId;
const side = (page) =>
  page.locator('[data-testid="side-session"][data-active="true"]');
async function ready(page) {
  await check(side(page).getByTestId("side-playground")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await check(side(page).getByTestId("side-stage")).toBeVisible();
  await check(side(page).getByRole("alert")).toHaveCount(0);
}
async function pose(page, garmentId = candidateId) {
  const panel = side(page),
    stage = panel.getByTestId("side-stage");
  if ((await stage.getAttribute("data-paused")) === "false")
    await panel.getByTestId("side-play-pause").click();
  await panel.getByTestId("side-action-run").click();
  await check(stage).toHaveAttribute("data-action", "run");
  await panel.getByTestId("side-facing-right").click();
  await panel.getByTestId("side-frame").fill(String(runPosition));
  await check(stage).toHaveAttribute("data-frame-id", String(sourceFrameId));
  await check(stage).toHaveAttribute("data-paused", "true");
  await check(panel.getByTestId("side-top")).toHaveValue(garmentId);
  await check(panel.getByTestId("side-collection")).toHaveValue("core-daily");
  return stage;
}
async function capture(page, stage, name) {
  const file = name + "-canvas.png";
  await stage.screenshot({ path: new URL(file, out).pathname });
  report.screenshots.push({
    file,
    sha256: sha(await readFile(new URL(file, out))),
  });
  const workbench = name + "-workbench.png";
  await page.screenshot({ path: new URL(workbench, out).pathname });
  report.screenshots.push({
    file: workbench,
    sha256: sha(await readFile(new URL(workbench, out))),
  });
}
async function save(page, id, name) {
  const pending = page.waitForEvent("download", { timeout: 240000 });
  await side(page).getByTestId(id).click();
  const download = await pending;
  assert.equal(await download.failure(), null);
  const path = temp + "/" + name;
  await download.saveAs(path);
  const data = await readFile(path);
  report.downloads.push({ file: name, bytes: data.length, sha256: sha(data) });
  return path;
}
async function pageContext() {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1080 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(180000);
  page.on("pageerror", (e) => report.errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`);
  });
  return { context, page };
}
try {
  const { importWardrobeProject, selectWardrobeGarment } =
    await server.ssrLoadModule("/src/wardrobe/project.ts");
  const { createWardrobeCompositor } = await server.ssrLoadModule(
    "/src/wardrobe/compositor.ts",
  );
  const { readPortableCharacterPackArchive } =
    await server.ssrLoadModule("/src/core/pack.ts");
  const { decodeSourceRgbaPng } = await server.ssrLoadModule(
    "/src/core/baked-source.ts",
  );
  const { resolveGameplayMotion, readGameplayMotion } =
    await server.ssrLoadModule("/src/core/gameplay-motion.ts");
  assert.equal(sha(await readFile(resolve(root, bankPath))), expectedBankSha);
  const first = await pageContext();
  await first.page.goto(
    origin +
      "/workbench.html?character=female&mode=side-view&collection=core-daily&look=female-side-day",
  );
  await ready(first.page);
  const top = side(first.page).getByTestId("side-top");
  await check(top).toHaveValue(candidateId);
  await check(top.locator(`option[value="${oldId}"]`)).toHaveCount(1);
  await top.selectOption(oldId);
  await check(top).toHaveValue(oldId);
  await ready(first.page);
  await check(side(first.page).getByTestId("side-collection")).toHaveValue(
    "core-daily",
  );
  const oldStage = await pose(first.page, oldId);
  const previousPng = await save(
    first.page,
    "side-export-png",
    "female-side-day-native41-v2.png",
  );
  await capture(first.page, oldStage, "female-side-day-native41-v2");
  await side(first.page).getByTestId("side-look-daily").click();
  await check(top).toHaveValue(candidateId);
  await ready(first.page);
  report.previousV2SelectableAndDailyReturnsV3 = true;
  const stage = await pose(first.page);
  await capture(first.page, stage, "female-side-day-native41");
  const originalCanvas = await stage.evaluate((c) => c.toDataURL());
  const project = await save(
    first.page,
    "side-save-project",
    "female-side-day.wardrobe.zip",
  );
  const embedded = unzipSync(await bytes(project), {
    filter: (f) => f.name === "document.json" || /^item-\d+\.zip$/.test(f.name),
  });
  const document = JSON.parse(
    new TextDecoder().decode(embedded["document.json"]),
  );
  const itemIndex = document.items.findIndex((i) => i.id === candidateId);
  assert(itemIndex >= 0);
  assert(document.items.some((i) => i.id === oldId));
  assert.equal(document.selection.top, candidateId);
  report.actualDownloadedGarmentSha256 = sha(embedded[`item-${itemIndex}.zip`]);
  assert.equal(
    report.actualDownloadedGarmentSha256,
    document.items[itemIndex].sha256,
  );
  assert.equal(report.actualDownloadedGarmentSha256, expectedBankSha);
  const png = await save(
    first.page,
    "side-export-png",
    "female-side-day-native41.png",
  );
  const imported = await importWardrobeProject(await bytes(project));
  const renderer = await createWardrobeCompositor(imported);
  try {
    const expected = renderer.renderFrame(sourceFrameId);
    const downloaded = decodeSourceRgbaPng(await bytes(png));
    assert.equal(sha(downloaded.pixels), sha(expected.pixels));
    report.nativePngMatchesCompositor = true;
    report.nativeRgbaSha256 = sha(expected.pixels);
    const previousRenderer = await createWardrobeCompositor(
      selectWardrobeGarment(imported, "top", oldId),
    );
    try {
      const previousExpected = previousRenderer.renderFrame(sourceFrameId);
      const previousDownloaded = decodeSourceRgbaPng(await bytes(previousPng));
      assert.equal(
        sha(previousDownloaded.pixels),
        sha(previousExpected.pixels),
      );
      assert.notEqual(sha(previousDownloaded.pixels), sha(downloaded.pixels));
      report.selectedV2NativePngExactAndDiffersFromV3 = true;
      report.previousV2NativeRgbaSha256 = sha(previousExpected.pixels);
    } finally {
      previousRenderer.dispose();
    }
    await first.context.close();
    const reopened = await pageContext();
    await reopened.page.goto(
      origin + "/workbench.html?character=female&mode=side-view",
    );
    await ready(reopened.page);
    await side(reopened.page)
      .getByTestId("side-project-input")
      .setInputFiles(project);
    await check(side(reopened.page).getByTestId("side-top")).toHaveValue(
      candidateId,
    );
    await ready(reopened.page);
    const restored = await pose(reopened.page);
    assert.equal(await restored.evaluate((c) => c.toDataURL()), originalCanvas);
    const restoredPng = await save(
      reopened.page,
      "side-export-png",
      "female-side-day-native41-reopened.png",
    );
    assert.equal(sha(await readFile(png)), sha(await readFile(restoredPng)));
    await capture(reopened.page, restored, "female-side-day-reopened-native41");
    const packPath = await save(
      reopened.page,
      "side-export-pack",
      "female-side-day.character.zip",
    );
    const pack = readPortableCharacterPackArchive(await bytes(packPath));
    const motion = resolveGameplayMotion(
      imported.archive.manifest,
      imported.document.sourceSha256,
      imported.archive.config,
    );
    assert.deepEqual(pack.manifest.animations, motion.actions);
    assert.deepEqual(readGameplayMotion(pack.manifest, pack.config), motion);
    assert.deepEqual(pack.manifest.anchor, renderer.manifest.anchor);
    assert.equal(motion.actions.run.frames[runPosition], sourceFrameId);
    let checkedFrames = 0;
    const pages = [pack.png, ...(pack.additionalPngs ?? [])];
    for (let pi = 0; pi < pages.length; pi++) {
      const atlas = decodeSourceRgbaPng(pages[pi]);
      for (const frame of pack.manifest.frames.filter(
        (f) => (f.page ?? 0) === pi,
      )) {
        const native = new Uint8Array(frame.width * frame.height * 4);
        for (let y = 0; y < frame.height; y++)
          native.set(
            atlas.pixels.subarray(
              ((frame.y + y) * atlas.width + frame.x) * 4,
              ((frame.y + y) * atlas.width + frame.x + frame.width) * 4,
            ),
            y * frame.width * 4,
          );
        assert.equal(sha(native), sha(renderer.renderFrame(frame.id).pixels));
        checkedFrames++;
      }
    }
    assert.equal(checkedFrames, imported.archive.manifest.frames.length);
    report.actualUiPackAllFramesPixelExact = checkedFrames;
    report.actualUiPackAnimationAnchorGameplayExact = true;
    await reopened.context.close();
    const player = await pageContext();
    await player.page.goto(origin + "/player.html");
    await player.page.locator("#player-zip").setInputFiles(packPath);
    await check(player.page.getByRole("status")).toContainText("Loaded:");
    const pause = player.page.getByRole("button", {
      name: "Pause animation",
      exact: true,
    });
    if (await pause.count()) await pause.click();
    await player.page.getByRole("button", { name: "Run", exact: true }).click();
    await player.page
      .getByRole("button", { name: "Right", exact: true })
      .click();
    await player.page.locator("#player-frame").fill(String(runPosition));
    const playerCanvas = player.page.getByTestId("consumer-canvas");
    await check(playerCanvas).toHaveAttribute(
      "data-frame-id",
      String(sourceFrameId),
    );
    const file = "female-side-day-independent-player-native41.png";
    await playerCanvas.screenshot({ path: new URL(file, out).pathname });
    report.screenshots.push({
      file,
      sha256: sha(await readFile(new URL(file, out))),
    });
    report.independentPlayerLoadedFrame41 = true;
    await player.context.close();
    assert.equal(report.errors.length, 0);
    assert.deepEqual(
      await fingerprint(),
      report.codeSha256,
      "Input files changed during browser verification",
    );
    report.freshContextReopenExactSelectionAndCanvas = true;
    report.freshContextNativePngByteExact = true;
    report.scope =
      "Production female-side core entry; original head, native run pose41. V2 selectable then Daily returns V3. Real UI save/native PNG/CharacterPack downloads; fresh-context import preserves exact V3 selection/canvas/PNG. Actual exported pack all102 native RGBA frames and source-bound one-shot gameplay metadata match the production compositor. Independent player loads run41. No mocked resources, altered timing or appearance injection.";
    report.limitations =
      "Only original head and this core side outfit are covered; not every possible appearance/garment permutation. Stage includes guides and placement, so canvas is checked exactly across fresh reopen, native PNG and CharacterPack independently checked against native compositor.";
    report.garmentSha256 = expectedBankSha;
    report.passed = true;
    report.completedAt = new Date().toISOString();
    await writeFile(
      new URL("side-browser-check.json", out),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(
      JSON.stringify({
        passed: true,
        actualUiExportFrames: checkedFrames,
        freshReopenExact: true,
        nativeFrame: sourceFrameId,
      }),
    );
  } finally {
    renderer.dispose();
  }
} catch (error) {
  report.error = String(error);
  report.passed = false;
  const active = browser
    .contexts()
    .flatMap((c) => c.pages())
    .at(-1);
  if (active && !active.isClosed()) {
    await active
      .screenshot({
        path: new URL("side-failure.png", out).pathname,
        fullPage: true,
      })
      .catch(() => {});
    report.failureUrl = active.url();
    report.failureBody = await active
      .locator("body")
      .innerText()
      .catch(() => "");
  }
  await writeFile(
    new URL("side-failure.json", out),
    JSON.stringify(report, null, 2) + "\n",
  );
  throw error;
} finally {
  await browser.close();
  await server.close();
}
