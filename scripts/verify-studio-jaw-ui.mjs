// Compare actual production button downloads with the independent Node renders.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import catalog from "../docs/kling-studio-jaw-fit/catalog.json" with { type: "json" };
import release from "../docs/kling-studio-jaw-fit/release.json" with { type: "json" };

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const check = expect.configure({ timeout: 120_000 });
const results = [];
const errors = [];
const server = await preview({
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
      for (const preset of group.presets) {
        const shirt = release.items.find(
          (item) => item.id === preset.selection.top,
        );
        const report = JSON.parse(
          await readFile(
            `.review-tmp/kling-studio-jaw-fit/${preset.id}/report.json`,
            "utf8",
          ),
        );
        assert.equal(report.comparison.afterGarment.sha256, shirt.sha256);
        const button = control("side-look-" + preset.id);
        await button.click();
        await ready();
        await check(button).toHaveAttribute("aria-pressed", "true");
        await check(control("side-top")).toHaveValue(shirt.id);
        await check(control("studio-matching-original")).toHaveAttribute(
          "href",
          `./workbench.html?character=male&mode=wardrobe&outfit=${preset.id}`,
        );
        const digest = createHash("sha256");
        for (const { frameId } of shirt.frames) {
          const position = report.sourceActions.jump.frames.indexOf(frameId);
          assert(position >= 0);
          await control("side-frame").fill(String(position));
          await check(stage).toHaveAttribute("data-frame-id", String(frameId));
          await check(stage).toHaveAttribute("data-paused", "true");
          const waiting = page.waitForEvent("download");
          await control("side-export-png").click();
          const download = await waiting;
          const bytes = await readFile(await download.path());
          assert.equal(
            sha(bytes),
            report.frameHashes[frameId].pngSha256,
            `${preset.id} frame ${frameId}`,
          );
          digest.update(bytes);
          await ready();
        }
        results.push({
          id: preset.id,
          matchedPngs: shirt.frames.length,
          concatenatedPngSha256: digest.digest("hex"),
        });
        console.log(preset.id, shirt.frames.length, "native PNGs matched");
      }
      await page.close();
    }
    assert.equal(results.length, 16);
    assert.deepEqual(errors, []);
    await writeFile(
      "docs/kling-studio-jaw-fit/browser.json",
      JSON.stringify(
        {
          releaseSha256: sha(
            await readFile("docs/kling-studio-jaw-fit/release.json"),
          ),
          browser: browser.version(),
          frameIds: release.items[0].frames.map((f) => f.frameId),
          sourceJump: true,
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
