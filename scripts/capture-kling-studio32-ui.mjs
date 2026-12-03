// Real production-page selection, downloads and reopen checks; no mock assets.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = resolve(root, "docs/kling-studio-32/ui");
const temp = resolve(root, ".review-tmp/kling-studio-32-ui");
const origin = process.env.STUDIO_UI_ORIGIN ?? "http://127.0.0.1:5290";
const sha = (v) => createHash("sha256").update(v).digest("hex");
const bytes = async (p) =>
  new Uint8Array(await readFile(resolve(root, p.replace(/^\//, ""))));
const check = expect.configure({ timeout: 180000 });
const report = {
  version: 1,
  passed: false,
  startedAt: new Date().toISOString(),
  origin,
  pageErrors: [],
  httpErrors: [],
  initialLoads: [],
  selections: [],
  roundTrips: [],
};
await mkdir(out, { recursive: true });
await mkdir(temp, { recursive: true });
const writeReport = () =>
  writeFile(
    resolve(out, "report.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
// Invalidate any earlier success before starting a fresh capture.
await writeReport();
const catalog = JSON.parse(
  await readFile(resolve(root, "docs/kling-wardrobe/catalog.json"), "utf8"),
);
const previewIndex = JSON.parse(
  await readFile(
    resolve(root, "src/wardrobe/outfit-previews/index.json"),
    "utf8",
  ),
);
const fingerprint = async () =>
  Object.fromEntries(
    await Promise.all(
      [
        "dist/workbench.html",
        "docs/kling-wardrobe/catalog.json",
        "src/wardrobe/WardrobeEditor.tsx",
        "src/wardrobe/catalog.ts",
        "src/wardrobe/catalog-assets.ts",
        "src/wardrobe/compositor.ts",
        "src/wardrobe/project.ts",
        "src/core/baked-source.ts",
        "src/wardrobe/outfit-previews/index.json",
        "src/appearance/render.ts",
        "scripts/capture-kling-studio32-ui.mjs",
      ].map(async (p) => [p, sha(await bytes(p))]),
    ),
  );
report.codeSha256 = await fingerprint();
const server = await createServer({
  root,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
let browser;
try {
  const { importWardrobeProject } = await server.ssrLoadModule(
    "/src/wardrobe/project.ts",
  );
  const { createWardrobeCompositor } = await server.ssrLoadModule(
    "/src/wardrobe/compositor.ts",
  );
  const { decodeSourceRgbaPng } = await server.ssrLoadModule(
    "/src/core/baked-source.ts",
  );
  const { readPortableCharacterPackArchive } =
    await server.ssrLoadModule("/src/core/pack.ts");
  const { readGameplayMotion, resolveGameplayMotion } =
    await server.ssrLoadModule("/src/core/gameplay-motion.ts");
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--disable-dev-shm-usage"],
  });
  report.browser = browser.version();
  async function open(id, route) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const newGarmentRequests = [];
    page.on("request", (request) => {
      if (/studio32-[^/]+\.zip(?:\?|$)/.test(request.url()))
        newGarmentRequests.push(request.url());
    });
    page.setDefaultTimeout(180000);
    page.on("pageerror", (e) =>
      report.pageErrors.push({ id, error: e.message }),
    );
    page.on("response", (r) => {
      if (r.status() >= 400)
        report.httpErrors.push({ id, status: r.status(), url: r.url() });
    });
    await page.goto(origin + route);
    return {
      context,
      page,
      panel: page.locator("#wardrobe-panel"),
      newGarmentRequests,
    };
  }
  async function download(page, button, path) {
    const alert = page.locator("#wardrobe-panel").getByRole("alert");
    await check(alert).toHaveCount(0);
    const pending = page.waitForEvent("download", { timeout: 360000 });
    // A production error should fail with its actual message, not wait six
    // minutes for a download that will never arrive. Losing waits are handled.
    const failure = alert
      .waitFor({ state: "visible", timeout: 360000 })
      .then(async () => {
        throw new Error(`UI export failed: ${await alert.textContent()}`);
      });
    const result = Promise.race([pending, failure]);
    result.catch(() => {});
    await button.click();
    const item = await result;
    assert.equal(await item.failure(), null);
    await item.saveAs(path);
    return new Uint8Array(await readFile(path));
  }
  async function idle(panel) {
    const pause = panel.getByRole("button", {
      name: "Pause wardrobe animation",
      exact: true,
    });
    if (await pause.count()) await pause.click();
    await panel
      .getByLabel("Wardrobe action", { exact: true })
      .selectOption("idle");
    await panel
      .getByLabel("Wardrobe facing", { exact: true })
      .selectOption("right");
    await panel.getByLabel("Wardrobe frame", { exact: true }).fill("0");
    const canvas = panel.getByTestId("wardrobe-preview");
    await check(canvas).toHaveAttribute("data-rendered-frame-id", "0");
    await check(canvas).toHaveAttribute("data-action", "idle");
    return canvas;
  }
  async function selection(panel, expected) {
    for (const [slot, label] of Object.entries({
      top: "Top",
      bottom: "Bottom",
      fullBody: "Dress / one-piece",
      shoes: "Shoes",
    })) {
      await check(panel.getByLabel(label, { exact: true })).toHaveValue(
        expected[slot] ?? "",
      );
    }
    await check(panel.getByRole("alert")).toHaveCount(0);
  }
  const canvasHash = (canvas) =>
    canvas.evaluate(async (c) => {
      const pixels = c
        .getContext("2d")
        .getImageData(0, 0, c.width, c.height).data;
      return Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", pixels)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
    });
  async function checkDisplayedPixels(canvas, expected) {
    const expectedHash = await canvas.evaluate(
      async (_canvas, { width, height, rgba }) => {
        const source = document.createElement("canvas");
        source.width = width;
        source.height = height;
        const pixels = Uint8ClampedArray.from(atob(rgba), (c) =>
          c.charCodeAt(0),
        );
        source
          .getContext("2d")
          .putImageData(new ImageData(pixels, width, height), 0, 0);
        const display = document.createElement("canvas");
        display.width = width;
        display.height = height;
        display.getContext("2d").drawImage(source, 0, 0);
        const normalized = display
          .getContext("2d")
          .getImageData(0, 0, width, height).data;
        return Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", normalized)),
          (b) => b.toString(16).padStart(2, "0"),
        ).join("");
      },
      {
        width: expected.width,
        height: expected.height,
        rgba: Buffer.from(expected.pixels).toString("base64"),
      },
    );
    await check(canvas).toHaveAttribute("width", String(expected.width));
    await check(canvas).toHaveAttribute("height", String(expected.height));
    await check.poll(() => canvasHash(canvas)).toBe(expectedHash);
  }
  async function verifyCharacter(character) {
    const entry = catalog.characters.find((c) => c.key === character);
    const presets = entry.presets.filter((p) => p.id.startsWith("studio32-"));
    assert.equal(presets.length, 16);
    const session = await open(
      character,
      `/workbench.html?character=${character}&mode=wardrobe`,
    );
    const { page, panel } = session;
    await check(panel.getByLabel("Top", { exact: true })).toBeEnabled();
    await check(panel.getByLabel("Hairstyle", { exact: true })).toHaveValue("");
    await check(panel.getByLabel("Face", { exact: true })).toHaveValue("");
    await idle(panel);
    assert.equal(
      session.newGarmentRequests.length,
      0,
      "Unselected new garments must not load on startup",
    );
    const beforeFilter = await canvasHash(
      panel.getByTestId("wardrobe-preview"),
    );
    await panel.getByTestId("capsule-outfits").click();
    await check(
      panel
        .getByRole("group", { name: "Complete outfits", exact: true })
        .getByRole("button"),
    ).toHaveCount(13);
    await check(
      panel.getByLabel("Find an outfit", { exact: true }),
    ).toHaveValue("新套装");
    assert.equal(
      await canvasHash(panel.getByTestId("wardrobe-preview")),
      beforeFilter,
    );
    await panel.getByTestId("atelier-outfits").click();
    await check(
      panel
        .getByRole("group", { name: "Complete outfits", exact: true })
        .getByRole("button"),
    ).toHaveCount(13);
    await check(
      panel.getByLabel("Find an outfit", { exact: true }),
    ).toHaveValue("新衣橱");
    assert.equal(
      await canvasHash(panel.getByTestId("wardrobe-preview")),
      beforeFilter,
    );
    await panel.getByTestId("studio-outfits").click();
    assert.equal(
      await canvasHash(panel.getByTestId("wardrobe-preview")),
      beforeFilter,
    );
    await check(
      panel.getByLabel("Find an outfit", { exact: true }),
    ).toHaveValue("风格系列");
    const gallery = panel.getByRole("group", {
      name: "Complete outfits",
      exact: true,
    });
    await check(gallery.getByRole("button")).toHaveCount(17); // 16 new + Original.
    assert.equal(
      session.newGarmentRequests.length,
      0,
      "Filtering thumbnails must not load all garment archives",
    );
    report.initialLoads.push({
      character,
      unselectedNewArchivesOnStartup: 0,
      newArchivesAfterFiltering: 0,
      previousCollectionsStillReachable: ["Capsule24", "Atelier24"],
      filteringPreservedCurrentPixels: true,
    });
    const source = await bytes(entry.sourceUrl),
      registration = await bytes(entry.registrationUrl);
    for (const preset of presets) {
      const button = gallery.getByRole("button", {
        name: preset.name,
        exact: true,
      });
      await button.click();
      await check(panel.getByRole("status")).toContainText(
        `${preset.name} selected`,
      );
      await check(button).toHaveAttribute("aria-pressed", "true");
      await check
        .poll(() =>
          button
            .locator("img")
            .evaluate((im) => im.complete && im.naturalWidth > 0),
        )
        .toBe(true);
      await selection(panel, preset.selection);
      await idle(panel);
      const ids = Object.values(preset.selection).filter(Boolean);
      const items = entry.items.filter((item) => ids.includes(item.id));
      assert.equal(items.length, ids.length);
      // Full-frame source protection/persistence/export was independently checked
      // in acceptance/. Compare the real UI against that frozen native evidence;
      // avoid re-validating 88/96-frame banks solely to render this same idle PNG.
      for (const item of items)
        assert.equal(sha(await bytes(item.url)), item.sha256);
      const thumbnailSource = previewIndex.previews.find(
        (p) => p.character === character && p.presetId === preset.id,
      );
      assert(thumbnailSource);
      assert.deepEqual(thumbnailSource.selection, preset.selection);
      assert.equal(thumbnailSource.sourceSha256, sha(source));
      assert.equal(thumbnailSource.registrationSha256, sha(registration));
      assert.deepEqual(
        thumbnailSource.items,
        items.map(({ id, sha256 }) => ({ id, sha256 })),
      );
      const native = await bytes(thumbnailSource.nativeFile);
      assert.equal(sha(native), thumbnailSource.nativeSha256);
      const expected = decodeSourceRgbaPng(native);
      await checkDisplayedPixels(
        panel.getByTestId("wardrobe-preview"),
        expected,
      );
      const file = `${character}-${preset.id}-native0.png`;
      const png = await download(
        page,
        panel.getByRole("button", { name: "Save current PNG", exact: true }),
        resolve(temp, file),
      );
      const decoded = decodeSourceRgbaPng(png);
      assert.equal(sha(decoded.pixels), sha(expected.pixels));
      assert.equal(decoded.width, expected.width);
      assert.equal(decoded.height, expected.height);
      assert.equal(
        sha(png),
        thumbnailSource.nativeSha256,
        "Actual UI export must retain the verified production PNG bytes",
      );
      report.selections.push({
        character,
        presetId: preset.id,
        name: preset.name,
        selection: preset.selection,
        nativeFile: thumbnailSource.nativeFile,
        sha256: sha(png),
        nativeRgbaExact: true,
        displayedCanvasExact: true,
        approvedNativePngBytesExact: true,
        thumbnailLoaded: true,
      });
      global.gc?.();
      console.log(`${character}: selected and downloaded ${preset.id}`);
    }
    await panel.getByTestId("studio-outfits").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: resolve(out, `${character}-new-outfits.png`),
      fullPage: false,
    });
    await gallery.screenshot({
      path: resolve(out, `${character}-new-outfits-gallery.png`),
    });
    await panel
      .getByTestId("wardrobe-preview")
      .locator("..")
      .screenshot({
        path: resolve(out, `${character}-selected-preview.png`),
      });
    await page.setViewportSize({ width: 390, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await panel.getByTestId("studio-outfits").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: resolve(out, `${character}-mobile-collections.png`),
    });
    await page.setViewportSize({ width: 1440, height: 1050 });
    const preset = presets.at(-1);
    assert(preset);
    const hair = character === "male" ? "side-part" : "ribbon-pony";
    const hairColor = character === "male" ? "espresso" : "copper";
    const face = character === "male" ? "gentle-v2" : "joyful-v2";
    await panel.getByLabel("Hairstyle", { exact: true }).selectOption(hair);
    await check(panel.getByRole("status")).toContainText("Appearance updated");
    await panel
      .getByLabel("Hair color", { exact: true })
      .selectOption(hairColor);
    await check(panel.getByRole("status")).toContainText("Appearance updated");
    await panel.getByLabel("Face", { exact: true }).selectOption(face);
    await check(panel.getByRole("status")).toContainText("Appearance updated");
    for (const change of [presets[0], preset]) {
      await gallery
        .getByRole("button", { name: change.name, exact: true })
        .click();
      await check(panel.getByRole("status")).toContainText(
        `${change.name} selected`,
      );
      await selection(panel, change.selection);
      await check(panel.getByLabel("Hairstyle", { exact: true })).toHaveValue(
        hair,
      );
      await check(panel.getByLabel("Face", { exact: true })).toHaveValue(face);
      await check(panel.getByLabel("Hair color", { exact: true })).toHaveValue(
        hairColor,
      );
    }
    let canvas = await idle(panel);
    const projectPath = resolve(temp, `${character}.wardrobe.zip`);
    const projectBytes = await download(
      page,
      panel.getByRole("button", { name: /Save wardrobe/ }),
      projectPath,
    );
    const project = await importWardrobeProject(projectBytes);
    assert.deepEqual(project.document.selection, preset.selection);
    assert.equal(project.document.appearance.hairId, hair);
    assert.equal(project.document.appearance.faceId, face);
    assert.equal(project.document.appearance.hairColor, hairColor);
    const renderer = await createWardrobeCompositor(project);
    try {
      await checkDisplayedPixels(canvas, renderer.renderFrame(0));
      const beforeCanvas = await canvasHash(canvas);
      const initialPng = await download(
        page,
        panel.getByRole("button", { name: "Save current PNG", exact: true }),
        resolve(out, `${character}-mixed-native0.png`),
      );
      assert.equal(
        sha(decodeSourceRgbaPng(initialPng).pixels),
        sha(renderer.renderFrame(0).pixels),
      );
      await session.context.close();
      const fresh = await open(
        `${character}-reopen`,
        `/workbench.html?character=${character}&mode=wardrobe`,
      );
      await check(fresh.panel.getByLabel("Top", { exact: true })).toBeEnabled();
      await fresh.panel
        .getByLabel("Open wardrobe project file", { exact: true })
        .setInputFiles(projectPath);
      await check(fresh.panel.getByRole("status")).toContainText(
        "Saved outfit and action settings restored",
      );
      await selection(fresh.panel, preset.selection);
      await check(
        fresh.panel.getByLabel("Hairstyle", { exact: true }),
      ).toHaveValue(hair);
      await check(fresh.panel.getByLabel("Face", { exact: true })).toHaveValue(
        face,
      );
      await check(
        fresh.panel.getByLabel("Hair color", { exact: true }),
      ).toHaveValue(hairColor);
      canvas = await idle(fresh.panel);
      await check.poll(() => canvasHash(canvas)).toBe(beforeCanvas);
      const freshPng = await download(
        fresh.page,
        fresh.panel.getByRole("button", {
          name: "Save current PNG",
          exact: true,
        }),
        resolve(temp, `${character}-reopened.png`),
      );
      assert.equal(sha(freshPng), sha(initialPng));
      await canvas.locator("..").screenshot({
        path: resolve(out, `${character}-fresh-reopen.png`),
      });
      const packPath = resolve(temp, `${character}.character.zip`);
      const packBytes = await download(
        fresh.page,
        fresh.panel.getByRole("button", {
          name: "Export CharacterPack",
          exact: true,
        }),
        packPath,
      );
      assert(packBytes.length <= 64 * 1024 * 1024);
      const pack = readPortableCharacterPackArchive(packBytes);
      const expectedMotion = resolveGameplayMotion(
        project.archive.manifest,
        project.document.sourceSha256,
        project.archive.config,
      );
      assert(expectedMotion);
      assert.deepEqual(pack.manifest.anchor, renderer.manifest.anchor);
      assert.deepEqual(pack.manifest.animations, expectedMotion.actions);
      assert.deepEqual(
        readGameplayMotion(pack.manifest, pack.config),
        expectedMotion,
      );
      let checked = 0;
      const atlases = [pack.png, ...(pack.additionalPngs ?? [])];
      for (let pi = 0; pi < atlases.length; pi++) {
        const atlas = decodeSourceRgbaPng(atlases[pi]);
        for (const f of pack.manifest.frames.filter(
          (f) => (f.page ?? 0) === pi,
        )) {
          const pixels = new Uint8Array(f.width * f.height * 4);
          for (let y = 0; y < f.height; y++)
            pixels.set(
              atlas.pixels.subarray(
                ((f.y + y) * atlas.width + f.x) * 4,
                ((f.y + y) * atlas.width + f.x + f.width) * 4,
              ),
              y * f.width * 4,
            );
          assert.equal(sha(pixels), sha(renderer.renderFrame(f.id).pixels));
          checked++;
        }
      }
      assert.equal(checked, character === "male" ? 88 : 96);
      await fresh.context.close();
      const player = await open(`${character}-player`, "/player.html");
      await player.page.locator("#player-zip").setInputFiles(packPath);
      await check(player.page.getByRole("status")).toContainText("Loaded:");
      const pause = player.page.getByRole("button", {
        name: "Pause animation",
        exact: true,
      });
      if (await pause.count()) await pause.click();
      await player.page
        .getByRole("button", { name: "Idle", exact: true })
        .click();
      await player.page.locator("#player-frame").fill("0");
      await check(player.page.getByTestId("consumer-canvas")).toHaveAttribute(
        "data-frame-id",
        "0",
      );
      await player.page.screenshot({
        path: resolve(out, `${character}-independent-player.png`),
      });
      await player.context.close();
      report.roundTrips.push({
        character,
        presetId: preset.id,
        hair,
        hairColor,
        face,
        projectSha256: sha(projectBytes),
        characterPackSha256: sha(packBytes),
        characterPackBytes: packBytes.length,
        checkedNativeFrames: checked,
        freshContextCanvasExact: true,
        downloadedPngByteExact: true,
        independentPlayerLoaded: true,
        changingOutfitsPreservedAppearance: true,
      });
    } finally {
      renderer.dispose();
      global.gc?.();
    }
  }
  // Independent browser contexts and character-prefixed output files allow
  // both complete UI journeys to run together. Wait for both before closing
  // the browser so one failure cannot interrupt the other journey's evidence.
  const journeys = await Promise.allSettled(
    ["male", "female"].map(verifyCharacter),
  );
  const failures = journeys.filter((result) => result.status === "rejected");
  if (failures.length)
    throw Error(
      failures.map(({ reason }) => reason.stack ?? String(reason)).join("\n\n"),
    );
  report.parallelCharacterContexts = 2;
  report.initialLoads.sort((a, b) => a.character.localeCompare(b.character));
  report.selections.sort((a, b) =>
    `${a.character}/${a.presetId}`.localeCompare(
      `${b.character}/${b.presetId}`,
    ),
  );
  report.roundTrips.sort((a, b) => a.character.localeCompare(b.character));
  assert.equal(report.selections.length, 32);
  assert.equal(report.roundTrips.length, 2);
  assert.deepEqual(report.pageErrors, []);
  assert.deepEqual(report.httpErrors, []);
  assert.deepEqual(await fingerprint(), report.codeSha256);
  report.passed = true;
  report.completedAt = new Date().toISOString();
  report.scope =
    "32 actual production outfit buttons and native PNG downloads, plus two real appearance-mixed projects saved/reopened in fresh browser contexts and exported through the UI, all 184 atlas frames checked, independent player imports. All32 full-frame persistence checks are separately in acceptance/.";
  await writeReport();
  console.log(
    JSON.stringify({
      passed: true,
      actualOutfits: 32,
      fullUiExports: 2,
      nativeExportFrames: 184,
    }),
  );
} catch (error) {
  report.passed = false;
  report.failedAt = new Date().toISOString();
  report.error = error.stack ?? String(error);
  await writeReport();
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
