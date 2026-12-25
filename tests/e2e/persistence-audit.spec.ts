import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { unzipSync } from "fflate";
import { installWardrobeFixture } from "./wardrobe-fixture";

for (const button of ["Save wardrobe", "Export CharacterPack"]) {
  test(`original editor cancels ${button} without a late download`, async ({
    page,
  }) => {
    await installWardrobeFixture(page);
    await page.goto("/workbench.html?character=male&mode=wardrobe");
    const panel = page.locator("#wardrobe-panel");
    await expect(panel.getByRole("status")).toContainText("Original outfit.");
    // Delay the real source-validation result; the native digest and bytes are
    // unchanged. This makes cancellation deterministic even for tiny fixtures.
    await page.evaluate(() => {
      const original = crypto.subtle.digest.bind(crypto.subtle);
      const waiting: Array<() => void> = [];
      const gate = {
        blocked: 0,
        enabled: true,
        release() {
          gate.enabled = false;
          for (const resolve of waiting.splice(0)) resolve();
        },
      };
      Object.assign(window, { persistenceGate: gate });
      crypto.subtle.digest = async (...args) => {
        const result = await original(...args);
        if (gate.enabled) {
          gate.blocked++;
          await new Promise<void>((resolve) => waiting.push(resolve));
        }
        return result;
      };
    });
    const downloads: string[] = [];
    page.on("download", (download) =>
      downloads.push(download.suggestedFilename()),
    );
    await panel.getByRole("button", { name: button, exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { persistenceGate: { blocked: number } })
              .persistenceGate.blocked,
        ),
      )
      .toBeGreaterThan(0);
    await panel
      .getByRole("button", { name: "Cancel preparation", exact: true })
      .click();
    await page.evaluate(() =>
      (
        window as unknown as { persistenceGate: { release(): void } }
      ).persistenceGate.release(),
    );
    await expect(panel.getByRole("status")).toContainText(
      "Preparation canceled",
    );
    const png = page.waitForEvent("download");
    await panel
      .getByRole("button", { name: "Save current PNG", exact: true })
      .click();
    expect((await png).suggestedFilename()).toMatch(/\.png$/);
    await expect(panel.getByRole("status")).toContainText(
      "Transparent frame saved",
    );
    expect(downloads).toHaveLength(1);
    await expect(panel.getByRole("alert")).toHaveCount(0);
    const retry = page.waitForEvent("download");
    await panel.getByRole("button", { name: button, exact: true }).click();
    expect((await retry).suggestedFilename()).toMatch(/\.zip$/);
    expect(downloads).toHaveLength(2);
  });
}

for (const { view, mode, position } of [
  { view: "side", mode: "single-jump", position: 4 },
  { view: "side", mode: "source", position: 38 },
  { view: "original", mode: "single-jump", position: 4 },
] as const)
  test(`paired native ${view} save reopens the exact paused ${mode} pose`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(360_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`/workbench.html?mode=paired&character=male&view=${view}`);
    const pair = page.getByTestId("dual-wardrobe");
    await expect(pair).toHaveAttribute("aria-busy", "false", {
      timeout: 180_000,
    });
    const stage = page.getByTestId("dual-stage");
    await expect(stage).toHaveAttribute("data-view", view);
    await expect(stage).toHaveAttribute("data-paused", "true");
    await page.getByTestId("dual-motion-mode").selectOption(mode);
    await page.getByTestId("dual-action").selectOption("jump");
    await page.getByTestId("dual-frame").fill(String(position));
    await page.getByTestId("dual-facing").selectOption("left");
    await expect(stage).toHaveAttribute(
      "data-frame-position",
      String(position),
    );
    const frameId = await stage.getAttribute("data-frame-id");
    const pngDownload = page.waitForEvent("download");
    await page.getByTestId("dual-export-png").click();
    const pngPath = testInfo.outputPath("paired.png");
    await (await pngDownload).saveAs(pngPath);
    await expect(pair).toHaveAttribute("aria-busy", "false");
    const saved = page.waitForEvent("download", { timeout: 180_000 });
    await page.getByTestId("dual-export-native-project").click();
    const projectPath = testInfo.outputPath(`${view}.wardrobe.zip`);
    await (await saved).saveAs(projectPath);
    const files = unzipSync(await readFile(projectPath));
    const document = JSON.parse(
      new TextDecoder().decode(files["document.json"]),
    );
    if (view === "side" && mode === "single-jump")
      expect(document.preview).toMatchObject({
        action: "jump",
        facing: "left",
        playback: { state: { paused: true, action: "jump", facing: "left" } },
      });
    else {
      const source = unzipSync(files["source.character.zip"]);
      const manifest = JSON.parse(
        new TextDecoder().decode(source["manifest.json"]),
      );
      expect(document.preview).toEqual({
        action: "jump",
        facing: "left",
        position: manifest.animations.jump.frames.indexOf(Number(frameId)),
      });
    }
    if (view === "original") {
      await page.goto("/workbench.html?mode=wardrobe&character=male");
      const panel = page.locator("#wardrobe-panel");
      await expect(
        panel.getByLabel("Wardrobe action", { exact: true }),
      ).toBeEnabled({ timeout: 180_000 });
      await panel
        .getByLabel("Open wardrobe project file", { exact: true })
        .setInputFiles(projectPath);
      await expect(panel.getByRole("status")).toContainText(
        "Saved outfit and action settings restored",
        { timeout: 180_000 },
      );
      await expect(panel.getByTestId("wardrobe-preview")).toHaveAttribute(
        "data-rendered-frame-id",
        frameId!,
      );
      await expect(
        panel.getByLabel("Wardrobe frame", { exact: true }),
      ).toHaveValue(String(document.preview.position));
    } else {
      await page.goto(
        "/workbench.html?mode=side-view&character=male&collection=tailored",
      );
      const active = page.locator(
        '[data-testid="side-session"][data-active="true"]',
      );
      await expect(active.getByTestId("side-playground")).toHaveAttribute(
        "aria-busy",
        "false",
        { timeout: 180_000 },
      );
      await active.getByTestId("side-project-input").setInputFiles(projectPath);
      await expect(active.getByTestId("side-playground")).toHaveAttribute(
        "aria-busy",
        "false",
        { timeout: 180_000 },
      );
      const restored = active.getByTestId("side-stage");
      await expect(restored).toHaveAttribute("data-playback-mode", mode);
      await expect(restored).toHaveAttribute(
        "data-frame-position",
        String(position),
      );
      await expect(restored).toHaveAttribute("data-frame-id", frameId!);
      await expect(restored).toHaveAttribute("data-paused", "true");
      await expect(restored).toHaveAttribute("data-facing", "left");
      await expect(active.getByRole("alert")).toHaveCount(0);
    }
    const reopenedPng = page.waitForEvent("download");
    if (view === "original")
      await page
        .getByRole("button", { name: "Save current PNG", exact: true })
        .click();
    else
      await page
        .locator('[data-testid="side-session"][data-active="true"]')
        .getByTestId("side-export-png")
        .click();
    const reopenedPath = testInfo.outputPath("reopened.png");
    await (await reopenedPng).saveAs(reopenedPath);
    expect((await readFile(reopenedPath)).equals(await readFile(pngPath))).toBe(
      true,
    );
    expect(errors).toEqual([]);
  });
