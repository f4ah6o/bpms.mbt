import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

const DIST_DIR = resolve(process.cwd(), "site/dist");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function startStaticServer(rootDir) {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const rel = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
      const filePath = join(rootDir, rel);
      if (!existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const ext = extname(filePath);
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      res.end(readFileSync(filePath));
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function run() {
  assert.ok(existsSync(join(DIST_DIR, "index.html")), "site/dist/index.html must exist before running E2E");
  assert.ok(existsSync(join(DIST_DIR, ".nojekyll")), "site/dist/.nojekyll must exist");
  assert.ok(existsSync(join(DIST_DIR, "version.json")), "site/dist/version.json must exist");

  const { server, url } = await startStaticServer(DIST_DIR);
  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });

    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForSelector('#deployedList [data-action="start-instance"]');

    // Hidden alert banners must stay visually hidden when DB opens cleanly without legacy archive
    assert.equal(await page.locator("#dbErrorBanner").isVisible(), false, "#dbErrorBanner must be hidden on normal startup");
    assert.equal(await page.locator("#archiveBanner").isVisible(), false, "#archiveBanner must be hidden when no legacy records exist");

    // Verify 2.5D pixel-art library simulation canvas renders non-blank pixels and toggles play/pause
    const simMetrics = await page.evaluate(() => {
      const canvas = document.getElementById("librarySimCanvas");
      if (!canvas) return null;
      const ctx = canvas.getContext("2d");
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let nonTransparent = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 0) nonTransparent += 1;
      }
      return {
        width: canvas.width,
        height: canvas.height,
        stage: canvas.dataset.simStage,
        nonTransparent,
      };
    });
    assert.ok(simMetrics && simMetrics.width === 480 && simMetrics.height === 300, "Expected 480x300 2.5D simulation canvas");
    assert.ok(simMetrics.nonTransparent > 10_000, "Expected rendered 2.5D pixel-art scene");
    assert.equal(simMetrics.stage, "idle", "Expected initial simulation stage to be idle");
    assert.ok((await page.locator("#simBpmnViewport svg").count()) >= 1, "Expected live BPMN SVG next to 2.5D simulation");

    await page.click("#btnSimTogglePlay");
    assert.equal(await page.getAttribute("#btnSimTogglePlay", "aria-pressed"), "true");
    await page.click("#btnSimTogglePlay");
    assert.equal(await page.getAttribute("#btnSimTogglePlay", "aria-pressed"), "false");

    // Verify 4 templates & initial SVG preview
    const templateCount = await page.locator("#templateList .template-card").count();
    assert.equal(templateCount, 4, "Expected 4 library templates");
    assert.ok((await page.locator("#xmlPreviewViewport svg").count()) >= 1, "Expected BPMN SVG preview");

    // Toggle preview to Business Flow
    await page.click("#btnPreviewFlow");
    assert.ok((await page.locator("#xmlPreviewViewport svg").count()) >= 1, "Expected Business Flow SVG");
    await page.click("#btnPreviewBpmn");

    // Verify ScriptTask rejection example
    await page.click('[data-template-key="library-unsupported-script"]');
    await page.click("#btnValidate");
    const validationText = await page.locator("#validationOutput").textContent();
    assert.ok(validationText.includes("autoCatalogScript"), "Expected autoCatalogScript diagnostic");

    // Start library-batch-reservation instance
    await page.click('#deployedList [data-action="start-instance"]');
    await page.waitForSelector(".work-form");

    // R12 UI role-switch consistency check: patron (1 item) -> library.counter (0) -> admin (1) -> patron (1)
    assert.equal((await page.locator("#inboxCount").textContent()).trim(), "1");
    await page.selectOption("#roleSelect", "library.counter");
    await page.waitForFunction(() => document.getElementById("inboxCount")?.textContent?.trim() === "0");
    await page.selectOption("#roleSelect", "admin");
    await page.waitForFunction(() => document.getElementById("inboxCount")?.textContent?.trim() === "1");
    await page.selectOption("#roleSelect", "patron");
    await page.waitForSelector(".work-form");
    assert.equal((await page.locator("#inboxCount").textContent()).trim(), "1");

    // 1. patron completes submitReservation
    await page.click('.work-form button[type="submit"]');
    await page.locator(".work-form").waitFor({ state: "detached" });

    // 2. library.counter accepts reviewRequest -> parallel split
    await page.selectOption("#roleSelect", "library.counter");
    await page.waitForSelector('.work-form[data-form-ref="library.review@1"]');
    await page.click('.work-form button[type="submit"]');
    await page.locator(".work-form").waitFor({ state: "detached" });
    await page.waitForFunction(
      () => document.getElementById("librarySimCanvas")?.dataset.simStage === "parallel",
    );

    // 3. library.upper completes reserveUpperVolume
    await page.selectOption("#roleSelect", "library.upper");
    await page.waitForSelector('.work-form[data-form-ref="library.upper@1"]');
    await page.click('.work-form button[type="submit"]');
    await page.locator(".work-form").waitFor({ state: "detached" });

    // 4. Close page and reopen a fresh page in the same context (verifies IndexedDB persistence)
    await page.close();
    const page1 = await context.newPage();
    page1.on("pageerror", (e) => errors.push(`page1 pageerror: ${e.message}`));
    await page1.goto(url, { waitUntil: "networkidle" });
    await page1.waitForSelector('#deployedList [data-action="start-instance"]');

    // Deploy v2 (PT30S) while v1 instance is still running (version pinning check)
    await page1.click('[data-template-key="library-batch-reservation"]');
    const currentXml = await page1.inputValue("#xmlInput");
    await page1.fill("#xmlInput", currentXml.replace("PT10S", "PT30S"));
    await page1.fill("#defLabelInput", "上下巻の一括予約 v2");
    await page1.click("#btnDeploy");
    await page1.waitForFunction(() => document.querySelectorAll("#deployedList .item-card").length === 2);

    // 5. Open second tab concurrently; complete reserveLowerVolume in Tab 2
    const page2 = await context.newPage();
    page2.on("pageerror", (e) => errors.push(`page2 pageerror: ${e.message}`));
    await page2.goto(url, { waitUntil: "networkidle" });
    await page2.click('[data-tab="inbox"]');
    await page2.selectOption("#roleSelect", "library.lower");
    await page2.waitForSelector('.work-form[data-form-ref="library.lower@1"]');
    const joinStartMs = Date.now();
    await page2.click('.work-form button[type="submit"]');
    await page2.locator(".work-form").waitFor({ state: "detached" });

    // 6. Real-time wall-clock PT10S timer check across reload:
    // At ~3s, timer must NOT have fired yet
    await page1.waitForTimeout(3_000);
    await page1.reload({ waitUntil: "networkidle" });
    await page1.click('[data-tab="instances"]');
    await page1.waitForSelector("#instanceDetail table");
    const earlyDetail = await page1.locator("#instanceDetail").textContent();
    assert.ok(earlyDetail.includes("pending"), "Expected PT10S timer still pending before 10s");

    // Wait past 10s wall-clock (total ~11.5s from join)
    const remainingMs = Math.max(1_000, 11_500 - (Date.now() - joinStartMs));
    await page1.waitForTimeout(remainingMs);
    await page1.reload({ waitUntil: "networkidle" });
    await page1.click('[data-tab="inbox"]');
    await page1.selectOption("#roleSelect", "library.counter");
    await page1.waitForSelector('.work-form[data-form-ref="library.notify@1"]');

    // Complete notifyReady -> checkoutBooks -> completed
    await page1.click('.work-form button[type="submit"]');
    await page1.waitForSelector('.work-form[data-form-ref="library.checkout@1"]');
    await page1.click('.work-form button[type="submit"]');
    await page1.locator(".work-form").waitFor({ state: "detached" });

    await page1.click('[data-tab="instances"]');
    await page1.waitForFunction(() =>
      (document.querySelector("#instanceDetail")?.textContent || "").includes("completed"),
    );
    await page1.waitForFunction(
      () => document.getElementById("librarySimCanvas")?.dataset.simStage === "completed",
    );

    // 7. Run integrated self-test and confirm production instance count remains 1
    await page1.click("#btnSelfTest");
    await page1.waitForSelector('#selfTestReport[data-selftest-status="passed"]', { timeout: 15_000 });
    const instCountText = await page1.locator("#instanceCount").textContent();
    assert.equal(instCountText.trim(), "1", "Self-test must not mutate production DB instances");

    // 8. Check Business Flow toggle on instance detail
    await page1.click("#btnInstFlow");
    assert.ok((await page1.locator("#instanceSvgViewport svg").count()) >= 1);

    // 9. Verify 2.5D simulation Auto-Demo button starts and stops cleanly
    await page1.click("#btnSimAutoDemo");
    await page1.waitForFunction(
      () => document.getElementById("librarySimCanvas")?.dataset.simAutoDemo === "true",
    );
    assert.equal(await page1.getAttribute("#btnSimAutoDemo", "aria-pressed"), "true");
    await page1.waitForTimeout(300);
    await page1.click("#btnSimAutoDemo");
    assert.equal(await page1.getAttribute("#btnSimAutoDemo", "aria-pressed"), "false");
    assert.equal(await page1.getAttribute("#librarySimCanvas", "data-sim-auto-demo"), "false");

    assert.deepEqual(errors, [], `Expected zero browser errors, got: ${errors.join("; ")}`);
    console.log("Playwright Chromium E2E passed (including real-time PT10S timer, multi-tab sync, reload persistence, version pinning, and isolated self-test).");
    await page2.close();
    await page1.close();
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
