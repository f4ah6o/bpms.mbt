import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

const REPO_ROOT = resolve(process.cwd());

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".wasm": "application/wasm",
};

const CRASH_HARNESS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>BPMS Round 3 Crash Recovery Harness</title>
  <script type="importmap">
  {
    "imports": {
      "@f12o/bpmn": "/node_modules/@f12o/bpmn/dist/bindings/js.mjs",
      "@f12o/bpmn/expressions": "/node_modules/@f12o/bpmn/dist/bindings/expressions.mjs"
    }
  }
  </script>
</head>
<body>
  <h1>BPMS Crash Recovery Harness</h1>
  <script type="module">
    import * as bpms from "/js/index.mjs";
    window.__bpms = bpms;
    window.__bpmsReady = true;
  </script>
</body>
</html>`;

const NESTED_PARALLEL_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpms="https://f4ah6o.github.io/bpms/ns"
                  id="Defs_NestedCrash">
  <bpmn:process id="nested_crash_proc" name="Nested Crash Process" isExecutable="true">
    <bpmn:startEvent id="start_1"/>
    <bpmn:parallelGateway id="outer_fork"/>
    <bpmn:parallelGateway id="inner_fork"/>
    <bpmn:userTask id="inner_a" name="Inner A">
      <bpmn:extensionElements><bpms:work candidateRole="library.upper" formRef="library.return@1"/></bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:userTask id="inner_b" name="Inner B">
      <bpmn:extensionElements><bpms:work candidateRole="library.lower" formRef="library.return@1"/></bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:parallelGateway id="inner_join"/>
    <bpmn:userTask id="outer_c" name="Outer C">
      <bpmn:extensionElements><bpms:work candidateRole="library.counter" formRef="library.return@1"/></bpmn:extensionElements>
    </bpmn:userTask>
    <bpmn:parallelGateway id="outer_join"/>
    <bpmn:endEvent id="end_1"/>
    <bpmn:sequenceFlow id="f1" sourceRef="start_1" targetRef="outer_fork"/>
    <bpmn:sequenceFlow id="f2" sourceRef="outer_fork" targetRef="inner_fork"/>
    <bpmn:sequenceFlow id="f3" sourceRef="outer_fork" targetRef="outer_c"/>
    <bpmn:sequenceFlow id="f4" sourceRef="inner_fork" targetRef="inner_a"/>
    <bpmn:sequenceFlow id="f5" sourceRef="inner_fork" targetRef="inner_b"/>
    <bpmn:sequenceFlow id="f6" sourceRef="inner_a" targetRef="inner_join"/>
    <bpmn:sequenceFlow id="f7" sourceRef="inner_b" targetRef="inner_join"/>
    <bpmn:sequenceFlow id="f8" sourceRef="inner_join" targetRef="outer_join"/>
    <bpmn:sequenceFlow id="f9" sourceRef="outer_c" targetRef="outer_join"/>
    <bpmn:sequenceFlow id="f10" sourceRef="outer_join" targetRef="end_1"/>
  </bpmn:process>
</bpmn:definitions>`;

function startHarnessServer(rootDir) {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      if (reqPath === "/crash-harness.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(CRASH_HARNESS_HTML);
        return;
      }
      const rel = reqPath.replace(/^\/+/, "");
      const filePath = resolve(rootDir, rel);
      if (!filePath.startsWith(rootDir) || !existsSync(filePath)) {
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
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}/crash-harness.html` });
    });
  });
}

/**
 * Spawns our own isolated Chromium child process bound to a dedicated temp userDataDir
 * so we hold the exact child PID and only ever SIGKILL our own spawned browser process.
 */
async function launchOwnedChromium(userDataDir, harnessUrl) {
  const executablePath = chromium.executablePath();
  const child = spawn(
    executablePath,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  const wsUrl = await new Promise((resolveWs, rejectWs) => {
    let stderrBuf = "";
    const timer = setTimeout(() => {
      rejectWs(new Error(`Timed out waiting for Chromium DevTools endpoint. stderr=${stderrBuf}`));
    }, 15_000);
    child.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString("utf8");
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderrBuf);
      if (m) {
        clearTimeout(timer);
        resolveWs(m[1]);
      }
    });
    child.once("exit", (code, signal) => {
      clearTimeout(timer);
      rejectWs(new Error(`Chromium exited prematurely (code=${code}, signal=${signal})`));
    });
  });

  const browser = await chromium.connectOverCDP(wsUrl);
  const context = browser.contexts()[0] ?? (await browser.newContext());
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(harnessUrl, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__bpmsReady === true);
  return { child, browser, page };
}

async function hardKillOwnedChromium(session) {
  const { child } = session;
  const exitPromise = new Promise((resolveExit) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolveExit();
      return;
    }
    child.once("exit", () => resolveExit());
  });
  process.kill(child.pid, "SIGKILL");
  await exitPromise;
}

async function runCrashRecoverySuite(harnessUrl) {
  const userDataDir = mkdtempSync(join(tmpdir(), "bpms-r3-sigkill-"));
  const dbName = `bpms_r3_sigkill_${Date.now()}`;
  const channelName = `ch_${dbName}`;
  let activeSession = null;

  try {
    // -------------------------------------------------------------------------
    // Sync Point 1: SIGKILL after IndexedDB commit completes and BEFORE response returns
    // -------------------------------------------------------------------------
    activeSession = await launchOwnedChromium(userDataDir, harnessUrl);
    let signalCommitDone;
    const commitDonePromise = new Promise((resolveCommit) => {
      signalCommitDone = resolveCommit;
    });
    await activeSession.page.exposeFunction("__notifyCommitted", (detail) => {
      signalCommitDone(detail);
    });

    const defId1 = await activeSession.page.evaluate(
      async ({ dbName, channelName }) => {
        window.__store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        window.__rt = new window.__bpms.BpmsRuntime({
          store: window.__store,
          clock: () => 1_900_000_000_000,
        });
        const dep = await window.__rt.deployDefinition({ xml: window.__bpms.LIBRARY_RETURN_XML });
        if (!dep.ok) throw new Error("deploy failed");
        // Arm post-commit / pre-response hook to freeze before returning response
        window.__store.onAfterCommit = async (info) => {
          await window.__notifyCommitted(info);
          await new Promise(() => {});
        };
        // Fire command without awaiting response (we will SIGKILL before response resolves)
        window.__rt.startInstance({
          definitionVersionId: dep.definition.definitionVersionId,
          instanceId: "case-sigkill-commit",
          commandId: "cmd-sigkill-start-1",
          actor: "patron-crash",
          variables: { bookTitle: "Crash Proof" },
        });
        return dep.definition.definitionVersionId;
      },
      { dbName, channelName },
    );

    const committedInfo = await commitDonePromise;
    assert.equal(committedInfo.commandId, "cmd-sigkill-start-1");
    await hardKillOwnedChromium(activeSession);
    activeSession = null;

    // Reopen same userDataDir and resend the exact same commandId -> must replay with zero duplicates
    activeSession = await launchOwnedChromium(userDataDir, harnessUrl);
    const replayCheck = await activeSession.page.evaluate(
      async ({ dbName, channelName, defId1 }) => {
        const store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        const rt = new window.__bpms.BpmsRuntime({ store, clock: () => 1_900_000_000_100 });
        const replay = await rt.startInstance({
          definitionVersionId: defId1,
          instanceId: "case-sigkill-commit",
          commandId: "cmd-sigkill-start-1",
          actor: "patron-crash",
          variables: { bookTitle: "Crash Proof" },
        });
        const journal = await store.getJournal("case-sigkill-commit");
        const inst = await store.getInstance("case-sigkill-commit");
        const timers = await store.listPendingTimers();
        await store.close();
        return {
          ok: replay.ok,
          replayed: replay.replayed,
          revision: inst.revision,
          journalRevisions: journal.map((j) => j.revision),
          openTasks: inst.work_items.filter((w) => w.status === "open").length,
          pendingTimers: timers.length,
        };
      },
      { dbName, channelName, defId1 },
    );
    assert.equal(replayCheck.ok, true);
    assert.equal(replayCheck.replayed, true, "Resent commandId after post-commit SIGKILL must replay");
    assert.equal(replayCheck.revision, 1);
    assert.deepEqual(replayCheck.journalRevisions, [1]);
    assert.equal(replayCheck.openTasks, 1);
    assert.equal(replayCheck.pendingTimers, 0);

    // -------------------------------------------------------------------------
    // Sync Point 2: SIGKILL immediately after nested inner AND-join commits
    // -------------------------------------------------------------------------
    let signalInnerJoin;
    const innerJoinPromise = new Promise((resolveJoin) => {
      signalInnerJoin = resolveJoin;
    });
    await activeSession.page.exposeFunction("__notifyInnerJoin", (detail) => {
      signalInnerJoin(detail);
    });

    await activeSession.page.evaluate(
      async ({ dbName, channelName, nestedXml }) => {
        const store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        const rt = new window.__bpms.BpmsRuntime({ store, clock: () => 1_900_000_001_000 });
        const dep = await rt.deployDefinition({ xml: nestedXml });
        if (!dep.ok) throw new Error("nested deploy failed: " + JSON.stringify(dep.diagnostics));
        const st = await rt.startInstance({
          definitionVersionId: dep.definition.definitionVersionId,
          instanceId: "case-sigkill-nested",
          commandId: "cmd-nested-start",
        });
        if (!st.ok) throw new Error("nested start failed");
        const innerA = st.instance.work_items.find((w) => w.node_id === "inner_a");
        const innerB = st.instance.work_items.find((w) => w.node_id === "inner_b");
        const rA = await rt.completeWorkItem({
          instanceId: "case-sigkill-nested",
          activationId: innerA.activation_id,
          actor: "u1",
          actorRole: "library.upper",
          commandId: "cmd-nested-a",
          input: { bookTitle: "Nested", conditionOk: true },
        });
        if (!rA.ok) throw new Error("inner_a failed");

        // Arm SIGKILL trigger on inner_b completion (which triggers inner_join)
        store.onAfterCommit = async (info) => {
          await window.__notifyInnerJoin(info);
          await new Promise(() => {});
        };
        rt.completeWorkItem({
          instanceId: "case-sigkill-nested",
          activationId: innerB.activation_id,
          actor: "u2",
          actorRole: "library.lower",
          commandId: "cmd-nested-b",
          input: { bookTitle: "Nested", conditionOk: true },
        });
      },
      { dbName, channelName, nestedXml: NESTED_PARALLEL_XML },
    );

    await innerJoinPromise;
    await hardKillOwnedChromium(activeSession);
    activeSession = null;

    // Reopen same userDataDir -> verify inner join token lineage survived, complete outer_c -> completed
    activeSession = await launchOwnedChromium(userDataDir, harnessUrl);
    const nestedAfterCrash = await activeSession.page.evaluate(
      async ({ dbName, channelName }) => {
        const store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        const rt = new window.__bpms.BpmsRuntime({ store, clock: () => 1_900_000_002_000 });
        const beforeOuter = await store.getInstance("case-sigkill-nested");
        const outerC = beforeOuter.work_items.find((w) => w.status === "open" && w.node_id === "outer_c");
        if (!outerC) throw new Error("outer_c work item missing after crash");
        const finished = await rt.completeWorkItem({
          instanceId: "case-sigkill-nested",
          activationId: outerC.activation_id,
          actor: "c1",
          actorRole: "library.counter",
          commandId: "cmd-nested-c",
          input: { bookTitle: "Nested", conditionOk: true },
        });
        const journal = await store.getJournal("case-sigkill-nested");
        await store.close();
        return {
          tokensBeforeOuter: beforeOuter.tokens,
          finishedOk: finished.ok,
          status: finished.instance?.status,
          journalRevisions: journal.map((j) => j.revision),
        };
      },
      { dbName, channelName },
    );
    assert.equal(nestedAfterCrash.finishedOk, true);
    assert.equal(nestedAfterCrash.status, "completed", "Nested parallel workflow must complete cleanly after inner-join SIGKILL");
    assert.deepEqual(nestedAfterCrash.journalRevisions, [1, 2, 3, 4]);

    // -------------------------------------------------------------------------
    // Sync Point 3: SIGKILL while pending timer is waiting in IndexedDB
    // -------------------------------------------------------------------------
    let signalTimerPersisted;
    const timerPersistedPromise = new Promise((resolveTimer) => {
      signalTimerPersisted = resolveTimer;
    });
    await activeSession.page.exposeFunction("__notifyTimerWait", (detail) => {
      signalTimerPersisted(detail);
    });

    await activeSession.page.evaluate(
      async ({ dbName, channelName }) => {
        const store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        const rt = new window.__bpms.BpmsRuntime({ store, clock: () => 1_900_000_010_000 });
        const dep = await rt.deployDefinition({ xml: window.__bpms.LIBRARY_BATCH_RESERVATION_XML });
        const s0 = await rt.startInstance({
          definitionVersionId: dep.definition.definitionVersionId,
          instanceId: "case-sigkill-timer",
          commandId: "cmd-tmr-start",
        });
        const s1 = await rt.completeWorkItem({
          instanceId: "case-sigkill-timer",
          activationId: s0.instance.work_items[0].activation_id,
          actor: "p1",
          actorRole: "patron",
          commandId: "cmd-tmr-submit",
          input: { patronCardNo: "M-1", bookTitle: "Timer Book", pickupBranch: "中央館" },
        });
        const s2 = await rt.completeWorkItem({
          instanceId: "case-sigkill-timer",
          activationId: s1.instance.work_items.find((w) => w.status === "open").activation_id,
          actor: "c1",
          actorRole: "library.counter",
          commandId: "cmd-tmr-review",
          input: { reviewDecision: "accept", revisionReason: "" },
        });
        const upper = s2.instance.work_items.find((w) => w.status === "open" && w.node_id === "reserveUpperVolume");
        const lower = s2.instance.work_items.find((w) => w.status === "open" && w.node_id === "reserveLowerVolume");
        await rt.completeWorkItem({
          instanceId: "case-sigkill-timer",
          activationId: upper.activation_id,
          actor: "u1",
          actorRole: "library.upper",
          commandId: "cmd-tmr-upper",
          input: { upperVolumeReady: true, upperShelfCode: "U1", upperNote: "" },
        });
        store.onAfterCommit = async (info) => {
          await window.__notifyTimerWait({
            timers: info.nextInstance.timers,
          });
          await new Promise(() => {});
        };
        rt.completeWorkItem({
          instanceId: "case-sigkill-timer",
          activationId: lower.activation_id,
          actor: "l1",
          actorRole: "library.lower",
          commandId: "cmd-tmr-lower",
          input: { lowerVolumeReady: true, lowerShelfCode: "L1", lowerNote: "" },
        });
      },
      { dbName, channelName },
    );

    const timerWaitInfo = await timerPersistedPromise;
    assert.equal(timerWaitInfo.timers.length, 1);
    const dueAtMs = timerWaitInfo.timers[0].due_at_ms;
    await hardKillOwnedChromium(activeSession);
    activeSession = null;

    // Reopen same userDataDir after due time -> timer fires exactly once
    activeSession = await launchOwnedChromium(userDataDir, harnessUrl);
    const timerAfterCrash = await activeSession.page.evaluate(
      async ({ dbName, channelName, afterDueMs }) => {
        const store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        const rt = new window.__bpms.BpmsRuntime({ store, clock: () => afterDueMs });
        const tick1 = await rt.tickDueTimers();
        const tick2 = await rt.tickDueTimers();
        const inst = await store.getInstance("case-sigkill-timer");
        const journal = await store.getJournal("case-sigkill-timer");
        const pendingTimers = await store.listPendingTimers();
        await store.close();
        return {
          fired1: tick1.fired.length,
          fired2: tick2.fired.length,
          openNodes: inst.work_items.filter((w) => w.status === "open").map((w) => w.node_id),
          pendingTimers: pendingTimers.length,
          journalRevisions: journal.map((j) => j.revision),
        };
      },
      { dbName, channelName, afterDueMs: dueAtMs + 1_000 },
    );

    assert.equal(timerAfterCrash.fired1, 1, "Pending timer must fire once after SIGKILL restart");
    assert.equal(timerAfterCrash.fired2, 0, "Timer must not fire a second time");
    assert.deepEqual(timerAfterCrash.openNodes, ["notifyReady"]);
    assert.equal(timerAfterCrash.pendingTimers, 0);
    assert.deepEqual(
      timerAfterCrash.journalRevisions,
      Array.from({ length: timerAfterCrash.journalRevisions.length }, (_, i) => i + 1),
    );

    await activeSession.browser.close().catch(() => {});
    await hardKillOwnedChromium(activeSession);
    activeSession = null;

    console.log(
      "Round 3 Hard SIGKILL Crash Recovery E2E passed (1: post-commit/pre-response replay, 2: nested inner-join frame_stack lineage, 3: pending timer single-fire).",
    );
  } finally {
    if (activeSession) {
      await hardKillOwnedChromium(activeSession).catch(() => {});
    }
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

async function main() {
  const srv = await startHarnessServer(REPO_ROOT);
  try {
    await runCrashRecoverySuite(srv.url);
  } finally {
    srv.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
