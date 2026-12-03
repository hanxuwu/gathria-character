import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const cases = [
  ["male-original-day", "male", "wardrobe", ""],
  ["male-original-wedding", "male", "wardrobe", ""],
  ["female-original-day", "female", "wardrobe", ""],
  ["female-original-wedding", "female", "wardrobe", ""],
  ["male-side-day", "male", "side-view", "core-daily"],
  ["female-side-day", "female", "side-view", "tailored"],
];
const browser = await chromium.launch({ headless: true });
const out = [];
try {
  for (const [id, character, mode, collection] of cases) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.loadProbe = { workers: [], status: [], longTasks: [] };
      const ActualWorker = window.Worker;
      window.Worker = class extends ActualWorker {
        constructor(url, options) {
          const row = { url: String(url), createdAt: performance.now() };
          super(url, options);
          this.probe = row;
          window.loadProbe.workers.push(row);
          this.addEventListener("message", (e) => {
            row.endedAt = performance.now();
            row.ok = e.data?.ok;
          });
          this.addEventListener("error", () => {
            row.failedAt = performance.now();
          });
        }
        postMessage(message, ...args) {
          Object.assign(this.probe, {
            kind: message?.kind,
            sentAt: performance.now(),
            inputBytes:
              (message?.bytes?.length ?? 0) +
              (message?.patch?.length ?? 0) +
              (message?.ownership?.length ?? 0),
            dimensions: message?.dimensions ?? message?.expected,
          });
          return super.postMessage(message, ...args);
        }
        terminate() {
          this.probe.terminatedAt = performance.now();
          return super.terminate();
        }
      };
      new PerformanceObserver((list) =>
        window.loadProbe.longTasks.push(
          ...list
            .getEntries()
            .map((e) => ({ start: e.startTime, duration: e.duration })),
        ),
      ).observe({ type: "longtask", buffered: true });
      setInterval(() => {
        const texts = [
          ...document.querySelectorAll(
            '.wardrobe-status,[data-testid="side-status"],.side-loading',
          ),
        ].map((e) => e.textContent.trim());
        const value = texts.join(" | ");
        if (value && window.loadProbe.status.at(-1)?.value !== value)
          window.loadProbe.status.push({ at: performance.now(), value });
      }, 50);
    });
    const query = new URLSearchParams({ character, mode, look: id });
    if (collection) query.set("collection", collection);
    await page.goto(
      (process.env.PROFILE_BASE_URL ?? "http://127.0.0.1:5192") +
        "/workbench.html?" +
        query,
      { waitUntil: "domcontentloaded" },
    );
    await page.waitForFunction(
      () => {
        const root = document.querySelector(
          '.wardrobe-editor,[data-testid="side-playground"]',
        );
        const stage = document.querySelector(
          '[data-testid="wardrobe-preview"],[data-testid="side-stage"]',
        );
        return root?.getAttribute("aria-busy") === "false" && stage?.width > 0;
      },
      null,
      { timeout: 180000 },
    );
    const result = await page.evaluate(() => ({
      readyAt: performance.now(),
      ...window.loadProbe,
      resources: performance
        .getEntriesByType("resource")
        .map((e) => ({
          name: e.name,
          start: e.startTime,
          duration: e.duration,
          transferSize: e.transferSize,
          encodedBodySize: e.encodedBodySize,
          decodedBodySize: e.decodedBodySize,
        })),
      canvas: document
        .querySelector(
          '[data-testid="wardrobe-preview"],[data-testid="side-stage"]',
        )
        .toDataURL(),
    }));
    const canvasSha256 = createHash("sha256")
      .update(result.canvas)
      .digest("hex");
    delete result.canvas;
    const row = {
      id,
      browser: browser.version(),
      cacheDisabled: true,
      errors,
      canvasSha256,
      ...result,
    };
    out.push(row);
    writeFileSync(
      process.env.PROFILE_OUTPUT ?? "/tmp/core-look-loading.json",
      JSON.stringify(out, null, 2) + "\n",
    );
    console.log(
      JSON.stringify({
        id,
        readyMs: Math.round(row.readyAt),
        workers: row.workers.length,
        workerMs: Math.round(
          row.workers.reduce((n, w) => n + (w.endedAt - w.sentAt || 0), 0),
        ),
        zipMB: +(
          row.resources
            .filter((r) => r.name.includes(".zip"))
            .reduce((n, r) => n + r.encodedBodySize, 0) /
          1024 /
          1024
        ).toFixed(2),
        longTaskMs: Math.round(
          row.longTasks.reduce((n, t) => n + t.duration, 0),
        ),
        lastStatus: row.status.at(-1)?.value,
        errors,
      }),
    );
    await context.close();
  }
} finally {
  await browser.close();
}
