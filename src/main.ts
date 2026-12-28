import "./style.css";
import { loadProfile, levelLabel, type GameMode } from "./game/adaptive";
import { KasetGame, type EndSummary, type HudSnapshot } from "./game/game";
import { ROOMS, type ViewId } from "./game/scene";
import {
  BOOKS,
  coverHTML,
  esc,
  loadUnlocked,
  readerHTML,
  saveUnlocked,
  unlockNext,
  vaultHTML,
  type Book,
} from "./ui/books";

const ui = document.getElementById("ui")!;
const canvas = document.getElementById("gl") as HTMLCanvasElement;
const glitchEl = document.getElementById("vhs-glitch")!;

let selectedMode: GameMode = "shift1999";
let unlocked = loadUnlocked();
let soundOn = true;
let lastEnd: { summary: EndSummary; newBooks: Book[] } | null = null;
let currentHud: HudSnapshot | null = null;

const game = new KasetGame(
  canvas,
  (hud) => {
    currentHud = hud;
    glitchEl.style.opacity = hud.state === "play" ? String(Math.min(0.85, hud.glitchIntensity)) : "0";
    if (hud.state === "play") {
      renderHud(hud);
    }
  },
  (summary) => {
    const count = summary.won ? (summary.mode === "kasetRusak" ? 3 : 2) : 1;
    const newBooks = unlockNext(unlocked, count);
    if (newBooks.length) {
      unlocked = [...unlocked, ...newBooks.map((b) => b.id)];
      saveUnlocked(unlocked);
    }
    lastEnd = { summary, newBooks };
    renderResult();
  }
);

function renderTitle() {
  const prof = loadProfile();
  unlocked = loadUnlocked();
  glitchEl.style.opacity = "0";
  ui.innerHTML = `
    <section class="title-screen" id="title-screen">
      <div class="title-top">
        <span class="rec-badge"><span class="rec-dot"></span>REC · 1999-12-31</span>
        <span class="brand-chip">SEMUAIDE GITHUB</span>
      </div>
      <div class="title-hero">
        <div>
          <div class="title-eyebrow">ARSIP KEAMANAN MALAM · 6 KAMERA 3D</div>
          <h1 class="title-h1">KASET 99</h1>
        </div>
        <p class="title-desc">
          Jaga Pos Keamanan dari <b>00:00 hingga 06:00</b>. Pantau 6 kamera CCTV VHS 3D, pancing entitas mundur lewat interkom, kunci pintu magnetik tepat waktu, dan hemat baterai cadangan.
        </p>
        <div class="adaptive-pill">
          <span>Mesin Adaptif: <b>Lv.${prof.level} · ${esc(levelLabel(prof.level))}</b></span>
          <span>${prof.shiftsWon}/${prof.shiftsPlayed} Shift</span>
        </div>
        <div class="mode-list" role="radiogroup" aria-label="Pilih mode shift">
          <button class="mode-btn${selectedMode === "shift1999" ? " active" : ""}" data-mode="shift1999">
            <b>Shift 1999</b>
            <span>Adaptif penuh 00:00–06:00</span>
          </button>
          <button class="mode-btn${selectedMode === "kasetRusak" ? " active" : ""}" data-mode="kasetRusak">
            <b>Kaset Rusak</b>
            <span>Glitch berat · +3 buku</span>
          </button>
          <button class="mode-btn${selectedMode === "latihan" ? " active" : ""}" data-mode="latihan">
            <b>Arsip Latihan</b>
            <span>Daya lega · radar penuh</span>
          </button>
        </div>
        <div class="title-actions">
          <button class="btn-primary" id="btn-start">▶ MULAI SHIFT</button>
          <button class="btn-secondary" id="btn-vault">📚 RAK (${unlocked.length}/${BOOKS.length})</button>
        </div>
      </div>
    </section>
  `;
}

function renderHud(h: HudSnapshot) {
  let hudEl = document.getElementById("hud-root");
  if (!hudEl) {
    ui.innerHTML = `<section class="hud" id="hud-root"></section>`;
    hudEl = document.getElementById("hud-root")!;
  }

  const room = h.view === "pos" ? null : ROOMS.find((r) => r.id === h.view)!;
  const feedLabel = room
    ? `${room.code} · ${room.name}${h.zoom ? " [1.6×]" : ""}`
    : "POS JAGA · MEJA KEAMANAN";

  const batClass = h.battery <= 20 ? "low" : h.battery <= 45 ? "mid" : "";
  const pipsHTML = [1, 2, 3, 4]
    .map((n) => {
      const cls =
        n <= h.usageBars ? (n >= 4 ? "hot" : n === 3 ? "warn" : "on") : "";
      return `<span class="pip ${cls}"></span>`;
    })
    .join("");

  const camStripHTML = (["pos", "c1", "c2", "c3", "c4", "c5", "c6"] as ViewId[])
    .map((id) => {
      const label = id === "pos" ? "POS" : id.toUpperCase();
      const active = h.view === id ? " active" : "";
      const hasPing = id !== "pos" && h.pingRooms.includes(id);
      return `<button class="cam-btn${active}" data-view="${id}">${label}${
        hasPing ? '<span class="ping-dot"></span>' : ""
      }</button>`;
    })
    .join("");

  const actionRowHTML =
    h.view === "pos"
      ? `
        <button class="act-btn${h.leftLocked ? " locked" : ""}${
          h.dangerLeft ? " danger-pulse" : ""
        }" id="btn-door-left">${h.leftLocked ? "🔓 BUKA KIRI" : "🔒 PINTU KIRI"}</button>
        <button class="act-btn" id="btn-door-check" ${h.blackout ? "disabled" : ""}>🔦 CEK PINTU</button>
        <button class="act-btn${h.rightLocked ? " locked" : ""}${
          h.dangerRight ? " danger-pulse" : ""
        }" id="btn-door-right">${h.rightLocked ? "🔓 BUKA KANAN" : "🔒 PINTU KANAN"}</button>
      `
      : `
        <button class="act-btn" id="btn-lure" ${
          h.lureCooldown > 0 || h.blackout ? "disabled" : ""
        }>${h.lureCooldown > 0 ? `🔊 TUNGGU ${h.lureCooldown}d` : "🔊 PANCING SUARA"}</button>
        <button class="act-btn" id="btn-zoom" ${h.blackout ? "disabled" : ""}>${
          h.zoom ? "🔍 ZOOM 1×" : "🔍 ZOOM 1.6×"
        }</button>
        <button class="act-btn" id="btn-pos">↩ POS JAGA</button>
      `;

  const alertStrip = h.dangerLeft || h.dangerRight || h.observerWarning || h.blackout;

  const mmNode = (id: Exclude<ViewId, "pos">, label: string) => {
    const isCur = h.view === id ? " cur" : "";
    const isPing = h.pingRooms.includes(id) ? " ping" : "";
    return `<span class="mm-node${isCur}${isPing}">${label}</span>`;
  };

  const vhsFrameHTML =
    h.view !== "pos"
      ? `<div class="vhs-frame" aria-hidden="true">
          <div class="vhs-stamp">SP · 1999-12-31 ${h.clockText}:${String(Math.floor((Date.now() / 1000) % 60)).padStart(2, "0")}</div>
          <div class="vhs-minimap">
            <div class="mm-row">${mmNode("c1", "C1")}${mmNode("c6", "C6")}</div>
            <div class="mm-row">${mmNode("c2", "C2")}${mmNode("c4", "C4")}</div>
            <div class="mm-row">${mmNode("c3", "C3")}${mmNode("c5", "C5")}</div>
            <div class="mm-row"><span class="mm-node pos-node">POS JAGA</span></div>
          </div>
        </div>`
      : "";


  hudEl.innerHTML = `
    <div class="hud-top-wrap">
      <div class="hud-top">
        <div class="hud-clock-card">
          <div class="hud-clock">${h.clockText}</div>
          <div class="hud-lv">LV.${h.adaptiveLevel} · ${esc(h.adaptiveLabel)}</div>
        </div>
        <div class="hud-power-card">
          <div class="hud-power-row">
            <span>DAYA ${h.battery}%</span>
            <div class="hud-pips" aria-label="Beban daya">${pipsHTML}</div>
          </div>
          <div class="bat-bar"><div class="bat-fill ${batClass}" style="width:${h.battery}%"></div></div>
        </div>
        <div class="hud-btns">
          <button class="icon-btn" id="btn-sound" aria-label="Suara">${soundOn ? "🔊" : "🔇"}</button>
          <button class="icon-btn" id="btn-exit" aria-label="Keluar">✕</button>
        </div>
      </div>
      <div class="hud-subbar">
        <span class="vhs-feed-tag"><span class="rec-dot"></span>${esc(feedLabel)}</span>
        <span class="brand-chip">SEMUAIDE GITHUB</span>
      </div>
      <div class="toast-stack">
        ${h.adaptiveToast ? `<div class="toast adaptive">${esc(h.adaptiveToast)}</div>` : ""}
        ${h.perkToast ? `<div class="toast">${esc(h.perkToast)}</div>` : ""}
        ${
          h.observerWarning
            ? '<div class="toast danger">⚠ PENGAMAT KASET 99 — Pindah kamera segera!</div>'
            : ""
        }
      </div>
    </div>

    ${vhsFrameHTML}
    <div class="hud-bottom">
      <div class="status-strip${alertStrip ? " alert" : ""}">${esc(h.statusHint)}</div>
      <div class="cam-strip">${camStripHTML}</div>
      <div class="action-row">${actionRowHTML}</div>
    </div>
  `;
}

function renderResult() {
  if (!lastEnd) return;
  const { summary, newBooks } = lastEnd;
  const deltaBadge =
    summary.adaptiveDelta > 0
      ? "▲ POLA ENTITAS NAIK"
      : summary.adaptiveDelta < 0
      ? "▼ RITME DISESUAIKAN"
      : "• POLA STABIL";

  ui.innerHTML = `
    <section class="result-screen" id="result-screen">
      <div class="result-card">
        <div class="result-head">
          <span class="result-tag${summary.won ? "" : " loss"}">${
            summary.won ? "REC 06:00 · SHIFT TUNTAS" : "REC TERPUTUS · " + summary.survivedText
          }</span>
          <h2>${summary.won ? "Pagi Tiba di Gedung 99" : "Kaset 99 Terputus"}</h2>
          <p>${esc(summary.cause)}</p>
        </div>

        <div class="stat-grid">
          <div class="stat-box"><b>${summary.survivedText}</b><span>Waktu</span></div>
          <div class="stat-box"><b>${summary.endBattery}%</b><span>Sisa Daya</span></div>
          <div class="stat-box"><b>${summary.perfectBlocks}</b><span>Blokir</span></div>
          <div class="stat-box"><b>${summary.luresLanded}</b><span>Pancingan</span></div>
        </div>

        <div class="adaptive-report">
          <b>${deltaBadge} · Lv.${summary.newLevel} (${esc(summary.newLabel)})</b><br/>
          ${esc(summary.adaptiveSummary)}
        </div>

        <div class="reward-section">
          <h3>${
            summary.won
              ? "📚 ARSIP BUKU TERBUKA"
              : "📚 BUKU PENGHIBUR DISELAMATKAN"
          } (${unlocked.length}/${BOOKS.length})</h3>
          ${
            newBooks.length
              ? `<div class="reward-grid">
                  ${newBooks
                    .map(
                      (b) => `<button class="reward-item" data-book="${b.id}">${coverHTML(b)}</button>`
                    )
                    .join("")}
                </div>`
              : '<p style="margin:0;font-size:12px;color:#a5bdb0;">Semua 18 buku best-seller sudah terbuka di Rak Arsip!</p>'
          }
        </div>

        <div class="result-actions">
          <button class="btn-primary" id="btn-retry">↻ SHIFT LAGI</button>
          <button class="btn-secondary" id="btn-result-vault">📚 RAK ARSIP</button>
        </div>
        <button class="btn-secondary" id="btn-home" style="width:100%;">⌂ LAYAR UTAMA</button>
      </div>
    </section>
  `;
}

let vaultReturn: "title" | "result" = "title";
function openVault(from: "title" | "result") {
  vaultReturn = from;
  unlocked = loadUnlocked();
  const wrap = document.createElement("div");
  wrap.innerHTML = vaultHTML(unlocked);
  ui.appendChild(wrap.firstElementChild!);
}

function openReader(bookId: number) {
  const b = BOOKS.find((x) => x.id === bookId);
  if (!b) return;
  const wrap = document.createElement("div");
  wrap.innerHTML = readerHTML(b);
  ui.appendChild(wrap.firstElementChild!);
}

// Unified event delegation
ui.addEventListener("click", (ev) => {
  const target = (ev.target as HTMLElement).closest(
    "button, [data-close-reader], [data-vault-back]"
  ) as HTMLElement | null;
  if (!target) return;

  if (target.hasAttribute("data-close-reader")) {
    if (
      target.classList.contains("reader-x") ||
      ev.target === target
    ) {
      target.closest(".reader-wrap")?.remove();
    }
    return;
  }

  if (target.hasAttribute("data-vault-back")) {
    target.closest(".vault")?.remove();
    if (vaultReturn === "title") renderTitle();
    return;
  }

  const bookId = target.getAttribute("data-book");
  if (bookId) {
    openReader(Number(bookId));
    return;
  }

  const modeAttr = target.getAttribute("data-mode") as GameMode | null;
  if (modeAttr) {
    selectedMode = modeAttr;
    renderTitle();
    return;
  }

  const viewAttr = target.getAttribute("data-view") as ViewId | null;
  if (viewAttr) {
    game.setView(viewAttr);
    return;
  }

  switch (target.id) {
    case "btn-start":
      game.start(selectedMode);
      break;
    case "btn-vault":
      openVault("title");
      break;
    case "btn-result-vault":
      openVault("result");
      break;
    case "btn-retry":
      game.start(selectedMode);
      break;
    case "btn-home":
      game.exitToTitle();
      renderTitle();
      break;
    case "btn-door-left":
      game.toggleDoor("left");
      break;
    case "btn-door-right":
      game.toggleDoor("right");
      break;
    case "btn-door-check":
      game.triggerDoorCheck();
      break;
    case "btn-lure":
      game.triggerLure();
      break;
    case "btn-zoom":
      game.toggleZoom();
      break;
    case "btn-pos":
      game.setView("pos");
      break;
    case "btn-sound":
      soundOn = !soundOn;
      game.audio.setEnabled(soundOn);
      if (currentHud) renderHud(currentHud);
      break;
    case "btn-exit":
      game.exitToTitle();
      renderTitle();
      break;
  }
});

// Touch/Mouse drag on canvas to pan camera smoothly
let dragging = false;
let lastX = 0;
canvas.addEventListener("pointerdown", (e) => {
  dragging = true;
  lastX = e.clientX;
});
window.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  lastX = e.clientX;
  game.nudgePan(-dx * 0.0045);
});
window.addEventListener("pointerup", () => {
  dragging = false;
});

// Keyboard shortcuts for desktop testing/play
window.addEventListener("keydown", (e) => {
  if (game.state !== "play") return;
  if (e.key === "a" || e.key === "A") game.toggleDoor("left");
  else if (e.key === "d" || e.key === "D") game.toggleDoor("right");
  else if (e.key === " ") game.triggerDoorCheck();
  else if (e.key === "0" || e.key === "Escape") game.setView("pos");
  else if (e.key >= "1" && e.key <= "6") game.setView(("c" + e.key) as ViewId);
  else if (e.key === "e" || e.key === "E") game.triggerLure();
  else if (e.key === "z" || e.key === "Z") game.toggleZoom();
});

renderTitle();
