export const SIM_WIDTH = 480;
export const SIM_HEIGHT = 300;

export const SIM_ZONES = Object.freeze({
  kiosk: {
    id: "kiosk",
    label: "予約端末",
    gx: 1.5,
    gy: 5.3,
    color: "#3b82f6",
    rugColor: "#dbeafe",
    role: "patron",
  },
  counter: {
    id: "counter",
    label: "窓口カウンター",
    gx: 4.4,
    gy: 5.2,
    color: "#1f6f54",
    rugColor: "#d1fae5",
    role: "library.counter",
  },
  upperShelf: {
    id: "upperShelf",
    label: "上巻・一般書架",
    gx: 1.8,
    gy: 1.9,
    color: "#0f766e",
    rugColor: "#ccfbf1",
    role: "library.upper",
  },
  lowerShelf: {
    id: "lowerShelf",
    label: "下巻書架",
    gx: 5.2,
    gy: 1.9,
    color: "#c2410c",
    rugColor: "#ffedd5",
    role: "library.lower",
  },
  holdShelf: {
    id: "holdShelf",
    label: "予約受取棚",
    gx: 7.4,
    gy: 3.1,
    color: "#d97706",
    rugColor: "#fef3c7",
    role: "library.counter",
  },
  transferDock: {
    id: "transferDock",
    label: "他館連絡口",
    gx: 8.1,
    gy: 1.6,
    color: "#7c3aed",
    rugColor: "#ede9fe",
    role: "library.counter",
  },
  returnDrop: {
    id: "returnDrop",
    label: "返却ポスト",
    gx: 7.4,
    gy: 5.5,
    color: "#0284c7",
    rugColor: "#e0f2fe",
    role: "library.counter",
  },
  readingLounge: {
    id: "readingLounge",
    label: "閲覧ラウンジ",
    gx: 4.5,
    gy: 7.2,
    color: "#15803d",
    rugColor: "#dcfce7",
    role: "patron",
  },
});

export const NODE_ZONE_MAP = Object.freeze({
  submitReservation: {
    zoneId: "kiosk",
    role: "patron",
    actionLabel: "予約申込",
    icon: "form",
    carryingBook: false,
  },
  registerReservation: {
    zoneId: "kiosk",
    role: "library.counter",
    actionLabel: "予約受付確認",
    icon: "form",
    carryingBook: false,
  },
  reviewRequest: {
    zoneId: "counter",
    role: "library.counter",
    actionLabel: "窓口確認",
    icon: "review",
    carryingBook: false,
  },
  verifyHoldStatus: {
    zoneId: "counter",
    role: "library.counter",
    actionLabel: "延滞確認",
    icon: "review",
    carryingBook: false,
  },
  reserveUpperVolume: {
    zoneId: "upperShelf",
    role: "library.upper",
    actionLabel: "上巻を確保",
    icon: "book",
    carryingBook: true,
    bookColor: "#0f766e",
  },
  pickLocalShelf: {
    zoneId: "upperShelf",
    role: "library.upper",
    actionLabel: "書架確保",
    icon: "book",
    carryingBook: true,
    bookColor: "#0f766e",
  },
  reserveLowerVolume: {
    zoneId: "lowerShelf",
    role: "library.lower",
    actionLabel: "下巻を確保",
    icon: "book",
    carryingBook: true,
    bookColor: "#c2410c",
  },
  waitNotificationTimer: {
    zoneId: "holdShelf",
    role: "timer",
    actionLabel: "模擬通知待機",
    icon: "timer",
    carryingBook: true,
    bookColor: "#d97706",
  },
  notifyReady: {
    zoneId: "holdShelf",
    role: "library.counter",
    actionLabel: "用意完了案内",
    icon: "bell",
    carryingBook: true,
    bookColor: "#d97706",
  },
  checkoutBooks: {
    zoneId: "counter",
    role: "library.counter",
    actionLabel: "窓口貸出",
    icon: "checkout",
    carryingBook: true,
    bookColor: "#1f6f54",
  },
  checkoutBook: {
    zoneId: "counter",
    role: "library.counter",
    actionLabel: "窓口貸出",
    icon: "checkout",
    carryingBook: true,
    bookColor: "#1f6f54",
  },
  transferFromBranch: {
    zoneId: "transferDock",
    role: "library.counter",
    actionLabel: "他館取寄せ",
    icon: "transfer",
    carryingBook: true,
    bookColor: "#7c3aed",
  },
  confirmReturn: {
    zoneId: "returnDrop",
    role: "library.counter",
    actionLabel: "返却確認",
    icon: "return",
    carryingBook: true,
    bookColor: "#0284c7",
  },
  waitForReturn: {
    zoneId: "returnDrop",
    role: "library.counter",
    actionLabel: "返却待ち確認",
    icon: "return",
    carryingBook: false,
  },
});

const ROLE_PALETTE = Object.freeze({
  patron: {
    coat: "#3b82f6",
    coatDark: "#1d4ed8",
    hair: "#3f2d21",
    skin: "#f6cfa6",
    accent: "#fef08a",
  },
  "library.counter": {
    coat: "#1f6f54",
    coatDark: "#14533e",
    hair: "#24292f",
    skin: "#f4cca3",
    accent: "#ffffff",
  },
  "library.upper": {
    coat: "#0f766e",
    coatDark: "#115e59",
    hair: "#4a3328",
    skin: "#f5cea8",
    accent: "#99f6e4",
  },
  "library.lower": {
    coat: "#c2410c",
    coatDark: "#9a3412",
    hair: "#2c221e",
    skin: "#f2c69c",
    accent: "#fed7aa",
  },
  timer: {
    coat: "#d97706",
    coatDark: "#b45309",
    hair: "#31241c",
    skin: "#f6cfa6",
    accent: "#fef3c7",
  },
});

function hashOffset(seed) {
  let h = 0;
  const str = String(seed ?? "");
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  const dx = (((h & 7) - 3.5) / 10);
  const dy = ((((h >> 3) & 7) - 3.5) / 10);
  return { dx, dy };
}

function getTimerInfo(inst, nodeId, nowMs) {
  const pending = (inst.timers ?? []).find((t) => t.status === "pending" && t.node_id === nodeId);
  if (!pending) return null;
  const totalMs = Math.max(1000, pending.duration_ms || 10_000);
  const remainMs = Math.max(0, pending.due_at_ms - nowMs);
  const progress = Math.max(0, Math.min(1, 1 - remainMs / totalMs));
  return {
    timerId: pending.timer_id,
    dueAtMs: pending.due_at_ms,
    remainSec: Math.ceil(remainMs / 1000),
    progress,
  };
}

/**
 * Build a pure deterministic scene model from BPMS runtime state.
 */
export function buildLibrarySimScene({
  instances = [],
  definitions = [],
  selectedInstanceId = null,
  nowMs = Date.now(),
} = {}) {
  const defMap = new Map(definitions.map((d) => [d.definitionVersionId, d]));
  const runningInstances = instances.filter((i) => i.status !== "completed");
  const completedInstances = instances.filter((i) => i.status === "completed");

  const sortedRunning = [...runningInstances].sort((a, b) => {
    if (a.instance_id === selectedInstanceId) return -1;
    if (b.instance_id === selectedInstanceId) return 1;
    return (b.updated_at_ms ?? 0) - (a.updated_at_ms ?? 0);
  });

  const actors = [];
  const activeZoneSet = new Set();
  let pendingTimers = 0;
  let hasParallel = false;
  let hasRework = false;

  for (const inst of sortedRunning) {
    const activeNodes = Array.isArray(inst.active_nodes) ? inst.active_nodes : [];
    if (activeNodes.length >= 2) {
      hasParallel = true;
    }
    const instRework =
      activeNodes.includes("submitReservation") &&
      ((inst.revision ?? 0) > 1 || inst.variables?.reviewDecision === "revise");
    if (instRework) {
      hasRework = true;
    }

    const def = defMap.get(inst.definition_version_id);
    const title = inst.variables?.bookTitle || def?.name || inst.definition_version_id;

    for (let idx = 0; idx < activeNodes.length; idx += 1) {
      const nodeId = activeNodes[idx];
      const spec = NODE_ZONE_MAP[nodeId] ?? {
        zoneId: "counter",
        role: "library.counter",
        actionLabel: nodeId,
        icon: "review",
        carryingBook: false,
      };
      const zone = SIM_ZONES[spec.zoneId] ?? SIM_ZONES.counter;
      const openItem = (inst.work_items ?? []).find(
        (w) => w.status === "open" && w.node_id === nodeId,
      );
      const timerInfo = getTimerInfo(inst, nodeId, nowMs);
      if (timerInfo) {
        pendingTimers += 1;
      }

      activeZoneSet.add(zone.id);
      const offset = hashOffset(`${inst.instance_id}:${nodeId}:${idx}`);
      const role = openItem?.candidate_role || spec.role;

      actors.push({
        id: `${inst.instance_id}::${nodeId}`,
        instanceId: inst.instance_id,
        nodeId,
        activationId: openItem?.activation_id ?? null,
        zoneId: zone.id,
        role,
        actionLabel: instRework && nodeId === "submitReservation" ? "差戻し再提出" : spec.actionLabel,
        title,
        icon: instRework && nodeId === "submitReservation" ? "rework" : spec.icon,
        carryingBook: Boolean(spec.carryingBook),
        bookColor: spec.bookColor || zone.color,
        gx: zone.gx + offset.dx,
        gy: zone.gy + offset.dy,
        selected: inst.instance_id === selectedInstanceId,
        completed: false,
        ambient: false,
        timer: timerInfo,
      });
    }
  }

  for (const inst of completedInstances.slice(0, 4)) {
    const def = defMap.get(inst.definition_version_id);
    const zone = SIM_ZONES.readingLounge;
    activeZoneSet.add(zone.id);
    const offset = hashOffset(`done:${inst.instance_id}`);
    actors.push({
      id: `${inst.instance_id}::completed`,
      instanceId: inst.instance_id,
      nodeId: "completed",
      zoneId: zone.id,
      role: "patron",
      actionLabel: "貸出完了・閲覧中",
      title: inst.variables?.bookTitle || def?.name || inst.definition_version_id,
      icon: "done",
      carryingBook: true,
      bookColor: "#15803d",
      gx: zone.gx + offset.dx * 1.4,
      gy: zone.gy + offset.dy * 0.9,
      selected: inst.instance_id === selectedInstanceId,
      completed: true,
      ambient: false,
      timer: null,
    });
  }

  if (actors.length === 0) {
    actors.push(
      {
        id: "ambient::counter",
        instanceId: null,
        nodeId: "idle-counter",
        zoneId: "counter",
        role: "library.counter",
        actionLabel: "開館待機中",
        title: "みどり市立図書館",
        icon: "idle",
        carryingBook: false,
        bookColor: "#1f6f54",
        gx: SIM_ZONES.counter.gx,
        gy: SIM_ZONES.counter.gy - 0.15,
        selected: false,
        completed: false,
        ambient: true,
        timer: null,
      },
      {
        id: "ambient::lounge",
        instanceId: null,
        nodeId: "idle-lounge",
        zoneId: "readingLounge",
        role: "patron",
        actionLabel: "館内閲覧中",
        title: "みどり市立図書館",
        icon: "idle",
        carryingBook: true,
        bookColor: "#3b82f6",
        gx: SIM_ZONES.readingLounge.gx - 0.5,
        gy: SIM_ZONES.readingLounge.gy + 0.1,
        selected: false,
        completed: false,
        ambient: true,
        timer: null,
      },
    );
  }

  let stage = "idle";
  if (runningInstances.length > 0) {
    if (pendingTimers > 0) stage = "timer";
    else if (hasParallel) stage = "parallel";
    else if (hasRework) stage = "rework";
    else stage = "running";
  } else if (completedInstances.length > 0) {
    stage = "completed";
  }

  return {
    actors: actors.slice(0, 14),
    activeZones: [...activeZoneSet],
    summary: {
      total: instances.length,
      running: runningInstances.length,
      completed: completedInstances.length,
      activeTokens: runningInstances.reduce((sum, i) => sum + (i.active_nodes?.length ?? 0), 0),
      pendingTimers,
      stage,
    },
  };
}

// --- Isometric 2.5D Pixel Art Renderer ---

const ORIGIN_X = 240;
const ORIGIN_Y = 70;
const TILE_W = 48;
const TILE_H = 24;

function iso(gx, gy, gz = 0) {
  return {
    x: Math.round(ORIGIN_X + (gx - gy) * (TILE_W / 2)),
    y: Math.round(ORIGIN_Y + (gx + gy) * (TILE_H / 2) - gz),
  };
}

function fillPoly(ctx, pts, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  ctx.fill();
}

function strokePoly(ctx, pts, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pts[0].x + 0.5, pts[0].y + 0.5);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i].x + 0.5, pts[i].y + 0.5);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawIsoBox(ctx, gx, gy, w, d, h, colors) {
  const p0 = iso(gx, gy, 0);
  const p1 = iso(gx + w, gy, 0);
  const p2 = iso(gx + w, gy + d, 0);
  const p3 = iso(gx, gy + d, 0);

  const t0 = iso(gx, gy, h);
  const t1 = iso(gx + w, gy, h);
  const t2 = iso(gx + w, gy + d, h);
  const t3 = iso(gx, gy + d, h);

  // Left face (gx -> gx, gy..gy+d)
  fillPoly(ctx, [p3, p2, t2, t3], colors.left);
  // Right face (gx+w, gy..gy+d)
  fillPoly(ctx, [p1, p2, t2, t1], colors.right);
  // Top face
  fillPoly(ctx, [t0, t1, t2, t3], colors.top);

  if (colors.outline) {
    strokePoly(ctx, [t0, t1, t2, t3], colors.outline);
  }
}

function drawBookshelf(ctx, gx, gy, accentBookColors) {
  // Base wooden frame
  drawIsoBox(ctx, gx, gy, 1.5, 0.55, 44, {
    top: "#9c6b3f",
    left: "#6b4423",
    right: "#7f522b",
    outline: "#4c2e16",
  });

  // 3 shelves of pixel books on the front-left face
  for (let shelf = 0; shelf < 3; shelf += 1) {
    const z = 8 + shelf * 12;
    const base = iso(gx + 0.14, gy + 0.55, z);
    for (let b = 0; b < 6; b += 1) {
      const bx = base.x + b * 5;
      const by = base.y + Math.floor(b * 2.5);
      const color = accentBookColors[(shelf * 6 + b) % accentBookColors.length];
      ctx.fillStyle = color;
      ctx.fillRect(bx, by - 8, 4, 8);
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(bx, by - 8, 1, 3);
    }
  }
}

function drawPlant(ctx, gx, gy) {
  drawIsoBox(ctx, gx, gy, 0.55, 0.55, 11, {
    top: "#b45309",
    left: "#92400e",
    right: "#78350f",
  });
  const top = iso(gx + 0.28, gy + 0.28, 13);
  ctx.fillStyle = "#166534";
  ctx.fillRect(top.x - 8, top.y - 11, 16, 11);
  ctx.fillStyle = "#15803d";
  ctx.fillRect(top.x - 6, top.y - 16, 12, 8);
  ctx.fillStyle = "#4ade80";
  ctx.fillRect(top.x - 3, top.y - 14, 5, 3);
}

function drawCounterDesk(ctx, gx, gy) {
  drawIsoBox(ctx, gx, gy, 2.0, 0.75, 20, {
    top: "#d6b084",
    left: "#8c5c34",
    right: "#a67042",
    outline: "#5e3b1f",
  });
  // Green counter mat & pixel monitor
  const mon = iso(gx + 0.75, gy + 0.35, 22);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(mon.x - 7, mon.y - 11, 14, 10);
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(mon.x - 5, mon.y - 9, 10, 6);
  ctx.fillStyle = "#475569";
  ctx.fillRect(mon.x - 2, mon.y - 1, 4, 3);
}

function drawKioskTerminal(ctx, gx, gy, tick) {
  drawIsoBox(ctx, gx, gy, 0.75, 0.75, 28, {
    top: "#e2e8f0",
    left: "#64748b",
    right: "#94a3b8",
    outline: "#334155",
  });
  const scr = iso(gx + 0.38, gy + 0.38, 28);
  ctx.fillStyle = tick % 40 < 20 ? "#38bdf8" : "#60a5fa";
  ctx.fillRect(scr.x - 7, scr.y - 8, 14, 8);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(scr.x - 5, scr.y - 6, 7, 2);
}

function drawHoldShelf(ctx, gx, gy) {
  drawIsoBox(ctx, gx, gy, 1.35, 0.65, 34, {
    top: "#f59e0b",
    left: "#b45309",
    right: "#d97706",
    outline: "#78350f",
  });
  const p = iso(gx + 0.22, gy + 0.65, 18);
  ctx.fillStyle = "#fef3c7";
  ctx.fillRect(p.x, p.y - 6, 16, 4);
  ctx.fillStyle = "#1f6f54";
  ctx.fillRect(p.x + 3, p.y - 17, 8, 6);
}

function drawReturnDrop(ctx, gx, gy) {
  drawIsoBox(ctx, gx, gy, 0.85, 0.75, 22, {
    top: "#38bdf8",
    left: "#0369a1",
    right: "#0284c7",
    outline: "#0c4a6e",
  });
  const slot = iso(gx + 0.42, gy + 0.75, 16);
  ctx.fillStyle = "#082f49";
  ctx.fillRect(slot.x - 6, slot.y - 3, 12, 3);
}

function drawTransferCart(ctx, gx, gy) {
  drawIsoBox(ctx, gx, gy, 1.0, 0.65, 16, {
    top: "#c4b5fd",
    left: "#6d28d9",
    right: "#7c3aed",
    outline: "#4c1d95",
  });
  const top = iso(gx + 0.5, gy + 0.3, 18);
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(top.x - 6, top.y - 6, 12, 5);
}

function drawReadingTable(ctx, gx, gy) {
  drawIsoBox(ctx, gx, gy, 1.8, 1.0, 14, {
    top: "#e7c9a0",
    left: "#9c6b3f",
    right: "#b5804f",
    outline: "#6b4423",
  });
  // Open book on table
  const b = iso(gx + 0.9, gy + 0.5, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(b.x - 7, b.y - 3, 14, 6);
  ctx.fillStyle = "#94a3b8";
  ctx.fillRect(b.x, b.y - 3, 1, 6);
}

function drawStatusIcon(ctx, x, y, icon, timer, tick) {
  const bob = Math.round(Math.sin(tick * 0.14) * 2);
  const iy = y - 42 + bob;

  if (icon === "timer" && timer) {
    // Pixel countdown gauge above actor
    const barW = 36;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(x - 19, iy - 9, barW + 2, 10);
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(x - 18, iy - 8, barW, 8);
    ctx.fillStyle = "#d97706";
    ctx.fillRect(x - 18, iy - 8, Math.max(3, Math.round(barW * timer.progress)), 8);
    return;
  }

  if (icon === "idle") return;

  // Speech bubble
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 9, iy - 9, 18, 14);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(x - 9, iy - 10, 18, 1);
  ctx.fillRect(x - 9, iy + 5, 18, 1);
  ctx.fillRect(x - 10, iy - 9, 1, 14);
  ctx.fillRect(x + 9, iy - 9, 1, 14);
  ctx.fillRect(x - 2, iy + 6, 4, 3);

  if (icon === "rework") {
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(x - 2, iy - 6, 4, 7);
    ctx.fillRect(x - 2, iy + 2, 4, 2);
  } else if (icon === "done") {
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(x - 5, iy - 2, 3, 3);
    ctx.fillRect(x - 2, iy + 1, 3, 3);
    ctx.fillRect(x + 1, iy - 5, 3, 6);
  } else if (icon === "bell") {
    ctx.fillStyle = "#d97706";
    ctx.fillRect(x - 3, iy - 6, 6, 7);
    ctx.fillRect(x - 5, iy, 10, 3);
    ctx.fillRect(x - 2, iy + 3, 4, 2);
  } else if (icon === "book" || icon === "checkout" || icon === "transfer") {
    ctx.fillStyle = "#0f766e";
    ctx.fillRect(x - 5, iy - 6, 10, 9);
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(x - 2, iy - 4, 5, 5);
  } else {
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(x - 5, iy - 6, 10, 2);
    ctx.fillRect(x - 5, iy - 3, 10, 2);
    ctx.fillRect(x - 5, iy, 7, 2);
  }
}

function drawPixelActor(ctx, actor, tick) {
  const pos = iso(actor.renderGx, actor.renderGy, 0);
  const x = pos.x;
  const y = pos.y;
  const palette = ROLE_PALETTE[actor.role] ?? ROLE_PALETTE["library.counter"];
  const walking = actor.moving;
  const stepPhase = walking ? Math.floor(tick / 5) % 2 : 0;
  const bob = walking ? (stepPhase === 0 ? -2 : 0) : Math.floor(tick / 24) % 2 === 0 ? 0 : -1;

  // Selection diamond under selected instance
  if (actor.selected) {
    const pulse = Math.floor(tick / 10) % 2 === 0 ? "#f59e0b" : "#fbbf24";
    strokePoly(
      ctx,
      [
        { x, y: y - 8 },
        { x: x + 16, y },
        { x, y: y + 8 },
        { x: x - 16, y },
      ],
      pulse,
    );
  }

  // Soft ground shadow
  ctx.fillStyle = "rgba(15, 23, 20, 0.24)";
  ctx.fillRect(x - 8, y - 2, 16, 4);

  // Legs (2-frame stride)
  ctx.fillStyle = "#1e293b";
  if (walking) {
    ctx.fillRect(x - 5, y - 8 + (stepPhase === 0 ? -2 : 0), 3, 8);
    ctx.fillRect(x + 2, y - 8 + (stepPhase === 1 ? -2 : 0), 3, 8);
  } else {
    ctx.fillRect(x - 5, y - 8, 3, 8);
    ctx.fillRect(x + 2, y - 8, 3, 8);
  }

  // Torso / apron
  ctx.fillStyle = palette.coatDark;
  ctx.fillRect(x - 8, y - 20 + bob, 16, 12);
  ctx.fillStyle = palette.coat;
  ctx.fillRect(x - 6, y - 20 + bob, 12, 10);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(x - 3, y - 18 + bob, 6, 3);

  // Head
  ctx.fillStyle = palette.skin;
  ctx.fillRect(x - 6, y - 31 + bob, 12, 11);
  // Hair
  ctx.fillStyle = palette.hair;
  ctx.fillRect(x - 6, y - 33 + bob, 12, 5);
  ctx.fillRect(x - 8, y - 30 + bob, 2, 5);
  ctx.fillRect(x + 6, y - 30 + bob, 2, 5);
  // Eyes
  ctx.fillStyle = "#111827";
  ctx.fillRect(x - 3, y - 26 + bob, 2, 3);
  ctx.fillRect(x + 2, y - 26 + bob, 2, 3);

  // Carrying pixel book stack
  if (actor.carryingBook) {
    ctx.fillStyle = actor.bookColor || "#0f766e";
    ctx.fillRect(x + 6, y - 18 + bob, 8, 6);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(x + 7, y - 16 + bob, 6, 2);
  }

  drawStatusIcon(ctx, x, y + bob, actor.icon, actor.timer, tick);

  return {
    actor,
    hitBox: { x: x - 16, y: y - 44, w: 32, h: 48 },
  };
}

export class LibraryPixelSim {
  constructor(canvas, { onSelectActor = null } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onSelectActor = onSelectActor;
    this.canvas.width = SIM_WIDTH;
    this.canvas.height = SIM_HEIGHT;

    this.scene = buildLibrarySimScene();
    this.actorStates = new Map();
    this.hitBoxes = [];
    this.tick = 0;
    this.playing = true;
    this.rafId = null;
    this._boundClick = (ev) => this._handleClick(ev);
    this.canvas.addEventListener("click", this._boundClick);

    this.setScene(this.scene);
    this.renderFrame();
    this.start();
  }

  setScene(scene) {
    this.scene = scene;
    const prevByInstance = new Map();
    for (const prev of this.actorStates.values()) {
      if (prev.instanceId && !prevByInstance.has(prev.instanceId)) {
        prevByInstance.set(prev.instanceId, { gx: prev.renderGx, gy: prev.renderGy });
      }
    }

    const nextIds = new Set();
    for (const actor of scene.actors) {
      nextIds.add(actor.id);
      const prev = this.actorStates.get(actor.id);
      if (prev) {
        Object.assign(prev, actor, {
          targetGx: actor.gx,
          targetGy: actor.gy,
        });
      } else {
        const inherited = actor.instanceId ? prevByInstance.get(actor.instanceId) : null;
        const startGx = inherited ? inherited.gx : actor.ambient ? actor.gx : 0.4;
        const startGy = inherited ? inherited.gy : actor.ambient ? actor.gy : 6.2;
        this.actorStates.set(actor.id, {
          ...actor,
          renderGx: startGx,
          renderGy: startGy,
          targetGx: actor.gx,
          targetGy: actor.gy,
          moving: Math.hypot(actor.gx - startGx, actor.gy - startGy) > 0.04,
        });
      }
    }
    for (const id of [...this.actorStates.keys()]) {
      if (!nextIds.has(id)) {
        this.actorStates.delete(id);
      }
    }

    this.canvas.dataset.simStage = scene.summary.stage;
    this.canvas.dataset.simActors = String(scene.actors.length);
    this.renderFrame();
  }

  start() {
    this.playing = true;
    if (this.rafId !== null) return;
    const loop = () => {
      if (!this.playing) {
        this.rafId = null;
        return;
      }
      this.tick += 1;
      this._stepActors();
      this.renderFrame();
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  pause() {
    this.playing = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.renderFrame();
  }

  togglePlay() {
    if (this.playing) {
      this.pause();
    } else {
      this.start();
    }
    return this.playing;
  }

  isPlaying() {
    return this.playing;
  }

  destroy() {
    this.pause();
    this.canvas.removeEventListener("click", this._boundClick);
  }

  _stepActors() {
    for (const actor of this.actorStates.values()) {
      const dx = actor.targetGx - actor.renderGx;
      const dy = actor.targetGy - actor.renderGy;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.04) {
        const speed = 0.06;
        actor.renderGx += (dx / dist) * Math.min(speed, dist);
        actor.renderGy += (dy / dist) * Math.min(speed, dist);
        actor.moving = true;
      } else {
        actor.renderGx = actor.targetGx;
        actor.renderGy = actor.targetGy;
        actor.moving = false;
      }
    }
  }

  _handleClick(ev) {
    if (!this.onSelectActor) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const cx = ((ev.clientX - rect.left) / rect.width) * SIM_WIDTH;
    const cy = ((ev.clientY - rect.top) / rect.height) * SIM_HEIGHT;

    for (let i = this.hitBoxes.length - 1; i >= 0; i -= 1) {
      const { actor, hitBox } = this.hitBoxes[i];
      if (
        !actor.ambient &&
        cx >= hitBox.x &&
        cx <= hitBox.x + hitBox.w &&
        cy >= hitBox.y &&
        cy <= hitBox.y + hitBox.h
      ) {
        this.onSelectActor(actor);
        return;
      }
    }
  }

  renderFrame() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    // 1. Background sky / sunlit room backdrop
    ctx.fillStyle = "#e6efe9";
    ctx.fillRect(0, 0, SIM_WIDTH, SIM_HEIGHT);

    // Subtle pixel wall backdrop behind the isometric floor
    const wallTop = iso(0, 0, 64);
    const wallLeft = iso(0, 9, 64);
    const wallRight = iso(9, 0, 64);
    const floorTop = iso(0, 0, 0);
    const floorLeft = iso(0, 9, 0);
    const floorRight = iso(9, 0, 0);

    fillPoly(ctx, [wallTop, wallLeft, floorLeft, floorTop], "#d8e3db");
    fillPoly(ctx, [wallTop, wallRight, floorRight, floorTop], "#e4ece6");

    // Library wall wainscot & arched windows with drifting cloud pixel
    const cloudShift = Math.floor((this.tick / 14) % 24);
    for (const wx of [1.8, 5.2]) {
      const w0 = iso(wx, 0, 52);
      const w1 = iso(wx + 1.8, 0, 52);
      const w2 = iso(wx + 1.8, 0, 18);
      const w3 = iso(wx, 0, 18);
      fillPoly(ctx, [w0, w1, w2, w3], "#bae6fd");
      strokePoly(ctx, [w0, w1, w2, w3], "#7c5a3a");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(w0.x + 6 + (cloudShift % 16), w0.y + 12, 9, 3);
    }

    // 2. Isometric 9x9 wood parquet floor
    for (let gx = 0; gx < 9; gx += 1) {
      for (let gy = 0; gy < 9; gy += 1) {
        const p0 = iso(gx, gy, 0);
        const p1 = iso(gx + 1, gy, 0);
        const p2 = iso(gx + 1, gy + 1, 0);
        const p3 = iso(gx, gy + 1, 0);
        const isEven = (gx + gy) % 2 === 0;
        fillPoly(ctx, [p0, p1, p2, p3], isEven ? "#efe4cf" : "#e7d8be");
      }
    }

    // Floor rim shadow (2.5D slab thickness)
    const fBottom = iso(9, 9, 0);
    fillPoly(
      ctx,
      [floorLeft, fBottom, { x: fBottom.x, y: fBottom.y + 8 }, { x: floorLeft.x, y: floorLeft.y + 8 }],
      "#8c6d4f",
    );
    fillPoly(
      ctx,
      [fBottom, floorRight, { x: floorRight.x, y: floorRight.y + 8 }, { x: fBottom.x, y: fBottom.y + 8 }],
      "#73573d",
    );

    // 3. Zone carpets & active-zone highlight
    const activeSet = new Set(this.scene.activeZones ?? []);
    for (const zone of Object.values(SIM_ZONES)) {
      const r0 = iso(zone.gx - 0.85, zone.gy - 0.65, 0);
      const r1 = iso(zone.gx + 0.85, zone.gy - 0.65, 0);
      const r2 = iso(zone.gx + 0.85, zone.gy + 0.65, 0);
      const r3 = iso(zone.gx - 0.85, zone.gy + 0.65, 0);
      fillPoly(ctx, [r0, r1, r2, r3], zone.rugColor);
      if (activeSet.has(zone.id)) {
        const pulse = Math.floor(this.tick / 14) % 2 === 0;
        strokePoly(ctx, [r0, r1, r2, r3], pulse ? zone.color : "#f59e0b");
      }
    }

    // 4. Depth-sorted props & actors (painter's algorithm by gx + gy)
    const drawables = [
      {
        depth: 1.8 + 1.1,
        draw: () =>
          drawBookshelf(ctx, 1.0, 0.9, ["#0f766e", "#14b8a6", "#1d4ed8", "#0284c7", "#38bdf8"]),
      },
      {
        depth: 5.0 + 1.1,
        draw: () =>
          drawBookshelf(ctx, 4.4, 0.9, ["#c2410c", "#ea580c", "#d97706", "#b91c1c", "#f59e0b"]),
      },
      { depth: 7.8 + 1.1, draw: () => drawTransferCart(ctx, 7.6, 0.9) },
      { depth: 7.4 + 2.8, draw: () => drawHoldShelf(ctx, 7.1, 2.5) },
      { depth: 1.2 + 5.0, draw: () => drawKioskTerminal(ctx, 0.8, 4.7, this.tick) },
      { depth: 4.5 + 4.8, draw: () => drawCounterDesk(ctx, 3.6, 4.4) },
      { depth: 7.6 + 5.3, draw: () => drawReturnDrop(ctx, 7.2, 5.1) },
      { depth: 4.6 + 7.1, draw: () => drawReadingTable(ctx, 3.7, 6.7) },
      { depth: 0.6 + 7.8, draw: () => drawPlant(ctx, 0.4, 7.6) },
      { depth: 8.1 + 7.7, draw: () => drawPlant(ctx, 7.9, 7.5) },
    ];

    for (const actor of this.actorStates.values()) {
      drawables.push({
        depth: actor.renderGx + actor.renderGy + 0.15,
        actor,
        draw: () => drawPixelActor(ctx, actor, this.tick),
      });
    }

    drawables.sort((a, b) => a.depth - b.depth);
    this.hitBoxes = [];
    for (const item of drawables) {
      const res = item.draw();
      if (res && res.hitBox) {
        this.hitBoxes.push(res);
      }
    }

    // 5. Crisp pixel HUD sign in top-left corner
    ctx.fillStyle = "rgba(27, 36, 32, 0.78)";
    ctx.fillRect(8, 8, 134, 20);
    ctx.fillStyle = "#1f6f54";
    ctx.fillRect(8, 8, 4, 20);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 10px monospace";
    ctx.fillText("MIDORI LIBRARY 2.5D", 17, 21);
  }
}
