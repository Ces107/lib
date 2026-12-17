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
  const aw = vw * (land ? 0.97 : 0.98), ah = vh * (land ? 0.93 : 0.86);
  const pw = Math.floor(land ? Math.min(aw / 2, ah * r) : Math.min(aw, ah * r));
  const ph = Math.floor(pw / r), bw = land ? pw * 2 : pw;
  return { land, pw, ph, bw, left: Math.round((vw - bw) / 2), top: Math.round((vh - ph) / 2 - (land ? 0 : vh * 0.02)) };
}

function placeBox() {
  Object.assign(box.style, { left: G.left + "px", top: G.top + "px", width: G.bw + "px", height: G.ph + "px" });
  box.style.setProperty("--pw", G.pw + "px");
  box.classList.toggle("land", G.land);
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
    const web = new URL("pdfjs/web/", location.href).href;
    const d = await lib.getDocument({
      data: bytes, cMapUrl: web + "cmaps/", cMapPacked: true, standardFontDataUrl: web + "standard_fonts/",
      wasmUrl: web + "wasm/", iccUrl: web + "iccs/", isEvalSupported: false,
    }).promise;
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
  for (let i = 1; i <= N; i++) {
    const p = mk("pg", '<canvas></canvas><i class="fx"></i>');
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
addEventListener("popstate", () => { if (READING) close(); });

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

// ---------- boot ----------
if (history.state && history.state.read) history.replaceState(null, "");
layout(false);
const saved = localStorage.getItem("k");
if (saved) {
  start(ub(saved), true).catch((err) => {
    console.error(err);
    localStorage.removeItem("k");
    document.documentElement.classList.remove("hk");
  });
}
