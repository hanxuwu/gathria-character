import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const out = resolve(root, "docs/core-look-release/ui");
await mkdir(out, { recursive: true });
const origin = process.env.CORE_UI_ORIGIN ?? "http://127.0.0.1:5181";
const entries = [
  {
    id: "male-original-day",
    character: "male",
    mode: "wardrobe",
    selection: {
      top: "teal-camp-shirt-v5",
      bottom: "ochre-chinos-v1",
      fullBody: "",
      shoes: "",
    },
  },
  {
    id: "male-original-wedding",
    character: "male",
    mode: "wardrobe",
    selection: {
      top: "navy-core-cuff-v1",
      bottom: "navy-suit-trousers-v1",
      fullBody: "",
      shoes: "brown-shoes",
    },
  },
  {
    id: "female-original-day",
    character: "female",
    mode: "wardrobe",
    selection: {
      top: "",
      bottom: "",
      fullBody: "coral-daydress-v9",
      shoes: "",
    },
  },
  {
    id: "female-original-wedding",
    character: "female",
    mode: "wardrobe",
    selection: {
      top: "",
      bottom: "",
      fullBody: "ivory-wedding-dress-v10",
      shoes: "",
    },
  },
  {
    id: "male-side-day",
    character: "male",
    mode: "side-view",
    collection: "core-daily",
    selection: {
      top: "core-side-male-shirt-v1",
      bottom: "side-male-stone-trousers-v1",
      shoes: "",
    },
  },
  {
    id: "female-side-day",
    character: "female",
    mode: "side-view",
    collection: "tailored",
    selection: {
      top: "side-female-cream-blouse-v1",
      bottom: "side-female-rose-skirt-v1",
      shoes: "",
    },
  },
];
const report = {
  origin,
  browser: "",
  startedAt: new Date().toISOString(),
  thumbnailBasis:
    "The gallery reuses six published frame-0 standing previews. The final artwork change guards establish that these standing frames are unchanged by the selected sleeve and waist revisions; female side retains the same tailored bank.",
  pages: [],
  errors: [],
  httpErrors: [],
};
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
report.browser = await browser.version();
async function setup(id) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1080 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(180000);
  page.on("pageerror", (e) =>
    report.errors.push({ page: id, error: e.message }),
  );
  page.on("response", (r) => {
    if (r.status() >= 400)
      report.httpErrors.push({ page: id, status: r.status(), url: r.url() });
  });
  return { context, page };
}
const snapshot = async (page, name, locator) => {
  const filename = name + ".png";
  await (locator ?? page).screenshot({ path: resolve(out, filename) });
  return filename;
};
try {
  const { context, page } = await setup("library");
  await page.goto(origin + "/", { waitUntil: "networkidle" });
  await page.locator("#core-looks summary").click();
  await expect(page.locator("#core-looks img")).toHaveCount(6);
  await page
    .locator("#core-looks img")
    .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
  const links = await page
    .locator("[data-core-look] a")
    .evaluateAll((links) =>
      links.map((a) => ({
        id: a.closest("[data-core-look]").dataset.coreLook,
        href: a.getAttribute("href"),
      })),
    );
  for (const entry of entries) {
    const found = links.find((link) => link.id === entry.id);
    expect(found).toBeTruthy();
    const params = new URL(found.href, origin).searchParams;
    expect(params.get("character")).toBe(entry.character);
    expect(params.get("mode")).toBe(entry.mode);
    expect(params.get("collection")).toBe(entry.collection ?? null);
  }
  await snapshot(
    page,
    "library-core-looks-desktop",
    page.locator("#core-looks"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await snapshot(
    page,
    "library-core-looks-mobile",
    page.locator("#core-looks"),
  );
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > innerWidth,
  );
  expect(mobileOverflow).toBe(false);
  report.pages.push({
    id: "library",
    links,
    mobileOverflow,
    allSixImagesDecoded: true,
  });
  await context.close();
  for (const entry of entries) {
    const { context, page } = await setup(entry.id);
    const params = new URLSearchParams({
      character: entry.character,
      mode: entry.mode,
      look: entry.id,
    });
    if (entry.collection) params.set("collection", entry.collection);
    const started = Date.now();
    await page.goto(origin + "/workbench.html?" + params);
    let panel, canvas;
    const selected = {};
    if (entry.mode === "wardrobe") {
      panel = page.locator("#wardrobe-panel");
      await expect(panel.getByRole("status")).toContainText("selected", {
        timeout: 180000,
      });
      const labels = {
        top: "Top",
        bottom: "Bottom",
        fullBody: "Dress / one-piece",
        shoes: "Shoes",
      };
      for (const [slot, expected] of Object.entries(entry.selection)) {
        const field = panel.getByLabel(labels[slot], { exact: true });
        await expect(field).toHaveValue(expected);
        selected[slot] = await field.inputValue();
      }
      await expect(panel.getByRole("alert")).toHaveCount(0);
      const pause = panel.getByRole("button", {
        name: "Pause wardrobe animation",
        exact: true,
      });
      if (await pause.count()) await pause.click();
      canvas = panel.getByTestId("wardrobe-preview");
    } else {
      panel = page.locator('[data-testid="side-session"][data-active="true"]');
      await expect(panel.getByTestId("side-playground")).toHaveAttribute(
        "aria-busy",
        "false",
        { timeout: 180000 },
      );
      await expect(panel.getByRole("alert")).toHaveCount(0);
      await expect(panel.getByTestId("side-collection")).toHaveValue(
        entry.collection,
      );
      await expect(panel.getByTestId("side-look-daily")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      for (const [slot, expected] of Object.entries(entry.selection)) {
        const field = panel.getByTestId("side-" + slot);
        await expect(field).toHaveValue(expected);
        selected[slot] = await field.inputValue();
      }
      if (entry.character === "female")
        await expect(
          panel
            .getByTestId("side-collection")
            .locator('option[value="core-daily"]'),
        ).toHaveCount(0);
      canvas = panel.getByTestId("side-stage");
      if ((await canvas.getAttribute("data-paused")) === "false")
        await panel.getByTestId("side-play-pause").click();
      await panel.getByTestId("side-action-idle").click();
    }
    await expect(canvas).toBeVisible();
    expect(new URL(page.url()).searchParams.has("look")).toBe(false);
    const canvasShot = await snapshot(page, entry.id + "-canvas", canvas);
    await panel.evaluate((el) =>
      window.scrollTo({
        top: el.getBoundingClientRect().top + window.scrollY - 12,
        behavior: "instant",
      }),
    );
    const pageShot = await snapshot(page, entry.id + "-workbench");
    if (entry.id === "male-original-day") {
      await snapshot(page, "male-core-entry");
      await page.locator("#core-looks summary").click();
      await page
        .locator("#core-looks img")
        .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
      await snapshot(
        page,
        "workbench-core-looks-desktop",
        page.locator("#core-looks"),
      );
    }
    report.pages.push({
      ...entry,
      selection: selected,
      loadAndCaptureMs: Date.now() - started,
      lookCommandConsumed: true,
      canvasShot,
      pageShot,
      url: page.url(),
    });
    console.log(
      JSON.stringify({
        passed: entry.id,
        selection: selected,
        collection: entry.collection ?? null,
        elapsedMs: Date.now() - started,
      }),
    );
    await context.close();
  }
  expect(report.errors).toEqual([]);
  expect(report.httpErrors).toEqual([]);
  report.completedAt = new Date().toISOString();
  report.passed = true;
  await writeFile(
    resolve(out, "browser-check.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      passed: true,
      entries: 6,
      errors: report.errors,
      httpErrors: report.httpErrors,
    }),
  );
} catch (error) {
  report.failure = String(error);
  await writeFile(
    resolve(out, "browser-check-failure.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  throw error;
} finally {
  await browser.close();
}
