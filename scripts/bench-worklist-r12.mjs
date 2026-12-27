#!/usr/bin/env node
/**
 * Round 12 (BPMS-R012) interleaved B0 vs B1 vs B2 qualification benchmark:
 * - B0: 96f1b67cedfb7eeb7abb65c51fe11a900c712a62 (pre-R11 full scan)
 * - B1: f918bf9c7bdf32a6ba1881d7ae4e25fbb647145a (R11 v4 + IndexedWorkItemMap v1)
 * - B2: HEAD (R12 v5 by_candidate_role/by_status + compact IndexedWorkItemMap v2)
 *
 * Measures:
 * - MemoryBpmsStore retained heapUsed, RSS, bytes/item across N=100, 1000, 10000, 100000
 * - MemoryBpmsStore churn (100, 1000, 10000 insert+update+delete) & zero-leak bucket audit
 * - IndexedDbBpmsStore (fake-indexeddb) query latency & read counts for role+status,
 *   role-only, status-only, admin+status, unfiltered across N=100, 1000, 10000
 * - IndexedDbBpmsStore write cost (seed put) for V4 (B1) vs V5-A (B2)
 *
 * Usage:
 *   node --expose-gc scripts/bench-worklist-r12.mjs --rounds 2 --out bench-r12.json
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

const DEFAULT_B0_SHA = "96f1b67cedfb7eeb7abb65c51fe11a900c712a62";
const DEFAULT_B1_SHA = "f918bf9c7bdf32a6ba1881d7ae4e25fbb647145a";

function parseArgs(argv) {
  const args = {
    b0Sha: DEFAULT_B0_SHA,
    b1Sha: DEFAULT_B1_SHA,
    rounds: 2,
    out: null,
    worker: false,
    repoDir: null,
    label: "B2",
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--b0-sha") args.b0Sha = argv[++i];
    else if (a === "--b1-sha") args.b1Sha = argv[++i];
    else if (a === "--rounds") args.rounds = Number(argv[++i]);
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--worker") args.worker = true;
    else if (a === "--repo-dir") args.repoDir = argv[++i];
    else if (a === "--label") args.label = argv[++i];
  }
  return args;
}

function round3(x) {
  return Math.round(x * 1000) / 1000;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function forceGc() {
  if (typeof globalThis.gc === "function") {
    globalThis.gc();
    globalThis.gc();
  }
}

function makeWorkItem(i, role = "x", status = "open", createdAtMs = 100_000 + i) {
  const instanceId = `inst-${i}`;
  const actId = `act-${String(i).padStart(6, "0")}`;
  return {
    key: `${instanceId}::${actId}`,
    instance_id: instanceId,
    activation_id: actId,
    node_id: "reviewRequest",
    node_name: "窓口確認",
    candidate_role: role,
    status,
    created_at_ms: createdAtMs,
    assignee: null,
  };
}

function deleteDb(name) {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

function instrumentIdbWorkItems() {
  const origStoreGetAll = IDBObjectStore.prototype.getAll;
  const origIndexGetAll = IDBIndex.prototype.getAll;
  let storeGetAll = 0;
  let indexGetAll = 0;
  let rowsFetched = 0;
  IDBObjectStore.prototype.getAll = function (...args) {
    const req = origStoreGetAll.apply(this, args);
    if (this.name === "workItems") {
      storeGetAll += 1;
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) rowsFetched += req.result.length;
      });
    }
    return req;
  };
  IDBIndex.prototype.getAll = function (...args) {
    const req = origIndexGetAll.apply(this, args);
    if (this.objectStore?.name === "workItems") {
      indexGetAll += 1;
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) rowsFetched += req.result.length;
      });
    }
    return req;
  };
  return {
    reset() {
      storeGetAll = 0;
      indexGetAll = 0;
      rowsFetched = 0;
    },
    read() {
      return { storeGetAll, indexGetAll, rowsFetched };
    },
    restore() {
      IDBObjectStore.prototype.getAll = origStoreGetAll;
      IDBIndex.prototype.getAll = origIndexGetAll;
    },
  };
}

async function runWorker(repoDir, label) {
  await import("fake-indexeddb/auto");
  const { BpmsRuntime, LIBRARY_RETURN_XML, MemoryBpmsStore, IndexedDbBpmsStore, DB_SCHEMA_VERSION } = await import(
    pathToFileURL(join(repoDir, "js/index.mjs")).href
  );

  const nowMs = 1_000_000;
  const memoryOverhead = {};
  const churn = {};
  const queries = [];
  const idbWrites = [];
  const idbFootprint = [];
  const upgradeCost = [];

  // 1. Memory retained overhead across N=100, 1000, 10000, 100000
  for (const n of [100, 1000, 10000, 100000]) {
    forceGc();
    const before = process.memoryUsage();
    const store = new MemoryBpmsStore();
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      const w = makeWorkItem(i, i % 10 === 0 ? "y" : "x", i % 5 === 0 ? "open" : "completed", nowMs + i);
      store.workItems.set(w.key, w);
    }
    const seedMs = performance.now() - t0;
    forceGc();
    const after = process.memoryUsage();
    const deltaHeap = Math.max(0, after.heapUsed - before.heapUsed);
    const stats =
      typeof store.workItems.getWorkItemIndexStats === "function"
        ? store.workItems.getWorkItemIndexStats()
        : null;
    memoryOverhead[`N=${n}`] = {
      heapDeltaBytes: deltaHeap,
      bytesPerItem: round3(deltaHeap / n),
      rssBytes: after.rss,
      seedMs: round3(seedMs),
      stats,
    };
    store.workItems.clear();
  }

  // 2. Memory churn (100, 1000, 10000) & leak audit
  for (const ops of [100, 1000, 10000]) {
    const store = new MemoryBpmsStore();
    const t0 = performance.now();
    for (let i = 0; i < ops; i++) {
      const w = makeWorkItem(i, `r-${i % 8}`, "open", nowMs + i);
      store.workItems.set(w.key, w);
      store.workItems.set(w.key, { ...w, assignee: `u-${i}` });
      store.workItems.set(w.key, { ...w, candidate_role: `r-${(i + 1) % 8}`, status: "completed" });
      store.workItems.delete(w.key);
    }
    const dt = performance.now() - t0;
    const statsAfter =
      typeof store.workItems.getWorkItemIndexStats === "function"
        ? store.workItems.getWorkItemIndexStats()
        : null;
    churn[`ops=${ops}`] = {
      ms: round3(dt),
      remainingSize: store.workItems.size,
      statsAfter,
    };
  }

  // 3. IndexedDB (fake-indexeddb) query matrix & footprint at N=100, 1000, 10000
  for (const n of [100, 1000, 10000]) {
    const dbName = `r12_idb_${label}_${n}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
    try {
      forceGc();
      const heapBefore = process.memoryUsage().heapUsed;
      const db = await store.open();
      const seedRows = [];
      for (let i = 0; i < n; i++) {
        seedRows.push(
          makeWorkItem(
            i,
            i < Math.max(1, Math.floor(n * 0.01)) ? "y" : "x",
            i < Math.max(2, Math.floor(n * 0.02)) ? "open" : "completed",
            nowMs + i,
          ),
        );
      }
      const w0 = performance.now();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["workItems"], "readwrite");
        const ws = tx.objectStore("workItems");
        for (const r of seedRows) ws.put(r);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      idbWrites.push({ size: n, seedMs: round3(performance.now() - w0) });
      forceGc();
      const heapAfter = process.memoryUsage().heapUsed;
      const deltaHeap = Math.max(0, heapAfter - heapBefore);
      idbFootprint.push({
        size: n,
        heapDeltaBytes: deltaHeap,
        bytesPerItem: round3(deltaHeap / n),
      });

      const queryDefs = [
        { tag: "role+status", filter: { role: "y", status: "open" } },
        { tag: "role-only", filter: { role: "y" } },
        { tag: "status-only", filter: { status: "open" } },
        { tag: "admin+status", filter: { role: "admin", status: "open" } },
        { tag: "role+status(0)", filter: { role: "z", status: "open" } },
      ];
      const iters = n === 10000 ? 8 : 15;
      const spy = instrumentIdbWorkItems();
      try {
        for (const qd of queryDefs) {
          await store.listWorkItems(qd.filter); // warmup
          const samples = [];
          let totalStoreGetAll = 0;
          let totalIndexGetAll = 0;
          let totalRows = 0;
          let matchCount = 0;
          for (let k = 0; k < iters; k++) {
            spy.reset();
            const t0 = performance.now();
            const out = await store.listWorkItems(qd.filter);
            samples.push(performance.now() - t0);
            matchCount = out.length;
            const st = spy.read();
            totalStoreGetAll += st.storeGetAll;
            totalIndexGetAll += st.indexGetAll;
            totalRows += st.rowsFetched;
          }
          queries.push({
            key: `idb-fake|${qd.tag}|N=${n}`,
            tag: qd.tag,
            size: n,
            matchCount,
            samples,
            storeGetAllPerOp: totalStoreGetAll / iters,
            indexGetAllPerOp: totalIndexGetAll / iters,
            rowsFetchedPerOp: totalRows / iters,
          });
        }
      } finally {
        spy.restore();
      }
    } finally {
      await store.close();
      await deleteDb(dbName);
    }
  }

  // 4. IndexedDB claimWorkItem / completeWorkItem update cost with N=1000 background rows
  let idbUpdateCost = null;
  {
    const dbName = `r12_idb_upd_${label}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
    try {
      let curNow = nowMs;
      const rt = new BpmsRuntime({ store, clock: () => curNow });
      const dep = await rt.deployDefinition({ xml: LIBRARY_RETURN_XML });
      const db = await store.open();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["workItems"], "readwrite");
        const ws = tx.objectStore("workItems");
        for (let i = 0; i < 1000; i++) {
          ws.put(makeWorkItem(i, i % 10 === 0 ? "patron" : "bulk", i % 5 === 0 ? "open" : "completed", nowMs + i));
        }
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });

      const claimSamples = [];
      const completeSamples = [];
      for (let k = 0; k < 11; k++) {
        curNow += 1000;
        const instId = `upd-inst-${k}`;
        const st = await rt.startInstance({
          definitionVersionId: dep.definition.definitionVersionId,
          instanceId: instId,
          commandId: `cmd-start-${k}`,
          actor: "patron-bench",
        });
        const openItem = st.instance.work_items.find((w) => w.status === "open");
        const c0 = performance.now();
        const cl = await rt.claimWorkItem({
          instanceId: instId,
          activationId: openItem.activation_id,
          actor: "counter-bench",
          actorRole: "library.counter",
          commandId: `cmd-claim-${k}`,
          expectedRevision: st.instance.revision,
        });
        const claimDt = performance.now() - c0;
        if (!cl.ok) throw new Error(`claimWorkItem failed in ${label}: ${cl.error_code}`);

        const m0 = performance.now();
        const cp = await rt.completeWorkItem({
          instanceId: instId,
          activationId: openItem.activation_id,
          actor: "counter-bench",
          actorRole: "library.counter",
          input: { returnChecked: true, returnNote: "bench" },
          commandId: `cmd-complete-${k}`,
        });
        const completeDt = performance.now() - m0;
        if (!cp.ok) throw new Error(`completeWorkItem failed in ${label}: ${cp.error_code}`);
        if (k > 0) {
          claimSamples.push(claimDt);
          completeSamples.push(completeDt);
        }
      }

      // Direct 100-row index-changing put updates on 1000-row workItems store
      const p0 = performance.now();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["workItems"], "readwrite");
        const ws = tx.objectStore("workItems");
        for (let i = 0; i < 100; i++) {
          ws.put(makeWorkItem(i, "updated_role", "completed", nowMs + 50_000 + i));
        }
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      const put100Ms = round3(performance.now() - p0);
      idbUpdateCost = { claimSamples, completeSamples, put100Ms };
    } finally {
      await store.close();
      await deleteDb(dbName);
    }
  }

  // 5. v4 -> v5 schema upgrade cost across N=100, 1000, 10000 (B2 / v5 only)
  if (DB_SCHEMA_VERSION >= 5) {
    for (const n of [100, 1000, 10000]) {
      const dbName = `r12_v4_to_v5_${n}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await new Promise((resolve, reject) => {
        const req = indexedDB.open(dbName, 4);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore("definitions", { keyPath: "definitionVersionId" });
          db.createObjectStore("instances", { keyPath: "instance_id" });
          const ws = db.createObjectStore("workItems", { keyPath: "key" });
          ws.createIndex("by_instance", "instance_id", { unique: false });
          ws.createIndex("by_role_status", ["candidate_role", "status"], { unique: false });
          const ts = db.createObjectStore("timers", { keyPath: "key" });
          ts.createIndex("by_instance", "instance_id", { unique: false });
          ts.createIndex("by_status_due", ["status", "due_at_ms"], { unique: false });
          db.createObjectStore("receipts", { keyPath: "key" });
          const js = db.createObjectStore("journal", { keyPath: "key" });
          js.createIndex("by_instance", "instance_id", { unique: false });
          js.createIndex("by_instance_command", ["instance_id", "command_id"], { unique: false });
          db.createObjectStore("meta", { keyPath: "key" });
          const as = db.createObjectStore("archivedLegacy", { keyPath: "key" });
          as.createIndex("by_store", "store", { unique: false });
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(["workItems"], "readwrite");
          const ws = tx.objectStore("workItems");
          for (let i = 0; i < n; i++) {
            ws.put(makeWorkItem(i, i % 10 === 0 ? "y" : "x", i % 5 === 0 ? "open" : "completed", nowMs + i));
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });

      const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
      try {
        const u0 = performance.now();
        const db = await store.open();
        const upgradeMs = round3(performance.now() - u0);
        upgradeCost.push({ size: n, toVersion: db.version, upgradeMs });
      } finally {
        await store.close();
        await deleteDb(dbName);
      }
    }
  }

  console.log(
    `R12_WORKER_JSON=${JSON.stringify({
      label,
      schemaVersion: DB_SCHEMA_VERSION,
      gcExposed: typeof globalThis.gc === "function",
      memoryOverhead,
      churn,
      idbWrites,
      idbFootprint,
      idbUpdateCost,
      upgradeCost,
      queries,
    })}`,
  );
}

function runSubprocess(scriptPath, repoDir, label) {
  const stdout = execFileSync(
    process.execPath,
    ["--expose-gc", scriptPath, "--worker", "--repo-dir", repoDir, "--label", label],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const line = stdout.split("\n").find((l) => l.startsWith("R12_WORKER_JSON="));
  if (!line) throw new Error(`Worker output missing R12_WORKER_JSON for ${label}`);
  return JSON.parse(line.slice("R12_WORKER_JSON=".length));
}

function ensureCommit(repoRoot, sha) {
  try {
    execFileSync("git", ["cat-file", "-e", `${sha}^{commit}`], { cwd: repoRoot, stdio: "ignore" });
  } catch {
    execFileSync("git", ["fetch", "--no-tags", "--depth=1", "origin", sha], { cwd: repoRoot, stdio: "inherit" });
  }
}

function createWorktree(repoRoot, parentDir, name, sha) {
  const dir = join(parentDir, name);
  execFileSync("git", ["worktree", "add", "--detach", dir, sha], { cwd: repoRoot, stdio: "inherit" });
  if (!existsSync(join(dir, "node_modules")) && existsSync(join(repoRoot, "node_modules"))) {
    symlinkSync(join(repoRoot, "node_modules"), join(dir, "node_modules"), "dir");
  }
  if (!existsSync(join(dir, "dist")) && existsSync(join(repoRoot, "dist"))) {
    symlinkSync(join(repoRoot, "dist"), join(dir, "dist"), "dir");
  }
  return dir;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.worker) {
    await runWorker(args.repoDir, args.label);
    return;
  }

  const repoRoot = resolve(process.cwd());
  const scriptPath = resolve(repoRoot, "scripts/bench-worklist-r12.mjs");
  const headSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();

  ensureCommit(repoRoot, args.b0Sha);
  ensureCommit(repoRoot, args.b1Sha);

  const worktreeBase = mkdtempSync(join(tmpdir(), "bpms-r12-bench-"));
  let b0Dir = null;
  let b1Dir = null;
  try {
    b0Dir = createWorktree(repoRoot, worktreeBase, "b0", args.b0Sha);
    b1Dir = createWorktree(repoRoot, worktreeBase, "b1", args.b1Sha);

    const dirs = { B0: b0Dir, B1: b1Dir, B2: repoRoot };
    const runs = { B0: [], B1: [], B2: [] };
    const orders = [
      ["B0", "B1", "B2"],
      ["B2", "B1", "B0"],
    ];

    for (let r = 0; r < args.rounds; r++) {
      for (const lbl of orders[r % orders.length]) {
        runs[lbl].push(runSubprocess(scriptPath, dirs[lbl], lbl));
      }
    }

    const memorySummary = {};
    for (const nKey of Object.keys(runs.B2[0].memoryOverhead)) {
      memorySummary[nKey] = {};
      for (const lbl of ["B0", "B1", "B2"]) {
        memorySummary[nKey][lbl] = {
          heapDeltaBytes: Math.round(median(runs[lbl].map((r) => r.memoryOverhead[nKey].heapDeltaBytes))),
          bytesPerItem: round3(median(runs[lbl].map((r) => r.memoryOverhead[nKey].bytesPerItem))),
          seedMs: round3(median(runs[lbl].map((r) => r.memoryOverhead[nKey].seedMs))),
          stats: runs[lbl][0].memoryOverhead[nKey].stats,
        };
      }
    }

    const churnSummary = {};
    for (const cKey of Object.keys(runs.B2[0].churn)) {
      churnSummary[cKey] = {};
      for (const lbl of ["B0", "B1", "B2"]) {
        churnSummary[cKey][lbl] = {
          ms: round3(median(runs[lbl].map((r) => r.churn[cKey].ms))),
          remainingSize: runs[lbl][0].churn[cKey].remainingSize,
          statsAfter: runs[lbl][0].churn[cKey].statsAfter,
        };
      }
    }

    const idbWriteSummary = runs.B2[0].idbWrites.map((w, idx) => ({
      size: w.size,
      B0SeedMs: round3(median(runs.B0.map((r) => r.idbWrites[idx].seedMs))),
      B1SeedMs: round3(median(runs.B1.map((r) => r.idbWrites[idx].seedMs))),
      B2SeedMs: round3(median(runs.B2.map((r) => r.idbWrites[idx].seedMs))),
    }));

    const idbFootprintSummary = runs.B2[0].idbFootprint.map((f, idx) => ({
      size: f.size,
      B0HeapDeltaBytes: Math.round(median(runs.B0.map((r) => r.idbFootprint[idx].heapDeltaBytes))),
      B1HeapDeltaBytes: Math.round(median(runs.B1.map((r) => r.idbFootprint[idx].heapDeltaBytes))),
      B2HeapDeltaBytes: Math.round(median(runs.B2.map((r) => r.idbFootprint[idx].heapDeltaBytes))),
      B1BytesPerItem: round3(median(runs.B1.map((r) => r.idbFootprint[idx].bytesPerItem))),
      B2BytesPerItem: round3(median(runs.B2.map((r) => r.idbFootprint[idx].bytesPerItem))),
    }));

    const idbUpdateSummary = {};
    for (const lbl of ["B0", "B1", "B2"]) {
      const claimSamples = runs[lbl].flatMap((r) => r.idbUpdateCost.claimSamples);
      const completeSamples = runs[lbl].flatMap((r) => r.idbUpdateCost.completeSamples);
      idbUpdateSummary[lbl] = {
        claimMedianMs: round3(median(claimSamples)),
        claimP95Ms: round3(percentile(claimSamples, 95)),
        completeMedianMs: round3(median(completeSamples)),
        completeP95Ms: round3(percentile(completeSamples, 95)),
        put100MedianMs: round3(median(runs[lbl].map((r) => r.idbUpdateCost.put100Ms))),
      };
    }

    const upgradeCostSummary = runs.B2[0].upgradeCost.map((u, idx) => ({
      size: u.size,
      toVersion: u.toVersion,
      medianMs: round3(median(runs.B2.map((r) => r.upgradeCost[idx].upgradeMs))),
    }));

    const queryKeys = runs.B2[0].queries.map((q) => q.key);
    const idbQuerySummary = queryKeys.map((key) => {
      const b1Rows = runs.B1.map((r) => r.queries.find((q) => q.key === key));
      const b2Rows = runs.B2.map((r) => r.queries.find((q) => q.key === key));
      const b1Samples = b1Rows.flatMap((r) => r.samples);
      const b2Samples = b2Rows.flatMap((r) => r.samples);
      const b1Med = round3(median(b1Samples));
      const b2Med = round3(median(b2Samples));
      return {
        key,
        tag: b2Rows[0].tag,
        size: b2Rows[0].size,
        matchCount: b2Rows[0].matchCount,
        iterations: b2Samples.length,
        B1MedianMs: b1Med,
        B1P95Ms: round3(percentile(b1Samples, 95)),
        B2MedianMs: b2Med,
        B2P95Ms: round3(percentile(b2Samples, 95)),
        speedupVsB1: b2Med > 0 ? round3(b1Med / b2Med) : null,
        B1StoreGetAll: round3(median(b1Rows.map((r) => r.storeGetAllPerOp))),
        B2StoreGetAll: round3(median(b2Rows.map((r) => r.storeGetAllPerOp))),
        B1RowsFetched: round3(median(b1Rows.map((r) => r.rowsFetchedPerOp))),
        B2RowsFetched: round3(median(b2Rows.map((r) => r.rowsFetchedPerOp))),
      };
    });

    const report = {
      nodeVersion: process.version,
      platform: `${process.platform}-${process.arch}`,
      b0Sha: args.b0Sha,
      b1Sha: args.b1Sha,
      b2Sha: headSha,
      schemaVersions: {
        B0: runs.B0[0].schemaVersion,
        B1: runs.B1[0].schemaVersion,
        B2: runs.B2[0].schemaVersion,
      },
      rounds: args.rounds,
      gcExposed: runs.B2[0].gcExposed,
      memorySummary,
      churnSummary,
      idbWriteSummary,
      idbFootprintSummary,
      idbUpdateSummary,
      upgradeCostSummary,
      idbQuerySummary,
    };

    if (args.out) writeFileSync(args.out, JSON.stringify(report, null, 2));
    console.log(`R12_BENCH_JSON=${JSON.stringify(report)}`);
  } finally {
    for (const d of [b0Dir, b1Dir]) {
      if (!d) continue;
      try {
        execFileSync("git", ["worktree", "remove", "--force", d], { cwd: repoRoot, stdio: "ignore" });
      } catch {
        // Ignore cleanup errors
      }
    }
    rmSync(worktreeBase, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
