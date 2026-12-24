import { expect, test, type Page } from "@playwright/test";
import catalog from "../../docs/kling-studio-seam-finish/catalog.json" with { type: "json" };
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
