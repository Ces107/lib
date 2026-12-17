// The corkboard with red string.
// While reading, a red pushpin waits in the tray. Drag it onto a sentence (or tap the pin, then tap sentences):
// the sentence lights up, is cut out as a paper strip and flies to the corner of cork peeking into the reader.
// Tap the cork on the wall (or that corner): a large board fills the screen, scrolled by dragging the cork.
// Strips are dragged around; tap one strip and then another to run red thread between them; tap a thread to
// cut it; drag a strip out of the board and it falls. Pull the bottom rail up and the board rolls into a
// poster that lands on the side table for the pigeon.
export default function init(api) {
  const { esc, hash, rnd, clamp } = api;
  const W = 3200, H = 2200;                         // the cork, in px at 1x
  const PY = 12, PT = 26, PX = 13, PB = 10, FS = 16, LH = 21, CS = 11.5, CW = 7.4;   // strip layout
  const STORE = "board.all", VIEW = "board.view";
  const PINC = ["#b8231c", "#b8231c", "#b8231c", "#c8961e", "#2d5a92", "#2f6e46", "#ece4d2"];
  const pinColor = (id) => PINC[hash(id) % PINC.length];
  const SVGNS = "http://www.w3.org/2000/svg";

  // ---------- data ----------
  const widthFor = (t) => (t.length < 60 ? 210 : t.length < 140 ? 250 : 290);
  const linesFor = (s) => Math.max(1, Math.ceil((s.t.length * CW) / (s.w - 2 * PX)));
  const heightFor = (s) => PT + linesFor(s) * LH + 4 + 15 + PB;
  // A board saved before version 2 was 1000x800 with bigger strips: spread it over the middle of the new cork.
  function migrate(o) {
    const v = o && typeof o === "object" ? o : {};
    const old = v.ver !== 2;
    const s = (Array.isArray(v.s) ? v.s : [])
      .filter((x) => x && typeof x.id === "string" && typeof x.t === "string" && x.t && isFinite(x.x) && isFinite(x.y))
      .map((x) => {
        const n = { ...x, x: +x.x, y: +x.y, r: isFinite(x.r) ? clamp(+x.r, -8, 8) : 0, w: widthFor(x.t) };
        if (old) { n.x = 1000 + n.x * 1.2; n.y = 700 + n.y; }
        n.x = clamp(n.x, n.w / 2 + 10, W - n.w / 2 - 10); n.y = clamp(n.y, 20, H - 60);
        return n;
      });
    const ids = new Set(s.map((x) => x.id));
    const l = (Array.isArray(v.l) ? v.l : []).filter((p) => Array.isArray(p) && ids.has(p[0]) && ids.has(p[1]) && p[0] !== p[1]);
    return { ver: 2, s, l };
  }
  let B = migrate(api.keep(STORE, null));
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(B)); } catch (e) { /* full */ } };
  save();
  const byId = (id) => B.s.find((s) => s.id === id);
  const linked = (a, b) => B.l.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));

  // ---------- drawing (shared by the wall and the board up close) ----------
  const svgUrl = (w, h, body) =>
    `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)}")`;
  const turb = (id, f, seed, m) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="2" seed="${seed}" stitchTiles="stitch"/><feColorMatrix type="matrix" values="${m}"/></filter><rect width="100%" height="100%" filter="url(#${id})"/>`;
  document.documentElement.style.setProperty("--bd-cork", svgUrl(260, 260,
    turb("a", ".58", 4, "0 0 0 0 .26  0 0 0 0 .14  0 0 0 0 .05  0 0 0 3.2 -1.75") +
    turb("b", ".47", 11, "0 0 0 0 .95  0 0 0 0 .8  0 0 0 0 .56  0 0 0 3 -1.8") +
    turb("c", ".9", 2, "0 0 0 0 .3  0 0 0 0 .17  0 0 0 0 .07  0 0 0 2.4 -1.3")));

  const shortT = (o) => (o.length > 48 ? o.slice(0, 46).trim() + "…" : o);
  const cite = (s) => [s.a, s.o ? shortT(String(s.o)) : "", s.p ? "p. " + s.p : ""].filter(Boolean).join(" · ");
  const stripStyle = (s, sw) => `left:${(s.x - s.w / 2).toFixed(1)}px;top:${(s.y - PY).toFixed(1)}px;width:${s.w}px;transform:rotate(${((s.r || 0) + sw).toFixed(2)}deg)`;
  const stripHTML = (s) => `<div class="bd-strip" data-id="${esc(s.id)}" style="${stripStyle(s, 0)}"><p>${esc(s.t)}</p><small>${esc(cite(s))}</small></div>`;
  const pinHTML = (s) => `<i class="bd-pin" data-id="${esc(s.id)}" style="left:${s.x.toFixed(1)}px;top:${s.y.toFixed(1)}px;--pc:${pinColor(s.id)}"></i>`;
  function threadPath(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), sag = clamp(d * 0.035, 2, 40);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2 + 3 + 2 * sag;
    return `M${a.x.toFixed(1)} ${(a.y + 3).toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${(b.y + 3).toFixed(1)}`;
  }
  function threadsSVG(snap) {
    const by = new Map(snap.s.map((s) => [s.id, s])), wraps = new Map();
    let out = "";
    snap.l.forEach(([ia, ib], i) => {
      const a = by.get(ia), b = by.get(ib); if (!a || !b) return;
      const d = threadPath(a, b);
      out += `<g data-i="${i}"><path class="t0" d="${d}"/><path class="t1" d="${d}"/><path class="hit" d="${d}"/></g>`;
      wraps.set(ia, (wraps.get(ia) || 0) + 1); wraps.set(ib, (wraps.get(ib) || 0) + 1);
    });
    for (const [id, n] of wraps) {
      const s = by.get(id);
      for (let k = 0; k < Math.min(n, 3); k++) out += `<ellipse class="tw" cx="${s.x.toFixed(1)}" cy="${(s.y + 3 + k * 1.2).toFixed(1)}" rx="${5.5 + k}" ry="2.2"/>`;
    }
    return out;
  }
  const skinHTML = (snap) => `<div class="bd-cork"></div>${snap.s.map(stripHTML).join("")}` +
    `<svg class="bd-threads" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${threadsSVG(snap)}</svg>` +
    `<div class="bd-pins">${snap.s.map(pinHTML).join("")}</div>`;

  // ---------- sounds ----------
  const pinSnd = () => { api.burst({ dur: 0.03, type: "highpass", f: 4200, vol: 0.18 }); api.tone(900, 520, 0.07, 0.05, "triangle"); };
  const thunk = () => { api.burst({ dur: 0.08, type: "lowpass", f: 320, vol: 0.3 }); pinSnd(); };
  const snipSnd = () => { api.burst({ dur: 0.035, type: "highpass", f: 6500, vol: 0.22 }); api.burst({ dur: 0.03, type: "highpass", f: 5200, vol: 0.16, at: 0.06 }); };
  const threadSnd = () => { api.burst({ dur: 0.3, type: "bandpass", f: 2600, q: 3, vol: 0.05 }); api.tone(330, 300, 0.12, 0.04, "triangle", 0, 0.26); };

  // ---------- the board on the wall ----------
  const WF = 70;   // frame around the cork on the wall, in board px
  let READY = false;
  const slot = api.slot("cork");
  const wall = document.createElement("div");
  wall.className = "bd-wall";
  wall.setAttribute("aria-label", "Corcho");
  wall.innerHTML = '<div class="bd-frame"><div class="bd-skin"></div></div>';
  if (slot) slot.append(wall);
  const wframe = wall.firstChild, wskin = wframe.firstChild;
  function renderWall() { wskin.innerHTML = skinHTML(READY ? B : { s: [], l: [] }); }
  function fitWall() {
    if (!slot) return;
    const r = slot.getBoundingClientRect(); if (!r.width || !r.height) return;
    const k = Math.min(r.width / (W + 2 * WF), r.height / (H + 2 * WF)) * 0.94;
    wframe.style.transform = `translate(${((r.width - W * k) / 2).toFixed(1)}px, ${((r.height - H * k) / 2).toFixed(1)}px) scale(${k.toFixed(5)})`;
  }
  renderWall(); fitWall();
  try { new ResizeObserver(() => fitWall()).observe(slot || document.body); } catch (e) { addEventListener("resize", fitWall); }
  api.ready(() => { READY = true; renderWall(); fitWall(); });
  wall.addEventListener("click", () => { if (READY && !api.READING && !V) openBoard(wframe); });

  // ---------- the board up close: fills the screen, scrolls ----------
  let V = null, D = null, MS = null, RL = null, SEL = null;
  function tween(ms, f, done) {
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      try { f(t); } catch (e) { console.error(e); }
      if (t < 1) requestAnimationFrame(step); else if (done) done();
    };
    requestAnimationFrame(step);
  }
  function lastView() {
    const v = api.keep(VIEW, null);
    return v && isFinite(v.x) && isFinite(v.y) && v.w > 50 && v.h > 50 ? v : { x: W / 2, y: H / 2, w: Math.min(innerWidth, 1200), h: Math.min(innerHeight, 800) };
  }
  function saveView() {
    if (!V) return;
    const sc = V.sc;
    if (!sc.clientWidth) return;
    try {
      localStorage.setItem(VIEW, JSON.stringify({ x: Math.round(sc.scrollLeft + sc.clientWidth / 2), y: Math.round(sc.scrollTop + sc.clientHeight / 2),
        w: sc.clientWidth, h: sc.clientHeight }));
    } catch (e) { /* full */ }
  }
  function openBoard(src) {
    if (V) return;
    api.ac();
    const el = document.createElement("div");
    el.className = "bd-view";
    el.innerHTML = '<div class="bd-wallbg"></div><div class="bd-win"><div class="bd-scroll"><div class="bd-frame"><div class="bd-skin"></div>' +
      `<svg class="bd-fx" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"></svg></div></div><i class="bd-rail"></i><i class="bd-roll"></i></div>`;
    document.body.append(el);
    const win = el.querySelector(".bd-win");
    V = { el, win, sc: el.querySelector(".bd-scroll"), frame: el.querySelector(".bd-frame"), fx: el.querySelector(".bd-fx"), rail: el.querySelector(".bd-rail"),
      roll: el.querySelector(".bd-roll"), src, rolled: 0, out: false, busy: false, eat: 0, spool: null, tie: null, svT: 0 };
    renderView();
    const lv = lastView();
    V.sc.scrollLeft = lv.x - V.sc.clientWidth / 2; V.sc.scrollTop = lv.y - V.sc.clientHeight / 2;
    const r = src.getBoundingClientRect(), wr = win.getBoundingClientRect();
    if (r.width > 4 && wr.width > 4) {
      win.animate([{ transform: `translate(${r.left - wr.left}px, ${r.top - wr.top}px) scale(${r.width / wr.width}, ${r.height / wr.height})`, opacity: 0.5 },
        { transform: "none", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    el.querySelector(".bd-wallbg").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
    el.querySelector(".bd-wallbg").addEventListener("click", () => { if (V && !D && !V.busy) V.close(); });
    const sc = V.sc;
    sc.addEventListener("pointerdown", onDown);
    sc.addEventListener("pointermove", onMove);
    sc.addEventListener("pointerup", onUp);
    sc.addEventListener("pointercancel", onUp);
    sc.addEventListener("click", onClick);
    sc.addEventListener("scroll", () => { if (!V) return; clearTimeout(V.svT); V.svT = setTimeout(saveView, 300); }, { passive: true });
    V.rail.addEventListener("pointerdown", railDown);
    V.rail.addEventListener("pointermove", railMove);
    V.rail.addEventListener("pointerup", railUp);
    V.rail.addEventListener("pointercancel", railUp);
    api.SFX.rustle();
    V.close = api.openView(shut);
  }
  function renderView() {
    if (!V) return;
    V.frame.querySelector(".bd-skin").innerHTML = skinHTML(B);
    if (SEL && !byId(SEL)) SEL = null;
    showSpool();
  }
  function drawThreads() {
    if (!V) return;
    const svg = V.frame.querySelector(".bd-threads"); if (svg) svg.innerHTML = threadsSVG(B);
  }
  function shut() {
    if (!V) return;
    saveView();
    const v = V; V = null; D = null; MS = null; RL = null; SEL = null;
    renderWall();
    v.el.style.pointerEvents = "none";
    const done = () => v.el.remove();
    const r = !v.out && v.src && v.src.isConnected ? v.src.getBoundingClientRect() : null;
    const vis = r && r.width > 4 && r.bottom > 0 && r.top < innerHeight && (v.src !== peek || api.READING);
    if (vis) {
      const wr = v.win.getBoundingClientRect();
      v.win.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${r.left - wr.left}px, ${r.top - wr.top}px) scale(${r.width / wr.width}, ${r.height / wr.height})`, opacity: 0.4 }],
        { duration: 380, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" });
    } else v.win.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
    v.el.querySelector(".bd-wallbg").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: "forwards" }).onfinish = done;
  }
  const toL = (cx, cy) => { const r = V.frame.getBoundingClientRect(); return { x: cx - r.left, y: cy - r.top }; };
  const stripEl = (id) => V && V.frame.querySelector(`.bd-strip[data-id="${CSS.escape(id)}"]`);
  const pinEl = (id) => V && V.frame.querySelector(`.bd-pin[data-id="${CSS.escape(id)}"]`);

  function onDown(e) {
    try {
      if (!V || D || MS || RL || V.busy || e.button > 0) return;
      api.ac();
      const st = e.target.closest && e.target.closest(".bd-strip");
      if (st && byId(st.dataset.id)) {
        e.preventDefault();
        const s = byId(st.dataset.id), P = toL(e.clientX, e.clientY);
        D = { s, el: st, pin: pinEl(s.id), pid: e.pointerId, sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY,
          offx: P.x - s.x, offy: P.y - s.y, sw: 0, lastx: P.x, moved: false, as: null };
        try { V.sc.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
        return;
      }
      if (e.target.closest && e.target.closest(".hit")) return;   // a tap on a thread: the click cuts it
      if (e.pointerType === "mouse") {   // fingers scroll natively; the mouse drags the cork
        e.preventDefault();
        MS = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0, moved: false };
        try { V.sc.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
      }
    } catch (err) { console.error(err); D = null; MS = null; }
  }
  function onMove(e) {
    if (!V) return;
    try {
      if (MS && e.pointerId === MS.pid) {
        const now = performance.now(), dx = e.clientX - MS.x, dy = e.clientY - MS.y, dt = Math.max(1, now - MS.t);
        if (!MS.moved && Math.hypot(e.clientX - MS.sx, e.clientY - MS.sy) < 5) return;
        MS.moved = true; V.sc.classList.add("grab");
        V.sc.scrollLeft -= dx; V.sc.scrollTop -= dy;
        MS.vx = MS.vx * 0.5 + (dx / dt) * 0.5; MS.vy = MS.vy * 0.5 + (dy / dt) * 0.5;
        MS.x = e.clientX; MS.y = e.clientY; MS.t = now;
        return;
      }
      const d = D; if (!d || e.pointerId !== d.pid) return;
      d.cx = e.clientX; d.cy = e.clientY;
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
      if (!d.moved) {
        d.moved = true; d.el.classList.add("drag"); api.SFX.rustle();
        B.s = B.s.filter((x) => x !== d.s); B.s.push(d.s);
        V.frame.querySelector(".bd-skin").insertBefore(d.el, V.frame.querySelector(".bd-threads"));
      }
      moveStrip();
      const sr = V.sc.getBoundingClientRect(), band = 46;
      const ax = e.clientX < sr.left + band ? -1 : e.clientX > sr.right - band ? 1 : 0;
      const ay = e.clientY < sr.top + band ? -1 : e.clientY > sr.bottom - band ? 1 : 0;
      const spd = (v, lo, hi) => clamp(v < lo + band ? (lo + band - v) / band : (v - (hi - band)) / band, 0.2, 1.6) * 16;
      d.as = ax || ay ? { x: ax * (ax ? spd(e.clientX, sr.left, sr.right) : 0), y: ay * (ay ? spd(e.clientY, sr.top, sr.bottom) : 0) } : null;
      if (d.as && !d.asOn) { d.asOn = true; requestAnimationFrame(autoScroll); }
    } catch (err) { console.error(err); }
  }
  function moveStrip() {
    const d = D; if (!d || !V) return;
    const P = toL(d.cx, d.cy), s = d.s;
    s.x = P.x - d.offx; s.y = P.y - d.offy;
    d.sw = d.sw * 0.75 + clamp(-(P.x - d.lastx) * 0.4, -14, 14) * 0.25; d.lastx = P.x;
    d.el.style.cssText = stripStyle(s, d.sw);
    if (d.pin) { d.pin.style.left = s.x.toFixed(1) + "px"; d.pin.style.top = s.y.toFixed(1) + "px"; }
    drawThreads();
    if (SEL === s.id) placeSpool();
  }
  function autoScroll() {
    const d = D;
    if (!d || !V || !d.as) { if (d) d.asOn = false; return; }
    V.sc.scrollLeft += d.as.x; V.sc.scrollTop += d.as.y;
    moveStrip();
    requestAnimationFrame(autoScroll);
  }
  function onUp(e) {
    if (!V) return;
    if (MS && e.pointerId === MS.pid) {
      const m = MS; MS = null; V.sc.classList.remove("grab");
      if (m.moved) {
        V.eat = performance.now();
        let vx = m.vx * 16, vy = m.vy * 16;
        const v = V;
        const glide = () => {
          if (V !== v || MS || Math.hypot(vx, vy) < 0.4) return;
          v.sc.scrollLeft -= vx; v.sc.scrollTop -= vy; vx *= 0.92; vy *= 0.92;
          requestAnimationFrame(glide);
        };
        if (performance.now() - m.t < 80) requestAnimationFrame(glide);
      }
      return;
    }
    const d = D; if (!d || e.pointerId !== d.pid) return;
    D = null; V.eat = performance.now();
    try {
      d.el.classList.remove("drag");
      if (!d.moved) { if (e.type === "pointerup") tapStrip(d.s); return; }
      const s = d.s, sr = V.sc.getBoundingClientRect();
      const out = e.clientX < sr.left - 1 || e.clientX > sr.right + 1 || e.clientY < sr.top - 1 || e.clientY > sr.bottom + 1 ||
        s.x < 16 || s.x > W - 16 || s.y < 8 || s.y > H - 30;
      if (out) { unpin(s, d.el, d.pin, d.sw); return; }
      s.r = +clamp((s.r || 0) * 0.3 + d.sw * 0.25 + (Math.random() * 5 - 2.5), -5, 5).toFixed(2);
      d.el.style.transition = "transform .5s cubic-bezier(.3,1.6,.5,1)";
      d.el.style.transform = `rotate(${s.r}deg)`;
      setTimeout(() => { d.el.style.transition = ""; }, 520);
      pinSnd(); save(); renderWall();
    } catch (err) { console.error(err); renderView(); }
  }
  function onClick(e) {
    if (!V || performance.now() - V.eat < 350) return;
    const hit = e.target.closest && e.target.closest(".hit");
    if (hit) {
      const g = hit.closest("g"), i = Number(g && g.dataset.i);
      if (B.l[i]) cut(B.l[i], toL(e.clientX, e.clientY));
      return;
    }
    if (e.target.closest && e.target.closest(".bd-strip")) return;
    if (SEL) { SEL = null; showSpool(); api.tone(260, 220, 0.06, 0.03, "triangle"); }
  }

  // ---------- red thread: tap a strip, then another ----------
  function tapStrip(s) {
    api.ac();
    if (!SEL || !byId(SEL)) { SEL = s.id; showSpool(); api.SFX.rustle(); return; }
    if (SEL === s.id) { SEL = null; showSpool(); return; }
    const a = byId(SEL); SEL = null;
    const sp = V.spool;
    if (!linked(a.id, s.id)) {
      B.l.push([a.id, s.id]); save(); drawThreads(); renderWall();
      const g = V.frame.querySelector(`.bd-threads g[data-i="${B.l.length - 1}"]`);
      if (g) g.querySelectorAll(".t0, .t1").forEach((p) => {
        try {
          const len = p.getTotalLength();
          p.animate([{ strokeDasharray: `${len} ${len}`, strokeDashoffset: len }, { strokeDasharray: `${len} ${len}`, strokeDashoffset: 0 }],
            { duration: 420, easing: "cubic-bezier(.3,.6,.3,1)" });
        } catch (err) { /* not drawn */ }
      });
      threadSnd(); api.buzz(8);
      if (sp) {   // the spool runs to the second pin and is gone
        V.spool = null; V.tie && V.tie.remove(); V.tie = null;
        sp.animate([{ translate: "0 0", opacity: 1 }, { translate: `${s.x - a.x}px ${s.y - a.y}px`, opacity: 0, scale: 0.6 }],
          { duration: 420, easing: "cubic-bezier(.3,.6,.3,1)", fill: "forwards" }).onfinish = () => sp.remove();
      }
    }
    showSpool();
  }
  function showSpool() {
    if (!V) return;
    V.frame.querySelectorAll(".bd-strip.sel").forEach((n) => n.classList.remove("sel"));
    if (V.spool) { V.spool.remove(); V.spool = null; }
    if (V.tie) { V.tie.remove(); V.tie = null; }
    const s = SEL && byId(SEL); if (!s) return;
    const el = stripEl(s.id); if (el) el.classList.add("sel");
    const sp = document.createElement("i");
    sp.className = "bd-spool";
    sp.innerHTML = '<svg viewBox="0 0 30 34" aria-hidden="true"><rect x="2" y="2" width="26" height="6" rx="2" fill="#b98a56"/><rect x="6" y="8" width="18" height="18" fill="#b8231c"/>' +
      '<path d="M6 11H24M6 14H24M6 17H24M6 20H24M6 23H24" stroke="#7a0f10" stroke-width="1"/><rect x="2" y="26" width="26" height="6" rx="2" fill="#a2743f"/>' +
      '<ellipse cx="15" cy="5" rx="3" ry="1.4" fill="#5a3a22"/></svg>';
    V.frame.querySelector(".bd-skin").append(sp);
    const tie = document.createElementNS(SVGNS, "path");
    tie.setAttribute("class", "t1 tie");
    V.fx.append(tie);
    V.spool = sp; V.tie = tie;
    placeSpool();
    sp.animate([{ scale: 0.3, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 240, easing: "cubic-bezier(.3,1.5,.5,1)" });
  }
  function placeSpool() {
    const s = SEL && byId(SEL); if (!s || !V || !V.spool) return;
    const x = clamp(s.x + 26, 20, W - 40), y = clamp(s.y - 56, 4, H - 40);
    V.spool.style.left = x + "px"; V.spool.style.top = y + "px";
    V.tie.setAttribute("d", `M${s.x} ${s.y + 3}Q${s.x + 22} ${s.y + 6} ${x + 15} ${y + 26}`);
  }

  // ---------- unpinning, cutting, rolling ----------
  function unpin(s, el, pe, sw) {
    B.s = B.s.filter((x) => x !== s);
    B.l = B.l.filter((p) => p[0] !== s.id && p[1] !== s.id);
    if (SEL === s.id) { SEL = null; showSpool(); }
    save(); drawThreads(); renderWall();
    const dir = s.x < (V ? V.sc.scrollLeft + V.sc.clientWidth / 2 : W / 2) ? -1 : 1;
    if (pe) pe.remove();
    el.style.transition = "transform .95s cubic-bezier(.5,0,.85,.5), opacity .95s";
    void el.offsetWidth;
    el.style.transform = `translate(${dir * 90}px, 1400px) rotate(${(s.r || 0) + sw + dir * 75}deg)`;
    el.style.opacity = "0";
    api.SFX.rustle();
    setTimeout(() => el.remove(), 1000);
  }
  function cut(link, C) {
    const a = byId(link[0]), b = byId(link[1]);
    B.l = B.l.filter((x) => x !== link);
    save(); drawThreads(); renderWall();
    if (a) snipFx(a, C);
    if (b) snipFx(b, C);
    snipSnd(); api.buzz(8);
  }
  function snipFx(A, C) {
    if (!V) return;
    const fx = V.fx, len = Math.hypot(C.x - A.x, C.y - A.y - 3);
    const mk = (cls) => { const p = document.createElementNS(SVGNS, "path"); p.setAttribute("class", cls); fx.append(p); return p; };
    const p0 = mk("t0"), p1 = mk("t1");
    const a = { x: A.x, y: A.y + 3 }, end = { x: A.x + (C.x - A.x) * 0.12, y: a.y + len * 0.92 };
    tween(900, (t) => {
      const e = 1 - Math.pow(1 - Math.min(1, t * 1.6), 3);
      const sw = Math.sin(t * 9) * (1 - t) * 16;
      const ex = C.x + (end.x - C.x) * e + sw, ey = C.y + (end.y - C.y) * e;
      const sag = (1 - e) * clamp(len * 0.035, 2, 40);
      const d = `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${((a.x + ex) / 2).toFixed(1)} ${((a.y + ey) / 2 + 2 * sag).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
      p0.setAttribute("d", d); p1.setAttribute("d", d);
      const o = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
      p0.style.opacity = p1.style.opacity = o.toFixed(2);
    }, () => { p0.remove(); p1.remove(); });
  }
  // the rail under the board: pull it up and the board rolls up into a poster
  function railDown(e) {
    if (!V || RL || D || V.busy || e.button > 0) return;
    e.preventDefault(); e.stopPropagation(); api.ac();
    RL = { pid: e.pointerId, sy: e.clientY, moved: false };
    try { V.rail.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  }
  function railMove(e) {
    if (!RL || !V || e.pointerId !== RL.pid) return;
    const r = clamp(RL.sy - e.clientY, 0, V.sc.clientHeight - 10);
    if (!RL.moved && r < 4) return;
    RL.moved = true;
    setRoll(r);
  }
  function railUp(e) {
    if (!RL || e.pointerId !== RL.pid) return;
    const m = RL.moved; RL = null;
    if (!V) return;
    if (m && V.rolled > V.sc.clientHeight * 0.45 && B.s.length) finishRoll(); else unroll();
  }
  function setRoll(r) {
    if (!V) return;
    V.rolled = r;
    const R = r > 0 ? 8 + Math.sqrt(r) * 0.9 : 0, bottom = V.win.clientHeight - (V.sc.offsetTop + V.sc.clientHeight);
    V.sc.style.clipPath = r > 0 ? `inset(0 0 ${r.toFixed(1)}px 0)` : "";
    V.roll.style.display = r > 0 ? "block" : "none";
    V.roll.style.bottom = (bottom + r - R).toFixed(1) + "px";
    V.roll.style.height = (2 * R).toFixed(1) + "px";
  }
  function unroll() {
    if (!V) return;
    const v = V, from = v.rolled;
    if (from <= 0) return;
    v.busy = true;
    tween(320, (t) => { if (V === v) setRoll(from * Math.pow(1 - t, 2)); }, () => { if (V === v) { setRoll(0); v.busy = false; } });
  }
  function finishRoll() {
    const v = V, from = v.rolled, to = v.sc.clientHeight - 6;
    v.busy = true;
    api.burst({ dur: 0.35, type: "lowpass", f: 1400, vol: 0.12, crackle: true });
    tween(360, (t) => { if (V === v) setRoll(from + (to - from) * (1 - Math.pow(1 - t, 2))); }, () => { if (V === v) makePoster(); });
  }
  function makePoster() {
    const v = V; if (!v) return;
    const snap = JSON.parse(JSON.stringify({ ver: 2, s: B.s, l: B.l }));
    api.addItem({ k: "poster", snap, n: snap.s.length });
    const rr = v.roll.getBoundingClientRect();
    const node = document.createElement("div");
    node.className = "bd-flyroll";
    Object.assign(node.style, { position: "fixed", zIndex: "72", left: rr.left + "px", top: rr.top + "px", width: rr.width + "px", height: rr.height + "px" });
    document.body.append(node);   // above the close view while it fades
    v.out = true; v.roll.style.visibility = "hidden";
    api.flyToTable(node, { left: rr.left, top: rr.top, w: rr.width, h: rr.height });
    api.SFX.rustle();
    v.close();
  }

  // ---------- the poster on the side table, and its PDF ----------
  const WIN = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
  const winOk = (ch) => { const c = ch.codePointAt(0); return (c >= 32 && c <= 126) || (c >= 160 && c <= 255) || WIN.has(ch); };
  function ansi(s) {
    s = String(s || "").normalize("NFC").replace(/[\uFB00-\uFB06]/g, (c) => c.normalize("NFKC"))
      .replace(/[\u2010-\u2012]/g, "-").replace(/[ŁĐĦ]/g, (c) => ({ Ł: "L", Đ: "D", Ħ: "H" }[c])).replace(/[łđħı]/g, (c) => ({ ł: "l", đ: "d", ħ: "h", ı: "i" }[c]))
      .replace(/[\u2000-\u200A\u202F\u205F\t\r\n]/g, " ").replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
    let o = "";
    for (const ch of s) {
      if (winOk(ch)) { o += ch; continue; }
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (base && [...base].every(winOk)) o += base;
    }
    return o;
  }
  function wrap(font, text, size, maxW) {
    const lines = []; let cur = "";
    for (const w of text.split(/\s+/).filter(Boolean)) {
      const t = cur ? cur + " " + w : w;
      if (!cur || font.widthOfTextAtSize(t, size) <= maxW) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  }
  const hexRgb = (L, h) => L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  // One A2 page: the part of the board that has strips on it, framed.
  async function drawPoster(out, snap, L) {
    const { rgb, degrees, StandardFonts } = L;
    const PW = 1684, PH = 1191, M = 54, FR = 26;
    const page = out.addPage([PW, PH]);
    const fi = await out.embedFont(StandardFonts.TimesRomanItalic), fr = await out.embedFont(StandardFonts.TimesRoman);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of snap.s) { x0 = Math.min(x0, s.x - s.w / 2); x1 = Math.max(x1, s.x + s.w / 2); y0 = Math.min(y0, s.y - PY); y1 = Math.max(y1, s.y - PY + heightFor(s)); }
    if (!snap.s.length) { x0 = W / 2 - 600; x1 = W / 2 + 600; y0 = H / 2 - 400; y1 = H / 2 + 400; }
    x0 -= 110; x1 += 110; y0 -= 110; y1 += 110;
    const minW = 1100, minH = 760;
    if (x1 - x0 < minW) { const c = (x0 + x1) / 2; x0 = c - minW / 2; x1 = c + minW / 2; }
    if (y1 - y0 < minH) { const c = (y0 + y1) / 2; y0 = c - minH / 2; y1 = c + minH / 2; }
    const bw = x1 - x0, bh = y1 - y0;
    const k = Math.min((PW - 2 * M) / (bw + 2 * FR), (PH - 2 * M) / (bh + 2 * FR), 1.6);
    const ox = (PW - bw * k) / 2, oy = (PH - bh * k) / 2;
    const X = (x) => ox + (x - x0) * k, Y = (y) => PH - oy - (y - y0) * k;
    page.drawRectangle({ x: X(x0 - FR), y: Y(y1 + FR), width: (bw + 2 * FR) * k, height: (bh + 2 * FR) * k, color: rgb(0.33, 0.21, 0.12) });
    page.drawRectangle({ x: X(x0 - FR + 6), y: Y(y1 + FR - 6), width: (bw + 2 * FR - 12) * k, height: (bh + 2 * FR - 12) * k, borderColor: rgb(0.52, 0.35, 0.2), borderWidth: 1 });
    page.drawRectangle({ x: X(x0), y: Y(y1), width: bw * k, height: bh * k, color: rgb(0.71, 0.54, 0.35) });
    const r = rnd(1771), dots = clamp(Math.round((bw * bh) / 2400), 300, 1400);
    for (let i = 0; i < dots; i++) {
      const light = r() < 0.35;
      page.drawCircle({ x: X(x0 + r() * bw), y: Y(y0 + r() * bh), size: (0.6 + r() * 1.6) * k,
        color: light ? rgb(0.9, 0.77, 0.56) : rgb(0.36, 0.22, 0.1), opacity: 0.2 + r() * 0.45 });
    }
    const ink = rgb(0.16, 0.12, 0.09), sub = rgb(0.42, 0.34, 0.24), paper = rgb(0.95, 0.92, 0.84);
    for (const st of snap.s) {
      const w = st.w;
      const lines = wrap(fi, ansi(st.t), FS * k, (w - 2 * PX) * k);
      const hL = PT + lines.length * LH + 4 + 15 + PB;
      const a = ((st.r || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const P = (lx, ly) => [X(st.x + lx * ca - ly * sa), Y(st.y + lx * sa + ly * ca)];
      const rot = degrees(-(st.r || 0));
      const [bx, by] = P(-w / 2, -PY + hL);
      page.drawRectangle({ x: bx + 2 * k, y: by - 3 * k, width: w * k, height: hL * k, rotate: rot, color: rgb(0, 0, 0), opacity: 0.18 });
      page.drawRectangle({ x: bx, y: by, width: w * k, height: hL * k, rotate: rot, color: paper, borderColor: rgb(0.8, 0.75, 0.64), borderWidth: 0.5 });
      lines.forEach((ln, i) => {
        const [tx, ty] = P(-w / 2 + PX, -PY + PT + (i + 1) * LH - 5);
        if (ln) page.drawText(ln, { x: tx, y: ty, size: FS * k, font: fi, color: ink, rotate: rot });
      });
      let c = ansi(cite(st));
      const cs = CS * k, maxW = (w - 2 * PX) * k;
      if (fr.widthOfTextAtSize(c, cs) > maxW) {
        while (c.length > 3 && fr.widthOfTextAtSize(c + "…", cs) > maxW) c = c.slice(0, -1);
        c = c.trim() + "…";
      }
      const [cx, cy] = P(-w / 2 + PX, -PY + PT + lines.length * LH + 4 + 12);
      if (c) page.drawText(c, { x: cx, y: cy, size: cs, font: fr, color: sub, rotate: rot });
    }
    const by = new Map(snap.s.map((q) => [q.id, q])), tied = new Set();
    const cap = L.LineCapStyle ? { borderLineCap: L.LineCapStyle.Round } : {};
    for (const [ia, ib] of snap.l) {
      const a = by.get(ia), b = by.get(ib); if (!a || !b) continue;
      const d = threadPath(a, b);
      page.drawSvgPath(d, { x: X(0), y: Y(0), scale: k, borderColor: rgb(0.49, 0.06, 0.06), borderWidth: 2.2, ...cap });
      page.drawSvgPath(d, { x: X(0) - 0.3, y: Y(0) + 0.4, scale: k, borderColor: rgb(0.85, 0.2, 0.17), borderWidth: 0.9, ...cap });
      tied.add(ia); tied.add(ib);
    }
    for (const st of snap.s) {
      if (tied.has(st.id)) page.drawEllipse({ x: X(st.x), y: Y(st.y + 3), xScale: 5.5 * k, yScale: 2.2 * k, borderColor: rgb(0.6, 0.08, 0.08), borderWidth: 1.2 });
      page.drawCircle({ x: X(st.x) + 2 * k, y: Y(st.y) - 3 * k, size: 7.5 * k, color: rgb(0, 0, 0), opacity: 0.3 });
      page.drawCircle({ x: X(st.x), y: Y(st.y), size: 7.5 * k, color: hexRgb(L, pinColor(st.id)) });
      page.drawCircle({ x: X(st.x) - 2.2 * k, y: Y(st.y) + 2.2 * k, size: 2.5 * k, color: rgb(1, 1, 1), opacity: 0.55 });
    }
  }
  api.register("poster", {
    aspect: () => 3.6,
    html: (t) => `<div class="paper bd-rollp" data-id="${esc(t.id)}" style="aspect-ratio:3.6"></div>`,
    label: (t) => { const n = (t.snap && Array.isArray(t.snap.s) ? t.snap.s.length : t.n) || 0; return `Corcho, ${n} ${n === 1 ? "frase" : "frases"}`; },
    pdf: async ({ out, t, L }) => { await drawPoster(out, migrate(t.snap), L); },
  });

  // ---------- the cork corner peeking into the reader ----------
  const reader = api.rooms.reader, box = api.rooms.box;
  const peek = document.createElement("div");
  peek.className = "bd-peek";
  peek.innerHTML = '<i class="bd-ps"></i><i class="bd-pp"></i><i class="bd-pt"></i>';
  reader.append(peek);
  peek.addEventListener("click", () => { if (api.READING && !HAND && !V) openBoard(peek); });

  // ---------- the pushpin in the tray ----------
  let pid = 0;
  function pinSVG() {
    const g = "bdh" + ++pid, n = "bdn" + pid;
    return `<svg viewBox="0 0 40 56" aria-hidden="true"><defs><radialGradient id="${g}" cx=".38" cy=".32" r=".72"><stop offset="0" stop-color="#ff8f7f"/><stop offset=".38" stop-color="#cf2f28"/><stop offset="1" stop-color="#650d0b"/></radialGradient>` +
      `<linearGradient id="${n}" x1="0" x2="1"><stop offset="0" stop-color="#7c7f86"/><stop offset=".5" stop-color="#f2f3f5"/><stop offset="1" stop-color="#6f727a"/></linearGradient></defs>` +
      `<path d="M18.8 28L20 55.5L21.2 28Z" fill="url(#${n})"/><rect x="14.5" y="24.5" width="11" height="5" rx="2.2" fill="#8e1915"/>` +
      `<circle cx="20" cy="14.5" r="13" fill="url(#${g})"/><ellipse cx="15" cy="9.5" rx="4.2" ry="2.6" fill="rgba(255,255,255,.55)" transform="rotate(-32 15 9.5)"/></svg>`;
  }
  const tool = document.createElement("div");
  tool.className = "bd-tool";
  tool.setAttribute("aria-label", "Chincheta");
  tool.innerHTML = `<i class="bd-block"></i><span class="bd-tpin">${pinSVG()}</span>`;
  api.tray.add(tool, 30);
  // HAND: the pin in the hand. mode "drag" (dragged from the tray) or "hold" (tapped: each tap on a page pins).
  let HAND = null, HT = null, EAT = 0;
  const touchOff = () => (HAND && HAND.touch && HAND.mode === "drag" ? 38 : 0);
  function makeHand() {
    const h = document.createElement("div");
    h.className = "bd-hand";
    h.innerHTML = pinSVG();
    reader.append(h);
    return h;
  }
  function placeHand(x, y) {
    if (!HAND) return;
    HAND.x = x; HAND.y = y;
    const w = HAND.el.offsetWidth || 30, h = HAND.el.offsetHeight || 42;
    HAND.el.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - h * 0.99).toFixed(1)}px) rotate(18deg)`;
  }
  function restSpot() {
    const r = tool.getBoundingClientRect();
    return { x: r.left + r.width / 2 + (r.left < innerWidth / 2 ? r.width * 0.9 : 0), y: r.top + (r.left < innerWidth / 2 ? r.height * 0.4 : -r.height * 0.15) };
  }
  tool.addEventListener("pointerdown", (e) => {
    if (!api.READING || e.button > 0) return;
    e.preventDefault(); e.stopPropagation(); api.ac();
    if (HAND && HAND.mode === "hold") { putBack(); return; }
    if (HAND || (api.HOLD && api.HOLD !== "board")) return;
    api.hold("board");
    HAND = { mode: "drag", pid: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, moved: false, touch: e.pointerType !== "mouse", el: makeHand() };
    tool.classList.add("empty");
    try { tool.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    placeHand(e.clientX, e.clientY - touchOff());
    api.SFX.rustle();
  });
  tool.addEventListener("pointermove", (e) => {
    if (!HAND || HAND.mode !== "drag" || e.pointerId !== HAND.pid) return;
    if (!HAND.moved && Math.hypot(e.clientX - HAND.sx, e.clientY - HAND.sy) > 8) HAND.moved = true;
    placeHand(e.clientX, e.clientY - touchOff());
  });
  const toolUp = (e) => {
    if (!HAND || HAND.mode !== "drag" || e.pointerId !== HAND.pid) return;
    EAT = performance.now();
    if (!HAND.moved && e.type === "pointerup") {   // a tap: the pin stays in the hand
      HAND.mode = "hold"; HAND.el.classList.add("held");
      const p = HAND.touch ? restSpot() : { x: e.clientX, y: e.clientY };
      placeHand(p.x, p.y);
      return;
    }
    const x = e.clientX, y = e.clientY - touchOff();
    if (e.type === "pointerup" && stickAt(x, y)) { const h = HAND; HAND = null; dropHand(h); return; }
    putBack();
  };
  tool.addEventListener("pointerup", toolUp);
  tool.addEventListener("pointercancel", toolUp);
  // while the pin is held, the mouse carries it and every tap on a page pins that sentence
  addEventListener("pointermove", (e) => {
    if (HAND && HAND.mode === "hold" && (e.pointerType === "mouse" || (HT && e.pointerId === HT.pid))) placeHand(e.clientX, e.clientY);
  }, { passive: true });
  addEventListener("pointerdown", (e) => {
    if (!HAND || HAND.mode !== "hold" || !api.READING || tool.contains(e.target) || (V && V.el.contains(e.target))) return;
    HT = { pid: e.pointerId, sx: e.clientX, sy: e.clientY };
  }, true);
  addEventListener("pointerup", (e) => {
    if (!HT || e.pointerId !== HT.pid) return;
    const t = HT; HT = null;
    if (!HAND || HAND.mode !== "hold") return;
    EAT = performance.now();
    if (Math.hypot(e.clientX - t.sx, e.clientY - t.sy) > 12) { if (HAND.touch) placeHand(restSpot().x, restSpot().y); return; }
    const x = e.clientX, y = e.clientY;
    placeHand(x, y);
    if (!stickAt(x, y)) { putBack(); return; }
    // the pin went into the strip; a fresh one comes into the hand
    const old = HAND.el;
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }).onfinish = () => old.remove();
    HAND.el = makeHand(); HAND.el.classList.add("held");
    const p = HAND.touch ? restSpot() : { x, y };
    placeHand(p.x, p.y);
    HAND.el.animate([{ scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 260, delay: 200, fill: "backwards", easing: "cubic-bezier(.3,1.5,.5,1)" });
  }, true);
  addEventListener("pointercancel", (e) => { if (HT && e.pointerId === HT.pid) HT = null; }, true);
  // taps used by the pin must not also close the book or turn a page
  addEventListener("click", (e) => {
    if ((HAND && HAND.mode === "hold") || performance.now() - EAT < 400) {
      if (reader.contains(e.target) && !(V && V.el.contains(e.target))) { e.stopPropagation(); e.preventDefault(); }
    }
  }, true);
  function dropHand(h) {
    h.el.animate([{ opacity: 1 }, { opacity: 0, scale: 0.7 }], { duration: 180, fill: "forwards" }).onfinish = () => h.el.remove();
    refill();
    setTimeout(() => api.release("board"), 40);
  }
  function putBack() {
    const h = HAND; HAND = null; HT = null;
    setTimeout(() => api.release("board"), 40);
    if (!h) return;
    const r = tool.getBoundingClientRect(), w = h.el.offsetWidth || 30, hh = h.el.offsetHeight || 42;
    h.el.animate([{ transform: h.el.style.transform }, { transform: `translate(${r.left + r.width / 2 - w / 2}px, ${r.top + r.height * 0.55 - hh}px) rotate(0deg)` }],
      { duration: 260, easing: "cubic-bezier(.4,0,.3,1)", fill: "forwards" }).onfinish = () => { h.el.remove(); tool.classList.remove("empty"); };
    api.burst({ dur: 0.03, type: "bandpass", f: 900, vol: 0.12, at: 0.24 });
  }
  function refill() {
    tool.classList.remove("empty");
    const p = tool.querySelector(".bd-tpin");
    if (p) p.animate([{ translate: "0 -40%", opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 300, delay: 250, fill: "backwards", easing: "cubic-bezier(.3,1.4,.5,1)" });
  }
  api.on("close", () => {
    HT = null;
    if (HAND) { HAND.el.remove(); HAND = null; tool.classList.remove("empty"); api.release("board"); }
    TC.clear();
  });

  // ---------- pinning a sentence ----------
  function pageAt(x, y) {
    for (const n of document.elementsFromPoint(x, y)) {
      const pg = n.closest && n.closest(".pg");
      if (pg && pg.dataset.pdf && !pg.classList.contains("torn") && box.contains(pg)) return pg;
    }
    return null;
  }
  // Returns true if (x, y) is on a page of the open book; the sentence is found and flown to the cork.
  function stickAt(x, y) {
    const pg = pageAt(x, y);
    if (!pg || !api.READING || !api.doc) return false;
    const r = pg.getBoundingClientRect(); if (r.width < 40) return false;
    const book = api.READING, n = Number(pg.dataset.pdf);
    api.tone(1500, 900, 0.05, 0.05, "triangle"); api.buzz(10);
    sentenceAt(book, n, (x - r.left) / r.width, (y - r.top) / r.height).then((res) => {
      if (!res || api.READING !== book) { api.tone(300, 200, 0.1, 0.04, "triangle"); return; }
      highlight(pg, res.rects);
      const pr = pg.getBoundingClientRect();
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const q of res.rects) {
        bx0 = Math.min(bx0, pr.left + q.x * pr.width); bx1 = Math.max(bx1, pr.left + (q.x + q.w) * pr.width);
        by0 = Math.min(by0, pr.top + q.y * pr.height); by1 = Math.max(by1, pr.top + (q.y + q.h) * pr.height);
      }
      if (!isFinite(bx0)) { bx0 = bx1 = x; by0 = by1 = y; }
      addStrip(res.text, book, n);
      flyStrip(res.text, book, n, { l: bx0, t: by0, r: bx1, b: by1 });
    }, (err) => console.warn(err));
    return true;
  }
  function highlight(pg, rects) {
    const box2 = document.createElement("div");
    box2.className = "bd-hl";
    box2.innerHTML = rects.map((q) => `<i style="left:${(q.x * 100).toFixed(2)}%;top:${(q.y * 100).toFixed(2)}%;width:${(q.w * 100).toFixed(2)}%;height:${(q.h * 100).toFixed(2)}%"></i>`).join("");
    pg.append(box2);
    setTimeout(() => box2.remove(), 1500);
  }
  function flyStrip(text, x, n, bb) {
    const el = document.createElement("div");
    el.className = "bd-lift";
    el.innerHTML = `<i class="bd-lpin"></i><p>${esc(text)}</p><small>${esc(cite({ a: x.a, o: x.o, p: n }))}</small>`;
    el.style.width = Math.round(clamp(bb.r - bb.l + 24, 180, Math.min(300, innerWidth * 0.72))) + "px";
    reader.append(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    const sx = clamp((bb.l + bb.r) / 2 - w / 2, 8, innerWidth - w - 8), sy = clamp(bb.t - 10, 8, innerHeight - h - 8);
    const pr = peek.getBoundingClientRect();
    const cx = (Math.max(0, pr.left) + Math.min(innerWidth, pr.right)) / 2, cy = (Math.max(0, pr.top) + Math.min(innerHeight, pr.bottom)) / 2;
    const at = `translate(${sx}px, ${sy}px)`;
    el.animate([
      { transform: `${at} scale(.55)`, opacity: 0 },
      { transform: `${at} translateY(-8px) rotate(-2deg) scale(1)`, opacity: 1, offset: 0.22 },
      { transform: `${at} translateY(-14px) rotate(-3deg) scale(1)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${cx - w / 2}px, ${cy - h / 2}px) rotate(14deg) scale(.14)`, opacity: 0.7 },
    ], { duration: 1300, easing: "cubic-bezier(.45,0,.35,1)", fill: "forwards" }).onfinish = () => {
      el.remove();
      peek.animate([{ scale: 1 }, { scale: 1.18, rotate: "-4deg" }, { scale: 1 }], { duration: 300 });
      thunk(); api.buzz(14);
    };
    api.SFX.rustle();
  }
  // New strips land in the part of the board seen last, away from the others if there is room.
  function addStrip(t, x, n) {
    const s = { id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t, c: x.c, a: x.a || "", o: x.o || "", p: n, r: 0, w: widthFor(t) };
    place(s, heightFor(s));
    s.r = +(Math.random() * 5 - 2.5).toFixed(2);
    B.s.push(s); save(); renderWall(); renderView();
  }
  function place(s, h) {
    const lv = lastView();
    const boxes = B.s.map((o) => ({ l: o.x - o.w / 2 - 14, t: o.y - PY - 14, r: o.x + o.w / 2 + 14, b: o.y - PY + heightFor(o) + 14 }));
    const score = (x, y) => {
      const l = x - s.w / 2, t = y - PY, r = x + s.w / 2, b = t + h;
      let ov = 0;
      for (const o of boxes) ov += Math.max(0, Math.min(r, o.r) - Math.max(l, o.l)) * Math.max(0, Math.min(b, o.b) - Math.max(t, o.t));
      return ov;
    };
    let best = null, bs = Infinity;
    for (const grow of [1, 1.6, 2.6, 5]) {
      const hw = Math.max(lv.w * grow / 2, s.w / 2 + 30), hh = Math.max(lv.h * grow / 2, h / 2 + 30);
      const xl = clamp(lv.x - hw + s.w / 2 + 20, s.w / 2 + 20, W - s.w / 2 - 20), xr = clamp(lv.x + hw - s.w / 2 - 20, xl, W - s.w / 2 - 20);
      const yt = clamp(lv.y - hh + PY + 20, PY + 20, H - h - 20), yb = clamp(lv.y + hh - h - 20, yt, H - h - 20);
      for (let i = 0; i < 70; i++) {
        const x = xl + Math.random() * (xr - xl), y = yt + Math.random() * (yb - yt), ov = score(x, y);
        if (ov < bs) { bs = ov; best = { x, y }; }
        if (ov === 0) break;
      }
      if (bs === 0) break;
    }
    s.x = +best.x.toFixed(1); s.y = +best.y.toFixed(1);
  }

  // ---------- the sentence at a point of a page ----------
  const TC = new Map();
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  async function sentenceAt(x, n, fx, fy) {
    const d = api.doc; if (!d) return null;
    const page = await d.getPage(n);
    const key = x.c + ":" + n;
    let tc = TC.get(key);
    if (!tc) {
      tc = await page.getTextContent();
      TC.set(key, tc);
      if (TC.size > 12) TC.delete(TC.keys().next().value);
    }
    if (api.READING !== x) return null;
    const v = page.getViewport({ scale: 1 });
    return pick(tc.items || [], v, fx * v.width, fy * v.height);
  }
  const ABBR = new Set(["sr", "sra", "srta", "dr", "dra", "pág", "págs", "p", "pp", "cf", "etc", "vol", "núm", "ed", "eds", "cap", "st", "mr", "mrs", "ms", "vs", "fig", "ej", "op", "cit", "ibid", "aprox", "art", "ud", "uds", "no", "nº"]);
  function pick(items, v, px, py) {
    let full = "";
    const spans = [];
    for (const it of items) {
      if (!it || typeof it.str !== "string") continue;
      let s = it.str;
      const start = full.length;
      if (it.str && it.width > 0) {
        const m = mul(v.transform, it.transform), fh = Math.hypot(m[2], m[3]) || 10;
        spans.push({ start, len: it.str.length, x0: m[4], x1: m[4] + it.width * v.scale, y0: m[5] - fh, y1: m[5] + fh * 0.25, fh });
      }
      if (it.hasEOL) { if (/[A-Za-zÀ-ÿ]-$/.test(s)) s = s.slice(0, -1); else s += " "; }
      full += s;
    }
    if (!spans.length) return null;
    let hit = null, hd = Infinity;
    for (const sp of spans) {
      const dx = px < sp.x0 ? sp.x0 - px : px > sp.x1 ? px - sp.x1 : 0;
      const dy = py < sp.y0 ? sp.y0 - py : py > sp.y1 ? py - sp.y1 : 0;
      const d = Math.hypot(dx, dy * 1.5);
      if (d < hd) { hd = d; hit = sp; }
    }
    if (!hit || hd > hit.fh * 1.6) return null;
    const k = hit.start + clamp(Math.round(((px - hit.x0) / Math.max(1, hit.x1 - hit.x0)) * hit.len), 0, hit.len - 1);
    const rg = range(full, k);
    const text = clean(full, rg.a, rg.b, k);
    if (!text) return null;
    const rects = [];
    for (const sp of spans) {
      const i0 = Math.max(rg.a, sp.start), i1 = Math.min(rg.b, sp.start + sp.len);
      if (i1 <= i0) continue;
      const q = { l: sp.x0 + (sp.x1 - sp.x0) * ((i0 - sp.start) / sp.len), r: sp.x0 + (sp.x1 - sp.x0) * ((i1 - sp.start) / sp.len), t: sp.y0, b: sp.y1 };
      const last = rects[rects.length - 1];
      if (last && Math.abs(last.t - q.t) < sp.fh * 0.4 && q.l - last.r < sp.fh * 1.5 && q.l >= last.l - 1) {
        last.r = Math.max(last.r, q.r); last.t = Math.min(last.t, q.t); last.b = Math.max(last.b, q.b);
      } else rects.push(q);
    }
    return { text, rects: rects.slice(0, 40).map((q) => ({ x: q.l / v.width, y: q.t / v.height, w: (q.r - q.l) / v.width, h: (q.b - q.t) / v.height })) };
  }
  const CLOSER = /[»"”’)\]]/;
  function range(full, k) {
    const abbr = (j) => {
      const m = full.slice(Math.max(0, j - 8), j).match(/([A-Za-zÀ-ÿº]+)$/);
      if (!m) return /\d$/.test(full.slice(0, j)) && /\d/.test(full[j + 1] || "");
      const w = m[1];
      return (w.length === 1 && w === w.toUpperCase()) || ABBR.has(w.toLowerCase());
    };
    const isEnd = (j) => /[.!?…]/.test(full[j]) && !(full[j] === "." && abbr(j)) &&
      (j + 1 >= full.length || /\s/.test(full[j + 1]) || CLOSER.test(full[j + 1]));
    let a = k;
    while (a > 0 && k - a < 700 && !isEnd(a - 1)) a--;
    while (a < k && /[\s»"”’)\]]/.test(full[a])) a++;
    let b = k;
    while (b < full.length && b - k < 700) {
      if (isEnd(b)) { b++; while (b < full.length && CLOSER.test(full[b])) b++; break; }
      b++;
    }
    return { a, b };
  }
  function clean(full, a, b, k) {
    let s = full.slice(a, b).replace(/\s+/g, " ").trim();
    const at = clamp(k - a, 0, s.length);
    if (s.length > 240) {
      let i0 = clamp(at - 110, 0, s.length - 240), i1 = i0 + 240;
      if (i0 > 0) { const sp = s.indexOf(" ", i0); if (sp > 0 && sp < at) i0 = sp + 1; }
      if (i1 < s.length) { const sp = s.lastIndexOf(" ", i1); if (sp > at) i1 = sp; }
      s = (i0 > 0 ? "…" : "") + s.slice(i0, i1).trim() + (i1 < s.length ? "…" : "");
    }
    return s.length >= 2 ? s : null;
  }
}
