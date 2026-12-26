#!/usr/bin/env node
/**
 * Round 11 (R11-WORKLIST) interleaved base-vs-head benchmark harness for
 * `listWorkItems` (role+status, role-only, status-only, admin+status, unfiltered,
 * skewed role distribution), work-item mutations (`claim`, `complete`, re-register),
 * and `importBackup` on both `MemoryBpmsStore` and `IndexedDbBpmsStore` (`fake-indexeddb`).
 *
 * Usage:
 *   node --expose-gc scripts/bench-worklist.mjs --base-sha 96f1b67cedfb7eeb7abb65c51fe11a900c712a62 --rounds 2 --out bench-r11.json
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

function parseArgs(argv) {
  const args = {
    baseSha: "96f1b67cedfb7eeb7abb65c51fe11a900c712a62",
    rounds: 2,
    out: null,
    worker: false,
    repoDir: null,
    label: "head",
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--base-sha") args.baseSha = argv[++i];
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

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function forceGc() {
  if (typeof globalThis.gc === "function") {
    globalThis.gc();
    globalThis.gc();
  }
}

function instrumentMapIterations(map) {
  const origEntries = map.entries;
  const origValues = map.values;
  const origKeys = map.keys;
  const origForEach = map.forEach;
  const origIterator = map[Symbol.iterator];
  let visits = 0;
  map.entries = function* () {
    for (const r of Map.prototype.entries.call(this)) {
      visits += 1;
      yield r;
    }
  };
  map.values = function* () {
    for (const r of Map.prototype.values.call(this)) {
      visits += 1;
      yield r;
    }
  };
  map.keys = function* () {
    for (const k of Map.prototype.keys.call(this)) {
      visits += 1;
      yield k;
    }
  };
  map.forEach = function (cb, thisArg) {
    return Map.prototype.forEach.call(this, (v, k, m) => {
      visits += 1;
      cb.call(thisArg, v, k, m);
    });
  };
  map[Symbol.iterator] = function* () {
    for (const r of Map.prototype[Symbol.iterator].call(this)) {
      visits += 1;
      yield r;
    }
  };
  return {
    reset() {
      visits = 0;
    },
    read() {
      return visits;
    },
    restore() {
      map.entries = origEntries;
      map.values = origValues;
      map.keys = origKeys;
      map.forEach = origForEach;
      map[Symbol.iterator] = origIterator;
    },
  };
}

function instrumentIdbWorkItems() {
  const origStoreGetAll = IDBObjectStore.prototype.getAll;
  const origIndexGetAll = IDBIndex.prototype.getAll;
  let storeGetAll = 0;
  let indexGetAll = 0;
  let storeRowsFetched = 0;
  let indexRowsFetched = 0;
  IDBObjectStore.prototype.getAll = function (...args) {
    const req = origStoreGetAll.apply(this, args);
    if (this.name === "workItems") {
      storeGetAll += 1;
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) storeRowsFetched += req.result.length;
      });
    }
    return req;
  };
  IDBIndex.prototype.getAll = function (...args) {
    const req = origIndexGetAll.apply(this, args);
    if (this.objectStore?.name === "workItems" && this.name === "by_role_status") {
      indexGetAll += 1;
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) indexRowsFetched += req.result.length;
      });
    }
    return req;
  };
  return {
    reset() {
      storeGetAll = 0;
      indexGetAll = 0;
      storeRowsFetched = 0;
      indexRowsFetched = 0;
    },
    read() {
      return { storeGetAll, indexGetAll, storeRowsFetched, indexRowsFetched };
    },
    restore() {
      IDBObjectStore.prototype.getAll = origStoreGetAll;
      IDBIndex.prototype.getAll = origIndexGetAll;
    },
  };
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

async function seedIdbWorkItemsDirect(store, rows) {
  const db = await store.open();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["workItems"], "readwrite");
    const ws = tx.objectStore("workItems");
    for (const r of rows) ws.put(r);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function runWorker(repoDir, label) {
  await import("fake-indexeddb/auto");
  const { MemoryBpmsStore, IndexedDbBpmsStore, BpmsRuntime, LIBRARY_BATCH_RESERVATION_XML } = await import(
    pathToFileURL(join(repoDir, "js/index.mjs")).href
  );

  const nowMs = 1_000_000;
  const rows = [];
  const memoryDelta = {};

  // 1. MemoryBpmsStore: N=100, 1000, 10000 x match0/match1/match1pct/matchAll + retained heap
  for (const n of [100, 1000, 10000]) {
    const cases = [
      { tag: "match0", count: 0 },
      { tag: "match1", count: 1 },
      { tag: "match1pct", count: Math.max(1, Math.floor(n * 0.01)) },
      { tag: "matchAll", count: n },
    ];
    for (const sc of cases) {
      forceGc();
      const heapBefore = process.memoryUsage().heapUsed;
      const store = new MemoryBpmsStore();
      for (let i = 0; i < n; i++) {
        const w = makeWorkItem(i, i < sc.count ? "y" : "x", "open", nowMs + i);
        store.workItems.set(w.key, w);
      }
      forceGc();
      const heapAfter = process.memoryUsage().heapUsed;
      if (sc.tag === "match0") {
        memoryDelta[`memory_${n}`] = Math.max(0, heapAfter - heapBefore);
      }

      const iters = n === 10000 && sc.tag === "matchAll" ? 10 : 25;
      for (let w = 0; w < 3; w++) await store.listWorkItems({ role: "y", status: "open" });

      const probe = instrumentMapIterations(store.workItems);
      const samples = [];
      let totalVisits = 0;
      try {
        for (let k = 0; k < iters; k++) {
          probe.reset();
          const t0 = performance.now();
          const out = await store.listWorkItems({ role: "y", status: "open" });
          const dt = performance.now() - t0;
          if (out.length !== sc.count) throw new Error(`memory ${n}/${sc.tag} mismatch ${out.length}`);
          samples.push(dt);
          totalVisits += probe.read();
        }
      } finally {
        probe.restore();
      }
      rows.push({
        key: `memory|listWorkItems(role+status)|N=${n}|${sc.tag}`,
        store: "memory",
        op: "listWorkItems(role+status)",
        size: n,
        matchCount: sc.count,
        samples,
        visitsPerOp: totalVisits / iters,
        rowsFetchedPerOp: sc.count,
        storeGetAllPerOp: 0,
      });
    }

    // Memory mutation costs at N: register, claim (in-place role/assignee update), complete (status change), re-register
    const mutStore = new MemoryBpmsStore();
    for (let i = 0; i < n; i++) {
      const w = makeWorkItem(i, i % 10 === 0 ? "y" : "x", "open", nowMs + i);
      mutStore.workItems.set(w.key, w);
    }
    const regSamples = [];
    const claimSamples = [];
    const completeSamples = [];
    const reregSamples = [];
    for (let k = 0; k < 28; k++) {
      const w = makeWorkItem(n + k, "y", "open", nowMs + n + k);
      const t0 = performance.now();
      mutStore.workItems.set(w.key, w);
      const t1 = performance.now();
      mutStore.workItems.set(w.key, { ...w, assignee: `user-${k}` });
      const t2 = performance.now();
      mutStore.workItems.set(w.key, { ...w, assignee: `user-${k}`, status: "completed" });
      const t3 = performance.now();
      mutStore.workItems.delete(w.key);
      mutStore.workItems.set(w.key, w);
      const t4 = performance.now();
      mutStore.workItems.delete(w.key);
      if (k >= 3) {
        regSamples.push(t1 - t0);
        claimSamples.push(t2 - t1);
        completeSamples.push(t3 - t2);
        reregSamples.push(t4 - t3);
      }
    }
    rows.push({ key: `memory|register|N=${n}`, store: "memory", op: "register", size: n, matchCount: 0, samples: regSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
    rows.push({ key: `memory|claim|N=${n}`, store: "memory", op: "claim", size: n, matchCount: 0, samples: claimSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
    rows.push({ key: `memory|complete|N=${n}`, store: "memory", op: "complete", size: n, matchCount: 0, samples: completeSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
    rows.push({ key: `memory|reregister|N=${n}`, store: "memory", op: "reregister", size: n, matchCount: 0, samples: reregSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
  }

  // 2. Memory filter variants at N=10000 (role-only, status-only, admin+status, unfiltered, skewed)
  {
    const store = new MemoryBpmsStore();
    for (let i = 0; i < 10_000; i++) {
      const role = i < 100 ? "y" : "x";
      const status = i < 200 ? "open" : "completed";
      const w = makeWorkItem(i, role, status, nowMs + i);
      store.workItems.set(w.key, w);
    }
    const filterCases = [
      { tag: "role-only(y)", filter: { role: "y" }, expected: 100, iters: 25 },
      { tag: "status-only(open)", filter: { status: "open" }, expected: 200, iters: 25 },
      { tag: "admin+status(open)", filter: { role: "admin", status: "open" }, expected: 200, iters: 25 },
      { tag: "unfiltered", filter: {}, expected: 10_000, iters: 8 },
    ];
    for (const fc of filterCases) {
      for (let w = 0; w < 2; w++) await store.listWorkItems(fc.filter);
      const probe = instrumentMapIterations(store.workItems);
      const samples = [];
      let visits = 0;
      try {
        for (let k = 0; k < fc.iters; k++) {
          probe.reset();
          const t0 = performance.now();
          const out = await store.listWorkItems(fc.filter);
          samples.push(performance.now() - t0);
          if (out.length !== fc.expected) throw new Error(`memory ${fc.tag} mismatch ${out.length}`);
          visits += probe.read();
        }
      } finally {
        probe.restore();
      }
      rows.push({
        key: `memory|${fc.tag}|N=10000`,
        store: "memory",
        op: fc.tag,
        size: 10_000,
        matchCount: fc.expected,
        samples,
        visitsPerOp: visits / fc.iters,
        rowsFetchedPerOp: fc.expected,
        storeGetAllPerOp: 0,
      });
    }
  }

  // 3. IndexedDbBpmsStore (fake-indexeddb): N=100, 1000, 10000 x match0/match1/match1pct
  for (const n of [100, 1000, 10000]) {
    const cases = [
      { tag: "match0", count: 0 },
      { tag: "match1", count: 1 },
      { tag: "match1pct", count: Math.max(1, Math.floor(n * 0.01)) },
    ];
    for (const sc of cases) {
      const dbName = `r11_bench_${label}_${n}_${sc.tag}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
      try {
        const seed = [];
        for (let i = 0; i < n; i++) {
          seed.push(makeWorkItem(i, i < sc.count ? "y" : "x", "open", nowMs + i));
        }
        await seedIdbWorkItemsDirect(store, seed);
        const iters = n === 10000 ? 10 : 15;
        for (let w = 0; w < 2; w++) await store.listWorkItems({ role: "y", status: "open" });

        const spy = instrumentIdbWorkItems();
        const samples = [];
        let totalRows = 0;
        let totalStoreGetAll = 0;
        try {
          for (let k = 0; k < iters; k++) {
            spy.reset();
            const t0 = performance.now();
            const out = await store.listWorkItems({ role: "y", status: "open" });
            const dt = performance.now() - t0;
            if (out.length !== sc.count) throw new Error(`idb ${n}/${sc.tag} mismatch ${out.length}`);
            const st = spy.read();
            samples.push(dt);
            totalRows += st.storeRowsFetched + st.indexRowsFetched;
            totalStoreGetAll += st.storeGetAll;
          }
        } finally {
          spy.restore();
        }
        rows.push({
          key: `indexeddb-fake|listWorkItems(role+status)|N=${n}|${sc.tag}`,
          store: "indexeddb-fake",
          op: "listWorkItems(role+status)",
          size: n,
          matchCount: sc.count,
          samples,
          visitsPerOp: 0,
          rowsFetchedPerOp: totalRows / iters,
          storeGetAllPerOp: totalStoreGetAll / iters,
        });
      } finally {
        await store.close();
        await deleteDb(dbName);
      }
    }
  }

  // 4. importBackup restore with open work items (Memory keep-existing & overwrite, plus IndexedDB)
  {
    const src = new MemoryBpmsStore();
    const rt = new BpmsRuntime({ store: src, clock: () => nowMs });
    const dep = await rt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
    for (let i = 0; i < 20; i++) {
      await rt.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: `imp-w-${i}`,
        commandId: `cmd-imp-w-${i}`,
      });
    }
    const backup = await src.exportBackup();
    const keepSamples = [];
    const overwriteSamples = [];
    for (let k = 0; k < 12; k++) {
      const dst = new MemoryBpmsStore();
      const t0 = performance.now();
      await dst.importBackup(backup);
      const t1 = performance.now();
      await dst.importBackup(backup, { conflictPolicy: "overwrite" });
      const t2 = performance.now();
      if (k >= 2) {
        keepSamples.push(t1 - t0);
        overwriteSamples.push(t2 - t1);
      }
    }
    rows.push({ key: "memory|importBackup|keep-existing|N=20workItems", store: "memory", op: "importBackup", size: 20, matchCount: 20, samples: keepSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
    rows.push({ key: "memory|importBackup|overwrite|N=20workItems", store: "memory", op: "importBackup", size: 20, matchCount: 20, samples: overwriteSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });

    const idbImpSamples = [];
    for (let k = 0; k < 5; k++) {
      const dbName = `r11_imp_${label}_${k}_${Date.now()}`;
      const dstIdb = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
      try {
        const t0 = performance.now();
        await dstIdb.importBackup(backup);
        const dt = performance.now() - t0;
        if (k >= 1) idbImpSamples.push(dt);
      } finally {
        await dstIdb.close();
        await deleteDb(dbName);
      }
    }
    rows.push({ key: "indexeddb-fake|importBackup|keep-existing|N=20workItems", store: "indexeddb-fake", op: "importBackup", size: 20, matchCount: 20, samples: idbImpSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
  }

  console.log(`R11_WORKER_JSON=${JSON.stringify({ label, gcExposed: typeof globalThis.gc === "function", memoryDelta, rows })}`);
}

function runSubprocess(scriptPath, repoDir, label) {
  const stdout = execFileSync(
    process.execPath,
    ["--expose-gc", scriptPath, "--worker", "--repo-dir", repoDir, "--label", label],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const line = stdout.split("\n").find((l) => l.startsWith("R11_WORKER_JSON="));
  if (!line) throw new Error(`Worker output missing R11_WORKER_JSON for ${label}`);
  return JSON.parse(line.slice("R11_WORKER_JSON=".length));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.worker) {
    await runWorker(args.repoDir, args.label);
    return;
  }

  const repoRoot = resolve(process.cwd());
  const scriptPath = resolve(repoRoot, "scripts/bench-worklist.mjs");
  const headSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();

  try {
    execFileSync("git", ["cat-file", "-e", `${args.baseSha}^{commit}`], { cwd: repoRoot, stdio: "ignore" });
  } catch {
    execFileSync("git", ["fetch", "--no-tags", "--depth=1", "origin", args.baseSha], { cwd: repoRoot, stdio: "inherit" });
  }

  const worktreeBase = mkdtempSync(join(tmpdir(), "bpms-r11-base-"));
  const baseDir = join(worktreeBase, "base");
  try {
    execFileSync("git", ["worktree", "add", "--detach", baseDir, args.baseSha], { cwd: repoRoot, stdio: "inherit" });
    if (!existsSync(join(baseDir, "node_modules")) && existsSync(join(repoRoot, "node_modules"))) {
      symlinkSync(join(repoRoot, "node_modules"), join(baseDir, "node_modules"), "dir");
    }
    if (!existsSync(join(baseDir, "dist")) && existsSync(join(repoRoot, "dist"))) {
      symlinkSync(join(repoRoot, "dist"), join(baseDir, "dist"), "dir");
    }

    const runs = { base: [], head: [] };
    for (let r = 0; r < args.rounds; r++) {
      const order = r % 2 === 0 ? ["base", "head"] : ["head", "base"];
      for (const which of order) {
        const dir = which === "base" ? baseDir : repoRoot;
        runs[which].push(runSubprocess(scriptPath, dir, which));
      }
    }

    const keys = runs.head[0].rows.map((r) => r.key);
    const summary = keys.map((key) => {
      const baseRows = runs.base.map((run) => run.rows.find((r) => r.key === key));
      const headRows = runs.head.map((run) => run.rows.find((r) => r.key === key));
      const baseSamples = baseRows.flatMap((r) => r.samples);
      const headSamples = headRows.flatMap((r) => r.samples);
      const baseMed = round3(median(baseSamples));
      const headMed = round3(median(headSamples));
      return {
        key,
        store: headRows[0].store,
        op: headRows[0].op,
        size: headRows[0].size,
        matchCount: headRows[0].matchCount,
        iterations: headSamples.length,
        baseMedianMs: baseMed,
        baseP95Ms: round3(percentile(baseSamples, 95)),
        headMedianMs: headMed,
        headP95Ms: round3(percentile(headSamples, 95)),
        speedupX: headMed > 0 ? round3(baseMed / headMed) : null,
        baseVisitsPerOp: round3(median(baseRows.map((r) => r.visitsPerOp))),
        headVisitsPerOp: round3(median(headRows.map((r) => r.visitsPerOp))),
        baseRowsFetchedPerOp: round3(median(baseRows.map((r) => r.rowsFetchedPerOp))),
        headRowsFetchedPerOp: round3(median(headRows.map((r) => r.rowsFetchedPerOp))),
        baseStoreGetAllPerOp: round3(median(baseRows.map((r) => r.storeGetAllPerOp))),
        headStoreGetAllPerOp: round3(median(headRows.map((r) => r.storeGetAllPerOp))),
      };
    });

    const memory = {};
    for (const k of Object.keys(runs.head[0].memoryDelta)) {
      const baseBytes = Math.round(median(runs.base.map((r) => r.memoryDelta[k])));
      const headBytes = Math.round(median(runs.head.map((r) => r.memoryDelta[k])));
      memory[k] = { baseBytes, headBytes, deltaBytes: headBytes - baseBytes };
    }

    const report = {
      nodeVersion: process.version,
      platform: `${process.platform}-${process.arch}`,
      baseSha: args.baseSha,
      headSha,
      rounds: args.rounds,
      gcExposed: runs.head[0].gcExposed,
      memory,
      summary,
    };

    if (args.out) writeFileSync(args.out, JSON.stringify(report, null, 2));
    console.log(`R11_BENCH_JSON=${JSON.stringify(report)}`);
  } finally {
    try {
      execFileSync("git", ["worktree", "remove", "--force", baseDir], { cwd: repoRoot, stdio: "ignore" });
    } catch {
      // Ignore cleanup errors
    }
    rmSync(worktreeBase, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
