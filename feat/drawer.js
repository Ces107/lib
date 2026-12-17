// The secret drawer. A small brass key lies in the margin of one page of one book (chosen once, at random).
// Tap it while reading and it goes to the desk. Drag it into the keyhole of the drawer on the front of the desk,
// turn it, and the drawer slides out: inside, a bundle of typed sheets that opens as a book.
export default function init(api) {
  const { clamp } = api;
  const desk = api.rooms.desk, reader = api.rooms.reader;
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ } };
  const validKey = (v) => (v && typeof v.c === "string" && Number.isInteger(v.p) && v.p > 0 ? v : null);
  let KEY = validKey(api.keep("drawer.key", null));
  let HAS = api.keep("drawer.has", false) === true;
  let LOCK = [0, 1, 2].includes(api.keep("drawer.lock", 0)) ? api.keep("drawer.lock", 0) : 0;   // 0 loose, 1 in the keyhole, 2 turned
  if (LOCK) HAS = true;
  let fresh = false;

  // ---------- drawings ----------
  let uid = 0;
  const brass = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dc94"/><stop offset=".45" stop-color="#c49a45"/><stop offset="1" stop-color="#6b4f1f"/></linearGradient>`;
  function keySVG(shadow = true) {
    const g = "dwk" + ++uid;
    return `<svg viewBox="0 0 120 44" aria-hidden="true"><defs>${brass(g)}</defs>` +
      (shadow ? '<ellipse cx="64" cy="36" rx="52" ry="4.5" fill="rgba(40,24,8,.22)"/>' : "") +
      `<g fill="url(#${g})" stroke="#4a3410" stroke-width=".9">` +
      '<path fill-rule="evenodd" d="M18 5a15 15 0 1 1 0 30a15 15 0 1 1 0-30Z M18 12a8 8 0 1 0 0 16a8 8 0 1 0 0-16Z"/>' +
      '<rect x="31" y="17" width="73" height="6" rx="3"/><rect x="34" y="13.5" width="5" height="13" rx="1.5"/><rect x="42" y="15.5" width="3" height="9" rx="1"/>' +
      '<path d="M92 22H112V34H108V29H104V36H99V30H95V34H92Z"/></g>' +
      '<path d="M8 13a12 12 0 0 1 9-6" stroke="rgba(255,250,220,.7)" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  }
  function bowSVG() {
    const g = "dwb" + ++uid;
    return `<svg viewBox="0 0 30 46" aria-hidden="true"><defs>${brass(g)}</defs><g fill="url(#${g})" stroke="#4a3410" stroke-width=".8">` +
      '<path fill-rule="evenodd" d="M15 2a11 11 0 1 1 0 22a11 11 0 1 1 0-22Z M15 7.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11Z"/>' +
      '<rect x="12.5" y="23" width="5" height="21" rx="1.5"/><rect x="9.5" y="31" width="11" height="4" rx="1.5"/></g>' +
      '<path d="M7 9a9 9 0 0 1 6-5" stroke="rgba(255,250,220,.7)" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';
  }
  function escSVG() {
    const g = "dwe" + ++uid;
    return `<svg viewBox="0 0 24 30" aria-hidden="true"><defs>${brass(g)}</defs>` +
      `<path d="M12 1C17 1 22 4 22 9C22 13 20 15 20 15C20 15 22 17 22 21C22 26 17 29 12 29C7 29 2 26 2 21C2 17 4 15 4 15C4 15 2 13 2 9C2 4 7 1 12 1Z" fill="url(#${g})" stroke="#3d2a0c" stroke-width=".8"/>` +
      '<circle cx="12" cy="4.6" r=".9" fill="#5a4318"/><circle cx="12" cy="25.4" r=".9" fill="#5a4318"/>' +
      '<g class="dw-hole"><circle cx="12" cy="12.6" r="2.9" fill="#120c06"/><path d="M10.6 14L9.7 20.5H14.3L13.4 14Z" fill="#120c06"/></g></svg>';
  }

  // ---------- sounds ----------
  const clink = () => { api.tone(2650, 2500, 0.28, 0.05); api.tone(3720, 3600, 0.2, 0.03, "sine", 0, 0.03); api.burst({ dur: 0.03, type: "highpass", f: 5000, vol: 0.1 }); };
  const knock = (at) => api.burst({ dur: 0.04, type: "bandpass", f: 520 + Math.random() * 160, q: 2.2, vol: 0.28, at });
  const clunk = () => { api.burst({ dur: 0.09, type: "lowpass", f: 600, vol: 0.32 }); api.tone(190, 90, 0.14, 0.22, "triangle"); api.tone(2100, 1900, 0.05, 0.03, "square", 0, 0.01); };

  // ---------- the drawer front on the desk ----------
  const front = document.createElement("div");
  front.className = "dw-front";
  front.setAttribute("aria-label", "Cajón");
  front.innerHTML = `<i class="dw-gap"></i><div class="dw-esc">${escSVG()}<div class="dw-lock">${bowSVG()}</div></div>`;
  const dkey = document.createElement("div");
  dkey.className = "dw-dkey";
  dkey.innerHTML = keySVG();
  const glow = desk.querySelector(".glow");
  desk.insertBefore(front, glow); desk.insertBefore(dkey, glow);
  const esc = front.querySelector(".dw-esc"), lock = front.querySelector(".dw-lock");
  function render() {
    dkey.style.display = HAS && LOCK === 0 ? "" : "none";
    lock.style.display = LOCK >= 1 ? "" : "none";
    lock.style.setProperty("--a", (LOCK === 2 ? 90 : 0) + "deg");
    front.classList.toggle("open", LOCK === 2);
  }
  render();

  function rattle() {
    front.animate([{ translate: "0 0" }, { translate: "-1.6px 0" }, { translate: "1.4px .4px" }, { translate: "-1px 0" }, { translate: ".6px 0" }, { translate: "0 0" }],
      { duration: 280, easing: "linear" });
    knock(0); knock(0.07); knock(0.13);
    api.tone(1900, 1750, 0.05, 0.025, "square", 0, 0.08);
    api.buzz([10, 30, 10]);
  }
  front.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest(".dw-lock")) return;
    api.ac();
    if (LOCK === 2) openDrawer(); else rattle();
  });

  // the key on the desk: drag it into the keyhole
  let KD = null;
  const near = () => {
    const a = dkey.getBoundingClientRect(), b = esc.getBoundingClientRect();
    return a.right > b.left - 12 && a.left < b.right + 12 && a.bottom > b.top - 12 && a.top < b.bottom + 12;
  };
  dkey.addEventListener("pointerdown", (e) => {
    if (KD || e.button > 0) return;
    e.preventDefault(); e.stopPropagation(); api.ac();
    KD = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false };
    try { dkey.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    dkey.classList.add("drag");
  });
  dkey.addEventListener("pointermove", (e) => {
    if (!KD || e.pointerId !== KD.pid) return;
    const dx = e.clientX - KD.sx, dy = e.clientY - KD.sy;
    if (!KD.moved && Math.hypot(dx, dy) < 4) return;
    KD.moved = true;
    dkey.style.transform = `translate(${dx}px, ${dy}px) rotate(-24deg) scale(1.15)`;
    front.classList.toggle("want", near());
  });
  const keyUp = (e) => {
    if (!KD || e.pointerId !== KD.pid) return;
    const d = KD; KD = null;
    dkey.classList.remove("drag"); front.classList.remove("want");
    if (d.moved && e.type === "pointerup" && near()) { dkey.style.transform = ""; insert(); return; }
    dkey.style.transform = "";
    if (!d.moved) clink();
  };
  dkey.addEventListener("pointerup", keyUp);
  dkey.addEventListener("pointercancel", keyUp);

  function insert() {
    LOCK = 1; put("drawer.lock", 1); render();
    lock.animate([{ scale: 1.35, opacity: 0.3 }, { scale: 1, opacity: 1 }], { duration: 260, easing: "cubic-bezier(.3,.7,.3,1)" });
    api.burst({ dur: 0.12, type: "highpass", f: 3600, vol: 0.1 }); api.tone(1500, 1250, 0.06, 0.04, "square", 0, 0.1);
    api.buzz(12);
  }
  // turning the key: drag sideways (or just tap it)
  let TD = null;
  const setA = (a) => lock.style.setProperty("--a", a.toFixed(1) + "deg");
  lock.addEventListener("pointerdown", (e) => {
    if (LOCK !== 1 || TD || e.button > 0) return;
    e.preventDefault(); e.stopPropagation(); api.ac();
    TD = { pid: e.pointerId, sx: e.clientX, a: 0, moved: false };
    try { lock.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  });
  lock.addEventListener("pointermove", (e) => {
    if (!TD || e.pointerId !== TD.pid) return;
    const dx = e.clientX - TD.sx;
    if (!TD.moved && Math.abs(dx) < 3) return;
    TD.moved = true;
    TD.a = Math.sign(dx) * clamp(Math.abs(dx) * 2.2, 0, 90);
    setA(TD.a);
    if (Math.abs(TD.a) >= 84) { const s = Math.sign(TD.a); TD = null; setA(90 * s); unlock(); }
  });
  const turnUp = (e) => {
    if (!TD || e.pointerId !== TD.pid) return;
    const d = TD; TD = null;
    if (!d.moved && e.type === "pointerup") {
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - t0) / 380);
        setA(90 * (1 - Math.pow(1 - t, 3)));
        if (t < 1) requestAnimationFrame(step); else unlock();
      };
      requestAnimationFrame(step);
      return;
    }
    const a0 = d.a, t0 = performance.now();
    const back = (now) => {
      const t = Math.min(1, (now - t0) / 220);
      if (LOCK !== 1 || TD) return;
      setA(a0 * (1 - t) * (1 - t));
      if (t < 1) requestAnimationFrame(back);
    };
    requestAnimationFrame(back);
  };
  lock.addEventListener("pointerup", turnUp);
  lock.addEventListener("pointercancel", turnUp);
  lock.addEventListener("click", (e) => { e.stopPropagation(); if (LOCK === 2) { api.ac(); openDrawer(); } });

  function unlock() {
    if (LOCK === 2) return;
    LOCK = 2; put("drawer.lock", 2);
    clunk(); api.buzz(25);
    front.classList.add("open");
    setTimeout(() => openDrawer(), 450);
  }

  // ---------- the key hidden in a book ----------
  api.ready(() => {
    try {
      if (HAS) return;
      const items = ((api.CAT && api.CAT.items) || []).filter((x) => x && x.c && Array.isArray(x.p) && x.p[0] >= 4);
      if (KEY && !items.some((x) => x.c === KEY.c && KEY.p <= x.p[0])) KEY = null;
      if (!KEY && items.length) {
        const x = items[Math.floor(Math.random() * items.length)], n = x.p[0];
        const hi = Math.max(3, Math.floor(n * 0.5));
        KEY = { c: x.c, p: Math.min(n, 3 + Math.floor(Math.random() * (hi - 2))) };
        put("drawer.key", KEY);
      }
    } catch (e) { console.error(e); }
  });
  const isKeyPage = (x, n) => !HAS && KEY && x && !x.virtual && x.c === KEY.c && n === KEY.p;
  api.on("page", ({ el, n, x }) => { if (isKeyPage(x, n)) addPageKey(el); });
  api.on("drawn", ({ el, n, x }) => {
    if (!isKeyPage(x, n) || Array.isArray(KEY.pos)) return;
    const pos = findSpot(el); if (!pos) return;
    KEY.pos = pos; put("drawer.key", KEY);
    const k = el.querySelector(".dw-pkey"); if (k) placePageKey(k);
  });
  function placePageKey(k) {
    const [fx, fy, rot] = Array.isArray(KEY.pos) ? KEY.pos : [0.78, 0.955, -14];
    k.style.left = (fx * 100).toFixed(2) + "%"; k.style.top = (fy * 100).toFixed(2) + "%";
    k.style.transform = `translate(-50%, -50%) rotate(${rot}deg)`;
    k.dataset.rot = rot;
  }
  function addPageKey(el) {
    if (el.querySelector(".dw-pkey")) return;
    const k = document.createElement("div");
    k.className = "dw-pkey";
    k.innerHTML = keySVG();
    placePageKey(k);
    el.append(k);
    let P = null;
    k.addEventListener("pointerdown", (e) => {
      if (!api.READING || P || e.button > 0 || (api.HOLD && api.HOLD !== "drawer")) return;
      e.preventDefault(); e.stopPropagation();
      api.hold("drawer");
      try { const pf = api.pf; if (pf) { pf.userStop({ x: 0, y: 0 }, true); pf.getFlipController().stopMove(); } } catch (err) { /* nothing folding */ }
      P = { pid: e.pointerId, sx: e.clientX, sy: e.clientY };
      try { k.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    });
    const up = (e) => {
      if (!P || e.pointerId !== P.pid) return;
      const moved = Math.hypot(e.clientX - P.sx, e.clientY - P.sy) > 14;
      P = null;
      setTimeout(() => api.release("drawer"), 40);
      if (!moved && e.type === "pointerup") pickUp(k);
    };
    k.addEventListener("pointerup", up);
    k.addEventListener("pointercancel", up);
  }
  // A quiet corner of the page: the bottom margin first, then the outer margins, then the top.
  function findSpot(el) {
    const c = el.querySelector("canvas"); if (!c || !c.width || !c.height) return null;
    let g = null;
    try { g = c.getContext("2d"); } catch (e) { return null; }
    if (!g) return null;
    const Wc = c.width, Hc = c.height, L = Math.round(Wc * 0.12), T = Math.round(L * 0.42);
    const C = [[0.78, 0.955, -14], [0.24, 0.955, 12], [0.5, 0.962, -6], [0.94, 0.78, 80], [0.06, 0.78, -96], [0.94, 0.3, 98], [0.06, 0.3, -80], [0.78, 0.04, 8], [0.24, 0.04, -10]];
    for (const [fx, fy, rot] of C) {
      const vert = Math.abs(rot) > 45, w = vert ? T : L, h = vert ? L : T;
      const x0 = clamp(Math.round(fx * Wc - w / 2), 0, Math.max(0, Wc - w)), y0 = clamp(Math.round(fy * Hc - h / 2), 0, Math.max(0, Hc - h));
      let data;
      try { data = g.getImageData(x0, y0, Math.max(1, w), Math.max(1, h)).data; } catch (e) { return null; }
      let dark = 0, n = 0;
      for (let i = 0; i < data.length; i += 12) { n++; if (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 < 140) dark++; }
      if (n && dark / n < 0.006) return [fx, fy, rot];
    }
    return [0.78, 0.955, -14];
  }
  function pickUp(k) {
    if (HAS || !k.isConnected) return;
    HAS = true; fresh = true; put("drawer.has", true);
    const r = k.getBoundingClientRect(), w = k.offsetWidth, h = k.offsetHeight, rot = Number(k.dataset.rot) || 0;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const f = document.createElement("div");
    f.className = "dw-fly";
    f.innerHTML = keySVG(false);
    Object.assign(f.style, { left: cx - w / 2 + "px", top: cy - h / 2 + "px", width: w + "px", height: h + "px" });
    reader.append(f);
    k.remove();
    clink(); api.buzz(10);
    const tx = innerWidth / 2 - cx, ty = innerHeight + 50 - cy;
    f.animate([
      { transform: `rotate(${rot}deg)` },
      { transform: `translate(0px, -50px) rotate(${rot + 30}deg) scale(1.4)`, offset: 0.28 },
      { transform: `translate(${tx}px, ${ty}px) rotate(${rot + 280}deg) scale(.8)` },
    ], { duration: 950, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" }).onfinish = () => f.remove();
    render();
  }
  api.on("closed", () => {
    if (!fresh || !HAS || LOCK) return;
    fresh = false;
    setTimeout(() => {
      dkey.animate([{ transform: "translateY(-70px) rotate(160deg)", opacity: 0 }, { transform: "translateY(4px) rotate(-14deg)", opacity: 1, offset: 0.7 }, { transform: "rotate(-8deg)" }],
        { duration: 650, easing: "cubic-bezier(.3,.7,.4,1)" });
      setTimeout(clink, 430);
    }, 200);
  });

  // ---------- the open drawer ----------
  let VW = null;
  function openDrawer() {
    if (VW || api.READING || api.SIDE || api.BUSY) return;
    api.ac();
    const el = document.createElement("div");
    el.className = "dw-view";
    const lines = Array.from({ length: 19 }, (_, i) => `<i style="width:${i === 0 || i === 9 ? 46 : 62 + Math.round(Math.random() * 38)}%${i === 0 || i === 9 ? ";margin-left:8%" : ""}"></i>`).join("");
    el.innerHTML = '<div class="dw-back"></div><div class="dw-stage"><div class="dw-drawer"><div class="dw-tray">' +
      '<i class="dw-pencil"></i><i class="dw-clip"></i>' +
      '<div class="dw-bundle"><i class="dw-s3"></i><i class="dw-s2"></i>' +
      `<div class="dw-top"><b>ANSPRACHE DER ZENTRAL-<br>BEHÖRDE AN DEN BUND</b><div class="dw-lines">${lines}</div><i class="dw-ring"></i></div>` +
      '<i class="dw-tw1"></i><i class="dw-tw2"></i><i class="dw-knot"></i></div>' +
      `</div><div class="dw-face"><div class="dw-esc">${escSVG()}<div class="dw-lock" style="--a:90deg">${bowSVG()}</div></div></div></div></div>`;
    document.body.append(el);
    VW = { el, pending: false };
    el.querySelector(".dw-drawer").animate([{ transform: "translateY(-22%) scale(.86)", opacity: 0 }, { transform: "none", opacity: 1 }],
      { duration: 560, easing: "cubic-bezier(.2,.8,.25,1)" });
    el.querySelector(".dw-back").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
    api.burst({ dur: 0.45, type: "lowpass", f: 380, vol: 0.18 });
    el.querySelector(".dw-back").addEventListener("click", () => { if (VW && !VW.pending) VW.close(); });
    const bundle = el.querySelector(".dw-bundle");
    bundle.addEventListener("click", () => {
      if (!VW || VW.pending) return;
      VW.pending = true;
      api.SFX.rustle();
      bundle.animate([{ scale: 1 }, { scale: 1.08, translate: "0 -6%" }], { duration: 260, fill: "forwards" });
      VW.close();
    });
    VW.close = api.openView(shutDrawer);
    getBytes().catch(() => {});
  }
  function shutDrawer() {
    if (!VW) return;
    const v = VW; VW = null;
    v.el.style.pointerEvents = "none";
    v.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: "forwards" }).onfinish = () => v.el.remove();
    if (v.pending) setTimeout(openManifesto, 120);
  }
  async function openManifesto() {
    try {
      const { bytes, n } = await getBytes();
      if (api.READING || api.SIDE || api.BUSY) return;
      api.openBook({ c: "X1", a: AUTHOR, o: TITLE, y: "1850", p: [n, 595, 842], virtual: true }, { bytes });
    } catch (e) { console.error(e); }
  }

  // ---------- the typed manifesto ----------
  // The text is the owner's own copy, kept encrypted like the books (f/X1.bin, made with tools/seal-text.mjs
  // from a plain .txt: first line the title, blank lines between paragraphs, short ALL-CAPS lines are headings).
  const AUTHOR = "Karl Marx, Friedrich Engels", TITLE = "Ansprache der Zentralbehörde an den Bund";
  async function loadText() {
    const raw = new TextDecoder().decode(await api.fetchPdf("X1", () => {}));
    const blocks = raw.replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
    const out = [];
    blocks.forEach((b, i) => {
      if (i === 0) { out.push(["t", b.toUpperCase()], ["sp"], ["c", "(März 1850)"], ["sp"], ["sp"]); return; }
      if (b.length < 70 && b === b.toUpperCase()) out.push(["h", b]); else out.push(["p", b]);
    });
    return out;
  }
  let BYTES = null;
  function getBytes() {
    if (!BYTES) BYTES = typeManifesto().catch((e) => { BYTES = null; throw e; });
    return BYTES;
  }
  async function typeManifesto() {
    const L = await api.pdfLibMod();
    const { rgb, degrees, StandardFonts, PDFDocument } = L;
    const doc = await PDFDocument.create();
    const f = await doc.embedFont(StandardFonts.Courier), fb = await doc.embedFont(StandardFonts.CourierBold);
    const fs = await doc.embedFont(StandardFonts.HelveticaBold);
    const TEXT = await loadText();
    const R = api.rnd(1995);
    const PW = 595, PH = 842, ML = 70, MT = 80, MB = 74, FS = 11, CW = FS * 0.6, LH = 13.6;
    const COLS = Math.floor((PW - ML - 56) / CW), PER = Math.floor((PH - MT - MB) / LH);

    // lines: {txt, col, bold, under, xs:Set}
    const lines = [];
    const blank = () => lines.push(null);
    function wrapIdx(s, first, width) {
      const out = []; let i = 0, w = first;
      while (i < s.length) {
        while (s[i] === " ") i++;
        if (i >= s.length) break;
        let end = Math.min(s.length, i + w);
        if (end < s.length) { const sp = s.lastIndexOf(" ", end); if (sp > i) end = sp; }
        out.push([i, end]); i = end; w = width;
      }
      return out;
    }
    function para(raw, indent, col0, width) {
      let s = "", xs = new Set(), on = false;
      for (const ch of raw) {
        if (ch === "{") { on = true; continue; }
        if (ch === "}") { on = false; continue; }
        if (on) xs.add(s.length);
        s += ch;
      }
      wrapIdx(s, width - indent, width).forEach(([a, b], i) => {
        const x = new Set();
        for (let j = a; j < b; j++) if (xs.has(j)) x.add(j - a);
        lines.push({ txt: s.slice(a, b), col: col0 + (i === 0 ? indent : 0), xs: x });
      });
    }
    for (const [k, s] of TEXT) {
      if (k === "sp") blank();
      else if (k === "t") lines.push({ txt: s, col: Math.max(0, Math.floor((COLS - s.length) / 2)), bold: true, under: true, xs: new Set() });
      else if (k === "c") lines.push({ txt: s, col: Math.max(0, Math.floor((COLS - s.length) / 2)), xs: new Set() });
      else if (k === "e") para(s, 0, 14, 44);
      else if (k === "ea") lines.push({ txt: s, col: 30, xs: new Set() });
      else if (k === "h") { blank(); lines.push({ txt: s, col: 0, bold: true, head: true, xs: new Set() }); blank(); }
      else if (k === "p") { para(s, 4, 0, COLS); blank(); }
      else if (k === "sig") lines.push({ txt: s, col: 36, xs: new Set() });
    }
    // pages: a heading never sits at the foot of a page
    const pages = [[]];
    for (const ln of lines) {
      let pg = pages[pages.length - 1];
      if (ln && ln.head && pg.length > PER - 5) { pages.push([]); pg = pages[pages.length - 1]; }
      if (pg.length >= PER) { pages.push([]); pg = pages[pages.length - 1]; }
      if (!ln && !pg.length) continue;
      pg.push(ln);
    }

    const ink = (t) => rgb(t, t * 0.94, t * 0.9);
    const blue = rgb(0.13, 0.2, 0.48);
    function typeLine(page, ln, y) {
      const slope = (R() - 0.5) * 0.9, faint = R() < 0.16 ? 0.09 : 0, dx = (R() - 0.5) * 1.2;
      const font = ln.bold ? fb : f;
      for (let i = 0; i < ln.txt.length; i++) {
        const ch = ln.txt[i];
        const x = ML + dx + (ln.col + i) * CW + (R() - 0.5) * 0.5;
        const yy = y + slope * (i / COLS) + (R() - 0.5) * 0.4;
        const tone = Math.round((0.05 + R() * 0.13 + faint) * 20) / 20;
        const nn = ch === "ñ" || ch === "Ñ";
        page.drawText(nn ? (ch === "ñ" ? "n" : "N") : ch, { x, y: yy, size: FS, font, color: ink(tone) });
        if (nn) page.drawSvgPath("M0 0C1.3 -1.9 2.5 1.3 4.6 -0.6", { x: x + 1 + (R() - 0.5) * 0.6, y: yy + (ch === "Ñ" ? 9.4 : 7.9) + R() * 0.6, borderColor: blue, borderWidth: 0.75 });
        if (ln.xs.has(i)) {
          const c = ink(0.12);
          page.drawLine({ start: { x: x + 0.8, y: yy - 0.3 }, end: { x: x + 5.8, y: yy + 5.6 }, thickness: 0.75, color: c });
          page.drawLine({ start: { x: x + 0.8, y: yy + 5.6 }, end: { x: x + 5.8, y: yy - 0.3 }, thickness: 0.75, color: c });
        }
        if (ln.under) page.drawLine({ start: { x, y: yy - 2.4 + (R() - 0.5) * 0.3 }, end: { x: x + CW, y: yy - 2.4 + (R() - 0.5) * 0.3 }, thickness: 0.7, color: ink(0.12) });
      }
    }
    pages.forEach((pls, pi) => {
      const page = doc.addPage([PW, PH]);
      // the paper: a faint warm edge where the sheets were handled
      page.drawRectangle({ x: 0, y: 0, width: PW, height: PH, color: rgb(0.995, 0.985, 0.955) });
      pls.forEach((ln, li) => { if (ln) typeLine(page, ln, PH - MT - li * LH); });
      if (pi > 0) {
        const num = `- ${pi + 1} -`;
        typeLine(page, { txt: num, col: Math.floor((COLS - num.length) / 2), xs: new Set() }, MB - 36);
      }
      if (pi === Math.min(1, pages.length - 1)) {
        const cx = PW * 0.69, cy = PH * 0.33, brown = rgb(0.5, 0.31, 0.14);
        page.drawEllipse({ x: cx, y: cy, xScale: 45, yScale: 43, color: rgb(0.6, 0.4, 0.2), opacity: 0.045 });
        page.drawEllipse({ x: cx, y: cy, xScale: 47, yScale: 45, borderColor: brown, borderWidth: 2.4, borderOpacity: 0.2 });
        page.drawEllipse({ x: cx + 1.2, y: cy - 0.8, xScale: 46.2, yScale: 44.4, borderColor: brown, borderWidth: 0.9, borderOpacity: 0.3 });
        page.drawEllipse({ x: cx - 0.6, y: cy + 0.9, xScale: 48.5, yScale: 46.3, borderColor: brown, borderWidth: 4.5, borderOpacity: 0.06 });
        page.drawSvgPath("M0 0C9 -4 22 -3 30 3", { x: cx + 18, y: cy - 38, borderColor: brown, borderWidth: 1.6, borderOpacity: 0.16 });
      }
    });
    doc.setTitle(TITLE); doc.setAuthor(AUTHOR); doc.setCreator("Olivetti"); doc.setProducer("Lecturas");
    const bytes = await doc.save();
    return { bytes, n: pages.length };
  }
}
