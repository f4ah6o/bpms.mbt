import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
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
  const calls = { entries: 0, values: 0, keys: 0, forEach: 0, iterator: 0 };

  function wrapIter(iter) {
    return {
      [Symbol.iterator]() {
        return this;
      },
      next() {
        const step = iter.next();
        if (!step.done) visits += 1;
        return step;
      },
      return(value) {
        return typeof iter.return === "function" ? iter.return(value) : { done: true, value };
      },
      throw(err) {
        if (typeof iter.throw === "function") return iter.throw(err);
        throw err;
      },
    };
  }

  map.entries = function () {
    calls.entries += 1;
    return wrapIter(origEntries.call(this));
  };
  map.values = function () {
    calls.values += 1;
    return wrapIter(origValues.call(this));
  };
  map.keys = function () {
    calls.keys += 1;
    return wrapIter(origKeys.call(this));
  };
  map.forEach = function (cb, thisArg) {
    calls.forEach += 1;
    return origForEach.call(this, (v, k, m) => {
      visits += 1;
      return cb.call(thisArg, v, k, m);
    });
  };
  map[Symbol.iterator] = function () {
    calls.iterator += 1;
    return wrapIter(origIterator.call(this));
  };

  return {
    reset() {
      visits = 0;
      calls.entries = 0;
      calls.values = 0;
      calls.keys = 0;
      calls.forEach = 0;
      calls.iterator = 0;
    },
    read() {
      return { visits, calls: { ...calls } };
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

function makeWorkItems(instId, count, rev) {
  const list = [];
  for (let j = 0; j < count; j += 1) {
    list.push({
      activation_id: `act-${rev}-${j}`,
      instance_id: instId,
      status: "open",
      candidate_role: "staff",
    });
  }
  return list;
}

function makeTimers(instId, count, rev) {
  const list = [];
  for (let j = 0; j < count; j += 1) {
    list.push({
      timer_id: `tmr-${rev}-${j}`,
      instance_id: instId,
      status: "pending",
      due_at_ms: 1_700_000_000_000 + rev * 1000 + j,
    });
  }
  return list;
}

async function seedStore(MemoryBpmsStore, hashCommandPayload, n, { mixed = false } = {}) {
  forceGc();
  const beforeSeedHeapBytes = process.memoryUsage().heapUsed;
  const store = new MemoryBpmsStore();
  const payloadHash = await hashCommandPayload({ bench: "r9" });
  const replayHash = await hashCommandPayload({ bench: "r9-replay" });
  for (let i = 0; i < n; i += 1) {
    const instId = `inst-${i}`;
    const cnt = mixed ? (i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 5) : 1;
    const wi = makeWorkItems(instId, cnt, 1);
    const tm = makeTimers(instId, cnt, 1);
    store.instances.set(instId, {
      instance_id: instId,
      definition_version_id: "bench@v1-00000000",
      status: "running",
      revision: 1,
      work_items: wi,
      timers: tm,
    });
    for (const item of wi) {
      const key = `${instId}::${item.activation_id}`;
      store.workItems.set(key, { ...item, key });
    }
    for (const t of tm) {
      const key = `${instId}::${t.timer_id}`;
      store.timers.set(key, { ...t, key });
    }
  }
  // Seed one replayable receipt on inst-0
  const replayInst = "inst-0";
  store.journal.set(`${replayInst}::00000001`, {
    key: `${replayInst}::00000001`,
    instance_id: replayInst,
    revision: 1,
    command_id: "cmd-replay-0",
  });
  store.receipts.set(`${replayInst}::cmd-replay-0`, {
    key: `${replayInst}::cmd-replay-0`,
    instanceId: replayInst,
    commandId: "cmd-replay-0",
    payloadHash: replayHash,
    hashVersion: "sha256-v1",
    state: "completed",
    response: {
      instance: { instance_id: replayInst, definition_version_id: "bench@v1-00000000", revision: 1, status: "running" },
      transitions: [],
    },
  });
  forceGc();
  const afterSeedHeapBytes = process.memoryUsage().heapUsed;
  return {
    store,
    payloadHash,
    replayHash,
    memory: {
      beforeSeedHeapBytes,
      afterSeedHeapBytes,
      retainedDeltaBytes: afterSeedHeapBytes - beforeSeedHeapBytes,
      gcExposed: typeof globalThis.gc === "function",
    },
  };
}

async function runSingleWorker({ storeModulePath, sizes = [100, 1000, 10000], label = "head" }) {
  const mod = await import(pathToFileURL(storeModulePath).href);
  const { MemoryBpmsStore, hashCommandPayload, inspectBackupBundle } = mod;
  const results = [];

  for (const n of sizes) {
    const fastWarmup = 5;
    const fastIters = 25;

    // 1. commitPlan scenarios on uniform store (N instances, 1 workItem + 1 timer each)
    const { store, payloadHash, replayHash, memory } = await seedStore(MemoryBpmsStore, hashCommandPayload, n);
    const wiProbe = instrumentMapIterations(store.workItems);
    const tmProbe = instrumentMapIterations(store.timers);

    async function measureCommit(opName, fn, { warmup = fastWarmup, iterations = fastIters } = {}) {
      for (let i = 0; i < warmup; i += 1) {
        await fn(i, true);
      }
      wiProbe.reset();
      tmProbe.reset();
      const times = [];
      for (let i = 0; i < iterations; i += 1) {
        const t0 = performance.now();
        await fn(warmup + i, false);
        times.push(performance.now() - t0);
      }
      const wiR = wiProbe.read();
      const tmR = tmProbe.read();
      results.push({
        label,
        category: "commitPlan",
        size: n,
        op: opName,
        warmup,
        iterations,
        medianMs: round3(median(times)),
        p95Ms: round3(percentile(times, 95)),
        minMs: round3(Math.min(...times)),
        maxMs: round3(Math.max(...times)),
        visitsPerOp: round3((wiR.visits + tmR.visits) / iterations),
        workItemVisitsPerOp: round3(wiR.visits / iterations),
        timerVisitsPerOp: round3(tmR.visits / iterations),
        retainedDeltaBytes: memory.retainedDeltaBytes,
        gcExposed: memory.gcExposed,
        rawMs: times.map(round3),
      });
    }

    try {
      // new_instance (target=0)
      await measureCommit("new_instance_t0", async (idx) => {
        const instId = `fresh-${idx}`;
        const res = await store.commitPlan({
          instanceId: instId,
          commandId: `cmd-new-${idx}`,
          expectedRevision: 0,
          payloadHash,
          nextInstance: {
            instance_id: instId,
            definition_version_id: "bench@v1-00000000",
            status: "running",
            revision: 1,
            work_items: [],
            timers: [],
          },
          response: { instance: { instance_id: instId, revision: 1 } },
        });
        if (!res.ok) throw new Error(`new_instance failed: ${res.error_code}`);
      });

      // update_1 (target=1)
      let rev1 = 1;
      await measureCommit("update_t1", async (idx) => {
        const nextRev = rev1 + 1;
        const res = await store.commitPlan({
          instanceId: "inst-1",
          commandId: `cmd-u1-${idx}`,
          expectedRevision: rev1,
          payloadHash,
          nextInstance: {
            instance_id: "inst-1",
            definition_version_id: "bench@v1-00000000",
            status: "running",
            revision: nextRev,
            work_items: makeWorkItems("inst-1", 1, nextRev),
            timers: makeTimers("inst-1", 1, nextRev),
          },
          response: { instance: { instance_id: "inst-1", revision: nextRev } },
        });
        if (!res.ok) throw new Error(`update_t1 failed: ${res.error_code}`);
        rev1 = nextRev;
      });

      // update_5 (target=5)
      let rev5 = 1;
      await measureCommit("update_t5", async (idx) => {
        const nextRev = rev5 + 1;
        const res = await store.commitPlan({
          instanceId: "inst-2",
          commandId: `cmd-u5-${idx}`,
          expectedRevision: rev5,
          payloadHash,
          nextInstance: {
            instance_id: "inst-2",
            definition_version_id: "bench@v1-00000000",
            status: "running",
            revision: nextRev,
            work_items: makeWorkItems("inst-2", 5, nextRev),
            timers: makeTimers("inst-2", 5, nextRev),
          },
          response: { instance: { instance_id: "inst-2", revision: nextRev } },
        });
        if (!res.ok) throw new Error(`update_t5 failed: ${res.error_code}`);
        rev5 = nextRev;
      });

      // complete (target=1 -> 0)
      await measureCommit("complete", async (idx) => {
        const instId = `inst-${10 + (idx % Math.max(1, n - 15))}`;
        const cur = store.instances.get(instId);
        const nextRev = cur.revision + 1;
        const res = await store.commitPlan({
          instanceId: instId,
          commandId: `cmd-cmp-${idx}`,
          expectedRevision: cur.revision,
          payloadHash,
          nextInstance: {
            instance_id: instId,
            definition_version_id: "bench@v1-00000000",
            status: "completed",
            revision: nextRev,
            work_items: [],
            timers: [],
          },
          response: { instance: { instance_id: instId, revision: nextRev } },
        });
        if (!res.ok) throw new Error(`complete failed: ${res.error_code}`);
      });

      // replay (same commandId + same payloadHash)
      await measureCommit("replay", async () => {
        const res = await store.commitPlan({
          instanceId: "inst-0",
          commandId: "cmd-replay-0",
          expectedRevision: 1,
          payloadHash: replayHash,
          nextInstance: { instance_id: "inst-0", revision: 2, work_items: [], timers: [] },
          response: { instance: { instance_id: "inst-0", revision: 2 } },
        });
        if (!res.ok || !res.replayed) throw new Error("replay failed");
      });

      // conflict (expectedRevision mismatch)
      await measureCommit("conflict", async (idx) => {
        const res = await store.commitPlan({
          instanceId: "inst-3",
          commandId: `cmd-conf-${idx}`,
          expectedRevision: 999,
          payloadHash,
          nextInstance: { instance_id: "inst-3", revision: 1000, work_items: [], timers: [] },
          response: { instance: { instance_id: "inst-3", revision: 1000 } },
        });
        if (res.ok || res.error_code !== "revision-conflict") throw new Error("conflict failed");
      });
    } finally {
      wiProbe.restore();
      tmProbe.restore();
    }

    // 2. mixed_instances (heterogeneous 0/1/5 children)
    const mixed = await seedStore(MemoryBpmsStore, hashCommandPayload, n, { mixed: true });
    const mWiProbe = instrumentMapIterations(mixed.store.workItems);
    const mTmProbe = instrumentMapIterations(mixed.store.timers);
    try {
      let mRev = 1;
      for (let i = 0; i < fastWarmup; i += 1) {
        const nextRev = mRev + 1;
        await mixed.store.commitPlan({
          instanceId: "inst-2",
          commandId: `cmd-mix-w-${i}`,
          expectedRevision: mRev,
          payloadHash: mixed.payloadHash,
          nextInstance: {
            instance_id: "inst-2",
            definition_version_id: "bench@v1-00000000",
            status: "running",
            revision: nextRev,
            work_items: makeWorkItems("inst-2", 3, nextRev),
            timers: makeTimers("inst-2", 2, nextRev),
          },
          response: { instance: { instance_id: "inst-2", revision: nextRev } },
        });
        mRev = nextRev;
      }
      mWiProbe.reset();
      mTmProbe.reset();
      const times = [];
      for (let i = 0; i < fastIters; i += 1) {
        const nextRev = mRev + 1;
        const t0 = performance.now();
        const res = await mixed.store.commitPlan({
          instanceId: "inst-2",
          commandId: `cmd-mix-${i}`,
          expectedRevision: mRev,
          payloadHash: mixed.payloadHash,
          nextInstance: {
            instance_id: "inst-2",
            definition_version_id: "bench@v1-00000000",
            status: "running",
            revision: nextRev,
            work_items: makeWorkItems("inst-2", (i % 5) + 1, nextRev),
            timers: makeTimers("inst-2", i % 3, nextRev),
          },
          response: { instance: { instance_id: "inst-2", revision: nextRev } },
        });
        times.push(performance.now() - t0);
        if (!res.ok) throw new Error(`mixed failed: ${res.error_code}`);
        mRev = nextRev;
      }
      const wiR = mWiProbe.read();
      const tmR = mTmProbe.read();
      results.push({
        label,
        category: "commitPlan",
        size: n,
        op: "mixed_instances",
        warmup: fastWarmup,
        iterations: fastIters,
        medianMs: round3(median(times)),
        p95Ms: round3(percentile(times, 95)),
        minMs: round3(Math.min(...times)),
        maxMs: round3(Math.max(...times)),
        visitsPerOp: round3((wiR.visits + tmR.visits) / fastIters),
        workItemVisitsPerOp: round3(wiR.visits / fastIters),
        timerVisitsPerOp: round3(tmR.visits / fastIters),
        retainedDeltaBytes: mixed.memory.retainedDeltaBytes,
        gcExposed: mixed.memory.gcExposed,
        rawMs: times.map(round3),
      });
    } finally {
      mWiProbe.restore();
      mTmProbe.restore();
    }
  }

  // 3. importBackup matrix: vary existing count and imported count separately, separating inspect vs import
  const importCells = [
    { existing: 100, imported: 10, policy: "keep-existing", overlap: false, warmup: 2, iterations: 11 },
    { existing: 1000, imported: 1, policy: "keep-existing", overlap: false, warmup: 2, iterations: 11 },
    { existing: 1000, imported: 10, policy: "keep-existing", overlap: false, warmup: 2, iterations: 11 },
    { existing: 1000, imported: 10, policy: "overwrite", overlap: true, warmup: 2, iterations: 11 },
    { existing: 1000, imported: 50, policy: "keep-existing", overlap: false, warmup: 1, iterations: 7 },
    { existing: 10000, imported: 10, policy: "keep-existing", overlap: false, warmup: 1, iterations: 5 },
  ];

  for (const cell of importCells) {
    const src = new MemoryBpmsStore();
    const pHash = await hashCommandPayload({ imp: cell });
    for (let k = 0; k < cell.imported; k += 1) {
      const instId = cell.overlap ? `inst-${k}` : `imp-${cell.existing}-${cell.imported}-${k}`;
      const rev = cell.overlap ? 2 : 1;
      await src.commitPlan({
        instanceId: instId,
        commandId: `cmd-imp-${k}`,
        expectedRevision: 0,
        payloadHash: pHash,
        nextInstance: {
          instance_id: instId,
          definition_version_id: "bench@v1-00000000",
          status: "running",
          revision: rev,
          work_items: makeWorkItems(instId, 1, rev),
          timers: makeTimers(instId, 1, rev),
        },
        journalEntry: { key: `${instId}::${String(rev).padStart(8, "0")}`, instance_id: instId, revision: rev, command_id: `cmd-imp-${k}` },
        response: { instance: { instance_id: instId, definition_version_id: "bench@v1-00000000", revision: rev, status: "running" } },
      });
    }
    const bundle = await src.exportBackup();

    // Measure inspectBackup separately
    const baseForInspect = await seedStore(MemoryBpmsStore, hashCommandPayload, cell.existing);
    for (let w = 0; w < cell.warmup; w += 1) {
      await baseForInspect.store.inspectBackup(bundle, { conflictPolicy: cell.policy });
    }
    const inspectTimes = [];
    for (let it = 0; it < cell.iterations; it += 1) {
      const t0 = performance.now();
      const insp = await baseForInspect.store.inspectBackup(bundle, { conflictPolicy: cell.policy });
      inspectTimes.push(performance.now() - t0);
      if (!insp.ok) throw new Error(`inspectBackup failed: ${JSON.stringify(insp.errors)}`);
    }

    // Measure importBackup (fresh seeded store per iteration so seeding is excluded from timing)
    const importTimes = [];
    let totalImportVisits = 0;
    let totalWiVisits = 0;
    let totalTmVisits = 0;
    let lastPostImportHeapDelta = 0;
    for (let it = 0; it < cell.warmup + cell.iterations; it += 1) {
      const dst = await seedStore(MemoryBpmsStore, hashCommandPayload, cell.existing);
      const wiP = instrumentMapIterations(dst.store.workItems);
      const tmP = instrumentMapIterations(dst.store.timers);
      const t0 = performance.now();
      const res = await dst.store.importBackup(bundle, { conflictPolicy: cell.policy });
      const elapsed = performance.now() - t0;
      const wiR = wiP.read();
      const tmR = tmP.read();
      wiP.restore();
      tmP.restore();
      if (res.instances !== cell.imported) throw new Error(`importBackup count mismatch: ${JSON.stringify(res)}`);
      if (it >= cell.warmup) {
        importTimes.push(elapsed);
        totalImportVisits += wiR.visits + tmR.visits;
        totalWiVisits += wiR.visits;
        totalTmVisits += tmR.visits;
        if (it === cell.warmup + cell.iterations - 1) {
          forceGc();
          lastPostImportHeapDelta = process.memoryUsage().heapUsed - dst.memory.beforeSeedHeapBytes;
        }
      }
    }

    const inspectMed = round3(median(inspectTimes));
    const importMed = round3(median(importTimes));
    results.push({
      label,
      category: "importBackup",
      existing: cell.existing,
      imported: cell.imported,
      op: `existing=${cell.existing}_imported=${cell.imported}_${cell.policy}`,
      warmup: cell.warmup,
      iterations: cell.iterations,
      inspectMedianMs: inspectMed,
      inspectP95Ms: round3(percentile(inspectTimes, 95)),
      importMedianMs: importMed,
      importP95Ms: round3(percentile(importTimes, 95)),
      applyDeltaMedianMs: round3(Math.max(0, importMed - inspectMed)),
      visitsPerOp: round3(totalImportVisits / cell.iterations),
      workItemVisitsPerOp: round3(totalWiVisits / cell.iterations),
      timerVisitsPerOp: round3(totalTmVisits / cell.iterations),
      retainedDeltaBytes: lastPostImportHeapDelta || baseForInspect.memory.retainedDeltaBytes,
      gcExposed: baseForInspect.memory.gcExposed,
      rawInspectMs: inspectTimes.map(round3),
      rawImportMs: importTimes.map(round3),
    });
  }

  return results;
}

function parseArgs(argv) {
  const args = { baseSha: null, worker: false, storePath: null, label: "head", rounds: 2, out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--base-sha") args.baseSha = argv[++i];
    else if (a === "--worker") args.worker = true;
    else if (a === "--store-path") args.storePath = argv[++i];
    else if (a === "--label") args.label = argv[++i];
    else if (a === "--rounds") args.rounds = Number(argv[++i]) || 2;
    else if (a === "--out") args.out = argv[++i];
  }
  return args;
}

function runWorkerSubprocess(storePath, label) {
  const out = execFileSync(
    process.execPath,
    ["--expose-gc", process.argv[1], "--worker", "--store-path", storePath, "--label", label],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const line = out.split("\n").find((l) => l.startsWith("R9_WORKER_JSON="));
  if (!line) throw new Error(`Worker did not emit R9_WORKER_JSON for ${label}`);
  return JSON.parse(line.slice("R9_WORKER_JSON=".length));
}

function aggregateRounds(roundArrays) {
  const byKey = new Map();
  for (const arr of roundArrays) {
    for (const row of arr) {
      const key = `${row.label}|${row.category}|${row.size ?? row.existing}|${row.imported ?? ""}|${row.op}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(row);
    }
  }
  const merged = [];
  for (const rows of byKey.values()) {
    const first = rows[0];
    if (first.category === "commitPlan") {
      const allRaw = rows.flatMap((r) => r.rawMs);
      merged.push({
        label: first.label,
        category: first.category,
        size: first.size,
        op: first.op,
        rounds: rows.length,
        iterations: allRaw.length,
        medianMs: round3(median(allRaw)),
        p95Ms: round3(percentile(allRaw, 95)),
        minMs: round3(Math.min(...allRaw)),
        maxMs: round3(Math.max(...allRaw)),
        visitsPerOp: round3(median(rows.map((r) => r.visitsPerOp))),
        workItemVisitsPerOp: round3(median(rows.map((r) => r.workItemVisitsPerOp))),
        timerVisitsPerOp: round3(median(rows.map((r) => r.timerVisitsPerOp))),
        retainedDeltaBytes: Math.round(median(rows.map((r) => r.retainedDeltaBytes))),
        gcExposed: first.gcExposed,
      });
    } else {
      const allInsp = rows.flatMap((r) => r.rawInspectMs);
      const allImp = rows.flatMap((r) => r.rawImportMs);
      const inspMed = round3(median(allInsp));
      const impMed = round3(median(allImp));
      merged.push({
        label: first.label,
        category: first.category,
        existing: first.existing,
        imported: first.imported,
        op: first.op,
        rounds: rows.length,
        iterations: allImp.length,
        inspectMedianMs: inspMed,
        inspectP95Ms: round3(percentile(allInsp, 95)),
        importMedianMs: impMed,
        importP95Ms: round3(percentile(allImp, 95)),
        applyDeltaMedianMs: round3(Math.max(0, impMed - inspMed)),
        visitsPerOp: round3(median(rows.map((r) => r.visitsPerOp))),
        workItemVisitsPerOp: round3(median(rows.map((r) => r.workItemVisitsPerOp))),
        timerVisitsPerOp: round3(median(rows.map((r) => r.timerVisitsPerOp))),
        retainedDeltaBytes: Math.round(median(rows.map((r) => r.retainedDeltaBytes))),
        gcExposed: first.gcExposed,
      });
    }
  }
  return merged;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.worker) {
    const res = await runSingleWorker({ storeModulePath: args.storePath, label: args.label });
    console.log("R9_WORKER_JSON=" + JSON.stringify(res));
    return;
  }

  const headStorePath = path.resolve(process.cwd(), "js/store-contract.mjs");
  if (!args.baseSha) {
    const res = await runSingleWorker({ storeModulePath: headStorePath, label: "head" });
    const payload = {
      meta: {
        mode: "single",
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        timestamp: new Date().toISOString(),
      },
      results: res,
    };
    if (args.out) fs.writeFileSync(args.out, JSON.stringify(payload, null, 2));
    console.log("R9_BENCH_JSON=" + JSON.stringify(payload));
    return;
  }

  // Ensure baseSha is available locally (handles shallow CI checkouts)
  try {
    execFileSync("git", ["cat-file", "-e", `${args.baseSha}^{commit}`], { stdio: "ignore" });
  } catch {
    execFileSync("git", ["fetch", "--no-tags", "--depth=1", "origin", args.baseSha], { stdio: "inherit" });
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bpms-r9-base-"));
  try {
    execFileSync("git", ["worktree", "add", "--detach", tmpDir, args.baseSha], { stdio: "inherit" });
    const nmSrc = path.join(process.cwd(), "node_modules");
    if (fs.existsSync(nmSrc)) {
      fs.symlinkSync(nmSrc, path.join(tmpDir, "node_modules"), "dir");
    }
    const baseStorePath = path.join(tmpDir, "js/store-contract.mjs");
    const headSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

    // Alternating schedule (ABBA / BAAB) in isolated child processes on the same runner
    const baseRounds = [];
    const headRounds = [];
    for (let r = 0; r < args.rounds; r += 1) {
      if (r % 2 === 0) {
        baseRounds.push(runWorkerSubprocess(baseStorePath, `base:${args.baseSha.slice(0, 8)}`));
        headRounds.push(runWorkerSubprocess(headStorePath, `head:${headSha.slice(0, 8)}`));
      } else {
        headRounds.push(runWorkerSubprocess(headStorePath, `head:${headSha.slice(0, 8)}`));
        baseRounds.push(runWorkerSubprocess(baseStorePath, `base:${args.baseSha.slice(0, 8)}`));
      }
    }

    const payload = {
      meta: {
        mode: "interleaved",
        baseSha: args.baseSha,
        headSha,
        rounds: args.rounds,
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        timestamp: new Date().toISOString(),
      },
      base: aggregateRounds(baseRounds),
      head: aggregateRounds(headRounds),
    };
    if (args.out) fs.writeFileSync(args.out, JSON.stringify(payload, null, 2));
    console.log("R9_BENCH_JSON=" + JSON.stringify(payload));
  } finally {
    try {
      execFileSync("git", ["worktree", "remove", "--force", tmpDir], { stdio: "ignore" });
    } catch {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
