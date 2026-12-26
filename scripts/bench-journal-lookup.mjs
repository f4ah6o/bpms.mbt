import "fake-indexeddb/auto";
import { performance } from "node:perf_hooks";
import {
  IndexedDbBpmsStore,
  MemoryBpmsStore,
  hashCommandPayload,
  inspectBackupBundle,
  makeReceiptKey,
} from "../js/index.mjs";

function median(values) {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function deleteDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

async function seedMemoryStore(instanceCount, perInstance) {
  const store = new MemoryBpmsStore();
  const payloadHash = await hashCommandPayload({ seed: true });
  const conflictHash = await hashCommandPayload({ seed: false });
  for (let i = 0; i < instanceCount; i += 1) {
    const instId = `inst-${i}`;
    const lastInst = {
      instance_id: instId,
      definition_version_id: "bench@v1-00000000",
      status: "running",
      revision: perInstance,
      work_items: [],
      timers: [],
    };
    store.instances.set(instId, lastInst);
    for (let r = 1; r <= perInstance; r += 1) {
      const cmdId = `cmd-${r}`;
      const jKey = `${instId}::${String(r).padStart(8, "0")}`;
      store.journal.set(jKey, {
        key: jKey,
        instance_id: instId,
        revision: r,
        command_id: cmdId,
      });
      const rKey = makeReceiptKey(instId, cmdId);
      store.receipts.set(rKey, {
        key: rKey,
        instanceId: instId,
        commandId: cmdId,
        payloadHash,
        hashVersion: "sha256-v1",
        state: "completed",
        response: {
          instance: {
            instance_id: instId,
            definition_version_id: "bench@v1-00000000",
            revision: r,
            status: "running",
          },
          transitions: [],
        },
      });
    }
  }
  return { store, payloadHash, conflictHash };
}

async function seedIndexedDbStore(dbName, instanceCount, perInstance) {
  await deleteDb(dbName);
  const store = new IndexedDbBpmsStore({ dbName, channelName: `ch_${dbName}` });
  const db = await store.open();
  const payloadHash = await hashCommandPayload({ seed: true });
  const conflictHash = await hashCommandPayload({ seed: false });
  const tx = db.transaction(["instances", "receipts", "journal"], "readwrite");
  const instStore = tx.objectStore("instances");
  const receiptStore = tx.objectStore("receipts");
  const journalStore = tx.objectStore("journal");
  for (let i = 0; i < instanceCount; i += 1) {
    const instId = `inst-${i}`;
    instStore.put({
      instance_id: instId,
      definition_version_id: "bench@v1-00000000",
      status: "running",
      revision: perInstance,
      work_items: [],
      timers: [],
    });
    for (let r = 1; r <= perInstance; r += 1) {
      const cmdId = `cmd-${r}`;
      const jKey = `${instId}::${String(r).padStart(8, "0")}`;
      journalStore.put({
        key: jKey,
        instance_id: instId,
        revision: r,
        command_id: cmdId,
      });
      const rKey = makeReceiptKey(instId, cmdId);
      receiptStore.put({
        key: rKey,
        instanceId: instId,
        commandId: cmdId,
        payloadHash,
        hashVersion: "sha256-v1",
        state: "completed",
        response: {
          instance: {
            instance_id: instId,
            definition_version_id: "bench@v1-00000000",
            revision: r,
            status: "running",
          },
          transitions: [],
        },
      });
    }
  }
  await new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return { store, payloadHash, conflictHash };
}

async function measureOp(fn, { warmup = 2, iterations = 7 } = {}) {
  for (let i = 0; i < warmup; i += 1) {
    await fn(i);
  }
  const times = [];
  for (let i = 0; i < iterations; i += 1) {
    const t0 = performance.now();
    await fn(warmup + i);
    times.push(performance.now() - t0);
  }
  return { iterations, warmup, medianMs: round3(median(times)) };
}

function instrumentIdbJournalReads() {
  const origGetAll = IDBIndex.prototype.getAll;
  let calls = 0;
  let rows = 0;
  IDBIndex.prototype.getAll = function patchedGetAll(...args) {
    const req = origGetAll.apply(this, args);
    if (this.objectStore?.name === "journal") {
      calls += 1;
      req.addEventListener("success", () => {
        if (Array.isArray(req.result)) rows += req.result.length;
      });
    }
    return req;
  };
  return {
    reset() {
      calls = 0;
      rows = 0;
    },
    read() {
      return { calls, rows };
    },
    restore() {
      IDBIndex.prototype.getAll = origGetAll;
    },
  };
}

function instrumentMemoryJournalReads(store) {
  let rowsRead = 0;
  let clones = 0;
  const origClone = globalThis.structuredClone;
  globalThis.structuredClone = function patchedClone(val, ...rest) {
    if (val && typeof val === "object" && typeof val.instance_id === "string" && typeof val.command_id === "string" && "revision" in val && !("work_items" in val)) {
      clones += 1;
    }
    return origClone.call(this, val, ...rest);
  };
  const origValues = store.journal.values.bind(store.journal);
  store.journal.values = function patchedValues() {
    rowsRead += store.journal.size;
    return origValues();
  };
  const origGetByInstCmd =
    typeof store.journal.getByInstanceCommand === "function"
      ? store.journal.getByInstanceCommand.bind(store.journal)
      : null;
  if (origGetByInstCmd) {
    store.journal.getByInstanceCommand = function patchedGetByInstCmd(instId, cmdId) {
      const res = origGetByInstCmd(instId, cmdId);
      const arr = Array.isArray(res) ? res : Array.from(res);
      rowsRead += arr.length;
      return arr;
    };
  }
  return {
    reset() {
      rowsRead = 0;
      clones = 0;
    },
    read() {
      return { rowsRead, clones };
    },
    restore() {
      globalThis.structuredClone = origClone;
      store.journal.values = origValues;
      if (origGetByInstCmd) store.journal.getByInstanceCommand = origGetByInstCmd;
    },
  };
}

export async function runJournalBenchmarks({
  sizes = [100, 1000, 10000],
  includeIndexedDbBackupAt10k = false,
} = {}) {
  const results = [];

  for (const totalEntries of sizes) {
    const topologies = [
      { name: "single-long", instances: 1, perInstance: totalEntries },
      {
        name: "multi-instance",
        instances: totalEntries >= 1000 ? 100 : 10,
        perInstance: totalEntries >= 1000 ? totalEntries / 100 : totalEntries / 10,
      },
    ];

    for (const topo of topologies) {
      // --- MemoryBpmsStore ---
      const { store: mem, payloadHash, conflictHash } = await seedMemoryStore(
        topo.instances,
        topo.perInstance,
      );
      const backup = await mem.exportBackup();
      const targetInst = "inst-0";
      const targetCmd = `cmd-${Math.max(1, Math.floor(topo.perInstance / 2))}`;
      const fastIter = totalEntries >= 10000 ? { warmup: 2, iterations: 9 } : { warmup: 3, iterations: 15 };
      const heavyIter = totalEntries >= 10000 ? { warmup: 0, iterations: 1 } : { warmup: 1, iterations: 3 };

      const memProbe = instrumentMemoryJournalReads(mem);
      try {
        memProbe.reset();
        const newCmd = await measureOp(
          async (idx) => {
            await mem.getReceiptWithContext(targetInst, `fresh-cmd-${idx}`);
          },
          fastIter,
        );
        const newCounts = memProbe.read();

        memProbe.reset();
        const replay = await measureOp(async () => {
          await mem.getReceiptWithContext(targetInst, targetCmd);
        }, fastIter);
        const replayCounts = memProbe.read();

        memProbe.reset();
        const conflict = await measureOp(async () => {
          await mem.commitPlan({
            instanceId: targetInst,
            commandId: targetCmd,
            payloadHash: conflictHash,
            expectedRevision: topo.perInstance,
            nextInstance: { instance_id: targetInst, revision: topo.perInstance + 1, work_items: [], timers: [] },
            journalEntry: null,
            response: { instance: { instance_id: targetInst, revision: topo.perInstance + 1 } },
          });
        }, fastIter);
        const conflictCounts = memProbe.read();

        const inspMetrics = { journalRowsVisited: 0 };
        const inspectRes = await measureOp(async () => {
          inspMetrics.journalRowsVisited = 0;
          await inspectBackupBundle(backup, {
            definitions: [],
            instances: [],
            workItems: [],
            timers: [],
            receipts: [],
            journal: [],
          }, { alreadyCloned: true, __metrics: inspMetrics });
        }, heavyIter);

        const importRes = await measureOp(async () => {
          const dst = new MemoryBpmsStore();
          await dst.importBackup(backup);
        }, heavyIter);

        const totalCalls = fastIter.warmup + fastIter.iterations;
        results.push({
          backend: "memory",
          size: totalEntries,
          topology: topo.name,
          new_command: { ...newCmd, rowsPerCall: round3(newCounts.rowsRead / totalCalls), clonesPerCall: round3(newCounts.clones / totalCalls) },
          replay: { ...replay, rowsPerCall: round3(replayCounts.rowsRead / totalCalls), clonesPerCall: round3(replayCounts.clones / totalCalls) },
          conflict: { ...conflict, rowsPerCall: round3(conflictCounts.rowsRead / totalCalls), clonesPerCall: round3(conflictCounts.clones / totalCalls) },
          inspectBackup: { ...inspectRes, journalRowsVisited: inspMetrics.journalRowsVisited },
          importBackup: importRes,
        });
      } finally {
        memProbe.restore();
      }

      // --- IndexedDbBpmsStore ---
      const dbName = `bench_r8_${totalEntries}_${topo.name}_${Date.now()}`;
      const { store: idb, payloadHash: idbHash, conflictHash: idbConflict } = await seedIndexedDbStore(
        dbName,
        topo.instances,
        topo.perInstance,
      );
      const idbProbe = instrumentIdbJournalReads();
      try {
        const idbIter = totalEntries >= 10000 ? { warmup: 1, iterations: 5 } : { warmup: 2, iterations: 9 };
        const totalIdbCalls = idbIter.warmup + idbIter.iterations;

        idbProbe.reset();
        const newCmd = await measureOp(async (idx) => {
          await idb.getReceiptWithContext(targetInst, `fresh-cmd-${idx}`);
        }, idbIter);
        const newIdb = idbProbe.read();

        idbProbe.reset();
        const replay = await measureOp(async () => {
          await idb.getReceiptWithContext(targetInst, targetCmd);
        }, idbIter);
        const replayIdb = idbProbe.read();

        idbProbe.reset();
        const conflict = await measureOp(async () => {
          await idb.commitPlan({
            instanceId: targetInst,
            commandId: targetCmd,
            payloadHash: idbConflict,
            expectedRevision: topo.perInstance,
            nextInstance: { instance_id: targetInst, revision: topo.perInstance + 1, work_items: [], timers: [] },
            journalEntry: null,
            response: { instance: { instance_id: targetInst, revision: topo.perInstance + 1 } },
          });
        }, idbIter);
        const conflictIdb = idbProbe.read();

        let idbInspect = null;
        let idbImport = null;
        if (totalEntries <= 1000 || includeIndexedDbBackupAt10k) {
          const idbBackup = await idb.exportBackup();
          const bkpIter = { warmup: 0, iterations: 1 };
          idbInspect = await measureOp(async () => {
            await idb.inspectBackup(idbBackup);
          }, bkpIter);
          idbImport = await measureOp(async () => {
            const dstName = `${dbName}_imp_${Math.random().toString(36).slice(2, 6)}`;
            const dst = new IndexedDbBpmsStore({ dbName: dstName, channelName: `ch_${dstName}` });
            await dst.open();
            try {
              await dst.importBackup(idbBackup);
            } finally {
              await dst.close();
              await deleteDb(dstName);
            }
          }, bkpIter);
        }

        results.push({
          backend: "indexeddb",
          size: totalEntries,
          topology: topo.name,
          new_command: { ...newCmd, journalCallsPerCall: round3(newIdb.calls / totalIdbCalls), rowsPerCall: round3(newIdb.rows / totalIdbCalls) },
          replay: { ...replay, journalCallsPerCall: round3(replayIdb.calls / totalIdbCalls), rowsPerCall: round3(replayIdb.rows / totalIdbCalls) },
          conflict: { ...conflict, journalCallsPerCall: round3(conflictIdb.calls / totalIdbCalls), rowsPerCall: round3(conflictIdb.rows / totalIdbCalls) },
          inspectBackup: idbInspect,
          importBackup: idbImport,
        });
      } finally {
        idbProbe.restore();
        await idb.close();
        await deleteDb(dbName);
      }
    }
  }

  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const results = await runJournalBenchmarks();
  console.log("BENCH_RESULTS_JSON:" + JSON.stringify(results));
}
