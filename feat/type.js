// The typewriter, by the side table. Tap it and you are at the machine: type (a hidden textarea brings up the
// phone keyboard), the typebars strike, the bell rings near the end of the line, the lever (or Enter) returns
// the carriage. Pull the sheet up out of the machine and it lands on the side table as a typed page.
export default function init(api) {
  try { setup(api); } catch (e) { console.error("type", e); }
}

function setup(api) {
  const { clamp, esc } = api;
  const COLS = 60, ROWS = 54, CELLS = 74, MARGIN = 7, BELL = COLS - 8;
  const KEYS = ["1234567890", "qwertyuiop", "asdfghjklñ", "zxcvbnm,.-"];
  const A4 = [595.28, 841.89];

  // ---------- the sheet in the machine ----------
  let lines = (() => {
    const v = api.keep("type.sheet", null);
    return Array.isArray(v) && v.length && v.every((s) => typeof s === "string") ? v.slice(0, ROWS).map((s) => s.slice(0, COLS)) : [""];
  })();
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem("type.sheet", JSON.stringify(lines)); } catch (e) { /* full */ } }, 250); };
  const cur = () => lines[lines.length - 1];
  const hasText = () => lines.some((l) => l.trim());

  // a letter as the typebar left it: slightly off its line, slightly turned, more or less ink
  function ink(row, col, ch) {
    const r = api.rnd(api.hash(row + ":" + col + ":" + ch));
    return { dy: (r() - 0.5) * 0.09, rot: (r() - 0.5) * 3.2, o: 0.7 + r() * 0.3, dx: (r() - 0.5) * 0.05 };
  }

  // ---------- sounds ----------
  const strike = () => {
    api.burst({ dur: 0.045, f: 1700 + Math.random() * 600, q: 1.3, vol: 0.3 });
    api.burst({ dur: 0.02, type: "highpass", f: 4500, vol: 0.12, at: 0.004 });
    api.tone(170 + Math.random() * 30, 90, 0.06, 0.16, "triangle");
  };
  const spaceSnd = () => { api.burst({ dur: 0.05, type: "lowpass", f: 800, vol: 0.14 }); api.burst({ dur: 0.015, type: "highpass", f: 4000, vol: 0.05, at: 0.02 }); };
  const bell = () => { api.tone(2093, 2088, 1.2, 0.1, "sine", 0, 0.03); api.tone(5230, 5200, 0.5, 0.025, "sine", 0, 0.03); };
  const ratchet = (n, gap = 0.03, at = 0) => { for (let i = 0; i < n; i++) api.burst({ dur: 0.018, type: "highpass", f: 3400, vol: 0.09, at: at + i * gap }); };
  const returnSnd = () => { ratchet(2, 0.035); api.burst({ dur: 0.32, type: "lowpass", f: 420, vol: 0.13, at: 0.06 }); api.tone(130, 80, 0.12, 0.2, "triangle", 0, 0.34); };
  const jam = () => api.tone(95, 70, 0.08, 0.18, "triangle");
  const tapeSnd = () => api.burst({ dur: 0.07, f: 1200, q: 0.9, vol: 0.09 });

  // ---------- the machine in its corner ----------
  const slot = api.slot("side-tl");
  const mini = document.createElement("div");
  mini.className = "tw-mini";
  mini.setAttribute("aria-label", "Máquina de escribir");
  if (slot) slot.append(mini);
  const keyDots = (x0, y0, step, r, scale = 1) => KEYS.map((row, i) => [...row].map((_, j) =>
    `<circle cx="${(x0 + i * 4 * scale + j * step).toFixed(1)}" cy="${(y0 + i * step * 1.08).toFixed(1)}" r="${r}"/>`).join("")).join("");
  function drawMini() {
    const ls = lines.slice(-8).map((l, i) => {
      const w = Math.min(64, (l.replace(/\s+$/, "").length / COLS) * 64);
      return w > 0 ? `<rect x="68" y="${12 + i * 5.6}" width="${w.toFixed(1)}" height="1.6" fill="#3a332b" opacity=".55"/>` : "";
    }).join("");
    mini.innerHTML = `<svg viewBox="0 0 200 180" aria-hidden="true">
      <defs><linearGradient id="twPl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3835"/><stop offset=".5" stop-color="#0d0c0b"/><stop offset="1" stop-color="#2a2826"/></linearGradient>
      <linearGradient id="twCh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2f2ee"/><stop offset=".5" stop-color="#9a9da2"/><stop offset="1" stop-color="#d8d9dc"/></linearGradient></defs>
      <path class="tw-msheet" d="M62 4 H138 V66 H62 Z" fill="#f1ead8"/>${ls}
      <path d="M32 62 L14 44 L5 43" stroke="url(#twCh)" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <rect x="17" y="59" width="15" height="14" rx="3" fill="#1a1917"/><rect x="168" y="59" width="15" height="14" rx="3" fill="#1a1917"/>
      <rect x="30" y="57" width="140" height="17" rx="8.5" fill="url(#twPl)"/>
      <rect x="62" y="58" width="76" height="2.4" rx="1.2" fill="url(#twCh)"/>
      <path d="M38 76 H162 L186 150 Q187 162 175 162 H25 Q13 162 14 150 Z" fill="#1b1a18"/>
      <path d="M44 81 H156 L177 148 H23 Z" fill="none" stroke="#b8923f" stroke-width=".9" opacity=".8"/>
      <ellipse cx="100" cy="84" rx="44" ry="9" fill="#060606"/>
      <circle cx="52" cy="84" r="9" fill="#2b2826" stroke="#8d8f93" stroke-width="1.6"/><circle cx="148" cy="84" r="9" fill="#2b2826" stroke="#8d8f93" stroke-width="1.6"/>
      <g fill="#141312" stroke="#c4c5c8" stroke-width="1.3">${keyDots(44, 102, 12.2, 4.6)}</g>
      <rect x="62" y="154" width="76" height="4.5" rx="2" fill="url(#twCh)"/>
    </svg>`;
  }
  drawMini();

  // ---------- the close-up ----------
  const view = document.createElement("div");
  view.className = "tw-view";
  view.innerHTML = `
    <div class="tw-light"></div>
    <div class="tw-pclip"><div class="tw-paper"><div class="tw-txt"></div></div></div>
    <svg class="tw-car" viewBox="-160 0 1320 140" preserveAspectRatio="xMidYMin meet" aria-hidden="true">
      <defs>
        <linearGradient id="twPlaten" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#46423e"/><stop offset=".18" stop-color="#1c1a18"/><stop offset=".55" stop-color="#090808"/><stop offset="1" stop-color="#2e2b28"/></linearGradient>
        <linearGradient id="twChrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbf8"/><stop offset=".45" stop-color="#a5a8ad"/><stop offset=".6" stop-color="#6c7076"/><stop offset="1" stop-color="#d4d6d9"/></linearGradient>
        <linearGradient id="twKnob" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3633"/><stop offset=".5" stop-color="#121110"/><stop offset="1" stop-color="#2b2825"/></linearGradient>
      </defs>
      <rect x="-170" y="88" width="1340" height="9" rx="4" fill="url(#twChrome)"/>
      <rect x="-40" y="8" width="1080" height="76" rx="34" fill="url(#twPlaten)"/>
      <rect x="-40" y="16" width="1080" height="5" fill="rgba(255,255,255,.08)"/>
      <rect x="0" y="10" width="1000" height="7" rx="3.5" fill="url(#twChrome)"/>
      <rect x="250" y="7" width="70" height="13" rx="6" fill="#191817"/><rect x="680" y="7" width="70" height="13" rx="6" fill="#191817"/>
      <g fill="url(#twKnob)"><rect x="-150" y="12" width="108" height="68" rx="16"/><rect x="1042" y="12" width="108" height="68" rx="16"/></g>
      <g stroke="rgba(255,255,255,.12)" stroke-width="3">${Array.from({ length: 9 }, (_, i) => `<path d="M${-138 + i * 11} 18 V74 M${1054 + i * 11} 18 V74"/>`).join("")}</g>
      <g class="tw-lever">
        <path d="M-120 30 C-170 10 -200 -30 -230 -70" stroke="url(#twChrome)" stroke-width="15" fill="none" stroke-linecap="round"/>
        <path d="M-236 -96 L-300 -70 Q-310 -62 -300 -55 L-232 -54 Q-222 -60 -224 -74 Z" fill="url(#twChrome)" stroke="#5f6368" stroke-width="2"/>
        <path class="tw-lhit" d="M-110 30 C-170 10 -200 -30 -260 -76" stroke="transparent" stroke-width="90" fill="none" stroke-linecap="round"/>
      </g>
    </svg>
    <svg class="tw-body" viewBox="0 0 1300 760" preserveAspectRatio="xMidYMin meet" aria-hidden="true">
      <defs>
        <linearGradient id="twEnamel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e2c2a"/><stop offset=".08" stop-color="#151413"/><stop offset="1" stop-color="#0a0a09"/></linearGradient>
        <radialGradient id="twCap" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#3a3836"/><stop offset=".6" stop-color="#121110"/><stop offset="1" stop-color="#050505"/></radialGradient>
        <linearGradient id="twChrome2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbf8"/><stop offset=".5" stop-color="#9da0a5"/><stop offset="1" stop-color="#d4d6d9"/></linearGradient>
      </defs>
      <path d="M120 30 Q130 0 170 0 H1130 Q1170 0 1180 30 L1290 640 Q1300 700 1240 700 H60 Q0 700 10 640 Z" fill="url(#twEnamel)"/>
      <path d="M160 34 H1140 L1240 630 H60 Z" fill="none" stroke="#b8923f" stroke-width="3" opacity=".75"/>
      <path d="M172 46 H1128 L1222 618 H78 Z" fill="none" stroke="#b8923f" stroke-width="1.2" opacity=".5"/>
      <ellipse cx="650" cy="74" rx="360" ry="78" fill="#040404"/>
      <g stroke="#2c2a28" stroke-width="5" stroke-linecap="round">${Array.from({ length: 41 }, (_, i) => {
        const a = Math.PI * (0.06 + 0.88 * (i / 40)), x = 650 - Math.cos(a) * 340, y = 74 + Math.sin(a) * 68;
        return `<path d="M${x.toFixed(1)} ${y.toFixed(1)} L${(650 - Math.cos(a) * 150).toFixed(1)} ${(74 + Math.sin(a) * 26).toFixed(1)}"/>`;
      }).join("")}</g>
      <g><circle cx="240" cy="90" r="78" fill="#1d1b19" stroke="url(#twChrome2)" stroke-width="10"/><circle cx="240" cy="90" r="46" fill="#5a1410"/><circle cx="240" cy="90" r="12" fill="url(#twChrome2)"/>
        <circle cx="1060" cy="90" r="78" fill="#1d1b19" stroke="url(#twChrome2)" stroke-width="10"/><circle cx="1060" cy="90" r="40" fill="#5a1410"/><circle cx="1060" cy="90" r="12" fill="url(#twChrome2)"/></g>
      <g class="tw-keys">${KEYS.map((row, i) => [...row].map((ch, j) => {
        const x = 268 + i * 26 + j * 84, y = 268 + i * 92;
        return `<g class="tw-key" data-k="${esc(ch)}" transform="translate(${x} ${y})"><path d="M0 22 V70" stroke="#2a2826" stroke-width="7"/>` +
          `<g class="cap"><circle r="33" fill="url(#twCap)" stroke="url(#twChrome2)" stroke-width="7"/><ellipse cx="-9" cy="-11" rx="12" ry="6" fill="rgba(255,255,255,.1)"/></g></g>`;
      }).join("")).join("")}
        <g class="tw-key" data-k=" " transform="translate(650 640)"><g class="cap"><rect x="-300" y="-14" width="600" height="28" rx="14" fill="url(#twChrome2)"/></g></g></g>
    </svg>
    <i class="tw-bar"></i>
    <div class="tw-guide"><i></i></div>
    <textarea class="tw-ta" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Máquina de escribir"></textarea>`;
  document.body.append(view);
  const pclip = view.querySelector(".tw-pclip"), paper = view.querySelector(".tw-paper"), txt = view.querySelector(".tw-txt");
  const car = view.querySelector(".tw-car"), body = view.querySelector(".tw-body"), bar = view.querySelector(".tw-bar");
  const guide = view.querySelector(".tw-guide"), ta = view.querySelector(".tw-ta"), lever = view.querySelector(".tw-lever");

  let G = null, OPEN = false, closeView = null, pull = 0;
  function geom() {
    const vv = window.visualViewport, vw = innerWidth, vh = vv ? vv.height : innerHeight;
    const SW = Math.round(clamp(vw * 0.55, 520, 680)), cw = SW / CELLS;
    G = { vw, vh, SW, cw, lh: cw * 1.667, fs: cw / 0.6, top: cw * 6, y0: Math.round(vh * (vh < 600 ? 0.48 : 0.42)) };
    view.style.setProperty("--cw", cw + "px");
    view.style.setProperty("--fs", G.fs + "px");
    view.style.setProperty("--lh", G.lh + "px");
    view.style.setProperty("--sw", SW + "px");
    view.style.height = vh + "px";
    view.style.top = (vv ? Math.round(vv.offsetTop) : 0) + "px";
    pclip.style.height = Math.round(G.y0 + SW * 0.012) + "px";
    Object.assign(body.style, { width: SW * 1.3 + "px", left: (vw / 2 - SW * 0.65) + "px", top: (G.y0 + SW * 0.088) + "px" });
    Object.assign(guide.style, { left: (vw / 2 - cw * 1.3) + "px", top: (G.y0 - G.lh * 0.28) + "px", width: cw * 2.6 + "px", height: G.lh * 1.3 + "px" });
    ta.style.top = G.y0 + "px";
    place(false);
  }
  function place(ret) {
    if (!G) return;
    const col = cur().length, n = lines.length - 1;
    const px = G.vw / 2 - (MARGIN + col + 0.5) * G.cw, py = G.y0 - (G.top + (n + 1) * G.lh) + pull;
    view.classList.toggle("ret", !!ret);
    paper.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    car.style.width = G.SW * 1.32 + "px";
    car.style.transform = `translate(${(px - G.SW * 0.16).toFixed(1)}px, ${(G.y0 - G.SW * 0.006).toFixed(1)}px)`;
  }
  const spanOf = (row, col, ch) => {
    if (ch === " ") return "<span> </span>";
    const k = ink(row, col, ch);
    return `<span style="transform:translate(${k.dx.toFixed(3)}em,${k.dy.toFixed(3)}em) rotate(${k.rot.toFixed(2)}deg);opacity:${k.o.toFixed(2)}">${esc(ch)}</span>`;
  };
  const lineHtml = (l, i) => `<div class="tw-l" style="top:${i}em">${[...l].map((ch, j) => spanOf(i, j, ch)).join("")}</div>`;
  function render() {
    txt.innerHTML = lines.map(lineHtml).join("");
  }
  const lineEl = (i) => txt.children[i];

  // ---------- typing ----------
  let rest = 0;
  function swing(ch) {
    if (!G) return;
    const lower = ch.toLowerCase();
    let ri = KEYS.findIndex((r) => r.includes(lower)), ci = ri >= 0 ? KEYS[ri].indexOf(lower) : Math.floor(Math.random() * 10);
    if (ri < 0) ri = Math.floor(Math.random() * 4);
    const key = body.querySelector(`.tw-key[data-k="${CSS.escape(KEYS[ri][ci] || "a")}"] .cap`);
    if (key) key.animate([{ transform: "none" }, { transform: "translateY(10px) scale(.96)" }, { transform: "none" }], { duration: 120, easing: "ease-out" });
    const f = (ci + ri * 0.35) / 10.4 - 0.5, px = G.vw / 2 + f * G.SW * 0.56, py = G.y0 + G.SW * 0.15;
    const len = Math.hypot(G.vw / 2 - px, py - G.y0), a = (Math.atan2(G.vw / 2 - px, py - G.y0) * 180) / Math.PI;
    const r0 = a + (f < 0 ? -78 : 78);
    Object.assign(bar.style, { left: px - 1.5 + "px", top: py - len + "px", height: len + "px" });
    bar.animate([{ transform: `rotate(${r0}deg)`, opacity: 0 }, { transform: `rotate(${a}deg)`, opacity: 1, offset: 0.5 }, { transform: `rotate(${r0}deg)`, opacity: 0 }],
      { duration: 95, easing: "ease-in-out" });
    guide.animate([{ transform: "none" }, { transform: `translateY(${-G.lh * 0.45}px)` }, { transform: "none" }], { duration: 95 });
  }
  function type(ch) {
    if (!OPEN) return;
    if (ch === "\t") { for (let i = 0; i < 4; i++) type(" "); return; }
    if (ch.length !== 1 || ch < " " || ch === "\u007f") return;   // no emoji on a typewriter
    const l = cur();
    if (l.length >= COLS) { jam(); return; }
    lines[lines.length - 1] = l + ch;
    const i = lines.length - 1, el = lineEl(i);
    if (el) el.insertAdjacentHTML("beforeend", spanOf(i, l.length, ch));
    if (ch === " ") spaceSnd(); else { strike(); swing(ch); }
    if (l.length + 1 === BELL) bell();
    place(false); save(); rest = 0;
  }
  function ret() {
    if (!OPEN) return;
    if (lines.length >= ROWS) { jam(); return; }
    lines.push("");
    txt.insertAdjacentHTML("beforeend", lineHtml("", lines.length - 1));
    returnSnd(); place(true); save();
    lever.animate([{ transform: "none" }, { transform: "rotate(14deg)" }, { transform: "none" }], { duration: 380, easing: "ease-out" });
  }
  function back() {
    if (!OPEN) return;
    const l = cur();
    if (l.length) {
      lines[lines.length - 1] = l.slice(0, -1);
      const el = lineEl(lines.length - 1); if (el && el.lastElementChild) el.lastElementChild.remove();
      tapeSnd();
    } else if (lines.length > 1) {
      lines.pop(); const el = lineEl(lines.length); if (el) el.remove();
      ratchet(1);
    } else return;
    place(false); save();
  }

  // the textarea that carries the keyboard: everything typed into it is read as a difference
  const SENT = "  ";
  let prev = SENT, composing = false;
  const resetTa = () => { ta.value = SENT; prev = SENT; try { ta.setSelectionRange(SENT.length, SENT.length); } catch (e) { /* not focused */ } };
  function consume() {
    const v = ta.value;
    let k = 0; while (k < prev.length && k < v.length && prev[k] === v[k]) k++;
    const add = v.slice(k);
    if (composing && /^[´`¨^~˜]$/.test(add) && prev.length === k) return;   // a dead accent waiting for its letter
    for (let i = prev.length - k; i > 0; i--) back();
    for (const ch of add) { if (ch === "\n" || ch === "\r") ret(); else type(ch); }
    prev = v;
    if (!composing && (v.length !== SENT.length || v !== SENT)) resetTa();
  }
  ta.addEventListener("input", () => { try { consume(); } catch (e) { console.error(e); } });
  ta.addEventListener("compositionstart", () => { composing = true; });
  ta.addEventListener("compositionend", () => { composing = false; try { consume(); } catch (e) { console.error(e); } });
  ta.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); if (closeView) closeView(); return; }
    if (e.key === "Enter") { e.preventDefault(); ret(); return; }
    if (e.key === "Tab") { e.preventDefault(); type("\t"); }
  });
  const focusTa = () => { try { ta.focus({ preventScroll: true }); resetTa(); } catch (e) { /* no focus */ } };

  // tapping a key cap types it
  body.addEventListener("pointerdown", (e) => {
    const k = e.target.closest && e.target.closest(".tw-key"); if (!k) return;
    e.preventDefault(); api.ac(); type(k.dataset.k); focusTa();
  });

  // the return lever: push it to the right
  let LV = null;
  lever.addEventListener("pointerdown", (e) => {
    e.preventDefault(); e.stopPropagation(); api.ac();
    LV = { pid: e.pointerId, sx: e.clientX, done: false };
    try { lever.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  });
  lever.addEventListener("pointermove", (e) => {
    const d = LV; if (!d || e.pointerId !== d.pid) return;
    const dx = Math.max(0, e.clientX - d.sx);
    lever.style.transform = `rotate(${Math.min(16, dx * 0.4).toFixed(1)}deg)`;
    if (!d.done && dx > 26) { d.done = true; lever.style.transform = ""; ret(); }
  });
  const leverEnd = (e) => { if (LV && e.pointerId === LV.pid) { LV = null; lever.style.transform = ""; focusTa(); } };
  lever.addEventListener("pointerup", leverEnd);
  lever.addEventListener("pointercancel", leverEnd);

  // pulling the sheet out
  let PU = null;
  pclip.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault(); api.ac();
    PU = { pid: e.pointerId, sy: e.clientY, last: 0, moved: false };
    try { pclip.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
  });
  pclip.addEventListener("pointermove", (e) => {
    const d = PU; if (!d || e.pointerId !== d.pid) return;
    const dy = Math.min(0, e.clientY - d.sy);
    if (!d.moved && dy > -6) return;
    d.moved = true;
    pull = dy * (hasText() ? 1 : 0.35);
    if (Math.abs(pull - d.last) > 16) { d.last = pull; ratchet(1); }
    view.classList.add("pull");
    place(false);
  });
  const pullEnd = (e) => {
    const d = PU; if (!d || e.pointerId !== d.pid) return;
    PU = null; view.classList.remove("pull");
    if (!d.moved) { focusTa(); return; }
    if (e.type !== "pointercancel" && hasText() && -pull > Math.max(90, G.vh * 0.18)) { eject(); return; }
    pull = 0; place(true); focusTa();
  };
  pclip.addEventListener("pointerup", pullEnd);
  pclip.addEventListener("pointercancel", pullEnd);

  function eject() {
    const text = lines.map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\s+$/, "");
    ratchet(9, 0.022); api.burst({ dur: 0.35, f: 2400, q: 0.5, vol: 0.12 });
    view.classList.add("ret");
    pull = -(G.y0 + G.SW * 1.5); place(true);
    try { ta.blur(); } catch (e) { /* gone */ }
    setTimeout(() => {
      lines = [""]; pull = 0; save(); render(); drawMini();
      if (closeView) closeView();
      setTimeout(() => fly(text), 380);
    }, 420);
  }
  function fly(text) {
    const s = mini.getBoundingClientRect();
    const rect = { left: s.left + s.width * 0.31, top: s.top + s.height * 0.02, w: s.width * 0.38, h: s.width * 0.38 / 0.707 };
    const node = document.createElement("div");
    node.className = "tw-fly";
    Object.assign(node.style, { left: rect.left + "px", top: rect.top + "px", width: rect.w + "px", height: rect.h + "px" });
    node.innerHTML = `<pre>${esc(text)}</pre>`;
    api.SFX.rustle();
    const a = api.flyToTable(node, rect, [{ transform: `translate(0, ${-rect.h * 0.5}px) rotate(-6deg)`, offset: 0.25 }]);
    const add = () => { try { api.addItem({ k: "typed", text }); } catch (e) { console.error(e); } };
    if (a && a.addEventListener) a.addEventListener("finish", add, { once: true }); else add();
  }

  function open() {
    if (OPEN || !api.SIDE) return;
    OPEN = true; pull = 0;
    view.classList.add("on");
    geom(); render();
    focusTa();   // inside the tap, so the phone keyboard comes up
    const s = mini.getBoundingClientRect();
    view.style.transformOrigin = `${Math.round(s.left + s.width / 2)}px ${Math.round(s.top + s.height / 2)}px`;
    view.animate([{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
    closeView = api.openView(() => {
      OPEN = false; closeView = null;
      try { ta.blur(); } catch (e) { /* gone */ }
      const a = view.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 });
      a.onfinish = () => { if (!OPEN) view.classList.remove("on"); };
      drawMini();
    });
  }
  mini.addEventListener("click", (e) => { e.stopPropagation(); api.ac(); open(); });
  view.addEventListener("click", (e) => {
    if (e.target.closest(".tw-key, .tw-lever, .tw-pclip")) return;
    focusTa();
  });
  const relayout = () => { if (OPEN) geom(); };
  addEventListener("resize", relayout);
  if (window.visualViewport) window.visualViewport.addEventListener("resize", relayout);
  api.on("side", ({ on }) => { if (!on && OPEN && closeView) closeView(); });

  // ---------- the typed sheet on the side table and in the PDF ----------
  api.register("typed", {
    aspect: () => 0.707,
    html: (t) => `<div class="paper tw-typed" data-id="${t.id}" style="aspect-ratio:.707"><pre>${esc(t.text || "")}</pre></div>`,
    label: (t) => { const f = String(t.text || "").split("\n").find((l) => l.trim()) || ""; return f ? "«" + f.trim().slice(0, 70) + "»" : ""; },
    pdf: async ({ out, t, L }) => {
      const font = await out.embedFont(L.StandardFonts.Courier);
      const pg = out.addPage(A4), fs = 12, cw = 7.2, lh = 12;
      const x0 = (A4[0] - CELLS * cw) / 2 + MARGIN * cw, y0 = A4[1] - (A4[0] - CELLS * cw) / 2 - 6 * cw - 9;
      const ok = new Map(), can = (ch) => {
        if (!ok.has(ch)) { let v = true; try { font.encodeText(ch); } catch (e) { v = false; } ok.set(ch, v); }
        return ok.get(ch);
      };
      String(t.text || "").split("\n").slice(0, ROWS).forEach((l, i) => {
        [...l].slice(0, COLS).forEach((ch, j) => {
          if (ch === " " || !can(ch)) return;
          const k = ink(i, j, ch);
          pg.drawText(ch, { x: x0 + j * cw + k.dx * fs, y: y0 - i * lh - k.dy * fs, size: fs, font,
            color: L.rgb(0.11, 0.1, 0.09), opacity: k.o, rotate: L.degrees(-k.rot) });
        });
      });
    },
  });
}
