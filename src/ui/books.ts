import { BOOKS, type Book } from "../data/books";

export { BOOKS, type Book };

const KEY = "kaset99-pustaka-v1";

export function loadUnlocked(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v)
      ? v.filter((x) => typeof x === "number" && x >= 1 && x <= BOOKS.length)
      : [];
  } catch {
    return [];
  }
}

export function saveUnlocked(ids: number[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set(ids)].sort((a, b) => a - b)));
  } catch {
    /* ignore */
  }
}

export function unlockNext(cur: number[], count: number): Book[] {
  const pool = BOOKS.filter((b) => !cur.includes(b.id));
  const out: Book[] = [];
  while (out.length < count && pool.length) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

export const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));

const base = import.meta.env.BASE_URL;

export function coverHTML(b: Book, locked = false) {
  return `<div class="book-card">
    <div class="cover${locked ? " locked" : ""}">
      ${
        locked
          ? `<div class="cover-lock">
               <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                 <rect x="5" y="11" width="14" height="10" rx="2"/>
                 <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
               </svg>
               <span>ARSIP #${String(b.id).padStart(2, "0")}</span>
             </div>`
          : `<img class="cover-img" src="${base}covers/${String(b.id).padStart(2, "0")}.jpg" alt="Sampul ${esc(b.title)}" decoding="async" draggable="false" />`
      }
    </div>
    ${!locked ? `<div class="cover-cap"><b>${esc(b.title)}</b><small>${esc(b.author)}</small></div>` : ""}
  </div>`;
}

export function readerHTML(b: Book) {
  return `<div class="reader-wrap" data-close-reader>
    <div class="reader" role="dialog" aria-label="${esc(b.title)}">
      <div class="reader-grip"></div>
      <button class="round-btn reader-x" aria-label="Tutup" data-close-reader>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
          <path d="M6 6l12 12M18 6L6 18"/>
        </svg>
      </button>
      <div class="reader-head">
        ${coverHTML(b)}
        <div class="reader-meta">
          <span class="tag">${esc(b.category)}</span>
          <h2>${esc(b.title)}</h2>
          <p class="author">${esc(b.author)} · ${b.year}</p>
          <p class="summary">${esc(b.summary)}</p>
        </div>
      </div>
      <div class="reader-chaps">
        ${b.chapters
          .map(
            (ch, idx) => `<article class="chap">
              <div class="chap-n">BAB ${String(idx + 1).padStart(2, "0")}</div>
              <h3>${esc(ch.title)}</h3>
              <p>${esc(ch.body)}</p>
            </article>`
          )
          .join("")}
      </div>
    </div>
  </div>`;
}

export function vaultHTML(unlocked: number[]) {
  const count = unlocked.length;
  return `<section class="vault" id="vault">
    <div class="vault-top">
      <button class="pill-btn" data-vault-back>← Kembali</button>
      <div class="vault-title">
        <b>RAK ARSIP KASET 99</b>
        <small>${count} / ${BOOKS.length} Buku Terbuka</small>
      </div>
      <span class="brand-chip">SEMUAIDE GITHUB</span>
    </div>
    <p class="vault-note">Selesaikan shift 00:00–06:00 untuk membuka 2 buku baru (3 di Kaset Rusak). Kalah tetap menyelamatkan 1 buku penghibur.</p>
    <div class="vault-grid">
      ${BOOKS.map((b) => {
        const isOpen = unlocked.includes(b.id);
        return `<button class="vault-item${isOpen ? " is-open" : ""}" ${isOpen ? `data-book="${b.id}"` : "disabled"}>
          ${coverHTML(b, !isOpen)}
        </button>`;
      }).join("")}
    </div>
  </section>`;
}
