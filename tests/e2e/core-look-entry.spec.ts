import { expect, test, type Page } from "@playwright/test";
import {
  createWardrobeProject,
  exportWardrobeProject,
  selectWardrobeGarment,
} from "../../src/wardrobe/project";
import { installWardrobeFixture } from "./wardrobe-fixture";

const route =
  "/workbench.html?character=male&mode=wardrobe&look=male-original-day";
async function fixtures(page: Page) {
  const both = await installWardrobeFixture(page);
  await page.route("**/docs/kling-wardrobe/catalog.json", (request) =>
    request.fulfill({
      json: {
        version: 1,
        characters: [
          {
            ...both.male.entry,
            presets: [
              ...both.male.entry.presets,
              {
                ...both.male.entry.presets[0],
                id: "day-joined-sleeve",
                name: "Core daily",
              },
            ],
          },
          both.female.entry,
        ],
      },
    }),
  );
  return both;
}

test("core entry applies its exact initial outfit once and preserves edits across tools and new entries", async ({
  page,
}) => {
  await fixtures(page);
  await page.route("**/player.html?**", (request) =>
    request.fulfill({
      contentType: "text/html",
      body: "<p>Retained player placeholder for entry navigation test</p>",
    }),
  );
  await page.goto(route);
  const panel = page.locator("#wardrobe-panel");
  await expect(panel.getByRole("status")).toContainText("Core daily selected");
  await expect(panel.getByLabel("Top", { exact: true })).toHaveValue(
    "male-top",
  );
  await expect(panel.getByLabel("Bottom", { exact: true })).toHaveValue(
    "male-bottom",
  );
  expect(new URL(page.url()).searchParams.has("look")).toBe(false);
  await panel.getByLabel("Bottom", { exact: true }).selectOption("");
  await expect(panel.getByRole("status")).toContainText("Outfit updated");
  const before = await panel
    .getByTestId("wardrobe-preview")
    .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await page.getByRole("tab", { name: "Sprite actions", exact: true }).click();
  await page.getByRole("tab", { name: "Wardrobe", exact: true }).click();
  await expect(panel.getByLabel("Bottom", { exact: true })).toHaveValue("");
  expect(
    await panel
      .getByTestId("wardrobe-preview")
      .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL()),
  ).toBe(before);
  await page.locator("#core-looks summary").click();
  const entry = page.locator('[data-core-look="female-original-day"] a');
  await expect(entry).toHaveAttribute("target", "_blank");
  const popupPromise = page.waitForEvent("popup");
  await entry.click();
  const popup = await popupPromise;
  await popup.close();
  expect(
    await panel
      .getByTestId("wardrobe-preview")
      .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL()),
  ).toBe(before);
  await expect(panel.getByLabel("Bottom", { exact: true })).toHaveValue("");
});

test("a canceled initial garment response cannot replace an imported wardrobe", async ({
  page,
}) => {
  const { male, female } = await fixtures(page);
  const top = male.items.find((item) => item.slot === "top")!;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let replied!: () => void;
  const repliedPromise = new Promise<void>((resolve) => {
    replied = resolve;
  });
  let requested!: () => void;
  const arrived = new Promise<void>((resolve) => {
    requested = resolve;
  });
  await page.route(`**${top.url}`, async (request) => {
    requested();
    await held;
    await request.fulfill({ body: Buffer.from(top.bytes) }).catch(() => {});
    replied();
  });
  await page.goto(route);
  await arrived;
  const panel = page.locator("#wardrobe-panel");
  await panel
    .getByRole("button", { name: "Cancel preparation", exact: true })
    .click();
  await expect(panel.getByRole("status")).toContainText("Loading canceled");
  const dress = female.items.find((item) => item.slot === "fullBody")!;
  let project = await createWardrobeProject(
    female.source,
    female.registrationBytes,
    [dress.bytes],
  );
  project = selectWardrobeGarment(project, "fullBody", dress.id);
  const bytes = await exportWardrobeProject(project);
  await panel.getByLabel("Open wardrobe project file").setInputFiles({
    name: "retained-female.wardrobe.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(bytes),
  });
  await expect(panel.getByLabel("Wardrobe character")).toHaveValue("female");
  await expect(
    panel.getByLabel("Dress / one-piece", { exact: true }),
  ).toHaveValue(dress.id);
  const imported = await panel
    .getByTestId("wardrobe-preview")
    .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  release();
  await repliedPromise;
  await expect(panel.getByRole("status")).toContainText(
    "Saved outfit and action settings restored.",
  );
  await page.locator("#core-looks summary").click();
  await expect(panel.getByLabel("Wardrobe character")).toHaveValue("female");
  expect(
    await panel
      .getByTestId("wardrobe-preview")
      .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL()),
  ).toBe(imported);
});

test("conflicting look route stays on the requested source, and missing exact preset fails explicitly", async ({
  page,
}) => {
  await fixtures(page);
  await page.goto(
    "/workbench.html?character=female&mode=wardrobe&look=male-original-day",
  );
  const panel = page.locator("#wardrobe-panel");
  await expect(panel.getByRole("status")).toContainText("Original outfit");
  await expect(panel.getByLabel("Wardrobe character")).toHaveValue("female");
  await expect(panel.getByLabel("Top", { exact: true })).toHaveValue("");
  await page.goto(
    "/workbench.html?character=female&mode=wardrobe&look=female-original-wedding",
  );
  await expect(panel.getByRole("alert")).toContainText(
    "entry look is unavailable",
  );
  await expect(panel.getByTestId("wardrobe-preview")).toHaveCount(0);
  await expect(
    panel.getByRole("button", { name: "Retry loading", exact: true }),
  ).toBeEnabled();
});
