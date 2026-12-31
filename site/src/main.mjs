import {
  BUILTIN_DEFINITIONS,
  BpmsRuntime,
  FORM_REGISTRY,
  IndexedDbBpmsStore,
  LIBRARY_BATCH_RESERVATION_XML,
  LIBRARY_UNSUPPORTED_SCRIPT_XML,
  PRODUCTION_CHANNEL_NAME,
  PRODUCTION_DB_NAME,
  ROLE_CATALOG,
  SELFTEST_CHANNEL_NAME,
  SELFTEST_DB_NAME,
} from "../../js/index.mjs";
import { LibraryPixelSim, buildLibrarySimScene } from "./library-sim.mjs";
import { createWorklistRefreshController, matchesWorklistView, paginateWorklist } from "./worklist-view.mjs";

const state = {
  activeTab: "definitions",
  currentRole: "patron",
  previewMode: "bpmn",
  instanceViewMode: "bpmn",
  simDiagramMode: "bpmn",
  selectedInstanceId: null,
  definitions: [],
  instances: [],
  workItems: [],
  worklistPage: 0,
  worklistFocus: null,
  archivedSummary: null,
  pendingRestoreBundle: null,
  initialized: false,
};

let store = null;
let runtime = null;
let tickTimerId = null;
let unsubscribeSync = null;
let detailRenderSeq = 0;
let librarySim = null;
let autoDemoRunId = 0;
let autoDemoActive = false;
let autoDemoSeq = 0;

const AUTO_DEMO_BOOKS = [
  "森の図書館学入門（上・下）",
  "銀河鉄道の蔵書目録（上・下）",
  "四季の植物図鑑（上・下）",
];

const el = (id) => document.getElementById(id);

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTime(ms) {
  if (!ms) return "-";
  return new Date(ms).toLocaleString("ja-JP", {
    hour12: false,
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showStatus(message, { isError = false } = {}) {
  const banner = el("statusBanner");
  banner.textContent = message;
  banner.classList.toggle("is-error", isError);
  banner.hidden = false;
}

function showDbError(title, message, { allowRetry = true } = {}) {
  el("dbErrorTitle").textContent = title;
  el("dbErrorMessage").textContent = message;
  el("btnRetryDb").hidden = !allowRetry;
  el("dbErrorBanner").hidden = false;
}

function hideDbError() {
  el("dbErrorBanner").hidden = true;
}

function renderRoleSelector() {
  const select = el("roleSelect");
  select.innerHTML = ROLE_CATALOG.map(
    (r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.label)}</option>`,
  ).join("");
  select.value = state.currentRole;
}

function renderTemplates() {
  const container = el("templateList");
  container.innerHTML = BUILTIN_DEFINITIONS.map((tpl) => {
    const badge = tpl.deployable
      ? tpl.defaultAutoDeploy
        ? `<span class="badge badge-running">初期配備</span>`
        : `<span class="badge badge-completed">配備可</span>`
      : `<span class="badge badge-reject">配備拒否例</span>`;
    return `
      <button type="button" class="template-card ${tpl.deployable ? "" : "is-reject"}" data-template-key="${escapeHtml(tpl.key)}">
        <div class="template-title">
          <span>${escapeHtml(tpl.title)}</span>
          ${badge}
        </div>
        <p class="template-desc">${escapeHtml(tpl.description)}</p>
      </button>
    `;
  }).join("");
}

function renderXmlPreview() {
  const viewport = el("xmlPreviewViewport");
  const xml = el("xmlInput").value.trim();
  if (!xml) {
    viewport.innerHTML = `<p class="empty-state">BPMN XML を入力すると図面をプレビュー表示します。</p>`;
    return;
  }
  try {
    const svg =
      state.previewMode === "flow"
        ? runtime.renderBusinessFlowView(xml)
        : runtime.renderDiagramSvg(xml);
    viewport.innerHTML = svg;
  } catch (err) {
    viewport.innerHTML = `<p class="empty-state">プレビューを描画できません: ${escapeHtml(err.message)}</p>`;
  }
}

function renderValidationOutput(result) {
  const box = el("validationOutput");
  box.hidden = false;
  if (result.ok) {
    box.className = "validation-box ok";
    box.innerHTML = `<strong>検証OK:</strong> プロセス <code>${escapeHtml(result.ir.process_id)}</code>（ノード ${result.ir.nodes.length}件）は配備可能です。`;
    return;
  }
  box.className = "validation-box err";
  const items = (result.diagnostics ?? [])
    .map(
      (d) =>
        `<li><code>${escapeHtml(d.element_id || "-")}</code> [${escapeHtml(d.code)}]: ${escapeHtml(d.reason)}<br /><span class="muted">修正案: ${escapeHtml(d.fix || "-")}</span></li>`,
    )
    .join("");
  box.innerHTML = `<strong>検証エラー（配備不可）:</strong><ul class="diag-list">${items}</ul>`;
}

function renderArchiveBanner() {
  const banner = el("archiveBanner");
  const summary = state.archivedSummary;
  if (!summary || summary.total === 0) {
    banner.hidden = true;
    return;
  }
  const defs = summary.counts.definitions ?? 0;
  const insts = summary.counts.instances ?? 0;
  el("archiveSummaryText").textContent =
    ` — 定義 ${defs}件 / 案件 ${insts}件（計 ${summary.total}レコード）が通常一覧から分離して退避されています。`;
  banner.hidden = false;
}

function renderDeployedDefinitions() {
  el("defCount").textContent = String(state.definitions.length);
  const container = el("deployedList");
  if (state.definitions.length === 0) {
    container.innerHTML = `<p class="empty-state">配備済みの定義はまだありません。上のテンプレートまたは XML から配備してください。</p>`;
    return;
  }
  const versionCounts = new Map();
  for (const def of state.definitions) {
    if (typeof def.processId === "string" && def.processId.length > 0 && def.version != null) {
      const key = `${def.processId}@v${def.version}`;
      versionCounts.set(key, (versionCounts.get(key) ?? 0) + 1);
    }
  }
  container.innerHTML = state.definitions
    .map((def) => {
      const hasIdentity = typeof def.processId === "string" && def.processId.length > 0 && def.version != null;
      const key = hasIdentity ? `${def.processId}@v${def.version}` : "";
      const isCoexisting = hasIdentity && (versionCounts.get(key) ?? 0) > 1;
      const rawId = String(def.definitionVersionId ?? "");
      const idHash = rawId.includes(":") ? rawId.slice(rawId.lastIndexOf(":") + 1) : rawId;
      const shortDigest = String(def.digest || def.xmlDigest || idHash).slice(0, 8);
      const digestSuffix = shortDigest ? ` · ${escapeHtml(shortDigest)}` : "";
      const versionBadge = isCoexisting
        ? `<span class="badge badge-running">v${escapeHtml(def.version)}${digestSuffix}</span> <span class="badge badge-warn">同版併存</span>`
        : `<span class="badge badge-running">v${escapeHtml(def.version)}</span>`;
      return `
      <div class="item-card" data-def-id="${escapeHtml(def.definitionVersionId)}">
        <div class="item-top">
          <strong>${escapeHtml(def.name)}</strong>
          <div>${versionBadge}</div>
        </div>
        <div class="item-meta">
          ID: <code>${escapeHtml(def.definitionVersionId)}</code> / 配備: ${escapeHtml(formatTime(def.deployedAtMs))}
        </div>
        <div class="button-row">
          <button type="button" class="btn btn-primary" data-action="start-instance" data-def-id="${escapeHtml(def.definitionVersionId)}">案件を開始</button>
          <button type="button" class="btn btn-secondary" data-action="load-def-xml" data-def-id="${escapeHtml(def.definitionVersionId)}">XML読込</button>
          <button type="button" class="btn btn-secondary" data-action="delete-def" data-def-id="${escapeHtml(def.definitionVersionId)}">削除</button>
        </div>
      </div>
    `;
    })
    .join("");
}

function renderWorkFormFields(formSpec, item, instanceVars) {
  return formSpec.fields
    .map((field) => {
      const inputId = `fld-${item.instance_id}-${item.activation_id}-${field.name}`;
      const existing = instanceVars?.[field.name];
      const val = existing !== undefined ? existing : field.defaultValue;
      const reqAttr = field.required ? "required" : "";
      if (field.type === "boolean") {
        const checked = val ? "checked" : "";
        return `
          <label class="checkbox-row" for="${escapeHtml(inputId)}">
            <input id="${escapeHtml(inputId)}" name="${escapeHtml(field.name)}" type="checkbox" ${checked} />
            <span>${escapeHtml(field.label)}</span>
          </label>
        `;
      }
      if (field.type === "select") {
        const opts = (field.options ?? [])
          .map(
            (opt) =>
              `<option value="${escapeHtml(opt)}" ${String(val) === String(opt) ? "selected" : ""}>${escapeHtml(opt)}</option>`,
          )
          .join("");
        return `
          <div class="field-row">
            <label for="${escapeHtml(inputId)}">${escapeHtml(field.label)}</label>
            <select id="${escapeHtml(inputId)}" name="${escapeHtml(field.name)}" ${reqAttr}>${opts}</select>
          </div>
        `;
      }
      if (field.type === "integer") {
        return `
          <div class="field-row">
            <label for="${escapeHtml(inputId)}">${escapeHtml(field.label)}</label>
            <input id="${escapeHtml(inputId)}" name="${escapeHtml(field.name)}" type="number" step="1" value="${escapeHtml(val ?? "")}" ${reqAttr} />
          </div>
        `;
      }
      return `
        <div class="field-row">
          <label for="${escapeHtml(inputId)}">${escapeHtml(field.label)}</label>
          <input id="${escapeHtml(inputId)}" name="${escapeHtml(field.name)}" type="text" value="${escapeHtml(val ?? "")}" ${reqAttr} />
        </div>
      `;
    })
    .join("");
}

function renderWorkItems() {
  const openItems = (Array.isArray(state.workItems) ? state.workItems : []).filter((w) =>
    matchesWorklistView(w, { role: state.currentRole, status: "open" }),
  );
  el("inboxCount").textContent = String(openItems.length);
  const roleEntry = ROLE_CATALOG.find((r) => r.id === state.currentRole);
  el("inboxRoleHint").textContent = `表示中ロール: ${roleEntry ? roleEntry.label : state.currentRole}`;

  const page = paginateWorklist(openItems, state.worklistPage, state.worklistFocus);
  state.worklistPage = page.page;
  el("worklistPager").hidden = page.pageCount <= 1;
  el("worklistPrev").disabled = page.page === 0;
  el("worklistNext").disabled = page.page === page.pageCount - 1;
  el("worklistRange").textContent = page.total === 0
    ? "0件"
    : `${page.start + 1}–${page.end} / ${page.total}件`;

  const container = el("workItemList");
  if (openItems.length === 0) {
    container.innerHTML = `<p class="empty-state">現在のロール（<code>${escapeHtml(state.currentRole)}</code>）で対応可能な未完了作業はありません。ロールを切り替えるか、新しい案件を開始してください。</p>`;
    return;
  }

  const instMap = new Map(state.instances.map((i) => [i.instance_id, i]));
  const defMap = new Map(state.definitions.map((d) => [d.definitionVersionId, d]));

  container.innerHTML = page.rows
    .map((item) => {
      const inst = instMap.get(item.instance_id);
      const def = inst ? defMap.get(inst.definition_version_id) : null;
      const formSpec = item.form_ref ? FORM_REGISTRY[item.form_ref] : null;
      const claimedBy = item.assignee ? `担当: ${escapeHtml(item.assignee)}` : "未引受";

      const formBody = formSpec
        ? `
          <form class="work-form" data-instance-id="${escapeHtml(item.instance_id)}" data-activation-id="${escapeHtml(item.activation_id)}" data-form-ref="${escapeHtml(item.form_ref)}">
            ${renderWorkFormFields(formSpec, item, inst?.variables ?? {})}
            <div class="button-row">
              ${
                item.assignee
                  ? ""
                  : `<button type="button" class="btn btn-secondary" data-action="claim-work" data-instance-id="${escapeHtml(item.instance_id)}" data-activation-id="${escapeHtml(item.activation_id)}">担当を引き受ける</button>`
              }
              <button type="submit" class="btn btn-primary">作業を完了する</button>
            </div>
          </form>
        `
        : `
          <div class="validation-box err">
            <strong>要確認:</strong> フォーム定義 <code>${escapeHtml(item.form_ref || "(未指定)")}</code> が見つかりません。案件詳細から内容を確認・バックアップできます。
          </div>
        `;

      return `
        <div class="item-card" data-work-activation="${escapeHtml(item.activation_id)}">
          <div class="item-top">
            <div>
              <strong>${escapeHtml(item.node_name || item.node_id)}</strong>
              <span class="badge badge-running">${escapeHtml(item.candidate_role)}</span>
            </div>
            ${!formSpec ? `<span class="badge badge-warn">要確認</span>` : `<span class="muted">${claimedBy}</span>`}
          </div>
          <div class="item-meta">
            案件: <code>${escapeHtml(item.instance_id)}</code> / 定義: ${escapeHtml(def?.name ?? inst?.definition_version_id ?? "-")} / activation: <code>${escapeHtml(item.activation_id)}</code>
          </div>
          ${formBody}
        </div>
      `;
    })
    .join("");
}

function highlightActiveNodes(svgEl, activeNodes) {
  if (!svgEl || !Array.isArray(activeNodes)) return;
  for (const nodeId of activeNodes) {
    const escaped = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(nodeId) : nodeId;
    const matches = svgEl.querySelectorAll(
      `[data-element-id="${escaped}"], [data-node-id="${escaped}"], #${escaped}`,
    );
    for (const m of matches) {
      m.classList.add("bpms-active-node");
    }
  }
}

async function renderInstanceDetail() {
  const renderSeq = ++detailRenderSeq;
  const container = el("instanceDetail");
  const inst = state.instances.find((i) => i.instance_id === state.selectedInstanceId);
  if (!inst) {
    container.innerHTML = `<p class="empty-state">左の一覧から案件を選択してください。</p>`;
    return;
  }

  const def = state.definitions.find((d) => d.definitionVersionId === inst.definition_version_id);
  const compat = runtime.inspectInstanceCompatibility(inst, def);
  const journal = await store.getJournal(inst.instance_id);
  if (renderSeq !== detailRenderSeq) return;
  const nowMs = Date.now();

  let diagramHtml = `<p class="empty-state">固定された定義（<code>${escapeHtml(inst.definition_version_id)}</code>）が見つかりません。</p>`;
  if (def?.xml) {
    try {
      diagramHtml =
        state.instanceViewMode === "flow"
          ? runtime.renderBusinessFlowView(def.xml)
          : runtime.renderDiagramSvg(def.xml);
    } catch (err) {
      diagramHtml = `<p class="empty-state">図面の描画に失敗しました: ${escapeHtml(err.message)}</p>`;
    }
  }

  const timerRows = (inst.timers ?? []).length
    ? `
      <table class="data-table">
        <thead>
          <tr><th>Timer ID</th><th>Node</th><th>状態</th><th>予定時刻 / 残り</th></tr>
        </thead>
        <tbody>
          ${inst.timers
            .map((t) => {
              const remainSec = Math.max(0, Math.ceil((t.due_at_ms - nowMs) / 1000));
              const timing =
                t.status === "pending"
                  ? `${formatTime(t.due_at_ms)}（残り約 ${remainSec}秒）`
                  : formatTime(t.due_at_ms);
              return `
                <tr>
                  <td><code>${escapeHtml(t.timer_id)}</code></td>
                  <td><code>${escapeHtml(t.node_id)}</code></td>
                  <td><span class="badge ${t.status === "fired" ? "badge-completed" : "badge-warn"}">${escapeHtml(t.status)}</span></td>
                  <td>${escapeHtml(timing)}</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `
    : `<p class="empty-state">タイマーはありません。</p>`;

  const journalRows = journal.length
    ? `
      <table class="data-table">
        <thead>
          <tr><th>Rev</th><th>操作</th><th>実行者</th><th>コマンドID</th><th>記録時刻</th></tr>
        </thead>
        <tbody>
          ${journal
            .map(
              (j) => `
              <tr>
                <td>${escapeHtml(j.revision)}</td>
                <td><code>${escapeHtml(j.command_kind || j.action || "-")}</code></td>
                <td>${escapeHtml(j.actor)}</td>
                <td><code>${escapeHtml(j.command_id)}</code></td>
                <td>${escapeHtml(formatTime(j.observed_time_ms))}</td>
              </tr>
            `,
            )
            .join("")}
        </tbody>
      </table>
    `
    : `<p class="empty-state">監査ログはまだありません。</p>`;

  container.innerHTML = `
    <div class="item-top">
      <div>
        <strong>案件 <code>${escapeHtml(inst.instance_id)}</code></strong>
        <span class="badge ${inst.status === "completed" ? "badge-completed" : "badge-running"}">${escapeHtml(inst.status)}</span>
        ${!compat.compatible ? `<span class="badge badge-warn">要確認</span>` : ""}
      </div>
      <span class="muted">Revision: ${escapeHtml(inst.revision)} / 固定定義: <code>${escapeHtml(inst.definition_version_id)}</code></span>
    </div>
    ${
      !compat.compatible
        ? `<div class="validation-box err" style="margin-top:0.6rem;"><strong>互換性注意:</strong> 未登録フォーム（${escapeHtml(compat.missingForms.join(", ") || "定義欠損")}）を参照しているため、閲覧とバックアップ出力のみ可能です。</div>`
        : ""
    }

    <div class="detail-section">
      <h3>プロセス図面（現在トークン: ${escapeHtml((inst.active_nodes ?? []).join(", ") || "なし")}）</h3>
      <div id="instanceSvgViewport" class="svg-viewport">${diagramHtml}</div>
    </div>

    <div class="detail-section">
      <h3>タイマー（模擬待機・ブラウザ稼働中に自動評価）</h3>
      ${timerRows}
    </div>

    <div class="detail-section">
      <h3>案件変数</h3>
      <pre class="json-pre">${escapeHtml(JSON.stringify(inst.variables ?? {}, null, 2))}</pre>
    </div>

    <div class="detail-section">
      <h3>ローカル監査ログ（ブラウザ内 IndexedDB 記録）</h3>
      ${journalRows}
    </div>
  `;

  const svgEl = container.querySelector("#instanceSvgViewport svg");
  highlightActiveNodes(svgEl, inst.active_nodes);
}

function renderInstances() {
  el("instanceCount").textContent = String(state.instances.length);
  const container = el("instanceList");
  if (state.instances.length === 0) {
    container.innerHTML = `<p class="empty-state">実行中または完了済みの案件はまだありません。</p>`;
    renderInstanceDetail();
    return;
  }

  if (!state.selectedInstanceId || !state.instances.some((i) => i.instance_id === state.selectedInstanceId)) {
    state.selectedInstanceId = state.instances[0].instance_id;
  }

  const defMap = new Map(state.definitions.map((d) => [d.definitionVersionId, d]));
  container.innerHTML = state.instances
    .map((inst) => {
      const def = defMap.get(inst.definition_version_id);
      const compat = runtime.inspectInstanceCompatibility(inst, def);
      const selected = inst.instance_id === state.selectedInstanceId ? "selected" : "";
      return `
        <button type="button" class="item-card ${selected}" style="text-align:left;cursor:pointer;" data-select-instance="${escapeHtml(inst.instance_id)}">
          <div class="item-top">
            <strong>${escapeHtml(def?.name ?? inst.definition_version_id)}</strong>
            <span class="badge ${inst.status === "completed" ? "badge-completed" : "badge-running"}">${escapeHtml(inst.status)}</span>
          </div>
          <div class="item-meta">
            <code>${escapeHtml(inst.instance_id)}</code> / Rev ${escapeHtml(inst.revision)}
            ${!compat.compatible ? ` / <span class="badge badge-warn">要確認</span>` : ""}
          </div>
          <div class="item-meta">現在: ${escapeHtml((inst.active_nodes ?? []).join(", ") || "完了")}</div>
        </button>
      `;
    })
    .join("");

  renderInstanceDetail();
}

function renderSimBpmnDiagram() {
  const viewport = el("simBpmnViewport");
  const titleEl = el("simBpmnTitle");
  if (!viewport || !runtime) return;

  const targetInst =
    state.instances.find((i) => i.instance_id === state.selectedInstanceId) ??
    state.instances.find((i) => i.status !== "completed") ??
    state.instances[0] ??
    null;

  const targetDef = targetInst
    ? state.definitions.find((d) => d.definitionVersionId === targetInst.definition_version_id)
    : state.definitions[0] ?? null;

  const xml = targetDef?.xml || LIBRARY_BATCH_RESERVATION_XML;
  const activeNodes = targetInst?.active_nodes ?? [];

  if (titleEl) {
    if (targetInst) {
      const tokenLabel = activeNodes.length ? activeNodes.join(", ") : targetInst.status;
      titleEl.textContent = `BPMN ライブフロー（${tokenLabel}）`;
    } else {
      titleEl.textContent = "BPMN ライブフロー（待機中）";
    }
  }

  try {
    const svg =
      state.simDiagramMode === "flow"
        ? runtime.renderBusinessFlowView(xml)
        : runtime.renderDiagramSvg(xml);
    viewport.innerHTML = svg;
    const svgEl = viewport.querySelector("svg");
    highlightActiveNodes(svgEl, activeNodes);
  } catch (err) {
    viewport.innerHTML = `<p class="empty-state">図面を表示できません: ${escapeHtml(err.message)}</p>`;
  }
}

function updateLibrarySim() {
  const scene = buildLibrarySimScene({
    instances: state.instances,
    definitions: state.definitions,
    selectedInstanceId: state.selectedInstanceId,
    nowMs: Date.now(),
  });
  if (librarySim) {
    librarySim.setScene(scene);
  }
  renderSimBpmnDiagram();
  const summaryEl = el("simStatusSummary");
  if (!summaryEl) return;
  const s = scene.summary;
  if (s.total === 0) {
    summaryEl.textContent = "待機中 — 案件を開始すると館内の司書と利用者が連動します";
    return;
  }
  const stageLabels = {
    idle: "待機中",
    running: "業務進行中",
    rework: "差戻し対応中",
    parallel: "上下巻 並列確保中",
    timer: "模擬通知待機（タイマー稼働中）",
    completed: "全案件完了（閲覧ラウンジ）",
  };
  summaryEl.textContent = `${stageLabels[s.stage] ?? "稼働中"} — 進行中 ${s.running}件 / 完了 ${s.completed}件 / 稼働トークン ${s.activeTokens}`;
}

function initLibrarySim() {
  const canvas = el("librarySimCanvas");
  if (!canvas) return;
  librarySim = new LibraryPixelSim(canvas, {
    onSelectActor: async (actor) => {
      if (!actor?.instanceId) return;
      state.selectedInstanceId = actor.instanceId;
      if (actor.completed || actor.role === "timer") {
        setActiveTab("instances");
        renderInstances();
        updateLibrarySim();
        showStatus(`案件 ${actor.instanceId}（${actor.actionLabel}）を選択しました。`);
        return;
      }
      if (ROLE_CATALOG.some((r) => r.id === actor.role)) {
        state.currentRole = actor.role;
        state.worklistPage = 0;
        state.worklistFocus = { instanceId: actor.instanceId, nodeId: actor.nodeId, activationId: actor.activationId };
        el("roleSelect").value = actor.role;
        state.workItems = [];
        renderWorkItems();
      }
      await refreshAll();
      setActiveTab("inbox");
      showStatus(`案件 ${actor.instanceId} の「${actor.actionLabel}」（${actor.role}）を表示しました。`);
    },
  });
  updateLibrarySim();
}

function setAutoDemoUi(running) {
  autoDemoActive = running;
  const btn = el("btnSimAutoDemo");
  const canvas = el("librarySimCanvas");
  if (btn) {
    btn.textContent = running ? "■ 自動デモ停止" : "▶ 自動デモ";
    btn.setAttribute("aria-pressed", running ? "true" : "false");
    btn.classList.toggle("btn-danger", running);
    btn.classList.toggle("btn-accent", !running);
  }
  if (canvas) {
    canvas.dataset.simAutoDemo = running ? "true" : "false";
  }
}

function stopAutoDemo({ silent = false } = {}) {
  autoDemoRunId += 1;
  if (autoDemoActive) {
    setAutoDemoUi(false);
    if (!silent) {
      showStatus("自動デモを停止しました。");
    }
  }
}

function sleepDemo(ms, runId) {
  return new Promise((resolve) => {
    setTimeout(() => resolve(runId === autoDemoRunId), ms);
  });
}

async function startAutoDemo() {
  if (!runtime || !store) return;
  const runId = ++autoDemoRunId;
  setAutoDemoUi(true);

  const body = el("librarySimBody");
  const collapseBtn = el("btnSimCollapse");
  if (body?.hidden) {
    body.hidden = false;
    if (collapseBtn) {
      collapseBtn.textContent = "折りたたむ";
      collapseBtn.setAttribute("aria-expanded", "true");
    }
  }
  if (librarySim && !librarySim.isPlaying()) {
    librarySim.start();
    const playBtn = el("btnSimTogglePlay");
    if (playBtn) {
      playBtn.textContent = "一時停止";
      playBtn.setAttribute("aria-pressed", "false");
    }
  }

  try {
    let targetDef = state.definitions.find((d) => d.processId === "library_batch_reservation");
    if (!targetDef) {
      const deployed = await runtime.deployDefinition({
        xml: LIBRARY_BATCH_RESERVATION_XML,
        label: "上下巻の一括予約",
      });
      if (!deployed.ok) {
        throw new Error("自動デモ用の定義配備に失敗しました。");
      }
      targetDef = deployed.definition;
      await refreshAll();
    }

    const bookTitle = AUTO_DEMO_BOOKS[autoDemoSeq % AUTO_DEMO_BOOKS.length];
    autoDemoSeq += 1;

    const started = await runtime.startInstance({
      definitionVersionId: targetDef.definitionVersionId,
      actor: "auto-demo-patron",
    });
    if (!started.ok) {
      throw new Error(started.error_message || "案件の開始に失敗しました。");
    }

    const instanceId = started.instance.instance_id;
    state.selectedInstanceId = instanceId;
    showStatus(`自動デモ開始: 「${bookTitle}」（${instanceId}）の予約申込から貸出完了まで自動進行します。`);
    await refreshAll();

    const stepWait = async (ms) => {
      const ok = await sleepDemo(ms, runId);
      return ok;
    };

    const completeNode = async (nodeId, role, input) => {
      const inst = await store.getInstance(instanceId);
      const item = inst?.work_items?.find((w) => w.status === "open" && w.node_id === nodeId);
      if (!item) return false;
      const res = await runtime.completeWorkItem({
        instanceId,
        activationId: item.activation_id,
        actor: `auto-demo-${role}`,
        actorRole: role,
        input,
      });
      if (!res.ok) {
        throw new Error(res.error_message || `${nodeId} の完了に失敗しました。`);
      }
      await refreshAll();
      return true;
    };

    if (!(await stepWait(1600))) return;
    await completeNode("submitReservation", "patron", {
      patronCardNo: `M-2026-${String(100 + autoDemoSeq).padStart(4, "0")}`,
      bookTitle,
      pickupBranch: "中央館",
      requestNote: "自動デモ予約",
    });

    if (!(await stepWait(1700))) return;
    await completeNode("reviewRequest", "library.counter", {
      reviewDecision: "accept",
      revisionReason: "確認済み（自動デモ）",
    });

    if (!(await stepWait(2000))) return;
    await completeNode("reserveUpperVolume", "library.upper", {
      upperVolumeReady: true,
      upperShelfCode: "010-M-1",
      upperNote: "上巻確保（自動デモ）",
    });

    if (!(await stepWait(1800))) return;
    await completeNode("reserveLowerVolume", "library.lower", {
      lowerVolumeReady: true,
      lowerShelfCode: "010-M-2",
      lowerNote: "下巻確保（自動デモ）",
    });

    // Wait for the PT10S notification timer to fire naturally
    for (let i = 0; i < 30; i += 1) {
      if (!(await stepWait(500))) return;
      const tick = await runtime.tickDueTimers();
      if (tick.fired.length > 0) {
        await refreshAll();
      } else {
        updateLibrarySim();
      }
      const inst = await store.getInstance(instanceId);
      if (inst?.work_items?.some((w) => w.status === "open" && w.node_id === "notifyReady")) {
        break;
      }
    }

    if (!(await stepWait(1500))) return;
    await completeNode("notifyReady", "library.counter", {
      noticeChannel: "マイページ表示",
      holdShelfNo: "R-12",
    });

    if (!(await stepWait(1700))) return;
    await completeNode("checkoutBooks", "library.counter", {
      checkoutVerified: true,
      loanDays: 14,
      checkoutNote: "貸出完了（自動デモ）",
    });

    if (runId === autoDemoRunId) {
      setAutoDemoUi(false);
      showStatus(`自動デモを完了しました（案件 ${instanceId}）。もう一度押すと新しい案件で再生できます。`);
    }
  } catch (err) {
    if (runId === autoDemoRunId) {
      setAutoDemoUi(false);
      showStatus(`自動デモでエラーが発生しました: ${err.message}`, { isError: true });
    }
  }
}

const refreshController = createWorklistRefreshController({
  getRole: () => state.currentRole,
  fetchSnapshot: async ({ role, status }) => {
    const [definitions, instances, workItems, archivedSummary] = await Promise.all([
      store.listDefinitions(),
      store.listInstances(),
      store.listWorkItems({ role, status }),
      store.getArchivedSummary(),
    ]);
    return { definitions, instances, workItems, archivedSummary };
  },
  onCommit: ({ definitions, instances, workItems, archivedSummary }) => {
    state.definitions = definitions;
    state.instances = instances;
    state.workItems = workItems;
    state.archivedSummary = archivedSummary;

    renderArchiveBanner();
    renderDeployedDefinitions();
    renderWorkItems();
    state.worklistFocus = null;
    renderInstances();
    updateLibrarySim();
  },
  onClearWorkItems: () => {
    state.workItems = [];
    state.worklistFocus = null;
    renderWorkItems();
  },
  onError: (err) => {
    showStatus(`作業一覧の更新に失敗しました: ${err?.message ?? err}`, { isError: true });
  },
});

async function refreshAll() {
  if (!store) return;
  return refreshController.refresh();
}

function setActiveTab(tabName) {
  state.activeTab = tabName;
  for (const btn of document.querySelectorAll(".tab-btn")) {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  }
  for (const panel of document.querySelectorAll(".tab-panel")) {
    const active = panel.id === `tab-${tabName}`;
    panel.hidden = !active;
    panel.classList.toggle("active", active);
  }
}

function collectFormValues(formEl, formSpec) {
  const result = {};
  for (const field of formSpec.fields) {
    const input = formEl.elements.namedItem(field.name);
    if (!input) continue;
    if (field.type === "boolean") {
      result[field.name] = Boolean(input.checked);
    } else if (field.type === "integer") {
      const parsed = Number.parseInt(input.value, 10);
      if (Number.isNaN(parsed)) {
        throw new Error(`${field.label} は整数で入力してください。`);
      }
      result[field.name] = parsed;
    } else {
      const val = String(input.value ?? "").trim();
      if (field.required && !val) {
        throw new Error(`${field.label} を入力してください。`);
      }
      result[field.name] = val;
    }
  }
  return result;
}

async function runIntegratedSelfTest() {
  const report = el("selfTestReport");
  report.hidden = false;
  report.dataset.selftestStatus = "running";
  report.innerHTML = `<h3>▶ 統合検証を実行中...（隔離DB: <code>${escapeHtml(SELFTEST_DB_NAME)}</code>）</h3>`;

  const steps = [];
  const check = (label, ok, detail = "") => {
    steps.push({ label, ok: Boolean(ok), detail });
    if (!ok) {
      throw new Error(`${label}${detail ? `: ${detail}` : ""}`);
    }
  };

  const testStore = new IndexedDbBpmsStore({
    dbName: SELFTEST_DB_NAME,
    channelName: SELFTEST_CHANNEL_NAME,
  });

  let testNow = Date.now();
  const testRuntime = new BpmsRuntime({
    store: testStore,
    clock: () => testNow,
  });

  try {
    await testStore.clearAll();

    // 1. Deploy default library batch reservation (v1: PT10S)
    const dep1 = await testRuntime.deployDefinition({
      xml: LIBRARY_BATCH_RESERVATION_XML,
      label: "上下巻の一括予約 (v1)",
    });
    check("1. 上下巻の一括予約（v1 / PT10S）を配備", dep1.ok);

    // 2. Start instance
    const started = await testRuntime.startInstance({
      definitionVersionId: dep1.definition.definitionVersionId,
      actor: "patron-selftest",
    });
    check("2. 案件を開始（予約申込が発行される）", started.ok && started.instance.active_nodes.includes("submitReservation"));
    const instanceId = started.instance.instance_id;
    const firstSubmitAct = started.instance.work_items[0].activation_id;

    // 3. Submit reservation -> Review (revise) -> Rework loop
    const sub1 = await testRuntime.completeWorkItem({
      instanceId,
      activationId: firstSubmitAct,
      actor: "patron-selftest",
      actorRole: "patron",
      input: {
        patronCardNo: "M-2026-0142",
        bookTitle: "森の図書館学入門（上・下）",
        pickupBranch: "中央館",
        requestNote: "初回申込",
      },
    });
    check("3. 予約申込を完了し窓口確認へ遷移", sub1.ok && sub1.instance.active_nodes.includes("reviewRequest"));

    const rev1Act = sub1.instance.work_items.find((w) => w.status === "open").activation_id;
    const rev1 = await testRuntime.completeWorkItem({
      instanceId,
      activationId: rev1Act,
      actor: "counter-selftest",
      actorRole: "library.counter",
      input: { reviewDecision: "revise", revisionReason: "受取館の再確認" },
    });
    check("4. 窓口確認で要修正を選択し予約申込へ差戻し", rev1.ok && rev1.instance.active_nodes.includes("submitReservation"));

    // 4. Stale activationId rejected
    const stale = await testRuntime.completeWorkItem({
      instanceId,
      activationId: firstSubmitAct,
      actor: "patron-selftest",
      actorRole: "patron",
      input: { patronCardNo: "M-2026-0142", bookTitle: "stale", pickupBranch: "中央館" },
    });
    check("5. 旧 activationId の再完了を拒否", !stale.ok);

    // 5. Resubmit -> Accept -> Parallel split
    const secondSubmitAct = rev1.instance.work_items.find((w) => w.status === "open").activation_id;
    const sub2 = await testRuntime.completeWorkItem({
      instanceId,
      activationId: secondSubmitAct,
      actor: "patron-selftest",
      actorRole: "patron",
      input: {
        patronCardNo: "M-2026-0142",
        bookTitle: "森の図書館学入門（上・下）",
        pickupBranch: "中央館",
        requestNote: "再提出",
      },
    });
    const rev2Act = sub2.instance.work_items.find((w) => w.status === "open").activation_id;
    const rev2 = await testRuntime.completeWorkItem({
      instanceId,
      activationId: rev2Act,
      actor: "counter-selftest",
      actorRole: "library.counter",
      input: { reviewDecision: "accept", revisionReason: "確認済み" },
    });
    const openAfterAccept = rev2.instance.work_items.filter((w) => w.status === "open");
    check(
      "6. 再提出→受付で上巻・下巻の並列確保へ分岐",
      rev2.ok && openAfterAccept.length === 2,
    );

    // 6. Deploy v2 (PT30S) while v1 instance is running -> verify version pinning
    const v2Xml = LIBRARY_BATCH_RESERVATION_XML.replace("PT10S", "PT30S");
    const dep2 = await testRuntime.deployDefinition({
      xml: v2Xml,
      label: "上下巻の一括予約 (v2 / PT30S)",
    });
    check("7. 実行中案件がある状態で v2 (PT30S) を配備", dep2.ok);

    // 7. Complete upper & lower volumes -> single join -> single PT10S timer
    const upperItem = openAfterAccept.find((w) => w.node_id === "reserveUpperVolume");
    const lowerItem = openAfterAccept.find((w) => w.node_id === "reserveLowerVolume");
    const upperDone = await testRuntime.completeWorkItem({
      instanceId,
      activationId: upperItem.activation_id,
      actor: "upper-selftest",
      actorRole: "library.upper",
      input: { upperVolumeReady: true, upperShelfCode: "010-M-1", upperNote: "確保済み" },
    });
    check("8. 上巻確保のみ完了時点では合流せず待機", upperDone.ok && upperDone.instance.timers.length === 0);

    const lowerDone = await testRuntime.completeWorkItem({
      instanceId,
      activationId: lowerItem.activation_id,
      actor: "lower-selftest",
      actorRole: "library.lower",
      input: { lowerVolumeReady: true, lowerShelfCode: "010-M-2", lowerNote: "確保済み" },
    });
    const timer = lowerDone.instance.timers[0];
    check(
      "9. 両巻完了で1回だけ合流し、旧版固定の PT10S タイマーが1件登録",
      lowerDone.ok &&
        lowerDone.instance.timers.length === 1 &&
        timer.due_at_ms - testNow === 10_000,
    );

    // 8. Timer before 10s does not fire; after 10s fires once
    testNow += 5_000;
    const earlyTick = await testRuntime.tickDueTimers();
    check("10. 10秒未満ではタイマー未発火", earlyTick.fired.length === 0);

    testNow += 6_000;
    const dueTick = await testRuntime.tickDueTimers();
    check("11. 10秒経過後に模擬通知待機タイマーが1回発火", dueTick.fired.length === 1);

    // 9. Notify ready -> Checkout -> Completed
    const afterTimerInst = await testStore.getInstance(instanceId);
    const notifyAct = afterTimerInst.work_items.find((w) => w.status === "open" && w.node_id === "notifyReady")?.activation_id;
    const notified = await testRuntime.completeWorkItem({
      instanceId,
      activationId: notifyAct,
      actor: "counter-selftest",
      actorRole: "library.counter",
      input: { noticeChannel: "マイページ表示", holdShelfNo: "R-12" },
    });
    const checkoutAct = notified.instance.work_items.find((w) => w.status === "open" && w.node_id === "checkoutBooks")?.activation_id;
    const checkedOut = await testRuntime.completeWorkItem({
      instanceId,
      activationId: checkoutAct,
      actor: "counter-selftest",
      actorRole: "library.counter",
      input: { checkoutVerified: true, loanDays: 14, checkoutNote: "貸出完了" },
    });
    check("12. 用意完了案内→窓口貸出で案件完了", checkedOut.ok && checkedOut.instance.status === "completed");

    // 10. Unsupported ScriptTask rejection
    const rejected = await testRuntime.deployDefinition({
      xml: LIBRARY_UNSUPPORTED_SCRIPT_XML,
    });
    check(
      "13. 未対応 ScriptTask 定義を要素ID付きで配備拒否",
      !rejected.ok && rejected.diagnostics.some((d) => d.element_id === "autoCatalogScript"),
    );

    report.dataset.selftestStatus = "passed";
    report.innerHTML = `
      <h3>✅ 統合検証 完了（全 ${steps.length}項目 合格 / 本番DB未変更）</h3>
      <ol class="selftest-steps">
        ${steps.map((s) => `<li class="pass">${escapeHtml(s.label)}</li>`).join("")}
      </ol>
    `;
  } catch (err) {
    report.dataset.selftestStatus = "failed";
    report.innerHTML = `
      <h3>❌ 統合検証 失敗: ${escapeHtml(err.message)}</h3>
      <ol class="selftest-steps">
        ${steps.map((s) => `<li class="${s.ok ? "pass" : "fail"}">${escapeHtml(s.label)}</li>`).join("")}
      </ol>
    `;
  } finally {
    await testStore.close();
  }
}

async function openRestorePreview(bundle) {
  const inspection = await store.inspectBackup(bundle);
  const body = el("restorePreviewBody");
  const confirmBtn = el("btnConfirmRestore");

  if (!inspection.ok) {
    state.pendingRestoreBundle = null;
    confirmBtn.disabled = true;
    const diags = Array.isArray(inspection.definitionDiagnostics) ? inspection.definitionDiagnostics : [];
    const receiptDiags = (Array.isArray(inspection.receiptDiagnostics) ? inspection.receiptDiagnostics : []).filter(
      (d) => d && typeof d === "object",
    );
    const missingParentRefs = (Array.isArray(inspection.missingReferences) ? inspection.missingReferences : []).filter(
      (m) => m && typeof m.code === "string" && typeof m.reason === "string",
    );
    const structuredReasons = new Set([
      ...diags.map((d) => d?.reason).filter((r) => typeof r === "string"),
      ...receiptDiags.map((d) => d?.reason).filter((r) => typeof r === "string"),
      ...missingParentRefs.map((m) => m?.reason).filter((r) => typeof r === "string"),
    ]);
    const otherErrors = (Array.isArray(inspection.errors) ? inspection.errors : []).filter(
      (e) => !structuredReasons.has(e),
    );
    const diagItems = [
      ...diags.map(
        (d) =>
          `<li><code>${escapeHtml(d.definitionVersionId || "-")}</code> / <code>${escapeHtml(d.element_id || "-")}</code> [${escapeHtml(d.code)}]: ${escapeHtml(d.reason)}</li>`,
      ),
      ...receiptDiags.map(
        (d) =>
          `<li><code>${escapeHtml(d.store || "receipts")}</code> / <code>${escapeHtml(d.instanceId || "-")}</code> / <code>${escapeHtml(d.commandId || "-")}</code> / <code>${escapeHtml(d.field || "-")}</code> [${escapeHtml(d.code || "-")}]: ${escapeHtml(d.reason)}</li>`,
      ),
      ...missingParentRefs.map(
        (m) =>
          `<li><code>${escapeHtml(m.store || "-")}</code> / <code>${escapeHtml(m.instanceId || "-")}</code> [${escapeHtml(m.code)}]: ${escapeHtml(m.reason)}</li>`,
      ),
      ...otherErrors.map((e) => `<li>${escapeHtml(e)}</li>`),
    ].join("");
    body.innerHTML = `
      <strong style="color:#991b1b;">バックアップファイルに問題があるため復元できません:</strong>
      <ul class="diag-list">${diagItems}</ul>
    `;
  } else {
    state.pendingRestoreBundle = bundle;
    confirmBtn.disabled = false;
    const archivedNote =
      inspection.legacyArchiveCounts.definitions > 0 || inspection.legacyArchiveCounts.instances > 0
        ? `<li>以前のサンプルの退避対象: 定義 ${inspection.legacyArchiveCounts.definitions}件 / 案件 ${inspection.legacyArchiveCounts.instances}件（通常一覧には混入せず退避ストアへ分離）</li>`
        : "";
    const versionCollisionNote =
      Array.isArray(inspection.versionCollisions) && inspection.versionCollisions.length > 0
        ? `<li>同版番号の別定義併存（別DB由来・完全な definitionVersionId で区別して両方保持）: ${inspection.versionCollisions
            .map(
              (c) =>
                `<code>${escapeHtml(c.processId)}</code> v${escapeHtml(c.version)} (<code>${escapeHtml(c.incomingDefinitionVersionId)}</code> / <code>${escapeHtml(c.existingDefinitionVersionId)}</code>)`,
            )
            .join("、")}</li>`
        : "";
    const conflictNote =
      inspection.conflicts.length > 0
        ? `<li>既存レコードとのID重複（安全のため既存データを保持・スキップ）: ${inspection.conflicts.length}件</li>`
        : "";
    const warningNote =
      inspection.warnings.length > 0
        ? `<li>注意事項: ${escapeHtml(inspection.warnings.join(" / "))}</li>`
        : "";
    body.innerHTML = `
      <ul>
        <li>取り込み対象の定義: ${inspection.counts.definitions}件</li>
        <li>取り込み対象の案件: ${inspection.counts.instances}件</li>
        <li>取り込み対象のローカル監査ログ: ${inspection.counts.journal}件</li>
        <li>既に同一内容のため変更なし: ${inspection.unchangedCount}件</li>
        ${archivedNote}
        ${versionCollisionNote}
        ${conflictNote}
        ${warningNote}
      </ul>
    `;
  }
  el("restoreModal").hidden = false;
}

function closeRestoreModal() {
  state.pendingRestoreBundle = null;
  el("restoreModal").hidden = true;
}

function bindEvents() {
  el("roleSelect").addEventListener("change", async (ev) => {
    state.currentRole = ev.target.value;
    state.worklistPage = 0;
    state.worklistFocus = null;
    state.workItems = [];
    renderWorkItems();
    await refreshAll();
  });

  el("worklistPrev").addEventListener("click", () => {
    state.worklistFocus = null;
    state.worklistPage -= 1;
    renderWorkItems();
  });
  el("worklistNext").addEventListener("click", () => {
    state.worklistFocus = null;
    state.worklistPage += 1;
    renderWorkItems();
  });

  for (const btn of document.querySelectorAll(".tab-btn")) {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  }

  el("templateList").addEventListener("click", (ev) => {
    const card = ev.target.closest("[data-template-key]");
    if (!card) return;
    const tpl = BUILTIN_DEFINITIONS.find((t) => t.key === card.dataset.templateKey);
    if (!tpl) return;
    el("xmlInput").value = tpl.xml;
    el("defLabelInput").value = "";
    el("validationOutput").hidden = true;
    renderXmlPreview();
  });

  el("xmlInput").addEventListener("input", () => renderXmlPreview());

  el("bpmnFileInput").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    el("xmlInput").value = await file.text();
    renderXmlPreview();
    ev.target.value = "";
  });

  el("btnPreviewBpmn").addEventListener("click", () => {
    state.previewMode = "bpmn";
    el("btnPreviewBpmn").classList.add("active");
    el("btnPreviewFlow").classList.remove("active");
    renderXmlPreview();
  });

  el("btnPreviewFlow").addEventListener("click", () => {
    state.previewMode = "flow";
    el("btnPreviewFlow").classList.add("active");
    el("btnPreviewBpmn").classList.remove("active");
    renderXmlPreview();
  });

  el("btnInstBpmn").addEventListener("click", () => {
    state.instanceViewMode = "bpmn";
    el("btnInstBpmn").classList.add("active");
    el("btnInstFlow").classList.remove("active");
    renderInstanceDetail();
  });

  el("btnInstFlow").addEventListener("click", () => {
    state.instanceViewMode = "flow";
    el("btnInstFlow").classList.add("active");
    el("btnInstBpmn").classList.remove("active");
    renderInstanceDetail();
  });

  el("btnValidate").addEventListener("click", () => {
    const result = runtime.validateDefinition(el("xmlInput").value);
    renderValidationOutput(result);
  });

  el("btnDeploy").addEventListener("click", async () => {
    const res = await runtime.deployDefinition({
      xml: el("xmlInput").value,
      label: el("defLabelInput").value.trim(),
    });
    renderValidationOutput(res.ok ? { ok: true, ir: res.definition.ir } : res);
    if (res.ok) {
      showStatus(`定義「${res.definition.name}」(${res.definition.definitionVersionId}) を配備しました。`);
      await refreshAll();
    } else {
      showStatus("定義の検証に失敗したため配備を中止しました。", { isError: true });
    }
  });

  el("deployedList").addEventListener("click", async (ev) => {
    const btn = ev.target.closest("[data-action]");
    if (!btn) return;
    const defId = btn.dataset.defId;
    const action = btn.dataset.action;

    if (action === "start-instance") {
      const started = await runtime.startInstance({
        definitionVersionId: defId,
        actor: `local-${state.currentRole}`,
      });
      if (!started.ok) {
        showStatus(`案件開始に失敗しました: ${started.error_message}`, { isError: true });
        return;
      }
      state.selectedInstanceId = started.instance.instance_id;
      state.worklistPage = 0;
      state.worklistFocus = { instanceId: started.instance.instance_id };
      showStatus(`案件 ${started.instance.instance_id} を開始しました。`);
      await refreshAll();
      setActiveTab("inbox");
      return;
    }

    if (action === "load-def-xml") {
      const def = state.definitions.find((d) => d.definitionVersionId === defId);
      if (def) {
        el("xmlInput").value = def.xml;
        el("defLabelInput").value = def.name;
        renderXmlPreview();
      }
      return;
    }

    if (action === "delete-def") {
      if (!window.confirm(`定義 ${defId} を一覧から削除しますか？`)) return;
      await store.deleteDefinition(defId);
      showStatus(`定義 ${defId} を削除しました。`);
      await refreshAll();
    }
  });

  el("workItemList").addEventListener("click", async (ev) => {
    const btn = ev.target.closest('[data-action="claim-work"]');
    if (!btn) return;
    const res = await runtime.claimWorkItem({
      instanceId: btn.dataset.instanceId,
      activationId: btn.dataset.activationId,
      actor: `local-${state.currentRole}`,
      actorRole: state.currentRole,
    });
    if (!res.ok) {
      showStatus(`担当引受に失敗しました: ${res.error_message}`, { isError: true });
      return;
    }
    showStatus("作業の担当を引き受けました。");
    await refreshAll();
  });

  el("workItemList").addEventListener("submit", async (ev) => {
    const formEl = ev.target.closest(".work-form");
    if (!formEl) return;
    ev.preventDefault();
    const formSpec = FORM_REGISTRY[formEl.dataset.formRef];
    if (!formSpec) return;

    let input;
    try {
      input = collectFormValues(formEl, formSpec);
    } catch (err) {
      showStatus(err.message, { isError: true });
      return;
    }

    const res = await runtime.completeWorkItem({
      instanceId: formEl.dataset.instanceId,
      activationId: formEl.dataset.activationId,
      actor: `local-${state.currentRole}`,
      actorRole: state.currentRole,
      input,
    });
    if (!res.ok) {
      showStatus(`作業完了に失敗しました: ${res.error_message}`, { isError: true });
      return;
    }
    state.selectedInstanceId = res.instance.instance_id;
    state.worklistFocus = { instanceId: res.instance.instance_id };
    showStatus(`案件 ${res.instance.instance_id} の作業を完了しました（状態: ${res.instance.status}）。`);
    await refreshAll();
  });

  el("instanceList").addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-select-instance]");
    if (!btn) return;
    state.selectedInstanceId = btn.dataset.selectInstance;
    renderInstances();
    updateLibrarySim();
  });

  el("btnSimAutoDemo")?.addEventListener("click", () => {
    if (autoDemoActive) {
      stopAutoDemo();
    } else {
      startAutoDemo();
    }
  });

  el("btnSimTogglePlay")?.addEventListener("click", () => {
    if (!librarySim) return;
    const playing = librarySim.togglePlay();
    const btn = el("btnSimTogglePlay");
    btn.textContent = playing ? "一時停止" : "再生";
    btn.setAttribute("aria-pressed", playing ? "false" : "true");
  });

  el("btnSimDiagramBpmn")?.addEventListener("click", () => {
    state.simDiagramMode = "bpmn";
    el("btnSimDiagramBpmn").classList.add("active");
    el("btnSimDiagramFlow")?.classList.remove("active");
    renderSimBpmnDiagram();
  });

  el("btnSimDiagramFlow")?.addEventListener("click", () => {
    state.simDiagramMode = "flow";
    el("btnSimDiagramFlow").classList.add("active");
    el("btnSimDiagramBpmn")?.classList.remove("active");
    renderSimBpmnDiagram();
  });

  el("btnSimCollapse")?.addEventListener("click", () => {
    const body = el("librarySimBody");
    const btn = el("btnSimCollapse");
    if (!body || !btn) return;
    const collapsed = !body.hidden;
    body.hidden = collapsed;
    btn.textContent = collapsed ? "展開する" : "折りたたむ";
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
  });

  el("btnSelfTest").addEventListener("click", () => runIntegratedSelfTest());

  el("btnExport").addEventListener("click", async () => {
    const bundle = await store.exportBackup();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    downloadJson(`bpms-backup-${stamp}.json`, bundle);
    showStatus(`バックアップを出力しました（定義 ${bundle.definitions.length}件 / 案件 ${bundle.instances.length}件）。`);
  });

  el("btnImport").addEventListener("click", () => el("importFile").click());

  el("importFile").addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    ev.target.value = "";
    try {
      const parsed = JSON.parse(await file.text());
      await openRestorePreview(parsed);
    } catch (err) {
      showStatus(`バックアップ JSON の読込に失敗しました: ${err.message}`, { isError: true });
    }
  });

  el("btnCancelRestore").addEventListener("click", () => closeRestoreModal());

  el("btnConfirmRestore").addEventListener("click", async () => {
    if (!state.pendingRestoreBundle) return;
    try {
      const res = await store.importBackup(state.pendingRestoreBundle);
      closeRestoreModal();
      showStatus(
        `バックアップを復元しました（定義 ${res.definitions}件 / 案件 ${res.instances}件 / 退避分離 ${res.archivedDefinitions}件）。`,
      );
      await refreshAll();
    } catch (err) {
      showStatus(`復元に失敗しました: ${err.message}`, { isError: true });
    }
  });

  el("btnExportArchive").addEventListener("click", async () => {
    const exported = await store.exportArchivedLegacy();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    downloadJson(`bpms-legacy-archive-${stamp}.json`, exported);
    showStatus(`退避データ（${exported.total}レコード）を JSON 出力しました。`);
  });

  el("btnPurgeArchive").addEventListener("click", async () => {
    if (!window.confirm("以前のサンプルの退避データを完全に削除しますか？この操作は取り消せません。")) {
      return;
    }
    const res = await store.purgeArchivedLegacy();
    showStatus(`退避データ（${res.purged}レコード）を削除しました。`);
    await refreshAll();
  });

  el("btnRetryDb").addEventListener("click", () => {
    hideDbError();
    initializeApp();
  });
}

async function initializeApp() {
  if (tickTimerId) {
    clearInterval(tickTimerId);
    tickTimerId = null;
  }
  if (unsubscribeSync) {
    unsubscribeSync();
    unsubscribeSync = null;
  }
  if (store) {
    await store.close();
  }

  store = new IndexedDbBpmsStore({
    dbName: PRODUCTION_DB_NAME,
    channelName: PRODUCTION_CHANNEL_NAME,
    onBlocked: (err) => {
      showDbError("他のタブでデータベースが開かれています", err.message, { allowRetry: true });
    },
    onVersionChange: () => {
      showDbError(
        "別タブでデータベースが更新されました",
        "最新バージョンへ切り替えるため接続を閉じました。ページを再読み込みまたは再試行してください。",
        { allowRetry: true },
      );
    },
  });

  runtime = new BpmsRuntime({ store });

  try {
    await store.open();
    hideDbError();
  } catch (err) {
    const allowRetry = err?.code !== "db-version-too-new";
    showDbError("データベースを開けませんでした", err.message, { allowRetry });
    return;
  }

  // Run two-phase atomic migration & initial library deployment BEFORE UI render or timer tick
  const initialPrepared = await runtime.prepareDefinitionRecord({
    xml: LIBRARY_BATCH_RESERVATION_XML,
    label: "上下巻の一括予約",
    versionNumber: 1,
  });
  if (!initialPrepared.ok) {
    showDbError("初期定義の準備に失敗しました", JSON.stringify(initialPrepared.diagnostics), {
      allowRetry: true,
    });
    return;
  }

  try {
    await store.runMigration({ initialDefinition: initialPrepared.definition });
  } catch (err) {
    showDbError("データベース移行に失敗しました", err.message, { allowRetry: true });
    return;
  }

  el("xmlInput").value = LIBRARY_BATCH_RESERVATION_XML;
  renderXmlPreview();

  await runtime.tickDueTimers();
  await refreshAll();

  unsubscribeSync = store.onSync(async () => {
    await refreshAll();
  });

  tickTimerId = setInterval(async () => {
    try {
      const tick = await runtime.tickDueTimers();
      if (tick.fired.length > 0) {
        await refreshAll();
      } else {
        const hasPendingTimer = state.instances.some((i) =>
          i.timers?.some((t) => t.status === "pending"),
        );
        if (hasPendingTimer) {
          updateLibrarySim();
        }
        if (state.activeTab === "instances" && state.selectedInstanceId) {
          const current = state.instances.find((i) => i.instance_id === state.selectedInstanceId);
          if (current?.timers?.some((t) => t.status === "pending")) {
            await renderInstanceDetail();
          }
        }
      }
    } catch {
      // Ignore transient timer tick errors when tab closes
    }
  }, 1000);

  state.initialized = true;
}

renderRoleSelector();
renderTemplates();
initLibrarySim();
bindEvents();
initializeApp();
