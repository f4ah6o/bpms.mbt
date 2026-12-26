#!/usr/bin/env node
/**
 * Round 10 (R10-DUE-TIMERS) interleaved base-vs-head benchmark harness for
 * `listPendingTimers`, timer mutations (`register`, `reschedule`, `cancel`),
 * `tickDueTimers`, and `importBackup` on both `MemoryBpmsStore` and
 * `IndexedDbBpmsStore` (`fake-indexeddb`).
 *
 * Usage:
 *   node --expose-gc scripts/bench-due-timers.mjs --base-sha 22480d5d6f6f96cf1b62b9559f8f07a8b67db1a3 --rounds 2 --out bench-r10.json
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

function parseArgs(argv) {
  const args = {
    baseSha: "22480d5d6f6f96cf1b62b9559f8f07a8b67db1a3",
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
    for (const r of Map.prototype.entries.call(this)) { visits += 1; yield r; }
  };
  map.values = function* () {
    for (const r of Map.prototype.values.call(this)) { visits += 1; yield r; }
  };
  map.keys = function* () {
    for (const k of Map.prototype.keys.call(this)) { visits += 1; yield k; }
  };
  map.forEach = function (cb, thisArg) {
    return Map.prototype.forEach.call(this, (v, k, m) => { visits += 1; cb.call(thisArg, v, k, m); });
  };
  map[Symbol.iterator] = function* () {
    for (const r of Map.prototype[Symbol.iterator].call(this)) { visits += 1; yield r; }
  };
  return {
    reset() { visits = 0; },
    read() { return visits; },
    restore() {
      map.entries = origEntries;
      map.values = origValues;
      map.keys = origKeys;
      map.forEach = origForEach;
      map[Symbol.iterator] = origIterator;
    },
  };
}

function instrumentIdbTimers() {
  const origStoreGetAll = IDBObjectStore.prototype.getAll;
  const origIndexGetAll = IDBIndex.prototype.getAll;
  const origIndexOpenCursor = IDBIndex.prototype.openCursor;
  let storeGetAll = 0;
  let rowsFetched = 0;
  IDBObjectStore.prototype.getAll = function (...args) {
    const req = origStoreGetAll.apply(this, args);
    if (this.name === "timers") {
      storeGetAll += 1;
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) rowsFetched += req.result.length;
      });
    }
    return req;
  };
  IDBIndex.prototype.getAll = function (...args) {
    const req = origIndexGetAll.apply(this, args);
    if (this.objectStore?.name === "timers") {
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) rowsFetched += req.result.length;
      });
    }
    return req;
  };
  IDBIndex.prototype.openCursor = function (...args) {
    const req = origIndexOpenCursor.apply(this, args);
    if (this.objectStore?.name === "timers") {
      req.addEventListener("success", () => {
        if (req.result) rowsFetched += 1;
      });
    }
    return req;
  };
  return {
    reset() { storeGetAll = 0; rowsFetched = 0; },
    read() { return { storeGetAll, rowsFetched }; },
    restore() {
      IDBObjectStore.prototype.getAll = origStoreGetAll;
      IDBIndex.prototype.getAll = origIndexGetAll;
      IDBIndex.prototype.openCursor = origIndexOpenCursor;
    },
  };
}

function makeTimer(i, dueAtMs, status = "pending") {
  const instanceId = `inst-${i}`;
  const timerId = `tmr-${String(i).padStart(6, "0")}`;
  return {
    key: `${instanceId}::${timerId}`,
    instance_id: instanceId,
    timer_id: timerId,
    step_key: `step-${i}`,
    node_id: "waitTimer",
    status,
    due_at_ms: dueAtMs,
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

async function seedIdbTimersDirect(store, rows) {
  const db = await store.open();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["timers"], "readwrite");
    const ts = tx.objectStore("timers");
    for (const r of rows) ts.put(r);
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

  // 1. MemoryBpmsStore: listPendingTimers matrix + retained heap
  for (const n of [100, 1000, 10000]) {
    const dueCases = [
      { tag: "due0", count: 0 },
      { tag: "due1", count: 1 },
      { tag: "due1pct", count: Math.max(1, Math.floor(n * 0.01)) },
      { tag: "dueAll", count: n },
    ];
    for (const dc of dueCases) {
      forceGc();
      const heapBefore = process.memoryUsage().heapUsed;
      const store = new MemoryBpmsStore();
      for (let i = 0; i < n; i++) {
        const dueAtMs = i < dc.count ? nowMs - (dc.count - i) : nowMs + 10_000 + i;
        const t = makeTimer(i, dueAtMs);
        store.timers.set(t.key, t);
      }
      forceGc();
      const heapAfter = process.memoryUsage().heapUsed;
      if (dc.tag === "due0") {
        memoryDelta[`memory_${n}`] = Math.max(0, heapAfter - heapBefore);
      }

      const iters = n === 10000 && dc.tag === "dueAll" ? 10 : 25;
      for (let w = 0; w < 3; w++) await store.listPendingTimers(nowMs);

      const probe = instrumentMapIterations(store.timers);
      const samples = [];
      let totalVisits = 0;
      try {
        for (let k = 0; k < iters; k++) {
          probe.reset();
          const t0 = performance.now();
          const out = await store.listPendingTimers(nowMs);
          const dt = performance.now() - t0;
          if (out.length !== dc.count) throw new Error(`memory ${n}/${dc.tag} mismatch ${out.length}`);
          samples.push(dt);
          totalVisits += probe.read();
        }
      } finally {
        probe.restore();
      }
      rows.push({
        key: `memory|listPendingTimers|N=${n}|${dc.tag}`,
        store: "memory",
        op: "listPendingTimers",
        size: n,
        dueCount: dc.count,
        samples,
        visitsPerOp: totalVisits / iters,
        rowsFetchedPerOp: dc.count,
        storeGetAllPerOp: 0,
      });
    }

    // Memory mutation costs: register, reschedule, cancel (at N)
    const mutStore = new MemoryBpmsStore();
    for (let i = 0; i < n; i++) {
      const t = makeTimer(i, nowMs + 50_000 + i);
      mutStore.timers.set(t.key, t);
    }
    const mutIters = 25;
    const regSamples = [];
    const reschedSamples = [];
    const cancelSamples = [];
    for (let k = 0; k < mutIters + 3; k++) {
      const t = makeTimer(n + k, nowMs + 10_000 + k);
      const t0 = performance.now();
      mutStore.timers.set(t.key, t);
      const t1 = performance.now();
      mutStore.timers.set(t.key, { ...t, due_at_ms: nowMs + 5_000 + k });
      const t2 = performance.now();
      mutStore.timers.delete(t.key);
      const t3 = performance.now();
      if (k >= 3) {
        regSamples.push(t1 - t0);
        reschedSamples.push(t2 - t1);
        cancelSamples.push(t3 - t2);
      }
    }
    rows.push({ key: `memory|register|N=${n}`, store: "memory", op: "register", size: n, dueCount: 0, samples: regSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
    rows.push({ key: `memory|reschedule|N=${n}`, store: "memory", op: "reschedule", size: n, dueCount: 0, samples: reschedSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
    rows.push({ key: `memory|cancel|N=${n}`, store: "memory", op: "cancel", size: n, dueCount: 0, samples: cancelSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
  }

  // 2. IndexedDbBpmsStore (fake-indexeddb): listPendingTimers matrix
  for (const n of [100, 1000, 10000]) {
    const dueCases = [
      { tag: "due0", count: 0 },
      { tag: "due1", count: 1 },
      { tag: "due1pct", count: Math.max(1, Math.floor(n * 0.01)) },
      { tag: "dueAll", count: n },
    ];
    for (const dc of dueCases) {
      const dbName = `r10_bench_${label}_${n}_${dc.tag}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
      try {
        const seed = [];
        for (let i = 0; i < n; i++) {
          const dueAtMs = i < dc.count ? nowMs - (dc.count - i) : nowMs + 10_000 + i;
          seed.push(makeTimer(i, dueAtMs));
        }
        await seedIdbTimersDirect(store, seed);
        const iters = n === 10000 ? (dc.tag === "dueAll" ? 5 : 10) : 15;
        for (let w = 0; w < 2; w++) await store.listPendingTimers(nowMs);

        const spy = instrumentIdbTimers();
        const samples = [];
        let totalRows = 0;
        let totalStoreGetAll = 0;
        try {
          for (let k = 0; k < iters; k++) {
            spy.reset();
            const t0 = performance.now();
            const out = await store.listPendingTimers(nowMs);
            const dt = performance.now() - t0;
            if (out.length !== dc.count) throw new Error(`idb ${n}/${dc.tag} mismatch ${out.length}`);
            const st = spy.read();
            samples.push(dt);
            totalRows += st.rowsFetched;
            totalStoreGetAll += st.storeGetAll;
          }
        } finally {
          spy.restore();
        }
        rows.push({
          key: `indexeddb-fake|listPendingTimers|N=${n}|${dc.tag}`,
          store: "indexeddb-fake",
          op: "listPendingTimers",
          size: n,
          dueCount: dc.count,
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

  // 3. tickDueTimers (N=1000 future timers + 0 due) on Memory & fake-indexeddb
  {
    const mem = new MemoryBpmsStore();
    for (let i = 0; i < 1000; i++) {
      const t = makeTimer(i, nowMs + 60_000 + i);
      mem.timers.set(t.key, t);
    }
    const rt = new BpmsRuntime({ store: mem, clock: () => nowMs });
    for (let w = 0; w < 3; w++) await rt.tickDueTimers();
    const probe = instrumentMapIterations(mem.timers);
    const samples = [];
    let visits = 0;
    try {
      for (let k = 0; k < 25; k++) {
        probe.reset();
        const t0 = performance.now();
        await rt.tickDueTimers();
        samples.push(performance.now() - t0);
        visits += probe.read();
      }
    } finally {
      probe.restore();
    }
    rows.push({ key: "memory|tickDueTimers|N=1000|due0", store: "memory", op: "tickDueTimers", size: 1000, dueCount: 0, samples, visitsPerOp: visits / 25, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
  }
  {
    const dbName = `r10_tick_${label}_${Date.now()}`;
    const idb = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
    try {
      const seed = [];
      for (let i = 0; i < 1000; i++) seed.push(makeTimer(i, nowMs + 60_000 + i));
      await seedIdbTimersDirect(idb, seed);
      const rt = new BpmsRuntime({ store: idb, clock: () => nowMs });
      for (let w = 0; w < 2; w++) await rt.tickDueTimers();
      const spy = instrumentIdbTimers();
      const samples = [];
      let totalRows = 0;
      let totalGetAll = 0;
      try {
        for (let k = 0; k < 15; k++) {
          spy.reset();
          const t0 = performance.now();
          await rt.tickDueTimers();
          samples.push(performance.now() - t0);
          const st = spy.read();
          totalRows += st.rowsFetched;
          totalGetAll += st.storeGetAll;
        }
      } finally {
        spy.restore();
      }
      rows.push({ key: "indexeddb-fake|tickDueTimers|N=1000|due0", store: "indexeddb-fake", op: "tickDueTimers", size: 1000, dueCount: 0, samples, visitsPerOp: 0, rowsFetchedPerOp: totalRows / 15, storeGetAllPerOp: totalGetAll / 15 });
    } finally {
      await idb.close();
      await deleteDb(dbName);
    }
  }

  // 4. IndexedDB (fake-indexeddb) mutation costs at N=1000: register, reschedule, cancel
  {
    const dbName = `r10_mut_${label}_${Date.now()}`;
    const idb = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
    try {
      const seed = [];
      for (let i = 0; i < 1000; i++) seed.push(makeTimer(i, nowMs + 50_000 + i));
      await seedIdbTimersDirect(idb, seed);
      const db = await idb.open();
      const putOne = (row) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(["timers"], "readwrite");
          tx.objectStore("timers").put(row);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      const delOne = (key) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(["timers"], "readwrite");
          tx.objectStore("timers").delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      const regSamples = [];
      const reschedSamples = [];
      const cancelSamples = [];
      for (let k = 0; k < 15; k++) {
        const t = makeTimer(2000 + k, nowMs + 10_000 + k);
        const t0 = performance.now();
        await putOne(t);
        const t1 = performance.now();
        await putOne({ ...t, due_at_ms: nowMs + 5_000 + k });
        const t2 = performance.now();
        await delOne(t.key);
        const t3 = performance.now();
        if (k >= 3) {
          regSamples.push(t1 - t0);
          reschedSamples.push(t2 - t1);
          cancelSamples.push(t3 - t2);
        }
      }
      rows.push({ key: "indexeddb-fake|register|N=1000", store: "indexeddb-fake", op: "register", size: 1000, dueCount: 0, samples: regSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
      rows.push({ key: "indexeddb-fake|reschedule|N=1000", store: "indexeddb-fake", op: "reschedule", size: 1000, dueCount: 0, samples: reschedSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
      rows.push({ key: "indexeddb-fake|cancel|N=1000", store: "indexeddb-fake", op: "cancel", size: 1000, dueCount: 0, samples: cancelSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
    } finally {
      await idb.close();
      await deleteDb(dbName);
    }
  }

  // 5. importBackup restore with pending timers (Memory keep-existing & overwrite, plus IndexedDB)
  {
    const src = new MemoryBpmsStore();
    const rt = new BpmsRuntime({ store: src, clock: () => nowMs });
    const dep = await rt.deployDefinition({ xml: LIBRARY_BATCH_RESERVATION_XML });
    for (let i = 0; i < 20; i++) {
      const id = `imp-${i}`;
      await rt.startInstance({ definitionVersionId: dep.definition.definitionVersionId, instanceId: id, commandId: `s-${i}` });
      const inst = await src.getInstance(id);
      const next = structuredClone(inst);
      next.revision += 1;
      next.timers = [{ timer_id: `t-${i}`, step_key: `sk-${i}`, node_id: "waitTimer", status: "pending", due_at_ms: nowMs + 50_000 + i }];
      await src.commitPlan({ instanceId: id, commandId: `addt-${i}`, expectedRevision: inst.revision, payloadHash: `h-${i}`, nextInstance: next, response: { instance: next, transitions: [] } });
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
    rows.push({ key: "memory|importBackup|keep-existing|N=20timers", store: "memory", op: "importBackup", size: 20, dueCount: 0, samples: keepSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
    rows.push({ key: "memory|importBackup|overwrite|N=20timers", store: "memory", op: "importBackup", size: 20, dueCount: 0, samples: overwriteSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });

    const idbImpSamples = [];
    for (let k = 0; k < 5; k++) {
      const dbName = `r10_imp_${label}_${k}_${Date.now()}`;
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
    rows.push({ key: "indexeddb-fake|importBackup|keep-existing|N=20timers", store: "indexeddb-fake", op: "importBackup", size: 20, dueCount: 0, samples: idbImpSamples, visitsPerOp: 0, rowsFetchedPerOp: 0, storeGetAllPerOp: 0 });
  }

  console.log(`R10_WORKER_JSON=${JSON.stringify({ label, gcExposed: typeof globalThis.gc === "function", memoryDelta, rows })}`);
}

function runSubprocess(scriptPath, repoDir, label) {
  const stdout = execFileSync(
    process.execPath,
    ["--expose-gc", scriptPath, "--worker", "--repo-dir", repoDir, "--label", label],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const line = stdout.split("\n").find((l) => l.startsWith("R10_WORKER_JSON="));
  if (!line) throw new Error(`Worker output missing R10_WORKER_JSON for ${label}`);
  return JSON.parse(line.slice("R10_WORKER_JSON=".length));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.worker) {
    await runWorker(args.repoDir, args.label);
    return;
  }

  const repoRoot = resolve(process.cwd());
  const scriptPath = resolve(repoRoot, "scripts/bench-due-timers.mjs");
  const headSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();

  // Ensure baseSha is available even in shallow CI clones
  try {
    execFileSync("git", ["cat-file", "-e", `${args.baseSha}^{commit}`], { cwd: repoRoot, stdio: "ignore" });
  } catch {
    execFileSync("git", ["fetch", "--no-tags", "--depth=1", "origin", args.baseSha], { cwd: repoRoot, stdio: "inherit" });
  }

  const worktreeBase = mkdtempSync(join(tmpdir(), "bpms-r10-base-"));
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
        dueCount: headRows[0].dueCount,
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
    console.log(`R10_BENCH_JSON=${JSON.stringify(report)}`);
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
