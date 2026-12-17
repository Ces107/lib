// Lecturas: a bookcase you read from.
// Drag a spine onto the desk mat: the room zooms in and the book opens with page turns (page-flip, MIT),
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
root.setProperty("--woodh", svgUrl(900, 260, noise("w", ".0028 .11", 4, "0 0 0 0 .08  0 0 0 0 .04  0 0 0 0 .01  0 0 0 1.5 -.5", 7)));
root.setProperty("--woodv", svgUrl(260, 900, noise("v", ".11 .0028", 4, "0 0 0 0 .08  0 0 0 0 .04  0 0 0 0 .01  0 0 0 1.5 -.5", 9)));
root.setProperty("--cloth", svgUrl(160, 160, noise("c", "1.1 .3", 2, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 -.15", 5)));
root.setProperty("--leather", svgUrl(300, 300, noise("l", ".3", 4, "0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .5 -.14", 2)));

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
  caseEl.innerHTML = rows.map((r) => `<div class="shelf"><div class="row">${
    r.map((x) => (x ? spine(x, anim ? d++ : -1) : '<i class="be"></i>')).join("")}</div><div class="plank"></div></div>`).join("");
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
function showCard(el) {
  const x = BY[el.dataset.c]; if (!x) return;
  carded = el;
  card.innerHTML = `<b>${x.c}</b><h3>${esc(x.o)}</h3><p>${esc(x.a)}${x.y ? " · " + esc(x.y) : ""}</p>` +
    `${x.l ? `<p class="rd">${esc(x.l)}</p>` : ""}<p class="mt">${x.p ? x.p[0] + " págs. · " : ""}${mb(x.b)}</p>`;
  card.classList.add("on");
  const r = el.getBoundingClientRect(), cw = card.offsetWidth, ch = card.offsetHeight;
  const left = clamp(r.left + r.width / 2 - cw / 2, 10, innerWidth - cw - 10);
  let top = r.top - ch - 16;
  if (top < 10) top = r.bottom + 16;
  top = Math.max(10, Math.min(top, desk.getBoundingClientRect().top - ch - 10));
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
  g.classList.remove("pick", "in", "home", "out");
  g.classList.add("ghost");
  g.removeAttribute("tabindex");
  g.style.left = r.left + "px"; g.style.top = r.top + "px";
  document.body.append(g);
  d.el.classList.add("out");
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
let pumping = false, again = false, LIB = null;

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

async function openBook(x, ghost) {
  if (!x || READING || BUSY) { if (ghost) ghost.remove(); return; }
  READING = x; const tok = ++TOK, t0 = performance.now();
  hideCard(); desk.classList.remove("hot", "ask");
  const el = spineEl(x.c); if (el) el.classList.add("out");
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
    const bytes = await fetchPdf(x.c, (f) => { const p = box.querySelector(".prog"); if (p) p.style.width = (f * 100).toFixed(1) + "%"; });
    if (tok !== TOK) return;
    const lib = await pdfLib();
    const d = await lib.getDocument({ data: bytes, ...pdfOpts() }).promise;
    if (tok !== TOK) { freeDoc(d); return; }
    doc = d; N = d.numPages;
    build(0);
    const saved = POS[x.c] > 0 ? Math.min(N, POS[x.c]) : 0;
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
    const p = mk(torn.has(i) ? "pg torn" : "pg", '<canvas></canvas><i class="fx"></i>');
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
  box.append(block);
  PAGES = makePages(x);
  const book = new St.PageFlip(block, {
    width: G.pw, height: G.ph, size: "fixed", autoSize: false, usePortrait: !G.land, showCover: true,
    startPage: clamp(startIdx, 0, PAGES.length - 1), flippingTime: 750, maxShadowOpacity: 0.45,
    mobileScrollSupport: false, drawShadow: true, showPageCorners: true,
  });
  book.loadFromHTML(PAGES);
  pf = book;
  book.on("flip", (e) => { if (pf === book) onFlip(e.data); });
  onFlip(book.getCurrentPageIndex());
}

function onFlip(idx) {
  const x = READING; if (!x || !pf) return;
  if (idx >= 2) POS[x.c] = Math.min(N, idx - 1);
  const seenIdx = G.land ? idx + 1 : idx;
  if (N && seenIdx >= N + 1) READ.add(x.c);
  store();
  decorate(idx);
  pump();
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

async function draw(p, tok) {
  if (p.classList.contains("torn")) { p._done = true; return; }
  try {
    const page = await doc.getPage(Number(p.dataset.pdf));
    if (tok !== TOK) return;
    const v1 = page.getViewport({ scale: 1 });
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vp = page.getViewport({ scale: Math.min(G.pw / v1.width, G.ph / v1.height) * dpr });
    const c = p.querySelector("canvas");
    c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    await page.render({ canvas: c, viewport: vp }).promise;
  } catch (err) {
    if (tok === TOK) console.error(err);
  }
  p._done = true;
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
addEventListener("popstate", () => { if (READING) close(); else if (SIDE) shutSide(); });

function close() {
  if (!READING || BUSY) return;
  const x = READING; BUSY = true; TOK++;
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
      pf = null; doc = null; PAGES = [];
      document.documentElement.classList.remove("reading");
      READING = null; BUSY = false;
      const el = spineEl(x.c);
      if (el) {
        el.classList.remove("out", "in"); el.classList.add("home");
        setTimeout(() => el.classList.remove("home"), 650);
      }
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

// ---------- torn pages, the side table, the stapler and the pigeon ----------
// A fast vertical pull on a page tears it out; it lands on the side table. There pages are moved, picked,
// stapled into a bundle and handed to the pigeon, which carries a PDF away (share sheet, or download + mail).
// A page sent or thrown away goes back into its book.
const keepArr = (k) => { const v = keep(k, []); return Array.isArray(v) ? v : []; };
let TORN = keepArr("torn").filter((t) => t && t.id && t.c && t.p > 0);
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
const tornPages = (c) => new Set(TORN.filter((t) => t.c === c).map((t) => t.p));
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
root.setProperty("--stub-l", ragged("l", 11, 55));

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

// tearing: a quick vertical pull on a page of the open book
let T = null;
box.addEventListener("pointerdown", (e) => {
  T = null;
  if (!pf || !doc || !READING || BUSY) return;
  const idx = pageUnder(e.clientX); if (idx === null) return;
  T = { id: e.pointerId, sx: e.clientX, sy: e.clientY, t: performance.now(), idx, done: false };
}, true);
function pageUnder(cx) {
  const rb = box.getBoundingClientRect(), cur = pf.getCurrentPageIndex();
  const idx = G.land ? (cx < rb.left + G.pw ? cur : cur + 1) : cur;
  const p = PAGES[idx];
  return p && p.dataset.pdf && !p.classList.contains("torn") ? idx : null;
}
addEventListener("pointermove", (e) => {
  if (!T || T.done || e.pointerId !== T.id) return;
  const dx = e.clientX - T.sx, dy = e.clientY - T.sy, dt = performance.now() - T.t;
  if (dt > 650) { T = null; return; }
  if (Math.abs(dy) > 64 && Math.abs(dy) > 1.6 * Math.abs(dx) && Math.abs(dy) / Math.max(dt, 1) > 0.45) {
    T.done = true; tear(T.idx, Math.sign(dy));
  }
});
addEventListener("pointerup", (e) => { if (T && e.pointerId === T.id) T = null; });
addEventListener("pointercancel", (e) => { if (T && e.pointerId === T.id) T = null; });
// Once a page is torn, the rest of that gesture must not turn pages: page-flip listens to mouse/touch events
// on window, so they are stopped in the capture phase and its gesture state is reset by hand.
let TORE = false;
const swallow = (e) => { if ((T && T.done) || TORE) e.stopImmediatePropagation(); };
const endSwallow = (e) => {
  if (!TORE) return;
  TORE = false; e.stopImmediatePropagation();
  try { if (pf) { pf.userStop({ x: 0, y: 0 }, true); pf.getFlipController().stopMove(); } } catch (err) { /* book closed */ }
};
addEventListener("mousemove", swallow, true);
addEventListener("touchmove", swallow, true);
addEventListener("mouseup", endSwallow, true);
addEventListener("touchend", endSwallow, true);

function tear(idx, dir) {
  const x = READING, page = PAGES[idx]; if (!x || !page || !pf) return;
  const cur = pf.getCurrentPageIndex();
  TORE = true;
  try { pf.getFlipController().stopMove(); } catch (e) { /* nothing folding */ }
  const rb = box.getBoundingClientRect();
  const isLeft = G.land && idx === cur;
  const rect = { left: isLeft || !G.land ? rb.left : rb.left + G.pw, top: rb.top, w: G.pw, h: G.ph };
  const side = isLeft ? "r" : "l";   // the torn edge is the one at the spine
  const src = page.querySelector("canvas");
  const k = Math.min(1.5, window.devicePixelRatio || 1);
  const big = snapshot(src, Math.round(rect.w * k), Math.round(rect.h * k));
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const rr = rnd(hash(id)), ang = rr() * Math.PI * 2, rad = Math.sqrt(rr()) * 0.3;
  TORN.push({
    id, c: x.c, p: Number(page.dataset.pdf), side, z: ++ZMAX, r: Math.round(rr() * 50 - 25),
    x: +(50 + Math.cos(ang) * rad * 100).toFixed(1), y: +(50 + Math.sin(ang) * rad * 100).toFixed(1),
    th: src && src.width ? snapshot(src, 240, Math.round(240 * rect.h / rect.w)).toDataURL("image/jpeg", 0.72) : null,
  });
  saveTorn();
  page.classList.add("torn");
  SFX.rip(); buzz([8, 30, 14]);

  const fly = document.createElement("div");
  fly.className = "tornfly";
  Object.assign(fly.style, { left: rect.left + "px", top: rect.top + "px", width: rect.w + "px", height: rect.h + "px", clipPath: ragged(side, hash(id), 4) });
  fly.append(big); reader.append(fly);
  const m = mesaR.getBoundingClientRect();   // aim at the part of the side table that is on screen
  const mx = (Math.max(m.left, 0) + Math.min(m.right, innerWidth)) / 2, my = (Math.max(m.top, 0) + Math.min(m.bottom, innerHeight)) / 2;
  const tx = mx - (rect.left + rect.w / 2), ty = my - (rect.top + rect.h / 2);
  const a = fly.animate([
    { transform: "none" },
    { transform: `translate(${side === "l" ? 16 : -16}px, ${dir * 28}px) rotate(${dir * (side === "l" ? 3 : -3)}deg)`, offset: 0.2 },
    { transform: `translate(${tx}px, ${ty}px) rotate(${Math.round(rr() * 40 - 20)}deg) scale(.14)`, opacity: 0.85 },
  ], { duration: 900, easing: "cubic-bezier(.3,.6,.3,1)" });
  a.onfinish = () => {
    fly.remove(); renderPiles();
    mesaR.animate([{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], { duration: 260 });
  };
}

// the side table
const sideEl = $("#side"), stable = $("#stable"), pigeon = $("#pigeon"), bin = $("#bin"), stapler = $("#stapler");
let SIDE = false, SIDE_NEXT = false, SEL = [], HELD = null, SD = null, PL = null;
const SRC = new Map(), PJS = new Map(), JOBS = new Map();

mesa.addEventListener("click", () => openSide());
mesaR.addEventListener("click", () => { if (READING && !BUSY) { SIDE_NEXT = true; closeReq(); } });
sideEl.querySelector(".floor").addEventListener("click", () => { if (!SD) closeSideReq(); });

function sizeSide() {
  sideEl.style.setProperty("--D", Math.round(Math.min(innerWidth * 0.94, innerHeight * 0.78)) + "px");
}
function openSide() {
  if (SIDE || READING || BUSY || !CAT) return;
  SIDE = true; SEL = []; hideCard();
  history.pushState({ side: 1 }, "");
  document.documentElement.classList.add("reading");
  const m = mesa.getBoundingClientRect();
  sideEl.style.setProperty("--cx", Math.round(m.left + m.width / 2) + "px");
  sideEl.style.setProperty("--cy", Math.round(m.top + m.height / 2) + "px");
  sizeSide(); renderItems();
  void sideEl.offsetWidth;
  sideEl.classList.add("on");
  fillThumbs();
}
function closeSideReq() {
  if (history.state && history.state.side) history.back(); else shutSide();
}
function shutSide() {
  if (!SIDE) return;
  sideEl.classList.remove("on");
  SEL = []; SD = null;
  if (HELD) { HELD = null; pigeon.className = "pigeon"; }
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
  const x = BY[t.c], ar = x && x.p ? (x.p[1] / x.p[2]).toFixed(3) : "0.707";
  return `<div class="paper" data-id="${t.id}" style="aspect-ratio:${ar};clip-path:${ragged(t.side, hash(t.id), 5)};` +
    `${t.th ? `background-image:url(${t.th})` : ""}"></div>`;
}
function itemEl(o) {
  const d = document.createElement("div");
  d.className = "it " + (o.ids ? "bundle" : "sheet") + (SEL.includes(o.id) ? " sel" : "");
  d.dataset.id = o.id;
  d.style.left = o.x + "%"; d.style.top = o.y + "%"; d.style.setProperty("--r", (o.r || 0) + "deg");
  if (o.ids) {
    const pages = o.ids.map((i) => TORN.find((t) => t.id === i)).filter(Boolean);
    const under = pages.slice(1, 4).reverse().map((t, i, arr) => `<div class="under" style="--o:${(arr.length - i) * 3}px">${paperHTML(t)}</div>`).join("");
    d.innerHTML = `${under}<div class="top">${pages[0] ? paperHTML(pages[0]) : ""}<i class="staple"></i></div>`;
  } else {
    d.innerHTML = paperHTML(o);
  }
  return d;
}
function renderItems() {
  stable.querySelectorAll(".it").forEach((n) => n.remove());
  const things = [...looseSheets(), ...BUND].sort((a, b) => (a.z || 0) - (b.z || 0));
  for (const o of things) if (!(HELD && HELD.o === o)) stable.append(itemEl(o));
}
const over = (el, e) => { const r = el.getBoundingClientRect(); return e.clientX > r.left - 10 && e.clientX < r.right + 10 && e.clientY > r.top - 10 && e.clientY < r.bottom + 10; };

stable.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".it"); if (!el || SD) return;
  e.preventDefault();
  SD = { el, id: el.dataset.id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
  try { el.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  ac();
  prebuild(thingOf(el.dataset.id));
});
stable.addEventListener("pointermove", (e) => {
  const d = SD; if (!d || e.pointerId !== d.pid) return;
  if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
  if (!d.moved) { d.moved = true; d.el.classList.add("drag"); }
  const tr = stable.getBoundingClientRect();
  d.el.style.left = ((e.clientX - tr.left) / tr.width * 100) + "%";
  d.el.style.top = ((e.clientY - tr.top) / tr.height * 100) + "%";
  pigeon.classList.toggle("want", !HELD && over(pigeon, e));
  bin.classList.toggle("want", over(bin, e));
});
stable.addEventListener("pointerup", (e) => {
  const d = SD; if (!d || e.pointerId !== d.pid) return;
  SD = null;
  d.el.classList.remove("drag"); pigeon.classList.remove("want"); bin.classList.remove("want");
  const o = thingOf(d.id); if (!o) { renderItems(); return; }
  if (!d.moved) {
    SEL = SEL.includes(o.id) ? SEL.filter((i) => i !== o.id) : [...SEL, o.id];
    d.el.classList.toggle("sel", SEL.includes(o.id)); SFX.rustle();
    return;
  }
  if (!HELD && over(pigeon, e)) { give(o); return; }
  if (over(bin, e)) { toss(o, d.el); return; }
  const tr = stable.getBoundingClientRect();
  let px = (e.clientX - tr.left) / tr.width - 0.5, py = (e.clientY - tr.top) / tr.height - 0.5;
  const len = Math.hypot(px, py);
  if (len > 0.42) { px *= 0.42 / len; py *= 0.42 / len; }
  o.x = +((px + 0.5) * 100).toFixed(1); o.y = +((py + 0.5) * 100).toFixed(1); o.z = ++ZMAX;
  saveTorn(); renderItems();
});
stable.addEventListener("pointercancel", (e) => { if (SD && e.pointerId === SD.pid) { SD = null; renderItems(); } });

stapler.addEventListener("click", () => {
  if (HELD) return;
  ac();
  stapler.classList.remove("press"); void stapler.getBoundingClientRect(); stapler.classList.add("press");
  setTimeout(SFX.clack, 130);
  const things = SEL.map(thingOf).filter(Boolean); SEL = [];
  const ids = [...new Set(things.flatMap(idsOf))];
  if (ids.length < 2) { renderItems(); return; }
  const first = things[0];
  things.forEach((o) => {
    const el = stable.querySelector(`.it[data-id="${o.id}"]`);
    if (el) { el.style.transition = "left .35s ease, top .35s ease"; el.style.left = first.x + "%"; el.style.top = first.y + "%"; }
  });
  setTimeout(() => {
    BUND = BUND.filter((b) => !things.includes(b));
    const b = { id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ids, x: first.x, y: first.y, r: first.r || 0, z: ++ZMAX };
    BUND.push(b); saveTorn(); renderItems(); prebuild(b);
    const el = stable.querySelector(`.it[data-id="${b.id}"]`); if (el) el.classList.add("new");
    SFX.clack(); buzz(15);
  }, 380);
});

pigeon.addEventListener("click", () => {
  ac();
  if (HELD && HELD.job.blob && !pigeon.classList.contains("fly")) { send(); return; }
  if (!HELD) { SFX.coo(); pigeon.classList.remove("peck"); void pigeon.getBoundingClientRect(); pigeon.classList.add("peck"); }
});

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
  TORN = TORN.filter((t) => !ids.includes(t.id));
  BUND = BUND.filter((b) => b !== o && b.ids.every((i) => TORN.some((t) => t.id === i)));
  SEL = SEL.filter((i) => i !== o.id && !ids.includes(i));
  saveTorn(); renderItems(); renderPiles();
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
  const key = ids.join(",");
  if (!JOBS.has(key)) {
    const job = { blob: null, key };
    job.p = makePdf(ids).then((b) => { job.blob = b; return b; });
    job.p.catch((err) => { console.error(err); JOBS.delete(key); });
    JOBS.set(key, job);
  }
  return JOBS.get(key);
}
async function makePdf(ids) {
  const L = await pdfLibMod();
  const out = await L.PDFDocument.create();
  const docs = new Map();
  for (const id of ids) {
    const t = TORN.find((x) => x.id === id); if (!t) continue;
    const bytes = await srcBytes(t.c);
    if (!docs.has(t.c)) {
      let d = null;
      try { d = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }); if (d.isEncrypted) d = null; }
      catch (e) { d = null; }
      docs.set(t.c, d);
    }
    const d = docs.get(t.c);
    let ok = false;
    if (d && t.p <= d.getPageCount()) {
      try { const [pg] = await out.copyPages(d, [t.p - 1]); out.addPage(pg); ok = true; } catch (e) { console.warn(e); }
    }
    if (!ok) {
      const pd = await pjsDoc(t.c), page = await pd.getPage(t.p);
      const v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 2 });
      const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      await page.render({ canvas: c, viewport: vp }).promise;
      const jpg = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.88));
      const img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
      out.addPage([v1.width, v1.height]).drawImage(img, { x: 0, y: 0, width: v1.width, height: v1.height });
    }
  }
  if (out.getPageCount() === 0) throw new Error("no pages");
  if (ids.length > 1) {
    const pg = out.getPage(0), { height } = pg.getSize();
    pg.drawLine({ start: { x: 16, y: height - 36 }, end: { x: 40, y: height - 14 }, thickness: 2.4, color: L.rgb(0.45, 0.46, 0.5) });
    pg.drawLine({ start: { x: 17, y: height - 35 }, end: { x: 40.5, y: height - 13.5 }, thickness: 0.7, color: L.rgb(0.86, 0.87, 0.9) });
  }
  out.setTitle("Páginas"); out.setCreator("Lecturas"); out.setProducer("Lecturas");
  return new Blob([await out.save()], { type: "application/pdf" });
}

async function fillThumbs() {
  for (const t of [...TORN]) {
    if (!SIDE) return;
    if (t.th) continue;
    try {
      const pd = await pjsDoc(t.c), page = await pd.getPage(t.p);
      const v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 240 / v1.width });
      const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      await page.render({ canvas: c, viewport: vp }).promise;
      t.th = snapshot(c, 240, Math.round(240 * v1.height / v1.width)).toDataURL("image/jpeg", 0.72);
      saveTorn();
      if (t.th) stable.querySelectorAll(`.paper[data-id="${t.id}"]`).forEach((p) => { p.style.backgroundImage = `url(${t.th})`; });
    } catch (e) { console.warn(e); }
  }
}

// the pigeon
function give(o) {
  const job = prebuild(o); if (!job) return;
  HELD = { o, job };
  SEL = SEL.filter((i) => i !== o.id);
  renderItems();
  pigeon.classList.add("hold"); SFX.coo();
  if (job.blob) { send(); return; }   // still inside the drop gesture, so the share sheet may open
  job.p.then(() => { if (HELD && HELD.job === job) { pigeon.classList.add("ready"); SFX.coo(); } },
    () => { if (HELD && HELD.job === job) giveBack(true); });
}
function giveBack(failed) {
  HELD = null;
  pigeon.className = "pigeon" + (failed ? " no" : "");
  renderItems();
}
function fileName(ids) {
  const t = TORN.find((x) => x.id === ids[0]);
  if (ids.length === 1 && t) return `${t.c}-p${t.p}.pdf`;
  const d = new Date(), z = (n) => String(n).padStart(2, "0");
  return `grapado-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.pdf`;
}
function send() {
  const { o, job } = HELD, ids = idsOf(o), name = fileName(ids);
  const text = ids.map((i) => {
    const t = TORN.find((y) => y.id === i), x = t && BY[t.c];
    return x ? `${x.a}, «${x.o}», p. ${t.p}` : "";
  }).filter(Boolean).join("\n");
  const file = new File([job.blob], name, { type: "application/pdf" });
  pigeon.classList.remove("ready"); pigeon.classList.add("fly", "flap"); SFX.flap();
  let shared = null;
  try {
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) shared = navigator.share({ files: [file], title: "Páginas", text });
  } catch (e) { shared = null; }
  if (shared) {
    shared.then(() => delivered(o, job), (err) => {
      if (err && err.name === "AbortError") comeBack();
      else { mailFallback(job.blob, name, text); delivered(o, job); }
    });
  } else {
    mailFallback(job.blob, name, text);
    delivered(o, job);
  }
}
function delivered(o, job) {
  JOBS.delete(job.key);
  HELD = null; drop(o);
  setTimeout(() => pigeon.classList.remove("hold"), 1200);
  setTimeout(() => pigeon.classList.remove("fly"), 2200);
  setTimeout(() => pigeon.classList.remove("flap"), 3400);
}
function comeBack() {
  pigeon.classList.remove("fly");
  setTimeout(() => { pigeon.classList.remove("flap"); giveBack(false); }, 1200);
}
function mailFallback(blob, name, text) {
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  setTimeout(() => {
    location.href = `mailto:?subject=${encodeURIComponent("Páginas")}&body=${encodeURIComponent(text + "\n\n(adjunto: " + name + ")")}`;
  }, 400);
}

// ---------- boot ----------
if (history.state && (history.state.read || history.state.side)) history.replaceState(null, "");
renderPiles();
layout(false);
const saved = localStorage.getItem("k");
if (saved) {
  start(ub(saved), true).catch((err) => {
    console.error(err);
    localStorage.removeItem("k");
    document.documentElement.classList.remove("hk");
  });
}
