#!/usr/bin/env node
// Real built-page checks. Downloads are compared with actual native renderer evidence.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";
const root = fileURLToPath(new URL("../", import.meta.url));
const out = resolve(root, "docs/kling-studio-seam-finish/ui"),
  temp = resolve(root, ".review-tmp/kling-studio-seam-finish-ui");
await mkdir(out, { recursive: true });
await mkdir(temp, { recursive: true });
const origin = process.env.STUDIO_SEAM_UI_ORIGIN ?? "http://127.0.0.1:5291";
const sha = (b) => createHash("sha256").update(b).digest("hex");
const read = async (p) =>
  new Uint8Array(await readFile(resolve(root, p.replace(/^\//, ""))));
const catalog = JSON.parse(
  await readFile(
    resolve(root, "docs/kling-studio-seam-finish/catalog.json"),
    "utf8",
  ),
);
const originalCatalog = JSON.parse(
  await readFile(resolve(root, "docs/kling-wardrobe/catalog.json"), "utf8"),
);
const report = {
  passed: false,
  origin,
  startedAt: new Date().toISOString(),
  errors: [],
  httpErrors: [],
  groups: [],
  selections: [],
  roundTrips: [],
  links: [],
};
const persist = () =>
  writeFile(
    resolve(out, "report.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
await persist();
const fingerprint = async () =>
  Object.fromEntries(
    await Promise.all(
      [
        "dist/workbench.html",
        "scripts/capture-studio-side-seams-ui.mjs",
        "docs/kling-studio-seam-finish/catalog.json",
        "src/side-view/catalog.ts",
        "src/side-view/SideViewPlayground.tsx",
        "src/workspace/SideWorkspace.tsx",
        "src/workspace/Workbench.tsx",
        "src/wardrobe/studio-side-links.ts",
      ].map(async (p) => [p, sha(await read(p))]),
    ),
  );
report.codeSha256 = await fingerprint();
const check = expect.configure({ timeout: 240000 });
const server = await createServer({
  root,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
});
let browser;
try {
  // Resolve every expected artifact before opening the browser. Runtime evidence
  // is written only after a full look succeeds; a partial parallel run must not
  // turn into a late missing-file failure after UI downloads have already begun.
  const nativeReports = new Map();
  report.runtimeEvidence = [];
  for (const group of catalog.groups.filter((g) => g.character === "male")) {
    for (const preset of group.presets) {
      const directory = `docs/kling-studio-seam-finish/acceptance/${preset.id}`;
      const bytes = await read(`${directory}/report.json`);
      const native = JSON.parse(new TextDecoder().decode(bytes));
      assert.equal(native.id, preset.id);
      assert.deepEqual(native.selection, preset.selection);
      assert.equal(
        native.codeSha256["docs/kling-studio-seam-finish/catalog.json"],
        report.codeSha256["docs/kling-studio-seam-finish/catalog.json"],
        `${preset.id}: native evidence uses a stale catalog`,
      );
      const selectedIds = new Set(
        Object.values(preset.selection).filter(Boolean),
      );
      for (const item of group.items.filter((row) => selectedIds.has(row.id)))
        assert.equal(
          native.inputsSha256[item.url],
          item.sha256,
          `${preset.id}: native evidence uses stale ${item.id}`,
        );
      assert.equal(native.frameHashes.length, 107);
      for (const key of [
        "savedProjectAllFramesPixelExact",
        "sourceAndRegistrationByteExact",
        "embeddedGarmentBytesExact",
        "deterministicResaveExact",
        "nativeFrameOrderAndDimensionsExact",
        "independentPackAllFramesPixelExact",
        "independentGameplayMetadataExact",
        "anchorExact",
      ])
        assert.equal(native.roundTrip[key], true, `${preset.id}: ${key}`);
      const changed = native.reviewFrameIds.filter((frame) =>
        native.visiblyChangedFrameIds.includes(frame),
      );
      assert(changed.length > 0, `${preset.id}: missing changed review frame`);
      for (const frameId of new Set([0, ...changed])) {
        const expected = native.frameHashes.find(
          (row) => row.frameId === frameId,
        );
        assert(expected, `${preset.id}: missing native frame ${frameId}`);
        assert.equal(
          sha(await read(`${directory}/frame-${frameId}-native.png`)),
          expected.pngSha256,
          `${preset.id}: incomplete native PNG ${frameId}`,
        );
      }
      nativeReports.set(preset.id, native);
      report.runtimeEvidence.push({
        id: preset.id,
        reportSha256: sha(bytes),
        checkedNativePngs: new Set([0, ...changed]).size,
      });
    }
  }
  assert.equal(nativeReports.size, 16);
  const {
    importWardrobeProject,
    createWardrobeProject,
    selectWardrobeGarment,
    exportWardrobeProject,
  } = await server.ssrLoadModule("/src/wardrobe/project.ts");
  const { createWardrobeCompositor } = await server.ssrLoadModule(
    "/src/wardrobe/compositor.ts",
  );
  const { readPortableCharacterPackArchive } =
    await server.ssrLoadModule("/src/core/pack.ts");
  const { readGameplayMotion, resolveGameplayMotion } =
    await server.ssrLoadModule("/src/core/gameplay-motion.ts");
  const { decodeSourceRgbaPng } = await server.ssrLoadModule(
    "/src/core/baked-source.ts",
  );
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  report.browser = browser.version();
  const panel = (page) =>
    page.locator('[data-testid="side-session"][data-active="true"]');
  const stage = (page) => panel(page).getByTestId("side-stage");
  async function open(id, route) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(240000);
    const requests = [];
    page.on("pageerror", (e) => report.errors.push({ id, message: e.message }));
    page.on("response", (r) => {
      if (r.status() >= 400)
        report.httpErrors.push({ id, status: r.status(), url: r.url() });
    });
    page.on("request", (r) => {
      if (/studio32-side-[^/]+(?:\.zip|-.*\.zip)(?:\?|$)/.test(r.url()))
        requests.push(r.url());
    });
    await page.goto(origin + route);
    return { page, context, requests };
  }
  async function ready(page) {
    await check(panel(page).getByTestId("side-playground")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await check(panel(page).getByRole("alert")).toHaveCount(0);
    await check(stage(page)).toBeVisible();
  }
  async function playbackMode(page, mode) {
    await panel(page).getByTestId("side-playback-mode").selectOption(mode);
    await check(panel(page).getByTestId("side-playback-mode")).toHaveValue(
      mode,
    );
    await check(stage(page)).toHaveAttribute("data-playback-mode", mode);
    await ready(page);
  }
  async function actionReady(page, action) {
    await check(stage(page)).toHaveAttribute("data-action", action);
    await check(
      panel(page).getByTestId(`side-action-${action}`),
    ).toHaveAttribute("aria-pressed", "true");
    const count = Number(await stage(page).getAttribute("data-frame-count"));
    assert(Number.isInteger(count) && count > 0);
    await check(panel(page).getByTestId("side-frame")).toHaveAttribute(
      "max",
      String(count - 1),
    );
    return count;
  }
  async function pose(page, action = "idle", frame = 0, facing = "right") {
    if ((await stage(page).getAttribute("data-paused")) === "false")
      await panel(page).getByTestId("side-play-pause").click();
    await check(stage(page)).toHaveAttribute("data-paused", "true");
    await panel(page).getByTestId("side-action-idle").click();
    await actionReady(page, "idle");
    await panel(page).getByTestId(`side-facing-${facing}`).click();
    await check(stage(page)).toHaveAttribute("data-facing", facing);
    await panel(page).getByTestId(`side-action-${action}`).click();
    const count = await actionReady(page, action);
    assert(Number.isInteger(frame) && frame >= 0 && frame < count);
    for (const p of [frame === 0 && count > 1 ? 1 : 0, frame]) {
      await panel(page).getByTestId("side-frame").fill(String(p));
      await check(stage(page)).toHaveAttribute(
        "data-frame-position",
        String(p),
      );
      await check(panel(page).getByTestId("side-frame")).toHaveValue(String(p));
    }
    await check(stage(page)).toHaveAttribute("data-action", action);
    await check(stage(page)).toHaveAttribute("data-facing", facing);
    await check(stage(page)).toHaveAttribute("data-paused", "true");
    await ready(page);
  }
  async function download(page, id, path) {
    const pending = page.waitForEvent("download", { timeout: 360000 });
    await panel(page).getByTestId(id).click();
    const d = await pending;
    assert.equal(await d.failure(), null);
    await d.saveAs(path);
    await ready(page);
    return new Uint8Array(await readFile(path));
  }
  async function selection(page, expected) {
    await check
      .poll(async () =>
        JSON.parse(await stage(page).getAttribute("data-selection")),
      )
      .toEqual(expected);
  }
  for (const group of catalog.groups.filter((g) => g.character === "male")) {
    const id = `${group.character}-${group.collection}`,
      preset = group.presets.at(-1);
    const route = `/workbench.html?mode=side-view&character=${group.character}&collection=${group.collection}&look=${preset.id}`;
    let s = await open(id, route);
    let { page } = s;
    await ready(page);
    await selection(page, preset.selection);
    await check(panel(page).getByTestId("side-collection")).toHaveValue(
      group.collection,
    );
    assert.equal(
      new Set(s.requests).size,
      group.items.length,
      "Only the selected group archives should load",
    );
    const options = await panel(page)
      .getByTestId("side-collection")
      .locator("option")
      .evaluateAll((xs) => xs.map((x) => x.value));
    for (const old of ["material", "tailored", "core-daily"])
      assert(options.includes(old));
    for (const p of group.presets) {
      await panel(page).getByTestId(`side-look-${p.id}`).click();
      await ready(page);
      await selection(page, p.selection);
      await pose(page);
      await check(stage(page)).toHaveAttribute("data-frame-id", "0");
      const png = await download(
        page,
        "side-export-png",
        resolve(temp, `${p.id}-0.png`),
      );
      const evidence = await read(
        `docs/kling-studio-seam-finish/acceptance/${p.id}/frame-0-native.png`,
      );
      assert.equal(sha(png), sha(evidence));
      const nativeReport = nativeReports.get(p.id);
      const candidates = nativeReport.reviewFrameIds.filter((frame) =>
        nativeReport.visiblyChangedFrameIds.includes(frame),
      );
      assert(candidates.length > 0, `${p.id}: missing changed review frame`);
      const changedDownloads = [];
      for (const frameId of candidates) {
        let action = Object.keys(nativeReport.actions).find((name) =>
          nativeReport.actions[name].frames.includes(frameId),
        );
        let actions = nativeReport.actions;
        if (!action) {
          await playbackMode(page, "source");
          actions = nativeReport.sourceActions;
          action = Object.keys(actions).find((name) =>
            actions[name].frames.includes(frameId),
          );
        } else {
          await playbackMode(page, "single-jump");
        }
        assert(
          action,
          `${p.id}: native frame ${frameId} has no inspectable action`,
        );
        await pose(page, action, actions[action].frames.indexOf(frameId));
        await check(stage(page)).toHaveAttribute(
          "data-frame-id",
          String(frameId),
        );
        const png = await download(
          page,
          "side-export-png",
          resolve(temp, `${p.id}-${frameId}.png`),
        );
        assert.equal(
          sha(png),
          sha(
            await read(
              `docs/kling-studio-seam-finish/acceptance/${p.id}/frame-${frameId}-native.png`,
            ),
          ),
        );
        changedDownloads.push({
          frameId,
          pngSha256: sha(png),
          nativePngBytesExact: true,
        });
      }
      await playbackMode(page, "single-jump");
      const link = panel(page).getByTestId("studio-matching-original");
      await check(link).toHaveAttribute(
        "href",
        `./workbench.html?character=${group.character}&mode=wardrobe&outfit=${p.id}`,
      );
      report.selections.push({
        id: p.id,
        group: id,
        nativePngBytesExact: true,
        changedFrameDownloads: changedDownloads,
        allChangedReviewFramesPngBytesExact: true,
        pngSha256: sha(png),
        matchedOriginalHref: await link.getAttribute("href"),
      });
      console.log(`${id}: ${p.id} UI selection and native download exact`);
    }
    await stage(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: resolve(out, `${id}-desktop.png`) });
    await panel(page)
      .locator(".side-controls")
      .screenshot({ path: resolve(out, `${id}-controls.png`) });
    await page.setViewportSize({ width: 390, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await stage(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: resolve(out, `${id}-mobile.png`) });
    await page.setViewportSize({ width: 1440, height: 1050 });
    report.groups.push({
      id,
      lookCount: 8,
      embeddedItems: group.items.length,
      requestedNewArchives: new Set(s.requests).size,
      existingCollectionsRetained: true,
      mobileNoHorizontalOverflow: true,
      querySelectedRequestedLook: true,
    });
    if (group.collection === "studio-day") {
      await s.context.close();
      continue;
    }
    // Mix existing side-native hair with clothing and a different pair of trousers.
    const hairIds = await panel(page)
      .getByTestId("side-hair")
      .locator("option")
      .evaluateAll((xs) => xs.map((x) => x.value).filter(Boolean));
    assert(hairIds.length);
    await panel(page).getByTestId("side-hair").selectOption(hairIds[0]);
    await ready(page);
    await panel(page).getByTestId("side-hair-color").selectOption("espresso");
    await ready(page);
    if (group.character === "male") {
      await panel(page)
        .getByTestId("side-bottom")
        .selectOption("studio32-side-ochre-trousers-v1");
      await ready(page);
    }
    // A shoe edit must preserve the female full-body outfit.
    if (group.character === "female") {
      await panel(page).getByTestId("side-shoes").selectOption("");
      await ready(page);
      await selection(page, preset.selection);
    }
    await pose(page, "jump", 4, "left");
    const before = await download(
      page,
      "side-export-png",
      resolve(out, `${group.character}-mixed-jump-left.png`),
    );
    const projectPath = resolve(temp, `${group.character}.wardrobe.zip`),
      saved = await download(page, "side-save-project", projectPath);
    let project = await importWardrobeProject(saved);
    assert.equal(project.document.appearance.hairId, hairIds[0]);
    assert.equal(project.document.appearance.hairColor, "espresso");
    assert.equal(project.items.length, group.items.length);
    const selectionBefore = project.document.selection;
    const renderer = await createWardrobeCompositor(project);
    try {
      const hashes = new Map(
        renderer.sourceManifest.frames.map((f) => [
          f.id,
          sha(renderer.renderFrame(f.id).pixels),
        ]),
      );
      const motion = resolveGameplayMotion(
        project.archive.manifest,
        project.document.sourceSha256,
        project.archive.config,
      );
      assert(motion);
      assert.equal(motion.actions.jump.loop, false);
      await s.context.close();
      s = await open(`${id}-reopened`, route);
      page = s.page;
      await ready(page);
      await panel(page)
        .getByTestId("side-project-input")
        .setInputFiles(projectPath);
      await ready(page);
      await selection(page, selectionBefore);
      await check(panel(page).getByTestId("side-hair")).toHaveValue(hairIds[0]);
      await check(panel(page).getByTestId("side-hair-color")).toHaveValue(
        "espresso",
      );
      for (const [key, value] of Object.entries({
        "data-action": "jump",
        "data-facing": "left",
        "data-paused": "true",
        "data-frame-position": "4",
      }))
        await check(stage(page)).toHaveAttribute(key, value);
      const reopened = await download(
        page,
        "side-export-png",
        resolve(temp, `${group.character}-reopened.png`),
      );
      assert.equal(sha(reopened), sha(before));
      await stage(page).screenshot({
        path: resolve(out, `${group.character}-mixed-reopened-stage.png`),
      });
      const baked = await download(
        page,
        "side-export-pack",
        resolve(temp, `${group.character}.character.zip`),
      );
      let pack = readPortableCharacterPackArchive(baked);
      assert.deepEqual(pack.manifest.animations, motion.actions);
      assert.deepEqual(readGameplayMotion(pack.manifest, pack.config), motion);
      assert.deepEqual(pack.manifest.anchor, renderer.manifest.anchor);
      const pages = [pack.png, ...(pack.additionalPngs ?? [])];
      const checked = new Set();
      for (let n = 0; n < pages.length; n++) {
        let atlas = decodeSourceRgbaPng(pages[n]);
        for (const f of pack.manifest.frames.filter(
          (f) => (f.page ?? 0) === n,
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
          assert.equal(sha(pixels), hashes.get(f.id));
          checked.add(f.id);
        }
        atlas = null;
        global.gc?.();
      }
      assert.equal(checked.size, hashes.size);
      report.roundTrips.push({
        character: group.character,
        selection: selectionBefore,
        appearance: project.document.appearance,
        embeddedItems: project.items.length,
        savedProjectBytes: saved.length,
        savedProjectSha256: sha(saved),
        freshContextNativePngExact: true,
        pausedJumpLeftFrame4Restored: true,
        allIndependentPackFramesPixelExact: checked.size,
        anchorAndMotionExact: true,
        packBytes: baked.length,
        packSha256: sha(baked),
      });
      pack = null;
    } finally {
      renderer.dispose();
      project = null;
    }
    // Follow the reverse link, then the original view's matched-side link.
    await panel(page).getByTestId(`side-look-${preset.id}`).click();
    await ready(page);
    const originalHref = await panel(page)
      .getByTestId("studio-matching-original")
      .getAttribute("href");
    await s.context.close();
    const original = await open(
      `${id}-original`,
      originalHref.replace(/^\.\//, "/"),
    );
    const ward = original.page.locator("#wardrobe-panel");
    const originalPreset = originalCatalog.characters
      .find((c) => c.key === group.character)
      .presets.find((p) => p.id === preset.id);
    assert(originalPreset);
    for (const [slot, label] of Object.entries({
      top: "Top",
      bottom: "Bottom",
      fullBody: "Dress / one-piece",
      shoes: "Shoes",
    }))
      await check(ward.getByLabel(label, { exact: true })).toHaveValue(
        originalPreset.selection[slot] ?? "",
      );
    const sideLink = ward.getByTestId("studio-matching-side");
    await check(sideLink).toBeVisible();
    const sideHref = await sideLink.getAttribute("href");
    const parsed = new URL(sideHref, origin);
    assert.equal(parsed.searchParams.get("look"), preset.id);
    assert.equal(parsed.searchParams.get("collection"), group.collection);
    assert.equal(parsed.searchParams.get("character"), group.character);
    report.links.push({
      character: group.character,
      preset: preset.id,
      originalHref,
      sideHref,
      originalQuerySelectionExact: true,
    });
    await original.context.close();
    global.gc?.();
    await persist();
  }
  // Build explicit compatibility fixtures from immutable V1–V4 catalogs.
  // They are current serialized fixtures containing the old bytes, not claimed
  // historical user-save files. Fresh sessions load V5; imports fetch no replacements.
  report.legacyEditions = [];
  for (const folder of [
    "kling-studio-side",
    "kling-studio-shoulders",
    "kling-studio-cuffs",
    "kling-studio-pose-fit",
  ]) {
    const legacyId = "studio32-celestial-chart";
    const historicalCatalogPath = `docs/${folder}/catalog.json`;
    const historical = JSON.parse(
      await readFile(resolve(root, historicalCatalogPath), "utf8"),
    );
    const group = historical.groups.find(
      (row) => row.character === "male" && row.collection === "studio-evening",
    );
    const preset = group.presets.find((row) => row.id === legacyId);
    assert(preset);
    const source = await read(
      "docs/kling-side-workspace/assets/male.source.zip",
    );
    const registration = await read(
      "artwork/kling-side-expansion/templates/male.registration.json",
    );
    assert.equal(sha(source), group.sourceSha256);
    assert.equal(sha(registration), group.registrationSha256);
    const banks = await Promise.all(
      group.items.map(async (item) => {
        const bytes = await read(item.url);
        assert.equal(
          sha(bytes),
          item.sha256,
          `${folder}: historical bank changed`,
        );
        return bytes;
      }),
    );
    let legacyProject = await createWardrobeProject(
      source,
      registration,
      banks,
    );
    for (const [slot, item] of Object.entries(preset.selection))
      legacyProject = selectWardrobeGarment(legacyProject, slot, item);
    const legacyRenderer = await createWardrobeCompositor(legacyProject);
    let expectedPngSha256;
    const expectedFrames = new Map();
    try {
      const { encodeSourceRgbaPng } = await server.ssrLoadModule(
        "/src/core/baked-source.ts",
      );
      expectedPngSha256 = sha(
        encodeSourceRgbaPng(legacyRenderer.renderFrame(0)),
      );
      for (const frame of legacyRenderer.sourceManifest.frames)
        expectedFrames.set(
          frame.id,
          sha(legacyRenderer.renderFrame(frame.id).pixels),
        );
    } finally {
      legacyRenderer.dispose();
    }
    const fixture = await exportWardrobeProject(legacyProject);
    const path = resolve(temp, `${folder}-compatibility.wardrobe.zip`);
    await writeFile(path, fixture);
    const session = await open(
      folder,
      `/workbench.html?mode=side-view&character=male&collection=studio-evening&look=${legacyId}`,
    );
    await ready(session.page);
    session.requests.length = 0;
    await panel(session.page)
      .getByTestId("side-project-input")
      .setInputFiles(path);
    await ready(session.page);
    await selection(session.page, preset.selection);
    await panel(session.page).getByTestId(`side-look-${legacyId}`).click();
    await ready(session.page);
    await pose(session.page);
    const png = await download(
      session.page,
      "side-export-png",
      resolve(temp, `${folder}.png`),
    );
    assert.equal(sha(png), expectedPngSha256);
    const resaved = await download(
      session.page,
      "side-save-project",
      resolve(temp, `${folder}-resaved.wardrobe.zip`),
    );
    const reopened = await importWardrobeProject(resaved);
    assert.deepEqual(reopened.source, legacyProject.source);
    assert.deepEqual(
      reopened.registrationBytes,
      legacyProject.registrationBytes,
    );
    assert.deepEqual(
      reopened.document.selection,
      legacyProject.document.selection,
    );
    for (const item of legacyProject.items) {
      const copy = reopened.items.find(
        (candidate) => candidate.manifest.id === item.manifest.id,
      );
      assert(copy);
      assert.deepEqual(copy.bytes, item.bytes);
    }
    const reopenedRenderer = await createWardrobeCompositor(reopened);
    try {
      for (const [frameId, hash] of expectedFrames)
        assert.equal(
          sha(reopenedRenderer.renderFrame(frameId).pixels),
          hash,
          `${folder}: re-saved frame ${frameId}`,
        );
    } finally {
      reopenedRenderer.dispose();
    }
    // The legacy project must also bake its own old cloth, even while the
    // fresh catalog offers V5. Verify actual-button output independently.
    const legacyPackBytes = await download(
      session.page,
      "side-export-pack",
      resolve(temp, `${folder}.character.zip`),
    );
    const legacyPack = readPortableCharacterPackArchive(legacyPackBytes);
    const motion = resolveGameplayMotion(
      reopened.archive.manifest,
      reopened.document.sourceSha256,
      reopened.archive.config,
    );
    assert(motion);
    assert.deepEqual(legacyPack.manifest.animations, motion.actions);
    assert.deepEqual(
      readGameplayMotion(legacyPack.manifest, legacyPack.config),
      motion,
    );
    assert.deepEqual(
      legacyPack.manifest.anchor,
      reopened.archive.manifest.anchor,
    );
    assert.deepEqual(
      legacyPack.manifest.frames,
      reopened.archive.manifest.frames,
    );
    assert.deepEqual(
      legacyPack.config.derivation.frames,
      reopened.archive.config.derivation.frames,
    );
    const checkedLegacy = new Set();
    const legacyPages = [legacyPack.png, ...(legacyPack.additionalPngs ?? [])];
    for (const [pageIndex, png] of legacyPages.entries()) {
      const atlas = decodeSourceRgbaPng(png);
      for (const frame of legacyPack.manifest.frames.filter(
        (frame) => (frame.page ?? 0) === pageIndex,
      )) {
        const pixels = new Uint8Array(frame.width * frame.height * 4);
        for (let y = 0; y < frame.height; y++)
          pixels.set(
            atlas.pixels.subarray(
              ((frame.y + y) * atlas.width + frame.x) * 4,
              ((frame.y + y) * atlas.width + frame.x + frame.width) * 4,
            ),
            y * frame.width * 4,
          );
        assert.equal(
          sha(pixels),
          expectedFrames.get(frame.id),
          `${folder}: independent exported frame ${frame.id}`,
        );
        checkedLegacy.add(frame.id);
      }
    }
    assert.equal(checkedLegacy.size, 107);
    assert.equal(session.requests.length, 0);
    report.legacyEditions.push({
      folder,
      fixtureProvenance:
        "Constructed from immutable historical catalog and exact embedded banks using the current serializer; not an original user-save file.",
      catalogSha256: sha(await read(historicalCatalogPath)),
      fixtureSha256: sha(fixture),
      savedAgainSha256: sha(resaved),
      embeddedAssetsByteExact: true,
      resavedNativeFramesPixelExact: expectedFrames.size,
      allIndependentPackFramesPixelExact: checkedLegacy.size,
      packSha256: sha(legacyPackBytes),
      nativePngExact: true,
      presetSelectable: true,
      newClothingRequests: 0,
    });
    await session.context.close();
    console.log(
      `${folder}: old embedded artwork retained through UI selection, re-save and 107 exported frames`,
    );
    await persist();
    global.gc?.();
  }
  assert.equal(report.legacyEditions.length, 4);
  assert.equal(report.selections.length, 16);
  assert.equal(report.roundTrips.length, 1);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.httpErrors, []);
  assert.deepEqual(await fingerprint(), report.codeSha256);
  report.passed = true;
  report.finishedAt = new Date().toISOString();
  await persist();
  console.log(JSON.stringify({ passed: true, selections: 16, roundTrips: 1 }));
} catch (e) {
  report.failure = String(e.stack ?? e);
  await persist();
  throw e;
} finally {
  await browser?.close();
  await server.close();
}
