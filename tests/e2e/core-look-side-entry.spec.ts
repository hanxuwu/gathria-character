import { expect, test, type Page } from "@playwright/test";

const side = (page: Page) =>
  page.locator('[data-testid="side-session"][data-active="true"]');
const stage = (page: Page) => side(page).getByTestId("side-stage");
async function ready(page: Page) {
  await expect(side(page).getByTestId("side-playground")).toHaveAttribute(
    "aria-busy",
    "false",
    { timeout: 180_000 },
  );
  await expect(side(page).getByRole("alert")).toHaveCount(0);
  await expect(stage(page)).toBeVisible();
}
async function pausedRun(page: Page) {
  await expect(stage(page)).toHaveAttribute("data-paused", /^(true|false)$/);
  if ((await stage(page).getAttribute("data-paused")) === "false")
    await side(page).getByTestId("side-play-pause").click();
  await expect(stage(page)).toHaveAttribute("data-paused", "true");
  await side(page).getByTestId("side-action-run").click();
  await expect(stage(page)).toHaveAttribute("data-action", "run");
  await expect(side(page).getByTestId("side-action-run")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // The canvas updates in rAF, then React commits the range's new bounds.
  // Seek only after both represent the selected run clip.
  await expect
    .poll(async () => {
      const [count, maximum] = await Promise.all([
        stage(page).getAttribute("data-frame-count"),
        side(page).getByTestId("side-frame").getAttribute("max"),
      ]);
      return Number(maximum) >= 4 && Number(maximum) === Number(count) - 1;
    })
    .toBe(true);
  await side(page).getByTestId("side-frame").fill("4");
  await expect(stage(page)).toHaveAttribute("data-frame-position", "4");
}

test("male: core daily opens its exact bank and retains edits independently of earlier tailored clothing", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.goto(
    "/workbench.html?mode=side-view&character=male&collection=core-daily&look=male-side-day",
  );
  await ready(page);
  await expect(side(page).getByTestId("side-collection")).toHaveValue(
    "core-daily",
  );
  await expect(stage(page)).toHaveAttribute("data-collection", "core-daily");
  await expect(side(page).getByTestId("side-top")).toHaveValue(
    "core-side-male-shirt-v1",
  );
  await expect(side(page).getByTestId("side-look-daily")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(side(page).getByTestId("side-hair")).toHaveValue("");
  expect(new URL(page.url()).searchParams.has("look")).toBe(false);
  await pausedRun(page);
  await side(page).getByTestId("side-top").selectOption("");
  await ready(page);
  const retainedSelection = await stage(page).getAttribute("data-selection");
  await side(page).getByTestId("side-collection").selectOption("tailored");
  await ready(page);
  await expect(stage(page)).toHaveAttribute("data-collection", "tailored");
  await expect(side(page).getByTestId("side-top")).not.toHaveValue("");
  await expect(side(page).getByTestId("side-top")).not.toHaveValue(
    "core-side-male-shirt-v1",
  );
  await side(page).getByTestId("side-collection").selectOption("core-daily");
  await ready(page);
  await expect(side(page).getByTestId("side-top")).toHaveValue("");
  await expect(stage(page)).toHaveAttribute(
    "data-selection",
    retainedSelection!,
  );
  await expect(stage(page)).toHaveAttribute("data-action", "run");
  await expect(stage(page)).toHaveAttribute("data-frame-position", "4");
  await expect(stage(page)).toHaveAttribute("data-paused", "true");
  await expect(page.locator('[data-testid="side-session"]')).toHaveCount(2);
});

test("female keeps both sleeve editions selectable and retains edits independently of tailored and male sessions", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.goto(
    "/workbench.html?mode=side-view&character=female&collection=core-daily&look=female-side-day",
  );
  await ready(page);
  await expect(side(page).getByTestId("side-collection")).toHaveValue(
    "core-daily",
  );
  await expect(stage(page)).toHaveAttribute("data-collection", "core-daily");
  await expect(side(page).getByTestId("side-top")).toHaveValue(
    "core-side-female-continuous-sleeve-v3",
  );
  await expect(
    side(page)
      .getByTestId("side-collection")
      .locator('option[value="core-daily"]'),
  ).toHaveCount(1);
  await expect(
    side(page)
      .getByTestId("side-top")
      .locator('option[value="core-side-female-blouse-v1"]'),
  ).toHaveCount(0);
  await pausedRun(page);
  await expect(
    side(page)
      .getByTestId("side-top")
      .locator('option[value="core-side-female-sleeve-root-v2"]'),
  ).toHaveCount(1);
  await side(page)
    .getByTestId("side-top")
    .selectOption("core-side-female-sleeve-root-v2");
  await ready(page);
  await expect(stage(page)).toHaveAttribute("data-collection", "core-daily");
  await side(page).getByTestId("side-look-daily").click();
  await ready(page);
  await expect(side(page).getByTestId("side-top")).toHaveValue(
    "core-side-female-continuous-sleeve-v3",
  );
  await side(page).getByTestId("side-top").selectOption("");
  await ready(page);
  await side(page).getByTestId("side-collection").selectOption("tailored");
  await ready(page);
  await expect(side(page).getByTestId("side-top")).toHaveValue(
    "side-female-cream-blouse-v1",
  );
  await side(page).getByTestId("side-collection").selectOption("core-daily");
  await ready(page);
  await expect(side(page).getByTestId("side-top")).toHaveValue("");
  await side(page).getByTestId("side-character").selectOption("male");
  await ready(page);
  await side(page).getByTestId("side-collection").selectOption("core-daily");
  await ready(page);
  await expect(stage(page)).toHaveAttribute("data-collection", "core-daily");
  await side(page).getByTestId("side-character").selectOption("female");
  await ready(page);
  await expect(side(page).getByTestId("side-collection")).toHaveValue(
    "core-daily",
  );
  await expect(side(page).getByTestId("side-top")).toHaveValue("");
  await expect(stage(page)).toHaveAttribute("data-action", "run");
  await expect(stage(page)).toHaveAttribute("data-frame-position", "4");
  await expect(stage(page)).toHaveAttribute("data-paused", "true");
  await expect(
    page.locator(
      '[data-testid="side-session"][data-session-key="female:core-daily"]',
    ),
  ).toHaveCount(1);
});

test("unknown side collection remains on the original material edition", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto(
    "/workbench.html?mode=side-view&character=female&collection=unknown-edition&look=female-side-day",
  );
  await ready(page);
  await expect(side(page).getByTestId("side-collection")).toHaveValue(
    "material",
  );
  await expect(stage(page)).toHaveAttribute("data-collection", "material");
  await expect(side(page).getByTestId("side-look-original")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(side(page).getByTestId("side-top")).toHaveValue("");
});
