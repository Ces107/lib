// The corkboard with red string.
// While reading, a long press on a line lifts its sentence as a paper strip; dropped on the corner of cork that
// peeks into the reader, it is pinned on the board that hangs on the wall. Tap the board: it comes close. There
// strips are dragged, pins tied with red thread (drag pin to pin), threads cut (drag across them), strips pulled
// off the edge fall. Grab the bottom edge and roll the board up: a poster goes to the side table for the pigeon.
export default function init(api) {
  const { esc, hash, rnd, clamp } = api;
  const W = 1000, H = 800, FR = 24, PY = 22;   // board in its own units; frame width; pin below the strip top
  const STORE = "board.all";
  const PINC = ["#b8231c", "#b8231c", "#b8231c", "#c8961e", "#2d5a92", "#2f6e46", "#ece4d2"];
  const pinColor = (id) => PINC[hash(id) % PINC.length];

  // ---------- data ----------
  const widthFor = (t) => (t.length < 70 ? 320 : t.length < 150 ? 390 : 450);
  const heightFor = (s) => 40 + Math.max(1, Math.ceil(s.t.length * 13.4 / (s.w - 36))) * 36.6 + 6 + 21 + 12;
  function load() {
    const v = api.keep(STORE, null);
    const o = v && typeof v === "object" ? v : {};
    const s = (Array.isArray(o.s) ? o.s : [])
      .filter((x) => x && typeof x.id === "string" && typeof x.t === "string" && x.t && isFinite(x.x) && isFinite(x.y))
      .map((x) => ({ ...x, x: +x.x, y: +x.y, r: isFinite(x.r) ? +x.r : 0, w: isFinite(x.w) && x.w >= 200 && x.w <= 600 ? +x.w : widthFor(x.t) }));
    const ids = new Set(s.map((x) => x.id));
    const l = (Array.isArray(o.l) ? o.l : []).filter((p) => Array.isArray(p) && ids.has(p[0]) && ids.has(p[1]) && p[0] !== p[1]);
    return { s, l };
  }
  let B = load();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(B)); } catch (e) { /* full */ } };
  const byId = (id) => B.s.find((s) => s.id === id);
  const linked = (a, b) => B.l.some((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));

  // ---------- drawing (shared by the wall, the close view and the poster) ----------
  const svgUrl = (w, h, body) =>
    `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)}")`;
  const turb = (id, f, seed, m) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="2" seed="${seed}" stitchTiles="stitch"/><feColorMatrix type="matrix" values="${m}"/></filter><rect width="100%" height="100%" filter="url(#${id})"/>`;
  document.documentElement.style.setProperty("--bd-cork", svgUrl(260, 260,
    turb("a", ".58", 4, "0 0 0 0 .26  0 0 0 0 .14  0 0 0 0 .05  0 0 0 3.2 -1.75") +
    turb("b", ".47", 11, "0 0 0 0 .95  0 0 0 0 .8  0 0 0 0 .56  0 0 0 3 -1.8") +
    turb("c", ".9", 2, "0 0 0 0 .3  0 0 0 0 .17  0 0 0 0 .07  0 0 0 2.4 -1.3")));

  const shortT = (o) => (o.length > 54 ? o.slice(0, 52).trim() + "…" : o);
  const cite = (s) => [s.a, s.o ? shortT(String(s.o)) : "", s.p ? "p. " + s.p : ""].filter(Boolean).join(" · ");
  const stripStyle = (s, sw) => `left:${(s.x - s.w / 2).toFixed(1)}px;top:${(s.y - PY).toFixed(1)}px;width:${s.w}px;transform:rotate(${((s.r || 0) + sw).toFixed(2)}deg)`;
  const stripHTML = (s) => `<div class="bd-strip" data-id="${esc(s.id)}" style="${stripStyle(s, 0)}"><p>${esc(s.t)}</p><small>${esc(cite(s))}</small></div>`;
  const pinHTML = (s) => `<i class="bd-pin" data-id="${esc(s.id)}" style="left:${s.x.toFixed(1)}px;top:${s.y.toFixed(1)}px;--pc:${pinColor(s.id)}"></i>`;
  function threadPath(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), sag = clamp(d * 0.05, 2, 28);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2 + 4 + 2 * sag;
    return `M${a.x.toFixed(1)} ${(a.y + 4).toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${(b.y + 4).toFixed(1)}`;
  }
  function threadsSVG(snap) {
    const by = new Map(snap.s.map((s) => [s.id, s])), wraps = new Map();
    let out = "";
    for (const [ia, ib] of snap.l) {
      const a = by.get(ia), b = by.get(ib); if (!a || !b) continue;
      const d = threadPath(a, b);
      out += `<path class="t0" d="${d}"/><path class="t1" d="${d}"/>`;
      wraps.set(ia, (wraps.get(ia) || 0) + 1); wraps.set(ib, (wraps.get(ib) || 0) + 1);
    }
    for (const [id, n] of wraps) {
      const s = by.get(id);
      for (let k = 0; k < Math.min(n, 3); k++) out += `<ellipse class="tw" cx="${s.x.toFixed(1)}" cy="${(s.y + 4 + k * 1.6).toFixed(1)}" rx="${8 + k * 1.5}" ry="3.3"/>`;
    }
    return out;
  }
  const skinHTML = (snap) => `<div class="bd-cork"></div><i class="bd-curl"></i>${snap.s.map(stripHTML).join("")}` +
    `<svg class="bd-threads" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${threadsSVG(snap)}</svg>` +
    `<div class="bd-pins">${snap.s.map(pinHTML).join("")}</div>`;

  // ---------- sounds ----------
  const pinSnd = () => { api.burst({ dur: 0.03, type: "highpass", f: 4200, vol: 0.18 }); api.tone(900, 520, 0.07, 0.05, "triangle"); };
  const snipSnd = () => { api.burst({ dur: 0.035, type: "highpass", f: 6500, vol: 0.22 }); api.burst({ dur: 0.03, type: "highpass", f: 5200, vol: 0.16, at: 0.06 }); };
  const tieSnd = () => api.tone(320, 260, 0.12, 0.05, "triangle");

  // ---------- the board on the wall ----------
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
    const k = Math.min(r.width / (W + 2 * FR), r.height / (H + 2 * FR)) * 0.92;
    wframe.style.transform = `translate(${((r.width - W * k) / 2).toFixed(1)}px, ${((r.height - H * k) / 2).toFixed(1)}px) scale(${k.toFixed(4)})`;
  }
  renderWall(); fitWall();
  try { new ResizeObserver(() => fitWall()).observe(slot || document.body); } catch (e) { addEventListener("resize", fitWall); }
  api.ready(() => { READY = true; renderWall(); fitWall(); });
  wall.addEventListener("click", () => { if (READY && !api.READING && !V) openBoard(wframe); });

  // ---------- the board up close ----------
  let V = null, D = null;
  function tween(ms, f, done) {
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      try { f(t); } catch (e) { console.error(e); }
      if (t < 1) requestAnimationFrame(step); else if (done) done();
    };
    requestAnimationFrame(step);
  }
  function openBoard(src) {
    if (V) return;
    api.ac();
    const el = document.createElement("div");
    el.className = "bd-view";
    el.innerHTML = '<div class="bd-back"></div><div class="bd-frame"><div class="bd-skin"></div>' +
      `<svg class="bd-fx" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"></svg><i class="bd-rail"></i><i class="bd-roll"></i></div>`;
    document.body.append(el);
    const frame = el.querySelector(".bd-frame");
    V = { el, frame, skin: frame.querySelector(".bd-skin"), fx: frame.querySelector(".bd-fx"), roll: frame.querySelector(".bd-roll"),
      src, k: 1, ox: 0, oy: 0, rolled: 0, out: false, busy: false };
    renderView(); fit();
    const r = src.getBoundingClientRect();
    if (r.width > 4) {
      frame.animate([{ transform: `translate(${r.left}px, ${r.top}px) scale(${r.width / W})` }, { transform: frame.style.transform }],
        { duration: 480, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    el.querySelector(".bd-back").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
    el.querySelector(".bd-back").addEventListener("click", () => { if (V && !D) V.close(); });
    frame.addEventListener("pointerdown", onDown);
    frame.addEventListener("pointermove", onMove);
    frame.addEventListener("pointerup", onUp);
    frame.addEventListener("pointercancel", onUp);
    addEventListener("resize", fit);
    api.SFX.rustle();
    V.close = api.openView(shut);
  }
  function renderView() { if (V) V.skin.innerHTML = skinHTML(B); }
  function drawThreads() {
    if (!V) return;
    const svg = V.skin.querySelector(".bd-threads"); if (svg) svg.innerHTML = threadsSVG(B);
  }
  function fit() {
    if (!V) return;
    const k = Math.min(innerWidth * 0.96 / (W + 2 * FR), innerHeight * 0.92 / (H + 2 * FR));
    V.k = k; V.ox = (innerWidth - W * k) / 2; V.oy = (innerHeight - H * k) / 2;
    V.frame.style.transform = `translate(${V.ox.toFixed(1)}px, ${V.oy.toFixed(1)}px) scale(${k.toFixed(4)})`;
  }
  function shut() {
    if (!V) return;
    const v = V; V = null; D = null;
    removeEventListener("resize", fit);
    renderWall();
    const back = v.el.querySelector(".bd-back");
    v.el.style.pointerEvents = "none";
    const done = () => v.el.remove();
    if (v.out) { v.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: "forwards" }).onfinish = done; return; }
    const r = v.src && v.src.isConnected ? v.src.getBoundingClientRect() : null;
    const vis = r && r.width > 4 && r.bottom > 0 && r.top < innerHeight && (v.src !== peek || api.READING);
    if (vis) {
      v.frame.animate([{ transform: v.frame.style.transform }, { transform: `translate(${r.left}px, ${r.top}px) scale(${r.width / W})` }],
        { duration: 380, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" });
    } else v.frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" });
    back.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: "forwards" }).onfinish = done;
  }
  const toL = (e) => ({ x: (e.clientX - V.ox) / V.k, y: (e.clientY - V.oy) / V.k });
  function pinAt(P, not) {
    const R = Math.max(30, 18 / V.k);
    let best = null, bd = R;
    for (const s of B.s) {
      if (s === not) continue;
      const d = Math.hypot(s.x - P.x, s.y - P.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  const pinEl = (id) => V && V.skin.querySelector(`.bd-pin[data-id="${CSS.escape(id)}"]`);

  function onDown(e) {
    try {
      if (!V || D || V.busy || e.button > 0) return;
      e.preventDefault(); e.stopPropagation();
      api.ac();
      const P = toL(e);
      let d = null;
      const pin = pinAt(P);
      const st = e.target.closest && e.target.closest(".bd-strip");
      if (pin) {
        const tmp = document.createElementNS("http://www.w3.org/2000/svg", "path");
        tmp.setAttribute("class", "t1 tmp");
        V.fx.append(tmp);
        d = { t: "tie", a: pin, tmp, hot: null };
      } else if (st && byId(st.dataset.id)) {
        const s = byId(st.dataset.id);
        B.s = B.s.filter((x) => x !== s); B.s.push(s);
        V.skin.insertBefore(st, V.skin.querySelector(".bd-threads"));
        st.classList.add("drag");
        d = { t: "move", s, el: st, pin: pinEl(s.id), offx: P.x - s.x, offy: P.y - s.y, sw: 0 };
      } else if (P.y > H - Math.max(50, 26 / V.k) && P.y < H + FR + 30 && P.x > -FR && P.x < W + FR) {
        d = { t: "roll" };
      } else if (P.x > -FR && P.x < W + FR && P.y > -FR && P.y < H + FR) {
        d = { t: "cut" };
      }
      if (!d) return;
      Object.assign(d, { pid: e.pointerId, sx: e.clientX, sy: e.clientY, last: P, moved: false });
      D = d;
      try { V.frame.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    } catch (err) { console.error(err); D = null; }
  }
  function onMove(e) {
    const d = D; if (!d || !V || e.pointerId !== d.pid) return;
    try {
      const P = toL(e);
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
      if (!d.moved) { d.moved = true; if (d.t === "move") api.SFX.rustle(); }
      if (d.t === "move") {
        const s = d.s, vx = P.x - d.last.x;
        s.x = P.x - d.offx; s.y = P.y - d.offy;
        d.sw = d.sw * 0.75 + clamp(-vx * 0.5, -16, 16) * 0.25;
        d.el.style.cssText = stripStyle(s, d.sw);
        if (d.pin) { d.pin.style.left = s.x.toFixed(1) + "px"; d.pin.style.top = s.y.toFixed(1) + "px"; }
        drawThreads();
      } else if (d.t === "tie") {
        d.tmp.setAttribute("d", threadPath(d.a, { x: P.x, y: P.y - 4 }));
        const tg = pinAt(P, d.a);
        if (tg !== d.hot) {
          if (d.hot) { const pe = pinEl(d.hot.id); if (pe) pe.classList.remove("hot"); }
          d.hot = tg;
          if (tg) { const pe = pinEl(tg.id); if (pe) pe.classList.add("hot"); }
        }
      } else if (d.t === "cut") {
        cutAcross(d.last, P);
      } else if (d.t === "roll") {
        setRoll(clamp(H - P.y, 0, H - 30));
      }
      d.last = P;
    } catch (err) { console.error(err); }
  }
  function onUp(e) {
    const d = D; if (!d || e.pointerId !== d.pid) return;
    D = null;
    if (!V) return;
    try {
      if (d.t === "move") {
        const s = d.s;
        d.el.classList.remove("drag");
        if (!d.moved) { save(); return; }
        if (s.x < -12 || s.x > W + 12 || s.y < -12 || s.y > H + 12) { unpin(s, d.el, d.pin, d.sw); return; }
        s.r = +clamp((s.r || 0) * 0.3 + d.sw * 0.25 + (Math.random() * 6 - 3), -6, 6).toFixed(2);
        d.el.style.transition = "transform .5s cubic-bezier(.3,1.6,.5,1)";
        d.el.style.transform = `rotate(${s.r}deg)`;
        setTimeout(() => { d.el.style.transition = ""; }, 520);
        pinSnd(); save(); renderWall();
      } else if (d.t === "tie") {
        d.tmp.remove();
        if (d.hot) { const pe = pinEl(d.hot.id); if (pe) pe.classList.remove("hot"); }
        const tg = d.moved ? pinAt(toL(e), d.a) : null;
        if (tg && !linked(d.a.id, tg.id)) { B.l.push([d.a.id, tg.id]); save(); drawThreads(); renderWall(); tieSnd(); api.buzz(8); }
      } else if (d.t === "roll") {
        if (d.moved && V.rolled > H * 0.42 && B.s.length) finishRoll(); else unroll();
      }
    } catch (err) { console.error(err); renderView(); }
  }

  // ---------- unpinning, cutting, rolling ----------
  function unpin(s, el, pe, sw) {
    B.s = B.s.filter((x) => x !== s);
    B.l = B.l.filter((p) => p[0] !== s.id && p[1] !== s.id);
    save(); drawThreads(); renderWall();
    const dir = s.x < W / 2 ? -1 : 1;
    if (pe) pe.remove();
    el.style.transition = "transform .95s cubic-bezier(.5,0,.85,.5), opacity .95s";
    void el.offsetWidth;
    el.style.transform = `translate(${dir * 90}px, 1500px) rotate(${(s.r || 0) + sw + dir * 75}deg)`;
    el.style.opacity = "0";
    api.SFX.rustle();
    setTimeout(() => el.remove(), 1000);
  }
  function quad(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), sag = clamp(d * 0.05, 2, 28);
    const p0 = { x: a.x, y: a.y + 4 }, p2 = { x: b.x, y: b.y + 4 }, c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 4 + 2 * sag };
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, u = 1 - t;
      pts.push({ x: u * u * p0.x + 2 * u * t * c.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * c.y + t * t * p2.y });
    }
    return pts;
  }
  function segX(p, q, r, s) {
    const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
    if (Math.abs(d) < 1e-9) return null;
    const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d;
    const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) } : null;
  }
  function cutAcross(p, q) {
    for (const link of [...B.l]) {
      const a = byId(link[0]), b = byId(link[1]); if (!a || !b) continue;
      const pts = quad(a, b);
      for (let i = 0; i < pts.length - 1; i++) {
        const C = segX(p, q, pts[i], pts[i + 1]);
        if (C) {
          B.l = B.l.filter((x) => x !== link);
          save(); drawThreads(); renderWall();
          snipFx(a, C); snipFx(b, C);
          snipSnd(); api.buzz(8);
          break;
        }
      }
    }
  }
  function snipFx(A, C) {
    if (!V) return;
    const fx = V.fx, len = Math.hypot(C.x - A.x, C.y - A.y + 4);
    const mk = (cls) => { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("class", cls); fx.append(p); return p; };
    const p0 = mk("t0"), p1 = mk("t1");
    const a = { x: A.x, y: A.y + 4 }, end = { x: A.x + (C.x - A.x) * 0.15, y: a.y + len * 0.9 };
    tween(900, (t) => {
      const e = 1 - Math.pow(1 - Math.min(1, t * 1.6), 3);
      const sw = Math.sin(t * 9) * (1 - t) * 18;
      const ex = C.x + (end.x - C.x) * e + sw, ey = C.y + (end.y - C.y) * e;
      const sag = (1 - e) * clamp(len * 0.05, 2, 28);
      const d = `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${((a.x + ex) / 2).toFixed(1)} ${((a.y + ey) / 2 + 2 * sag).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
      p0.setAttribute("d", d); p1.setAttribute("d", d);
      const o = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
      p0.style.opacity = p1.style.opacity = o.toFixed(2);
    }, () => { p0.remove(); p1.remove(); });
  }
  function setRoll(r) {
    if (!V) return;
    V.rolled = r;
    const R = r > 0 ? 9 + Math.sqrt(r) * 0.9 : 0;
    V.skin.style.clipPath = r > 0 ? `inset(0 0 ${r.toFixed(1)}px 0)` : "";
    V.roll.style.display = r > 0 ? "block" : "none";
    V.roll.style.top = (H - r - R).toFixed(1) + "px";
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
    const v = V, from = v.rolled;
    v.busy = true;
    api.burst({ dur: 0.35, type: "lowpass", f: 1400, vol: 0.12, crackle: true });
    tween(360, (t) => { if (V === v) setRoll(from + (H - 26 - from) * (1 - Math.pow(1 - t, 2))); }, () => { if (V === v) makePoster(); });
  }
  function makePoster() {
    const v = V; if (!v) return;
    const snap = JSON.parse(JSON.stringify(B));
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
      .replace(/[\u2010-\u2012]/g, "-").replace(/[ŁĐĦ]/g, (c) => ({ Ł: "L", Đ: "D", Ħ: "H" }[c])).replace(/[łđħı]/g, (c) => ({ ł: "l", đ: "d", ħ: "h", ı: "i" }[c])).replace(/[\u2000-\u200A\u202F\u205F\t\r\n]/g, " ").replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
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
  async function drawPoster(out, snap, L) {
    const { rgb, degrees, StandardFonts } = L;
    const PW = 1684, PH = 1191, M = 54;   // A2 landscape
    const page = out.addPage([PW, PH]);
    const fi = await out.embedFont(StandardFonts.TimesRomanItalic), fr = await out.embedFont(StandardFonts.TimesRoman);
    const k = Math.min((PW - 2 * M) / (W + 2 * FR), (PH - 2 * M) / (H + 2 * FR));
    const ox = (PW - W * k) / 2, oy = (PH - H * k) / 2;
    const X = (x) => ox + x * k, Y = (y) => PH - oy - y * k;
    page.drawRectangle({ x: X(-FR), y: Y(H + FR), width: (W + 2 * FR) * k, height: (H + 2 * FR) * k, color: rgb(0.33, 0.21, 0.12) });
    page.drawRectangle({ x: X(-FR + 5), y: Y(H + FR - 5), width: (W + 2 * FR - 10) * k, height: (H + 2 * FR - 10) * k, borderColor: rgb(0.52, 0.35, 0.2), borderWidth: 1 });
    page.drawRectangle({ x: X(0), y: Y(H), width: W * k, height: H * k, color: rgb(0.71, 0.54, 0.35) });
    const r = rnd(1771);
    for (let i = 0; i < 900; i++) {
      const light = r() < 0.35;
      page.drawCircle({ x: X(r() * W), y: Y(r() * H), size: (0.7 + r() * 2.2) * k,
        color: light ? rgb(0.9, 0.77, 0.56) : rgb(0.36, 0.22, 0.1), opacity: 0.2 + r() * 0.45 });
    }
    const ink = rgb(0.16, 0.12, 0.09), sub = rgb(0.42, 0.34, 0.24), paper = rgb(0.95, 0.92, 0.84);
    const FS = 30, LH = 36.6, CS = 16;
    for (const st of snap.s) {
      const w = st.w || widthFor(st.t);
      const lines = wrap(fi, ansi(st.t), FS * k, (w - 36) * k);
      const hL = 40 + lines.length * LH + 6 + 21 + 12;
      const a = ((st.r || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const P = (lx, ly) => [X(st.x + lx * ca - ly * sa), Y(st.y + lx * sa + ly * ca)];
      const rot = degrees(-(st.r || 0));
      const [bx, by] = P(-w / 2, -PY + hL);
      page.drawRectangle({ x: bx + 3 * k, y: by - 5 * k, width: w * k, height: hL * k, rotate: rot, color: rgb(0, 0, 0), opacity: 0.18 });
      page.drawRectangle({ x: bx, y: by, width: w * k, height: hL * k, rotate: rot, color: paper, borderColor: rgb(0.8, 0.75, 0.64), borderWidth: 0.5 });
      lines.forEach((ln, i) => {
        const [tx, ty] = P(-w / 2 + 18, -PY + 40 + (i + 1) * LH - 9);
        if (ln) page.drawText(ln, { x: tx, y: ty, size: FS * k, font: fi, color: ink, rotate: rot });
      });
      let c = ansi(cite(st));
      const cs = CS * k, maxW = (w - 36) * k;
      if (fr.widthOfTextAtSize(c, cs) > maxW) {
        while (c.length > 3 && fr.widthOfTextAtSize(c + "…", cs) > maxW) c = c.slice(0, -1);
        c = c.trim() + "…";
      }
      const [cx, cy] = P(-w / 2 + 18, -PY + 40 + lines.length * LH + 6 + 17);
      if (c) page.drawText(c, { x: cx, y: cy, size: cs, font: fr, color: sub, rotate: rot });
    }
    const by = new Map(snap.s.map((q) => [q.id, q])), tied = new Set();
    const cap = L.LineCapStyle ? { borderLineCap: L.LineCapStyle.Round } : {};
    for (const [ia, ib] of snap.l) {
      const a = by.get(ia), b = by.get(ib); if (!a || !b) continue;
      const d = threadPath(a, b);
      page.drawSvgPath(d, { x: X(0), y: Y(0), scale: k, borderColor: rgb(0.49, 0.06, 0.06), borderWidth: 3.2, ...cap });
      page.drawSvgPath(d, { x: X(0) - 0.5, y: Y(0) + 0.6, scale: k, borderColor: rgb(0.85, 0.2, 0.17), borderWidth: 1.4, ...cap });
      tied.add(ia); tied.add(ib);
    }
    for (const st of snap.s) {
      if (tied.has(st.id)) page.drawEllipse({ x: X(st.x), y: Y(st.y + 4), xScale: 8.5 * k, yScale: 3.3 * k, borderColor: rgb(0.6, 0.08, 0.08), borderWidth: 1.8 });
      page.drawCircle({ x: X(st.x) + 3 * k, y: Y(st.y) - 4 * k, size: 12 * k, color: rgb(0, 0, 0), opacity: 0.3 });
      page.drawCircle({ x: X(st.x), y: Y(st.y), size: 12 * k, color: hexRgb(L, pinColor(st.id)) });
      page.drawCircle({ x: X(st.x) - 3.5 * k, y: Y(st.y) + 3.5 * k, size: 4 * k, color: rgb(1, 1, 1), opacity: 0.55 });
    }
  }
  api.register("poster", {
    aspect: () => 3.6,
    html: (t) => `<div class="paper bd-rollp" data-id="${esc(t.id)}" style="aspect-ratio:3.6"></div>`,
    label: (t) => { const n = (t.snap && Array.isArray(t.snap.s) ? t.snap.s.length : t.n) || 0; return `Corcho, ${n} ${n === 1 ? "frase" : "frases"}`; },
    pdf: async ({ out, t, L }) => {
      const snap = t.snap && Array.isArray(t.snap.s) ? { s: t.snap.s.filter((s) => s && s.t && isFinite(s.x) && isFinite(s.y)), l: Array.isArray(t.snap.l) ? t.snap.l : [] } : { s: [], l: [] };
      await drawPoster(out, snap, L);
    },
  });

  // ---------- taking a sentence while reading ----------
  const reader = api.rooms.reader, box = api.rooms.box;
  const peek = document.createElement("div");
  peek.className = "bd-peek";
  peek.innerHTML = '<i class="bd-ps"></i><i class="bd-pp"></i><i class="bd-pt"></i>';
  reader.append(peek);
  peek.addEventListener("click", () => { if (api.READING && !LIFT && !V) openBoard(peek); });

  let LP = null, LIFT = null, LTOK = 0;
  const TC = new Map();
  box.addEventListener("pointerdown", (e) => {
    if (LP || LIFT || V || !api.READING || !api.doc || api.HOLD || e.button > 0 || e.isPrimary === false) return;
    const pg = e.target.closest && e.target.closest(".pg");
    if (!pg || !pg.dataset.pdf || pg.classList.contains("torn")) return;
    if (e.target !== pg && e.target.tagName !== "CANVAS") return;
    LP = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, pg, timer: setTimeout(fire, 550) };
  });
  function cancelLP() { if (LP) { clearTimeout(LP.timer); LP = null; } }
  addEventListener("pointermove", (e) => {
    if (LP && e.pointerId === LP.pid) {
      LP.x = e.clientX; LP.y = e.clientY;
      if (Math.hypot(LP.x - LP.sx, LP.y - LP.sy) > 9) cancelLP();
    }
    if (LIFT && e.pointerId === LIFT.pid) moveLift(e.clientX, e.clientY);
  }, { passive: true });
  addEventListener("pointerup", (e) => {
    if (LP && e.pointerId === LP.pid) cancelLP();
    if (LIFT && e.pointerId === LIFT.pid) upLift(e.clientX, e.clientY, false);
  });
  addEventListener("pointercancel", (e) => {
    if (LP && e.pointerId === LP.pid) cancelLP();
    if (LIFT && e.pointerId === LIFT.pid) upLift(e.clientX, e.clientY, true);
  });
  box.addEventListener("contextmenu", (e) => { if (LP || LIFT) e.preventDefault(); });
  api.on("flip", () => cancelLP());
  api.on("close", () => { cancelLP(); if (LIFT) endLift(false, true); TC.clear(); });

  function fire() {
    const lp = LP; LP = null;
    if (!lp || !api.READING || api.HOLD || V || !lp.pg.isConnected) return;
    const r = lp.pg.getBoundingClientRect();
    if (r.width < 40 || lp.x < r.left || lp.x > r.right || lp.y < r.top || lp.y > r.bottom) return;
    const x = api.READING, n = Number(lp.pg.dataset.pdf);
    api.hold("board");
    try { const pf = api.pf; if (pf) { pf.userStop({ x: 0, y: 0 }, true); pf.getFlipController().stopMove(); } } catch (e) { /* nothing folding */ }
    api.ac(); api.buzz(12); api.SFX.rustle();
    const el = document.createElement("div");
    el.className = "bd-lift wait";
    reader.append(el);
    const tok = ++LTOK;
    LIFT = { pid: lp.pid, el, x: lp.x, y: lp.y, sx: lp.x, sy: lp.y, rot: 0, ready: false, up: null, book: x, n, tok, over: false };
    moveLift(lp.x, lp.y);
    sentenceAt(x, n, (lp.x - r.left) / r.width, (lp.y - r.top) / r.height).then((t) => {
      const L = LIFT; if (!L || L.tok !== tok) return;
      if (!t) { endLift(false, false); return; }
      L.text = t; L.ready = true;
      L.el.classList.remove("wait");
      L.el.innerHTML = `<p>${esc(t)}</p><small>${esc(cite({ a: x.a, o: x.o, p: n }))}</small>`;
      L.w = L.el.offsetWidth; L.h = L.el.offsetHeight;
      moveLift(L.x, L.y);
      L.el.animate([{ scale: 0.7 }, { scale: 1 }], { duration: 220, easing: "cubic-bezier(.3,1.5,.5,1)" });
      if (L.up) upLift(L.up.x, L.up.y, L.up.cancel);
    }, (err) => { console.warn(err); if (LIFT && LIFT.tok === tok) endLift(false, false); });
  }
  function overPeek(x, y) {
    const r = peek.getBoundingClientRect();
    const l = Math.max(0, r.left), t = Math.max(0, r.top), rr = Math.min(innerWidth, r.right), b = Math.min(innerHeight, r.bottom);
    return x > l - 34 && x < rr + 34 && y > t - 34 && y < b + 34;
  }
  function moveLift(x, y) {
    const L = LIFT; if (!L) return;
    const vx = x - L.x; L.x = x; L.y = y;
    L.rot = L.rot * 0.8 + clamp(vx * 0.8, -12, 12) * 0.2;
    const w = L.w || 170, h = L.h || 30;
    L.el.style.transform = `translate(${(x - w / 2).toFixed(1)}px, ${(y - h - 26).toFixed(1)}px) rotate(${(L.rot - 2).toFixed(2)}deg)`;
    const over = L.ready && overPeek(x, y);
    if (over !== L.over) { L.over = over; peek.classList.toggle("want", over); }
  }
  function upLift(x, y, cancel) {
    const L = LIFT; if (!L) return;
    if (!L.ready) { L.up = { x, y, cancel }; return; }
    endLift(!cancel && overPeek(x, y), false);
  }
  function endLift(pin, quick) {
    const L = LIFT; LIFT = null;
    peek.classList.remove("want");
    setTimeout(() => api.release("board"), 40);
    if (!L) return;
    const el = L.el, w = L.w || 170, h = L.h || 30;
    if (quick) { el.remove(); return; }
    if (pin && L.text) {
      const pr = peek.getBoundingClientRect();
      const cx = (Math.max(0, pr.left) + Math.min(innerWidth, pr.right)) / 2, cy = (Math.max(0, pr.top) + Math.min(innerHeight, pr.bottom)) / 2;
      el.animate([{ transform: el.style.transform, opacity: 1 }, { transform: `translate(${cx - w / 2}px, ${cy - h / 2}px) rotate(14deg) scale(.16)`, opacity: 0.5 }],
        { duration: 380, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" }).onfinish = () => {
        el.remove();
        peek.animate([{ scale: 1 }, { scale: 1.12 }, { scale: 1 }], { duration: 260 });
        pinSnd(); api.buzz(10);
      };
      addStrip(L.text, L.book, L.n);
    } else {
      el.animate([{ transform: el.style.transform, opacity: 1 }, { transform: `translate(${L.sx - w / 2}px, ${L.sy - h / 2}px) scale(.35)`, opacity: 0 }],
        { duration: 300, easing: "ease-in", fill: "forwards" }).onfinish = () => el.remove();
    }
  }
  function addStrip(t, x, n) {
    const s = { id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t, c: x.c, a: x.a || "", o: x.o || "", p: n, r: 0, w: widthFor(t) };
    place(s, heightFor(s));
    s.r = +(Math.random() * 7 - 3.5).toFixed(2);
    B.s.push(s); save(); renderWall(); renderView();
  }
  function place(s, h) {
    const boxes = B.s.map((o) => ({ l: o.x - o.w / 2, t: o.y - PY, r: o.x + o.w / 2, b: o.y - PY + heightFor(o) }));
    let best = { x: W / 2, y: PY + 30 }, bs = Infinity;
    for (let i = 0; i < 80; i++) {
      const x = s.w / 2 + 30 + Math.random() * Math.max(1, W - s.w - 60);
      const y = PY + 26 + Math.random() * Math.max(1, H - h - 56);
      const l = x - s.w / 2, t = y - PY, r = x + s.w / 2, b = t + h;
      let ov = 0;
      for (const o of boxes) ov += Math.max(0, Math.min(r, o.r) - Math.max(l, o.l)) * Math.max(0, Math.min(b, o.b) - Math.max(t, o.t));
      if (ov < bs) { bs = ov; best = { x, y }; if (ov === 0) break; }
    }
    s.x = +best.x.toFixed(1); s.y = +best.y.toFixed(1);
  }

  // ---------- the sentence under the finger ----------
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
    if (!hit || hd > hit.fh * 1.4) return null;
    const k = hit.start + clamp(Math.round(((px - hit.x0) / Math.max(1, hit.x1 - hit.x0)) * hit.len), 0, hit.len - 1);
    return sentence(full, k);
  }
  function sentence(full, k) {
    const closer = /[»"”’)\]]/;
    const abbr = (j) => {
      const m = full.slice(Math.max(0, j - 8), j).match(/([A-Za-zÀ-ÿº]+)$/);
      if (!m) return /\d$/.test(full.slice(0, j)) && /\d/.test(full[j + 1] || "");
      const w = m[1];
      return (w.length === 1 && w === w.toUpperCase()) || ABBR.has(w.toLowerCase());
    };
    const isEnd = (j) => /[.!?…]/.test(full[j]) && !(full[j] === "." && abbr(j)) &&
      (j + 1 >= full.length || /\s/.test(full[j + 1]) || closer.test(full[j + 1]));
    let a = k;
    while (a > 0 && k - a < 700 && !isEnd(a - 1)) a--;
    let b = k;
    while (b < full.length && b - k < 700) {
      if (isEnd(b)) { b++; while (b < full.length && closer.test(full[b])) b++; break; }
      b++;
    }
    const raw = full.slice(a, b), lead = raw.length - raw.replace(/^[\s»"”’)\]]+/, "").length;
    let s = raw.slice(lead).replace(/\s+/g, " ").trim();
    let at = clamp(k - a - lead, 0, s.length);
    if (s.length > 240) {
      let i0 = clamp(at - 110, 0, s.length - 240);
      let i1 = i0 + 240;
      if (i0 > 0) { const sp = s.indexOf(" ", i0); if (sp > 0 && sp < at) i0 = sp + 1; }
      if (i1 < s.length) { const sp = s.lastIndexOf(" ", i1); if (sp > at) i1 = sp; }
      s = (i0 > 0 ? "…" : "") + s.slice(i0, i1).trim() + (i1 < s.length ? "…" : "");
    }
    return s.length >= 2 ? s : null;
  }
}
