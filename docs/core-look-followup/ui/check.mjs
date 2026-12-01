// Run only after the final production build is served at CORE_UI_ORIGIN.
// No browser routes, test fixtures, or application state are injected.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const out = resolve(root, "docs/core-look-followup/ui");
const downloads = "/tmp/core-look-followup/ui-downloads";
const origin = process.env.CORE_UI_ORIGIN ?? "http://127.0.0.1:5192";
const check = expect.configure({ timeout: 180000 });
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const local = (path) => resolve(root, path.replace(/^\//, ""));
const bytes = async (path) => new Uint8Array(await readFile(path));
const cases = [
  {
    look: "female-original-day",
    presetId: "day-raised-collar",
    id: "core-coral-raised-collar-v1",
  },
  {
    look: "female-original-wedding",
    presetId: "wedding-raised-collar",
    id: "core-ivory-raised-collar-v1",
  },
];
const codePaths = [
  "dist/workbench.html",
  "docs/kling-wardrobe/catalog.json",
  "src/wardrobe/compositor.ts",
  "src/wardrobe/project.ts",
  "src/wardrobe/neckline-permissions.ts",
  "src/wardrobe/protection.ts",
  "artwork/core-look-followup/neckline/female-core-collar-occlusion-v1.json",
  "src/appearance/render.ts",
  "src/core/baked-source.ts",
];
const fingerprint = async () =>
  Object.fromEntries(
    await Promise.all(
      codePaths.map(async (path) => [path, sha(await readFile(local(path)))]),
    ),
  );
const report = {
  format: "gathria-raised-collar-real-ui-check",
  version: 1,
  startedAt: new Date().toISOString(),
  origin,
  codeSha256: await fingerprint(),
  cases: [],
  pageErrors: [],
  httpErrors: [],
  scope:
    "Actual production UI deep links for both female raised-collar presets; source jump frame90 original head and soft-bob/joyful-v2 mix; actual downloaded project/PNG/CharacterPack; fresh browser context import; independent player import. No mocked resources.",
};
const catalog = JSON.parse(
  await readFile(local("docs/kling-wardrobe/catalog.json"), "utf8"),
);
const female = catalog.characters.find((c) => c.key === "female");
await mkdir(out, { recursive: true });
await mkdir(downloads, { recursive: true });
const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
});
let browser;
try {
  const { importWardrobeProject, selectWardrobeAppearance } =
    await server.ssrLoadModule("/src/wardrobe/project.ts");
  const { createWardrobeCompositor } = await server.ssrLoadModule(
    "/src/wardrobe/compositor.ts",
  );
  const { readPortableCharacterPackArchive } =
    await server.ssrLoadModule("/src/core/pack.ts");
  const { decodeSourceRgbaPng } = await server.ssrLoadModule(
    "/src/core/baked-source.ts",
  );
  const { readGameplayMotion, resolveGameplayMotion } =
    await server.ssrLoadModule("/src/core/gameplay-motion.ts");
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--disable-dev-shm-usage"],
  });
  report.browser = await browser.version();
  const newPage = async (id) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1080 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(180000);
    page.on("pageerror", (e) =>
      report.pageErrors.push({ id, message: e.message }),
    );
    page.on("response", (r) => {
      if (r.status() >= 400)
        report.httpErrors.push({ id, status: r.status(), url: r.url() });
    });
    return { context, page };
  };
  const save = async (page, button, name) => {
    const pending = page.waitForEvent("download", { timeout: 240000 });
    await button.click();
    const download = await pending;
    assert.equal(await download.failure(), null);
    const path = resolve(downloads, name);
    await download.saveAs(path);
    return path;
  };
  const capture = async (page, locator, file) => {
    const path = resolve(out, file);
    await (locator ?? page).screenshot({ path });
    return { file, sha256: sha(await readFile(path)) };
  };
  const canvasSha = (canvas) =>
    canvas.evaluate(async (c) => {
      const pixels = c
        .getContext("2d")
        .getImageData(0, 0, c.width, c.height).data;
      const digest = new Uint8Array(
        await crypto.subtle.digest("SHA-256", pixels),
      );
      return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
    });
  // The visible stage copies an ImageData canvas into a second canvas. Compare
  // through that same browser premultiplication path; native PNG bytes are
  // checked separately below without Canvas's partial-alpha rounding.
  const stageSha = (page, image) =>
    page.evaluate(
      async ({ width, height, rgba }) => {
        const pixels = Uint8ClampedArray.from(atob(rgba), (c) =>
          c.charCodeAt(0),
        );
        const source = document.createElement("canvas");
        source.width = width;
        source.height = height;
        source
          .getContext("2d")
          .putImageData(new ImageData(pixels, width, height), 0, 0);
        const stage = document.createElement("canvas");
        stage.width = width;
        stage.height = height;
        const context = stage.getContext("2d");
        context.drawImage(source, 0, 0);
        const actual = context.getImageData(0, 0, width, height).data;
        const digest = new Uint8Array(
          await crypto.subtle.digest("SHA-256", actual),
        );
        return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
      },
      {
        width: image.width,
        height: image.height,
        rgba: Buffer.from(image.pixels).toString("base64"),
      },
    );
  const pausedFrame90 = async (panel) => {
    const pause = panel.getByRole("button", {
      name: "Pause wardrobe animation",
      exact: true,
    });
    if (await pause.count()) await pause.click();
    await panel
      .getByLabel("Wardrobe action", { exact: true })
      .selectOption("jump");
    await panel
      .getByLabel("Wardrobe facing", { exact: true })
      .selectOption("right");
    await panel.getByLabel("Wardrobe frame", { exact: true }).fill("7");
    const canvas = panel.getByTestId("wardrobe-preview");
    await check(canvas).toHaveAttribute("data-frame-id", "90");
    await check(canvas).toHaveAttribute("data-rendered-frame-id", "90");
    await check(canvas).toHaveAttribute("data-action", "jump");
    await check(canvas).toHaveAttribute("data-facing", "right");
    return canvas;
  };
  const selected = async (panel, id, mixed) => {
    await check(
      panel.getByLabel("Dress / one-piece", { exact: true }),
    ).toHaveValue(id);
    for (const label of ["Top", "Bottom", "Shoes"])
      await check(panel.getByLabel(label, { exact: true })).toHaveValue("");
    await check(panel.getByLabel("Hairstyle", { exact: true })).toHaveValue(
      mixed ? "soft-bob" : "",
    );
    await check(panel.getByLabel("Face", { exact: true })).toHaveValue(
      mixed ? "joyful-v2" : "",
    );
    await check(panel.getByRole("alert")).toHaveCount(0);
  };
  for (const entry of cases) {
    const screenshots = [];
    const initial = await newPage(entry.look);
    await initial.page.goto(
      `${origin}/workbench.html?character=female&mode=wardrobe&look=${entry.look}`,
    );
    const panel = initial.page.locator("#wardrobe-panel");
    await check(panel.getByRole("status")).toContainText("selected");
    await selected(panel, entry.id, false);
    assert.equal(new URL(initial.page.url()).searchParams.has("look"), false);
    let canvas = await pausedFrame90(panel);
    const plainPngPath = await save(
      initial.page,
      panel.getByRole("button", { name: "Save current PNG", exact: true }),
      `${entry.look}-native90-original-head.png`,
    );
    const plainPng = decodeSourceRgbaPng(await bytes(plainPngPath));
    await check
      .poll(() => canvasSha(canvas))
      .toBe(await stageSha(initial.page, plainPng));
    screenshots.push(
      await capture(
        initial.page,
        canvas,
        `${entry.look}-native90-original-head-canvas.png`,
      ),
    );
    await panel
      .getByLabel("Hairstyle", { exact: true })
      .selectOption("soft-bob");
    await check(panel.getByRole("status")).toContainText("Appearance updated");
    await check(panel.getByLabel("Hairstyle", { exact: true })).toHaveValue(
      "soft-bob",
    );
    await panel.getByLabel("Face", { exact: true }).selectOption("joyful-v2");
    await check(panel.getByLabel("Face", { exact: true })).toHaveValue(
      "joyful-v2",
    );
    canvas = await pausedFrame90(panel);
    await selected(panel, entry.id, true);
    const projectPath = await save(
      initial.page,
      panel.getByRole("button", { name: /Save wardrobe/ }),
      `${entry.look}.wardrobe.zip`,
    );
    const pngPath = await save(
      initial.page,
      panel.getByRole("button", { name: "Save current PNG", exact: true }),
      `${entry.look}-native90-mixed.png`,
    );
    // These bytes came from the UI, not a separately generated substitute.
    const reopened = await importWardrobeProject(await bytes(projectPath));
    assert.deepEqual(reopened.document.selection, {
      top: null,
      bottom: null,
      fullBody: entry.id,
      shoes: null,
    });
    assert.equal(reopened.document.version, 2);
    assert.equal(reopened.document.appearance.hairId, "soft-bob");
    assert.equal(reopened.document.appearance.faceId, "joyful-v2");
    assert.deepEqual(reopened.document.preview, {
      action: "jump",
      facing: "right",
    });
    assert.equal(reopened.archive.manifest.animations.jump.frames[7], 90);
    const bank = female.items.find((i) => i.id === entry.id);
    assert.equal(
      reopened.items.find((i) => i.manifest.id === entry.id).sha256,
      bank.sha256,
    );
    const renderer = await createWardrobeCompositor(reopened);
    const plainRenderer = await createWardrobeCompositor(
      selectWardrobeAppearance(reopened, { hairId: null, faceId: null }),
    );
    try {
      const expected = renderer.renderFrame(90),
        plainExpected = plainRenderer.renderFrame(90);
      const downloaded = decodeSourceRgbaPng(await bytes(pngPath));
      assert.equal(sha(plainPng.pixels), sha(plainExpected.pixels));
      assert.equal(sha(downloaded.pixels), sha(expected.pixels));
      assert.equal(downloaded.width, expected.width);
      assert.equal(downloaded.height, expected.height);
      const expectedStageSha256 = await stageSha(initial.page, expected);
      await check.poll(() => canvasSha(canvas)).toBe(expectedStageSha256);
      screenshots.push(
        await capture(
          initial.page,
          canvas,
          `${entry.look}-native90-mixed-canvas.png`,
        ),
      );
      screenshots.push(
        await capture(initial.page, panel, `${entry.look}-mixed-workbench.png`),
      );
      await initial.context.close();

      // An independent browser context has no saved UI session or asset cache.
      const fresh = await newPage(`${entry.look}-reopened`);
      await fresh.page.goto(
        `${origin}/workbench.html?character=female&mode=wardrobe`,
      );
      const freshPanel = fresh.page.locator("#wardrobe-panel");
      await check(
        freshPanel.getByLabel("Dress / one-piece", { exact: true }),
      ).toBeEnabled();
      await freshPanel
        .getByLabel("Open wardrobe project file", { exact: true })
        .setInputFiles(projectPath);
      await check(freshPanel.getByRole("status")).toContainText(
        "Saved outfit and action settings restored",
      );
      await selected(freshPanel, entry.id, true);
      await check(
        freshPanel.getByLabel("Wardrobe action", { exact: true }),
      ).toHaveValue("jump");
      await check(
        freshPanel.getByLabel("Wardrobe facing", { exact: true }),
      ).toHaveValue("right");
      const freshCanvas = await pausedFrame90(freshPanel);
      await check.poll(() => canvasSha(freshCanvas)).toBe(expectedStageSha256);
      screenshots.push(
        await capture(
          fresh.page,
          freshCanvas,
          `${entry.look}-fresh-reopen-canvas.png`,
        ),
      );
      const packPath = await save(
        fresh.page,
        freshPanel.getByRole("button", {
          name: "Export CharacterPack",
          exact: true,
        }),
        `${entry.look}.character.zip`,
      );
      const pack = readPortableCharacterPackArchive(await bytes(packPath));
      assert.deepEqual(
        pack.manifest.animations,
        reopened.archive.manifest.animations,
      );
      assert.deepEqual(pack.manifest.anchor, renderer.manifest.anchor);
      assert.deepEqual(
        readGameplayMotion(pack.manifest, pack.config),
        resolveGameplayMotion(
          reopened.archive.manifest,
          reopened.document.sourceSha256,
          reopened.archive.config,
        ),
      );
      assert.ok(
        JSON.stringify(pack.config).includes("authored-collar-coverage"),
      );
      let checkedFrames = 0;
      const pages = [pack.png, ...(pack.additionalPngs ?? [])];
      for (let pi = 0; pi < pages.length; pi++) {
        const atlas = decodeSourceRgbaPng(pages[pi]);
        for (const frame of pack.manifest.frames.filter(
          (f) => (f.page ?? 0) === pi,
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
          assert.equal(sha(pixels), sha(renderer.renderFrame(frame.id).pixels));
          checkedFrames++;
        }
      }
      assert.equal(checkedFrames, reopened.archive.manifest.frames.length);
      await fresh.context.close();
      const playerSession = await newPage(`${entry.look}-player`);
      await playerSession.page.goto(`${origin}/player.html`);
      await playerSession.page.locator("#player-zip").setInputFiles(packPath);
      await check(playerSession.page.getByRole("status")).toContainText(
        "Loaded:",
      );
      const playerPause = playerSession.page.getByRole("button", {
        name: "Pause animation",
        exact: true,
      });
      if (await playerPause.count()) await playerPause.click();
      await playerSession.page
        .getByRole("button", { name: "Jump", exact: true })
        .click();
      await playerSession.page
        .getByRole("button", { name: "Right", exact: true })
        .click();
      await playerSession.page.locator("#player-frame").fill("7");
      const playerCanvas = playerSession.page.getByTestId("consumer-canvas");
      await check(playerCanvas).toHaveAttribute("data-frame-id", "90");
      screenshots.push(
        await capture(
          playerSession.page,
          playerCanvas,
          `${entry.look}-independent-player-native90.png`,
        ),
      );
      await playerSession.context.close();
      report.cases.push({
        ...entry,
        sourceFrameId: 90,
        appearance: reopened.document.appearance,
        exactBankSha256: bank.sha256,
        originalHeadPngMatchesCompositor: true,
        mixedPngMatchesCompositor: true,
        mixedNativeRgbaSha256: sha(expected.pixels),
        mixedUiCanvasRgbaSha256: expectedStageSha256,
        freshContextReopenCanvasExact: true,
        actualUiPackAllFramesPixelExact: checkedFrames,
        actualUiPackAnimationAnchorGameplayExact: true,
        independentPlayerLoadedFrame90: true,
        screenshots,
        downloads: await Promise.all(
          [plainPngPath, projectPath, pngPath, packPath].map(async (path) => {
            const b = await readFile(path);
            return { path, bytes: b.length, sha256: sha(b) };
          }),
        ),
      });
      console.log(
        JSON.stringify({
          passed: entry.look,
          actualUiExportFrames: checkedFrames,
          freshReopenExact: true,
        }),
      );
    } finally {
      renderer.dispose();
      plainRenderer.dispose();
    }
  }
  assert.deepEqual(report.pageErrors, []);
  assert.deepEqual(report.httpErrors, []);
  assert.deepEqual(
    await fingerprint(),
    report.codeSha256,
    "Input files changed during browser verification",
  );
  report.passed = true;
  report.completedAt = new Date().toISOString();
  report.limitations =
    "Checks both new original-female collar presets with one explicit hair/face combination; not every appearance permutation or side-view outfit. Independent player draws its own guides/scale; its screenshot is separate visual evidence, while actual pack native pixels are verified against the compositor for every frame.";
  await writeFile(
    resolve(out, "report.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
} catch (error) {
  report.error = String(error);
  report.passed = false;
  const active = browser
    ?.contexts()
    .flatMap((c) => c.pages())
    .at(-1);
  if (active && !active.isClosed()) {
    await active
      .screenshot({ path: resolve(out, "failure.png"), fullPage: true })
      .catch(() => {});
    report.failureUrl = active.url();
    report.failureBody = await active
      .locator("body")
      .innerText()
      .catch(() => "");
  }
  await writeFile(
    resolve(out, "failure.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  throw error;
} finally {
  await browser?.close();
  await server.close();
}
