import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { strToU8, unzipSync, zipSync } from "fflate";
import { installWardrobeFixture } from "./wardrobe-fixture";

for (const position of [1, 2]) {
  test(`original mixed outfit restores paused left jump position ${position}`, async ({
    page,
  }, testInfo) => {
    await installWardrobeFixture(page);
    await page.goto("/workbench.html?character=male&mode=wardrobe");
    const panel = page.locator("#wardrobe-panel");
    const stage = panel.getByTestId("wardrobe-preview");
    const frame = panel.getByLabel("Wardrobe frame", { exact: true });
    await expect(panel.getByRole("status")).toContainText("Original outfit.");
    for (const [label, value] of [
      ["Top", "male-top"],
      ["Bottom", "male-bottom"],
      ["Shoes", "male-shoes"],
    ]) {
      const select = panel.getByLabel(label, { exact: true });
      await select.selectOption(value);
      await expect(select).toHaveValue(value);
    }
    await panel
      .getByLabel("Wardrobe action", { exact: true })
      .selectOption("jump");
    await panel
      .getByLabel("Wardrobe facing", { exact: true })
      .selectOption("left");
    await frame.fill(String(position));
    await expect(stage).toHaveAttribute(
      "data-frame-position",
      String(position),
    );
    // Positions 0 and 2 deliberately reference the same drawing. A frame-ID
    // search would lose the held position even if its exported PNG matched.
    await expect(stage).toHaveAttribute(
      "data-rendered-frame-id",
      position === 1 ? "19" : "7",
    );
    const capture = async (button: string, name: string) => {
      const pending = page.waitForEvent("download");
      await panel
        .getByRole("button", {
          name: button === "Save wardrobe" ? /^Save wardrobe(?: \*)?$/ : button,
          exact: true,
        })
        .click();
      const path = testInfo.outputPath(name);
      await (await pending).saveAs(path);
      return { path, bytes: await readFile(path) };
    };
    const before = await capture("Save current PNG", "before.png");
    const saved = await capture("Save wardrobe", "mixed.wardrobe.zip");
    const files = unzipSync(saved.bytes);
    const document = JSON.parse(
      new TextDecoder().decode(files["document.json"]),
    );
    expect(document.preview).toEqual({
      action: "jump",
      facing: "left",
      position,
    });
    expect(document.selection).toEqual({
      top: "male-top",
      bottom: "male-bottom",
      fullBody: null,
      shoes: "male-shoes",
    });
    await page.reload();
    await expect(panel.getByRole("status")).toContainText("Original outfit.");
    await panel
      .getByLabel("Open wardrobe project file", { exact: true })
      .setInputFiles(saved.path);
    await expect(panel.getByRole("status")).toContainText(
      "Saved outfit and action settings restored",
    );
    await expect(frame).toHaveValue(String(position));
    await expect(stage).toHaveAttribute(
      "data-frame-position",
      String(position),
    );
    await expect(stage).toHaveAttribute("data-facing", "left");
    await expect(
      panel.getByRole("button", {
        name: "Play wardrobe animation",
        exact: true,
      }),
    ).toBeVisible();
    const reopened = await capture("Save current PNG", "reopened.png");
    expect(reopened.bytes.equals(before.bytes)).toBe(true);
    const resaved = await capture("Save wardrobe", "resaved.wardrobe.zip");
    expect(resaved.bytes.equals(saved.bytes)).toBe(true);

    // Changing action clears the old position and retains the old default
    // document shape, so a longer jump cannot leave an invalid idle index.
    await panel
      .getByLabel("Wardrobe action", { exact: true })
      .selectOption("idle");
    await expect(frame).toHaveValue("0");
    const reset = await capture("Save wardrobe", "idle.wardrobe.zip");
    const resetDocument = JSON.parse(
      new TextDecoder().decode(unzipSync(reset.bytes)["document.json"]),
    );
    expect(resetDocument.preview).toEqual({ action: "idle", facing: "left" });

    if (position === 2) {
      delete document.preview.position;
      const legacy = zipSync({
        ...files,
        "document.json": strToU8(JSON.stringify(document)),
      });
      await panel
        .getByLabel("Open wardrobe project file", { exact: true })
        .setInputFiles({
          name: "legacy.wardrobe.zip",
          mimeType: "application/zip",
          buffer: Buffer.from(legacy),
        });
      await expect(stage).toHaveAttribute("data-action", "jump");
      await expect(frame).toHaveValue("0");
      await expect(stage).toHaveAttribute("data-frame-position", "0");
      const legacySaved = await capture(
        "Save wardrobe",
        "legacy-resaved.wardrobe.zip",
      );
      const legacyDocument = JSON.parse(
        new TextDecoder().decode(unzipSync(legacySaved.bytes)["document.json"]),
      );
      expect(legacyDocument.preview).toEqual({
        action: "jump",
        facing: "left",
      });
    }
    await expect(panel.getByRole("alert")).toHaveCount(0);
  });
}
