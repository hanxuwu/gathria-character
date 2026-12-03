import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readPortableCharacterPackArchive } from "../../src/core/pack";
import {
  readGameplayMotion,
  resolveGameplayMotion,
} from "../../src/core/gameplay-motion";
import { decodeSourceRgbaPng } from "../../src/core/baked-source";
import { importWardrobeProject } from "../../src/wardrobe/project";
import { createWardrobeCompositor } from "../../src/wardrobe/compositor";

const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
async function download(page: Page, button: Locator) {
  const next = page.waitForEvent("download", { timeout: 180_000 });
  await button.click();
  const result = await next;
  expect(await result.failure()).toBeNull();
  return new Uint8Array(await readFile((await result.path())!));
}

test("real core entry exports its source-bound single jump and return routes with all native composited frames intact", async ({
  page,
}) => {
  test.setTimeout(300_000);
  // Real source, registration and garments: fixture-only tests cannot verify
  // that the UI preserves the reviewed motion profile in the downloaded pack.
  await page.goto(
    "/workbench.html?character=male&mode=wardrobe&look=male-original-day",
  );
  const panel = page.locator("#wardrobe-panel");
  await expect(panel.getByLabel("Top", { exact: true })).toHaveValue(
    "teal-camp-shirt-v5",
    { timeout: 180_000 },
  );
  await expect(panel.getByLabel("Bottom", { exact: true })).toHaveValue(
    "ochre-chinos-v1",
  );
  const projectBytes = await download(
    page,
    panel.getByRole("button", { name: /Save wardrobe/ }),
  );
  const packBytes = await download(
    page,
    panel.getByRole("button", { name: "Export CharacterPack", exact: true }),
  );
  const project = await importWardrobeProject(projectBytes);
  const pack = readPortableCharacterPackArchive(packBytes);
  const expected = resolveGameplayMotion(
    project.archive.manifest,
    project.document.sourceSha256,
    project.archive.config,
  );
  expect(expected).not.toBeNull();
  const profile = readGameplayMotion(pack.manifest, pack.config);
  expect(profile).toEqual(expected);
  expect(profile!.actions.jump.loop).toBe(false);
  expect(profile!.jumpReturn).toBe("previous-locomotion");
  expect(
    profile!.routes.some(
      (route) => route.from === "jump" && route.to === "run",
    ),
  ).toBe(true);
  expect(pack.manifest.animations.jump).toEqual(profile!.actions.jump);
  const compositor = await createWardrobeCompositor(project);
  try {
    expect(pack.manifest.anchor).toEqual(compositor.manifest.anchor);
    expect(pack.manifest.frames.length).toBe(
      project.archive.manifest.frames.length,
    );
    let checked = 0;
    const pages = [pack.png, ...(pack.additionalPngs ?? [])];
    for (let index = 0; index < pages.length; index++) {
      const atlas = decodeSourceRgbaPng(pages[index]);
      for (const frame of pack.manifest.frames.filter(
        (frame) => (frame.page ?? 0) === index,
      )) {
        const pixels = new Uint8Array(frame.width * frame.height * 4);
        for (let y = 0; y < frame.height; y++) {
          const start = ((frame.y + y) * atlas.width + frame.x) * 4;
          pixels.set(
            atlas.pixels.subarray(start, start + frame.width * 4),
            y * frame.width * 4,
          );
        }
        expect(sha(pixels), `source frame ${frame.id}`).toBe(
          sha(compositor.renderFrame(frame.id).pixels),
        );
        checked++;
      }
    }
    expect(checked).toBe(project.archive.manifest.frames.length);
  } finally {
    compositor.dispose();
  }
});
