// Dust and wear on the spines, dog-ears in the open book.
// Dust settles on every spine with the time since the book was last opened; a book never opened starts dusty,
// more so the later it comes in the reading order. Rubbing a spine wipes it where you rub (mouse: back and forth
// with the button up; finger: sideways swipes), with a soft brushing and motes falling in the lamp light.
// Books opened often get a worn spine, books read to the end a broken-in one. The page you stopped at has its
// top corner folded; tap the fold to smooth it out. Closing a book folds the corner of the page you were on.
export default function init(api) {
  const { clamp, rnd, hash } = api;
  const caseEl = document.getElementById("case");
  const box = api.rooms.box;
  const DAY = 864e5, TAU = 28 * DAY, ROWS = 40, TOPPX = 4;
  const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or private */ } };
  const safe = (f) => function (...a) { try { return f.apply(this, a); } catch (e) { console.error("wear", e); } };
  const canSound = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;

  const DUST = obj(api.keep("wear.dust", {}));
  const EARS = obj(api.keep("wear.ears", {}));
  for (const c of Object.keys(DUST)) {
    const d = DUST[c];
    if (!d || typeof d !== "object" || typeof d.m !== "string" || !(d.w > 0) || !/^[0-9]*$/.test(d.m)) delete DUST[c];
  }
  for (const c of Object.keys(EARS)) if (!(Number.isInteger(EARS[c]) && EARS[c] >= 0)) delete EARS[c];

  // ---------- how much dust ----------
  const grow = (ms) => 1 - Math.exp(-Math.max(0, ms) / TAU);
  let RANK = new Map();
  function rankBooks() {
    const xs = (api.ORDER || []).filter(Boolean);
    RANK = new Map(xs.map((x, i) => [x.c, xs.length > 1 ? i / (xs.length - 1) : 0]));
  }
  function amount(c) {
    const s = Number(api.SEEN[c]) || 0, t = Date.now();
    if (s > 0) return grow(t - s);
    const st = 0.3 + 0.5 * (RANK.has(c) ? RANK.get(c) : 0.5);
    return st + (1 - st) * grow(t - (Number(api.BORN) || t));
  }
  const colsOf = (x) => clamp(Math.round((10 + Math.sqrt(x && x.p ? x.p[0] : 40) * 3.4) / 4), 2, 24);

  // Wiped places: per book a grid (cols x ROWS over spine + top) of the dust left, 0..1, and when it was wiped.
  const MASK = new Map(), DIRTY = new Set();
  function maskOf(c, make) {
    const seen = Number(api.SEEN[c]) || 0;
    let m = MASK.get(c);
    if (m && m.w <= seen) { MASK.delete(c); delete DUST[c]; DIRTY.add(c); m = null; }   // opened since: dust starts over
    if (!m && DUST[c]) {
      const d = DUST[c], cols = colsOf(api.BY[c]);
      if (d.w > seen && d.m.length === cols * ROWS) {
        const r = new Float32Array(cols * ROWS);
        for (let i = 0; i < r.length; i++) r[i] = clamp((d.m.charCodeAt(i) - 48) / 9, 0, 1);
        m = { r, w: d.w, cols, fresh: false };
        MASK.set(c, m);
      } else { delete DUST[c]; DIRTY.add(c); }
    }
    if (!m && make) {
      const cols = colsOf(api.BY[c]);
      m = { r: new Float32Array(cols * ROWS).fill(1), w: Date.now(), cols, fresh: true };
      MASK.set(c, m);
    }
    return m;
  }
  // before wiping again, fold the dust that has grown back since the last wipe into the grid
  function rebase(c, m) {
    if (m.fresh) return;
    m.fresh = true;
    const t = Date.now(); if (t - m.w < 60000) return;
    const D = amount(c), g = grow(t - m.w);
    for (let i = 0; i < m.r.length; i++) m.r[i] = D > 0.001 ? clamp((D * m.r[i] + g * (1 - m.r[i])) / D, 0, 1) : 0;
    m.w = t;
  }

  // ---------- drawing the dust ----------
  let SPECK = null;
  function speck() {
    if (SPECK) return SPECK;
    const c = document.createElement("canvas"); c.width = c.height = 96;
    const g = c.getContext("2d"), r = rnd(4517);
    for (let i = 0; i < 430; i++) {
      const v = r(), s = 0.5 + r() * 1.3;
      g.fillStyle = v < 0.55 ? `rgba(228,221,206,${(0.35 + r() * 0.5).toFixed(2)})`
        : v < 0.85 ? `rgba(146,139,127,${(0.3 + r() * 0.5).toFixed(2)})` : `rgba(252,248,238,${(0.5 + r() * 0.4).toFixed(2)})`;
      g.fillRect(r() * 96, r() * 96, s, s);
    }
    g.lineCap = "round";
    for (let i = 0; i < 28; i++) {
      const x = r() * 96, y = r() * 96, a = r() * Math.PI * 2, l = 2 + r() * 5;
      g.strokeStyle = `rgba(236,229,215,${(0.3 + r() * 0.4).toFixed(2)})`; g.lineWidth = 0.5;
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a + 1) * l * 0.6, y + Math.sin(a + 1) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    return (SPECK = c);
  }
  const lvlCv = document.createElement("canvas"), lvlG = lvlCv.getContext("2d");

  function drawDust(el) {
    const c = el.dataset.c, x = api.BY[c]; if (!x) return;
    let cv = el.querySelector(":scope > canvas.wr-dust");
    const W = el.offsetWidth, H = el.offsetHeight + TOPPX; if (!W || H <= TOPPX) return;
    const D = amount(c), m = maskOf(c, false), g0 = m ? grow(Date.now() - m.w) : 0, cols = m ? m.cols : colsOf(x);
    if (D < 0.02) { if (cv) cv.remove(); return; }
    if (!cv) { cv = document.createElement("canvas"); cv.className = "wr-dust"; el.append(cv); }
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (lvlCv.width !== cols || lvlCv.height !== ROWS) { lvlCv.width = cols; lvlCv.height = ROWS; }
    const im = lvlG.createImageData(cols, ROWS), d = im.data, jr = rnd(hash(c + ":top"));
    for (let row = 0; row < ROWS; row++) {
      const y = (row + 0.5) / ROWS * H - TOPPX;
      const prof = y < 0 ? 0.95 : y < 7 ? 0.62 : 0.46 - 0.26 * clamp(y / (H - TOPPX), 0, 1);
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col, f = m ? m.r[i] : 1;
        let a = (D * f + g0 * (1 - f)) * prof;
        if (row === 0) a *= 0.55 + 0.45 * jr();   // a fluffy, uneven top edge
        const p = i * 4;
        d[p] = 178; d[p + 1] = 172; d[p + 2] = 160; d[p + 3] = Math.round(clamp(a, 0, 1) * 255);
      }
    }
    lvlG.putImageData(im, 0, 0);
    const g = cv.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, W, H);
    g.imageSmoothingEnabled = true;
    g.drawImage(lvlCv, 0, 0, W, H);
    g.globalCompositeOperation = "source-atop";
    const h = hash(c), ox = h % 96, oy = (h >>> 8) % 96;
    g.save(); g.translate(-ox, -oy);
    g.fillStyle = g.createPattern(speck(), "repeat"); g.fillRect(ox, oy, W, H);
    g.restore();
    g.globalCompositeOperation = "source-over";
  }

  // ---------- wear ----------
  function line(g, x0, y0, x1, y1) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  function drawWear(el) {
    const c = el.dataset.c, n = Number(api.OPENS[c]) || 0, read = api.READ.has(c);
    const wl = n > 0 ? clamp(Math.log2(1 + n) / 5, 0.15, 1) : 0;
    el.classList.toggle("wr-r", wl >= 0.4 && !read);
    el.classList.toggle("wr-soft", read);
    let cv = el.querySelector(":scope > canvas.wr-wear");
    if (!wl && !read) { if (cv) cv.remove(); return; }
    const W = el.offsetWidth, H = el.offsetHeight; if (!W || !H) return;
    const P = 3, sc = Math.min(2, window.devicePixelRatio || 1);
    if (!cv) { cv = document.createElement("canvas"); cv.className = "wr-wear"; el.insertBefore(cv, el.querySelector(":scope > canvas.wr-dust")); }
    cv.width = Math.round((W + 2 * P) * sc); cv.height = Math.round((H + 2 * P) * sc);
    const g = cv.getContext("2d"), r = rnd(hash(c + ":wear")), cloth = (api.COL[c] || ["#555"])[0];
    g.setTransform(sc, 0, 0, sc, P * sc, P * sc);
    g.lineCap = "round";
    g.save();
    g.beginPath();
    if (g.roundRect) g.roundRect(0, 0, W, H, read ? [6, 6, 3, 3] : wl >= 0.4 ? [4, 4, 2, 2] : [3, 3, 1, 1]); else g.rect(0, 0, W, H);
    g.clip();
    if (wl) {
      // rounded by the hand: lighter down the middle, darker at the joints
      const hl = g.createLinearGradient(0, 0, W, 0);
      hl.addColorStop(0, `rgba(0,0,0,${(0.16 * wl).toFixed(3)})`);
      hl.addColorStop(0.5, `rgba(255,240,215,${(0.08 * wl).toFixed(3)})`);
      hl.addColorStop(1, `rgba(0,0,0,${(0.16 * wl).toFixed(3)})`);
      g.fillStyle = hl; g.fillRect(0, 0, W, H);
      // head and tail rubbed pale where the finger pulls the book out
      for (const top of [true, false]) {
        const bh = H * (0.05 + 0.08 * wl), y0 = top ? 0 : H - bh;
        const gr = g.createLinearGradient(0, top ? 0 : H, 0, top ? bh : H - bh);
        gr.addColorStop(0, `rgba(238,226,203,${(0.36 * wl).toFixed(3)})`); gr.addColorStop(1, "rgba(238,226,203,0)");
        g.fillStyle = gr; g.fillRect(0, y0, W, bh);
        const k = Math.round(W * (0.3 + wl));
        for (let i = 0; i < k; i++) {
          const x = r() * W, y = top ? r() * bh * 0.9 : H - r() * bh * 0.9, l = 1 + r() * 3.5 * wl;
          g.strokeStyle = `rgba(245,236,218,${(0.12 + r() * 0.3 * wl).toFixed(3)})`; g.lineWidth = 0.5 + r() * 0.6;
          line(g, x, y, x + (r() - 0.5) * 0.8, y + (top ? l : -l));
        }
      }
      // creases down the spine
      if (W >= 13) {
        const nc = Math.max(1, Math.round(wl * 3.2));
        for (let i = 0; i < nc; i++) {
          const x0 = W * (0.22 + r() * 0.56), y0 = H * (0.03 + r() * 0.1), y1 = H * (0.88 + r() * 0.1);
          const w1 = (r() - 0.5) * 2, w2 = (r() - 0.5) * 2, x1 = x0 + (r() - 0.5) * 1.6;
          for (const [dx, col, lw] of [[0, `rgba(0,0,0,${(0.3 * wl).toFixed(3)})`, 0.9], [0.9, `rgba(255,244,222,${(0.24 * wl).toFixed(3)})`, 0.7]]) {
            g.strokeStyle = col; g.lineWidth = lw;
            g.beginPath(); g.moveTo(x0 + dx, y0);
            g.bezierCurveTo(x0 + w1 + dx, y0 + (y1 - y0) * 0.33, x1 + w2 + dx, y0 + (y1 - y0) * 0.66, x1 + dx, y1);
            g.stroke();
          }
        }
        if (wl > 0.55) {
          for (let i = 0; i < 3; i++) {
            const x = r() * W, y = H * (0.08 + r() * 0.12) * (i === 2 ? 9 : 1), l = 3 + r() * 6, s = (r() - 0.5) * 1.4;
            g.strokeStyle = `rgba(0,0,0,${(0.22 * wl).toFixed(3)})`; g.lineWidth = 0.7;
            line(g, x, y, x + l, y + l * s);
            g.strokeStyle = `rgba(255,244,222,${(0.18 * wl).toFixed(3)})`;
            line(g, x, y + 0.8, x + l, y + l * s + 0.8);
          }
        }
      }
    }
    if (read) {
      // broken in: the colour softened, the hinges hollowed where the spine bent open
      g.fillStyle = "rgba(255,236,206,.07)"; g.fillRect(0, 0, W, H);
      const ed = g.createLinearGradient(0, 0, W, 0);
      ed.addColorStop(0, "rgba(0,0,0,.18)"); ed.addColorStop(0.18, "rgba(0,0,0,0)");
      ed.addColorStop(0.82, "rgba(0,0,0,0)"); ed.addColorStop(1, "rgba(0,0,0,.18)");
      g.fillStyle = ed; g.fillRect(0, 0, W, H);
      for (const y of [H * 0.085, H * 0.915, H * (0.3 + r() * 0.4)]) {
        g.strokeStyle = "rgba(0,0,0,.15)"; g.lineWidth = 0.8; line(g, W * 0.08, y, W * 0.92, y + (r() - 0.5) * 1.5);
        g.strokeStyle = "rgba(255,240,215,.12)"; g.lineWidth = 0.7; line(g, W * 0.08, y + 1, W * 0.92, y + 1);
      }
    }
    g.restore();
    // frayed corners: the board shows through, threads stick out past the edge
    if (wl) {
      for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) {
        const s = Math.min(W * 0.3, 1.5 + wl * 3.2 * (0.6 + r() * 0.6));
        g.fillStyle = `rgba(196,178,146,${(0.3 + 0.4 * wl).toFixed(3)})`;
        g.beginPath(); g.moveTo(cx, cy + sy * s);
        g.quadraticCurveTo(cx + sx * s * 0.35, cy + sy * s * 0.35, cx + sx * s, cy); g.lineTo(cx, cy); g.closePath(); g.fill();
        const nt = Math.round(2 + wl * 7);
        for (let i = 0; i < nt; i++) {
          const along = r() < 0.5, d = r() * s * 1.6;
          const x = cx + (along ? sx * d : 0), y = cy + (along ? 0 : sy * d);
          const ang = Math.atan2(-sy, -sx) + (r() - 0.5) * 1.6, l = 0.8 + r() * 2.6 * wl;
          g.strokeStyle = r() < 0.55 ? `rgba(230,218,195,${(0.5 + r() * 0.4).toFixed(2)})` : cloth;
          g.lineWidth = 0.45 + r() * 0.35;
          line(g, x, y, x + Math.cos(ang) * l, y + Math.sin(ang) * l);
        }
      }
    }
  }

  // ---------- decorating the shelves ----------
  let JOB = 0;
  function decorateAll() {
    rankBooks();
    const els = [...caseEl.querySelectorAll(".bk[data-c]")], tok = ++JOB;
    let i = 0;
    const step = () => {
      if (tok !== JOB) return;
      const end = Math.min(els.length, i + 14);
      for (; i < end; i++) decorate(els[i]);
      if (i < els.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const decorate = safe((el) => { if (el && el.isConnected) { drawWear(el); drawDust(el); } });
  api.on("layout", decorateAll);
  api.ready(decorateAll);
  api.on("closed", ({ x }) => {
    if (!x || x.virtual) return;
    maskOf(x.c, false);
    if (DIRTY.size) saveDust();
    const el = api.spineEl(x.c); if (el) decorate(el);
  });

  // ---------- wiping ----------
  let RB = null, raf = 0, svT = 0, lastSnd = 0, lastMote = 0, MOTES = 0;
  const redraw = new Set(), rects = new Map();
  const rectOf = (el) => { let r = rects.get(el); if (!r) { r = el.getBoundingClientRect(); rects.set(el, r); } return r; };
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      for (const el of redraw) if (el.isConnected) decorateDust(el);
      redraw.clear();
    });
  }
  const decorateDust = safe(drawDust);

  function spineAt(px, py) {
    const n = document.elementFromPoint(px, py);
    const b = n && n.closest ? n.closest(".bk[data-c]") : null;
    return b && caseEl.contains(b) && !b.classList.contains("out") ? b : null;
  }
  function inside(el, px, py) {
    const r = rectOf(el);
    return px >= r.left && px <= r.right && py >= r.top - TOPPX && py <= r.bottom;
  }
  function brush(el, px, py, amt) {
    const cv = el.querySelector(":scope > canvas.wr-dust"); if (!cv) return 0;
    const c = el.dataset.c, rc = rectOf(cv); if (!rc.width || !rc.height) return 0;
    const u = (px - rc.left) / rc.width, v = (py - rc.top) / rc.height;
    if (u < -0.15 || u > 1.15 || v < -0.05 || v > 1.05) return 0;
    const m = maskOf(c, true); rebase(c, m);
    const cols = m.cols, cx = u * cols, cy = v * ROWS;
    const rx = Math.max(0.9, 9 / rc.width * cols), ry = Math.max(0.9, 9 / rc.height * ROWS), D = amount(c);
    let got = 0;
    for (let row = Math.max(0, Math.floor(cy - ry)); row <= Math.min(ROWS - 1, Math.ceil(cy + ry)); row++) {
      for (let col = Math.max(0, Math.floor(cx - rx)); col <= Math.min(cols - 1, Math.ceil(cx + rx)); col++) {
        const dx = (col + 0.5 - cx) / rx, dy = (row + 0.5 - cy) / ry, dd = dx * dx + dy * dy;
        if (dd >= 1) continue;
        const i = row * cols + col, before = m.r[i];
        m.r[i] = Math.max(0, before - amt * (1 - dd));
        got += (before - m.r[i]) * D;
      }
    }
    if (got > 0) { redraw.add(el); DIRTY.add(c); }
    return got;
  }
  function wipe(x0, y0, x1, y1, amt) {
    rects.clear();
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / 4));
    let el = null, got = 0, hx = x1, hy = y1;
    for (let s = 1; s <= n; s++) {
      const px = x0 + (x1 - x0) * s / n, py = y0 + (y1 - y0) * s / n;
      if (!el || !inside(el, px, py)) el = spineAt(px, py);
      if (!el) continue;
      const k = brush(el, px, py, amt);
      if (k > 0) { got += k; hx = px; hy = py; }
    }
    if (got <= 0.0005) return;
    schedule();
    clearTimeout(svT); svT = setTimeout(safe(saveDust), 700);
    const t = performance.now();
    if (t - lastSnd > 85 && canSound()) {
      lastSnd = t;
      api.burst({ dur: 0.07 + Math.random() * 0.05, type: "bandpass", f: 1500 + Math.random() * 1800, q: 0.45, vol: clamp(0.012 + got * 0.3, 0.012, 0.05) });
    }
    if (t - lastMote > 45 && MOTES < 28) { lastMote = t; motes(hx, hy, got); }
  }
  function motes(x, y, got) {
    const n = Math.min(3, 1 + Math.floor(got * 30));
    for (let i = 0; i < n; i++) {
      const m = document.createElement("i"), s = 1 + Math.random() * 2.2;
      m.className = "wr-mote";
      m.style.cssText = `left:${(x + (Math.random() - 0.5) * 12).toFixed(1)}px;top:${(y + (Math.random() - 0.5) * 6).toFixed(1)}px;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px`;
      document.body.append(m); MOTES++;
      const fall = 50 + Math.random() * 90, sw = (Math.random() - 0.5) * 40, dur = 1600 + Math.random() * 1600;
      const a = m.animate([
        { transform: "translate(0,0)", opacity: 0 },
        { transform: `translate(${(sw * 0.3).toFixed(1)}px,${(fall * 0.15).toFixed(1)}px)`, opacity: 1, offset: 0.12 },
        { transform: `translate(${(-sw * 0.4).toFixed(1)}px,${(fall * 0.55).toFixed(1)}px)`, opacity: 0.8, offset: 0.55 },
        { transform: `translate(${sw.toFixed(1)}px,${fall.toFixed(1)}px)`, opacity: 0 },
      ], { duration: dur, easing: "linear" });
      const done = () => { if (m.isConnected) { m.remove(); MOTES--; } };
      a.onfinish = done; a.oncancel = done;
    }
  }
  function saveDust() {
    for (const c of DIRTY) {
      const m = MASK.get(c);
      if (!m) { delete DUST[c]; continue; }
      let s = "";
      for (let i = 0; i < m.r.length; i++) s += String.fromCharCode(48 + Math.round(clamp(m.r[i], 0, 1) * 9));
      if (/^9*$/.test(s)) delete DUST[c]; else DUST[c] = { w: m.w, m: s };
    }
    DIRTY.clear();
    put("wear.dust", DUST);
  }
  addEventListener("pagehide", safe(() => { if (DIRTY.size) saveDust(); }));

  // Mouse: rubbing (back and forth, button up) over spines. Finger: sideways swipes that start on a spine.
  // A mouse with the button down is the core lifting a book; a held finger is too (it makes a ghost).
  caseEl.addEventListener("pointermove", safe((e) => {
    if (api.READING || api.SIDE || !api.CAT) { RB = null; return; }
    const mouse = e.pointerType === "mouse";
    if (mouse && e.buttons) { RB = null; return; }
    if (!mouse && !(e.target && e.target.closest && e.target.closest(".bk"))) return;
    const t = performance.now(), x = e.clientX, y = e.clientY;
    const R = RB;
    if (!R || R.id !== e.pointerId || t - R.t > 250) { RB = { id: e.pointerId, x, y, t, dir: 0, run: 0, rev: 0, tr: 0 }; return; }
    if (document.querySelector("body > .ghost")) { RB = null; return; }
    const dx = x - R.x, dy = y - R.y;
    R.t = t;
    if (!mouse && Math.abs(dy) > Math.abs(dx) * 1.2) { R.x = x; R.y = y; return; }
    const sd = Math.sign(dx);
    if (sd && sd !== R.dir) {
      if (R.dir && R.run > 5) { if (t - R.tr > 900) R.rev = 0; R.rev++; R.tr = t; }
      R.dir = sd; R.run = 0;
    }
    R.run += Math.abs(dx);
    if (!mouse || (R.rev >= 1 && t - R.tr < 900)) wipe(R.x, R.y, x, y, mouse ? 0.085 : 0.11);
    R.x = x; R.y = y;
  }), { passive: true });
  caseEl.addEventListener("pointerleave", (e) => { if (RB && RB.id === e.pointerId && e.pointerType === "mouse") RB = null; });
  const endTouch = (e) => { if (RB && RB.id === e.pointerId && e.pointerType !== "mouse") RB = null; };
  addEventListener("pointerup", endTouch, true);
  addEventListener("pointercancel", endTouch, true);

  // ---------- dog-ears ----------
  const earOf = (c) => (EARS[c] !== undefined ? EARS[c] : Number(api.POS[c]) > 0 ? Number(api.POS[c]) : 0);
  function addEar(el, c, n, fresh) {
    if (!el || el.querySelector(":scope > .wr-ear")) return;
    const d = document.createElement("div");
    d.className = "wr-ear" + (fresh ? " new" : "");
    d.dataset.c = c; d.dataset.n = String(n);
    d.innerHTML = '<i class="u"></i><i class="s s1"></i><i class="s s2"></i><i class="f"></i>';
    el.append(d);
  }
  api.on("page", ({ el, n, x }) => { if (x && !x.virtual && n > 0 && n === earOf(x.c)) addEar(el, x.c, n, false); });
  api.on("close", ({ x }) => {
    if (!x || x.virtual) return;
    const idx = api.curIdx(), n = idx - 1, N = api.N || n;
    if (n < 1 || n > N) return;
    if (EARS[x.c] === n && api.PAGES[idx] && api.PAGES[idx].querySelector(".wr-ear")) return;
    EARS[x.c] = n; put("wear.ears", EARS);
    const pg = api.PAGES[idx];
    if (pg && pg.dataset.pdf && !pg.classList.contains("torn")) {
      addEar(pg, x.c, n, true);
      if (canSound()) api.burst({ dur: 0.1, f: 2800, q: 0.7, vol: 0.06, at: 0.05 });
    }
  });
  function unfold(ear) {
    if (ear.classList.contains("go")) return;
    ear.classList.remove("new"); ear.classList.add("go");
    api.burst({ dur: 0.16, f: 3000, q: 0.6, vol: 0.09, crackle: true });
    api.burst({ dur: 0.08, type: "highpass", f: 5200, vol: 0.04, at: 0.06 });
    const c = ear.dataset.c;
    if (c) { EARS[c] = 0; put("wear.ears", EARS); }
    setTimeout(() => ear.remove(), 430);
  }
  // page-flip starts a corner fold on mousedown/touchstart: the fold is ours, so it never gets them
  for (const t of ["mousedown", "touchstart"]) {
    addEventListener(t, (e) => { if (e.target && e.target.closest && e.target.closest(".wr-ear")) e.stopImmediatePropagation(); }, { capture: true, passive: true });
  }
  let ED = null;
  box.addEventListener("pointerdown", (e) => {
    const ear = e.target && e.target.closest ? e.target.closest(".wr-ear") : null;
    ED = ear && !api.HOLD ? { ear, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
  }, true);
  addEventListener("pointerup", safe((e) => {
    const d = ED; if (!d || e.pointerId !== d.id) return;
    ED = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10 && performance.now() - d.t < 700 && d.ear.isConnected) { api.ac(); unfold(d.ear); }
  }));
  addEventListener("pointercancel", (e) => { if (ED && e.pointerId === ED.id) ED = null; });
}
