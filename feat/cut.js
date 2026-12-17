// Scissors. Take them from the tray, drag across a paragraph: the cut snaps to that paragraph's text block,
// the scissors snip round it and the piece flies to the side table as a "clip". The page keeps a hole there
// (you see the page underneath, in shadow) for as long as the clip, or a collage it is glued on, exists.
// By the side table lies a pile of blank sheets: drag one out, drop clips on it and they stay glued (collage).
export default function init(api) {
  try { setup(api); } catch (e) { console.error("cut", e); }
}

function setup(api) {
  const { reader, box, stable } = api.rooms;
  const { clamp } = api;
  const A4 = [595.28, 841.89];

  // one always-rendered <defs> for the steel gradient (a gradient inside a hidden svg does not paint)
  const defs = document.createElement("div");
  defs.innerHTML = `<svg width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>
    <linearGradient id="cutSteel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6f6f3"/><stop offset=".45" stop-color="#a7abb1"/><stop offset="1" stop-color="#596067"/></linearGradient>
  </defs></svg>`;
  document.body.append(defs.firstElementChild);

  // blade tip at (59, 7), pivot at (31.5, 34.5) of the 64-unit box
  const SCISSORS = `<svg viewBox="0 0 64 64" aria-hidden="true">
    <g class="ba"><path d="M31 33 L57 6.5 Q60.2 4.8 59.6 8.4 L34.6 35.6 Z" fill="url(#cutSteel)" stroke="#3b3e43" stroke-width=".6"/>
      <path d="M31 34 L19 45.5" stroke="#26231f" stroke-width="4.2" stroke-linecap="round"/>
      <circle cx="13.6" cy="47.6" r="6.6" fill="none" stroke="#26231f" stroke-width="3.5"/></g>
    <g class="bb"><path d="M29.4 35.6 L58.6 9 Q59.2 12.2 56 13.2 L33 37.6 Z" fill="url(#cutSteel)" stroke="#3b3e43" stroke-width=".6"/>
      <path d="M31.4 36 L22.4 50" stroke="#26231f" stroke-width="4.2" stroke-linecap="round"/>
      <circle cx="19.2" cy="55.6" r="6.6" fill="none" stroke="#26231f" stroke-width="3.5"/></g>
    <circle cx="31.5" cy="34.5" r="2.3" fill="#d3d5d9" stroke="#43464b" stroke-width=".7"/></svg>`;
  const TIP = [59 / 64, 7 / 64];

  // ---------- the scissor-cut outline (shared by the hole, the clip and the collage piece) ----------
  const pageAspect = (t) => {
    if (t.pw > 0 && t.ph > 0) return t.pw / t.ph;
    const x = api.BY[t.c]; return x && x.p ? x.p[1] / x.p[2] : 0.707;
  };
  const dimsPt = (t) => {
    const x = api.BY[t.c];
    const pw = t.pw > 0 ? t.pw : x && x.p ? x.p[1] : 595, ph = t.ph > 0 ? t.ph : x && x.p ? x.p[2] : 842;
    return [pw, ph];
  };
  const shapeCache = new Map();
  // polygon in % of the piece: straight snips with small turns, corners nicked off
  function outline(t, mirror) {
    const key = t.id + (mirror ? "m" : "");
    if (shapeCache.has(key)) return shapeCache.get(key);
    const r = api.rnd(api.hash(t.id)), b = t.box, bw = Math.max(0.01, b[2] - b[0]), bh = Math.max(0.01, b[3] - b[1]);
    const pa = pageAspect(t);
    const ax = Math.min(5, 0.0032 / bw * 100), ay = Math.min(5, 0.0032 * pa / bh * 100);
    const cx = Math.min(8, (0.004 + r() * 0.006) / bw * 100), cy = Math.min(8, (0.004 + r() * 0.006) * pa / bh * 100);
    const pts = [];
    const edge = (x0, y0, x1, y1, n, jx, jy) => {
      for (let i = 0; i < n; i++) {
        const f = i / n, w = i === 0 ? 0 : r();
        pts.push([x0 + (x1 - x0) * f + jx * w, y0 + (y1 - y0) * f + jy * w]);
      }
    };
    const nx = Math.max(2, Math.round(bw / 0.07)), ny = Math.max(2, Math.round(bh / 0.07));
    edge(cx, 0, 100 - cx, 0, nx, 0, ay);
    edge(100, cy, 100, 100 - cy, ny, -ax, 0);
    edge(100 - cx * (0.6 + r() * 0.8), 100, cx, 100, nx, 0, -ay);
    edge(0, 100 - cy, 0, cy * (0.6 + r() * 0.8), ny, ax, 0);
    const out = pts.map(([x, y]) => [mirror ? 100 - x : x, y]);
    shapeCache.set(key, out);
    return out;
  }
  const polyCss = (pts) => `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(",")})`;
  const mirrorBox = (b) => [1 - b[2], b[1], 1 - b[0], b[3]];
  const mateOf = (n) => (n % 2 ? n + 1 : n - 1);   // recto and verso of the same leaf

  // ---------- sounds ----------
  function snip(at = 0) {
    api.burst({ dur: 0.04, type: "highpass", f: 5600, q: 0.7, vol: 0.15, at });
    api.burst({ dur: 0.08, f: 2500, q: 1.1, vol: 0.1, crackle: true, at: at + 0.012 });
    api.tone(3300, 2400, 0.035, 0.03, "triangle", 0, at);
  }
  const glue = () => { api.burst({ dur: 0.12, type: "lowpass", f: 500, vol: 0.22 }); api.burst({ dur: 0.08, f: 1800, q: 0.8, vol: 0.05, at: 0.05 }); };
  const metal = () => { api.tone(2600, 2400, 0.06, 0.03, "triangle"); api.burst({ dur: 0.04, type: "highpass", f: 4200, vol: 0.08 }); };

  // ---------- the tool in the tray, the scissors in the hand ----------
  const tool = document.createElement("div");
  tool.className = "cut-tool";
  tool.setAttribute("aria-label", "Tijeras");
  tool.innerHTML = SCISSORS;
  api.tray.add(tool, 30);
  const hand = document.createElement("div");
  hand.className = "cut-hand";
  hand.innerHTML = SCISSORS;
  reader.append(hand);
  const ov = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  ov.setAttribute("class", "cut-ov");
  reader.append(ov);

  let held = false, D = null, BUSY = false;
  const handSize = () => hand.offsetWidth || 60;
  function placeHand(x, y) {
    const s = handSize();
    hand.style.transform = `translate(${Math.round(x - TIP[0] * s)}px, ${Math.round(y - TIP[1] * s)}px)`;
  }
  function take() {
    if (!api.READING || !api.pf) return;
    held = true; api.hold("cut");
    document.documentElement.classList.add("cut-on");
    tool.classList.add("out");
    const r = tool.getBoundingClientRect();
    placeHand(r.left + r.width * 0.9, r.top + r.height * 0.1);
    metal();
  }
  function putBack(quiet) {
    if (!held) return;
    held = false; D = null; clearOv();
    api.release("cut");
    document.documentElement.classList.remove("cut-on");
    tool.classList.remove("out");
    if (!quiet) metal();
  }
  const stillMine = () => { if (held && api.HOLD !== "cut") putBack(true); return held; };
  tool.addEventListener("click", (e) => {
    e.stopPropagation(); api.ac();
    if (BUSY) return;
    if (stillMine()) putBack(); else take();
  });
  addEventListener("keydown", (e) => { if (held && e.key === "Escape" && !D) { e.stopImmediatePropagation(); putBack(); } }, true);
  reader.addEventListener("pointermove", (e) => { if (held && !BUSY) placeHand(e.clientX, e.clientY); }, { passive: true });
  api.on("close", () => { putBack(true); BUSY = false; });
  api.on("open", () => { TXT.clear(); });

  // ---------- reading the page's text blocks (PDF.js text positions) ----------
  const TXT = new Map();
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  function pageInfo(n) {
    const x = api.READING, doc = api.doc;
    if (!x || !doc) return Promise.resolve(null);
    const key = x.c + ":" + n;
    if (!TXT.has(key)) {
      TXT.set(key, (async () => {
        const page = await doc.getPage(n);
        const vp = page.getViewport({ scale: 1 });
        let items = [];
        try { items = (await page.getTextContent()).items || []; } catch (e) { items = []; }
        return { pw: vp.width, ph: vp.height, blocks: findBlocks(items, vp) };
      })().catch((e) => { console.warn(e); TXT.delete(key); return null; }));
    }
    return TXT.get(key);
  }
  function findBlocks(items, vp) {
    const W = vp.width, H = vp.height, raw = [], dirs = [0, 0, 0, 0];
    for (const it of items) {
      if (!it || !it.transform || !it.str || !it.str.trim()) continue;
      const t = mul(vp.transform, it.transform);
      const fh = Math.hypot(t[2], t[3]); if (!(fh > 0.5) || fh > Math.max(W, H) * 0.25) continue;
      const len = Math.hypot(t[0], t[1]) || 1, dx = t[0] / len, dy = t[1] / len, w = Math.max(0, it.width || 0);
      const q = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 2)) % 4) + 4) % 4;
      dirs[q] += it.str.length;
      raw.push({ t, fh, dx, dy, w });
    }
    if (!raw.length) return [];
    // work in the frame where the text runs left to right (pages turned by /Rotate or drawn sideways)
    const q = dirs.indexOf(Math.max(...dirs));
    const fwd = [(x, y) => [x, y], (x, y) => [y, -x], (x, y) => [-x, -y], (x, y) => [-y, x]][q];
    const back = [(X, Y) => [X, Y], (X, Y) => [-Y, X], (X, Y) => [-X, -Y], (X, Y) => [Y, -X]][q];
    const rs = [];
    for (const { t, fh, dx, dy, w } of raw) {
      const ox = t[4], oy = t[5], ux = t[2], uy = t[3];
      const P = [[ox - ux * 0.25, oy - uy * 0.25], [ox + dx * w - ux * 0.25, oy + dy * w - uy * 0.25], [ox + ux, oy + uy], [ox + dx * w + ux, oy + dy * w + uy]].map(([x, y]) => fwd(x, y));
      const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
      rs.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), h: fh, base: fwd(ox, oy)[1] });
    }
    // words into lines
    rs.sort((a, b) => (a.base - b.base) || (a.x0 - b.x0));
    const lines = [];
    for (const r of rs) {
      let hit = null;
      for (let k = lines.length - 1; k >= Math.max(0, lines.length - 8); k--) {
        const l = lines[k], hh = Math.min(l.h, r.h);
        if (Math.abs(l.base - r.base) < 0.5 * hh && r.x0 < l.x1 + 2.5 * Math.max(l.h, r.h) && r.x1 > l.x0 - 2.5 * Math.max(l.h, r.h)) { hit = l; break; }
      }
      if (hit) { hit.x0 = Math.min(hit.x0, r.x0); hit.x1 = Math.max(hit.x1, r.x1); hit.y0 = Math.min(hit.y0, r.y0); hit.y1 = Math.max(hit.y1, r.y1); hit.h = Math.max(hit.h, r.h); }
      else lines.push({ ...r });
    }
    // lines into paragraphs: a new one starts after a wider gap, at an indent, a change of size,
    // or after a line that stopped short
    lines.sort((a, b) => (a.y0 - b.y0) || (a.x0 - b.x0));
    const blocks = [];
    for (const l of lines) {
      let best = null, bestGap = Infinity;
      for (const b of blocks) {
        const p = b.last, hh = Math.max(l.h, p.h), gap = l.y0 - p.y1;
        if (gap > 0.95 * hh || gap < -0.7 * hh) continue;
        const ov = Math.min(l.x1, b.x1) - Math.max(l.x0, b.x0);
        if (ov < 0.3 * Math.min(l.x1 - l.x0, b.x1 - b.x0)) continue;
        if (l.h > p.h * 1.3 || p.h > l.h * 1.3) continue;
        const ind = l.x0 - p.x0;
        if (ind > 0.8 * hh && ind < 9 * hh && l.x1 > b.x1 - 3 * hh) continue;
        if (b.n >= 2 && p.x1 < b.x1 - 0.28 * (b.x1 - b.x0)) continue;
        if (gap < bestGap) { bestGap = gap; best = b; }
      }
      if (best) {
        best.x0 = Math.min(best.x0, l.x0); best.x1 = Math.max(best.x1, l.x1); best.y1 = Math.max(best.y1, l.y1);
        best.last = l; best.n++; best.hs += l.h;
      } else blocks.push({ x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, last: l, n: 1, hs: l.h });
    }
    return blocks.map((b) => {
      const h = b.hs / b.n, p = back(b.x0 - 0.55 * h, b.y0 - 0.5 * h), r = back(b.x1 + 0.55 * h, b.y1 + 0.5 * h);
      const f = (v, M) => clamp(v / M, 0.004, 0.996);
      return { b: [f(Math.min(p[0], r[0]), W), f(Math.min(p[1], r[1]), H), f(Math.max(p[0], r[0]), W), f(Math.max(p[1], r[1]), H)] };
    }).filter((o) => o.b[2] - o.b[0] > 0.008 && o.b[3] - o.b[1] > 0.008);
  }
  // the block the drag went over; else the dragged rectangle itself
  function snap(d) {
    const pts = d.pts; if (!pts.length) return null;
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const info = d.info;
    if (info && info.blocks.length) {
      let best = null, bs = 0;
      for (const o of info.blocks) {
        const [a, b, c, e] = o.b;
        let hits = 0;
        for (const [x, y] of pts) if (x >= a && x <= c && y >= b && y <= e) hits++;
        const iw = Math.max(0, Math.min(c, x1) - Math.max(a, x0)), ih = Math.max(0, Math.min(e, y1) - Math.max(b, y0));
        const score = hits + (iw * ih) / Math.max(1e-6, (c - a) * (e - b)) * 3;
        if (score > bs) { bs = score; best = o; }
      }
      if (best && bs >= 1) return best.b.slice();
    }
    if (x1 - x0 > 0.06 && y1 - y0 > 0.025) return [x0, y0, x1, y1];
    return null;
  }

  // ---------- holes in the book ----------
  function holeMap(c) {
    const m = new Map(), add = (n, h) => { if (!m.has(n)) m.set(n, []); m.get(n).push(h); };
    for (const t of api.items) {
      if (t.k === "clip" && t.c === c && Array.isArray(t.box)) { add(t.p, { t, m: false }); add(mateOf(t.p), { t, m: true }); }
      if (t.k === "collage" && Array.isArray(t.pieces)) {
        for (const pc of t.pieces) if (pc && pc.c === c && Array.isArray(pc.box)) { add(pc.p, { t: pc, m: false }); add(mateOf(pc.p), { t: pc, m: true }); }
      }
    }
    return m;
  }
  let HOLES = new Map(), HC = null;
  const refreshMap = (c) => { HC = c || (api.READING && api.READING.c) || null; HOLES = HC ? holeMap(HC) : new Map(); };
  function applyHoles(el) {
    if (!el || !el.dataset || !el.dataset.pdf) return;
    el.querySelectorAll(":scope > .cut-hole").forEach((h) => h.remove());
    const list = HOLES.get(Number(el.dataset.pdf)); if (!list) return;
    for (const { t, m } of list) {
      const b = m ? mirrorBox(t.box) : t.box;
      const h = document.createElement("div");
      h.className = "cut-hole";
      h.dataset.b = b.join(",");
      Object.assign(h.style, { left: b[0] * 100 + "%", top: b[1] * 100 + "%", width: (b[2] - b[0]) * 100 + "%", height: (b[3] - b[1]) * 100 + "%", clipPath: polyCss(outline(t, m)) });
      h.append(document.createElement("canvas"));
      el.append(h);
      paintHole(el, h);
    }
  }
  // what shows through: the same spot of the page beneath, in the shadow of the sheet above it
  function paintHole(el, h) {
    try {
      const P = api.PAGES, G = api.G, x = api.READING; if (!G || !x) return;
      const i = P.indexOf(el); if (i < 0) return;
      const ui = G.land ? (i % 2 === 0 ? i + 2 : i - 2) : i + 1, under = P[ui];
      const b = h.dataset.b.split(",").map(Number);
      const k = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.max(2, Math.round((b[2] - b[0]) * G.pw * k)), hh = Math.max(2, Math.round((b[3] - b[1]) * G.ph * k));
      const c = h.querySelector("canvas"); c.width = w; c.height = hh;
      const g = c.getContext("2d");
      const uc = under && under.dataset.pdf && !under.classList.contains("torn") ? under.querySelector("canvas") : null;
      if (uc && uc.width) g.drawImage(uc, b[0] * uc.width, b[1] * uc.height, (b[2] - b[0]) * uc.width, (b[3] - b[1]) * uc.height, 0, 0, w, hh);
      else { g.fillStyle = under && under.classList.contains("cv") ? (api.COL[x.c] || ["#5a3a22"])[0] : under && under.classList.contains("ep") ? "#cdbb96" : api.paperOf(x).css; g.fillRect(0, 0, w, hh); }
      g.fillStyle = "rgba(34,22,10,.46)"; g.fillRect(0, 0, w, hh);
      const s = Math.max(3, Math.min(w, hh) * 0.18);
      let gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, "rgba(10,6,2,.55)"); gr.addColorStop(1, "rgba(10,6,2,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, s);
      gr = g.createLinearGradient(0, 0, s, 0); gr.addColorStop(0, "rgba(10,6,2,.45)"); gr.addColorStop(1, "rgba(10,6,2,0)");
      g.fillStyle = gr; g.fillRect(0, 0, s, hh);
    } catch (e) { console.warn(e); }
  }
  function holesAround(idx) {
    const P = api.PAGES;
    for (let j = idx - 2; j <= idx + 2; j++) {
      const p = P[j]; if (!p || !p.dataset.pdf || !HOLES.has(Number(p.dataset.pdf))) continue;
      p.querySelectorAll(":scope > .cut-hole").forEach((h) => paintHole(p, h));
    }
  }
  api.on("closed", () => { HC = null; });
  api.on("page", ({ el, n, x }) => { if (x && HC !== x.c) refreshMap(x.c); if (HOLES.has(n)) applyHoles(el); });
  api.on("drawn", ({ el }) => { if (HOLES.size) holesAround(api.PAGES.indexOf(el)); });
  const reHoleAll = () => {
    if (!api.READING) return;
    refreshMap();
    api.PAGES.forEach((p) => { if (p.dataset.pdf && (HOLES.has(Number(p.dataset.pdf)) || p.querySelector(":scope > .cut-hole"))) applyHoles(p); });
  };
  api.on("dropped", reHoleAll);

  // ---------- cutting ----------
  function pageRect(idx) {
    const G = api.G, rb = box.getBoundingClientRect(), cur = api.curIdx();
    return { left: !G.land || idx === cur ? rb.left : rb.left + G.pw, top: rb.top, w: G.pw, h: G.ph };
  }
  function clearOv() { ov.innerHTML = ""; }
  function mark(d) {
    const b = snap(d); d.cand = b;
    if (!b) { ov.innerHTML = ""; return; }
    const R = d.rect, x = R.left + b[0] * R.w, y = R.top + b[1] * R.h, w = (b[2] - b[0]) * R.w, h = (b[3] - b[1]) * R.h;
    ov.innerHTML = `<rect class="cut-mark" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2"/>`;
  }
  let markRaf = 0;
  const markSoon = () => { if (!markRaf) markRaf = requestAnimationFrame(() => { markRaf = 0; if (D) mark(D); }); };

  box.addEventListener("pointerdown", (e) => {
    if (!stillMine() || BUSY || D || e.button > 0) return;
    const x = api.READING;
    if (!x || !api.pf || !api.G) return;
    e.preventDefault(); e.stopPropagation();
    const idx = api.pageUnder(e.clientX);
    const el = idx === null ? null : api.PAGES[idx];
    const cv = el && el.querySelector("canvas");
    if (!el || x.virtual || !cv || !cv.width) { snip(); return; }
    const rect = pageRect(idx), n = Number(el.dataset.pdf);
    D = { pid: e.pointerId, idx, n, el, rect, pts: [], info: null, cand: null };
    addPt(D, e);
    try { box.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    placeHand(e.clientX, e.clientY);
    pageInfo(n).then((info) => { if (D && D.n === n) { D.info = info; markSoon(); } });
  });
  function addPt(d, e) {
    const fx = clamp((e.clientX - d.rect.left) / d.rect.w, 0, 1), fy = clamp((e.clientY - d.rect.top) / d.rect.h, 0, 1);
    const l = d.pts[d.pts.length - 1];
    if (!l || Math.hypot(fx - l[0], fy - l[1]) > 0.006) d.pts.push([fx, fy]);
  }
  box.addEventListener("pointermove", (e) => {
    if (!D || e.pointerId !== D.pid) return;
    addPt(D, e); placeHand(e.clientX, e.clientY); markSoon();
  });
  const up = async (e) => {
    const d = D; if (!d || e.pointerId !== d.pid) return;
    D = null;
    if (e.type === "pointercancel") { clearOv(); return; }
    addPt(d, e);
    if (!d.info) d.info = await pageInfo(d.n);
    const b = snap(d);
    if (!b || !api.READING || api.PAGES[d.idx] !== d.el) { clearOv(); snip(); return; }
    const c0 = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    for (const { t, m } of HOLES.get(d.n) || []) {   // already cut there
      const hb = m ? mirrorBox(t.box) : t.box;
      if (c0[0] > hb[0] && c0[0] < hb[2] && c0[1] > hb[1] && c0[1] < hb[3]) { clearOv(); snip(); return; }
    }
    try { await cut(d, b); } catch (err) { console.error(err); } finally { BUSY = false; clearOv(); }
  };
  box.addEventListener("pointerup", up);
  box.addEventListener("pointercancel", up);

  async function cut(d, b) {
    BUSY = true;
    const x = api.READING, info = d.info || {};
    const id = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const t = { id, k: "clip", c: x.c, p: d.n, box: b.map((v) => +v.toFixed(4)), pw: Math.round(info.pw || 0) || undefined, ph: Math.round(info.ph || 0) || undefined };
    const R = d.rect, pts = outline(t, false);
    const pr = { left: R.left + b[0] * R.w, top: R.top + b[1] * R.h, w: (b[2] - b[0]) * R.w, h: (b[3] - b[1]) * R.h };
    await snipAround(pr, pts);
    if (api.READING !== x || api.PAGES[d.idx] !== d.el) return;
    // the piece, from the page as it is drawn
    const src = d.el.querySelector("canvas");
    if (!src || !src.width) return;
    const sx = b[0] * src.width, sy = b[1] * src.height, sw = (b[2] - b[0]) * src.width, sh = (b[3] - b[1]) * src.height;
    const big = document.createElement("canvas");
    big.width = Math.max(1, Math.round(sw)); big.height = Math.max(1, Math.round(sh));
    big.getContext("2d").drawImage(src, sx, sy, sw, sh, 0, 0, big.width, big.height);
    const tw = Math.min(360, big.width), th = document.createElement("canvas");
    th.width = Math.max(1, tw); th.height = Math.max(1, Math.round(tw * sh / sw));
    th.getContext("2d").drawImage(big, 0, 0, th.width, th.height);
    t.th = th.toDataURL("image/jpeg", 0.8);
    api.addItem(t);
    refreshMap();
    applyHoles(d.el);
    const mate = api.PAGES.find((p) => p.dataset.pdf === String(mateOf(d.n)));
    if (mate) applyHoles(mate);
    // lift and fly
    const fly = document.createElement("div");
    fly.className = "cut-fly";
    Object.assign(fly.style, { left: pr.left + "px", top: pr.top + "px", width: pr.w + "px", height: pr.h + "px" });
    const inner = document.createElement("div");
    inner.style.clipPath = polyCss(pts);
    inner.append(big);
    fly.append(inner);
    reader.append(fly);
    api.SFX.rustle();
    api.flyToTable(fly, pr, [{ transform: "translate(-6px, -18px) rotate(-3deg) scale(1.06)", offset: 0.22 }]);
    api.buzz(10);
  }

  // the scissors run round the outline, snipping
  function snipAround(pr, pts) {
    return new Promise((res) => {
      const P = pts.map(([x, y]) => [pr.left + (x / 100) * pr.w, pr.top + (y / 100) * pr.h]);
      P.push(P[0]);
      const segs = []; let L = 0;
      for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); segs.push(l); L += l; }
      const d = "M" + P.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
      ov.innerHTML = `<path class="cut-line" d="${d}" style="stroke-dasharray:${L.toFixed(1)};stroke-dashoffset:${L.toFixed(1)}"/>`;
      const path = ov.firstElementChild;
      const dur = clamp(L * 1.5, 650, 1500);
      let acc = 0;
      for (let i = 0; i < segs.length; i++) { snip((acc / L) * dur / 1000 + 0.02); acc += segs[i]; }
      hand.classList.add("snipping");
      const S = handSize(), t0 = performance.now();
      const step = (now) => {
        const f = clamp((now - t0) / dur, 0, 1), at = f * L;
        path.style.strokeDashoffset = (L - at).toFixed(1);
        let s = 0, k = 0;
        while (k < segs.length - 1 && s + segs[k] < at) { s += segs[k]; k++; }
        const q = segs[k] ? (at - s) / segs[k] : 0, a = P[k], c = P[k + 1] || P[k];
        const px = a[0] + (c[0] - a[0]) * q, py = a[1] + (c[1] - a[1]) * q;
        const ang = (Math.atan2(c[1] - a[1], c[0] - a[0]) * 180) / Math.PI + 45;
        hand.style.transformOrigin = `${TIP[0] * S}px ${TIP[1] * S}px`;
        hand.style.transform = `translate(${Math.round(px - TIP[0] * S)}px, ${Math.round(py - TIP[1] * S)}px) rotate(${ang.toFixed(1)}deg)`;
        if (f < 1) requestAnimationFrame(step);
        else { hand.classList.remove("snipping"); hand.style.transformOrigin = ""; placeHand(px, py); res(); }
      };
      requestAnimationFrame(step);
    });
  }

  // ---------- on the side table: clips ----------
  const clipW = (t) => { const [pw] = dimsPt(t); return clamp(((t.box[2] - t.box[0]) * pw) / A4[0], 0.22, 1.3); };
  const clipAspect = (t) => { const [pw, ph] = dimsPt(t); return ((t.box[2] - t.box[0]) * pw) / Math.max(1e-3, (t.box[3] - t.box[1]) * ph); };
  const bookLabel = (t) => { const x = api.BY[t.c]; return x ? `${x.a}, «${x.o}», p. ${t.p}` : ""; };
  api.register("clip", {
    aspect: (t) => clipAspect(t),
    html: (t) => `<div class="paper cut-clip" data-id="${t.id}" style="aspect-ratio:${clipAspect(t).toFixed(3)};clip-path:${polyCss(outline(t, false))};` +
      `${t.th ? `background-image:url(${t.th})` : ""}"></div>`,
    label: (t) => { const s = bookLabel(t); return s ? s + " (recorte)" : ""; },
    pdf: async ({ out, t, L }) => {
      const d = await libDoc(t.c, L);
      if (d && t.p <= d.getPageCount()) {
        let pg = null;
        try {
          [pg] = await out.copyPages(d, [t.p - 1]);
          const cb = pg.getCropBox(), rot = norm(pg.getRotation().angle), [s0, t0, s1, t1] = unrot(t.box, rot);
          const x = cb.x + s0 * cb.width, y = cb.y + t0 * cb.height, w = (s1 - s0) * cb.width, h = (t1 - t0) * cb.height;
          pg.setMediaBox(x, y, w, h); pg.setCropBox(x, y, w, h);
          pg.setTrimBox(x, y, w, h); pg.setBleedBox(x, y, w, h); pg.setArtBox(x, y, w, h);
        } catch (e) { console.warn(e); pg = null; }
        if (pg) { out.addPage(pg); return; }
      }
      const [pw, ph] = dimsPt(t), W = (t.box[2] - t.box[0]) * pw, H = (t.box[3] - t.box[1]) * ph;
      const img = await out.embedJpg(await cropJpg(t, 3));
      out.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
    },
  });
  const norm = (a) => (((Number(a) || 0) % 360) + 360) % 360;
  function unrot(b, rot) {
    const map = (u, v) => (rot === 90 ? [v, u] : rot === 180 ? [1 - u, v] : rot === 270 ? [1 - v, 1 - u] : [u, 1 - v]);
    const p = map(b[0], b[1]), q = map(b[2], b[3]);
    return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  }
  const LIBD = new Map();
  function libDoc(c, L) {
    if (!LIBD.has(c)) {
      LIBD.set(c, api.srcBytes(c)
        .then((b) => L.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false }))
        .then((d) => (d.isEncrypted ? null : d), () => null));
    }
    return LIBD.get(c);
  }
  // a region of a book page drawn by PDF.js
  async function renderCrop(t, targetW, maxScale = 4) {
    const pd = await api.pjsDoc(t.c), page = await pd.getPage(t.p), v1 = page.getViewport({ scale: 1 });
    const bw = (t.box[2] - t.box[0]) * v1.width, bh = (t.box[3] - t.box[1]) * v1.height;
    const scale = Math.min(maxScale, targetW / Math.max(1, bw)), vp = page.getViewport({ scale });
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(bw * scale)); cv.height = Math.max(1, Math.round(bh * scale));
    await page.render({ canvas: cv, viewport: vp, transform: [1, 0, 0, 1, -t.box[0] * vp.width, -t.box[1] * vp.height] }).promise;
    return cv;
  }
  async function cropJpg(t, scale) {
    const [pw] = dimsPt(t);
    const cv = await renderCrop(t, (t.box[2] - t.box[0]) * pw * scale, scale);
    const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.88));
    return new Uint8Array(await blob.arrayBuffer());
  }
  // thumbnails dropped to save room come back from the PDF
  async function refill() {
    for (const t of [...api.items]) {
      if (!api.SIDE) return;
      if (t.k !== "clip" || t.th) continue;
      try {
        const cv = await renderCrop(t, 360);
        t.th = api.snapshot(cv, cv.width, cv.height).toDataURL("image/jpeg", 0.78);
        api.saveItems();
        stable.querySelectorAll(`.paper[data-id="${t.id}"]`).forEach((p) => { p.style.backgroundImage = `url(${t.th})`; });
      } catch (e) { console.warn(e); }
    }
  }

  // ---------- collage: blank sheets glued with clips ----------
  const pieceHtml = (pc) => {
    const [pw] = dimsPt(pc), W = ((pc.box[2] - pc.box[0]) * pw * (pc.s || 1)) / A4[0];
    return `<i style="left:${(pc.x * 100).toFixed(2)}%;top:${(pc.y * 100).toFixed(2)}%;width:${(W * 100).toFixed(2)}%;` +
      `aspect-ratio:${clipAspect(pc).toFixed(3)};transform:translate(-50%,-50%) rotate(${(pc.r || 0).toFixed(1)}deg);` +
      `clip-path:${polyCss(outline(pc, false))};${pc.th ? `background-image:url(${pc.th})` : ""}"></i>`;
  };
  api.register("collage", {
    aspect: () => A4[0] / A4[1],
    html: (t) => `<div class="paper cut-col" data-id="${t.id}" style="aspect-ratio:${(A4[0] / A4[1]).toFixed(3)}">` +
      `${(Array.isArray(t.pieces) ? t.pieces : []).filter((p) => p && Array.isArray(p.box)).map(pieceHtml).join("")}</div>`,
    label: (t) => {
      const ps = (Array.isArray(t.pieces) ? t.pieces : []).map(bookLabel).filter(Boolean);
      return ps.length ? "Recortes: " + [...new Set(ps)].join("; ") : "";
    },
    pdf: async ({ out, t, L }) => {
      const pg = out.addPage(A4);
      for (const pc of Array.isArray(t.pieces) ? t.pieces : []) {
        try { await placePiece(out, pg, pc, L); } catch (e) { console.warn(e); }
      }
    },
  });
  async function placePiece(out, pg, pc, L) {
    const s = pc.s || 1, th = pc.r || 0;
    const cx = pc.x * A4[0], cy = A4[1] - pc.y * A4[1];
    const at = (W, H, deg) => {
      const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      return { x: cx - (ca * W / 2 - sa * H / 2), y: cy - (sa * W / 2 + ca * H / 2), width: W, height: H, rotate: L.degrees(deg) };
    };
    const d = await libDoc(pc.c, L);
    if (d && pc.p <= d.getPageCount()) {
      try {
        const sp = d.getPage(pc.p - 1), cb = sp.getCropBox(), rot = norm(sp.getRotation().angle), [s0, t0, s1, t1] = unrot(pc.box, rot);
        const bb = { left: cb.x + s0 * cb.width, bottom: cb.y + t0 * cb.height, right: cb.x + s1 * cb.width, top: cb.y + t1 * cb.height };
        const emb = await out.embedPage(sp, bb);
        pg.drawPage(emb, at((bb.right - bb.left) * s, (bb.top - bb.bottom) * s, -(th + rot)));
        return;
      } catch (e) { console.warn(e); }
    }
    const [pw, ph] = dimsPt(pc);
    const img = await out.embedJpg(await cropJpg(pc, 3));
    pg.drawImage(img, at((pc.box[2] - pc.box[0]) * pw * s, (pc.box[3] - pc.box[1]) * ph * s, -th));
  }

  // the pile of blank sheets at the table's edge
  const pile = document.createElement("div");
  pile.className = "cut-pile";
  pile.setAttribute("aria-label", "Hojas en blanco");
  pile.innerHTML = [[-3, 4, -7], [2, 3, 4], [-1, 1, -2], [1, -1, 6], [0, -2, -3]]
    .map(([x, y, r]) => `<i style="--x:${x}px;--y:${y}px;--r:${r}deg"></i>`).join("");
  stable.append(pile);
  let PD = null;
  pile.addEventListener("pointerdown", (e) => {
    if (PD || e.button > 0) return;
    e.preventDefault(); e.stopPropagation(); api.ac();
    PD = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, g: null };
    try { pile.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  });
  pile.addEventListener("pointermove", (e) => {
    const d = PD; if (!d || e.pointerId !== d.pid) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
    if (!d.moved) {
      d.moved = true; api.SFX.rustle();
      d.g = document.createElement("div"); d.g.className = "cut-ghost"; stable.append(d.g);
    }
    const tr = stable.getBoundingClientRect();
    d.g.style.left = ((e.clientX - tr.left) / tr.width) * 100 + "%";
    d.g.style.top = ((e.clientY - tr.top) / tr.height) * 100 + "%";
  });
  const pileEnd = (e) => {
    const d = PD; if (!d || e.pointerId !== d.pid) return;
    PD = null;
    if (d.g) d.g.remove();
    if (e.type === "pointercancel") return;
    const tr = stable.getBoundingClientRect();
    let px = d.moved ? (e.clientX - tr.left) / tr.width - 0.5 : -0.18 + Math.random() * 0.06;
    let py = d.moved ? (e.clientY - tr.top) / tr.height - 0.5 : -0.04 + Math.random() * 0.06;
    const len = Math.hypot(px, py);
    if (d.moved && len > 0.5) { api.SFX.rustle(); return; }   // let go off the table: it stays on the pile
    if (len > 0.42) { px *= 0.42 / len; py *= 0.42 / len; }
    const t = api.addItem({ k: "collage", pieces: [], x: +((px + 0.5) * 100).toFixed(1), y: +((py + 0.5) * 100).toFixed(1), r: Math.round(Math.random() * 10 - 5) });
    api.SFX.rustle();
    const el = stable.querySelector(`.it[data-id="${t.id}"]`);
    if (el) el.classList.add("new");
  };
  pile.addEventListener("pointerup", pileEnd);
  pile.addEventListener("pointercancel", pileEnd);

  // dropping a clip on a collage sheet glues it there
  let LX = -1e4, LY = -1e4;
  const track = (e) => { LX = e.clientX; LY = e.clientY; };
  addEventListener("pointermove", track, { capture: true, passive: true });
  addEventListener("pointerup", track, { capture: true, passive: true });
  const nowhere = document.createElement("i");
  function collageAt(x, y) {
    if (!api.SIDE) return null;
    for (const n of document.elementsFromPoint(x, y)) {
      const it = n.closest && n.closest("#stable .it.k-collage");
      if (it && !it.classList.contains("drag")) return it;
    }
    return null;
  }
  api.target({
    get el() {
      const it = collageAt(LX, LY);
      stable.querySelectorAll(".it.k-collage.want").forEach((n) => { if (n !== it) n.classList.remove("want"); });
      return it || nowhere;
    },
    accept: (o) => !!o && !o.ids && o.k === "clip" && !!collageAt(LX, LY),
    drop: (o) => {
      const it = collageAt(LX, LY), t = it && api.thingOf(it.dataset.id);
      if (!t || t.k !== "collage") { api.renderItems(); return; }
      const paper = it.querySelector(".paper") || it, r = paper.getBoundingClientRect();
      const w = paper.offsetWidth || r.width, h = paper.offsetHeight || r.height;
      const dx = LX - (r.left + r.width / 2), dy = LY - (r.top + r.height / 2), a = ((t.r || 0) * Math.PI) / 180;
      const lx = Math.cos(a) * dx + Math.sin(a) * dy, ly = -Math.sin(a) * dx + Math.cos(a) * dy;
      if (!Array.isArray(t.pieces)) t.pieces = [];
      t.pieces.push({ id: o.id, c: o.c, p: o.p, box: o.box, pw: o.pw, ph: o.ph, th: o.th,
        x: +clamp(lx / w + 0.5, 0, 1).toFixed(4), y: +clamp(ly / h + 0.5, 0, 1).toFixed(4), r: Math.round((o.r || 0) - (t.r || 0)), s: 1 });
      const arr = api.items, i = arr.indexOf(o);
      if (i >= 0) arr.splice(i, 1);
      api.bump();
      api.itemsChanged();
      glue(); api.buzz(8);
    },
  });

  // sizes on the table follow the real size of the piece
  api.on("items", () => {
    stable.querySelectorAll(".it.k-clip").forEach((el) => {
      const t = api.thingOf(el.dataset.id);
      if (t && Array.isArray(t.box)) el.style.width = `calc(var(--D) * ${(0.2 * clipW(t)).toFixed(4)})`;
    });
  });
  api.on("side", ({ on }) => {
    HC = null;
    if (on) { refill(); return; }
    PD = null;
    LIBD.clear();
  });
}
