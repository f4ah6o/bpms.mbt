#!/usr/bin/env node
/**
 * Round 13 (BPMS-R013) same-runner, same-browser Chromium ABBA benchmark:
 * Compares R012 (base SHA, unbounded DOM) vs R013 (HEAD, 50-card UI pagination).
 *
 * Separates IndexedDB query time from DOM render + layout time, checks exact
 * row-order parity between R012 full DOM and R013 paginated walk, excludes
 * warmup samples, and guards R012 10k with a strict timeout (recording TIMEOUT
 * without computing a speedup ratio if exceeded).
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

const DEFAULT_BASE_SHA = "c5b4102825fa7cf49bd9f0304c1437a3494a5a4e";
const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};

function parseArgs(argv) {
  const args = {
    baseSha: DEFAULT_BASE_SHA,
    pairs: 3,
    r012TenKTimeoutMs: 15_000,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--base-sha") args.baseSha = argv[++i];
    else if (a === "--pairs") args.pairs = Number(argv[++i]);
    else if (a === "--r012-10k-timeout-ms") args.r012TenKTimeoutMs = Number(argv[++i]);
  }
  return args;
}

function round3(x) {
  return Math.round(x * 1000) / 1000;
}

function percentile(values, p) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1));
  return round3(s[idx]);
}

function ensureCommit(repoRoot, sha) {
  try {
    execFileSync("git", ["cat-file", "-e", `${sha}^{commit}`], { cwd: repoRoot, stdio: "ignore" });
  } catch {
    execFileSync("git", ["fetch", "--no-tags", "--depth=1", "origin", sha], { cwd: repoRoot, stdio: "inherit" });
  }
}

function startStaticServer(distDir) {
  const server = createServer((req, res) => {
    const rel = new URL(req.url, "http://localhost").pathname.replace(/^\/+/, "") || "index.html";
    const file = join(distDir, rel);
    if (!existsSync(file)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  return new Promise((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => {
      resolvePromise({
        server,
        url: `http://127.0.0.1:${server.address().port}/`,
      });
    });
  });
}

async function seedSyntheticWorkItems(page, n) {
  await page.evaluate(async (count) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("bpms_mbt_v1", 5);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction("workItems", "readwrite");
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    const store = tx.objectStore("workItems");
    for (let i = 0; i < count; i += 1) {
      store.put({
        key: `synthetic-${i}`,
        instance_id: `synthetic-${i}`,
        activation_id: `a-${i}`,
        node_id: "submitReservation",
        node_name: "Synthetic UI fixture",
        candidate_role: "patron",
        status: "open",
        assignee: null,
        form_ref: "library.request@1",
        created_at_ms: i,
      });
    }
    await done;
    db.close();
  }, n);
}

async function installIdbTimingSpy(page) {
  await page.evaluate(() => {
    if (window.__r13IdbSpyInstalled) return;
    window.__r13IdbSpyInstalled = true;
    window.__r13IdbStats = { queryMs: 0, rowsFetched: 0, indexCalls: 0, storeCalls: 0 };
    const origIndexGetAll = IDBIndex.prototype.getAll;
    const origStoreGetAll = IDBObjectStore.prototype.getAll;
    IDBIndex.prototype.getAll = function (...args) {
      const isWork = this.objectStore?.name === "workItems";
      const t0 = isWork ? performance.now() : 0;
      const req = origIndexGetAll.apply(this, args);
      if (isWork) {
        window.__r13IdbStats.indexCalls += 1;
        req.addEventListener("success", () => {
          window.__r13IdbStats.queryMs += performance.now() - t0;
          if (Array.isArray(req.result)) window.__r13IdbStats.rowsFetched += req.result.length;
        });
      }
      return req;
    };
    IDBObjectStore.prototype.getAll = function (...args) {
      const isWork = this.name === "workItems";
      const t0 = isWork ? performance.now() : 0;
      const req = origStoreGetAll.apply(this, args);
      if (isWork) {
        window.__r13IdbStats.storeCalls += 1;
        req.addEventListener("success", () => {
          window.__r13IdbStats.queryMs += performance.now() - t0;
          if (Array.isArray(req.result)) window.__r13IdbStats.rowsFetched += req.result.length;
        });
      }
      return req;
    };
  });
}

async function measureOneSwitch(page, n, timeoutMs = 60_000) {
  await page.selectOption("#roleSelect", "library.counter");
  await page.waitForFunction(() => document.getElementById("inboxCount").textContent === "0");
  return page.evaluate(
    async ({ count, limitMs }) => {
      window.__r13IdbStats = { queryMs: 0, rowsFetched: 0, indexCalls: 0, storeCalls: 0 };
      const role = document.getElementById("roleSelect");
      const start = performance.now();
      role.value = "patron";
      role.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("TIMEOUT")), limitMs);
        const poll = () => {
          if (document.getElementById("inboxCount").textContent === String(count)) {
            clearTimeout(timer);
            resolve();
          } else if (performance.now() - start < limitMs) {
            requestAnimationFrame(poll);
          }
        };
        poll();
      });
      const list = document.getElementById("workItemList");
      const height = list.scrollHeight;
      const totalMs = performance.now() - start;
      const cards = list.querySelectorAll("[data-work-activation]").length;
      const nodes = list.querySelectorAll("*").length;
      const idbQueryMs = window.__r13IdbStats.queryMs;
      const domRenderAndLayoutMs = Math.max(0, totalMs - idbQueryMs);
      return {
        totalMs: Math.round(totalMs * 1000) / 1000,
        idbQueryMs: Math.round(idbQueryMs * 1000) / 1000,
        domRenderAndLayoutMs: Math.round(domRenderAndLayoutMs * 1000) / 1000,
        rowsFetched: window.__r13IdbStats.rowsFetched,
        storeGetAllCalls: window.__r13IdbStats.storeCalls,
        indexGetAllCalls: window.__r13IdbStats.indexCalls,
        cards,
        nodes,
        height,
      };
    },
    { count: n, limitMs: timeoutMs },
  );
}

async function openPreparedContext(browser, url, n) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  await page.goto(url);
  await page.waitForSelector('#deployedList [data-action="start-instance"]');
  await page.click('[data-tab="inbox"]');
  await seedSyntheticWorkItems(page, n);
  await installIdbTimingSpy(page);
  return { context, page, pageErrors };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const repoRoot = resolve(process.cwd());
  const headSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
  const headDist = resolve(repoRoot, "site/dist");
  if (!existsSync(join(headDist, "index.html"))) {
    throw new Error("site/dist must be built before running bench-worklist-r13");
  }

  ensureCommit(repoRoot, args.baseSha);
  const tmpBase = mkdtempSync(join(tmpdir(), "bpms-r13-bench-"));
  const baseWorktree = join(tmpBase, "r012");
  let baseServer = null;
  let headServer = null;
  let browser = null;

  try {
    execFileSync("git", ["worktree", "add", "--detach", baseWorktree, args.baseSha], {
      cwd: repoRoot,
      stdio: "inherit",
    });
    if (!existsSync(join(baseWorktree, "node_modules")) && existsSync(join(repoRoot, "node_modules"))) {
      symlinkSync(join(repoRoot, "node_modules"), join(baseWorktree, "node_modules"), "dir");
    }
    if (!existsSync(join(baseWorktree, "dist")) && existsSync(join(repoRoot, "dist"))) {
      symlinkSync(join(repoRoot, "dist"), join(baseWorktree, "dist"), "dir");
    }
    execFileSync("npm", ["run", "build:site"], { cwd: baseWorktree, stdio: "inherit" });
    const baseDist = join(baseWorktree, "site/dist");

    baseServer = await startStaticServer(baseDist);
    headServer = await startStaticServer(headDist);
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.BPMS_CHROMIUM_PATH || undefined,
    });
    const chromiumVersion = browser.version();

    // 1. N=1000 ABBA (>=3 pairs), warmup excluded per arm, plus full 1000-row order parity check
    const r012_1k = [];
    const r013_1k = [];
    let orderParity1k = { checked: false, matched: false, r012Count: 0, r013Count: 0 };

    const env1kR012 = await openPreparedContext(browser, baseServer.url, 1000);
    const env1kR013 = await openPreparedContext(browser, headServer.url, 1000);
    try {
      // Warmup both (excluded)
      await measureOneSwitch(env1kR012.page, 1000);
      await measureOneSwitch(env1kR013.page, 1000);

      for (let p = 0; p < args.pairs; p += 1) {
        const order = ["R012", "R013", "R013", "R012"];
        for (const arm of order) {
          if (arm === "R012") {
            const m = await measureOneSwitch(env1kR012.page, 1000);
            assert.equal(m.cards, 1000);
            r012_1k.push(m);
          } else {
            const m = await measureOneSwitch(env1kR013.page, 1000);
            assert.equal(m.cards, 50);
            r013_1k.push(m);
          }
        }
      }

      // Full 1000-row order parity check: compare all 1000 activations in R012 DOM vs all 20 pages of R013
      const r012Keys = await env1kR012.page.evaluate(() =>
        Array.from(document.querySelectorAll("#workItemList [data-work-activation]")).map((n) =>
          n.getAttribute("data-work-activation"),
        ),
      );
      const r013Keys = [];
      for (let pg = 0; pg < 20; pg += 1) {
        const pageKeys = await env1kR013.page.evaluate(() =>
          Array.from(document.querySelectorAll("#workItemList [data-work-activation]")).map((n) =>
            n.getAttribute("data-work-activation"),
          ),
        );
        r013Keys.push(...pageKeys);
        if (pg < 19) await env1kR013.page.click("#worklistNext");
      }
      assert.deepEqual(r013Keys, r012Keys, "R013 full paginated order must exactly match R012 full DOM order");
      assert.deepEqual(env1kR012.pageErrors, []);
      assert.deepEqual(env1kR013.pageErrors, []);
      orderParity1k = {
        checked: true,
        matched: true,
        r012Count: r012Keys.length,
        r013Count: r013Keys.length,
      };
    } finally {
      await env1kR012.context.close();
      await env1kR013.context.close();
    }

    // 2. N=10000: R013 (1 warmup + 5 samples) and R012 (strict timeout guard -> TIMEOUT without speedup ratio)
    const r013_10k = [];
    const env10kR013 = await openPreparedContext(browser, headServer.url, 10000);
    try {
      await measureOneSwitch(env10kR013.page, 10000); // warmup excluded
      for (let k = 0; k < 5; k += 1) {
        const m = await measureOneSwitch(env10kR013.page, 10000);
        assert.equal(m.cards, 50);
        r013_10k.push(m);
      }
      assert.deepEqual(env10kR013.pageErrors, []);
    } finally {
      await env10kR013.context.close();
    }

    let r012_10k = { status: "NOT_RUN", timeoutMs: args.r012TenKTimeoutMs, sample: null };
    const env10kR012 = await openPreparedContext(browser, baseServer.url, 10000);
    try {
      const m = await measureOneSwitch(env10kR012.page, 10000, args.r012TenKTimeoutMs);
      r012_10k = { status: "COMPLETED", timeoutMs: args.r012TenKTimeoutMs, sample: m };
    } catch (err) {
      r012_10k = {
        status: String(err?.message || err).includes("TIMEOUT") ? "TIMEOUT" : "ERROR",
        timeoutMs: args.r012TenKTimeoutMs,
        error: String(err?.message || err),
        sample: null,
      };
    } finally {
      await env10kR012.context.close();
    }

    const summarize = (samples) => ({
      count: samples.length,
      totalMs: {
        p50: percentile(samples.map((s) => s.totalMs), 0.5),
        p95: percentile(samples.map((s) => s.totalMs), 0.95),
        raw: samples.map((s) => s.totalMs),
      },
      idbQueryMs: {
        p50: percentile(samples.map((s) => s.idbQueryMs), 0.5),
        p95: percentile(samples.map((s) => s.idbQueryMs), 0.95),
        raw: samples.map((s) => s.idbQueryMs),
      },
      domRenderAndLayoutMs: {
        p50: percentile(samples.map((s) => s.domRenderAndLayoutMs), 0.5),
        p95: percentile(samples.map((s) => s.domRenderAndLayoutMs), 0.95),
        raw: samples.map((s) => s.domRenderAndLayoutMs),
      },
      rowsFetched: samples[0]?.rowsFetched ?? null,
      storeGetAllCalls: samples[0]?.storeGetAllCalls ?? null,
      indexGetAllCalls: samples[0]?.indexGetAllCalls ?? null,
      cards: samples[0]?.cards ?? null,
      nodes: samples[0]?.nodes ?? null,
    });

    const summary1kR012 = summarize(r012_1k);
    const summary1kR013 = summarize(r013_1k);
    const report = {
      nodeVersion: process.version,
      platform: `${process.platform}-${process.arch}`,
      chromiumVersion,
      baseSha: args.baseSha,
      headSha,
      design: `ABBA x ${args.pairs} pairs (${args.pairs * 2} measured samples per arm, warmup excluded)`,
      n1000: {
        r012: summary1kR012,
        r013: summary1kR013,
        totalP50Speedup:
          summary1kR013.totalMs.p50 > 0
            ? round3(summary1kR012.totalMs.p50 / summary1kR013.totalMs.p50)
            : null,
        domRenderP50Speedup:
          summary1kR013.domRenderAndLayoutMs.p50 > 0
            ? round3(summary1kR012.domRenderAndLayoutMs.p50 / summary1kR013.domRenderAndLayoutMs.p50)
            : null,
        orderParity: orderParity1k,
      },
      n10000: {
        r012: r012_10k,
        r013: summarize(r013_10k),
        speedup: null, // Never claim 10k speedup when R012 is single-shot or TIMEOUT
      },
    };

    console.log(`R13_BENCH_JSON=${JSON.stringify(report)}`);
  } finally {
    await browser?.close();
    if (baseServer) await new Promise((r) => baseServer.server.close(r));
    if (headServer) await new Promise((r) => headServer.server.close(r));
    try {
      execFileSync("git", ["worktree", "remove", "--force", baseWorktree], { cwd: repoRoot, stdio: "ignore" });
    } catch {
      // Ignore worktree cleanup error
    }
    rmSync(tmpBase, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
