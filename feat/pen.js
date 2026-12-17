// The pencil. Drag it from the tray onto the open book: drawing on a page leaves graphite (thinner when the
// hand moves fast), a stroke run along a line of text becomes a clean underline, a tap in the margin starts a
// handwritten note (tap the note again to go on writing). Tap the pencil itself to turn it round and rub with
// the eraser. Drag it back to the tray, or tap its empty place there, to turn pages again.
// Storage, localStorage "pen.marks": {code: {page: {s:[{p:[[x, y, w]...]}], u:[{x0, x1, y, w}], n:[{id, x, y, w, t}]}}}
// x, y are page fractions, w a fraction of the page width. Drawn as an SVG overlay inside each page element.
export default function init(api) {
  const { clamp } = api;
  const reader = api.rooms.reader, box = api.rooms.box;
  const tray = document.getElementById("tray");
  const NS = "http://www.w3.org/2000/svg";
  const KEY = "pen.marks";
  const BASE = 0.0042;   // graphite width, fraction of the page width
  const FS = 0.036;      // margin note font size, fraction of the page width
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  const num = (v) => typeof v === "number" && isFinite(v);

  // ---------- storage ----------
  function clean(m) {
    if (!m || typeof m !== "object") return null;
    const s = (Array.isArray(m.s) ? m.s : []).filter((st) => st && Array.isArray(st.p) && st.p.length &&
      st.p.every((q) => Array.isArray(q) && q.length >= 3 && num(q[0]) && num(q[1]) && num(q[2])));
    const u = (Array.isArray(m.u) ? m.u : []).filter((l) => l && num(l.x0) && num(l.x1) && num(l.y) && num(l.w));
    const n = (Array.isArray(m.n) ? m.n : []).filter((t) => t && typeof t.id === "string" && num(t.x) && num(t.y) && num(t.w) && typeof t.t === "string");
    return s.length || u.length || n.length ? { s, u, n } : null;
  }
  function load() {
    const v = api.keep(KEY, {}), out = {};
    if (!v || typeof v !== "object" || Array.isArray(v)) return out;
    for (const c of Object.keys(v)) {
      const b = v[c]; if (!b || typeof b !== "object") continue;
      for (const p of Object.keys(b)) { const m = clean(b[p]); if (m) (out[c] ||= {})[p] = m; }
    }
    return out;
  }
  const M = load();
  const marks = (c, n) => ((M[c] ||= {})[n] ||= { s: [], u: [], n: [] });
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 300); };
  function flush() {
    clearTimeout(saveT); saveT = 0;
    for (const c of Object.keys(M)) {
      for (const p of Object.keys(M[c])) { const m = M[c][p]; if (!m.s.length && !m.u.length && !m.n.length) delete M[c][p]; }
      if (!Object.keys(M[c]).length) delete M[c];
    }
    try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) { console.warn("pen", e); }
  }
  addEventListener("pagehide", flush);

  // ---------- graphite grain, the pencil drawing ----------
  function noiseCanvas(size, seed, fn) {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d"), im = g.createImageData(size, size), r = api.rnd(seed);
    for (let i = 0; i < im.data.length; i += 4) fn(im.data, i, r);
    g.putImageData(im, 0, 0);
    return c;
  }
  const GRAIN = noiseCanvas(48, 7331, (d, i, r) => {
    const a = r(); d[i] = 50; d[i + 1] = 50; d[i + 2] = 57;
    d[i + 3] = Math.round(255 * (a < 0.14 ? 0.1 + a : 0.58 + 0.4 * r()));
  });
  const HOLES = noiseCanvas(64, 911, (d, i, r) => { const a = r(); d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = a < 0.15 ? 210 : Math.round(a * 55); });

  const defs = document.createElementNS(NS, "svg");
  defs.setAttribute("class", "pen-defs"); defs.setAttribute("width", "0"); defs.setAttribute("height", "0"); defs.setAttribute("aria-hidden", "true");
  defs.innerHTML = `<defs>
<pattern id="pen-grain" patternUnits="userSpaceOnUse" width="48" height="48"><image href="${GRAIN.toDataURL()}" width="48" height="48" style="image-rendering:pixelated"/></pattern>
<linearGradient id="pen-paint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7d76f"/><stop offset=".3" stop-color="#e6ae2d"/><stop offset=".31" stop-color="#cf961f"/><stop offset=".66" stop-color="#d9a12a"/><stop offset=".67" stop-color="#b07a17"/><stop offset="1" stop-color="#86580f"/></linearGradient>
<linearGradient id="pen-wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfa46c"/><stop offset="1" stop-color="#f3dbaf"/></linearGradient>
<linearGradient id="pen-fer" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7f4ea"/><stop offset=".3" stop-color="#b9b4a6"/><stop offset=".55" stop-color="#ece8db"/><stop offset="1" stop-color="#75716a"/></linearGradient>
<linearGradient id="pen-rub" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4b2a8"/><stop offset=".5" stop-color="#da7f76"/><stop offset="1" stop-color="#ad5a52"/></linearGradient>
<path id="pen-sil" d="M0 7 L10 4.3 L33 1 H192 Q199 1 199 7 Q199 13 192 13 H33 L10 9.7 Z"/>
<g id="pen-shape">
<path d="M0 7 L10 4.3 L10 9.7 Z" fill="#2c2c31"/>
<path d="M10 4.3 L33 1 L33 13 L10 9.7 Z" fill="url(#pen-wood)"/>
<path d="M33 1 L30.4 2.5 L33 4 L30.4 5.5 L33 7 L30.4 8.5 L33 10 L30.4 11.5 L33 13 L36 13 L36 1 Z" fill="url(#pen-paint)"/>
<rect x="35" y="1" width="135" height="12" fill="url(#pen-paint)"/>
<rect x="35" y="4.4" width="135" height=".7" fill="rgba(255,255,255,.2)"/>
<rect x="35" y="9.2" width="135" height=".7" fill="rgba(0,0,0,.16)"/>
<rect x="155" y="1" width="2.4" height="12" fill="#2d4637"/>
<rect x="170" y=".5" width="14" height="13" rx="1" fill="url(#pen-fer)"/>
<path d="M172.5 .6 V13.4 M175.5 .6 V13.4 M178.5 .6 V13.4 M181.5 .6 V13.4" stroke="rgba(60,55,45,.35)" stroke-width=".6"/>
<path d="M184 1.1 H192 Q199 1.1 199 7 Q199 12.9 192 12.9 H184 Z" fill="url(#pen-rub)"/>
</g></defs>`;
  document.body.append(defs);

  // ---------- the pencil in the tray and in the hand ----------
  const spot = document.createElement("div");
  spot.className = "pen-spot";
  spot.setAttribute("aria-label", "Lápiz");
  spot.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="translate(7 41) rotate(-45) scale(.235) translate(0 -7)">` +
    `<use class="groove" href="#pen-sil"/><use class="pc" href="#pen-shape"/></g></svg>`;
  api.tray.add(spot, 1);

  const pencil = document.createElement("div");
  pencil.className = "pen-obj";
  pencil.innerHTML = `<svg viewBox="0 -9 200 32" aria-hidden="true"><line class="hit" x1="80" y1="7" x2="197" y2="7"/><use href="#pen-shape"/></svg>`;

  let OUT = false, END = "t", P = { x: 0, y: 0 }, ANG = -56, TILT = 0, L = 150, TH = 24;
  let CARRY = null, ST = null, homing = null;
  function sizePencil() {
    const G = api.G;
    L = Math.round(clamp((G ? G.pw : 400) * 0.4, 110, 190)); TH = (L * 32) / 200;
    pencil.style.width = L + "px"; pencil.style.height = TH + "px";
  }
  // P is the working end (tip or eraser); the body always runs up and to the right of it.
  function placePencil() {
    const a = ((ANG + TILT) * Math.PI) / 180;
    const cx = P.x + (Math.cos(a) * L) / 2, cy = P.y + (Math.sin(a) * L) / 2;
    const rot = ANG + TILT + (END === "e" ? 180 : 0);
    pencil.style.transform = `translate(${(cx - L / 2).toFixed(1)}px, ${(cy - TH / 2).toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`;
  }
  const near = (el, x, y, pad) => { const r = el.getBoundingClientRect(); return r.width > 0 && x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad; };

  spot.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    if (OUT) { ST = { pid: e.pointerId, home: true, sx: e.clientX, sy: e.clientY, moved: false }; return; }
    if (!api.READING || !api.pf || CARRY) return;
    try { takeOut(e); } catch (err) { console.error(err); }
  });

  function takeOut(e) {
    api.emit("tool", { name: "pen" });
    if (homing) { homing.cancel(); homing = null; }
    OUT = true; END = "t"; TILT = 0;
    api.hold("pen"); api.ac();
    document.documentElement.classList.add("pen-out");
    spot.classList.add("out");
    sizePencil();
    reader.append(pencil);
    pencil.classList.add("carry");
    const a = (ANG * Math.PI) / 180;
    CARRY = { pid: e.pointerId, dx: (-Math.cos(a) * L) / 2, dy: (-Math.sin(a) * L) / 2 };   // held by the middle
    P = { x: e.clientX + CARRY.dx, y: e.clientY + CARRY.dy };
    placePencil();
    pencil.animate([{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1 }], { duration: 170, easing: "ease-out" });
    try { spot.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    api.tone(1800, 1500, 0.04, 0.02, "triangle");
    prefetch();
  }

  pencil.addEventListener("pointerdown", (e) => {
    if (!OUT || CARRY || S || e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    if (ED) finishEdit();
    ST = { pid: e.pointerId, home: false, sx: e.clientX, sy: e.clientY, moved: false };
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  });
  addEventListener("pointermove", (e) => {
    if (CARRY && e.pointerId === CARRY.pid) { P = { x: e.clientX + CARRY.dx, y: e.clientY + CARRY.dy }; placePencil(); return; }
    if (ST && e.pointerId === ST.pid && !ST.moved && Math.hypot(e.clientX - ST.sx, e.clientY - ST.sy) > 6) {
      ST.moved = true;
      if (!ST.home) {   // the pencil is picked up and carried
        CARRY = { pid: ST.pid, dx: P.x - ST.sx, dy: P.y - ST.sy }; ST = null;
        pencil.classList.add("carry");
        P = { x: e.clientX + CARRY.dx, y: e.clientY + CARRY.dy }; placePencil();
      }
    }
  });
  const endHand = (e) => {
    if (CARRY && e.pointerId === CARRY.pid) {
      CARRY = null; pencil.classList.remove("carry");
      if (near(tray, e.clientX, e.clientY, 14) || near(spot, e.clientX, e.clientY, 14)) home();
      else api.burst({ dur: 0.04, type: "lowpass", f: 900, vol: 0.06 });
      return;
    }
    if (ST && e.pointerId === ST.pid) {
      const s = ST; ST = null;
      if (e.type === "pointercancel" || s.moved) return;
      if (s.home) home(); else turn();
    }
  };
  addEventListener("pointerup", endHand);
  addEventListener("pointercancel", endHand);

  function turn() {
    END = END === "t" ? "e" : "t";
    pencil.classList.add("turn"); placePencil();
    setTimeout(() => pencil.classList.remove("turn"), 420);
    api.tone(700, 520, 0.06, 0.025, "triangle");
  }

  function home(instant) {
    if (!OUT) return;
    if (S) endStroke(null);
    if (ED) finishEdit();
    OUT = false; CARRY = null; ST = null;
    api.release("pen");
    document.documentElement.classList.remove("pen-out");
    pencil.classList.remove("carry", "down", "turn");
    flush();
    const t = spot.getBoundingClientRect();
    if (instant || !t.width || !pencil.isConnected) { pencil.remove(); spot.classList.remove("out"); return; }
    const r = pencil.getBoundingClientRect();
    const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
    homing = pencil.animate([{ translate: "0 0", scale: 1, opacity: 1 }, { translate: `${dx}px ${dy}px`, scale: 0.3, opacity: 0.2 }],
      { duration: 260, easing: "cubic-bezier(.4,0,.6,1)" });
    homing.onfinish = () => { homing = null; if (!OUT) pencil.remove(); spot.classList.remove("out"); };
  }

  // ---------- pages ----------
  const pageEl = (n) => {
    const PG = api.PAGES, el = PG[n + 1];
    return el && el.dataset.pdf === String(n) ? el : PG.find((p) => p.dataset && p.dataset.pdf === String(n)) || null;
  };
  function visible() {
    if (!api.pf || !api.READING || !api.G) return [];
    const cur = api.curIdx(), out = [];
    for (const i of api.G.land ? [cur, cur + 1] : [cur]) {
      const el = api.PAGES[i];
      if (el && el.dataset.pdf && !el.classList.contains("torn")) out.push(i);
    }
    return out;
  }
  function pageRect(idx) {
    const G = api.G, rb = box.getBoundingClientRect(), cur = api.curIdx();
    return { left: G.land && idx !== cur ? rb.left + G.pw : rb.left, top: rb.top, w: G.pw, h: G.ph };
  }
  function pageAt(x, y) {
    for (const idx of visible()) {
      const r = pageRect(idx);
      if (x >= r.left && x <= r.left + r.w && y >= r.top && y <= r.top + r.h) {
        const el = api.PAGES[idx];
        return { idx, el, n: Number(el.dataset.pdf), r };
      }
    }
    return null;
  }

  // Where the text sits on a page (PDF.js text layer): lines for underlines, the block for the margins.
  const TXT = new Map();
  const textNow = (c, n) => { const v = TXT.get(c + ":" + n); return v && !v.then ? v : null; };
  function textInfo(c, n, page) {
    const k = c + ":" + n;
    if (TXT.has(k)) return TXT.get(k);
    const doc = api.doc; if (!doc) return null;
    const pr = (async () => {
      const pg = page || (await doc.getPage(n));
      const vp = pg.getViewport({ scale: 1 }), W = vp.width, H = vp.height, m = vp.transform;
      const tc = await pg.getTextContent();
      const raw = [];
      for (const it of tc.items) {
        if (!it || !it.str || !it.str.trim() || !it.transform) continue;
        const t = it.transform;
        const a = m[0] * t[0] + m[2] * t[1], b = m[1] * t[0] + m[3] * t[1];
        const c2 = m[0] * t[2] + m[2] * t[3], d = m[1] * t[2] + m[3] * t[3];
        const e = m[0] * t[4] + m[2] * t[5] + m[4], f = m[1] * t[4] + m[3] * t[5] + m[5];
        if (Math.abs(b) > Math.abs(a) * 0.2) continue;   // turned text
        const h = Math.hypot(c2, d) || it.height || 10;
        const w = (it.width || 0) * Math.hypot(m[0], m[1]);
        const x0 = a >= 0 ? e : e - w;
        raw.push({ x0: x0 / W, x1: (x0 + w) / W, y: f / H, h: h / H });
      }
      raw.sort((p, q) => p.y - q.y || p.x0 - q.x0);
      const lines = [];
      for (const it of raw) {
        const ln = lines.find((l) => Math.abs(l.y - it.y) < Math.max(l.h, it.h) * 0.35 && it.x0 < l.x1 + 0.06 && it.x1 > l.x0 - 0.06);
        if (ln) { ln.x0 = Math.min(ln.x0, it.x0); ln.x1 = Math.max(ln.x1, it.x1); ln.h = Math.max(ln.h, it.h); }
        else lines.push({ ...it });
      }
      let bb = null;
      if (lines.length >= 3) {
        const q = (arr, p) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(p * (arr.length - 1))))];
        const xs0 = lines.map((l) => l.x0).sort((p, r) => p - r), xs1 = lines.map((l) => l.x1).sort((p, r) => p - r);
        bb = { x0: q(xs0, 0.1), x1: q(xs1, 0.9), y0: Math.min(...lines.map((l) => l.y - l.h)), y1: Math.max(...lines.map((l) => l.y + l.h * 0.3)) };
      }
      return { lines, b: bb };
    })();
    TXT.set(k, pr);
    pr.then((v) => TXT.set(k, v), () => TXT.delete(k));
    return pr;
  }
  function prefetch() {
    const x = api.READING; if (!x) return;
    for (const i of visible()) { try { textInfo(x.c, Number(api.PAGES[i].dataset.pdf)); } catch (e) { /* no text */ } }
  }

  // ---------- drawing the marks ----------
  const pt = (p) => `${f1(p[0])} ${f1(p[1])}`;
  function curve(A) {
    let d = "";
    for (let i = 1; i < A.length - 1; i++) d += `Q${pt(A[i])} ${f1((A[i][0] + A[i + 1][0]) / 2)} ${f1((A[i][1] + A[i + 1][1]) / 2)}`;
    return d + "L" + pt(A[A.length - 1]);
  }
  // a stroke as a filled outline: its width follows the stored widths, tapering at both ends
  function strokeD(Q, sx, sy) {
    const n = Q.length; if (!n) return "";
    if (n === 1) {
      const r = Q[0][2] * sx * 0.55, X = Q[0][0] * sx, Y = Q[0][1] * sy;
      return `M${f1(X - r)} ${f1(Y)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`;
    }
    const A = [], B = [];
    for (let i = 0; i < n; i++) {
      const p = Q[Math.max(0, i - 1)], q = Q[Math.min(n - 1, i + 1)];
      let tx = (q[0] - p[0]) * sx, ty = (q[1] - p[1]) * sy;
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const taper = Math.min(1, 0.4 + (0.6 * Math.min(i, n - 1 - i)) / 3);
      const r = Q[i][2] * sx * 0.5 * taper, X = Q[i][0] * sx, Y = Q[i][1] * sy;
      A.push([X - ty * r, Y + tx * r]); B.push([X + ty * r, Y - tx * r]);
    }
    B.reverse();
    return "M" + pt(A[0]) + curve(A) + "L" + pt(B[0]) + curve(B) + "Z";
  }
  function underD(u, sx, sy) {
    const X0 = u.x0 * sx, X1 = u.x1 * sx, Y = u.y * sy, h = u.w * sx * 0.5, Mx = (X0 + X1) / 2;
    return `M${f1(X0)} ${f1(Y - h * 0.5)}Q${f1(Mx)} ${f1(Y - h * 1.05)} ${f1(X1)} ${f1(Y - h * 0.7)}L${f1(X1 + h * 0.4)} ${f1(Y)}` +
      `L${f1(X1)} ${f1(Y + h * 0.6)}Q${f1(Mx)} ${f1(Y + h * 0.95)} ${f1(X0)} ${f1(Y + h * 0.5)}Z`;
  }
  const rotOf = (id) => ((api.hash(id) % 7) - 3) * 0.5;
  const RUB = new Map();   // margin notes being rubbed out: id -> distance rubbed

  function overlay(el, make) {
    let ov = el.querySelector(":scope > .pen-ov");
    if (!ov && make) {
      ov = document.createElement("div");
      ov.className = "pen-ov";
      ov.innerHTML = `<svg class="pen-svg" preserveAspectRatio="none" aria-hidden="true"><path class="pen-ink" fill="url(#pen-grain)"/><path class="pen-wet" fill="url(#pen-grain)"/></svg>`;
      el.insertBefore(ov, el.querySelector(":scope > .snote"));   // under any sticky note
    }
    return ov;
  }
  const viewH = () => (1000 * api.G.ph) / api.G.pw;
  function render(el, c, n) {
    if (!el || !api.G) return;
    const m = M[c] && M[c][n];
    const ov = overlay(el, !!m);
    if (!ov) return;
    const V = viewH(), svg = ov.firstElementChild;
    svg.setAttribute("viewBox", `0 0 1000 ${f1(V)}`);
    let d = "";
    if (m) { for (const s of m.s) d += strokeD(s.p, 1000, V); for (const u of m.u) d += underD(u, 1000, V); }
    svg.querySelector(".pen-ink").setAttribute("d", d);
    ov.querySelectorAll(".pen-n").forEach((x) => x.remove());
    if (!m) return;
    for (const t of m.n) {
      const dv = document.createElement("div");
      dv.className = "pen-n" + (ED && ED.c === c && ED.n === n && ED.id === t.id ? " ed" : "");
      dv.dataset.id = t.id;
      dv.style.cssText = `left:${(t.x * 100).toFixed(2)}%;top:${(t.y * 100).toFixed(2)}%;width:${(t.w * 100).toFixed(2)}%;--r:${rotOf(t.id)}deg`;
      if (RUB.has(t.id)) dv.style.opacity = String(clamp(1 - RUB.get(t.id) / 90, 0, 1));
      dv.textContent = t.t;
      ov.append(dv);
    }
  }
  function changed(c, n) {
    save();
    if (api.READING && api.READING.c === c) render(pageEl(n), c, n);
    api.bump();
    api.emit("marks", { c, n });
  }

  // ---------- writing, underlining, erasing ----------
  let S = null, rq = 0;
  box.addEventListener("pointerdown", (e) => {
    if (!OUT || e.button > 0 || S || CARRY || !api.READING) return;
    if (api.HOLD !== "pen") { if (api.HOLD) { home(); return; } api.hold("pen"); }
    const h = pageAt(e.clientX, e.clientY);
    if (!h) return;
    e.preventDefault();
    try { box.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    api.ac();
    const c = api.READING.c;
    try { textInfo(c, h.n); } catch (err) { /* no text layer */ }
    S = { pid: e.pointerId, c, n: h.n, el: h.el, r: h.r, pts: [], last: null, v: 0, moved: false,
      sx: e.clientX, sy: e.clientY, er: END === "e", dirty: false, snd: 0, wet: null };
    pencil.classList.add("down"); TILT = 0;
    point(e);
  });
  box.addEventListener("pointermove", (e) => {
    if (!S || e.pointerId !== S.pid) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of list.length ? list : [e]) { if (S) point(ev); }
    if (S && !S.moved && Math.hypot(e.clientX - S.sx, e.clientY - S.sy) > 4) S.moved = true;
  });
  const boxUp = (e) => { if (S && e.pointerId === S.pid) { try { endStroke(e); } catch (err) { console.error(err); } } };
  box.addEventListener("pointerup", boxUp);
  box.addEventListener("pointercancel", boxUp);

  function point(ev) {
    const s = S, x = ev.clientX, y = ev.clientY, t = ev.timeStamp || performance.now(), L0 = s.last;
    if (L0) TILT = TILT * 0.8 + clamp(((x - L0.x) / Math.max(1, t - L0.t)) * 6, -9, 9) * 0.2;
    P = { x, y }; placePencil();
    if (s.er) { erase(s, x, y, t); return; }
    const fx = clamp((x - s.r.left) / s.r.w, 0, 1), fy = clamp((y - s.r.top) / s.r.h, 0, 1);
    if (L0) {
      const d = Math.hypot(x - L0.x, y - L0.y);
      if (d < 1.4) return;
      s.v = s.v * 0.65 + (d / Math.max(1, t - L0.t)) * 0.35;
      s.snd += d;
    }
    let w = BASE * clamp(1.28 - s.v * 0.36, 0.55, 1.28);
    if (ev.pointerType === "pen" && ev.pressure > 0 && ev.pressure !== 0.5) w = BASE * clamp(0.4 + ev.pressure * 1.1, 0.4, 1.5);
    if (L0) w = L0.w * 0.6 + w * 0.4;
    s.pts.push([r4(fx), r4(fy), r5(w)]);
    s.last = { x, y, t, w };
    if (s.snd > 26) { s.snd = 0; api.burst({ dur: 0.05, type: "bandpass", f: 3600 + Math.random() * 1400, q: 1.4, vol: clamp(0.01 + s.v * 0.01, 0.01, 0.028) }); }
    if (!rq) rq = requestAnimationFrame(wet);
  }
  function wet() {
    rq = 0;
    const s = S; if (!s || s.er) return;
    if (!s.wet) {
      const ov = overlay(s.el, true);
      ov.firstElementChild.setAttribute("viewBox", `0 0 1000 ${f1(viewH())}`);
      s.wet = ov.querySelector(".pen-wet");
    }
    s.wet.setAttribute("d", strokeD(s.pts, 1000, viewH()));
  }
  function endStroke(e) {
    const s = S; S = null;
    cancelAnimationFrame(rq); rq = 0;
    pencil.classList.remove("down");
    TILT = 0; placePencil();
    if (s.wet) s.wet.setAttribute("d", "");
    if (s.er) { if (s.dirty) changed(s.c, s.n); return; }
    if (!e || e.type === "pointercancel") { if (s.pts.length > 2) commit(s); return; }
    if (!s.moved) { tap(s); return; }
    commit(s);
  }
  function commit(s) {
    const m = marks(s.c, s.n), pts = s.pts;
    if (!pts.length) return;
    const u = snap(pts, s.c, s.n, s.r);
    if (u) m.u.push(u);
    else {
      const st = { p: pts };
      m.s.push(st);
      const T = TXT.get(s.c + ":" + s.n);
      if (T && T.then) {   // the text layer was not ready: straighten it once it is
        T.then(() => {
          const u2 = snap(pts, s.c, s.n, s.r), mm = M[s.c] && M[s.c][s.n];
          if (u2 && mm && mm.s.includes(st)) { mm.s = mm.s.filter((q) => q !== st); mm.u.push(u2); changed(s.c, s.n); }
        }, () => {});
      }
    }
    changed(s.c, s.n);
  }
  // A stroke that runs along under a line of text becomes a straight underline.
  function snap(Q, c, n, r) {
    if (Q.length < 3) return null;
    let x0 = 1, x1 = 0, y0 = 1, y1 = 0, ys = 0, ws = 0, len = 0;
    Q.forEach((q, i) => {
      x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); ys += q[1]; ws += q[2];
      if (i) len += Math.hypot((q[0] - Q[i - 1][0]) * r.w, (q[1] - Q[i - 1][1]) * r.h);
    });
    const dx = (x1 - x0) * r.w, dy = (y1 - y0) * r.h, ym = ys / Q.length, w = ws / Q.length;
    if (dx < 16 || dy > Math.max(6, dx * 0.16) || len > dx * 1.35) return null;
    const T = textNow(c, n); if (!T) return null;
    if (!T.lines.length) return dy < dx * 0.08 ? { x0: r4(x0), x1: r4(x1), y: r4(ym), w: r5(w) } : null;   // a scanned page
    let best = null, bd = Infinity;
    for (const ln of T.lines) {
      if (Math.min(x1, ln.x1) - Math.max(x0, ln.x0) < (x1 - x0) * 0.4) continue;
      const lh = ln.h * r.h, below = (ym - ln.y) * r.h;
      if (below < -0.3 * lh || below > 0.9 * lh) continue;
      const dd = Math.abs(below - 0.22 * lh);
      if (dd < bd) { bd = dd; best = ln; }
    }
    if (!best) return null;
    return { x0: r4(Math.max(x0, best.x0 - 0.006)), x1: r4(Math.min(x1, best.x1 + 0.006)), y: r4(best.y + best.h * 0.2), w: r5(w * 0.9) };
  }

  function tap(s) {
    const q = s.pts[0]; if (!q) return;
    const x = s.r.left + q[0] * s.r.w, y = s.r.top + q[1] * s.r.h;
    const ov = overlay(s.el, false);
    if (ov) for (const d of ov.querySelectorAll(".pen-n")) if (near(d, x, y, 8)) { edit(s.c, s.n, d.dataset.id); return; }
    const mg = margin(textNow(s.c, s.n), q[0], q[1]);
    if (mg) { newNote(s, q[1], mg); return; }
    marks(s.c, s.n).s.push({ p: [q] });   // a dot, as a pencil leaves
    changed(s.c, s.n);
  }
  function margin(T, fx, fy) {
    const b = T && T.b;
    const bx0 = b ? b.x0 : 0.11, bx1 = b ? b.x1 : 0.89, by0 = b ? b.y0 : 0.07, by1 = b ? b.y1 : 0.93;
    if (fx < bx0 - 0.012) { const x = Math.max(0.012, Math.min(fx, bx0 - 0.075)); return { x, w: Math.max(0.07, bx0 - 0.005 - x) }; }
    if (fx > bx1 + 0.012) { const x = Math.min(fx, 0.915); return { x, w: Math.max(0.07, 0.985 - x) }; }
    if (fy < by0 - 0.012 || fy > by1 + 0.012) { const x = Math.min(fx, 0.8); return { x, w: Math.min(0.5, 0.985 - x) }; }
    return null;
  }
  function newNote(s, fy, mg) {
    const id = "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const fsH = (FS * api.G.pw) / api.G.ph;
    marks(s.c, s.n).n.push({ id, x: r4(mg.x), y: r4(clamp(fy - fsH * 0.6, 0, 0.96)), w: r4(mg.w), t: "" });
    render(s.el, s.c, s.n);
    edit(s.c, s.n, id);
  }

  function erase(s, x, y, t) {
    const prev = s.last || { x, y };
    s.last = { x, y, t };
    const m = M[s.c] && M[s.c][s.n]; if (!m) return;
    const R = Math.max(7, s.r.w * 0.024), dist = Math.hypot(x - prev.x, y - prev.y);
    const steps = Math.max(1, Math.ceil(dist / (R * 0.5)));
    let hit = false;
    for (let k = 1; k <= steps; k++) {
      const px = prev.x + ((x - prev.x) * k) / steps, py = prev.y + ((y - prev.y) * k) / steps;
      if (rub(m, (px - s.r.left) / s.r.w, (py - s.r.top) / s.r.h, R, s.r)) hit = true;
    }
    const ov = overlay(s.el, false);
    if (ov) for (const d of ov.querySelectorAll(".pen-n")) {
      if (!near(d, x, y, 4)) continue;
      const id = d.dataset.id, w = (RUB.get(id) || 0) + Math.max(dist, 2);
      RUB.set(id, w);
      d.style.opacity = String(clamp(1 - w / 90, 0, 1));
      if (w > 90) { m.n = m.n.filter((q) => q.id !== id); RUB.delete(id); hit = true; }
    }
    s.snd += dist;
    if (s.snd > 30) { s.snd = 0; api.burst({ dur: 0.07, type: "lowpass", f: 650, q: 0.7, vol: 0.05 }); }
    if (hit) {
      s.dirty = true;
      if (!rq) rq = requestAnimationFrame(() => { rq = 0; render(s.el, s.c, s.n); });
    }
  }
  // Rub out everything within R px of (fx, fy): strokes are cut where the eraser went through.
  function rub(m, fx, fy, R, r) {
    const W = r.w, H = r.h, R2 = R * R;
    const far = (q) => { const dx = (q[0] - fx) * W, dy = (q[1] - fy) * H; return dx * dx + dy * dy > R2; };
    const close = (a, b) => {
      const ax = (a[0] - fx) * W, ay = (a[1] - fy) * H, bx = (b[0] - fx) * W, by = (b[1] - fy) * H;
      const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
      const k = l2 ? clamp(-(ax * vx + ay * vy) / l2, 0, 1) : 0;
      const qx = ax + vx * k, qy = ay + vy * k;
      return qx * qx + qy * qy <= R2;
    };
    let hit = false;
    const out = [];
    for (const st of m.s) {
      const Q = st.p;
      let x0 = 2, x1 = -1, y0 = 2, y1 = -1;
      for (const q of Q) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      if ((fx - x1) * W > R || (x0 - fx) * W > R || (fy - y1) * H > R || (y0 - fy) * H > R) { out.push(st); continue; }
      const keep = Q.map(far);
      let touched = keep.some((k) => !k);
      if (!touched) for (let i = 0; i < Q.length - 1; i++) if (close(Q[i], Q[i + 1])) { touched = true; break; }
      if (!touched) { out.push(st); continue; }
      hit = true;
      let run = [];
      const cut = () => { if (run.length >= 2) out.push({ p: run }); run = []; };
      for (let i = 0; i < Q.length; i++) {
        if (!keep[i]) { cut(); continue; }
        run.push(Q[i]);
        if (i < Q.length - 1 && keep[i + 1] && close(Q[i], Q[i + 1])) cut();
      }
      cut();
    }
    m.s = out;
    const us = [];
    for (const u of m.u) {
      const dy = (u.y - fy) * H;
      if (Math.abs(dy) >= R) { us.push(u); continue; }
      const half = Math.sqrt(R2 - dy * dy) / W, a = fx - half, b = fx + half;
      if (b <= u.x0 || a >= u.x1) { us.push(u); continue; }
      hit = true;
      if ((a - u.x0) * W > 3) us.push({ ...u, x1: r4(a) });
      if ((u.x1 - b) * W > 3) us.push({ ...u, x0: r4(b) });
    }
    m.u = us;
    return hit;
  }

  // ---------- margin notes: typing goes through a hidden textarea (it brings up the phone keyboard) ----------
  let ED = null;
  const ta = document.createElement("textarea");
  ta.className = "pen-ta";
  ta.tabIndex = -1; ta.spellcheck = false;
  ta.setAttribute("autocomplete", "off"); ta.setAttribute("autocapitalize", "sentences");
  document.body.append(ta);
  const findNote = (e) => { const m = e && M[e.c] && M[e.c][e.n]; return m ? m.n.find((q) => q.id === e.id) : null; };
  const noteDom = (e) => { const el = e && api.READING && api.READING.c === e.c ? pageEl(e.n) : null; return el ? el.querySelector(`.pen-n[data-id="${e.id}"]`) : null; };
  function focusTA() { try { ta.focus({ preventScroll: true }); const k = ta.value.length; ta.setSelectionRange(k, k); } catch (e) { /* not focusable now */ } }
  function edit(c, n, id) {
    ED = { c, n, id, t0: performance.now() };
    const t = findNote(ED); if (!t) { ED = null; return; }
    ta.value = t.t;
    const d = noteDom(ED);
    if (d) {
      d.classList.add("ed");
      const b = d.getBoundingClientRect();
      ta.style.left = clamp(b.left, 0, innerWidth - 70) + "px"; ta.style.top = clamp(b.top, 0, innerHeight - 30) + "px";
    }
    focusTA();
  }
  function finishEdit() {
    const e = ED; if (!e) return;
    ED = null;
    if (document.activeElement === ta) ta.blur();
    const m = M[e.c] && M[e.c][e.n];
    if (m) m.n = m.n.filter((q) => q.id !== e.id || q.t.trim());
    changed(e.c, e.n);
  }
  ta.addEventListener("input", () => {
    const t = findNote(ED); if (!t) return;
    t.t = ta.value.slice(0, 500);
    const d = noteDom(ED); if (d) d.textContent = t.t;
    save();
  });
  ta.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); finishEdit(); }
  });
  ta.addEventListener("blur", () => {
    if (!ED || performance.now() - ED.t0 < 700) return;   // the tap that opened it may blur it once; the click puts it back
    setTimeout(() => { if (ED && document.activeElement !== ta) finishEdit(); }, 0);
  });
  document.addEventListener("click", () => { if (ED && document.activeElement !== ta && performance.now() - ED.t0 < 900) focusTA(); }, true);
  document.addEventListener("pointerdown", (e) => { if (ED && e.target !== ta) finishEdit(); }, true);

  // ---------- events ----------
  api.on("page", ({ el, n, x }) => { if (x && M[x.c] && M[x.c][n]) render(el, x.c, n); });
  api.on("drawn", ({ n, page, x }) => { if (OUT && x) { try { textInfo(x.c, n, page); } catch (e) { /* no text */ } } });
  api.on("flip", () => { if (S) endStroke(null); if (OUT) prefetch(); });
  api.on("built", () => { if (S) endStroke(null); if (OUT) { sizePencil(); placePencil(); } });
  api.on("close", () => home(true));
  api.on("closed", () => TXT.clear());
  api.on("tool", ({ name }) => { if (name !== "pen") home(); });

  // ---------- the same marks on a canvas: torn pages sent as PDF, the magnifying glass ----------
  function wrap(g, text, maxW) {
    const out = [];
    for (const para of String(text).split("\n")) {
      let line = "";
      for (const w of para.split(/(\s+)/)) {
        const test = line + w;
        if (line.trim() && g.measureText(test).width > maxW) { out.push(line.trimEnd()); line = w.trimStart(); } else line = test;
      }
      out.push(line);
    }
    return out;
  }
  function paintMarks(g, m, W, H) {
    let d = "";
    for (const s of m.s) d += strokeD(s.p, W, H);
    for (const u of m.u) d += underD(u, W, H);
    if (d) {
      const lay = document.createElement("canvas"); lay.width = W; lay.height = H;
      const lg = lay.getContext("2d");
      lg.fillStyle = "rgba(50,50,57,.88)"; lg.fill(new Path2D(d));
      lg.globalCompositeOperation = "destination-out";
      lg.fillStyle = lg.createPattern(HOLES, "repeat"); lg.fillRect(0, 0, W, H);
      g.drawImage(lay, 0, 0);
      lay.width = 0;
    }
    const fs = FS * W;
    g.save();
    g.fillStyle = "rgba(46,46,54,.86)"; g.font = `500 ${fs}px Caveat, cursive`; g.textBaseline = "top";
    for (const t of m.n) {
      if (!t.t) continue;
      g.save(); g.translate(t.x * W, t.y * H); g.rotate((rotOf(t.id) * Math.PI) / 180);
      wrap(g, t.t, t.w * W).forEach((ln, i) => g.fillText(ln, 0, i * fs * 1.02 + fs * 0.08));
      g.restore();
    }
    g.restore();
  }
  api.penDraw = (g, c, n, W, H) => { const m = M[c] && M[c][n]; if (m) paintMarks(g, m, W, H); };

  // where a page-sized picture goes on a pdf-lib page (crop box and /Rotate)
  function placeOn(page) {
    let b = null;
    try { b = page.getCropBox(); } catch (e) { b = null; }
    if (!b || !b.width) b = page.getMediaBox();
    const rot = ((((page.getRotation && page.getRotation().angle) || 0) % 360) + 360) % 360;
    const turned = rot === 90 || rot === 270;
    const at = rot === 90 ? [b.x + b.width, b.y] : rot === 180 ? [b.x + b.width, b.y + b.height] : rot === 270 ? [b.x, b.y + b.height] : [b.x, b.y];
    return { x: at[0], y: at[1], w: turned ? b.height : b.width, h: turned ? b.width : b.height, rot };
  }
  api.pdfHook.page.push(async ({ out, page, t, L: lib }) => {
    try {
      if (!t || (t.k || "page") !== "page") return;
      const m = M[t.c] && M[t.c][t.p];
      if (!m || !(m.s.length || m.u.length || m.n.some((q) => q.t))) return;
      const pl = placeOn(page);
      const W = Math.round(clamp(pl.w * 2.5, 600, 2200)), H = Math.round((W * pl.h) / pl.w);
      if (m.n.length) { try { await document.fonts.load(`500 ${Math.round(FS * W)}px Caveat`); } catch (e) { /* fallback font */ } }
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      paintMarks(cv.getContext("2d"), m, W, H);
      const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
      cv.width = 0;
      if (!blob) return;
      const img = await out.embedPng(new Uint8Array(await blob.arrayBuffer()));
      page.drawImage(img, { x: pl.x, y: pl.y, width: pl.w, height: pl.h, rotate: lib.degrees(pl.rot) });
    } catch (e) { console.warn("pen pdf", e); }
  });
}
