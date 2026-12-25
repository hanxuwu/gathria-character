import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { unzipSync } from "fflate";

// Deliberately serial: source-bound wardrobe preparation and atlas export are
// memory-heavy. These are actual UI downloads, never generated fixture images.
test.describe.configure({ mode: "default" });
// Keep historical review downloads intact when verifying a newer revision.
const outputRoot =
  process.env.GATHRIA_SINGLE_JUMP_EXPORT_ROOT ?? "/tmp/single-jump/exports";
const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const json = (bytes: Uint8Array) =>
  JSON.parse(Buffer.from(bytes).toString("utf8"));
const stage = (page: Page) => page.getByTestId("dual-stage");

async function ready(page: Page) {
  await expect(page.getByTestId("dual-wardrobe")).toHaveAttribute(
    "aria-busy",
    "false",
    { timeout: 180_000 },
  );
  await expect(stage(page)).toBeVisible();
}
async function pause(page: Page) {
  if ((await stage(page).getAttribute("data-paused")) === "false")
    await page.getByTestId("dual-play-pause").click();
  await expect(stage(page)).toHaveAttribute("data-paused", "true");
}
async function view(page: Page, source: "original" | "side") {
  await page
    .getByTestId("workbench-source")
    .selectOption(source === "side" ? "side-view" : "original");
  await ready(page);
  await expect(stage(page)).toHaveAttribute("data-view", source);
}
async function pose(
  page: Page,
  action: string,
  position = 0,
  facing = "right",
) {
  await pause(page);
  await page.getByTestId("dual-action").selectOption(action);
  await page.getByTestId("dual-frame").fill(position ? "0" : "1");
  await page.getByTestId("dual-frame").fill(String(position));
  await page.getByTestId("dual-facing").selectOption(facing);
  await expect(stage(page)).toHaveAttribute("data-action", action);
  await expect(stage(page)).toHaveAttribute(
    "data-frame-position",
    String(position),
  );
}
async function download(page: Page, testId: string, path: string) {
  const waiting = page.waitForEvent("download", { timeout: 180_000 });
  await page.getByTestId(testId).click();
  const result = await waiting;
  expect(await result.failure()).toBeNull();
  await result.saveAs(path);
  const bytes = await readFile(path);
  await writeFile(
    `${path}.receipt.json`,
    JSON.stringify(
      {
        path,
        filename: result.suggestedFilename(),
        bytes: bytes.length,
        sha256: sha(bytes),
        provenance: "Actual browser download",
      },
      null,
      2,
    ) + "\n",
  );
  return bytes;
}
async function exported(page: Page, testId: string, path: string) {
  const bytes = await download(page, testId, path);
  await ready(page);
  return bytes;
}
async function collectPlayback(page: Page) {
  await stage(page).evaluate((canvas) => {
    const records: Array<Record<string, string | number>> = [];
    const win = window as unknown as {
      jumpEvidence?: typeof records;
      jumpObserver?: MutationObserver;
    };
    win.jumpObserver?.disconnect();
    const capture = () => {
      const row = {
        at: performance.now(),
        action: canvas.dataset.action ?? "",
        position: canvas.dataset.framePosition ?? "",
        frameId: canvas.dataset.frameId ?? "",
        elapsedMs: canvas.dataset.elapsedMs ?? "",
        pending: canvas.dataset.pendingAction ?? "",
        returnAction: canvas.dataset.returnAction ?? "",
      };
      const previous = records.at(-1);
      if (
        !previous ||
        previous.action !== row.action ||
        previous.position !== row.position ||
        previous.frameId !== row.frameId ||
        previous.pending !== row.pending
      )
        records.push(row);
    };
    capture();
    win.jumpEvidence = records;
    win.jumpObserver = new MutationObserver(capture);
    win.jumpObserver.observe(canvas, { attributes: true });
  });
}
async function playback(page: Page) {
  return page.evaluate(() => {
    const win = window as unknown as {
      jumpEvidence: Array<Record<string, string | number>>;
      jumpObserver: MutationObserver;
    };
    win.jumpObserver.disconnect();
    return win.jumpEvidence;
  });
}

type FlightState = {
  action: string;
  position: number;
  frameId: number;
  returnAction: string;
  pending: string;
};
type AirborneInput = FlightState & {
  at: number;
  target: "repeat-space" | "idle";
  after: FlightState | null;
};

async function armAirborneInput(page: Page, target: AirborneInput["target"]) {
  // A Playwright poll followed by keyboard/click RPCs can consume the entire
  // airborne interval. Dispatch on an observed native frame in the browser;
  // the first Space press below still comes from the real keyboard API.
  await stage(page).evaluate((node, target) => {
    const win = window as unknown as {
      singleJumpInput: AirborneInput | null;
      singleJumpInputObserver?: MutationObserver;
    };
    win.singleJumpInputObserver?.disconnect();
    win.singleJumpInput = null;
    const read = (): FlightState => ({
      action: node.dataset.action ?? "",
      position: Number(node.dataset.framePosition),
      frameId: Number(node.dataset.frameId),
      returnAction: node.dataset.returnAction ?? "",
      pending: node.dataset.pendingAction ?? "",
    });
    const trigger = () => {
      const current = read();
      if (win.singleJumpInput) {
        // The idle button updates React state. Record the painted pending
        // state when it appears, even if the test runner returns after landing.
        if (current.action === "jump" && current.pending === "idle") {
          win.singleJumpInput.after = current;
          win.singleJumpInputObserver?.disconnect();
        }
        return;
      }
      if (
        current.action !== "jump" ||
        current.position < 9 ||
        current.position >= 23
      )
        return;
      const receipt: AirborneInput = {
        ...current,
        at: performance.now(),
        target,
        after: null,
      };
      win.singleJumpInput = receipt;
      if (target === "repeat-space") {
        win.singleJumpInputObserver?.disconnect();
        for (let press = 0; press < 2; press++)
          node.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: " ",
              code: "Space",
              repeat: true,
              bubbles: true,
              cancelable: true,
            }),
          );
        receipt.after = read();
      } else {
        const button = document.querySelector<HTMLButtonElement>(
          '[data-testid="dual-idle"]',
        );
        if (!button) throw Error("Missing idle movement control");
        button.click();
      }
    };
    win.singleJumpInputObserver = new MutationObserver(trigger);
    win.singleJumpInputObserver.observe(node, { attributes: true });
    trigger();
  }, target);
}

async function airborneInput(page: Page): Promise<AirborneInput> {
  await page.waitForFunction(
    () =>
      Boolean(
        (window as unknown as { singleJumpInput: AirborneInput | null })
          .singleJumpInput?.after,
      ),
    undefined,
    { timeout: 5_000 },
  );
  return stage(page).evaluate(() => {
    const win = window as unknown as {
      singleJumpInput: AirborneInput;
      singleJumpInputObserver?: MutationObserver;
    };
    win.singleJumpInputObserver?.disconnect();
    return win.singleJumpInput;
  });
}

for (const character of ["male", "female"] as const) {
  test(`${character}: one jump returns to running, exports native art and reopens independently`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(900_000);
    const dir = `${outputRoot}/${character}`;
    await mkdir(dir, { recursive: true });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/workbench.html?mode=paired&character=${character}`);
    await ready(page);
    await expect(page.getByTestId("dual-motion-mode")).toHaveValue(
      "single-jump",
    );
    await page.getByTestId("dual-complete-look").click();
    await ready(page);
    await expect(page.getByTestId("dual-outfit")).toHaveValue("polished-day");
    await view(page, "side");
    await pose(page, "jump");
    await expect(stage(page)).toHaveAttribute("data-frame-count", "28");
    await expect(stage(page)).toHaveAttribute("data-fps", "24");
    await expect(stage(page)).toHaveAttribute(
      "data-frame-id",
      character === "male" ? "63" : "58",
    );

    // Inspecting the full source sequence remains explicit and reversible.
    await page.getByTestId("dual-motion-mode").selectOption("source");
    await pose(page, "jump", 37);
    await expect(stage(page)).toHaveAttribute("data-frame-count", "50");
    const legacyPath = `${dir}/source-mode.zip`;
    const legacy = await exported(page, "dual-save-project", legacyPath);
    const legacyManifest = json(unzipSync(legacy)["manifest.json"]);
    expect(legacyManifest.version).toBe(1);
    expect(legacyManifest.motionMode).toBeUndefined();
    await page.getByTestId("dual-motion-mode").selectOption("single-jump");
    await page.getByTestId("dual-project-input").setInputFiles(legacyPath);
    await ready(page);
    await expect(page.getByTestId("dual-motion-mode")).toHaveValue("source");
    await expect(stage(page)).toHaveAttribute("data-frame-position", "37");
    const legacyAgain = await exported(
      page,
      "dual-save-project",
      `${dir}/source-mode-reopened.zip`,
    );
    expect(sha(legacyAgain)).toBe(sha(legacy));
    await rm(`${dir}/source-mode-reopened.zip`);
    await page.getByTestId("dual-motion-mode").selectOption("single-jump");

    // A press during running schedules one jump. Repeated Space cannot start
    // a second jump or reset the current takeoff/landing frames.
    await pose(page, "run");
    await collectPlayback(page);
    await armAirborneInput(page, "repeat-space");
    await page.getByTestId("dual-run").click();
    await expect(stage(page)).toHaveAttribute("data-action", "run");
    await stage(page).focus();
    await page.keyboard.down("Space");
    const repeatedSpace = await airborneInput(page);
    expect(repeatedSpace.target).toBe("repeat-space");
    expect(repeatedSpace.action).toBe("jump");
    expect(repeatedSpace.returnAction).toBe("run");
    expect(repeatedSpace.position).toBeGreaterThanOrEqual(9);
    expect(repeatedSpace.position).toBeLessThan(23);
    expect(repeatedSpace.after).toMatchObject({
      action: "jump",
      position: repeatedSpace.position,
      frameId: repeatedSpace.frameId,
      returnAction: "run",
      pending: repeatedSpace.pending,
    });
    await page.keyboard.up("Space");
    await expect(stage(page)).toHaveAttribute("data-action", "run", {
      timeout: 5_000,
    });
    await page.waitForTimeout(1_350);
    await expect(stage(page)).toHaveAttribute("data-action", "run");
    const runningJump = await playback(page);
    const actions = runningJump
      .map((row) => row.action)
      .filter((action, i, all) => i === 0 || action !== all[i - 1]);
    expect(actions).toEqual(["run", "jump", "run"]);
    const jumpPositions = runningJump
      .filter((row) => row.action === "jump")
      .map((row) => Number(row.position));
    expect(
      jumpPositions.every(
        (position, index) =>
          index === 0 || position >= jumpPositions[index - 1],
      ),
      "Repeated Space must not rewind the native jump sequence",
    ).toBe(true);
    const lastMovingJump = Math.max(
      ...runningJump
        .filter((r) => r.action === "jump")
        .map((r) => Number(r.position)),
    );
    expect(lastMovingJump).toBeGreaterThanOrEqual(20);
    expect(lastMovingJump).toBeLessThan(23);

    // An idle request during flight must wait for the authored full landing.
    await armAirborneInput(page, "idle");
    await page.getByTestId("dual-jump-once").click();
    const idleInput = await airborneInput(page);
    expect(idleInput.target).toBe("idle");
    expect(idleInput.action).toBe("jump");
    expect(idleInput.returnAction).toBe("run");
    expect(idleInput.position).toBeGreaterThanOrEqual(9);
    expect(idleInput.position).toBeLessThan(23);
    expect(idleInput.after).toMatchObject({
      action: "jump",
      pending: "idle",
    });
    await expect(stage(page)).toHaveAttribute("data-action", "idle", {
      timeout: 5_000,
    });
    await pause(page);
    const held = await stage(page).getAttribute("data-frame-id");
    await page.waitForTimeout(160);
    await expect(stage(page)).toHaveAttribute("data-frame-id", held!);
    await pose(page, "jump", 7);
    await expect(stage(page)).toHaveAttribute("data-paused", "true");
    const savedPath = `${dir}/single-jump.zip`;
    const saved = await exported(page, "dual-save-project", savedPath);
    const savedFiles = unzipSync(saved),
      savedManifest = json(savedFiles["manifest.json"]);
    expect(savedManifest.version).toBe(2);
    expect(savedManifest.motionMode).toBe("single-jump");
    for (const source of ["original", "side"] as const) {
      await writeFile(
        `${dir}/${source}.wardrobe.zip`,
        savedFiles[`${source}.wardrobe.zip`],
      );
      const native = unzipSync(savedFiles[`${source}.wardrobe.zip`]);
      const document = json(native["document.json"]);
      expect(sha(native["source.character.zip"])).toBe(document.sourceSha256);
      expect(sha(native["registration.json"])).toBe(
        document.registrationSha256,
      );
      expect(document.version).toBe(2); // Native appearance format is unchanged.
    }
    await page.getByTestId("dual-motion-mode").selectOption("source");
    await page.getByTestId("dual-project-input").setInputFiles(savedPath);
    await ready(page);
    await expect(page.getByTestId("dual-motion-mode")).toHaveValue(
      "single-jump",
    );
    await expect(stage(page)).toHaveAttribute("data-frame-position", "7");
    await expect(stage(page)).toHaveAttribute("data-frame-count", "28");

    const rows: Array<Record<string, unknown>> = [];
    for (const source of ["side", "original"] as const) {
      await view(page, source);
      await pose(page, "jump");
      await expect(stage(page)).toHaveAttribute(
        "data-frame-count",
        source === "side" ? "28" : "39",
      );
      const packPath = `${dir}/${source}.character.zip`;
      const packBytes = await exported(page, "dual-export-pack", packPath);
      const files = unzipSync(packBytes),
        manifest = json(files["manifest.json"]),
        config = json(files["character.json"]);
      expect(config.sourceMetadata.gameplayMotion.format).toBe(
        "gathria-gameplay-motion",
      );
      expect(config.sourceMetadata.gameplayMotion.jumpReturn).toBe(
        "previous-locomotion",
      );
      expect(config.sourceMetadata.gameplayMotion.id).toBe(
        `kling-${character}-${source}-single-jump-${source === "side" ? (character === "male" ? "v7" : "v6") : "v2"}`,
      );
      expect(
        config.sourceMetadata.gameplayMotion.routes
          .filter(
            (route: { from: string; to: string }) =>
              route.from === "run" && route.to === "jump",
          )
          .map((route: { exit: number; entry: number }) => [
            route.exit,
            route.entry,
          ])
          .sort((a: number[], b: number[]) => a[0] - b[0]),
      ).toEqual(
        source === "original"
          ? [
              [5, 0],
              [13, 0],
            ]
          : character === "male"
            ? [
                [4, 0],
                [10, 0],
                [16, 0],
              ]
            : [
                [1, 0],
                [7, 0],
                [13, 0],
              ],
      );
      expect(
        config.sourceMetadata.gameplayMotion.routes
          .filter(
            (route: { from: string; to: string }) =>
              route.from === "jump" && route.to === "run",
          )
          .map((route: { exit: number; entry: number }) => [
            route.exit,
            route.entry,
          ]),
      ).toEqual(
        source === "original"
          ? [
              [30, 4],
              [39, 4],
            ]
          : character === "male"
            ? [
                [23, 9],
                [28, 11],
              ]
            : [
                [23, 7],
                [28, 8],
              ],
      );
      expect(
        config.sourceMetadata.gameplayMotion.routes.find(
          (route: { from: string; to: string }) =>
            route.from === "jump" && route.to === "run",
        ).leadIn,
      ).toEqual(
        source === "side"
          ? character === "male"
            ? [88, 89]
            : [83, 84]
          : undefined,
      );
      expect(manifest.animations.jump.loop).toBe(false);
      expect(manifest.animations.jump.fps).toBe(24);
      const gifs: Record<string, Record<string, string>> = {
        jump: {},
        flow: {},
      };
      for (const facing of ["right", "left"] as const) {
        await pose(page, "jump", 0, facing);
        gifs.jump[facing] = `${dir}/${source}-jump-${facing}.gif`;
        await exported(page, "dual-export-gif", gifs.jump[facing]);
        gifs.flow[facing] = `${dir}/${source}-run-jump-run-${facing}.gif`;
        await exported(page, "dual-export-run-jump-gif", gifs.flow[facing]);
      }
      await pose(page, "jump", source === "side" ? 12 : 16);
      await page.screenshot({
        path: `${dir}/${source}-workspace.png`,
        fullPage: true,
      });
      rows.push({
        character,
        view: source,
        pack: packPath,
        project: `${dir}/${source}.wardrobe.zip`,
        closeRunCycle: true,
        historicalJumpGifs: Object.fromEntries(
          ["right", "left"].map((facing) => [
            facing,
            `docs/kling-single-jump/review/${character}/${source}-jump-${facing}.gif`,
          ]),
        ),
        gifs,
        baseline:
          source === "side"
            ? `docs/paired-polish/review/${character}/side.character.zip`
            : `docs/matched-hair/review/${character}/original.character.zip`,
      });
    }
    await writeFile(
      `${dir}/playback.json`,
      JSON.stringify(
        {
          character,
          runningJump,
          actions,
          airborneInputs: [repeatedSpace, idleInput],
          repeatDoesNotReplay: true,
          midairIdleWaitsForLanding: true,
          legacyV1ByteExact: true,
          v2ModeAndPreviewRestored: true,
          pageErrors: errors,
        },
        null,
        2,
      ) + "\n",
    );
    await writeFile(
      `${dir}/exports.json`,
      JSON.stringify(rows, null, 2) + "\n",
    );
    await page.close();

    // Each exported pack must control itself in a fresh player after the
    // wardrobe closes. No live editor/compositor can supply missing behavior.
    for (const row of rows) {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 900 },
      });
      const forbidden: string[] = [];
      context.on("request", (request) => {
        if (
          /\/src\/(?:wardrobe|appearance|side-view|skeletal)\/|\/workbench\.html/.test(
            request.url(),
          )
        )
          forbidden.push(request.url());
      });
      const player = await context.newPage();
      try {
        await player.goto("/player.html");
        await player.locator("#player-zip").setInputFiles(String(row.pack));
        await expect(player.locator(".player-status")).toContainText(
          "Loaded:",
          { timeout: 180_000 },
        );
        const canvas = player.getByTestId("consumer-canvas");
        await player.getByRole("button", { name: "Run", exact: true }).click();
        await expect(canvas).toHaveAttribute("data-action", "run", {
          timeout: 5_000,
        });
        await player.getByRole("button", { name: "Jump", exact: true }).click();
        await expect(canvas).toHaveAttribute("data-action", "jump", {
          timeout: 5_000,
        });
        await expect(canvas).toHaveAttribute("data-action", "run", {
          timeout: 5_000,
        });
        await player.screenshot({
          path: `${dir}/${row.view}-independent-player.png`,
          fullPage: true,
        });
        const pending = player.waitForEvent("download");
        await player
          .getByRole("button", {
            name: "Export selected CharacterPack",
            exact: true,
          })
          .click();
        const result = await pending,
          reexport = `${dir}/${row.view}-reexport.zip`;
        await result.saveAs(reexport);
        expect(sha(await readFile(reexport))).toBe(
          sha(await readFile(String(row.pack))),
        );
        await rm(reexport);
        expect(forbidden).toEqual([]);
      } finally {
        await context.close();
      }
    }
    expect(errors).toEqual([]);
    const audit = execFileSync(
      "node",
      ["scripts/verify-single-jump-exports.mjs", `${dir}/exports.json`],
      {
        encoding: "utf8",
        timeout: 360_000,
        maxBuffer: 8 * 1024 * 1024,
      },
    );
    expect(JSON.parse(audit).passed).toBe(true);
  });

  test(`${character}: resuming the last landing frame does not replay takeoff`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto(`/workbench.html?mode=paired&character=${character}`);
    await ready(page);
    await view(page, "side");
    await pose(page, "jump", 27);
    await collectPlayback(page);
    await page.getByTestId("dual-play-pause").click();
    await expect(stage(page)).toHaveAttribute("data-action", "idle", {
      timeout: 5_000,
    });
    const records = await playback(page);
    const jumpPositions = records
      .filter((row) => row.action === "jump")
      .map((row) => Number(row.position));
    expect(jumpPositions.length).toBeGreaterThan(0);
    expect(jumpPositions.every((position) => position === 27)).toBe(true);
    await page.getByTestId("dual-motion-mode").selectOption("source");
    await pose(page, "jump", 49);
    await collectPlayback(page);
    await page.getByTestId("dual-play-pause").click();
    await expect
      .poll(async () =>
        Number(await stage(page).getAttribute("data-frame-position")),
      )
      .toBeLessThan(10);
    await pause(page);
    const legacy = await playback(page);
    expect(
      legacy.some((row) => row.action === "jump" && Number(row.position) < 10),
    ).toBe(true);
    await mkdir(`${outputRoot}/${character}`, { recursive: true });
    await writeFile(
      `${outputRoot}/${character}/last-landing-resume.json`,
      JSON.stringify(
        {
          gameplayLastFrame: records,
          sourceModeReplay: legacy,
          gameplayDoesNotReplayTakeoff: true,
          legacyReplayRetained: true,
        },
        null,
        2,
      ) + "\n",
    );
  });
}
