import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

const REPO_ROOT = resolve(process.cwd());
const DIST_DIR = resolve(REPO_ROOT, "site/dist");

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

const RACE_HARNESS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>BPMS P2-C Multi-Tab Race Harness</title>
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
  <h1>BPMS Multi-Tab Race Harness</h1>
  <script type="module">
    import * as bpms from "/js/index.mjs";
    window.__bpms = bpms;
    window.__bpmsReady = true;
  </script>
</body>
</html>`;

function startStaticServer(rootDir, { enableRaceHarness = false } = {}) {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      if (enableRaceHarness && reqPath === "/race-harness.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(RACE_HARNESS_HTML);
        return;
      }
      const rel = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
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
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function runPersistentProfileRestartTest(siteUrl) {
  const userDataDir = mkdtempSync(join(tmpdir(), "bpms-p2c-persistent-"));
  const errors = [];

  async function openFreshBrowserSession() {
    const context = await chromium.launchPersistentContext(userDataDir, { headless: true });
    const page = context.pages()[0] ?? (await context.newPage());
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });
    await page.goto(siteUrl, { waitUntil: "networkidle" });
    await page.waitForSelector('#deployedList [data-action="start-instance"]');
    return { context, page };
  }

  try {
    // Session 1: Start library-batch-reservation -> submit -> accept -> complete upper branch only
    const s1 = await openFreshBrowserSession();
    await s1.page.click('#deployedList [data-action="start-instance"]');
    await s1.page.waitForSelector(".work-form");
    await s1.page.click('.work-form button[type="submit"]');
    await s1.page.locator(".work-form").waitFor({ state: "detached" });

    await s1.page.selectOption("#roleSelect", "library.counter");
    await s1.page.waitForSelector('.work-form[data-form-ref="library.review@1"]');
    await s1.page.click('.work-form button[type="submit"]');
    await s1.page.locator(".work-form").waitFor({ state: "detached" });

    await s1.page.selectOption("#roleSelect", "library.upper");
    await s1.page.waitForSelector('.work-form[data-form-ref="library.upper@1"]');
    await s1.page.click('.work-form button[type="submit"]');
    await s1.page.locator(".work-form").waitFor({ state: "detached" });

    // Full browser process close while waiting at parallel join
    await s1.context.close();

    // Session 2: Relaunch browser with same profile -> complete lower branch -> parallel join creates PT10S timer
    const s2 = await openFreshBrowserSession();
    await s2.page.click('[data-tab="inbox"]');
    await s2.page.selectOption("#roleSelect", "library.lower");
    await s2.page.waitForSelector('.work-form[data-form-ref="library.lower@1"]');
    const joinTimeMs = Date.now();
    await s2.page.click('.work-form button[type="submit"]');
    await s2.page.locator(".work-form").waitFor({ state: "detached" });

    // Full browser close immediately while PT10S timer is pending
    await s2.context.close();

    // Session 3: Relaunch after ~2s -> verify PT10S timer is still pending (not prematurely fired)
    await new Promise((r) => setTimeout(r, 2_000));
    const s3 = await openFreshBrowserSession();
    await s3.page.click('[data-tab="instances"]');
    await s3.page.waitForSelector("#instanceDetail table");
    const detailWhileWaiting = await s3.page.locator("#instanceDetail").textContent();
    assert.ok(detailWhileWaiting.includes("pending"), "Expected PT10S timer to remain pending across browser restart");

    // Full browser close and wait until timer is overdue (> 11.5s from join)
    await s3.context.close();
    const waitMs = Math.max(1_000, 11_500 - (Date.now() - joinTimeMs));
    await new Promise((r) => setTimeout(r, waitMs));

    // Session 4: Relaunch browser after timer is overdue -> verify overdue timer fires on reopen
    const s4 = await openFreshBrowserSession();
    await s4.page.click('[data-tab="inbox"]');
    await s4.page.selectOption("#roleSelect", "library.counter");
    await s4.page.waitForSelector('.work-form[data-form-ref="library.notify@1"]', { timeout: 10_000 });

    // Complete notifyReady -> checkoutBooks -> completed
    await s4.page.click('.work-form button[type="submit"]');
    await s4.page.waitForSelector('.work-form[data-form-ref="library.checkout@1"]');
    await s4.page.click('.work-form button[type="submit"]');
    await s4.page.locator(".work-form").waitFor({ state: "detached" });

    await s4.page.click('[data-tab="instances"]');
    await s4.page.waitForFunction(() =>
      (document.querySelector("#instanceDetail")?.textContent || "").includes("completed"),
    );

    // Full browser close after completion
    await s4.context.close();

    // Session 5: Relaunch browser -> verify completed state preserved with zero pending timers/tasks
    const s5 = await openFreshBrowserSession();
    await s5.page.click('[data-tab="instances"]');
    await s5.page.waitForFunction(() =>
      (document.querySelector("#instanceDetail")?.textContent || "").includes("completed"),
    );
    const completedText = await s5.page.locator("#instanceDetail").textContent();
    assert.ok(completedText.includes("completed"), "Expected completed instance state preserved after restart");
    assert.ok(!completedText.includes("pending"), "Expected zero pending timers after completion and restart");

    // Round 7 UI verification: open restore preview modal with a corrupted receipt backup containing
    // HTML metacharacters in commandId -> verify escaped receiptDiagnostics, disabled confirm, zero duplicates
    const corruptUiBackup = {
      format: "bpms.mbt/backup@1",
      exportedAtMs: Date.now(),
      definitions: [],
      instances: [
        {
          instance_id: "inst-ui-r7",
          definition_version_id: "proc@v1-00000000",
          revision: 1,
          status: "running",
          work_items: [],
          timers: [],
        },
      ],
      receipts: [
        {
          instanceId: "inst-ui-r7",
          commandId: "cmd-<img src=x onerror=alert(1)>",
          payloadHash: "sha256-v1:0000000000000000000000000000000000000000000000000000000000000000",
          state: "completed",
          response: {
            instance: {
              instance_id: "inst-ui-r7",
              definition_version_id: "proc@v1-00000000",
              revision: 99,
            },
          },
        },
      ],
      journal: [],
    };
    await s5.page.setInputFiles("#importFile", {
      name: "corrupt-r7.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(corruptUiBackup), "utf8"),
    });
    await s5.page.waitForSelector("#restoreModal:not([hidden])");
    const uiPreviewCheck = await s5.page.evaluate(() => {
      const body = document.getElementById("restorePreviewBody");
      const confirmBtn = document.getElementById("btnConfirmRestore");
      const items = Array.from(body.querySelectorAll("li"));
      return {
        confirmDisabled: Boolean(confirmBtn?.disabled),
        itemCount: items.length,
        text: body.textContent || "",
        imgCount: body.querySelectorAll("img").length,
      };
    });
    assert.equal(uiPreviewCheck.confirmDisabled, true, "Corrupted receipt backup must disable restore confirm button");
    assert.equal(uiPreviewCheck.itemCount, 1, "receiptDiagnostics must not duplicate into otherErrors");
    assert.equal(uiPreviewCheck.imgCount, 0, "HTML metacharacters in commandId must be escaped in restore modal");
    assert.ok(uiPreviewCheck.text.includes("response.instance.revision"));
    assert.ok(uiPreviewCheck.text.includes("receipt-response-revision-future"));
    await s5.page.click("#btnCancelRestore");
    await s5.context.close();

    assert.deepEqual(errors, [], `Expected zero browser errors in persistent restart E2E, got: ${errors.join("; ")}`);
    console.log("P2-C Persistent Chromium Profile Restart E2E passed (parallel join -> timer wait -> overdue reopen -> completed).");
  } finally {
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

async function runMultiTabRaceTest(repoUrl) {
  const userDataDir = mkdtempSync(join(tmpdir(), "bpms-p2c-multitab-"));
  const harnessUrl = `${repoUrl}race-harness.html`;
  const dbName = `bpms_p2c_race_${Date.now()}`;
  const channelName = `ch_${dbName}`;
  const errors = [];

  try {
    const context = await chromium.launchPersistentContext(userDataDir, { headless: true });
    const tabA = context.pages()[0] ?? (await context.newPage());
    const tabB = await context.newPage();

    for (const [label, page] of [
      ["tabA", tabA],
      ["tabB", tabB],
    ]) {
      page.on("pageerror", (e) => errors.push(`${label} pageerror: ${e.message}`));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`${label} console.error: ${msg.text()}`);
      });
      await page.goto(harnessUrl, { waitUntil: "networkidle" });
      await page.waitForFunction(() => window.__bpmsReady === true);
    }

    // Initialize separate IndexedDbBpmsStore + BpmsRuntime instances in both tabs pointing to the same IndexedDB
    const initArgs = { dbName, channelName, initialNow: 1_900_000_000_000 };
    await Promise.all([
      tabA.evaluate(({ dbName, channelName, initialNow }) => {
        window.__clockMs = initialNow;
        window.__store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        window.__rt = new window.__bpms.BpmsRuntime({ store: window.__store, clock: () => window.__clockMs });
      }, initArgs),
      tabB.evaluate(({ dbName, channelName, initialNow }) => {
        window.__clockMs = initialNow;
        window.__store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        window.__rt = new window.__bpms.BpmsRuntime({ store: window.__store, clock: () => window.__clockMs });
      }, initArgs),
    ]);

    // Race 0: Two tabs concurrently deploy the exact same XML with different labels -> distinct versions, zero overwrites
    const [depTabA, depTabB] = await Promise.all([
      tabA.evaluate(() =>
        window.__rt.deployDefinition({ xml: window.__bpms.LIBRARY_RETURN_XML, label: "Tab A Deploy" }),
      ),
      tabB.evaluate(() =>
        window.__rt.deployDefinition({ xml: window.__bpms.LIBRARY_RETURN_XML, label: "Tab B Deploy" }),
      ),
    ]);
    assert.equal(depTabA.ok, true, "Tab A concurrent deploy should succeed");
    assert.equal(depTabB.ok, true, "Tab B concurrent deploy should succeed");
    assert.notEqual(
      depTabA.definition.definitionVersionId,
      depTabB.definition.definitionVersionId,
      "2-tab concurrent deploys must receive distinct definitionVersionIds",
    );
    assert.deepEqual(
      [depTabA.definition.version, depTabB.definition.version].sort((a, b) => a - b),
      [1, 2],
    );
    const verifiedDeploys = await tabA.evaluate(
      async ({ idA, idB }) => ({
        a: await window.__store.getDefinition(idA),
        b: await window.__store.getDefinition(idB),
      }),
      { idA: depTabA.definition.definitionVersionId, idB: depTabB.definition.definitionVersionId },
    );
    assert.equal(verifiedDeploys.a?.name, "Tab A Deploy");
    assert.equal(verifiedDeploys.b?.name, "Tab B Deploy");

    // Deploy & start instance in Tab A
    const started = await tabA.evaluate(async () => {
      const dep = await window.__rt.deployDefinition({ xml: window.__bpms.LIBRARY_BATCH_RESERVATION_XML });
      if (!dep.ok) throw new Error("Deploy failed");
      const st = await window.__rt.startInstance({
        definitionVersionId: dep.definition.definitionVersionId,
        instanceId: "case-multitab-1",
        commandId: "cmd-mt-start",
        actor: "patron-1",
      });
      if (!st.ok) throw new Error("Start failed");
      return {
        revision: st.instance.revision,
        submitActId: st.instance.work_items.find((w) => w.status === "open").activation_id,
      };
    });

    // Race 1: Two tabs concurrently claim the exact same work item at the same revision -> exactly 1 winner
    const [claimA, claimB] = await Promise.all([
      tabA.evaluate(
        ({ actId, rev }) =>
          window.__rt.claimWorkItem({
            instanceId: "case-multitab-1",
            activationId: actId,
            actor: "patron-tab-a",
            actorRole: "patron",
            commandId: "cmd-mt-claim-a",
            expectedRevision: rev,
          }),
        { actId: started.submitActId, rev: started.revision },
      ),
      tabB.evaluate(
        ({ actId, rev }) =>
          window.__rt.claimWorkItem({
            instanceId: "case-multitab-1",
            activationId: actId,
            actor: "patron-tab-b",
            actorRole: "patron",
            commandId: "cmd-mt-claim-b",
            expectedRevision: rev,
          }),
        { actId: started.submitActId, rev: started.revision },
      ),
    ]);
    assert.equal(
      [claimA.ok, claimB.ok].filter(Boolean).length,
      1,
      `Expected exactly 1 claim winner across 2 tabs, got A=${claimA.ok} (${claimA.error_code}), B=${claimB.ok} (${claimB.error_code})`,
    );
    const claimWinner = claimA.ok ? "patron-tab-a" : "patron-tab-b";

    // Advance to parallel fork (upper + lower)
    const parallelItems = await tabA.evaluate(
      async ({ actId, actor }) => {
        const s1 = await window.__rt.completeWorkItem({
          instanceId: "case-multitab-1",
          activationId: actId,
          actor,
          actorRole: "patron",
          input: { patronCardNo: "M-99", bookTitle: "2-Tab Race", pickupBranch: "中央館" },
          commandId: "cmd-mt-submit",
        });
        if (!s1.ok) throw new Error(`submit failed: ${s1.error_code}`);
        const revItem = s1.instance.work_items.find((w) => w.status === "open");
        const s2 = await window.__rt.completeWorkItem({
          instanceId: "case-multitab-1",
          activationId: revItem.activation_id,
          actor: "counter-1",
          actorRole: "library.counter",
          input: { reviewDecision: "accept", revisionReason: "" },
          commandId: "cmd-mt-review",
        });
        if (!s2.ok) throw new Error(`review failed: ${s2.error_code}`);
        return {
          upperActId: s2.instance.work_items.find((w) => w.status === "open" && w.node_id === "reserveUpperVolume").activation_id,
          lowerActId: s2.instance.work_items.find((w) => w.status === "open" && w.node_id === "reserveLowerVolume").activation_id,
        };
      },
      { actId: started.submitActId, actor: claimWinner },
    );

    // Race 2: Two tabs simultaneously complete parallel sibling branches (upper in Tab A, lower in Tab B)
    const [parA, parB] = await Promise.all([
      tabA.evaluate(
        (actId) =>
          window.__rt.completeWorkItem({
            instanceId: "case-multitab-1",
            activationId: actId,
            actor: "upper-tab-a",
            actorRole: "library.upper",
            input: { upperVolumeReady: true, upperShelfCode: "U-A", upperNote: "" },
            commandId: "cmd-mt-upper",
          }),
        parallelItems.upperActId,
      ),
      tabB.evaluate(
        (actId) =>
          window.__rt.completeWorkItem({
            instanceId: "case-multitab-1",
            activationId: actId,
            actor: "lower-tab-b",
            actorRole: "library.lower",
            input: { lowerVolumeReady: true, lowerShelfCode: "L-B", lowerNote: "" },
            commandId: "cmd-mt-lower",
          }),
        parallelItems.lowerActId,
      ),
    ]);
    assert.equal(parA.ok, true, `Expected upper parallel branch completion to succeed, got ${parA.error_code}`);
    assert.equal(parB.ok, true, `Expected lower parallel branch completion to succeed, got ${parB.error_code}`);

    const afterJoin = await tabA.evaluate(async () => {
      const timers = await window.__store.listPendingTimers();
      const inst = await window.__store.getInstance("case-multitab-1");
      return { timers, revision: inst.revision };
    });
    assert.equal(afterJoin.timers.length, 1, "Expected exactly 1 pending timer after concurrent parallel join");

    // Race 3: Two tabs simultaneously fire the same overdue timer -> fires exactly once
    const fireTimeMs = afterJoin.timers[0].due_at_ms + 500;
    const [tickA, tickB] = await Promise.all([
      tabA.evaluate((t) => {
        window.__clockMs = t;
        return window.__rt.tickDueTimers();
      }, fireTimeMs),
      tabB.evaluate((t) => {
        window.__clockMs = t;
        return window.__rt.tickDueTimers();
      }, fireTimeMs),
    ]);
    assert.equal(
      tickA.fired.length + tickB.fired.length,
      1,
      `Expected timer to fire exactly once across 2 tabs, got A=${tickA.fired.length}, B=${tickB.fired.length}`,
    );

    // Race 4 (Round 4): 2 tabs concurrently submit colliding receipt pairs ("a::b","c") vs ("a","b::c")
    // and verify post-restore replay + definitionVersionSeq preservation in a fresh IndexedDB
    const r4BrowserCheck = await (async () => {
      const keepDefId =
        depTabA.definition.version < depTabB.definition.version
          ? depTabA.definition.definitionVersionId
          : depTabB.definition.definitionVersionId;
      const delDefId =
        depTabA.definition.version > depTabB.definition.version
          ? depTabA.definition.definitionVersionId
          : depTabB.definition.definitionVersionId;
      assert.notEqual(keepDefId, delDefId);

      const [colA, colB] = await Promise.all([
        tabA.evaluate(
          ({ defId }) =>
            window.__rt.startInstance({
              definitionVersionId: defId,
              instanceId: "a::b",
              commandId: "c",
              actor: "tab-a",
              variables: { side: "A" },
            }),
          { defId: keepDefId },
        ),
        tabB.evaluate(
          ({ defId }) =>
            window.__rt.startInstance({
              definitionVersionId: defId,
              instanceId: "a",
              commandId: "b::c",
              actor: "tab-b",
              variables: { side: "B" },
            }),
          { defId: keepDefId },
        ),
      ]);
      assert.equal(colA.ok, true, "Tab A colliding pair ('a::b','c') should succeed");
      assert.equal(colA.replayed, false);
      assert.equal(colB.ok, true, "Tab B colliding pair ('a','b::c') should succeed");
      assert.equal(colB.replayed, false);

      // Delete latest LIBRARY_RETURN_XML (v2), export backup, restore into a brand-new IndexedDB
      return tabA.evaluate(
        async ({ delDefId, keepDefId, restoreDbName }) => {
          await window.__store.deleteDefinition(delDefId);
          const backup = await window.__store.exportBackup();
          const freshStore = new window.__bpms.IndexedDbBpmsStore({
            dbName: restoreDbName,
            channelName: `ch_${restoreDbName}`,
          });
          await freshStore.importBackup(backup);
          const freshRt = new window.__bpms.BpmsRuntime({
            store: freshStore,
            clock: () => 1_900_000_050_000,
          });
          const nextDep = await freshRt.deployDefinition({
            xml: window.__bpms.LIBRARY_RETURN_XML,
            label: "Post-Restore v3",
          });
          const replayA = await freshRt.startInstance({
            definitionVersionId: keepDefId,
            instanceId: "a::b",
            commandId: "c",
            actor: "tab-a",
            variables: { side: "A" },
          });
          const replayB = await freshRt.startInstance({
            definitionVersionId: keepDefId,
            instanceId: "a",
            commandId: "b::c",
            actor: "tab-b",
            variables: { side: "B" },
          });
          await freshStore.close();
          return {
            nextVersion: nextDep.definition?.version,
            nextDefId: nextDep.definition?.definitionVersionId,
            replayA: { ok: replayA.ok, replayed: replayA.replayed, id: replayA.instance?.instance_id },
            replayB: { ok: replayB.ok, replayed: replayB.replayed, id: replayB.instance?.instance_id },
          };
        },
        {
          delDefId,
          keepDefId,
          restoreDbName: `${dbName}_restored`,
        },
      );
    })();
    assert.equal(r4BrowserCheck.nextVersion, 3, `Expected post-restore browser deploy to allocate v3, got ${r4BrowserCheck.nextVersion}`);
    assert.equal(r4BrowserCheck.replayA.ok, true);
    assert.equal(r4BrowserCheck.replayA.replayed, true);
    assert.equal(r4BrowserCheck.replayA.id, "a::b");
    assert.equal(r4BrowserCheck.replayB.ok, true);
    assert.equal(r4BrowserCheck.replayB.replayed, true);
    assert.equal(r4BrowserCheck.replayB.id, "a");

    // Race 5 (Round 5): Real-browser IndexedDB verification of tampered IR rejection
    // and cross-DB same-(processId, version) coexistence with full-ID execution & monotonic v2 deploy
    const r5BrowserCheck = await tabA.evaluate(
      async ({ baseDbName }) => {
        const db1 = new window.__bpms.IndexedDbBpmsStore({
          dbName: `${baseDbName}_r5_a`,
          channelName: `ch_${baseDbName}_r5_a`,
        });
        const db2 = new window.__bpms.IndexedDbBpmsStore({
          dbName: `${baseDbName}_r5_b`,
          channelName: `ch_${baseDbName}_r5_b`,
        });
        try {
          const rt1 = new window.__bpms.BpmsRuntime({ store: db1, clock: () => 1_900_000_100_000 });
          const rt2 = new window.__bpms.BpmsRuntime({ store: db2, clock: () => 1_900_000_100_500 });
          const altXml = window.__bpms.LIBRARY_RETURN_XML.replace("返却確認", "返却確認（別DBブラウザ版）");
          const dep1 = await rt1.deployDefinition({ xml: window.__bpms.LIBRARY_RETURN_XML, label: "Browser DB1 v1" });
          const dep2 = await rt2.deployDefinition({ xml: altXml, label: "Browser DB2 v1" });

          const backup1 = await db1.exportBackup();
          const tampered = structuredClone(backup1);
          tampered.definitions[0].ir.process_id = "tampered_browser_proc";

          const tamperedInspect = await db2.inspectBackup(tampered);
          let tamperedRejectedCode = null;
          try {
            await db2.importBackup(tampered);
          } catch (err) {
            tamperedRejectedCode = err?.code ?? "unknown";
          }
          const defsAfterTampered = await db2.listDefinitions();

          const preview = await db2.inspectBackup(backup1);
          await db2.importBackup(backup1);
          const defsAfter = await db2.listDefinitions();
          const run1 = await rt2.startInstance({
            definitionVersionId: dep1.definition.definitionVersionId,
            instanceId: "inst-r5-browser-1",
            commandId: "cmd-r5-browser-1",
          });
          const run2 = await rt2.startInstance({
            definitionVersionId: dep2.definition.definitionVersionId,
            instanceId: "inst-r5-browser-2",
            commandId: "cmd-r5-browser-2",
          });
          const nextDep = await rt2.deployDefinition({
            xml: window.__bpms.LIBRARY_RETURN_XML,
            label: "Browser Post-Coexist v2",
          });

          return {
            tamperedOk: tamperedInspect.ok,
            tamperedDiagCodes: (tamperedInspect.definitionDiagnostics ?? []).map((d) => d.code),
            tamperedRejectedCode,
            defsAfterTamperedCount: defsAfterTampered.length,
            defsAfterTamperedOnlyId: defsAfterTampered[0]?.definitionVersionId ?? null,
            previewOk: preview.ok,
            collisionCount: (preview.versionCollisions ?? []).length,
            defsCount: defsAfter.length,
            run1Ok: run1.ok,
            run1DefId: run1.instance?.definition_version_id,
            run2Ok: run2.ok,
            run2DefId: run2.instance?.definition_version_id,
            expectedDef1Id: dep1.definition.definitionVersionId,
            expectedDef2Id: dep2.definition.definitionVersionId,
            nextVersion: nextDep.definition?.version,
          };
        } finally {
          await db1.close();
          await db2.close();
          try {
            indexedDB.deleteDatabase(`${baseDbName}_r5_a`);
            indexedDB.deleteDatabase(`${baseDbName}_r5_b`);
          } catch {
            // Ignore cleanup errors
          }
        }
      },
      { baseDbName: dbName },
    );
    assert.equal(r5BrowserCheck.tamperedOk, false, "Browser IndexedDB must reject tampered IR in inspectBackup");
    assert.ok(
      r5BrowserCheck.tamperedDiagCodes.includes("ir-process-id-mismatch"),
      `Expected ir-process-id-mismatch diagnostic in browser, got ${JSON.stringify(r5BrowserCheck.tamperedDiagCodes)}`,
    );
    assert.equal(r5BrowserCheck.tamperedRejectedCode, "invalid-backup");
    assert.equal(r5BrowserCheck.defsAfterTamperedCount, 1);
    assert.equal(r5BrowserCheck.defsAfterTamperedOnlyId, r5BrowserCheck.expectedDef2Id);
    assert.equal(r5BrowserCheck.previewOk, true);
    assert.equal(r5BrowserCheck.collisionCount, 1);
    assert.equal(r5BrowserCheck.defsCount, 2);
    assert.equal(r5BrowserCheck.run1Ok, true);
    assert.equal(r5BrowserCheck.run1DefId, r5BrowserCheck.expectedDef1Id);
    assert.equal(r5BrowserCheck.run2Ok, true);
    assert.equal(r5BrowserCheck.run2DefId, r5BrowserCheck.expectedDef2Id);
    assert.equal(r5BrowserCheck.nextVersion, 2);

    // Race 6 (Round 6): Real-browser IndexedDB verification of orphan child-record backup rejection,
    // pre-existing orphan receipt conflict refusal, and legitimate post-restore replay
    const r6BrowserCheck = await tabA.evaluate(
      async ({ baseDbName }) => {
        const srcDb = new window.__bpms.IndexedDbBpmsStore({
          dbName: `${baseDbName}_r6_src`,
          channelName: `ch_${baseDbName}_r6_src`,
        });
        const dstDb = new window.__bpms.IndexedDbBpmsStore({
          dbName: `${baseDbName}_r6_dst`,
          channelName: `ch_${baseDbName}_r6_dst`,
        });
        try {
          const srcRt = new window.__bpms.BpmsRuntime({ store: srcDb, clock: () => 1_950_000_000_000 });
          const dep = await srcRt.deployDefinition({ xml: window.__bpms.LIBRARY_RETURN_XML, label: "Browser R6 Return" });
          const started = await srcRt.startInstance({
            definitionVersionId: dep.definition.definitionVersionId,
            instanceId: "inst-r6-browser-1",
            commandId: "cmd-r6-browser-1",
            actor: "patron-r6",
          });
          const fullBackup = await srcDb.exportBackup();
          const orphanBackup = structuredClone(fullBackup);
          orphanBackup.instances = [];

          const orphanInspect = await dstDb.inspectBackup(orphanBackup);
          let orphanImportErrCode = null;
          try {
            await dstDb.importBackup(orphanBackup);
          } catch (err) {
            orphanImportErrCode = err?.code ?? "unknown";
          }
          const instCountAfterOrphan = (await dstDb.listInstances()).length;
          const defCountAfterOrphan = (await dstDb.listDefinitions()).length;

          // Restore full valid backup -> legitimate replay must succeed
          await dstDb.importBackup(fullBackup);
          const dstRt = new window.__bpms.BpmsRuntime({ store: dstDb, clock: () => 1_950_000_005_000 });
          const legitReplay = await dstRt.startInstance({
            definitionVersionId: dep.definition.definitionVersionId,
            instanceId: "inst-r6-browser-1",
            commandId: "cmd-r6-browser-1",
            actor: "patron-r6",
          });

          // Inject a pre-existing orphan receipt directly into dstDb -> must return orphan-receipt-conflict
          const orphanCmdPayload = {
            op: "start",
            definitionVersionId: dep.definition.definitionVersionId,
            instanceId: "inst-r6-preexisting-orphan",
            actor: "patron-r6",
            variables: {},
          };
          const orphanHash = await window.__bpms.hashCommandPayload(orphanCmdPayload);
          const orphanKey = window.__bpms.makeReceiptKey("inst-r6-preexisting-orphan", "cmd-r6-preexisting-orphan");
          const rawDb = await dstDb.open();
          const tx = rawDb.transaction(["receipts"], "readwrite");
          tx.objectStore("receipts").put({
            key: orphanKey,
            instanceId: "inst-r6-preexisting-orphan",
            commandId: "cmd-r6-preexisting-orphan",
            payloadHash: orphanHash,
            hashVersion: "sha256-v1",
            state: "completed",
            response: { instance: { instance_id: "inst-r6-preexisting-orphan", revision: 1 }, transitions: [] },
          });
          await new Promise((res, rej) => {
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
          });

          const orphanReplayRes = await dstRt.startInstance({
            definitionVersionId: dep.definition.definitionVersionId,
            instanceId: "inst-r6-preexisting-orphan",
            commandId: "cmd-r6-preexisting-orphan",
            actor: "patron-r6",
            variables: {},
          });
          const orphanInstAfter = await dstDb.getInstance("inst-r6-preexisting-orphan");
          const orphanReceiptStillPresent = Boolean(
            await dstDb.getReceipt("inst-r6-preexisting-orphan", "cmd-r6-preexisting-orphan"),
          );

          return {
            startedOk: started.ok,
            orphanInspectOk: orphanInspect.ok,
            orphanMissingCodes: (orphanInspect.missingReferences ?? []).map((m) => m.code),
            orphanImportErrCode,
            instCountAfterOrphan,
            defCountAfterOrphan,
            legitReplayOk: legitReplay.ok,
            legitReplayFlag: legitReplay.replayed,
            orphanReplayOk: orphanReplayRes.ok,
            orphanReplayCode: orphanReplayRes.error_code ?? null,
            orphanInstAfter,
            orphanReceiptStillPresent,
          };
        } finally {
          await srcDb.close();
          await dstDb.close();
          try {
            indexedDB.deleteDatabase(`${baseDbName}_r6_src`);
            indexedDB.deleteDatabase(`${baseDbName}_r6_dst`);
          } catch {
            // Ignore cleanup errors
          }
        }
      },
      { baseDbName: dbName },
    );
    assert.equal(r6BrowserCheck.startedOk, true);
    assert.equal(r6BrowserCheck.orphanInspectOk, false, "Browser IndexedDB must reject orphan-receipt backup");
    assert.ok(r6BrowserCheck.orphanMissingCodes.includes("missing-parent-instance"));
    assert.equal(r6BrowserCheck.orphanImportErrCode, "invalid-backup");
    assert.equal(r6BrowserCheck.instCountAfterOrphan, 0);
    assert.equal(r6BrowserCheck.defCountAfterOrphan, 0);
    assert.equal(r6BrowserCheck.legitReplayOk, true);
    assert.equal(r6BrowserCheck.legitReplayFlag, true);
    assert.equal(r6BrowserCheck.orphanReplayOk, false, "Pre-existing orphan receipt must never replay as ok:true");
    assert.equal(r6BrowserCheck.orphanReplayCode, "orphan-receipt-conflict");
    assert.equal(r6BrowserCheck.orphanInstAfter, null);
    assert.equal(r6BrowserCheck.orphanReceiptStillPresent, true);

    // Race 7 (Round 7): Real-browser IndexedDB verification of saved receipt response integrity:
    // corrupted backup rejection (other instance_id / future revision / journal mismatch),
    // pre-existing inconsistent DB replay refusal, and 2-tab concurrent restore + historical replay
    const r7BrowserCheck = await tabA.evaluate(
      async ({ baseDbName }) => {
        const srcDb = new window.__bpms.IndexedDbBpmsStore({
          dbName: `${baseDbName}_r7_src`,
          channelName: `ch_${baseDbName}_r7_src`,
        });
        const dstDb = new window.__bpms.IndexedDbBpmsStore({
          dbName: `${baseDbName}_r7_dst`,
          channelName: `ch_${baseDbName}_r7_dst`,
        });
        try {
          const srcRt = new window.__bpms.BpmsRuntime({ store: srcDb, clock: () => 1_960_000_000_000 });
          const dep = await srcRt.deployDefinition({ xml: window.__bpms.LIBRARY_RETURN_XML, label: "Browser R7 Return" });
          const started = await srcRt.startInstance({
            definitionVersionId: dep.definition.definitionVersionId,
            instanceId: "inst-r7-browser",
            commandId: "cmd-r7-start",
            actor: "patron-r7",
          });
          const actId = started.instance.work_items.find((w) => w.status === "open").activation_id;
          await srcRt.completeWorkItem({
            instanceId: "inst-r7-browser",
            activationId: actId,
            actor: "counter-r7",
            actorRole: "library.counter",
            input: { returnChecked: true, returnNote: "done" },
            commandId: "cmd-r7-complete",
          });
          const fullBackup = await srcDb.exportBackup();

          const otherBackup = structuredClone(fullBackup);
          otherBackup.receipts.find((r) => r.commandId === "cmd-r7-start").response.instance.instance_id = "inst-other";
          const otherInspect = await dstDb.inspectBackup(otherBackup);

          const futureBackup = structuredClone(fullBackup);
          futureBackup.receipts.find((r) => r.commandId === "cmd-r7-start").response.instance.revision = 99;
          const futureInspect = await dstDb.inspectBackup(futureBackup);

          let futureImportErrCode = null;
          try {
            await dstDb.importBackup(futureBackup);
          } catch (err) {
            futureImportErrCode = err?.code ?? "unknown";
          }
          const instCountAfterReject = (await dstDb.listInstances()).length;

          // Restore valid backup, then verify historical start replay returns rev 1 while instance stays rev 2
          await dstDb.importBackup(fullBackup);
          const dstRt = new window.__bpms.BpmsRuntime({ store: dstDb, clock: () => 1_960_000_005_000 });
          const histReplay = await dstRt.startInstance({
            definitionVersionId: dep.definition.definitionVersionId,
            instanceId: "inst-r7-browser",
            commandId: "cmd-r7-start",
            actor: "patron-r7",
          });
          const instAfterHist = await dstDb.getInstance("inst-r7-browser");

          // Corrupt pre-existing receipt directly in IndexedDB -> must return receipt-response-conflict
          const rawDb = await dstDb.open();
          const savedStart = await dstDb.getReceipt("inst-r7-browser", "cmd-r7-start");
          savedStart.response.instance.revision = 2; // <= parent rev 2, but disagrees with journal rev 1
          const tx = rawDb.transaction(["receipts"], "readwrite");
          tx.objectStore("receipts").put(savedStart);
          await new Promise((res, rej) => {
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
          });

          const corruptReplay = await dstRt.startInstance({
            definitionVersionId: dep.definition.definitionVersionId,
            instanceId: "inst-r7-browser",
            commandId: "cmd-r7-start",
            actor: "patron-r7",
          });
          const receiptStillPresent = Boolean(await dstDb.getReceipt("inst-r7-browser", "cmd-r7-start"));

          return {
            otherOk: otherInspect.ok,
            otherField: otherInspect.receiptDiagnostics?.[0]?.field ?? null,
            futureOk: futureInspect.ok,
            futureField: futureInspect.receiptDiagnostics?.[0]?.field ?? null,
            futureImportErrCode,
            instCountAfterReject,
            histReplayOk: histReplay.ok,
            histReplayFlag: histReplay.replayed,
            histReplayRev: histReplay.instance?.revision ?? null,
            currentInstRev: instAfterHist?.revision ?? null,
            corruptReplayOk: corruptReplay.ok,
            corruptReplayCode: corruptReplay.error_code ?? null,
            corruptReplayField: corruptReplay.diagnostics?.[0]?.field ?? null,
            receiptStillPresent,
            fullBackup,
            defId: dep.definition.definitionVersionId,
          };
        } finally {
          await srcDb.close();
          await dstDb.close();
          try {
            indexedDB.deleteDatabase(`${baseDbName}_r7_src`);
            indexedDB.deleteDatabase(`${baseDbName}_r7_dst`);
          } catch {
            // Ignore cleanup errors
          }
        }
      },
      { baseDbName: dbName },
    );
    assert.equal(r7BrowserCheck.otherOk, false, "Browser IndexedDB must reject other-instance receipt response");
    assert.equal(r7BrowserCheck.otherField, "response.instance.instance_id");
    assert.equal(r7BrowserCheck.futureOk, false, "Browser IndexedDB must reject future-revision receipt response");
    assert.equal(r7BrowserCheck.futureField, "response.instance.revision");
    assert.equal(r7BrowserCheck.futureImportErrCode, "invalid-backup");
    assert.equal(r7BrowserCheck.instCountAfterReject, 0);
    assert.equal(r7BrowserCheck.histReplayOk, true);
    assert.equal(r7BrowserCheck.histReplayFlag, true);
    assert.equal(r7BrowserCheck.histReplayRev, 1);
    assert.equal(r7BrowserCheck.currentInstRev, 2);
    assert.equal(r7BrowserCheck.corruptReplayOk, false, "Pre-existing journal-mismatched receipt must not replay as ok:true");
    assert.equal(r7BrowserCheck.corruptReplayCode, "receipt-response-conflict");
    assert.equal(r7BrowserCheck.corruptReplayField, "response.instance.revision");
    assert.equal(r7BrowserCheck.receiptStillPresent, true);

    // 2-tab concurrent restore (Tab A) + historical replay (Tab B) on a shared IndexedDB
    const r7SharedDb = `${dbName}_r7_2tab`;
    await tabA.evaluate(
      async ({ sharedDb, backup }) => {
        const s = new window.__bpms.IndexedDbBpmsStore({ dbName: sharedDb, channelName: `ch_${sharedDb}` });
        await s.importBackup(backup);
        await s.close();
      },
      { sharedDb: r7SharedDb, backup: r7BrowserCheck.fullBackup },
    );
    const [tabARestore, tabBReplay] = await Promise.all([
      tabA.evaluate(
        async ({ sharedDb, backup }) => {
          const s = new window.__bpms.IndexedDbBpmsStore({ dbName: sharedDb, channelName: `ch_${sharedDb}` });
          try {
            const res = await s.importBackup(backup);
            return { ok: true, instances: res.instances };
          } finally {
            await s.close();
          }
        },
        { sharedDb: r7SharedDb, backup: r7BrowserCheck.fullBackup },
      ),
      tabB.evaluate(
        async ({ sharedDb, defId }) => {
          const s = new window.__bpms.IndexedDbBpmsStore({ dbName: sharedDb, channelName: `ch_${sharedDb}` });
          try {
            const rt = new window.__bpms.BpmsRuntime({ store: s, clock: () => 1_960_000_010_000 });
            const rep = await rt.startInstance({
              definitionVersionId: defId,
              instanceId: "inst-r7-browser",
              commandId: "cmd-r7-start",
              actor: "patron-r7",
            });
            return { ok: rep.ok, replayed: rep.replayed, rev: rep.instance?.revision ?? null };
          } finally {
            await s.close();
          }
        },
        { sharedDb: r7SharedDb, defId: r7BrowserCheck.defId },
      ),
    ]);
    assert.equal(tabARestore.ok, true);
    assert.equal(tabARestore.instances, 0);
    assert.equal(tabBReplay.ok, true);
    assert.equal(tabBReplay.replayed, true);
    assert.equal(tabBReplay.rev, 1);

    // Race 8 (Round 10): Real-browser Chromium IndexedDB by_status_due range-scan measurement
    // + 2-tab concurrent tickDueTimers race with 200 future timers
    const r8BrowserCheck = await (async () => {
      const r8Db = `${dbName}_r8_due`;
      const r8Ch = `ch_${r8Db}`;
      const baseNow = 1_970_000_000_000;
      const seedRes = await tabA.evaluate(
        async ({ r8Db, r8Ch, baseNow }) => {
          const store = new window.__bpms.IndexedDbBpmsStore({ dbName: r8Db, channelName: r8Ch });
          try {
            let now = baseNow;
            const rt = new window.__bpms.BpmsRuntime({ store, clock: () => now });
            const dep = await rt.deployDefinition({ xml: window.__bpms.LIBRARY_BATCH_RESERVATION_XML });
            const st = await rt.startInstance({
              definitionVersionId: dep.definition.definitionVersionId,
              instanceId: "inst-r8-due",
              commandId: "cmd-r8-start",
              actor: "patron-r8",
            });
            let inst = st.instance;
            const steps = [
              { actor: "patron-r8", actorRole: "patron", input: { patronCardNo: "M-8", bookTitle: "R10 Browser", pickupBranch: "中央館" } },
              { actor: "counter-r8", actorRole: "library.counter", input: { reviewDecision: "accept", revisionReason: "" } },
              { actor: "upper-r8", actorRole: "library.upper", input: { upperVolumeReady: true, upperShelfCode: "U8", upperNote: "" } },
              { actor: "lower-r8", actorRole: "library.lower", input: { lowerVolumeReady: true, lowerShelfCode: "L8", lowerNote: "" } },
            ];
            for (let i = 0; i < steps.length; i++) {
              const open = inst.work_items.find((w) => w.status === "open");
              const r = await rt.completeWorkItem({
                instanceId: "inst-r8-due",
                activationId: open.activation_id,
                actor: steps[i].actor,
                actorRole: steps[i].actorRole,
                input: steps[i].input,
                commandId: `cmd-r8-s${i}`,
              });
              inst = r.instance;
            }
            const rawDb = await store.open();
            await new Promise((resolve, reject) => {
              const tx = rawDb.transaction(["timers"], "readwrite");
              const ts = tx.objectStore("timers");
              for (let i = 0; i < 200; i++) {
                ts.put({
                  key: `fut-${i}::tmr-${i}`,
                  instance_id: `fut-${i}`,
                  timer_id: `tmr-${i}`,
                  step_key: `sk-fut-${i}`,
                  node_id: "waitTimer",
                  status: "pending",
                  due_at_ms: baseNow + 600_000 + i * 1000,
                });
              }
              tx.oncomplete = resolve;
              tx.onerror = () => reject(tx.error);
            });

            // Spy on real Chromium IndexedDB store vs index reads
            const origStoreGetAll = IDBObjectStore.prototype.getAll;
            const origIndexGetAll = IDBIndex.prototype.getAll;
            let storeGetAllCalls = 0;
            let indexGetAllCalls = 0;
            let rowsFetched = 0;
            IDBObjectStore.prototype.getAll = function (...args) {
              const req = origStoreGetAll.apply(this, args);
              if (this.name === "timers") {
                storeGetAllCalls += 1;
                req.addEventListener("success", () => {
                  if (Array.isArray(req.result)) rowsFetched += req.result.length;
                });
              }
              return req;
            };
            IDBIndex.prototype.getAll = function (...args) {
              const req = origIndexGetAll.apply(this, args);
              if (this.objectStore?.name === "timers" && this.name === "by_status_due") {
                indexGetAllCalls += 1;
                req.addEventListener("success", () => {
                  if (Array.isArray(req.result)) rowsFetched += req.result.length;
                });
              }
              return req;
            };

            try {
              const t0 = performance.now();
              const futureOnly = await store.listPendingTimers(baseNow);
              const futureMs = performance.now() - t0;
              const futureStats = { storeGetAllCalls, indexGetAllCalls, rowsFetched, returned: futureOnly.length, ms: Math.round(futureMs * 1000) / 1000 };

              storeGetAllCalls = 0;
              indexGetAllCalls = 0;
              rowsFetched = 0;
              const dueTime = baseNow + 15_000;
              const t1 = performance.now();
              const dueOne = await store.listPendingTimers(dueTime);
              const dueMs = performance.now() - t1;
              const dueStats = { storeGetAllCalls, indexGetAllCalls, rowsFetched, returned: dueOne.length, ms: Math.round(dueMs * 1000) / 1000 };

              return { futureStats, dueStats, dueTime };
            } finally {
              IDBObjectStore.prototype.getAll = origStoreGetAll;
              IDBIndex.prototype.getAll = origIndexGetAll;
            }
          } finally {
            await store.close();
          }
        },
        { r8Db, r8Ch, baseNow },
      );

      // 2-tab concurrent tickDueTimers on r8Db
      const [r8TickA, r8TickB] = await Promise.all([
        tabA.evaluate(
          async ({ r8Db, r8Ch, dueTime }) => {
            const s = new window.__bpms.IndexedDbBpmsStore({ dbName: r8Db, channelName: r8Ch });
            try {
              const rt = new window.__bpms.BpmsRuntime({ store: s, clock: () => dueTime });
              return await rt.tickDueTimers();
            } finally {
              await s.close();
            }
          },
          { r8Db, r8Ch, dueTime: seedRes.dueTime },
        ),
        tabB.evaluate(
          async ({ r8Db, r8Ch, dueTime }) => {
            const s = new window.__bpms.IndexedDbBpmsStore({ dbName: r8Db, channelName: r8Ch });
            try {
              const rt = new window.__bpms.BpmsRuntime({ store: s, clock: () => dueTime });
              return await rt.tickDueTimers();
            } finally {
              await s.close();
            }
          },
          { r8Db, r8Ch, dueTime: seedRes.dueTime },
        ),
      ]);

      await tabA.evaluate((name) => {
        try { indexedDB.deleteDatabase(name); } catch { /* ignore */ }
      }, r8Db);

      return {
        futureStats: seedRes.futureStats,
        dueStats: seedRes.dueStats,
        firedA: r8TickA.fired.length,
        firedB: r8TickB.fired.length,
      };
    })();
    assert.equal(r8BrowserCheck.futureStats.storeGetAllCalls, 0, "Chromium IDB future-only must not call timers.getAll()");
    assert.equal(r8BrowserCheck.futureStats.indexGetAllCalls, 1, "Chromium IDB future-only must query by_status_due");
    assert.equal(r8BrowserCheck.futureStats.rowsFetched, 0, "Chromium IDB future-only must fetch 0 rows");
    assert.equal(r8BrowserCheck.futureStats.returned, 0);
    assert.equal(r8BrowserCheck.dueStats.storeGetAllCalls, 0, "Chromium IDB due-1 must not call timers.getAll()");
    assert.equal(r8BrowserCheck.dueStats.indexGetAllCalls, 1, "Chromium IDB due-1 must query by_status_due");
    assert.equal(r8BrowserCheck.dueStats.rowsFetched, 1, "Chromium IDB due-1 must fetch exactly 1 row");
    assert.equal(r8BrowserCheck.dueStats.returned, 1);
    assert.equal(r8BrowserCheck.firedA + r8BrowserCheck.firedB, 1, "2-tab concurrent tickDueTimers must fire exactly once");
    console.log("R10_BROWSER_IDB_JSON=" + JSON.stringify(r8BrowserCheck));

    // Race 9 (Round 11): Real-browser Chromium IndexedDB by_role_status lookup measurement
    // + 2-tab concurrent claim race with 200 unrelated work items
    const r9BrowserCheck = await (async () => {
      const r9Db = `${dbName}_r9_worklist`;
      const r9Ch = `ch_${r9Db}`;
      const baseNow = 1_980_000_000_000;
      const seedRes = await tabA.evaluate(
        async ({ r9Db, r9Ch, baseNow }) => {
          const store = new window.__bpms.IndexedDbBpmsStore({ dbName: r9Db, channelName: r9Ch });
          try {
            const rt = new window.__bpms.BpmsRuntime({ store, clock: () => baseNow });
            const dep = await rt.deployDefinition({ xml: window.__bpms.LIBRARY_BATCH_RESERVATION_XML });
            const st = await rt.startInstance({
              definitionVersionId: dep.definition.definitionVersionId,
              instanceId: "inst-r9-worklist",
              commandId: "cmd-r9-start",
              actor: "patron-r9",
            });
            const actId = st.instance.work_items.find((w) => w.status === "open").activation_id;
            const rawDb = await store.open();
            await new Promise((resolve, reject) => {
              const tx = rawDb.transaction(["workItems"], "readwrite");
              const ws = tx.objectStore("workItems");
              for (let i = 0; i < 200; i++) {
                ws.put({
                  key: `other-${i}::act-${i}`,
                  instance_id: `other-${i}`,
                  activation_id: `act-${i}`,
                  node_id: "reviewRequest",
                  candidate_role: "x",
                  status: "open",
                  created_at_ms: baseNow - 10_000 + i,
                });
              }
              tx.oncomplete = resolve;
              tx.onerror = () => reject(tx.error);
            });

            const origStoreGetAll = IDBObjectStore.prototype.getAll;
            const origIndexGetAll = IDBIndex.prototype.getAll;
            let storeGetAllCalls = 0;
            let indexGetAllCalls = 0;
            let rowsFetched = 0;
            IDBObjectStore.prototype.getAll = function (...args) {
              const req = origStoreGetAll.apply(this, args);
              if (this.name === "workItems") {
                storeGetAllCalls += 1;
                req.addEventListener("success", () => {
                  if (Array.isArray(req.result)) rowsFetched += req.result.length;
                });
              }
              return req;
            };
            IDBIndex.prototype.getAll = function (...args) {
              const req = origIndexGetAll.apply(this, args);
              if (this.objectStore?.name === "workItems" && this.name === "by_role_status") {
                indexGetAllCalls += 1;
                req.addEventListener("success", () => {
                  if (Array.isArray(req.result)) rowsFetched += req.result.length;
                });
              }
              return req;
            };

            try {
              const t0 = performance.now();
              const zeroRes = await store.listWorkItems({ role: "y", status: "open" });
              const zeroMs = performance.now() - t0;
              const zeroStats = {
                storeGetAllCalls,
                indexGetAllCalls,
                rowsFetched,
                returned: zeroRes.length,
                ms: Math.round(zeroMs * 1000) / 1000,
              };

              storeGetAllCalls = 0;
              indexGetAllCalls = 0;
              rowsFetched = 0;
              const t1 = performance.now();
              const oneRes = await store.listWorkItems({ role: "patron", status: "open" });
              const oneMs = performance.now() - t1;
              const oneStats = {
                storeGetAllCalls,
                indexGetAllCalls,
                rowsFetched,
                returned: oneRes.length,
                ms: Math.round(oneMs * 1000) / 1000,
              };

              return { zeroStats, oneStats, actId, revision: st.instance.revision };
            } finally {
              IDBObjectStore.prototype.getAll = origStoreGetAll;
              IDBIndex.prototype.getAll = origIndexGetAll;
            }
          } finally {
            await store.close();
          }
        },
        { r9Db, r9Ch, baseNow },
      );

      // 2-tab concurrent claim race on inst-r9-worklist
      const [claimA, claimB] = await Promise.all([
        tabA.evaluate(
          async ({ r9Db, r9Ch, actId, rev, baseNow }) => {
            const s = new window.__bpms.IndexedDbBpmsStore({ dbName: r9Db, channelName: r9Ch });
            try {
              const rt = new window.__bpms.BpmsRuntime({ store: s, clock: () => baseNow + 100 });
              return await rt.claimWorkItem({
                instanceId: "inst-r9-worklist",
                activationId: actId,
                actor: "patron-a",
                actorRole: "patron",
                commandId: "cmd-r9-claim-a",
                expectedRevision: rev,
              });
            } finally {
              await s.close();
            }
          },
          { r9Db, r9Ch, actId: seedRes.actId, rev: seedRes.revision, baseNow },
        ),
        tabB.evaluate(
          async ({ r9Db, r9Ch, actId, rev, baseNow }) => {
            const s = new window.__bpms.IndexedDbBpmsStore({ dbName: r9Db, channelName: r9Ch });
            try {
              const rt = new window.__bpms.BpmsRuntime({ store: s, clock: () => baseNow + 100 });
              return await rt.claimWorkItem({
                instanceId: "inst-r9-worklist",
                activationId: actId,
                actor: "patron-b",
                actorRole: "patron",
                commandId: "cmd-r9-claim-b",
                expectedRevision: rev,
              });
            } finally {
              await s.close();
            }
          },
          { r9Db, r9Ch, actId: seedRes.actId, rev: seedRes.revision, baseNow },
        ),
      ]);

      await tabA.evaluate((name) => {
        try { indexedDB.deleteDatabase(name); } catch { /* ignore */ }
      }, r9Db);

      return {
        zeroStats: seedRes.zeroStats,
        oneStats: seedRes.oneStats,
        claimWinners: [claimA.ok, claimB.ok].filter(Boolean).length,
      };
    })();
    assert.equal(r9BrowserCheck.zeroStats.storeGetAllCalls, 0, "Chromium IDB 0-match must not call workItems.getAll()");
    assert.equal(r9BrowserCheck.zeroStats.indexGetAllCalls, 1, "Chromium IDB 0-match must query by_role_status");
    assert.equal(r9BrowserCheck.zeroStats.rowsFetched, 0, "Chromium IDB 0-match must fetch 0 rows");
    assert.equal(r9BrowserCheck.zeroStats.returned, 0);
    assert.equal(r9BrowserCheck.oneStats.storeGetAllCalls, 0, "Chromium IDB 1-match must not call workItems.getAll()");
    assert.equal(r9BrowserCheck.oneStats.indexGetAllCalls, 1, "Chromium IDB 1-match must query by_role_status");
    assert.equal(r9BrowserCheck.oneStats.rowsFetched, 1, "Chromium IDB 1-match must fetch exactly 1 row");
    assert.equal(r9BrowserCheck.oneStats.returned, 1);
    assert.equal(r9BrowserCheck.claimWinners, 1, "2-tab concurrent claim must have exactly 1 winner");
    console.log("R11_BROWSER_IDB_JSON=" + JSON.stringify(r9BrowserCheck));

    // Race 10 (Round 12): Real-browser Chromium IndexedDB v5 qualification:
    // - Same-condition B1 (v4 index layout) vs B2 (v5 index layout) query benchmark at N=1000
    // - navigator.storage.estimate() usage footprint (V4 vs V5)
    // - Real Chromium claimWorkItem / completeWorkItem update cost (V4 vs V5)
    // - Real Chromium v4 -> v5 schema upgrade cost at N=1000
    // - Real Chromium 2-tab v4 held connection blocked / versionchange upgrade verification
    const r12BrowserCheck = await tabA.evaluate(
      async ({ baseDbName }) => {
        const r12B1Db = `${baseDbName}_r12_b1_v4layout`;
        const r12Db = `${baseDbName}_r12_v5`;
        const r12Ch = `ch_${r12Db}`;
        const r12V4Db = `${baseDbName}_r12_v4_up`;
        const baseNow = 1_990_000_000_000;
        const round3 = (x) => Math.round(x * 1000) / 1000;
        const med = (arr) => {
          const s = [...arr].sort((a, b) => a - b);
          const m = Math.floor(s.length / 2);
          return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
        };
        const buildRows = () => {
          const rows = [];
          for (let i = 0; i < 1000; i++) {
            rows.push({
              key: `r12-${String(i).padStart(4, "0")}::act-${i}`,
              instance_id: `r12-${i}`,
              activation_id: `act-${i}`,
              node_id: "reviewRequest",
              candidate_role: i < 5 ? "rare_role" : "bulk_role",
              status: i < 8 ? "open" : "completed",
              created_at_ms: baseNow + i,
            });
          }
          rows.push({
            key: "r12-legacy-no-status::act",
            instance_id: "r12-leg-1",
            activation_id: "act",
            candidate_role: "rare_role",
            created_at_ms: baseNow - 10,
          });
          rows.push({
            key: "r12-legacy-no-role::act",
            instance_id: "r12-leg-2",
            activation_id: "act",
            status: "open",
            created_at_ms: baseNow - 5,
          });
          return rows;
        };
        const estimateUsage = async () => {
          if (navigator.storage && typeof navigator.storage.estimate === "function") {
            const est = await navigator.storage.estimate();
            return { usage: est.usage ?? null, quota: est.quota ?? null };
          }
          return { usage: null, quota: null };
        };

        // Pre-create B1 (v4 index layout: no by_candidate_role, no by_status) at current DB_SCHEMA_VERSION
        // so IndexedDbBpmsStore opens it without upgrading and exercises the exact B1 full-scan fallback.
        const estBeforeB1 = await estimateUsage();
        await new Promise((resolve, reject) => {
          const req = indexedDB.open(r12B1Db, window.__bpms.DB_SCHEMA_VERSION);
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
            for (const r of buildRows()) ws.put(r);
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
          req.onerror = () => reject(req.error);
        });
        const estAfterB1 = await estimateUsage();

        const storeB1 = new window.__bpms.IndexedDbBpmsStore({ dbName: r12B1Db, channelName: `ch_${r12B1Db}` });
        const store = new window.__bpms.IndexedDbBpmsStore({ dbName: r12Db, channelName: r12Ch });
        try {
          await storeB1.open();
          const rawDb = await store.open();
          await new Promise((resolve, reject) => {
            const tx = rawDb.transaction(["workItems"], "readwrite");
            const ws = tx.objectStore("workItems");
            for (const r of buildRows()) ws.put(r);
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
          });
          const estAfterB2 = await estimateUsage();

          const origStoreGetAll = IDBObjectStore.prototype.getAll;
          const origIndexGetAll = IDBIndex.prototype.getAll;
          let storeGetAllCalls = 0;
          let indexGetAllCalls = 0;
          let lastIndexName = null;
          let rowsFetched = 0;

          IDBObjectStore.prototype.getAll = function (...args) {
            const req = origStoreGetAll.apply(this, args);
            if (this.name === "workItems") {
              storeGetAllCalls += 1;
              req.addEventListener("success", () => {
                if (Array.isArray(req.result)) rowsFetched += req.result.length;
              });
            }
            return req;
          };
          IDBIndex.prototype.getAll = function (...args) {
            const req = origIndexGetAll.apply(this, args);
            if (this.objectStore?.name === "workItems") {
              indexGetAllCalls += 1;
              lastIndexName = this.name;
              req.addEventListener("success", () => {
                if (Array.isArray(req.result)) rowsFetched += req.result.length;
              });
            }
            return req;
          };

          const measureOn = async (targetStore, filter, iters = 5) => {
            await targetStore.listWorkItems(filter); // warmup
            const samples = [];
            let lastMeta = null;
            for (let k = 0; k < iters; k++) {
              storeGetAllCalls = 0;
              indexGetAllCalls = 0;
              lastIndexName = null;
              rowsFetched = 0;
              const t0 = performance.now();
              const res = await targetStore.listWorkItems(filter);
              samples.push(performance.now() - t0);
              lastMeta = {
                storeGetAllCalls,
                indexGetAllCalls,
                indexName: lastIndexName,
                rowsFetched,
                returned: res.length,
              };
            }
            return { ...lastMeta, ms: round3(med(samples)) };
          };

          let b1Metrics;
          let metrics;
          try {
            const filters = {
              roleStatus: { role: "rare_role", status: "open" },
              roleOnly: { role: "rare_role" },
              statusOnly: { status: "open" },
              adminStatus: { role: "admin", status: "open" },
              zeroRoleOnly: { role: "no_such_role" },
              zeroAdminStatus: { role: "admin", status: "no_such_status" },
            };
            b1Metrics = {};
            metrics = {};
            for (const [k, f] of Object.entries(filters)) {
              b1Metrics[k] = await measureOn(storeB1, f, 5);
              metrics[k] = await measureOn(store, f, 5);
            }
          } finally {
            IDBObjectStore.prototype.getAll = origStoreGetAll;
            IDBIndex.prototype.getAll = origIndexGetAll;
          }

          // Real Chromium claimWorkItem / completeWorkItem update cost on V4-layout (B1) vs V5-layout (B2)
          const benchUpdates = async (targetStore, tag) => {
            let curNow = baseNow + 100_000;
            const rt = new window.__bpms.BpmsRuntime({ store: targetStore, clock: () => curNow });
            const dep = await rt.deployDefinition({ xml: window.__bpms.LIBRARY_RETURN_XML });
            const claimSamples = [];
            const completeSamples = [];
            for (let k = 0; k < 9; k++) {
              curNow += 1000;
              const instId = `upd-${tag}-${k}`;
              const st = await rt.startInstance({
                definitionVersionId: dep.definition.definitionVersionId,
                instanceId: instId,
                commandId: `cmd-st-${tag}-${k}`,
                actor: "patron-cr",
              });
              const actId = st.instance.work_items.find((w) => w.status === "open").activation_id;
              const c0 = performance.now();
              const cl = await rt.claimWorkItem({
                instanceId: instId,
                activationId: actId,
                actor: "counter-cr",
                actorRole: "library.counter",
                commandId: `cmd-cl-${tag}-${k}`,
                expectedRevision: st.instance.revision,
              });
              const cDt = performance.now() - c0;
              if (!cl.ok) throw new Error(`Chromium claim failed (${tag}): ${cl.error_code}`);
              const m0 = performance.now();
              const cp = await rt.completeWorkItem({
                instanceId: instId,
                activationId: actId,
                actor: "counter-cr",
                actorRole: "library.counter",
                input: { returnChecked: true, returnNote: "cr" },
                commandId: `cmd-cp-${tag}-${k}`,
              });
              const mDt = performance.now() - m0;
              if (!cp.ok) throw new Error(`Chromium complete failed (${tag}): ${cp.error_code}`);
              if (k > 0) {
                claimSamples.push(cDt);
                completeSamples.push(mDt);
              }
            }
            return {
              claimMedianMs: round3(med(claimSamples)),
              completeMedianMs: round3(med(completeSamples)),
            };
          };
          const updateCost = {
            B1_v4Layout: await benchUpdates(storeB1, "b1"),
            B2_v5Layout: await benchUpdates(store, "b2"),
          };

          // Real Chromium v4 -> v5 schema upgrade cost at N=1000
          await new Promise((resolve, reject) => {
            const req = indexedDB.open(r12V4Db, 4);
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
              for (let i = 0; i < 1000; i++) {
                ws.put({
                  key: `v4-row-${i}::a1`,
                  instance_id: `v4-row-${i}`,
                  activation_id: "a1",
                  candidate_role: i < 5 ? "patron" : "bulk_role",
                  status: i < 8 ? "open" : "completed",
                  created_at_ms: 123 + i,
                });
              }
              tx.oncomplete = () => {
                db.close();
                resolve();
              };
              tx.onerror = () => reject(tx.error);
            };
            req.onerror = () => reject(req.error);
          });

          const upgradedStore = new window.__bpms.IndexedDbBpmsStore({
            dbName: r12V4Db,
            channelName: `ch_${r12V4Db}`,
          });
          let upgradeInfo;
          try {
            const u0 = performance.now();
            const upDb = await upgradedStore.open();
            const upgradeMs = round3(performance.now() - u0);
            const metaV5 = await upgradedStore.getMeta(window.__bpms.MIGRATION_V5_META_KEY);
            const roleRows = await upgradedStore.listWorkItems({ role: "patron" });
            const adminRows = await upgradedStore.listWorkItems({ role: "admin", status: "open" });
            upgradeInfo = {
              seededRows: 1000,
              version: upDb.version,
              upgradeMs,
              metaV5Status: metaV5?.status ?? null,
              roleRows: roleRows.length,
              adminRows: adminRows.length,
            };
          } finally {
            await upgradedStore.close();
          }

          return {
            schemaVersion: rawDb.version,
            storageEstimate: {
              beforeB1: estBeforeB1,
              afterB1: estAfterB1,
              afterB2: estAfterB2,
            },
            b1Metrics,
            metrics,
            updateCost,
            upgradeInfo,
          };
        } finally {
          await storeB1.close();
          await store.close();
          try {
            indexedDB.deleteDatabase(r12B1Db);
            indexedDB.deleteDatabase(r12Db);
            indexedDB.deleteDatabase(r12V4Db);
          } catch {
            // Ignore cleanup errors
          }
        }
      },
      { baseDbName: dbName },
    );

    // Real Chromium 2-tab v4 held connection blocked / versionchange -> v5 upgrade check
    const r12HeldBlockedDb = `${dbName}_r12_2tab_v4_blocked`;
    const r12HeldCoopDb = `${dbName}_r12_2tab_v4_coop`;
    await tabA.evaluate(
      async ({ blockedDbName, coopDbName }) => {
        const seedV4 = (name) =>
          new Promise((resolve, reject) => {
            const req = indexedDB.open(name, 4);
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
              tx.objectStore("workItems").put({
                key: "2tab-v4::a1",
                instance_id: "2tab-v4",
                activation_id: "a1",
                candidate_role: "patron",
                status: "open",
                created_at_ms: 999,
              });
              tx.oncomplete = () => {
                db.close();
                resolve();
              };
              tx.onerror = () => reject(tx.error);
            };
            req.onerror = () => reject(req.error);
          });

        await seedV4(blockedDbName);
        await seedV4(coopDbName);

        // Phase 1: Open v4 connection in Tab A and keep it open across versionchange -> Tab B gets db-blocked
        const holder = await new Promise((resolve, reject) => {
          const req = indexedDB.open(blockedDbName, 4);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        window.__r12V4Holder = holder;
        window.__r12V4HolderBlockedVc = new Promise((resolve) => {
          holder.onversionchange = (ev) => {
            resolve({ oldVersion: ev.oldVersion, newVersion: ev.newVersion });
          };
        });
      },
      { blockedDbName: r12HeldBlockedDb, coopDbName: r12HeldCoopDb },
    );

    const [tabBBlocked, tabABlockedVc] = await Promise.all([
      tabB.evaluate(async (heldDbName) => {
        const store = new window.__bpms.IndexedDbBpmsStore({
          dbName: heldDbName,
          channelName: `ch_${heldDbName}`,
        });
        try {
          await store.open();
          return { blockedCode: null };
        } catch (err) {
          return { blockedCode: err?.code ?? "unknown" };
        } finally {
          await store.close();
        }
      }, r12HeldBlockedDb),
      tabA.evaluate(() => window.__r12V4HolderBlockedVc),
    ]);

    // Phase 2: Cooperative versionchange close in Tab A on fresh v4 DB + v5 upgrade in Tab B
    await tabA.evaluate(async (coopDbName) => {
      try { window.__r12V4Holder?.close(); } catch { /* ignore */ }
      const coop = await new Promise((resolve, reject) => {
        const req = indexedDB.open(coopDbName, 4);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      window.__r12V4CoopDone = new Promise((resolve) => {
        coop.onversionchange = (ev) => {
          const info = { oldVersion: ev.oldVersion, newVersion: ev.newVersion };
          coop.close();
          resolve(info);
        };
      });
    }, r12HeldCoopDb);

    const [tabBUpgrade, tabACoopVc] = await Promise.all([
      tabB.evaluate(async (coopDbName) => {
        const store = new window.__bpms.IndexedDbBpmsStore({
          dbName: coopDbName,
          channelName: `ch_${coopDbName}`,
        });
        try {
          const db = await store.open();
          const metaV5 = await store.getMeta(window.__bpms.MIGRATION_V5_META_KEY);
          const rows = await store.listWorkItems({ role: "patron" });
          return {
            version: db.version,
            metaV5Status: metaV5?.status ?? null,
            roleRows: rows.length,
          };
        } finally {
          await store.close();
        }
      }, r12HeldCoopDb),
      tabA.evaluate(() => window.__r12V4CoopDone),
    ]);

    await tabA.evaluate(
      ({ a, b }) => {
        try { indexedDB.deleteDatabase(a); } catch { /* ignore */ }
        try { indexedDB.deleteDatabase(b); } catch { /* ignore */ }
      },
      { a: r12HeldBlockedDb, b: r12HeldCoopDb },
    );

    assert.equal(r12BrowserCheck.schemaVersion, 5);
    assert.equal(r12BrowserCheck.b1Metrics.roleOnly.storeGetAllCalls, 1);
    assert.equal(r12BrowserCheck.b1Metrics.roleOnly.rowsFetched, 1002);
    assert.equal(r12BrowserCheck.b1Metrics.statusOnly.storeGetAllCalls, 1);
    assert.equal(r12BrowserCheck.b1Metrics.adminStatus.storeGetAllCalls, 1);
    assert.equal(r12BrowserCheck.metrics.roleStatus.storeGetAllCalls, 0);
    assert.equal(r12BrowserCheck.metrics.roleStatus.indexName, "by_role_status");
    assert.equal(r12BrowserCheck.metrics.roleStatus.rowsFetched, 5);
    assert.equal(r12BrowserCheck.metrics.roleOnly.storeGetAllCalls, 0);
    assert.equal(r12BrowserCheck.metrics.roleOnly.indexName, "by_candidate_role");
    assert.equal(r12BrowserCheck.metrics.roleOnly.rowsFetched, 6);
    assert.equal(r12BrowserCheck.metrics.statusOnly.storeGetAllCalls, 0);
    assert.equal(r12BrowserCheck.metrics.statusOnly.indexName, "by_status");
    assert.equal(r12BrowserCheck.metrics.statusOnly.rowsFetched, 9);
    assert.equal(r12BrowserCheck.metrics.adminStatus.storeGetAllCalls, 0);
    assert.equal(r12BrowserCheck.metrics.adminStatus.indexName, "by_status");
    assert.equal(r12BrowserCheck.metrics.adminStatus.rowsFetched, 9);
    assert.equal(r12BrowserCheck.metrics.zeroRoleOnly.storeGetAllCalls, 0);
    assert.equal(r12BrowserCheck.metrics.zeroRoleOnly.rowsFetched, 0);
    assert.equal(r12BrowserCheck.metrics.zeroAdminStatus.storeGetAllCalls, 0);
    assert.equal(r12BrowserCheck.metrics.zeroAdminStatus.rowsFetched, 0);
    assert.equal(r12BrowserCheck.upgradeInfo.version, 5);
    assert.equal(r12BrowserCheck.upgradeInfo.metaV5Status, "completed");
    assert.equal(r12BrowserCheck.upgradeInfo.roleRows, 5);
    assert.equal(r12BrowserCheck.upgradeInfo.adminRows, 8);
    assert.equal(tabBBlocked.blockedCode, "db-blocked");
    assert.deepEqual(tabABlockedVc, { oldVersion: 4, newVersion: 5 });
    assert.deepEqual(tabACoopVc, { oldVersion: 4, newVersion: 5 });
    assert.equal(tabBUpgrade.version, 5);
    assert.equal(tabBUpgrade.metaV5Status, "completed");
    assert.equal(tabBUpgrade.roleRows, 1);
    console.log(
      "R12_BROWSER_IDB_JSON=" +
        JSON.stringify({
          ...r12BrowserCheck,
          twoTabHeldUpgrade: { tabBBlocked, tabABlockedVc, tabACoopVc, tabBUpgrade },
        }),
    );

    // Close entire browser and reopen to verify durable state + contiguous journal revisions
    await context.close();

    const context2 = await chromium.launchPersistentContext(userDataDir, { headless: true });
    const verifyTab = context2.pages()[0] ?? (await context2.newPage());
    await verifyTab.goto(harnessUrl, { waitUntil: "networkidle" });
    await verifyTab.waitForFunction(() => window.__bpmsReady === true);
    const verified = await verifyTab.evaluate(
      async ({ dbName, channelName }) => {
        const store = new window.__bpms.IndexedDbBpmsStore({ dbName, channelName });
        const inst = await store.getInstance("case-multitab-1");
        const journal = await store.getJournal("case-multitab-1");
        const timers = await store.listPendingTimers();
        await store.close();
        return {
          status: inst.status,
          revision: inst.revision,
          openNodes: inst.work_items.filter((w) => w.status === "open").map((w) => w.node_id),
          journalRevisions: journal.map((j) => j.revision),
          pendingTimers: timers.length,
        };
      },
      { dbName, channelName },
    );
    await context2.close();

    assert.equal(verified.status, "waiting");
    assert.deepEqual(verified.openNodes, ["notifyReady"]);
    assert.equal(verified.pendingTimers, 0);
    assert.deepEqual(
      verified.journalRevisions,
      Array.from({ length: verified.journalRevisions.length }, (_, i) => i + 1),
      `Expected strictly contiguous journal revisions, got ${JSON.stringify(verified.journalRevisions)}`,
    );
    assert.deepEqual(errors, [], `Expected zero browser errors in 2-tab race E2E, got: ${errors.join("; ")}`);
    console.log("P2-C 2-Tab Same-Origin Real IndexedDB Race E2E passed (claim race, parallel sibling race, timer fire race, restart verification).");
  } finally {
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

async function main() {
  assert.ok(existsSync(join(DIST_DIR, "index.html")), "site/dist/index.html must exist before running E2E");
  const siteSrv = await startStaticServer(DIST_DIR);
  const repoSrv = await startStaticServer(REPO_ROOT, { enableRaceHarness: true });
  try {
    await runPersistentProfileRestartTest(siteSrv.url);
    await runMultiTabRaceTest(repoSrv.url);
  } finally {
    siteSrv.server.close();
    repoSrv.server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
