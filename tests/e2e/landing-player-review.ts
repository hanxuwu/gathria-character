import { createHash } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import {
  expect,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { unzipSync, zipSync } from "fflate";

const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const json = (bytes: Uint8Array) => JSON.parse(Buffer.from(bytes).toString());
type Sample = {
  at: number;
  action: string;
  position: number;
  frame: number;
  elapsed: number;
  pending: string;
  leadIn: boolean;
};
type PlayerClockWindow = Window & {
  landingPlayerClock: { now: number; advance: (milliseconds: number) => void };
};

// Match takeoff-refine's native-tick compatibility check. Asset loading,
// rendering and actual UI inputs remain real; only animation RAF is controlled
// so a busy browser cannot skip the landing drawings this check must inspect.
async function installPlayerClock(page: Page) {
  await page.addInitScript(() => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let nextId = 0;
    const clock = {
      now: 1000,
      advance(milliseconds: number) {
        this.now += milliseconds;
        const pending = [...callbacks.values()];
        callbacks.clear();
        for (const callback of pending) callback(this.now);
      },
    };
    (window as unknown as PlayerClockWindow).landingPlayerClock = clock;
    Object.defineProperty(performance, "now", { value: () => clock.now });
    window.requestAnimationFrame = (callback) => {
      const id = ++nextId;
      callbacks.set(id, callback);
      return id;
    };
    window.cancelAnimationFrame = (id) => callbacks.delete(id);
  });
}
async function advancePlayerClock(page: Page, milliseconds: number) {
  await page.evaluate(
    (delta) =>
      (window as unknown as PlayerClockWindow).landingPlayerClock.advance(
        delta,
      ),
    milliseconds,
  );
  await page.evaluate(
    () => new Promise<void>((resolve) => window.setTimeout(resolve, 0)),
  );
}
async function playerSample(canvas: Locator): Promise<Sample> {
  return canvas.evaluate((node) => ({
    at: performance.now(),
    action: node.dataset.action ?? "",
    position: Number(node.dataset.framePosition),
    frame: Number(node.dataset.frameId),
    elapsed: Number(node.dataset.elapsedMs),
    pending: node.dataset.pendingAction ?? "",
    leadIn: node.dataset.leadIn === "true",
  }));
}
function phases(records: Sample[]) {
  return records
    .map((row) => row.action)
    .filter((value, i, all) => i === 0 || value !== all[i - 1]);
}

// Shared by the complete UI-export test and the isolated compatibility rerun.
// Current rows must point to real application downloads; archived variants are
// reconstructed from committed metadata and published atlas bytes below.
export async function reviewLandingPlayerVariants({
  browser,
  character,
  directory,
  rows,
  playerUrl = "/player.html",
}: {
  browser: Browser;
  character: "male" | "female";
  directory: string;
  rows: Array<Record<string, unknown>>;
  playerUrl?: string;
}) {
  for (const row of rows) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const player = await context.newPage();
    await installPlayerClock(player);
    const requests: string[] = [];
    player.on("request", (request) => {
      if (
        /\/src\/(?:wardrobe|appearance|side-view|skeletal)\/|\/workbench\.html/.test(
          request.url(),
        )
      )
        requests.push(request.url());
    });
    try {
      await player.goto(playerUrl);
      const variants =
        row.view === "side"
          ? ["current", "historical-v1", "historical-v2"]
          : ["current", "historical-v1"];
      for (const variant of variants) {
        let file = String(row.pack);
        if (variant !== "current") {
          // Reconstruct the old review package from its committed actual JSON
          // and the byte-identical published atlas; no previous /tmp is needed.
          const files = unzipSync(await readFile(String(row.baseline)));
          const historicalRoot =
            variant === "historical-v2"
              ? `docs/kling-landing-run/review/${character}/${row.view}`
              : null;
          files["manifest.json"] = await readFile(
            historicalRoot
              ? `${historicalRoot}.manifest.json`
              : String(row.previousManifest),
          );
          files["character.json"] = await readFile(
            historicalRoot
              ? `${historicalRoot}.character.json`
              : String(row.previousMetadata),
          );
          file = `${directory}/${row.view}-${variant}.character.zip`;
          await writeFile(
            file,
            zipSync(files, { level: 0, mtime: new Date(2020, 0, 1) }),
          );
        }
        const bytes = await readFile(file),
          files = unzipSync(bytes);
        const profile = json(files["character.json"]).sourceMetadata
          .gameplayMotion;
        const exit = profile.routes.find(
          (r: { from: string; to: string }) =>
            r.from === "jump" && r.to === "run",
        ).exit;
        await player.goto(playerUrl);
        await player.locator("#player-zip").setInputFiles(file);
        await expect(player.locator(".player-status")).toContainText(
          "Loaded:",
          { timeout: 180_000 },
        );
        const canvas = player.getByTestId("consumer-canvas");
        await expect(canvas).toHaveAttribute("data-gameplay-motion", "true");
        await player.getByRole("button", { name: "Run", exact: true }).click();
        // Run can be queued at Idle's native cycle boundary. Only this
        // compatibility check controls RAF; workbench timing stays real.
        const tickMs = 1000 / profile.actions.run.fps;
        await advancePlayerClock(player, 0);
        for (
          let i = 0;
          i <= profile.actions.idle.frames.length &&
          (await canvas.getAttribute("data-action")) !== "run";
          i++
        )
          await advancePlayerClock(player, tickMs);
        await expect(canvas).toHaveAttribute("data-action", "run", {
          timeout: 5000,
        });
        const initialRun = profile.routes
          .filter(
            (route: { from: string; to: string }) =>
              route.from === "idle" && route.to === "run",
          )
          .sort(
            (a: { exit: number }, b: { exit: number }) => a.exit - b.exit,
          )[0];
        await expect(canvas).toHaveAttribute(
          "data-frame-position",
          String(initialRun.entry),
        );
        const records = [await playerSample(canvas)];
        await player.getByRole("button", { name: "Jump", exact: true }).click();
        const frameBudget =
          profile.actions.run.frames.length +
          profile.actions.jump.frames.length +
          profile.routes.reduce(
            (count: number, route: { leadIn?: number[] }) =>
              count + (route.leadIn?.length ?? 0),
            0,
          ) +
          2;
        let observedJump = false;
        for (let i = 0; i < frameBudget; i++) {
          await advancePlayerClock(player, tickMs);
          const sample = await playerSample(canvas);
          records.push(sample);
          observedJump ||= sample.action === "jump";
          if (observedJump && sample.action === "run") break;
        }
        await writeFile(
          `${directory}/${row.view}-${variant}-player.json`,
          JSON.stringify(
            {
              profileId: profile.id,
              animationClock: "controlled-native-ticks",
              tickMs,
              exit,
              records,
              legacyProfileRetained: variant !== "current",
            },
            null,
            2,
          ) + "\n",
        );
        expect(phases(records)).toEqual(["run", "jump", "run"]);
        const positions = records
          .filter((r) => r.action === "jump")
          .map((r) => r.position);
        expect(Math.max(...positions)).toBeLessThan(exit);
        expect(Math.max(...positions)).toBeGreaterThanOrEqual(exit - 3);
        if (variant === "current") {
          await player.screenshot({
            path: `${directory}/${row.view}-independent-player.png`,
            fullPage: true,
          });
          const pending = player.waitForEvent("download");
          await player
            .getByRole("button", {
              name: "Export selected CharacterPack",
              exact: true,
            })
            .click();
          const download = await pending,
            path = `${directory}/${row.view}-reexport.zip`;
          await download.saveAs(path);
          expect(sha(await readFile(path))).toBe(sha(bytes));
          await rm(path);
        } else await rm(file);
      }
      expect(requests).toEqual([]);
    } finally {
      await context.close();
    }
  }
}
