import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import catalog from "../../docs/kling-studio-seam-finish/catalog.json" with { type: "json" };
import previousCatalog from "../../docs/kling-studio-pose-fit/catalog.json" with { type: "json" };
import { encodeSourceRgbaPng } from "../../src/core/baked-source";
import { createWardrobeCompositor } from "../../src/wardrobe/compositor";
import type { WardrobeSlot } from "../../src/wardrobe/contract";
import {
  createWardrobeProject,
  exportWardrobeProject,
  importWardrobeProject,
  selectWardrobeGarment,
  updateWardrobePreview,
} from "../../src/wardrobe/project";

const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const local = async (path: string) =>
  new Uint8Array(await readFile(resolve(path.replace(/^\//, ""))));
const panel = (page: Page) =>
  page.locator('[data-testid="side-session"][data-active="true"]');
const check = expect.configure({ timeout: 180_000 });
async function ready(page: Page) {
  await check(panel(page).getByTestId("side-playground")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await check(panel(page).getByRole("alert")).toHaveCount(0);
}
async function download(page: Page, button: Locator) {
  const next = page.waitForEvent("download", { timeout: 180_000 });
  await button.click();
  const result = await next;
  expect(await result.failure()).toBeNull();
  const bytes = new Uint8Array(await readFile((await result.path())!));
  await ready(page);
  return bytes;
}

test("real mixed Studio project preserves its selected edition, series and late source pose through UI save/reopen", async ({
  page,
}) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(180_000);
  const day = catalog.groups.find(
    (group) => group.character === "male" && group.collection === "studio-day",
  )!;
  const evening = catalog.groups.find(
    (group) =>
      group.character === "male" && group.collection === "studio-evening",
  )!;
  const dayLook = day.presets.find(
    (preset) => preset.id === "studio32-chalk-sailor",
  )!;
  const eveningLook = evening.presets.find(
    (preset) => preset.id === "studio32-celestial-chart",
  )!;
  const previousEvening = previousCatalog.groups.find(
    (group) =>
      group.character === "male" && group.collection === "studio-evening",
  )!;
  const previousLook = previousEvening.presets.find(
    (preset) => preset.id === eveningLook.id,
  )!;
  const previousTop = previousEvening.items.find(
    (item) => item.id === previousLook.selection.top,
  )!;
  expect(dayLook.selection.top).toMatch(/-v5$/);
  expect(eveningLook.selection.top).toMatch(/-v5$/);
  expect(previousTop.id).toMatch(/-v4$/);
  const wanted = new Set(
    [
      ...Object.values(dayLook.selection),
      ...Object.values(eveningLook.selection),
    ].filter(Boolean),
  );
  const items = [
    ...new Map(
      [...day.items, ...evening.items]
        .filter((item) => wanted.has(item.id))
        .map((item) => [item.id, item]),
    ).values(),
    previousTop,
  ];
  const source = await local(
    "docs/kling-side-workspace/assets/male.source.zip",
  );
  const registration = await local(
    "artwork/kling-side-expansion/templates/male.registration.json",
  );
  expect(sha(source)).toBe(evening.sourceSha256);
  expect(sha(registration)).toBe(evening.registrationSha256);
  const banks = await Promise.all(
    items.map(async (item) => {
      const bytes = await local(item.url);
      expect(sha(bytes), item.id).toBe(item.sha256);
      return bytes;
    }),
  );
  let project = await createWardrobeProject(source, registration, banks);
  for (const [slot, id] of Object.entries(eveningLook.selection))
    project = selectWardrobeGarment(project, slot as WardrobeSlot, id);
  const frameId = 80;
  const position =
    project.archive.manifest.animations.jump!.frames.indexOf(frameId);
  expect(position).toBeGreaterThan(0);
  project = updateWardrobePreview(project, {
    action: "jump",
    facing: "left",
    position,
  });
  const fixture = await exportWardrobeProject(project);
  const compositor = await createWardrobeCompositor(project);
  let expectedPng: Uint8Array;
  try {
    const frame = compositor.renderFrame(frameId);
    const mirrored = new Uint8Array(frame.pixels.length);
    for (let y = 0; y < frame.height; y++)
      for (let x = 0; x < frame.width; x++) {
        const start = (y * frame.width + x) * 4;
        mirrored.set(
          frame.pixels.subarray(start, start + 4),
          (y * frame.width + frame.width - 1 - x) * 4,
        );
      }
    expectedPng = encodeSourceRgbaPng({ ...frame, pixels: mirrored });
  } finally {
    compositor.dispose();
  }
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/\/studio32-side-[^/]+\.zip(?:\?|$)/.test(request.url()))
      requests.push(request.url());
  });
  const route =
    "/workbench.html?mode=side-view&character=male&collection=tailored";
  const importMixed = async (bytes: Uint8Array) => {
    requests.length = 0;
    await panel(page)
      .getByTestId("side-project-input")
      .setInputFiles({
        name: "studio-mixed.wardrobe.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(bytes),
      });
    await check(panel(page).getByTestId("side-top")).toHaveValue(
      eveningLook.selection.top!,
    );
    await ready(page);
    const stage = panel(page).getByTestId("side-stage");
    await check(panel(page).getByTestId("side-collection")).toHaveValue(
      "studio-evening",
    );
    await check(
      panel(page).getByTestId(`side-look-${eveningLook.id}`),
    ).toHaveAttribute("aria-pressed", "true");
    await check(
      panel(page).getByTestId("studio-matching-original"),
    ).toHaveAttribute(
      "href",
      `./workbench.html?character=male&mode=wardrobe&outfit=${eveningLook.id}`,
    );
    await check(panel(page).getByTestId("side-playback-mode")).toHaveValue(
      "source",
    );
    for (const [key, value] of Object.entries({
      "data-action": "jump",
      "data-frame-id": String(frameId),
      "data-frame-position": String(position),
      "data-facing": "left",
      "data-paused": "true",
      "data-playback-mode": "source",
    }))
      await check(stage).toHaveAttribute(key, value);
    await check
      .poll(async () =>
        JSON.parse((await stage.getAttribute("data-selection"))!),
      )
      .toEqual(eveningLook.selection);
    expect(requests).toEqual([]);
  };
  await page.goto(route);
  await ready(page);
  await importMixed(fixture);
  const beforeSavePng = await download(
    page,
    panel(page).getByTestId("side-export-png"),
  );
  expect(sha(beforeSavePng)).toBe(sha(expectedPng));
  const saved = await download(
    page,
    panel(page).getByTestId("side-save-project"),
  );
  const reopened = await importWardrobeProject(saved);
  expect(reopened.document.preview).toEqual(project.document.preview);
  expect(reopened.document.selection).toEqual(eveningLook.selection);
  // Native byte comparison avoids materializing millions of indexed keys.
  expect(Buffer.compare(reopened.source, source)).toBe(0);
  expect(Buffer.compare(reopened.registrationBytes, registration)).toBe(0);
  expect(reopened.items.map((item) => item.manifest.id)).toEqual(
    project.items.map((item) => item.manifest.id),
  );
  for (const original of project.items) {
    const copy = reopened.items.find(
      (item) => item.manifest.id === original.manifest.id,
    )!;
    expect(
      Buffer.compare(copy.bytes, original.bytes),
      original.manifest.id,
    ).toBe(0);
  }
  await page.reload();
  await ready(page);
  await importMixed(saved);
  const reopenedPng = await download(
    page,
    panel(page).getByTestId("side-export-png"),
  );
  expect(sha(reopenedPng)).toBe(sha(expectedPng));
  const resaved = await download(
    page,
    panel(page).getByTestId("side-save-project"),
  );
  expect(sha(resaved)).toBe(sha(saved));

  await panel(page)
    .getByTestId("side-top")
    .selectOption(dayLook.selection.top!);
  await ready(page);
  await check(panel(page).getByTestId("side-top")).toHaveValue(
    dayLook.selection.top!,
  );
  await check(panel(page).getByTestId("side-collection")).toHaveValue(
    "studio-day",
  );
  await check(
    panel(page).getByTestId(`side-look-${dayLook.id}`),
  ).toHaveAttribute("aria-pressed", "true");
  await check(
    panel(page).getByTestId("studio-matching-original"),
  ).toHaveAttribute(
    "href",
    `./workbench.html?character=male&mode=wardrobe&outfit=${dayLook.id}`,
  );
  expect(requests).toEqual([]);
  // With both evening editions embedded, an explicit old-edition choice must
  // remain the pressed preset instead of being silently promoted to V5.
  await panel(page).getByTestId("side-top").selectOption(previousTop.id);
  await ready(page);
  await check(panel(page).getByTestId("side-top")).toHaveValue(previousTop.id);
  await check(panel(page).getByTestId("side-collection")).toHaveValue(
    "studio-evening",
  );
  await check(
    panel(page).getByTestId(`side-look-${eveningLook.id}`),
  ).toHaveAttribute("aria-pressed", "true");
  await panel(page).getByTestId(`side-look-${eveningLook.id}`).click();
  await ready(page);
  await check(panel(page).getByTestId("side-top")).toHaveValue(previousTop.id);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
