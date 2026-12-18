// Sticky notes. A yellow pad lies in the tray: drag a note off it and stick it on a page, tap a note to write
// on it, drag it to move it, drag it off the book and it is crumpled and thrown away. In the open book the
// notes of other pages stick out of the edge of the block like flags (tap one to go to its page); on the
// shelf a book with notes shows little tabs above its spine.
// Storage, localStorage "notes.all": [{id, c, p, x, y, r, t}] (x, y = centre in page fractions, r = tilt in deg).
export default function init(api) {
  const { clamp } = api;
  const reader = api.rooms.reader, box = api.rooms.box;
  const KEY = "notes.all", NW = 0.26;   // a note is 26 % of the page width
  const ok = (o) => o && typeof o.id === "string" && typeof o.c === "string" && Number.isInteger(o.p) && o.p > 0 &&
    isFinite(o.x) && isFinite(o.y) && (o.t == null || typeof o.t === "string");
  let ALL = (() => { const v = api.keep(KEY, []); return Array.isArray(v) ? v.filter(ok).map((o) => ({ ...o, r: isFinite(o.r) ? o.r : 0, t: o.t || "" })) : []; })();
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(flush, 250); };
  function flush() { clearTimeout(saveT); saveT = 0; try { localStorage.setItem(KEY, JSON.stringify(ALL)); } catch (e) { console.warn("notes", e); } }
  addEventListener("pagehide", flush);
  const newId = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const byId = (id) => ALL.find((o) => o.id === id);
  const fitF = (t) => clamp(Math.sqrt(46 / Math.max(1, (t || "").length)), 0.42, 1);
  const near = (el, x, y, pad) => { const r = el.getBoundingClientRect(); return r.width > 0 && x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad; };

  // ---------- the pad ----------
  const pad = document.createElement("div");
  pad.className = "notes-pad";
  pad.setAttribute("aria-label", "Notas");
  pad.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">
<defs><linearGradient id="notes-y" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdec8e"/><stop offset=".6" stop-color="#f6d850"/><stop offset="1" stop-color="#ebc940"/></linearGradient></defs>
<rect x="9.5" y="10" width="31" height="31.5" rx="1" fill="#b48a22"/>
<path d="M10 40.7 H40.3 M10 39.5 H40.3 M10 38.3 H40.3 M39.9 11 V40 M38.8 11 V40" stroke="#efce50" stroke-width=".55"/>
<path d="M8 8 H39 V31.5 Q35.5 33 33 38.5 H8 Z" fill="url(#notes-y)"/>
<path d="M8 8 H39 V11.8 H8 Z" fill="rgba(140,100,0,.09)"/>
<path d="M39 31.5 Q34.6 32.4 33 38.5 Q36.6 36.4 39 31.5 Z" fill="#d8b236"/>
</svg>`;
  api.tray.add(pad, 2);

  // ---------- notes on the pages ----------
  const pageEl = (n) => {
    const PG = api.PAGES, el = PG[n + 1];
    return el && el.dataset.pdf === String(n) ? el : PG.find((p) => p.dataset && p.dataset.pdf === String(n)) || null;
  };
  const noteDom = (id) => box.querySelector(`.snote[data-id="${id}"]`);
  function fill(d, o) {
    let tx = d.querySelector(".tx");
    if (!tx) { tx = document.createElement("div"); tx.className = "tx"; d.append(tx); }
    tx.textContent = o.t || "";
    d.style.setProperty("--f", fitF(o.t).toFixed(3));
  }
  function noteEl(o) {
    const d = document.createElement("div");
    d.className = "snote" + (ED && ED.id === o.id ? " ed" : "");
    d.dataset.id = o.id;
    d.style.left = (o.x * 100).toFixed(2) + "%"; d.style.top = (o.y * 100).toFixed(2) + "%";
    d.style.setProperty("--r", (o.r || 0) + "deg");
    fill(d, o);
    d.addEventListener("pointerdown", noteDown);
    return d;
  }
  function renderPage(el, c, n) {
    if (!el) return;
    el.querySelectorAll(":scope > .snote").forEach((x) => x.remove());
    for (const o of ALL) if (o.c === c && o.p === n) el.append(noteEl(o));
  }
  const refresh = (c, n) => { if (api.READING && api.READING.c === c && n) renderPage(pageEl(n), c, n); };

  function visible() {
    if (!api.pf || !api.READING || !api.G) return [];
    const cur = api.curIdx(), out = [];
    for (const i of api.G.land ? [cur, cur + 1] : [cur]) {
      const el = api.PAGES[i];
      if (el && el.dataset.pdf && !el.classList.contains("torn")) out.push(i);
    }
    return out;
  }
  function pageAt(x, y) {
    const G = api.G; if (!G) return null;
    const rb = box.getBoundingClientRect(), cur = api.curIdx();
    for (const idx of visible()) {
      const left = G.land && idx !== cur ? rb.left + G.pw : rb.left;
      if (x >= left && x <= left + G.pw && y >= rb.top && y <= rb.top + G.ph) {
        return { idx, n: Number(api.PAGES[idx].dataset.pdf), fx: (x - left) / G.pw, fy: (y - rb.top) / G.ph };
      }
    }
    return null;
  }
  function place(o, fx, fy) {
    const G = api.G, hw = NW / 2 + 0.008, hh = (NW * G.pw) / G.ph / 2 + 0.008;
    o.x = +clamp(fx, hw, 1 - hw).toFixed(4); o.y = +clamp(fy, hh, 1 - hh).toFixed(4);
  }

  // ---------- peeling, moving, throwing away ----------
  let DR = null;
  function flyEl(o) {
    const G = api.G, f = document.createElement("div");
    f.className = "snote fly";
    f.style.width = Math.round(G.pw * NW) + "px";
    f.style.setProperty("--pw", G.pw + "px");
    f.style.setProperty("--r", (o.r || 0) + "deg");
    fill(f, o);
    reader.append(f);
    return f;
  }
  function moveFly(e) {
    const d = DR, x = e.clientX + d.ox, y = e.clientY + d.oy;
    d.tilt = clamp(d.tilt * 0.8 + (e.clientX - d.lx) * 0.35, -14, 14); d.lx = e.clientX;
    d.cx = x; d.cy = y;
    d.fly.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) rotate(${((d.o.r || 0) + d.tilt).toFixed(1)}deg)`;
  }

  pad.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || DR || !api.READING || !api.pf || !api.G) return;
    e.preventDefault(); e.stopPropagation();
    try {
      api.emit("tool", { name: "notes" });
      finishEdit(true);
      api.hold("notes"); api.ac();
      const o = { id: newId(), c: api.READING.c, p: 0, x: 0.5, y: 0.5, r: +(Math.random() * 6 - 3).toFixed(1), t: "" };
      const s = api.G.pw * NW;
      DR = { pid: e.pointerId, o, fresh: true, src: null, fly: null, moved: true, sx: e.clientX, sy: e.clientY, tilt: 0, lx: e.clientX, ox: 0, oy: -s * 0.3 };
      DR.fly = flyEl(o);
      moveFly(e);
      DR.fly.animate([{ scale: 0.22, opacity: 0.9 }, { scale: 1, opacity: 1 }], { duration: 200, easing: "cubic-bezier(.2,.8,.3,1)" });
      try { pad.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
      api.burst({ dur: 0.14, type: "bandpass", f: 1800, q: 0.8, vol: 0.07, crackle: true });
    } catch (err) { console.error(err); DR = null; api.release("notes"); }
  });

  function noteDown(e) {
    const el = e.currentTarget;
    if (e.button > 0 || DR) return;
    if (api.HOLD && api.HOLD !== "notes") return;   // another tool is in the hand (the pencil writes over the note)
    const o = byId(el.dataset.id); if (!o) return;
    e.preventDefault(); e.stopPropagation();
    if (ED && ED.id !== o.id) finishEdit(true);
    api.hold("notes"); api.ac();
    DR = { pid: e.pointerId, o, fresh: false, src: el, fly: null, moved: false, sx: e.clientX, sy: e.clientY, tilt: 0, lx: e.clientX, ox: 0, oy: 0 };
  }
  function lift(e) {
    const d = DR, r = d.src.getBoundingClientRect();
    d.ox = r.left + r.width / 2 - d.sx; d.oy = r.top + r.height / 2 - d.sy;
    if (ED && ED.id === d.o.id) finishEdit(true);
    d.fly = flyEl(d.o);
    d.src.style.visibility = "hidden";
    d.moved = true;
    api.SFX.rustle();
    moveFly(e);
  }
  addEventListener("pointermove", (e) => {
    const d = DR; if (!d || e.pointerId !== d.pid) return;
    try {
      if (!d.moved) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) >= 6) lift(e); return; }
      moveFly(e);
    } catch (err) { console.error(err); }
  });
  const up = (e) => {
    const d = DR; if (!d || e.pointerId !== d.pid) return;
    DR = null;
    try {
      if (!d.moved) { if (e.type === "pointercancel") api.release("notes"); else edit(d.o); return; }
      drop(d, e.type === "pointercancel");
    } catch (err) { console.error(err); if (d.fly) d.fly.remove(); api.release("notes"); }
  };
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);

  function drop(d, cancel) {
    const o = d.o, f = d.fly, oldP = o.p;
    if (cancel && !d.fresh) { f.remove(); if (d.src) d.src.style.visibility = ""; api.release("notes"); return; }
    const h = !cancel && pageAt(d.cx, d.cy);
    if (h) {
      o.p = h.n; o.c = api.READING.c; o.r = +((o.r || 0) * 0.6 + d.tilt * 0.25).toFixed(1);
      place(o, h.fx, h.fy);
      if (d.fresh) ALL.push(o);
      save(); f.remove();
      if (oldP && oldP !== o.p) refresh(o.c, oldP);
      refresh(o.c, o.p);
      const el = noteDom(o.id);
      if (el) el.animate([{ scale: 1.07 }, { scale: 1 }], { duration: 170, easing: "ease-out" });
      api.burst({ dur: 0.05, type: "lowpass", f: 900, vol: 0.08 });
      changed(o, oldP);
      if (d.fresh) edit(o); else api.release("notes");
      return;
    }
    if (d.fresh && !cancel && near(pad, d.cx, d.cy, 24)) {   // put back on the pad
      const p = pad.getBoundingClientRect();
      f.animate([{ translate: "0 0", scale: 1, opacity: 1 }, { translate: `${p.left + p.width / 2 - d.cx}px ${p.top + p.height / 2 - d.cy}px`, scale: 0.2, opacity: 0.3 }],
        { duration: 180, easing: "ease-in", fill: "forwards" }).onfinish = () => f.remove();
      api.release("notes");
      return;
    }
    if (!d.fresh) { ALL = ALL.filter((q) => q !== o); save(); refresh(o.c, oldP); changed(o, oldP); }
    crumple(f);
    api.release("notes");
  }
  function crumple(f) {
    api.SFX.crumple(); api.buzz(10);
    f.classList.add("crum");
    const base = f.style.transform;
    const a = f.animate([
      { transform: base, borderRadius: "2px", translate: "0px 0px" },
      { transform: base + " scale(.62) rotate(40deg)", borderRadius: "34%", translate: "0px -6px", offset: 0.3 },
      { transform: base + " scale(.34) rotate(120deg)", borderRadius: "50%", translate: "0px 0px", offset: 0.55 },
      { transform: base + " scale(.3) rotate(230deg)", borderRadius: "50%", translate: `${Math.round(Math.random() * 60 - 30)}px ${Math.round(innerHeight * 0.4)}px`, opacity: 0 },
    ], { duration: 760, easing: "cubic-bezier(.45,0,.75,.6)", fill: "forwards" });
    a.onfinish = () => f.remove();
  }

  // ---------- writing on a note: a hidden textarea brings up the keyboard ----------
  let ED = null;
  const ta = document.createElement("textarea");
  ta.className = "notes-ta";
  ta.tabIndex = -1; ta.spellcheck = false;
  ta.setAttribute("autocomplete", "off"); ta.setAttribute("autocapitalize", "sentences");
  document.body.append(ta);
  function focusTA() { try { ta.focus({ preventScroll: true }); const k = ta.value.length; ta.setSelectionRange(k, k); } catch (e) { /* not now */ } }
  function edit(o) {
    ED = { id: o.id, t0: performance.now() };
    api.hold("notes");
    ta.value = o.t || "";
    const el = noteDom(o.id);
    if (el) {
      el.classList.add("ed");
      const b = el.getBoundingClientRect();
      ta.style.left = clamp(b.left, 0, innerWidth - 70) + "px"; ta.style.top = clamp(b.top + b.height * 0.2, 0, innerHeight - 30) + "px";
    }
    focusTA();
  }
  function finishEdit(keepHold) {
    const e = ED; if (!e) return;
    ED = null;
    if (document.activeElement === ta) ta.blur();
    const el = noteDom(e.id); if (el) el.classList.remove("ed");
    const o = byId(e.id);
    if (o) { flush(); api.bump(); api.emit("marks", { c: o.c, n: o.p }); }
    if (!keepHold && !DR) api.release("notes");
  }
  ta.addEventListener("input", () => {
    const o = ED && byId(ED.id); if (!o) return;
    o.t = ta.value.slice(0, 300);
    const el = noteDom(o.id); if (el) fill(el, o);
    save();
  });
  ta.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); finishEdit(); }
  });
  ta.addEventListener("blur", () => {
    if (!ED || performance.now() - ED.t0 < 700) return;
    setTimeout(() => { if (ED && document.activeElement !== ta) finishEdit(); }, 0);
  });
  document.addEventListener("click", () => { if (ED && document.activeElement !== ta && performance.now() - ED.t0 < 900) focusTA(); }, true);
  // A tap elsewhere ends the writing; the book stays still until that finger lifts, so the tap does not turn a page.
  document.addEventListener("pointerdown", (e) => {
    if (!ED || e.target === ta) return;
    const n = e.target.closest && e.target.closest(".snote");
    if (n && n.dataset.id === ED.id) return;
    finishEdit(true);
    if (n || (e.target.closest && e.target.closest(".notes-pad"))) return;   // their own handlers hold
    const pid = e.pointerId;
    const off = (ev) => {
      if (ev.pointerId !== pid) return;
      removeEventListener("pointerup", off, true); removeEventListener("pointercancel", off, true);
      if (!DR && !ED) api.release("notes");
    };
    addEventListener("pointerup", off, true); addEventListener("pointercancel", off, true);
  }, true);

  // ---------- flags at the edge of the open book ----------
  const flagL = document.createElement("div");
  flagL.className = "nflags";
  reader.append(flagL);
  let fq = 0;
  const flagsSoon = () => { if (!fq) fq = requestAnimationFrame(() => { fq = 0; try { flags(); } catch (e) { console.error(e); } }); };
  function flags() {
    flagL.textContent = "";
    const x = api.READING, G = api.G; if (!x || !api.pf || !G) return;
    const mine = ALL.filter((o) => o.c === x.c); if (!mine.length) return;
    const total = api.PAGES.length, cur = api.curIdx();
    const vis = G.land ? [cur, cur + 1] : [cur], lo = Math.min(...vis), hi = Math.max(...vis);
    const rb = box.getBoundingClientRect();
    let L = rb.left, R = rb.left + G.bw;
    if (G.land && cur <= 0) L = rb.left + G.pw; else if (G.land && cur >= total - 1) R = rb.left + G.pw;
    const torn = api.tornPages ? api.tornPages(x.c) : new Set(api.items.filter((t) => (t.k || "page") === "page" && t.c === x.c).map((t) => t.p));
    const ew = (sel) => { const e = document.querySelector(sel); return e && e.style.display !== "none" ? e.offsetWidth : 0; };
    const wr = ew("#reader .edge.r"), wl = ew("#reader .edge.l");
    const fh = clamp(G.ph * 0.042, 11, 20);
    for (const o of mine) {
      const idx = o.p + 1;
      if (torn.has(o.p) || (idx >= lo && idx <= hi)) continue;
      const right = idx > hi, out = 12 + (right ? wr : wl);
      const f = document.createElement("i");
      f.className = "nflag " + (right ? "r" : "l");
      f.dataset.i = String(idx);
      f.style.cssText = `left:${(right ? R - 6 : L - out).toFixed(1)}px;top:${(rb.top + clamp(o.y, 0.04, 0.96) * G.ph - fh / 2).toFixed(1)}px;` +
        `width:${out + 6}px;height:${fh.toFixed(1)}px;--r:${((api.hash(o.id) % 5) - 2) * 0.6}deg`;
      flagL.append(f);
    }
  }
  flagL.addEventListener("pointerdown", (e) => {
    const f = e.target.closest(".nflag");
    if (!f || api.HOLD || !api.pf) return;
    e.preventDefault(); e.stopPropagation();
    api.SFX.rustle();
    api.flipTo(Number(f.dataset.i));
  });

  // ---------- tabs above the spines on the shelf ----------
  const TABC = ["#f6d955", "#f2cd46", "#f8e172"];
  function tabOn(el, k) {
    el.querySelectorAll(":scope > .ntab").forEach((t) => t.remove());
    if (!k) return;
    const w = el.offsetWidth || 14, n = Math.min(k, 4, Math.max(1, Math.floor((w - 4) / 7)));
    const r = api.rnd(api.hash(el.dataset.c + "~tabs"));
    for (let j = 0; j < n; j++) {
      const t = document.createElement("i");
      t.className = "ntab";
      t.style.left = (3 + j * 7 + Math.round(r() * 2)) + "px";
      t.style.setProperty("--th", (7 + r() * 5).toFixed(1) + "px");
      t.style.setProperty("--tc", TABC[Math.floor(r() * TABC.length)]);
      t.addEventListener("pointerdown", wiggle);
      el.append(t);
    }
  }
  function wiggle(e) {
    e.preventDefault(); e.stopPropagation();
    const t = e.currentTarget;
    t.classList.remove("wig"); void t.offsetWidth; t.classList.add("wig");
    api.ac(); api.burst({ dur: 0.05, f: 3000, q: 0.8, vol: 0.04 });
  }
  function tabs() {
    const k = {};
    for (const o of ALL) k[o.c] = (k[o.c] || 0) + 1;
    document.querySelectorAll("#case .bk[data-c]").forEach((el) => tabOn(el, k[el.dataset.c] || 0));
  }
  const tabsFor = (c) => { const el = api.spineEl(c); if (el) tabOn(el, ALL.filter((o) => o.c === c).length); };

  function changed(o, oldP) {
    flagsSoon(); tabsFor(o.c); api.bump();
    api.emit("marks", { c: o.c, n: o.p });
    if (oldP && oldP !== o.p) api.emit("marks", { c: o.c, n: oldP });
  }

  // ---------- events ----------
  api.on("page", ({ el, n, x }) => { if (x && ALL.some((o) => o.c === x.c && o.p === n)) renderPage(el, x.c, n); });
  for (const ev of ["open", "built", "flip", "tear", "dropped"]) api.on(ev, flagsSoon);
  api.on("close", () => {
    finishEdit(true);
    if (DR) { if (DR.fly) DR.fly.remove(); DR = null; }
    api.release("notes");
    flagL.textContent = "";
  });
  api.on("layout", tabs);
  api.ready(tabs);
  api.on("tool", ({ name }) => { if (name !== "notes" && ED) finishEdit(true); });
  let rzT = 0;
  addEventListener("resize", () => { clearTimeout(rzT); rzT = setTimeout(() => { if (api.READING) flagsSoon(); }, 300); });

  // ---------- the notes on a canvas: torn pages sent as PDF, the magnifying glass ----------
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
  function paintNotes(g, list, W, H) {
    const s = NW * W;
    for (const o of list) {
      g.save();
      g.translate(o.x * W, o.y * H); g.rotate(((o.r || 0) * Math.PI) / 180);
      g.shadowColor = "rgba(40,25,0,.28)"; g.shadowBlur = s * 0.05; g.shadowOffsetX = s * 0.006; g.shadowOffsetY = s * 0.022;
      const gr = g.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
      gr.addColorStop(0, "#fbe983"); gr.addColorStop(0.55, "#f6d955"); gr.addColorStop(1, "#efcd45");
      g.fillStyle = gr; g.fillRect(-s / 2, -s / 2, s, s);
      g.shadowColor = "transparent";
      g.fillStyle = "rgba(120,90,0,.07)"; g.fillRect(-s / 2, -s / 2, s, s * 0.16);
      if (o.t) {
        const fs = W * 0.043 * fitF(o.t);
        g.fillStyle = "#1f2b5c"; g.font = `700 ${fs}px Caveat, cursive`; g.textBaseline = "top";
        const lines = wrap(g, o.t, s * 0.81), max = Math.max(1, Math.floor((s * 0.77) / (fs * 1.02)));
        lines.slice(0, max).forEach((ln, i) => g.fillText(ln, -s / 2 + s * 0.1, -s / 2 + s * 0.16 + i * fs * 1.02));
      }
      g.restore();
    }
  }
  api.notesDraw = (g, c, n, W, H) => { const l = ALL.filter((o) => o.c === c && o.p === n); if (l.length) paintNotes(g, l, W, H); };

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
      const list = ALL.filter((o) => o.c === t.c && o.p === t.p);
      if (!list.length) return;
      const pl = placeOn(page);
      const W = Math.round(clamp(pl.w * 2.5, 600, 2000)), H = Math.round((W * pl.h) / pl.w);
      try { await document.fonts.load(`700 ${Math.round(W * 0.043)}px Caveat`); } catch (e) { /* fallback font */ }
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      paintNotes(cv.getContext("2d"), list, W, H);
      const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
      cv.width = 0;
      if (!blob) return;
      const img = await out.embedPng(new Uint8Array(await blob.arrayBuffer()));
      page.drawImage(img, { x: pl.x, y: pl.y, width: pl.w, height: pl.h, rotate: lib.degrees(pl.rot) });
    } catch (e) { console.warn("notes pdf", e); }
  });
}
