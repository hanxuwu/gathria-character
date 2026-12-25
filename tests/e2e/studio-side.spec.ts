import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { parseGIF, decompressFrames } from "gifuct-js";
import { unzipSync } from "fflate";
import catalog from "../../docs/kling-studio-detail-fit/catalog.json" with { type: "json" };
const side = (page: Page) =>
  page.locator('[data-testid="side-session"][data-active="true"]');
async function ready(page: Page) {
  await expect(side(page).getByTestId("side-playground")).toHaveAttribute(
    "aria-busy",
    "false",
    { timeout: 180000 },
  );
  await expect(side(page).getByRole("alert")).toHaveCount(0);
}

test("a new Studio shirt retains the second source jump and its GIF timing across reload", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const look = "studio32-chalk-sailor";
  const top = "studio32-side-chalk-sailor-v7";
  const stage = side(page).getByTestId("side-stage");
  const download = async (id: string) => {
    const next = page.waitForEvent("download", { timeout: 180_000 });
    await side(page).getByTestId(id).click();
    const path = (await (await next).path())!;
    await ready(page);
    return { path, bytes: await readFile(path) };
  };
  await page.goto(
    `/workbench.html?character=male&mode=side-view&collection=studio-day&look=${look}`,
  );
  await ready(page);
  await expect(side(page).getByTestId("side-top")).toHaveValue(top);
  await side(page).getByTestId("side-playback-mode").selectOption("source");
  await expect(stage).toHaveAttribute("data-playback-mode", "source");
  if ((await stage.getAttribute("data-paused")) === "false")
    await side(page).getByTestId("side-play-pause").click();
  await expect(stage).toHaveAttribute("data-paused", "true");
  await side(page).getByTestId("side-action-jump").click();
  await expect(stage).toHaveAttribute("data-action", "jump");
  await expect(side(page).getByTestId("side-frame")).toHaveAttribute(
    "max",
    "49",
  );
  await side(page).getByTestId("side-frame").fill("46");
  await expect(stage).toHaveAttribute("data-frame-id", "103");
  await side(page).getByTestId("side-frame").fill("41");
  await expect(stage).toHaveAttribute("data-frame-id", "98");
  const before = await download("side-export-png");
  const saved = await download("side-save-project");
  const files = unzipSync(saved.bytes, {
    filter: (entry) => entry.name === "document.json",
  });
  const document = JSON.parse(new TextDecoder().decode(files["document.json"]));
  expect(document.selection.top).toBe(top);
  expect(document.preview).toEqual({
    action: "jump",
    facing: "right",
    position: 41,
  });
  await page.reload();
  await ready(page);
  await side(page)
    .getByTestId("side-playback-mode")
    .selectOption("single-jump");
  await side(page).getByTestId("side-project-input").setInputFiles(saved.path);
  await expect(stage).toHaveAttribute("data-frame-id", "98", {
    timeout: 180_000,
  });
  await ready(page);
  await expect(stage).toHaveAttribute("data-paused", "true");
  await expect(stage).toHaveAttribute("data-playback-mode", "source");
  await expect(side(page).getByTestId("side-top")).toHaveValue(top);
  expect((await download("side-export-png")).bytes.equals(before.bytes)).toBe(
    true,
  );
  const gif = await download("side-export-gif");
  const parsed = parseGIF(new Uint8Array(gif.bytes).buffer);
  expect(parsed.lsd).toMatchObject({ width: 256, height: 384 });
  const frames = decompressFrames(parsed, true);
  expect(frames).toHaveLength(50);
  expect(frames.reduce((sum, f) => sum + f.delay, 0)).toBe(2080);
  await expect(stage).toHaveAttribute("data-frame-id", "98");
});

for (const character of ["male", "female"] as const)
  test(`${character}: matched Studio route and retained side outfit`, async ({
    page,
  }) => {
    test.setTimeout(300000);
    const group = catalog.groups.find(
      (g) => g.character === character && g.collection === "studio-day",
    )!;
    const preset = group.presets.at(-1)!;
    await page.goto(
      `/workbench.html?character=${character}&mode=side-view&collection=studio-day&look=${preset.id}`,
    );
    await ready(page);
    await expect
      .poll(async () =>
        JSON.parse(
          (await side(page)
            .getByTestId("side-stage")
            .getAttribute("data-selection"))!,
        ),
      )
      .toEqual(preset.selection);
    for (const p of group.presets)
      await expect(side(page).getByTestId(`side-look-${p.id}`)).toBeVisible();
    await expect(
      side(page).getByTestId("studio-matching-original"),
    ).toHaveAttribute(
      "href",
      `./workbench.html?character=${character}&mode=wardrobe&outfit=${preset.id}`,
    );
    if (character === "female") {
      await side(page).getByTestId("side-shoes").selectOption("");
      await ready(page);
      await expect(side(page).getByTestId("side-fullBody")).toHaveValue(
        preset.selection.fullBody!,
      );
    }
    await side(page).getByTestId("side-collection").selectOption("core-daily");
    await ready(page);
    await side(page).getByTestId("side-collection").selectOption("studio-day");
    await ready(page);
    await expect
      .poll(async () =>
        JSON.parse(
          (await side(page)
            .getByTestId("side-stage")
            .getAttribute("data-selection"))!,
        ),
      )
      .toEqual(preset.selection);
    await expect(side(page).getByTestId("side-playback-mode")).toHaveValue(
      "single-jump",
    );
  });
