// Real Chromium UI/IDB qualification. Default tests the bounded R013 site;
// --baseline permits a built R012 site for same-runner comparison.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

const baseline = process.argv.includes("--baseline");
const dirArg = process.argv.find((x) => x.startsWith("--dist="));
const dist = resolve(dirArg ? dirArg.slice(7) : "site/dist");
const sizesArg = process.argv.find((x) => x.startsWith("--sizes="));
const sizes = sizesArg ? sizesArg.slice(8).split(",").map(Number) : [1000, 10000];
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const rel = new URL(req.url, "http://localhost").pathname.replace(/^\/+/, "") || "index.html";
  const file = join(dist, rel);
  if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/`;
let browser;
function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.ceil(p * s.length) - 1];
}
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.BPMS_CHROMIUM_PATH || undefined });
  for (const n of sizes) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(url);
      await page.waitForSelector('#deployedList [data-action="start-instance"]');
      await page.click('[data-tab="inbox"]');
      // Disposable context only: synthetic open work items, no production data or real user records.
      // Equal field shape to actual worklist items; no synthetic instance or definition state.
      await page.evaluate(async (n) => {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open("bpms_mbt_v1", 5);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        const tx = db.transaction("workItems", "readwrite");
        const done = new Promise((resolve, reject) => {
          tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        });
        for (let i = 0; i < n; i++) {
          tx.objectStore("workItems").put({
            key: `synthetic-${i}`, instance_id: `synthetic-${i}`, activation_id: `a-${i}`,
            node_id: "submitReservation", node_name: "Synthetic UI fixture",
            candidate_role: "patron", status: "open", assignee: null,
            form_ref: "library.request@1", created_at_ms: i,
          });
        }
        await done; db.close();
      }, n);
      await page.selectOption("#roleSelect", "library.counter");
      await page.waitForFunction(() => document.getElementById("inboxCount").textContent === "0");
      const times = [];
      for (let j = 0; j < 6; j++) {
        const sample = await page.evaluate(async (n) => {
          const role = document.getElementById("roleSelect");
          const start = performance.now();
          role.value = "patron";
          role.dispatchEvent(new Event("change", { bubbles: true }));
          await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error("worklist did not finish")), 60_000);
            const poll = () => {
              if (document.getElementById("inboxCount").textContent === String(n)) {
                clearTimeout(timeout);
                resolve();
              } else if (performance.now() - start < 60_000) requestAnimationFrame(poll);
            };
            poll();
          });
          // Include layout/read after DOM update, rather than only query Promise duration.
          const list = document.getElementById("workItemList");
          const height = list.scrollHeight;
          const cards = list.querySelectorAll("[data-work-activation]").length;
          const nodes = list.querySelectorAll("*").length;
          return { ms: performance.now() - start, height, cards, nodes };
        }, n);
        assert.equal(sample.cards, baseline ? n : Math.min(n, 50));
        assert.ok(sample.height > 0);
        if (j > 0) times.push(sample.ms);
        if (!baseline) assert.equal(await page.locator("#worklistRange").textContent(), `1–50 / ${n}件`);
        if (!baseline && j === 0) {
          assert.equal(await page.locator("#worklistRange").textContent(), `1–50 / ${n}件`);
          assert.equal(await page.locator("#worklistPrev").isDisabled(), true);
          assert.equal(await page.locator("[data-work-activation]").first().getAttribute("data-work-activation"), `a-${n-1}`);
          await page.click("#worklistNext");
          assert.equal(await page.locator("#worklistRange").textContent(), `51–100 / ${n}件`);
          assert.equal(await page.locator("[data-work-activation]").first().getAttribute("data-work-activation"), `a-${n-51}`);
          await page.click("#worklistPrev");
          assert.equal(await page.locator("[data-work-activation]").first().getAttribute("data-work-activation"), `a-${n-1}`);
          await page.click("#worklistNext");
        }
        if (j === 5) console.log(JSON.stringify({ n, baseline, ...sample, samples: times, p50: percentile(times, .5), p95: percentile(times, .95) }));
        await page.selectOption("#roleSelect", "library.counter");
        await page.waitForFunction(() => document.getElementById("inboxCount").textContent === "0");
        assert.equal(await page.locator("[data-work-activation]").count(), 0);
        if (!baseline) assert.equal(await page.locator("#worklistPager").isVisible(), false);
      }
      if (!baseline) {
        await page.selectOption("#roleSelect", "patron");
        await page.waitForFunction((n) => document.getElementById("inboxCount").textContent === String(n), n);
        await page.click("#worklistNext");
        await page.click('[data-tab="definitions"]');
        await page.click('#deployedList [data-action="start-instance"]');
        await page.waitForFunction((n) => document.getElementById("inboxCount").textContent === String(n + 1), n);
        assert.equal(await page.locator("#worklistRange").textContent(), `1–50 / ${n+1}件`);
        const first = await page.locator("[data-work-activation]").first().getAttribute("data-work-activation");
        assert.ok(!first.startsWith("a-"), "new actual runtime work item must be visible on the first page");
        assert.equal(await page.locator("[data-work-activation]").count(), 50);
      }
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  }
} finally { await browser?.close(); await new Promise((r) => server.close(r)); }
