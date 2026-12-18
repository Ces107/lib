// Lecturas: a bookcase you read from.
// Drag a spine onto the desk mat: the room zooms in and the book opens with page turns (flip.js),
// its pages drawn by PDF.js onto paper. PDFs and catalogue are AES-GCM encrypted; the key comes from the password.

const $ = (s, r = document) => r.querySelector(s);
const S = crypto.subtle;
const ub = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bu = (u) => { let s = ""; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const keep = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const mb = (b) => (b / 1048576).toFixed(b < 1048576 ? 2 : 1).replace(".", ",") + " MB";
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const decrypt = (key, u) => S.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, key, u.slice(12));

const caseEl = $("#case"), room = $("#room"), desk = $("#desk"), mat = $(".mat"), card = $("#card");
const reader = $("#reader"), box = $("#box"), ribbon = $("#ribbon"), tag = $("#tag"), shade = $(".shade");
const edgeL = $(".edge.l"), edgeR = $(".edge.r"), form = $("#f"), pw = $("#pw");

let KEY = null, CAT = null, BY = {}, ORDER = [];
const COL = {};
// Features in feat/*.js listen to these events (see feat/API.md).
const bus = new EventTarget();
const emit = (type, detail) => { try { bus.dispatchEvent(new CustomEvent(type, { detail })); } catch (e) { console.error(e); } };
const objKeep = (k) => { const v = keep(k, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
const SEEN = objKeep("seen"), OPENS = objKeep("opens");
const BORN = Number(keep("born", 0)) || Date.now();
try { localStorage.setItem("born", String(BORN)); } catch (e) { /* private mode */ }
const READ = new Set(Array.isArray(keep("read", null)) ? keep("read", []) : []);
const POS = (() => { const p = keep("pos", {}); return p && typeof p === "object" && !Array.isArray(p) ? p : {}; })();
const store = () => {
  localStorage.setItem("read", JSON.stringify([...READ]));
  localStorage.setItem("pos", JSON.stringify(POS));
};

// ---------- textures (SVG noise) ----------
const svgUrl = (w, h, body) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)}")`;
const noise = (id, freq, oct, matrix, seed = 1, type = "fractalNoise") =>
  `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="${type}" baseFrequency="${freq}" numOctaves="${oct}" seed="${seed}" stitchTiles="stitch"/>` +
  `<feColorMatrix type="matrix" values="${matrix}"/></filter><rect width="100%" height="100%" filter="url(#${id})"/>`;
const root = document.documentElement.style;
root.setProperty("--grain", svgUrl(220, 220, noise("g", ".9", 3, "0 0 0 0 .32  0 0 0 0 .24  0 0 0 0 .12  0 0 0 .7 -.25")));
root.setProperty("--fox", svgUrl(600, 600, noise("f", ".008", 3, "0 0 0 0 .55  0 0 0 0 .38  0 0 0 0 .15  0 0 0 .9 -.42", 3)));

// Photo textures (CC0, assets/CREDITS.md). Each variable is one or more background layers; the warm veil keeps
// the walnut as light as the drawn version was.
root.setProperty("--woodv", 'url("/assets/tex/walnut-v.jpg") 0 0 / 384px');
root.setProperty("--woodh", 'linear-gradient(rgba(150,95,50,.38), rgba(150,95,50,.38)), url("/assets/tex/walnut-h.jpg") 0 0 / 512px');
root.setProperty("--cloth", 'url("/assets/tex/cloth.jpg") 0 0 / 256px');
root.setProperty("--leather", 'url("/assets/tex/leather.jpg") 0 0 / 384px');

const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3));
function marble(seed, cloth) {
  const cols = ["#ece0c4", cloth, "#c9a45c", "#ece0c4", "#2c3a4a", cloth, "#e4d3ae"].map(rgb);
  const ch = (k) => cols.map((c) => c[k]).join(" ");
  return svgUrl(360, 360,
    `<filter id="m" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency=".006 .022" numOctaves="4" seed="${seed}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="matrix" values=".8 .8 .8 0 0  .8 .8 .8 0 0  .8 .8 .8 0 0  0 0 0 0 1"/>` +
    `<feComponentTransfer><feFuncR type="discrete" tableValues="${ch(0)}"/><feFuncG type="discrete" tableValues="${ch(1)}"/>` +
    `<feFuncB type="discrete" tableValues="${ch(2)}"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#m)"/>`);
}

// Bookcloth [cloth, lettering]
const CLOTH = [
  ["#6e2a26", "#d9b86a"], ["#2d4637", "#d9b86a"], ["#24324a", "#d9b86a"], ["#a5772f", "#2a1e12"],
  ["#4a5058", "#e6dcc4"], ["#d6c8a8", "#3a2a1c"], ["#22201e", "#c9a45c"], ["#2f5a5c", "#e9dcbc"],
  ["#8c3f22", "#ecd9b0"], ["#5b4a2e", "#e2c98e"], ["#3b3d2a", "#d9c38a"], ["#7b6a4e", "#f0e4c8"],
];

// ---------- the bookcase ----------
const small = () => innerWidth < 600;
const short = (o) => { const s = String(o).split(/[:(]|\s[—–-]\s/)[0].trim(); return s.length >= 6 ? s : String(o); };

function dims(x) {
  const k = small() ? 0.78 : 1, h = hash(x.c);
  const n = x.p ? x.p[0] : 40, hp = x.p ? x.p[2] : 700;
  return {
    w: Math.round((10 + Math.sqrt(n) * 3.4) * k),
    h: Math.round((118 + (clamp(hp, 380, 860) - 380) / 480 * 72 + ((h >>> 11) % 9) - 4) * k),
  };
}

function spine(x, d) {
  const { w, h } = dims(x), [bg, ink] = COL[x.c];
  const v = (hash(x.c) >>> 7) % 3, fs = clamp(Math.round(w * 0.42), 9, 15);
  const cls = ["bk", "v" + v];
  if (READ.has(x.c)) cls.push("read"); else if (POS[x.c] > 0) cls.push("prog");
  if (d >= 0) cls.push("in");
  if (READING && READING.c === x.c) cls.push("out");
  return `<div class="${cls.join(" ")}" data-c="${x.c}" tabindex="0" aria-label="${esc(x.o)}" ` +
    `style="--w:${w}px;--h:${h}px;--c:${bg};--t:${ink};--fs:${fs}px${d >= 0 ? `;--d:${d * 14}ms` : ""}">` +
    `<span class="tt">${esc(short(x.o))}</span>${w >= 22 ? `<span class="cd">${x.c}</span>` : ""}<i class="rib"></i><i class="slip"></i></div>`;
}

function layout(anim) {
  const k = small() ? 0.78 : 1, side = small() ? 10 : 18, pad = small() ? 6 : 12;
  root.setProperty("--k", k); root.setProperty("--side", side + "px"); root.setProperty("--pad", pad + "px");
  root.setProperty("--sh", Math.round(214 * k) + "px");
  const W = caseEl.clientWidth - 2 * side - 2 * pad;
  const rows = []; let row = [], used = 0;
  for (const t of ORDER) {
    if (t === null && row.length === 0) continue;
    const w = (t ? dims(t).w : 19) + 2;
    if (used + w > W && row.length) {
      rows.push(row); row = []; used = 0;
      if (t === null) continue;
    }
    row.push(t); used += w;
  }
  if (row.length) rows.push(row);
  for (const r of rows) while (r.length && r[r.length - 1] === null) r.pop();
  while (rows.length < 3) rows.push([]);
  let d = 0;
  physStop();
  caseEl.innerHTML = rows.map((r) => `<div class="shelf"><div class="row">${
    r.map((x) => (x ? spine(x, anim ? d++ : -1) : '<i class="be"></i>')).join("")}</div><div class="plank"></div></div>`).join("");
  if (READING && READING.c && spineEl(READING.c)) physGap(spineEl(READING.c), true);
  emit("layout", { anim });
}

const spineEl = (c) => caseEl.querySelector(`.bk[data-c="${c}"]`);
function marks(c) {
  const el = spineEl(c); if (!el) return;
  el.classList.toggle("read", READ.has(c));
  el.classList.toggle("prog", !READ.has(c) && POS[c] > 0);
}

// ---------- password ----------
async function getKey(pass) {
  const kj = await (await fetch("k.json", { cache: "no-store" })).json();
  const base = await S.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  for (const w of kj.k) {
    const kek = await S.deriveKey({ name: "PBKDF2", salt: ub(w.s), iterations: kj.i, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    try { return new Uint8Array(await decrypt(kek, ub(w.c))); } catch (e) { /* next password slot */ }
  }
  return null;
}

async function start(raw, anim) {
  KEY = await S.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const buf = new Uint8Array(await (await fetch("i.bin", { cache: "no-store" })).arrayBuffer());
  CAT = JSON.parse(new TextDecoder().decode(await decrypt(KEY, buf)));
  BY = Object.fromEntries(CAT.items.map((x) => [x.c, x]));
  ORDER = []; const seen = new Set();
  for (const s of CAT.stages) {
    const xs = s.codes.map((c) => BY[c]).filter((x) => x && !seen.has(x.c));
    if (!xs.length) continue;
    xs.forEach((x) => seen.add(x.c));
    if (ORDER.length) ORDER.push(null);
    ORDER.push(...xs);
  }
  const rest = CAT.items.filter((x) => !seen.has(x.c));
  if (rest.length) { if (ORDER.length) ORDER.push(null); ORDER.push(...rest); }
  let prev = -1;
  for (const x of ORDER) {
    if (!x) continue;
    let i = hash(x.c) % CLOTH.length;
    if (i === prev) i = (i + 1) % CLOTH.length;
    COL[x.c] = CLOTH[i]; prev = i;
  }
  document.body.classList.add("open");
  layout(anim);
  emit("start", { cat: CAT });
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!pw.value || form.classList.contains("busy")) return;
  form.classList.add("busy");
  let raw = null;
  try { raw = await getKey(pw.value); } catch (err) { console.error(err); }
  form.classList.remove("busy");
  if (!raw) { form.classList.remove("bad"); void form.offsetWidth; form.classList.add("bad"); pw.select(); return; }
  localStorage.setItem("k", bu(raw));
  try { await start(raw, true); pw.blur(); }
  catch (err) { console.error(err); localStorage.removeItem("k"); form.classList.add("bad"); }
});

// ---------- library card ----------
let carded = null;
function showCard(el, rect) {
  const x = BY[el.dataset.c]; if (!x) return;
  carded = el;
  card.innerHTML = `<b>${x.c}</b><h3>${esc(x.o)}</h3><p>${esc(x.a)}${x.y ? " · " + esc(x.y) : ""}</p>` +
    `${x.l ? `<p class="rd">${esc(x.l)}</p>` : ""}<p class="mt">${x.p ? x.p[0] + " págs. · " : ""}${mb(x.b)}</p>`;
  card.classList.add("on");
  const r = rect || el.getBoundingClientRect(), cw = card.offsetWidth, ch = card.offsetHeight;
  const left = clamp(r.left + r.width / 2 - cw / 2, 10, innerWidth - cw - 10);
  let top = r.top - ch - 16;
  if (top < 10) top = r.bottom + 16;
  if (!rect) top = Math.max(10, Math.min(top, desk.getBoundingClientRect().top - ch - 10));
  top = clamp(top, 10, innerHeight - ch - 10);
  card.style.left = left + "px"; card.style.top = top + "px";
  desk.classList.add("ask");
}
function hideCard() {
  carded = null; card.classList.remove("on"); desk.classList.remove("ask");
  caseEl.querySelectorAll(".bk.pick").forEach((b) => b.classList.remove("pick"));
}
addEventListener("scroll", () => { if (carded) hideCard(); }, { passive: true });

caseEl.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse" || drag || READING) return;
  const el = e.target.closest(".bk"); if (el && el !== carded) showCard(el);
});
caseEl.addEventListener("pointerout", (e) => {
  if (e.pointerType !== "mouse" || drag) return;
  const el = e.target.closest(".bk");
  if (el && !(e.relatedTarget && el.contains(e.relatedTarget))) hideCard();
});
caseEl.addEventListener("focusin", (e) => { const el = e.target.closest(".bk"); if (el && !drag) showCard(el); });
caseEl.addEventListener("focusout", () => { if (!drag) hideCard(); });
caseEl.addEventListener("keydown", (e) => {
  const el = e.target.closest(".bk");
  if (el && e.key === "Enter" && BY[el.dataset.c]) { e.preventDefault(); openBook(BY[el.dataset.c], null); }
});
caseEl.addEventListener("contextmenu", (e) => { if (e.target.closest(".bk")) e.preventDefault(); });
caseEl.addEventListener("dragstart", (e) => e.preventDefault());

// ---------- dragging a book to the desk ----------
let drag = null;

caseEl.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".bk");
  if (!el || READING || BUSY || drag || e.button > 0 || !BY[el.dataset.c]) return;
  const touch = e.pointerType !== "mouse";
  drag = { el, id: e.pointerId, touch, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, lifted: false, rot: 0, timer: 0 };
  if (touch) drag.timer = setTimeout(() => { if (drag && !drag.lifted) lift(); }, 200);
});

function lift() {
  const d = drag, r = d.el.getBoundingClientRect();
  hideCard();
  const g = d.el.cloneNode(true);
  g.classList.remove("pick", "in", "home", "out", "ph", "lean");
  g.classList.add("ghost");
  g.style.removeProperty("--pr"); g.style.removeProperty("--ps");
  g.removeAttribute("tabindex");
  g.style.left = r.left + "px"; g.style.top = r.top + "px";
  document.body.append(g);
  d.el.classList.add("out");
  physGap(d.el);
  d.ghost = g; d.base = r; d.ox = d.sx - r.left; d.oy = d.sy - r.top; d.lifted = true;
  if (!d.touch) { try { caseEl.setPointerCapture(d.id); } catch (e) { /* pointer already gone */ } }
  moveGhost();
  try { navigator.vibrate && navigator.vibrate(12); } catch (e) { /* not allowed */ }
}

function moveGhost() {
  const d = drag;
  const dx = d.x - d.ox - d.base.left, dy = d.y - d.oy - d.base.top;
  d.ghost.style.transform = `translate(${dx}px, ${dy}px) rotate(${d.rot.toFixed(2)}deg) scale(1.06)`;
  desk.classList.toggle("hot", d.y > desk.getBoundingClientRect().top - 16);
}

addEventListener("pointermove", (e) => {
  const d = drag; if (!d || e.pointerId !== d.id) return;
  const vx = e.clientX - d.x;
  d.x = e.clientX; d.y = e.clientY;
  if (!d.lifted) {
    const dist = Math.hypot(d.x - d.sx, d.y - d.sy);
    if (d.touch) { if (dist > 8) { clearTimeout(d.timer); drag = null; } return; }
    if (dist < 5) return;
    lift();
  }
  d.rot = d.rot * 0.8 + clamp(vx * 0.9, -14, 14) * 0.2;
  moveGhost();
});

addEventListener("pointerup", (e) => {
  const d = drag; if (!d || e.pointerId !== d.id) return;
  clearTimeout(d.timer); drag = null;
  if (!d.lifted) { if (d.touch) tap(d.el); return; }
  const onDesk = d.y > desk.getBoundingClientRect().top - 16;
  desk.classList.remove("hot");
  if (onDesk && !READING && !BUSY) openBook(BY[d.el.dataset.c], d.ghost);
  else flyBack(d);
});

addEventListener("pointercancel", (e) => {
  const d = drag; if (!d || e.pointerId !== d.id) return;
  clearTimeout(d.timer); drag = null;
  desk.classList.remove("hot");
  if (d.lifted) flyBack(d);
});

// While a book is held, the finger must not scroll the page.
document.addEventListener("touchmove", (e) => { if (drag && drag.lifted && e.cancelable) e.preventDefault(); }, { passive: false });

function flyBack(d) {
  const t = d.el.getBoundingClientRect();
  d.ghost.style.transition = "transform .35s cubic-bezier(.3,.7,.3,1), box-shadow .35s";
  d.ghost.style.transform = `translate(${t.left - d.base.left}px, ${t.top - d.base.top}px)`;
  d.ghost.style.boxShadow = "none";
  setTimeout(() => physUngap(), 120);
  setTimeout(() => { d.ghost.remove(); d.el.classList.remove("out"); }, 360);
}

function tap(el) {
  if (el.classList.contains("pick")) { hideCard(); return; }
  hideCard(); el.classList.add("pick"); showCard(el);
}
document.addEventListener("pointerdown", (e) => {
  if (carded && !e.target.closest(".bk") && e.pointerType !== "mouse") hideCard();
});

// ---------- reading ----------
let READING = null, BUSY = false, TOK = 0, pf = null, doc = null, G = null, PAGES = [], N = 0;
let pumping = false, again = false, LIB = null, OPT = {}, FSTATE = "read";

function geom(x) {
  const vw = innerWidth, vh = innerHeight;
  const r = x.p && x.p[1] > 0 && x.p[2] > 0 ? x.p[1] / x.p[2] : 0.707;
  const land = vw >= 700 && vw > vh * 0.95;
  const aw = land ? vw * 0.97 - 110 : vw * 0.98, ah = vh * (land ? 0.9 : 0.86);
  const pw = Math.floor(land ? Math.min(aw / 2, ah * r) : Math.min(aw, ah * r));
  const ph = Math.floor(pw / r), bw = land ? pw * 2 : pw;
  return { land, pw, ph, bw, left: Math.round((vw - bw) / 2), top: Math.round((vh - ph) / 2 - (land ? 0 : vh * 0.02)) };
}

function placeBox() {
  Object.assign(box.style, { left: G.left + "px", top: G.top + "px", width: G.bw + "px", height: G.ph + "px" });
  box.style.setProperty("--pw", G.pw + "px");
  box.classList.toggle("land", G.land);
  reader.classList.toggle("land", G.land);
  const bb = Math.max(0, innerHeight - G.top - G.ph);
  reader.style.setProperty("--bl", G.left + "px");
  reader.style.setProperty("--bt", G.top + "px");
  reader.style.setProperty("--bb", bb + "px");
  sizeTray();
}
// tools shrink so all of them fit beside the book
function sizeTray() {
  if (!G) return;
  const n = Math.max(1, $("#tray").children.length);
  const bb = Math.max(0, innerHeight - G.top - G.ph);
  const along = G.land ? innerHeight - G.top - 76 : innerWidth - 96 - innerWidth * 0.27;
  const across = G.land ? G.left - 14 : bb - 12;
  reader.style.setProperty("--tool", Math.round(clamp(Math.min(across, along / n - 6), 22, 56)) + "px");
}

function coverInner(x) {
  return `<div class="in"><small>${esc(x.a)}</small><h2>${esc(x.o)}</h2>${x.y ? `<span>${esc(x.y)}</span>` : ""}<em>${x.c}</em></div>`;
}

function toMat() {
  const m = mat.getBoundingClientRect();
  return `translate(${Math.round(m.left + m.width / 2 - (G.left + G.bw / 2))}px, ${Math.round(m.top + m.height / 2 - (G.top + G.ph / 2))}px) scale(.2)`;
}

async function pdfLib() {
  if (!LIB) {
    LIB = await import("./pdfjs/build/pdf.mjs");
    LIB.GlobalWorkerOptions.workerSrc = new URL("pdfjs/build/pdf.worker.mjs", location.href).href;
  }
  return LIB;
}

function pdfOpts() {
  const web = new URL("pdfjs/web/", location.href).href;
  return { cMapUrl: web + "cmaps/", cMapPacked: true, standardFontDataUrl: web + "standard_fonts/",
    wasmUrl: web + "wasm/", iccUrl: web + "iccs/", isEvalSupported: false };
}

async function fetchPdf(c, onp) {
  const res = await fetch(`f/${c}.bin`);
  if (!res.ok) throw new Error("HTTP " + res.status);
  const total = Number(res.headers.get("content-length")) || 0;
  const rd = res.body.getReader(); const parts = []; let got = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    parts.push(value); got += value.length;
    if (total) onp(Math.min(1, got / total));
  }
  const buf = new Uint8Array(got); let o = 0;
  for (const p of parts) { buf.set(p, o); o += p.length; }
  return new Uint8Array(await decrypt(KEY, buf));
}

async function openBook(x, ghost, opt = {}) {
  if (!x || READING || BUSY || SIDE) { if (ghost) ghost.remove(); return; }
  READING = x; OPT = opt || {}; const tok = ++TOK, t0 = performance.now();
  hideCard(); desk.classList.remove("hot", "ask");
  const el = spineEl(x.c); if (el) { el.classList.add("out"); physGap(el); }
  if (!x.virtual) {
    SEEN[x.c] = Date.now(); OPENS[x.c] = (OPENS[x.c] || 0) + 1;
    try { localStorage.setItem("seen", JSON.stringify(SEEN)); localStorage.setItem("opens", JSON.stringify(OPENS)); } catch (e) { /* full */ }
  }
  tag.style.display = x.virtual ? "none" : "";
  history.pushState({ read: x.c }, "");
  document.documentElement.classList.add("reading");
  room.style.transformOrigin = `50% ${Math.round(scrollY + innerHeight)}px`;
  reader.style.setProperty("--clip", Math.round(desk.getBoundingClientRect().top) + "px");
  document.body.classList.add("zoom");
  void reader.offsetWidth;
  reader.classList.add("on");
  setTimeout(() => { if (tok === TOK && READING) document.body.classList.add("deep"); }, 760);

  if (ghost) {
    const m = mat.getBoundingClientRect(), b = ghost.getBoundingClientRect();
    const cur = ghost.style.transform.replace(/scale\([^)]*\)|rotate\([^)]*\)/g, "");
    ghost.style.transition = "transform .4s cubic-bezier(.3,.6,.3,1), opacity .4s";
    ghost.style.transform = `${cur} translate(${Math.round(m.left + m.width / 2 - b.left - b.width / 2)}px, ${Math.round(m.top + m.height / 2 - b.top - b.height / 2)}px) rotate(90deg) scale(.7)`;
    ghost.style.opacity = "0";
    setTimeout(() => ghost.remove(), 420);
  }

  G = geom(x); N = x.p ? x.p[0] : 0; PAGES = [];
  const [bg, ink] = COL[x.c] || CLOTH[0];
  box.style.setProperty("--c", bg); box.style.setProperty("--t", ink);
  placeBox();
  box.innerHTML = `<div class="cv load">${coverInner(x)}<i class="prog"></i></div>`;
  box.style.transition = "none"; box.style.opacity = "0"; box.style.transform = toMat();
  void box.offsetWidth;
  box.style.transition = "transform .75s cubic-bezier(.2,.8,.2,1) .15s, opacity .4s .15s";
  box.style.opacity = "1"; box.style.transform = "none";
  decorate(0);

  try {
    const bytes = OPT.bytes ? OPT.bytes.slice() : await fetchPdf(x.c, (f) => { const p = box.querySelector(".prog"); if (p) p.style.width = (f * 100).toFixed(1) + "%"; });
    if (tok !== TOK) return;
    const lib = await pdfLib();
    const d = await lib.getDocument({ data: bytes, ...pdfOpts() }).promise;
    if (tok !== TOK) { freeDoc(d); return; }
    doc = d; N = d.numPages;
    await FLIPP;
    if (tok !== TOK) return;
    build(0);
    emit("open", { x });
    const saved = OPT.page > 0 ? Math.min(N, OPT.page) : POS[x.c] > 0 ? Math.min(N, POS[x.c]) : 0;
    const target = saved > 0 ? saved + 1 : 2;
    setTimeout(() => { if (tok === TOK && pf) pf.flip(target); }, Math.max(350, 1050 - (performance.now() - t0)));
  } catch (err) {
    console.error(err);
    if (tok === TOK) closeReq();
  }
}

function makePages(x) {
  const mk = (cls, html, hard) => {
    const p = document.createElement("div");
    p.className = cls;
    if (hard) p.dataset.density = "hard";
    p.innerHTML = html;
    return p;
  };
  const ps = [mk("cv", coverInner(x), true), mk("ep", "")];
  const torn = tornPages(x.c);
  for (let i = 1; i <= N; i++) {
    const p = mk(torn.has(i) ? "pg torn" : "pg", "<canvas></canvas>");
    p.dataset.pdf = String(i);
    ps.push(p);
  }
  if (N % 2 === 0) ps.push(mk("ep", ""));
  ps.push(mk("cv bc", '<div class="in"></div>', true));
  return ps;
}

function build(startIdx) {
  const x = READING;
  G = geom(x); placeBox();
  if (pf) { try { pf.destroy(); } catch (e) { /* already gone */ } }
  pf = null; box.innerHTML = "";
  const block = document.createElement("div");
  block.className = "fb";
  block.style.width = G.bw + "px"; block.style.height = G.ph + "px";
  block.style.setProperty("--marble", marble(hash(x.c) % 997, (COL[x.c] || CLOTH[0])[0]));
  block.style.setProperty("--paper", paperOf(x).css);
  box.append(block);
  PAGES = makePages(x);
  applyShapes(x.c);
  PAGES.forEach((el) => { if (el.dataset.pdf) emit("page", { el, n: Number(el.dataset.pdf), x }); });
  marbleFor(block);
  const book = new Flip.Book(block, {
    width: G.pw, height: G.ph, portrait: !G.land, startPage: clamp(startIdx, 0, PAGES.length - 1),
    face: pageFace, mask: maskOf, paper: () => paperOf(READING).rgb, sound: pageSound,
    isTorn: (el) => el.classList.contains("torn"), holed: (el) => !!el._shape,
  });
  book.loadFromHTML(PAGES);
  pf = book;
  block.style.position = "relative";
  book.on("flip", (e) => { if (pf === book) onFlip(e.data); });
  book.on("changeState", (e) => { if (pf === book) FSTATE = e.data; });
  FSTATE = "read";
  onFlip(book.getCurrentPageIndex());
  emit("built", { x });
}

function onFlip(idx) {
  const x = READING; if (!x || !pf) return;
  if (idx >= 2) POS[x.c] = Math.min(N, idx - 1);
  const seenIdx = G.land ? idx + 1 : idx;
  if (N && seenIdx >= N + 1) READ.add(x.c);
  store();
  decorate(idx);
  pump();
  emit("flip", { idx, x });
}

function decorate(idx) {
  const x = READING; if (!x || !G) return;
  const { land, left, top, bw, ph, pw } = G, total = PAGES.length;
  const closed = idx <= 0, back = total > 0 && idx >= total - 1;
  let sl = left, sw = bw;
  if (land && closed) { sl = left + pw; sw = pw; } else if (land && back) { sw = pw; }
  Object.assign(shade.style, { left: sl + "px", top: top + "px", width: sw + "px", height: ph + "px" });

  ribbon.style.left = (land ? left + pw - 6 : left + Math.round(pw * 0.14)) + "px";
  ribbon.style.top = (top + ph - 24) + "px";
  const isRead = READ.has(x.c);
  ribbon.classList.toggle("read", isRead);
  ribbon.setAttribute("aria-checked", String(isRead));

  const show = land && !closed && !back && total > 4;
  edgeL.style.display = edgeR.style.display = show ? "block" : "none";
  if (show) {
    const th = clamp(Math.sqrt(N) * 1.15, 3, 16), f = clamp((idx - 1) / Math.max(1, total - 4), 0, 1);
    const wl = 1 + th * f, wr = 1 + th * (1 - f);
    Object.assign(edgeL.style, { left: (left - wl) + "px", top: (top + 3) + "px", width: wl + "px", height: (ph - 6) + "px" });
    Object.assign(edgeR.style, { left: (left + bw) + "px", top: (top + 3) + "px", width: wr + "px", height: (ph - 6) + "px" });
  }
  tag.href = `pdfjs/web/viewer.html?c=${x.c}#page=${clamp(idx - 1, 1, Math.max(1, N))}`;
}

// Paper ages with the text: recent texts on white paper, old ones yellowed and spotted.
function paperOf(x) {
  const m = String((x && x.y) || "").match(/(1[4-9]\d\d|20\d\d)/);
  const yr = m ? Number(m[1]) : 2005;
  const age = clamp((new Date().getFullYear() - yr) / 170, 0, 1), f = Math.pow(age, 0.75);
  const a = [249, 246, 239], b = [224, 200, 146];
  const rgb = a.map((v, i) => Math.round(v + (b[i] - v) * f));
  return { age, rgb, css: `rgb(${rgb.join(",")})` };
}
let GRAIN = null;
function grainTile() {
  if (GRAIN) return GRAIN;
  const c = document.createElement("canvas"); c.width = c.height = 160;
  const g = c.getContext("2d"), im = g.createImageData(160, 160), r = rnd(91);
  for (let i = 0; i < im.data.length; i += 4) { const v = 200 + Math.round(r() * 55); im.data[i] = v; im.data[i + 1] = v - 4; im.data[i + 2] = v - 12; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  return (GRAIN = c);
}
function paperize(c, src, x, n) {
  const W = c.width, H = c.height, P = paperOf(x), g = c.getContext("2d"), r = rnd(hash(x.c + ":" + n));
  g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
  g.fillStyle = P.css; g.fillRect(0, 0, W, H);
  const spots = Math.round(P.age * 12 + r() * 3 * P.age);
  for (let i = 0; i < spots; i++) {
    const sx = r() * W, sy = r() * H, sr = W * (0.008 + r() * 0.05);
    const gr = g.createRadialGradient(sx, sy, 0, sx, sy, sr);
    gr.addColorStop(0, `rgba(140,90,35,${(0.06 + 0.16 * P.age * r()).toFixed(3)})`); gr.addColorStop(1, "rgba(140,90,35,0)");
    g.fillStyle = gr; g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }
  if (P.age > 0.15) {
    const e = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    e.addColorStop(0, "rgba(120,80,30,0)"); e.addColorStop(1, `rgba(120,80,30,${(0.22 * P.age).toFixed(3)})`);
    g.fillStyle = e; g.fillRect(0, 0, W, H);
  }
  g.globalCompositeOperation = "multiply";
  if ("filter" in g) g.filter = "sepia(.16) contrast(1.05) saturate(.88)";
  if (src) g.drawImage(src, 0, 0, W, H);
  if ("filter" in g) g.filter = "none";
  g.globalAlpha = 0.16 + 0.14 * P.age;
  g.fillStyle = g.createPattern(grainTile(), "repeat"); g.fillRect(0, 0, W, H);
  g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
}

// render PDF page n onto canvas c as aged paper; returns the PDF.js page, or null if the book changed
async function renderPage(c, n, tok) {
  const page = await doc.getPage(n);
  if (tok !== TOK) return null;
  const v1 = page.getViewport({ scale: 1 });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const vp = page.getViewport({ scale: Math.min(G.pw / v1.width, G.ph / v1.height) * dpr });
  const off = document.createElement("canvas");
  off.width = Math.ceil(vp.width); off.height = Math.ceil(vp.height);
  await page.render({ canvas: off, viewport: vp }).promise;
  if (tok !== TOK) { off.width = 0; return null; }
  c.width = off.width; c.height = off.height;
  paperize(c, off, READING, n);
  off.width = 0;
  return page;
}

async function draw(p, tok) {
  if (p.classList.contains("torn")) { p._done = true; return; }   // only the stub at the spine is left
  const n = Number(p.dataset.pdf);
  try {
    const page = await renderPage(p.querySelector("canvas"), n, tok);
    if (!page) return;
    p._done = true;
    emit("drawn", { el: p, n, page, x: READING });
    return;
  } catch (err) {
    if (tok === TOK) console.error(err);
  }
  p._done = true;
}

// ---------- what the page-turning engine (flip.js) needs from the reader ----------
// face of a page as a canvas for the overlay (the PDF canvas, plus the canvases features draw on it)
function pageFace(el) {
  if (!el) return null;
  if (el.classList.contains("ep")) return EPC;
  if (!el.classList.contains("pg") || el.classList.contains("torn")) return null;
  const main = el.querySelector(":scope > canvas");
  if (!main || !main.width) return null;
  const extras = [...el.querySelectorAll("canvas")].filter((c) => c !== main && c.width > 0 && !c.closest(".cut-hole"));
  if (!extras.length) return main;
  const hidden = el.style.display === "none";
  if (hidden) { el.style.visibility = "hidden"; el.style.display = "block"; }
  const r = el.getBoundingClientRect();
  const out = document.createElement("canvas"); out.width = main.width; out.height = main.height;
  const g = out.getContext("2d"), kx = out.width / Math.max(1, r.width), ky = out.height / Math.max(1, r.height);
  g.drawImage(main, 0, 0);
  for (const c of extras) {
    const q = c.getBoundingClientRect(), cs = getComputedStyle(c);
    if (!q.width || cs.display === "none" || cs.visibility === "hidden") continue;
    g.globalAlpha = Number(cs.opacity) || 1;
    try { g.drawImage(c, (q.left - r.left) * kx, (q.top - r.top) * ky, q.width * kx, q.height * ky); } catch (e) { /* tainted or gone */ }
  }
  g.globalAlpha = 1;
  if (hidden) { el.style.display = "none"; el.style.visibility = ""; }
  return out;
}
// the marbled endpaper as a canvas (its CSS background is an SVG; drawn once per book)
let EPC = null;
function marbleFor(block) {
  EPC = null;
  const m = /url\("(.*)"\)/.exec(block.style.getPropertyValue("--marble")); if (!m) return;
  const img = new Image(), w = G.pw, h = G.ph;
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = Math.min(900, w); c.height = Math.round(c.width * h / w);
    const g = c.getContext("2d"), k = c.width / w; g.fillStyle = "#e8dcc0"; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < c.height; y += 300 * k) for (let x = 0; x < c.width; x += 300 * k) g.drawImage(img, x, y, 300 * k, 300 * k);
    EPC = c;
  };
  img.src = m[1];
}
// what is left of a sheet, as an alpha mask in sheet coordinates (u from the spine): white = paper
let STUBPOLY = null;
function stubPoly() {   // the old fixed stub (pages torn before tears had shapes): the ragged strip at the spine
  if (STUBPOLY) return STUBPOLY;
  const r = rnd(7), pts = [[0, 0]];
  for (let i = 0; i <= 22; i++) pts.push([0.11 * (1 - (r() * 55) / 100), i / 22]);
  pts.push([0, 1]);
  return (STUBPOLY = pts);
}
function maskOf(el) {
  if (!el || !el.dataset || !el.dataset.pdf) return null;
  if (el._mask) return el._mask;
  const torn = el.classList.contains("torn");
  if (!el._shape && !torn) return null;
  const c = document.createElement("canvas"); c.width = 256; c.height = Math.round(256 * G.ph / G.pw);
  const g = c.getContext("2d"), W = c.width, H = c.height;
  const path = (poly) => { g.beginPath(); poly.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.closePath(); };
  if (el._shape) {
    // the overlay draws a page with its spine on the left: a left-hand page shown alone (portrait) is mirrored
    const mir = !G.land && Number(el.dataset.pdf) % 2 === 0;
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#000";
    for (const poly of el._shape) { path(mir ? poly.map(([x, y]) => [1 - x, y]) : poly); g.fill(); }
  } else { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; path(stubPoly()); g.fill(); }
  return (el._mask = c);
}
// paper sounds that follow the hand: a rustle whose pitch and loudness follow the speed, a soft flap on landing
const PS = { src: null, f: null, g: null, t: 0 };
function pageSound(type, v) {
  if (type === "wake") { ac(); return; }
  const a = AC; if (!a || a.state !== "running") return;
  const now = a.currentTime;
  if (type === "lift") { burst({ dur: 0.07, f: 3600, q: 0.8, vol: 0.035 }); return; }
  if (type === "land") {
    burst({ dur: 0.1, type: "lowpass", f: 520, q: 0.7, vol: 0.13 * v });
    burst({ dur: 0.05, f: 2600, q: 0.9, vol: 0.03 * v, at: 0.012 });
  }
  if (type === "move" && v > 1) {
    if (!PS.src) {
      const len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      PS.src = a.createBufferSource(); PS.src.buffer = buf; PS.src.loop = true;
      PS.f = a.createBiquadFilter(); PS.f.type = "bandpass"; PS.f.Q.value = 0.9;
      PS.g = a.createGain(); PS.g.gain.value = 0;
      PS.src.connect(PS.f); PS.f.connect(PS.g); PS.g.connect(a.destination); PS.src.start();
    }
    const k = clamp(v / 2600, 0, 1);
    PS.f.frequency.setTargetAtTime(1300 + 3400 * k, now, 0.05);
    PS.g.gain.setTargetAtTime(0.1 * Math.pow(k, 1.25) + (Math.random() < 0.3 ? 0.012 * k : 0), now, 0.035);
    clearTimeout(PS.t); PS.t = setTimeout(() => pageSound("stop", 0), 260);
    return;
  }
  if (PS.src && (type === "stop" || type === "land" || type === "move")) {
    PS.g.gain.setTargetAtTime(0, now, 0.04);
    const s = PS.src; PS.src = null; clearTimeout(PS.t);
    setTimeout(() => { try { s.stop(); s.disconnect(); } catch (e) { /* stopped */ } }, 300);
  }
}

async function pump() {
  if (pumping) { again = true; return; }
  if (!pf || !doc) return;
  pumping = true; const tok = TOK;
  try {
    for (;;) {
      if (tok !== TOK || !pf || !doc) break;
      const cur = pf.getCurrentPageIndex();
      const want = [0, 1, 2, 3, -1, 4, 5, -2, 6, 7].map((k) => cur + k)
        .find((i) => PAGES[i] && PAGES[i].dataset.pdf && !PAGES[i]._done);
      if (want === undefined) break;
      // never render while a page is turning: the turn would stutter
      while (FSTATE !== "read" && tok === TOK && pf && Math.abs(want - pf.getCurrentPageIndex()) > 1) await new Promise((r) => setTimeout(r, 70));
      if (tok !== TOK || !pf) break;
      await draw(PAGES[want], tok);
    }
    if (tok === TOK && pf) {
      const cur = pf.getCurrentPageIndex();
      PAGES.forEach((p, i) => {
        if (p._done && Math.abs(i - cur) > 14) { const c = p.querySelector("canvas"); c.width = 0; c.height = 0; p._done = false; }
      });
    }
  } finally {
    pumping = false;
    if (again) { again = false; pump(); }
  }
}

// PDF.js v6: a document is freed through its loading task.
function freeDoc(d) {
  try { const t = d && d.loadingTask; if (t) t.destroy().catch(() => {}); } catch (e) { /* already freed */ }
}

function closeReq() {
  if (history.state && history.state.read) history.back(); else close();
}
addEventListener("popstate", () => {
  // the entry popped belongs to whatever is on top: a book or the side table opened over a view closes first
  const hs = history.state || {};
  if (READING && !hs.read) { close(); return; }
  if (SIDE && !READING && !hs.side) { shutSide(); return; }
  if (VIEWS.length) { const v = VIEWS.pop(); try { v.close(); } catch (e) { console.error(e); } return; }
  if (READING) close(); else if (SIDE) shutSide();
});

function close() {
  if (!READING || BUSY) return;
  const x = READING; BUSY = true; TOK++;
  emit("close", { x });
  document.body.classList.remove("deep");
  reader.style.setProperty("--clip", Math.round(desk.getBoundingClientRect().top) + "px");
  box.style.transition = "transform .55s cubic-bezier(.5,0,.75,0), opacity .45s .1s";
  box.style.transform = toMat(); box.style.opacity = "0";
  reader.classList.remove("on");
  document.body.classList.remove("zoom");
  setTimeout(() => {
    try {
      if (pf) { try { pf.destroy(); } catch (e) { /* already gone */ } }
      freeDoc(doc);
      box.innerHTML = ""; box.style.transition = "none"; box.style.transform = ""; box.style.opacity = "";
      edgeL.style.display = edgeR.style.display = "none";
    } catch (err) {
      console.error(err);
    } finally {
      pf = null; doc = null; PAGES = []; OPT = {};
      document.documentElement.classList.remove("reading");
      READING = null; BUSY = false;
      tag.style.display = "";
      const el = spineEl(x.c);
      physUngap();
      if (el) {
        el.classList.remove("out", "in");
        setTimeout(() => { el.classList.add("home"); setTimeout(() => el.classList.remove("home"), 650); }, 140);
      }
      emit("closed", { x });
      marks(x.c);
      if (relayout) { relayout = false; layout(false); }
      if (SIDE_NEXT) { SIDE_NEXT = false; setTimeout(openSide, 30); }
    }
  }, 680);
}

let downOnSurface = false;
reader.addEventListener("pointerdown", (e) => { downOnSurface = e.target.classList.contains("surface"); });
reader.addEventListener("click", (e) => {
  if (downOnSurface && e.target.classList.contains("surface")) closeReq();
  downOnSurface = false;
});
ribbon.addEventListener("click", () => {
  const x = READING; if (!x) return;
  if (READ.has(x.c)) READ.delete(x.c); else READ.add(x.c);
  store(); decorate(pf ? pf.getCurrentPageIndex() : 0);
});
addEventListener("keydown", (e) => {
  if (e.target && e.target.closest && e.target.closest("input, textarea, [contenteditable]")) return;
  if (VIEWS.length && e.key === "Escape") { e.preventDefault(); history.back(); return; }
  if (SIDE && e.key === "Escape") { e.preventDefault(); closeSideReq(); return; }
  if (!READING) return;
  if (e.key === "Escape") { e.preventDefault(); closeReq(); return; }
  if (!pf) return;
  if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); pf.flipNext(); }
  if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); pf.flipPrev(); }
});

// ---------- resizing ----------
let rzT = 0, lastW = innerWidth, relayout = false;
addEventListener("resize", () => {
  clearTimeout(rzT);
  rzT = setTimeout(() => {
    if (SIDE) sizeSide();
    if (READING && !BUSY) {
      const g = geom(READING);
      if (pf && (g.land !== G.land || Math.abs(g.pw - G.pw) > 2)) {
        const idx = pf.getCurrentPageIndex();
        build(idx);
      } else if (pf) {
        G = Object.assign({}, G, { left: Math.round((innerWidth - G.bw) / 2), top: g.top + Math.round((g.ph - G.ph) / 2) });
        placeBox(); decorate(pf.getCurrentPageIndex());
      } else {
        G = g; placeBox(); decorate(0);
      }
    }
    if (Math.abs(innerWidth - lastW) > 2 && !drag) {
      lastW = innerWidth;
      if (READING) relayout = true; else layout(false);
    }
  }, 220);
});

// ---------- torn pages, the side table and the stapler ----------
// A fast vertical pull on a page tears it out; it lands on the side table. There sheets are moved, piled,
// stapled (drag the stapler over a pile, tap it) and handed to the pigeon (feat/mail.js).
// A page sent or thrown away goes back into its book.
const keepArr = (k) => { const v = keep(k, []); return Array.isArray(v) ? v : []; };
let TORN = keepArr("torn").filter((t) => t && t.id && ((t.k || "page") !== "page" || (t.c && t.p > 0)));
let BUND = keepArr("bund").filter((b) => b && Array.isArray(b.ids) && b.ids.length && b.ids.every((i) => TORN.some((t) => t.id === i)));
let ZMAX = Math.max(0, ...TORN.map((t) => t.z || 0), ...BUND.map((b) => b.z || 0));
function saveTorn() {
  const put = () => {
    localStorage.setItem("torn", JSON.stringify(TORN));
    localStorage.setItem("bund", JSON.stringify(BUND));
  };
  try { put(); } catch (e) {
    // Out of room: drop the stored thumbnails, they are redrawn from the PDF when needed.
    TORN.forEach((t) => { t.th = null; });
    try { put(); } catch (e2) { console.error(e2); }
  }
}
// A sheet = an odd page (front, right-hand) and the even page after it (its back). Tearing one tears both.
const otherSide = (n) => (n % 2 ? n + 1 : n - 1);
const pagesOf = (c) => (BY[c] && BY[c].p ? BY[c].p[0] : 0);
const sideOk = (c, n) => n >= 1 && (!pagesOf(c) || n <= pagesOf(c));
// Torn pieces have shapes: {poly} in sheet coordinates (x from the spine 0..1, y 0..1 down), the same for both faces
// of the sheet. Items without poly are whole sheets torn before tears had shapes (they leave the old fixed stub).
const sheetOf = (n) => (n % 2 ? n : n - 1);
function areaOf(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return Math.abs(a) / 2; }
const LEFTMIN = 0.15;   // less paper than this left in the book: the sheet counts as torn out
function shapesOf(c) {
  const m = new Map();
  for (const t of TORN) if ((t.k || "page") === "page" && t.c === c && Array.isArray(t.poly)) {
    const k = sheetOf(t.p); if (!m.has(k)) m.set(k, []); m.get(k).push(t.poly);
  }
  return m;
}
const leftOf = (polys) => 1 - polys.reduce((a, p) => a + areaOf(p), 0);
const tornPages = (c) => {
  const s = new Set();
  for (const t of TORN) if ((t.k || "page") === "page" && t.c === c && !Array.isArray(t.poly)) { s.add(t.p); if (sideOk(c, otherSide(t.p))) s.add(otherSide(t.p)); }
  for (const [k, ps] of shapesOf(c)) if (leftOf(ps) < LEFTMIN) { s.add(k); if (sideOk(c, k + 1)) s.add(k + 1); }
  return s;
};
// what is left of a page: an even-odd polygon in the page's own coordinates (odd pages have the spine on the left)
function keepCss(polys, odd) {
  const X = (x) => ((odd ? x : 1 - x) * 100).toFixed(2) + "%", Y = (y) => (y * 100).toFixed(2) + "%";
  const pts = ["0% 0%", "100% 0%", "100% 100%", "0% 100%", "0% 0%"];
  for (const p of polys) { for (const [x, y] of p) pts.push(X(x) + " " + Y(y)); pts.push(X(p[0][0]) + " " + Y(p[0][1]), "0% 0%"); }
  return `polygon(evenodd, ${pts.join(",")})`;
}
// give the pages of a book (or one sheet) their shapes, torn edges and cracks
function applyShapes(c, only) {
  const shapes = shapesOf(c), torn = tornPages(c);
  for (const el of PAGES) {
    if (!el.dataset.pdf) continue;
    const n = Number(el.dataset.pdf), k = sheetOf(n);
    if (only != null && k !== only) continue;
    const polys = shapes.get(k) || null;
    el._shape = polys; el._mask = null;
    el.classList.toggle("torn", torn.has(n));
    el.classList.toggle("shaped", !!polys);
    el.style.clipPath = polys && !torn.has(n) ? keepCss(polys, n % 2 === 1) : "";
    if (polys) el.style.setProperty("--keep", keepCss(polys, n % 2 === 1)); else el.style.removeProperty("--keep");
    crackCanvas(el);
  }
}
// the torn edges and the cracks of a page, drawn over it: the paper's lighter core shows along a tear, fibres stick out
function crackCanvas(el) {
  let cv = el.querySelector(":scope > canvas.tear-edge");
  const n = Number(el.dataset.pdf), k = sheetOf(n), odd = n % 2 === 1, x = READING;
  const cracks = (x && CRACKS[x.c + "|" + k]) || [], polys = el._shape || [];
  if (!cracks.length && !polys.length) { if (cv) cv.remove(); return; }
  if (!cv) { cv = document.createElement("canvas"); cv.className = "tear-edge"; el.append(cv); }
  const dpr = Math.min(1.5, window.devicePixelRatio || 1), W = Math.round(G.pw * dpr), H = Math.round(G.ph * dpr);
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), r = rnd(hash(String(n) + "|" + (x ? x.c : ""))), P = ([px, py]) => [(odd ? px : 1 - px) * W, py * H];
  const fibres = (pts, closed, core) => {
    const L = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < L; i++) {
      const [ax, ay] = P(pts[i]), [bx, by] = P(pts[(i + 1) % pts.length]);
      const onEdge = (q) => q[0] < 1 || q[0] > W - 1 || q[1] < 1 || q[1] > H - 1;
      if (closed && onEdge([ax, ay]) && onEdge([bx, by])) continue;   // the page's own edge
      const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / (len || 1), ny = (bx - ax) / (len || 1);
      g.strokeStyle = core; g.lineWidth = 2.4 * dpr; g.lineCap = "round";
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      g.strokeStyle = "rgba(255,253,246,.55)"; g.lineWidth = 0.7 * dpr;
      for (let s = 0; s < len; s += 2.2 * dpr) {
        const f = s / len, px = ax + (bx - ax) * f, py = ay + (by - ay) * f, h = (0.6 + r() * 2.6) * dpr, sg = r() < 0.5 ? -1 : 1, tw = (r() - 0.5) * 1.6;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + (nx * sg + tw * ny) * h, py + (ny * sg - tw * nx) * h); g.stroke();
      }
    }
  };
  for (const p of polys) fibres(p, true, "rgba(255,252,242,.92)");
  for (const k2 of cracks) {
    fibres(k2, false, "rgba(255,252,242,.8)");
    g.strokeStyle = "rgba(70,52,30,.55)"; g.lineWidth = 0.9 * dpr; g.beginPath();
    k2.forEach((q, i) => { const [px, py] = P(q); if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke();
  }
}
// the face of a loose sheet that is up on the table, and its torn edge (front pages tear on the left)
const faceOf = (t) => (t.fl && sideOk(t.c, otherSide(t.p)) ? otherSide(t.p) : t.p);
const thumbOf = (t) => (faceOf(t) === t.p ? t.th : t.tb);
const tornEdge = (n) => (n % 2 ? "l" : "r");
const sideEl = $("#side"), stable = $("#stable"), bin = $("#bin"), stapler = $("#stapler");
let SIDE = false;
const STP = (() => { const v = keep("stp", null); return v && isFinite(v.x) && isFinite(v.y) ? v : { x: 62, y: 72 }; })();
const rnd = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
// clip-path with one torn edge: side "l" = ragged left edge, "r" = ragged right edge
function ragged(side, seed, depth) {
  const r = rnd(seed), n = 22, pts = [];
  for (let i = 0; i <= n; i++) {
    const y = (i / n * 100).toFixed(1), j = r() * depth;
    pts.push(side === "l" ? `${j.toFixed(1)}% ${y}%` : `${(100 - j).toFixed(1)}% ${y}%`);
  }
  return side === "l" ? `polygon(${pts.join(",")}, 100% 100%, 100% 0%)` : `polygon(0% 0%, ${pts.join(",")}, 0% 100%)`;
}
root.setProperty("--stub-r", ragged("r", 7, 55));
root.setProperty("--stub-l", ragged("l", 7, 55));   // same seed: the back of the stub mirrors its front

// sounds, made on the spot
let AC = null;
function ac() {
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === "suspended") AC.resume();
  } catch (e) { AC = null; }
  return AC;
}
function burst({ dur = 0.3, type = "bandpass", f = 2000, q = 0.8, vol = 0.25, crackle = false, at = 0 }) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + at, len = Math.ceil(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01);
  if (crackle) for (let k = 0.02; k < dur - 0.03; k += 0.012 + Math.random() * 0.02) g.gain.setValueAtTime(vol * (0.2 + Math.random() * 0.8), t + k);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(a.destination); s.start(t); s.stop(t + dur + 0.02);
}
function tone(f0, f1, dur, vol, type = "sine", vib = 0, at = 0) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  if (vib) {
    const l = a.createOscillator(), lg = a.createGain();
    l.frequency.value = vib; lg.gain.value = f0 * 0.06; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur);
  }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = {
  rip() { burst({ dur: 0.38, f: 2600, q: 0.6, vol: 0.32, crackle: true }); burst({ dur: 0.2, type: "highpass", f: 5000, vol: 0.12, crackle: true, at: 0.05 }); },
  snap() { burst({ dur: 0.12, f: 3000, q: 0.7, vol: 0.3, crackle: true }); burst({ dur: 0.09, type: "lowpass", f: 700, vol: 0.12, at: 0.01 }); },
  rustle() { burst({ dur: 0.12, f: 3200, q: 0.7, vol: 0.08 }); },
  clack() { burst({ dur: 0.05, type: "highpass", f: 3000, vol: 0.4 }); tone(150, 90, 0.09, 0.3, "triangle"); },
  crumple() { burst({ dur: 0.45, f: 1600, q: 0.9, vol: 0.22, crackle: true }); },
  flap() { for (let i = 0; i < 8; i++) burst({ dur: 0.07, type: "lowpass", f: 900, vol: 0.18, at: i * 0.085 }); },
  coo() { tone(380, 300, 0.42, 0.16, "sine", 22); tone(360, 290, 0.5, 0.14, "sine", 20, 0.5); },
};
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not allowed */ } };

// piles on both side tables
const mesa = $("#mesa"), mesaR = $("#mesa-r");
function renderPiles() {
  let h = "";
  for (let i = 0; i < Math.min(TORN.length, 8); i++) {
    const r = rnd(hash(TORN[TORN.length - 1 - i].id));
    h += `<i style="--x:${Math.round(r() * 40 - 20)}%;--y:${Math.round(r() * 40 - 20)}%;--r:${Math.round(r() * 60 - 30)}deg"></i>`;
  }
  mesa.querySelector(".pile").innerHTML = h;
  mesaR.querySelector(".pile").innerHTML = h;
}

function snapshot(src, w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); g.fillStyle = "#efe5cf"; g.fillRect(0, 0, w, h);
  if (src && src.width) {
    const k = Math.min(w / src.width, h / src.height), dw = src.width * k, dh = src.height * k;
    g.globalCompositeOperation = "multiply";
    g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  return c;
}

// ---------- tearing: pull a page and it gives way where the paper is under most tension (tear.js) ----------
// A pull that is more up/down than sideways lifts the page into the engine's overlay. The finger holds the paper
// under it, the binding holds the spine: the crack starts where the tension peaks and follows it, only while the
// finger keeps pulling. Let go before it is through and the page settles back with the crack in it; pull it
// through and whatever is under the finger comes off and flies to the side table with its real outline.
let T = null, HOLD = null;
box.addEventListener("pointerdown", (e) => {
  T = null;
  if (!pf || !doc || !READING || BUSY || HOLD || READING.virtual || !Tear) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  const idx = pageUnder(e.clientX); if (idx === null) return;
  T = { id: e.pointerId, sx: e.clientX, sy: e.clientY, idx, live: null, done: false };
}, true);
function pageUnder(cx) {
  const rb = box.getBoundingClientRect(), cur = pf.getCurrentPageIndex();
  const idx = G.land ? (cx < rb.left + G.pw ? cur : cur + 1) : cur;
  const p = PAGES[idx];
  return p && p.dataset.pdf && !p.classList.contains("torn") ? idx : null;
}
addEventListener("pointermove", (e) => {
  if (!T || T.done || e.pointerId !== T.id) return;
  if (T.live) { T.live.cx = e.clientX; T.live.cy = e.clientY; tearFrame(); return; }
  const dx = e.clientX - T.sx, dy = e.clientY - T.sy;
  if (Math.hypot(dx, dy) < 9) return;
  // a turn already under way, or a drag within 35 degrees of sideways (the engine turns the page with it): not a tear
  if (FSTATE !== "read" || (pf.turn && pf.turn.phase !== "hover") || Math.abs(dx) > 1.43 * Math.abs(dy)) { T = null; return; }
  if (!tearStart(e)) T = null;
});
addEventListener("pointerup", (e) => { if (T && e.pointerId === T.id) tearUp(); });
addEventListener("pointercancel", (e) => { if (T && e.pointerId === T.id) tearUp(); });
// The page engine (flip.js) listens to mouse/touch events. While a page is being torn, or a tool (pencil, scissors...) is in
// the hand, those events are stopped in the capture phase so pages do not turn. Pointer events still flow.
let TORE = false;
const swallow = (e) => { if (TORE || (HOLD && READING)) e.stopImmediatePropagation(); };
const endSwallow = (e) => {
  if (HOLD && READING) { e.stopImmediatePropagation(); return; }
  if (!TORE) return;
  TORE = false; e.stopImmediatePropagation();
  try { if (pf) { pf.userStop({ x: 0, y: 0 }, true); pf.getFlipController().stopMove(); } } catch (err) { /* book closed */ }
};
for (const t of ["mousedown", "touchstart", "mousemove", "touchmove"]) addEventListener(t, swallow, true);
addEventListener("mouseup", endSwallow, true);
addEventListener("touchend", endSwallow, true);
function hold(name) {
  HOLD = name || "tool";
  tearCancel(); T = null;
  try { if (pf) pf.getFlipController().stopMove(); } catch (e) { /* nothing folding */ }
  document.documentElement.classList.add("holding");
}
function release(name) {
  if (name && HOLD !== name) return;
  HOLD = null; document.documentElement.classList.remove("holding");
}

// the sheet as the tear sees it: view coordinates (x from the spine as the page is shown) <-> sheet coordinates
// (x from the spine of the real sheet). They differ only for a left-hand page shown alone (portrait).
const mirX = (polys, mir) => (mir ? polys.map((p) => p.map(([x, y]) => [1 - x, y])) : polys);
function tearStart(e) {
  const idx = T.idx, page = PAGES[idx], n = Number(page.dataset.pdf), sheet = sheetOf(n);
  const block = box.querySelector(".fb"); if (!block) return false;
  const sh = pf.sheet(idx); if (!sh) return false;
  const mir = !G.land && n % 2 === 0, W = sh.W, H = sh.H, A = H / W;
  const br = block.getBoundingClientRect(), spine = sh.toBook(0, 0)[0];
  const at = (cx, cy) => [((cx - br.left - spine) * sh.side) / W, (cy - br.top) / W];
  const key = READING.c + "|" + sheet;
  const removed = mirX(shapesOf(READING.c).get(sheet) || [], mir);
  const cracks = mirX((CRACKS[key] || []).map((k) => k.map((q) => q.slice())), mir);
  const P = new Tear.Paper(A, removed, cracks, hash(key));
  const g0 = at(T.sx, T.sy);
  if (!P.paper(g0[0], g0[1])) { sh.end(); return false; }
  P.hold(g0);
  const view = new Tear.TearView(sh, P, W, H);
  T.live = { sh, P, view, page, n, sheet, mir, key, at, W, H, A, br, spine, g0, cx: e.clientX, cy: e.clientY,
    d: [0, 0], C0: null, vis: 0.04, len: 0, t: performance.now(), raf: 0, rnd: rnd(hash(key) ^ Date.now()), buzzT: 0 };
  TORE = true;
  try { pf.getFlipController().stopMove(); } catch (err) { /* nothing folding */ }
  ac(); buzz(6);
  tearFrame(true);
  return true;
}
function tearFrame(now) {
  const L = T && T.live; if (!L) return;
  if (!now) { if (!L.raf) L.raf = requestAnimationFrame(() => { L.raf = 0; tearFrame(true); }); return; }
  const P = L.P, g = L.at(L.cx, L.cy), d = [g[0] - L.g0[0], g[1] - L.g0[1]];
  // only pulling tears: the stretch it adds, and a part of a sideways swing (that is how a tear is steered)
  const m0 = Math.hypot(L.d[0], L.d[1]), m1 = Math.hypot(d[0], d[1]);
  const perp = m0 > 1e-6 ? Math.abs((d[0] - L.d[0]) * -L.d[1] + (d[1] - L.d[1]) * L.d[0]) / m0 : 0;
  const travel = Math.max(0, m1 - m0) + 0.5 * perp;
  L.d = d;
  P.relax(d, L.C0 == null ? 90 : 26);
  let res = P.loose() ? "loose" : P.grow(travel, L.rnd);
  const C = P.conduct();
  if (C != null && L.C0 == null && C > 0) L.C0 = C;
  const free = L.C0 ? clamp(1 - C / L.C0, 0, 1) : 0;
  L.vis = 0.04 + 0.96 * free * free;
  const t = performance.now(), dt = Math.max(8, t - L.t) / 1000, dl = P.len - L.len;
  L.t = t; L.len = P.len;
  tearSound(dl / dt);
  if (dl > 0 && t - L.buzzT > 70) { buzz(3 + Math.round(dl * 200)); L.buzzT = t; }
  if (res === "loose") { tearOff(); return; }
  L.view.draw(L.vis, 0.45);
}
// let go before the piece is free: the paper settles back, the crack stays
function tearUp() {
  const L = T && T.live; T = null;
  if (!L || L.gone) return;
  tearSound(0);
  if (L.raf) cancelAnimationFrame(L.raf);
  saveCracks(L);
  const v0 = L.vis, t0 = performance.now(), d0 = L.d.slice();
  const step = () => {
    const f = clamp((performance.now() - t0) / 240, 0, 1), k = 1 - (1 - f) * (1 - f);
    L.P.relax([d0[0] * (1 - k), d0[1] * (1 - k)], 8);
    L.view.draw(v0 * (1 - k), 0.45 * (1 - k));
    if (f < 1) requestAnimationFrame(step);
    else { L.sh.end(); crackCanvas(L.page); const o = PAGES.find((q) => q.dataset.pdf === String(otherSide(L.n))); if (o) crackCanvas(o); if (pf) pf.refresh(); }
  };
  step();
}
function tearCancel() {
  const L = T && T.live; if (!L || L.gone) return;
  L.gone = true; tearSound(0); if (L.raf) cancelAnimationFrame(L.raf);
  saveCracks(L); try { L.sh.end(); } catch (e) { /* closed */ }
}
const CRACKS = (() => { const v = keep("cracks", {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; })();
function saveCracks(L) {
  const ks = mirX(L.P.cracks.filter((k) => k.length > 2).map((k) => k.map(([x, y]) => [+x.toFixed(4), +(y / L.A).toFixed(4)])), L.mir);
  if (ks.length) CRACKS[L.key] = ks; else delete CRACKS[L.key];
  try { localStorage.setItem("cracks", JSON.stringify(CRACKS)); } catch (e) { console.warn(e); }
}
// the rip: torn fibres crackle louder and higher the faster the crack runs
const RS = { src: null, f: null, g: null };
function tearSound(rate) {
  const a = AC; if (!a || a.state !== "running") return;
  const now = a.currentTime;
  if (rate > 0.02 && !RS.src) {
    const len = a.sampleRate, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 1 : 0.35);
    RS.src = a.createBufferSource(); RS.src.buffer = buf; RS.src.loop = true;
    RS.f = a.createBiquadFilter(); RS.f.type = "bandpass"; RS.f.Q.value = 0.7;
    RS.g = a.createGain(); RS.g.gain.value = 0;
    RS.src.connect(RS.f); RS.f.connect(RS.g); RS.g.connect(a.destination); RS.src.start();
  }
  if (!RS.src) return;
  if (rate <= 0.02) {
    RS.g.gain.setTargetAtTime(0, now, 0.03);
    const s = RS.src; RS.src = null;
    setTimeout(() => { try { s.stop(); s.disconnect(); } catch (e) { /* stopped */ } }, 250);
    return;
  }
  const k = clamp(rate / 1.6, 0, 1);
  RS.f.frequency.setTargetAtTime(1500 + 2600 * k, now, 0.03);
  RS.g.gain.setTargetAtTime((0.06 + 0.26 * k) * (0.55 + Math.random() * 0.45), now, 0.015);
}
const newId = (p = "") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// the piece is free: it jumps with the pull and flies to the table; the page keeps the matching torn edge
function tearOff() {
  const L = T.live; L.gone = true; T.done = true;
  if (L.raf) cancelAnimationFrame(L.raf);
  tearSound(0);
  const x = READING, polyV = L.P.piece();
  saveCracks(L);
  if (!polyV || polyV.length < 3) { console.warn("tear: no outline for the piece"); L.sh.end(); return; }
  const poly = mirX([polyV], L.mir)[0].map(([px, py]) => [+px.toFixed(4), +py.toFixed(4)]);
  const n = L.n, o = otherSide(n), page = L.page;
  const back = o >= 1 && o <= N ? PAGES.find((q) => q.dataset.pdf === String(o)) : null;
  // the face as it is on screen, cut out along the outline (in the page's own coordinates)
  const side = L.sh.side, own = (u) => (side > 0 ? u : 1 - u);
  const src = page.querySelector(":scope > canvas");
  const xs = polyV.map((q) => own(q[0])), ys = polyV.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const W = L.W, H = L.H, k = Math.min(1.5, window.devicePixelRatio || 1);
  const cw = Math.max(2, Math.round((x1 - x0) * W * k)), ch = Math.max(2, Math.round((y1 - y0) * H * k));
  const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
  const cg = cv.getContext("2d");
  cg.beginPath(); polyV.forEach(([u, v], i) => { const px = (own(u) - x0) * W * k, py = (v - y0) * H * k; if (i) cg.lineTo(px, py); else cg.moveTo(px, py); }); cg.closePath(); cg.clip();
  cg.fillStyle = paperOf(x).css || "#efe5cf"; cg.fillRect(0, 0, cw, ch);
  if (src && src.width) cg.drawImage(src, -x0 * W * k, -y0 * H * k, W * k, H * k);
  const thumb = (c) => (c && c.width ? snapshot(c, 240, Math.round(240 * H / W)).toDataURL("image/jpeg", 0.72) : null);
  const bsrc = back && back._done && !back.classList.contains("torn") ? back.querySelector(":scope > canvas") : null;
  const id = newId();
  addItem({ id, k: "page", c: x.c, p: n, side: tornEdge(n), th: thumb(src), tb: thumb(bsrc), poly });
  // where the piece is now (lifted by the pull), in viewport px
  const pr = { left: L.br.left + (side > 0 ? L.spine : L.spine - W) + x0 * W, top: L.br.top + y0 * H, w: (x1 - x0) * W, h: (y1 - y0) * H };
  const dx = L.d[0] * L.vis * W * side, dy = L.d[1] * L.vis * W;
  applyShapes(x.c, L.sheet);
  L.sh.end();
  if (pf) pf.refresh();
  SFX.snap(); buzz([10, 24, 16]);
  emit("tear", { x, n, el: page, poly });
  const fly = document.createElement("div");
  fly.className = "tornfly";
  Object.assign(fly.style, { left: pr.left + "px", top: pr.top + "px", width: pr.w + "px", height: pr.h + "px" });
  cv.style.cssText = "width:100%;height:100%;display:block";
  fly.append(cv);
  const ang = Math.atan2(L.d[1], L.d[0] * side) * 180 / Math.PI, jr = clamp(L.d[0] * side * 30, -9, 9);
  flyToTable(fly, pr, [
    { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`, offset: 0.001 },
    { transform: `translate(${(dx * 1.6 + Math.cos(ang * Math.PI / 180) * 22).toFixed(1)}px, ${(dy * 1.6 + Math.sin(ang * Math.PI / 180) * 22).toFixed(1)}px) rotate(${jr.toFixed(1)}deg)`, offset: 0.18 },
  ]);
}

// Send a node (already sized and placed at rect, position:absolute/fixed in viewport px) to the side table
// that is on screen: the one peeking into the reader, or the one by the desk.
function flyToTable(node, rect, mid = []) {
  const target = READING ? mesaR : SIDE ? stable : mesa;
  if (!node.parentNode) (READING ? reader : document.body).append(node);
  if (!READING) node.style.position = "fixed";
  node.style.zIndex = node.style.zIndex || "70";
  const m = target.getBoundingClientRect();
  const mx = (Math.max(m.left, 0) + Math.min(m.right, innerWidth)) / 2, my = (Math.max(m.top, 0) + Math.min(m.bottom, innerHeight)) / 2;
  const tx = mx - (rect.left + rect.w / 2), ty = my - (rect.top + rect.h / 2);
  const a = node.animate([
    { transform: "none" }, ...mid,
    { transform: `translate(${tx}px, ${ty}px) rotate(${Math.round(Math.random() * 40 - 20)}deg) scale(${SIDE ? 0.4 : 0.14})`, opacity: 0.85 },
  ], { duration: 900, easing: "cubic-bezier(.3,.6,.3,1)" });
  a.onfinish = () => {
    node.remove(); renderPiles();
    target.animate([{ transform: target === stable ? "translate(-50%,-50%) scale(1)" : "scale(1)" }, { transform: target === stable ? "translate(-50%,-50%) scale(1.02)" : "scale(1.06)" }, { transform: target === stable ? "translate(-50%,-50%) scale(1)" : "scale(1)" }], { duration: 260 });
  };
  return a;
}

// ---------- items on the side table ----------
// TORN holds every loose sheet: {id, k (kind), x, y (% of the table), r (deg), z, ...kind fields}.
// k "page" = a page torn from a book {c, p, side, th}. Other kinds come from feat/*.js through api.kinds.
const KINDS = {
  page: {
    aspect: (t) => { const x = BY[t.c], a = x && x.p ? x.p[1] / x.p[2] : 0.707, b = pieceBox(t); return b ? (a * b.w) / b.h : a; },
    html: (t) => {
      const b = pieceBox(t), th = thumbOf(t), bg = th ? `background-image:url(${th});` : "";
      if (!b) return `<div class="paper" data-id="${t.id}" style="aspect-ratio:${KINDS.page.aspect(t).toFixed(3)};clip-path:${ragged(tornEdge(faceOf(t)), hash(t.id), 5)};${bg}"></div>`;
      // a piece: the face cropped to the piece's box and cut along its outline, at its real size
      const pos = (lo, w) => (w < 0.999 ? (lo / (1 - w)) * 100 : 0).toFixed(2) + "%";
      const pts = b.pts.map(([x, y]) => `${(((x - b.x) / b.w) * 100).toFixed(2)}% ${(((y - b.y) / b.h) * 100).toFixed(2)}%`).join(",");
      return `<div class="paper piece" data-id="${t.id}" style="width:${(Math.max(0.12, b.w) * 100).toFixed(1)}%;margin:0 auto;aspect-ratio:${KINDS.page.aspect(t).toFixed(3)};` +
        `clip-path:polygon(${pts});${bg}background-size:${(100 / b.w).toFixed(2)}% ${(100 / b.h).toFixed(2)}%;background-position:${pos(b.x, b.w)} ${pos(b.y, b.h)}"></div>`;
    },
    label: (t) => {
      const x = BY[t.c], o = otherSide(t.p), part = Array.isArray(t.poly) && areaOf(t.poly) < 0.8 ? " (trozo)" : "";
      return x ? `${x.a}, «${x.o}», p. ${sideOk(t.c, o) ? `${Math.min(t.p, o)}-${Math.max(t.p, o)}` : t.p}${part}` : "";
    },
    // a double tap turns the sheet over
    tap: (t) => {
      const now = performance.now(), last = TAPT.get(t.id) || 0;
      if (now - last > 380) { TAPT.set(t.id, now); return; }
      TAPT.delete(t.id);
      if (!sideOk(t.c, otherSide(t.p))) return;
      t.fl = !t.fl; saveTorn(); renderItems(); fillThumbs();
      const el = stable.querySelector(`.paper[data-id="${t.id}"]`);
      if (el) el.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 260, easing: "cubic-bezier(.3,.7,.3,1)" });
    },
  },
};
// a torn piece's outline in the coordinates of the face that is up, and its box
function pieceBox(t) {
  if (!Array.isArray(t.poly) || t.poly.length < 3) return null;
  const odd = faceOf(t) % 2 === 1, pts = t.poly.map(([x, y]) => [odd ? x : 1 - x, y]);
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { pts, x, y, w: Math.max(0.02, Math.max(...xs) - x), h: Math.max(0.02, Math.max(...ys) - y) };
}
const TAPT = new Map();
const kindOf = (t) => KINDS[(t && t.k) || "page"] || null;
const AWAY = new Set();
const TARGETS = [];
const PDFHOOK = { page: [], done: [] };
let REV = 0;

function addItem(t, at) {
  t.id = t.id || newId();
  t.k = t.k || "page";
  const rr = rnd(hash(t.id));
  if (t.x == null || t.y == null) {
    const ang = rr() * Math.PI * 2, rad = Math.sqrt(rr()) * 0.3;
    t.x = +(50 + Math.cos(ang) * rad * 100).toFixed(1); t.y = +(50 + Math.sin(ang) * rad * 100).toFixed(1);
  }
  if (t.r == null) t.r = Math.round(rr() * 50 - 25);
  t.z = ++ZMAX;
  TORN.push(t);
  saveTorn(); renderPiles();
  if (SIDE) renderItems();
  return t;
}
function itemsChanged() { saveTorn(); renderPiles(); if (SIDE) renderItems(); }

stapler.style.left = (STP.x) + "%"; stapler.style.top = (STP.y) + "%";
// the side table
let SIDE_NEXT = false, SD = null, PL = null;
const SRC = new Map(), PJS = new Map(), JOBS = new Map();

mesa.addEventListener("click", () => openSide());
mesaR.addEventListener("click", () => { if (READING && !BUSY) { SIDE_NEXT = true; closeReq(); } });
sideEl.querySelector(".floor").addEventListener("click", () => { if (!SD && !VIEWS.length) closeSideReq(); });

function sizeSide() {
  sideEl.style.setProperty("--D", Math.round(Math.min(innerWidth * 0.94, innerHeight * 0.78)) + "px");
}
function openSide() {
  if (SIDE || READING || BUSY || !CAT) return;
  SIDE = true; hideCard();
  history.pushState({ side: 1 }, "");
  document.documentElement.classList.add("reading");
  const m = mesa.getBoundingClientRect();
  sideEl.style.setProperty("--cx", Math.round(m.left + m.width / 2) + "px");
  sideEl.style.setProperty("--cy", Math.round(m.top + m.height / 2) + "px");
  sizeSide(); renderItems();
  void sideEl.offsetWidth;
  sideEl.classList.add("on");
  fillThumbs();
  emit("side", { on: true });
}
function closeSideReq() {
  if (history.state && history.state.side) history.back(); else shutSide();
}
function shutSide() {
  if (!SIDE) return;
  sideEl.classList.remove("on");
  SD = null; STD = null;
  emit("side", { on: false });
  setTimeout(() => {
    SIDE = false;
    if (!READING) document.documentElement.classList.remove("reading");
    if (![...JOBS.values()].some((j) => !j.blob)) {
      for (const d of PJS.values()) Promise.resolve(d).then(freeDoc, () => {});
      PJS.clear(); SRC.clear();
    }
    renderPiles();
  }, 700);
}

const thingOf = (id) => BUND.find((b) => b.id === id) || TORN.find((t) => t.id === id);
const idsOf = (o) => (o && o.ids ? o.ids.slice() : o ? [o.id] : []);
function looseSheets() {
  const inB = new Set(BUND.flatMap((b) => b.ids));
  return TORN.filter((t) => !inB.has(t.id));
}
function paperHTML(t) {
  const K = kindOf(t);
  try { if (K) return K.html(t); } catch (e) { console.error(e); }
  return `<div class="paper" data-id="${t.id}" style="aspect-ratio:.707"></div>`;
}
function itemEl(o) {
  const d = document.createElement("div");
  d.className = "it " + (o.ids ? "bundle" : "sheet k-" + (o.k || "page"));
  d.dataset.id = o.id;
  d.style.left = o.x + "%"; d.style.top = o.y + "%"; d.style.setProperty("--r", (o.r || 0) + "deg");
  if (o.ids) {
    const pages = o.ids.map((i) => TORN.find((t) => t.id === i)).filter(Boolean);
    const under = pages.slice(1, 4).reverse().map((t, i, arr) => `<div class="under" style="--o:${(arr.length - i) * 3}px">${paperHTML(t)}</div>`).join("");
    const st = o.st ? `left:${(o.st[0] * 100).toFixed(1)}%;top:${(o.st[1] * 100).toFixed(1)}%` : "";
    d.innerHTML = `${under}<div class="top">${pages[0] ? paperHTML(pages[0]) : ""}<i class="staple" style="${st}"></i></div>`;
  } else {
    d.innerHTML = paperHTML(o);
  }
  return d;
}
function renderItems() {
  stable.querySelectorAll(".it").forEach((n) => n.remove());
  const things = [...looseSheets(), ...BUND].sort((a, b) => (a.z || 0) - (b.z || 0));
  for (const o of things) if (!AWAY.has(o.id)) stable.append(itemEl(o));
  emit("items", {});
}
const over = (el, e) => { const r = el.getBoundingClientRect(); return e.clientX > r.left - 10 && e.clientX < r.right + 10 && e.clientY > r.top - 10 && e.clientY < r.bottom + 10; };

stable.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".it"); if (!el || SD) return;
  e.preventDefault();
  SD = { el, id: el.dataset.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
  try { el.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  ac();
  prebuild(thingOf(el.dataset.id));   // ready by the time it reaches the pigeon
});
stable.addEventListener("pointermove", (e) => {
  const d = SD; if (!d || e.pointerId !== d.pid) return;
  if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
  if (!d.moved) { d.moved = true; d.el.classList.add("drag"); }
  const tr = stable.getBoundingClientRect();
  d.el.style.left = ((e.clientX - tr.left) / tr.width * 100) + "%";
  d.el.style.top = ((e.clientY - tr.top) / tr.height * 100) + "%";
  const o = thingOf(d.id);
  for (const tg of TARGETS) tg.el.classList.toggle("want", !!o && over(tg.el, e) && (!tg.accept || tg.accept(o)));
  bin.classList.toggle("want", over(bin, e));
});
stable.addEventListener("pointerup", (e) => {
  const d = SD; if (!d || e.pointerId !== d.pid) return;
  SD = null;
  d.el.classList.remove("drag"); bin.classList.remove("want");
  TARGETS.forEach((tg) => tg.el.classList.remove("want"));
  const o = thingOf(d.id); if (!o) { renderItems(); return; }
  if (!d.moved) {   // a tap brings the sheet to the top of the pile
    o.z = ++ZMAX; saveTorn(); renderItems(); SFX.rustle();
    const k = kindOf(o.ids ? null : o); if (k && k.tap) { try { k.tap(o); } catch (err) { console.error(err); } }
    return;
  }
  for (const tg of TARGETS) {
    if (over(tg.el, e) && (!tg.accept || tg.accept(o))) { try { tg.drop(o, d.el, e); } catch (err) { console.error(err); renderItems(); } return; }
  }
  if (over(bin, e)) { toss(o, d.el); return; }
  const tr = stable.getBoundingClientRect();
  let px = (e.clientX - tr.left) / tr.width - 0.5, py = (e.clientY - tr.top) / tr.height - 0.5;
  const len = Math.hypot(px, py);
  if (len > 0.42) { px *= 0.42 / len; py *= 0.42 / len; }
  o.x = +((px + 0.5) * 100).toFixed(1); o.y = +((py + 0.5) * 100).toFixed(1); o.z = ++ZMAX;
  saveTorn(); renderItems();
});
stable.addEventListener("pointercancel", (e) => { if (SD && e.pointerId === SD.pid) { SD = null; renderItems(); } });

let STD = null;
stapler.addEventListener("pointerdown", (e) => {
  if (STD) return;
  e.preventDefault(); e.stopPropagation(); ac();
  STD = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
  try { stapler.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
});
stapler.addEventListener("pointermove", (e) => {
  const d = STD; if (!d || e.pointerId !== d.pid) return;
  if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
  if (!d.moved) { d.moved = true; stapler.classList.add("drag"); }
  const tr = stable.getBoundingClientRect(), r = stapler.getBoundingClientRect();
  const nx = parseFloat(stapler.style.left) + (e.clientX - d.sx) / tr.width * 100;
  const ny = parseFloat(stapler.style.top) + (e.clientY - d.sy) / tr.height * 100;
  d.sx = e.clientX; d.sy = e.clientY;
  stapler.style.left = clamp(nx, -10, 100 - r.width / tr.width * 100 + 10) + "%";
  stapler.style.top = clamp(ny, -5, 100 - r.height / tr.height * 100 + 5) + "%";
});
const stapleEnd = (e) => {
  const d = STD; if (!d || e.pointerId !== d.pid) return;
  STD = null; stapler.classList.remove("drag");
  if (d.moved) {
    STP.x = +parseFloat(stapler.style.left).toFixed(1); STP.y = +parseFloat(stapler.style.top).toFixed(1);
    try { localStorage.setItem("stp", JSON.stringify(STP)); } catch (err) { /* full */ }
    return;
  }
  if (e.type === "pointercancel") return;
  staple();
};
stapler.addEventListener("pointerup", stapleEnd);
stapler.addEventListener("pointercancel", stapleEnd);

// The head of the stapler is its left end. Everything lying under it (more or less aligned) gets one staple;
// the sheet on top of the pile is the first page.
function staple() {
  stapler.classList.remove("press"); void stapler.getBoundingClientRect(); stapler.classList.add("press");
  const r = stapler.getBoundingClientRect();
  const jx = r.left + r.width * 0.13, jy = r.top + r.height * 0.62;
  const hits = [];
  stapler.style.pointerEvents = "none";
  for (const [ox, oy] of [[0, 0], [-9, 0], [9, 0], [0, -9], [0, 9]]) {
    for (const n of document.elementsFromPoint(jx + ox, jy + oy)) {
      const it = n.closest && n.closest("#stable .it");
      if (it && !hits.includes(it)) hits.push(it);
    }
  }
  stapler.style.pointerEvents = "";
  hits.sort((a, b) => (thingOf(b.dataset.id)?.z || 0) - (thingOf(a.dataset.id)?.z || 0));
  const things = hits.map((h) => thingOf(h.dataset.id)).filter(Boolean);
  const ids = [...new Set(things.flatMap(idsOf))];
  setTimeout(() => { SFX.clack(); buzz(15); }, 120);
  if (ids.length < 2) return;
  const top = things[0], te = hits[0].querySelector(".top .paper, .paper") || hits[0], tr = te.getBoundingClientRect();
  setTimeout(() => {
    BUND = BUND.filter((b) => !things.includes(b));
    const b = { id: newId("b"), ids, x: top.x, y: top.y, r: top.r || 0, z: ++ZMAX,
      st: [clamp((jx - tr.left) / tr.width, 0.04, 0.8), clamp((jy - tr.top) / tr.height, 0.02, 0.9)] };
    BUND.push(b); saveTorn(); renderItems();
    const el = stable.querySelector(`.it[data-id="${b.id}"]`); if (el) el.classList.add("new");
    emit("stapled", { b });
  }, 140);
}

function toss(o, el) {
  const b = bin.getBoundingClientRect(), r = el.getBoundingClientRect();
  el.style.transition = "none";
  el.animate([{ translate: "0 0", scale: 1 }, { translate: `${b.left + b.width / 2 - (r.left + r.width / 2)}px ${b.top + b.height * 0.3 - (r.top + r.height / 2)}px`, scale: 0.15 }],
    { duration: 380, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" });
  setTimeout(() => {
    drop(o); SFX.crumple();
    bin.classList.remove("gulp"); void bin.getBoundingClientRect(); bin.classList.add("gulp");
  }, 380);
}
// a page leaves the table (thrown away or sent): it goes back into its book
function drop(o) {
  const ids = idsOf(o);
  ids.forEach((i) => AWAY.delete(i)); AWAY.delete(o.id);
  TORN = TORN.filter((t) => !ids.includes(t.id));
  BUND = BUND.filter((b) => b !== o && b.ids.every((i) => TORN.some((t) => t.id === i)));
  saveTorn(); renderItems(); renderPiles();
  emit("dropped", { ids });
}

// building the PDF: copy the real pages (pdf-lib); a page it cannot copy goes in as a picture (PDF.js)
const pdfLibMod = async () => (PL ||= await import("./vendor/pdf-lib.js"));
const srcBytes = (c) => {
  if (!SRC.has(c)) SRC.set(c, fetchPdf(c, () => {}).catch((e) => { SRC.delete(c); throw e; }));
  return SRC.get(c);
};
async function pjsDoc(c) {
  if (!PJS.has(c)) {
    const bytes = await srcBytes(c), lib = await pdfLib();
    PJS.set(c, lib.getDocument({ data: bytes.slice(), ...pdfOpts() }).promise.catch((e) => { PJS.delete(c); throw e; }));
  }
  return PJS.get(c);
}
function prebuild(o) {
  const ids = idsOf(o); if (!ids.length) return null;
  const key = ids.join(",") + "|" + REV;
  if (!JOBS.has(key)) {
    const job = { blob: null, key };
    job.p = makePdf(ids, o).then((b) => { job.blob = b; return b; });
    job.p.catch((err) => { console.error(err); JOBS.delete(key); });
    JOBS.set(key, job);
  }
  return JOBS.get(key);
}
async function makePdf(ids, o) {
  const L = await pdfLibMod();
  const out = await L.PDFDocument.create();
  const docs = new Map();
  for (const id of ids) {
    const t = TORN.find((x) => x.id === id); if (!t) continue;
    if ((t.k || "page") !== "page") {
      const K = kindOf(t);
      if (!K || !K.pdf) continue;
      const before = out.getPageCount();
      await K.pdf({ out, t, L, api });
      for (let i = before; i < out.getPageCount(); i++) for (const h of PDFHOOK.page) await h({ out, page: out.getPage(i), t, L });
      continue;
    }
    const bytes = await srcBytes(t.c);
    if (!docs.has(t.c)) {
      let d = null;
      try { d = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }); if (d.isEncrypted) d = null; }
      catch (e) { d = null; }
      docs.set(t.c, d);
    }
    const d = docs.get(t.c);
    const os = otherSide(t.p), sides = sideOk(t.c, os) ? [Math.min(t.p, os), Math.max(t.p, os)] : [t.p];
    for (const n of sides) {
    if (n !== t.p && d && n > d.getPageCount()) continue;
    let ok = false;
    if (d && n <= d.getPageCount() && !Array.isArray(t.poly)) {
      try { const [pg] = await out.copyPages(d, [n - 1]); out.addPage(pg); ok = true; } catch (e) { console.warn(e); }
    }
    if (!ok && Array.isArray(t.poly)) {
      // a piece: the page drawn as a picture, cut along the piece's outline (the rest of the page left blank)
      let page;
      try { page = await (await pjsDoc(t.c)).getPage(n); } catch (e) { if (n !== t.p) continue; throw e; }
      const v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 2 });
      const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      await page.render({ canvas: c, viewport: vp }).promise;
      const cut = document.createElement("canvas"); cut.width = c.width; cut.height = c.height;
      const g = cut.getContext("2d"), odd = n % 2 === 1;
      g.beginPath(); t.poly.forEach(([x, y], i) => { const px = (odd ? x : 1 - x) * c.width, py = y * c.height; if (i) g.lineTo(px, py); else g.moveTo(px, py); });
      g.closePath(); g.clip(); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0);
      const png = await new Promise((res) => cut.toBlob(res, "image/png"));
      const img = await out.embedPng(new Uint8Array(await png.arrayBuffer()));
      out.addPage([v1.width, v1.height]).drawImage(img, { x: 0, y: 0, width: v1.width, height: v1.height });
      ok = true;
    }
    if (!ok) {
      let page;
      try { page = await (await pjsDoc(t.c)).getPage(n); } catch (e) { if (n !== t.p) continue; throw e; }
      const v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 2 });
      const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      await page.render({ canvas: c, viewport: vp }).promise;
      const jpg = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.88));
      const img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
      out.addPage([v1.width, v1.height]).drawImage(img, { x: 0, y: 0, width: v1.width, height: v1.height });
    }
    const pg = out.getPage(out.getPageCount() - 1);
    for (const h of PDFHOOK.page) await h({ out, page: pg, t: n === t.p ? t : { ...t, p: n }, L });
    }
  }
  if (out.getPageCount() === 0) throw new Error("no pages");
  if (ids.length > 1) {
    const pg = out.getPage(0), { height } = pg.getSize();
    pg.drawLine({ start: { x: 16, y: height - 36 }, end: { x: 40, y: height - 14 }, thickness: 2.4, color: L.rgb(0.45, 0.46, 0.5) });
    pg.drawLine({ start: { x: 17, y: height - 35 }, end: { x: 40.5, y: height - 13.5 }, thickness: 0.7, color: L.rgb(0.86, 0.87, 0.9) });
  }
  for (const h of PDFHOOK.done) await h({ out, ids, o, L });
  out.setTitle("Páginas"); out.setCreator("Lecturas"); out.setProducer("Lecturas");
  return new Blob([await out.save()], { type: "application/pdf" });
}

async function fillThumbs() {
  for (const t of [...TORN]) {
    if (!SIDE) return;
    if ((t.k || "page") !== "page") continue;
    const o = otherSide(t.p), need = [];
    if (!t.th) need.push(["th", t.p]);
    if (!t.tb && sideOk(t.c, o)) need.push(["tb", o]);
    for (const [key, n] of need) {
      try {
        const pd = await pjsDoc(t.c); if (n > pd.numPages) continue;
        const page = await pd.getPage(n);
        const v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 240 / v1.width });
        const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
        await page.render({ canvas: c, viewport: vp }).promise;
        t[key] = snapshot(c, 240, Math.round(240 * v1.height / v1.width)).toDataURL("image/jpeg", 0.72);
        saveTorn();
      } catch (e) { console.warn(e); }
    }
    const th = thumbOf(t);
    if (th) stable.querySelectorAll(`.paper[data-id="${t.id}"]`).forEach((p) => { p.style.backgroundImage = `url(${th})`; });
  }
}


// ---------- gravity: when a book leaves the shelf, the books beside it tip into the gap ----------
// Books to the right of the gap lean left, each one resting on the one before (the first one on the book or
// bookend left of the gap). Resting angles come from the real outlines (separating axis test). Rigid books:
// they tip over with gravity (ease-in) and stop dead on contact, no bounce, no bending.
const PHY = { list: [], raf: 0, gapEl: null, mode: "", t0: 0 };
const MAXLEAN = (50 * Math.PI) / 180;
function corners(x0, w, h, th) {
  const c = Math.cos(th), s = Math.sin(th);
  return [[0, 0], [w, 0], [w, h], [0, h]].map(([px, py]) => [x0 + px * c - py * s, px * s + py * c]);
}
function overlap(A, B) {
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length], nx = y1 - y2, ny = x2 - x1;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of A) { const v = x * nx + y * ny; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
      for (const [x, y] of B) { const v = x * nx + y * ny; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
      if (a1 <= b0 + 0.01 || b1 <= a0 + 0.01) return false;
    }
  }
  return true;
}
// angle at which the book first touches prev; null if it would not touch anything before MAXLEAN
function restAngle(x0, w, h, prev) {
  const st = Math.PI / 720;
  for (let th = st; th <= MAXLEAN; th += st) if (overlap(corners(x0, w, h, th), prev)) return th - st;
  return null;
}
function shelfSane() {
  if (drag || READING || BUSY || PHY.gapEl || PHY.raf) return;
  if (PHY.list.length) physStop();
  caseEl.querySelectorAll(".bk.lean, .bk.ph, .bk.out").forEach((b) => {
    b.classList.remove("lean", "ph", "out"); b.style.removeProperty("--pr"); b.style.removeProperty("--ps");
  });
  document.querySelectorAll("body > .ghost").forEach((g) => g.remove());
}
caseEl.addEventListener("pointerdown", shelfSane, true);
// Guard: every 2 s while the shelf is on screen, a book that is out of its place (and not being moved by the
// shelf physics or a drag) goes back: no leftover tilt, offset or hidden state, whatever caused it.
const FREE = new Set();   // books other code is moving on purpose right now (e.g. the cat's fall)
setInterval(() => {
  if (document.hidden || drag || READING || BUSY || SIDE || PHY.raf) return;
  const leaning = new Set(PHY.list.map((b) => b.el));
  for (const row of caseEl.querySelectorAll(".row")) {
    const rr = row.getBoundingClientRect();
    for (const b of row.children) {
      if (!b.classList.contains("bk") || leaning.has(b) || FREE.has(b.dataset.c) || b.getAnimations().some((x) => x.playState === "running" && isFinite(x.effect?.getComputedTiming().endTime))) continue;
      const r = b.getBoundingClientRect();
      const off = r.left < rr.left - 3 || r.bottom > rr.bottom + 2 || r.bottom < rr.bottom - 16 || b.style.transform || b.style.translate || b.style.rotate;
      const stray = !b.classList.contains("out") && (b.classList.contains("lean") || b.style.getPropertyValue("--pr"));
      const lostOut = b.classList.contains("out") && !PHY.gapEl && !FREE.size;
      if (off || stray || lostOut) {
        b.classList.remove("lean", "ph", "out");
        for (const p of ["--pr", "--ps", "--ly", "transform", "translate", "rotate"]) b.style.removeProperty(p);
      }
    }
  }
  document.querySelectorAll("body > .ghost").forEach((g) => g.remove());
}, 2000);
addEventListener("focus", shelfSane);
document.addEventListener("visibilitychange", () => { if (!document.hidden) shelfSane(); });
function physGap(el, still) {
  if (!el || PHY.gapEl === el) return;
  physStop();
  const row = el.parentElement; if (!row) return;
  const kids = [...row.children], i = kids.indexOf(el), pad = parseFloat(getComputedStyle(row).left) || 12;
  PHY.gapEl = el; PHY.mode = "fall"; PHY.list = [];
  const leftEl = kids[i - 1];
  let prev = leftEl ? corners(leftEl.offsetLeft, leftEl.offsetWidth, leftEl.offsetHeight, 0)
    : [[-pad - 40, 0], [-pad, 0], [-pad, 4000], [-pad - 40, 4000]];
  for (let k = i + 1; k < kids.length && !kids[k].classList.contains("be"); k++) {
    const b = kids[k], x0 = b.offsetLeft, w = b.offsetWidth, h = b.offsetHeight;
    const tgt = restAngle(x0, w, h, prev);
    if (tgt === null || tgt < 0.004) break;   // nothing to lean on, or no room: it stays upright
    b.classList.add("ph", "lean");
    PHY.list.push({ el: b, tgt, th: 0, from: 0, j: PHY.list.length });
    prev = corners(x0, w, h, tgt);
  }
  if (still) { PHY.list.forEach((b) => { b.th = b.tgt; paint(b); b.el.classList.remove("ph"); }); return; }
  run();
}
function physUngap() {
  if (!PHY.gapEl) return;
  PHY.gapEl = null; PHY.mode = "rise";
  PHY.list.forEach((b) => { b.from = b.th; b.el.classList.add("ph"); });
  run();
}
function physStop() {
  cancelAnimationFrame(PHY.raf); PHY.raf = 0;
  PHY.list.forEach((b) => { b.el.classList.remove("ph", "lean"); b.el.style.removeProperty("--pr"); b.el.style.removeProperty("--ps"); });
  PHY.list = []; PHY.gapEl = null;
}
function paint(b) { b.el.style.setProperty("--pr", (-(b.th * 180) / Math.PI).toFixed(2) + "deg"); }
function run() {
  cancelAnimationFrame(PHY.raf);
  PHY.t0 = performance.now();
  const step = (now) => {
    const t = (now - PHY.t0) / 1000;
    let done = true;
    for (const b of PHY.list) {
      if (PHY.mode === "fall") {
        // tips over once the one before has mostly landed; gravity: angle grows with time squared
        const start = b.j * 0.07, dur = 0.24 + Math.sqrt(b.tgt) * 0.12;
        const f = clamp((t - start) / dur, 0, 1);
        b.th = b.tgt * f * f;
        if (f < 1) done = false;
      } else {
        const start = b.j * 0.03, f = clamp((t - start) / 0.26, 0, 1);
        b.th = b.from * (1 - (1 - (1 - f) * (1 - f)));
        if (f < 1) done = false;
      }
      paint(b);
    }
    if (!done) { PHY.raf = requestAnimationFrame(step); return; }
    PHY.raf = 0;
    if (PHY.mode === "rise") { physStop(); shelfSane(); }
    else PHY.list.forEach((b) => b.el.classList.remove("ph"));
  };
  PHY.raf = requestAnimationFrame(step);
}

// ---------- views opened by features (zoomed scenes) share the back button ----------
const VIEWS = [];
function openView(close) {
  const v = { close };
  VIEWS.push(v);
  history.pushState({ view: VIEWS.length }, "");
  return () => { if (VIEWS.includes(v)) history.back(); };
}

// ---------- the API features get ----------
const tray = $("#tray");
const api = {
  bus, emit, on: (t, f) => bus.addEventListener(t, (e) => { try { f(e.detail || {}); } catch (err) { console.error(err); } }),
  get CAT() { return CAT; }, get BY() { return BY; }, get ORDER() { return ORDER; }, COL, CLOTH, READ, POS, SEEN, OPENS, BORN,
  get READING() { return READING; }, get BUSY() { return BUSY; }, get SIDE() { return SIDE; }, get pf() { return pf; }, get doc() { return doc; },
  get G() { return G; }, get PAGES() { return PAGES; }, get N() { return N; }, get HOLD() { return HOLD; }, get KEY() { return KEY; },
  get items() { return TORN; }, get bundles() { return BUND; },
  ready(f) { if (CAT) f(); else bus.addEventListener("start", () => f(), { once: true }); },
  $, esc, hash, rnd, clamp, keep, mb, small, dims, spineEl, marks, layout, short,
  openBook: (x, opt = {}) => openBook(x, null, opt), closeReq, store,
  fetchPdf, pdfLib, pdfOpts, srcBytes, pjsDoc, pdfLibMod, freeDoc, paperOf, paperize, snapshot, ragged,
  pageUnder, tornPages, curIdx: () => (pf ? pf.getCurrentPageIndex() : 0), flipTo: (i) => pf && pf.flip(i), turn: (d) => pf && (d > 0 ? pf.flipNext() : pf.flipPrev()),
  hold, release,
  tray: { add(el, order = 0) { el.classList.add("tool"); el.style.order = order; tray.append(el); sizeTray(); return el; } },
  slot: (name) => document.querySelector(`[data-slot="${name}"]`),
  openView,
  ac, burst, tone, SFX, buzz,
  kinds: KINDS, register(k, def) { KINDS[k] = def; if (SIDE) renderItems(); },
  addItem, itemsChanged, saveItems: saveTorn, renderItems, renderPiles, dropItem: drop, thingOf, idsOf, flyToTable,
  hide(id) { AWAY.add(id); if (SIDE) renderItems(); }, unhide(id) { AWAY.delete(id); if (SIDE) renderItems(); },
  target(t) { TARGETS.push(t); }, pdfHook: PDFHOOK, bump() { REV++; JOBS.clear(); }, prebuild, makePdf,
  label: (t) => { const K = kindOf(t); try { return K && K.label ? K.label(t) : ""; } catch (e) { return ""; } },
  shelf: { gap: (el) => physGap(el), ungap: () => physUngap(), busy: (c, on) => (on ? FREE.add(c) : FREE.delete(c)) },
  rooms: { room, desk, reader, box, side: sideEl, stable, mesa, mesaR, card },
  // the library card at a screen rect (the 3D bookcase has no DOM spine to measure)
  card: { show: (c, rect) => showCard({ dataset: { c } }, rect), hide: () => hideCard() },
  three: null,
  ready3d(f) { if (api.three) f(api.three); else bus.addEventListener("three", () => f(api.three), { once: true }); },
};
window.LECTURAS = api;

const VER = new URL(import.meta.url).search;
// the page-turning engine and the tearing (flip.js, tear.js) load beside the reader
let Flip = null, Tear = null;
const FLIPP = import(`./flip.js${VER}`).then((m) => { Flip = m; });
import(`./tear.js${VER}`).then((m) => { Tear = m; }, (e) => console.warn("tear", e && e.message));
const FEATS = ["mail", "window", "seasons", "cat", "wear", "pen", "notes", "lens", "cut", "type", "timer", "board", "drawer", "chess", "books", "gramophone", "flame", "things3d", "desk3d"];
const NOCSS = new Set(["lens", "things3d", "flame", "desk3d"]);   // features without a stylesheet
function loadFeatures() {
  for (const f of FEATS) {
    import(`./feat/${f}.js${VER}`).then((m) => {
      if (NOCSS.has(f)) { try { m.default(api); } catch (e) { console.error(f, e); } return; }
      const l = document.createElement("link"); l.rel = "stylesheet"; l.href = `feat/${f}.css${VER}`; l.onerror = () => l.remove();
      document.head.append(l);
      try { m.default(api); } catch (e) { console.error(f, e); }
    }, (e) => console.warn("feat", f, e && e.message));
  }
}

// ---------- boot ----------
if (history.state && (history.state.read || history.state.side || history.state.view)) history.replaceState(null, "");
renderPiles();
layout(false);
// the 3D study first (features may mount things in it), then the features; without WebGL the DOM room stays
import(`./scene3d.js${VER}`).then((m) => m.default(api)).catch((e) => console.warn("3d", e)).finally(() => { loadFeatures(); coverUntilReady(); });
// the loading cover (index.html) goes when the room, its furniture, books and props have drawn once
function coverUntilReady() {
  const c = document.getElementById("cover"); if (!c) return;
  const out = () => { c.classList.add("out"); setTimeout(() => c.remove(), 900); };
  const t = api.three; if (!t) { out(); return; }
  const LM = t.THREE.DefaultLoadingManager, bar = c.querySelector(".bar i");
  let seen = 0, quiet = 0, done = false;
  const prev = LM.onProgress;
  LM.onProgress = (u, a, n) => { seen = Math.max(seen, n); if (bar) bar.style.width = Math.round(100 * a / Math.max(1, n)) + "%"; quiet = 0; done = a >= n; if (prev) prev(u, a, n); };
  const t0 = Date.now();
  const iv = setInterval(() => {
    quiet += 300;
    // nothing new asked for 900 ms (and something was), or 15 s gone: draw a frame with it all, then lift the cover
    if ((seen > 0 && quiet >= 900 && done) || Date.now() - t0 > 15000) {
      clearInterval(iv); LM.onProgress = prev;
      try { t.invalidate(true); } catch (e) { /* no room */ }
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(out)));
    }
  }, 300);
}
const saved = localStorage.getItem("k");
if (saved) {
  start(ub(saved), true).catch((err) => {
    console.error(err);
    localStorage.removeItem("k");
    document.documentElement.classList.remove("hk");
  });
}
