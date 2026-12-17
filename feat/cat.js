// Bakunin, the cat: black-and-white tuxedo, green eyes, white chest and socks, plump, smug.
// He sleeps curled in front of the book you have ignored longest; a tap on him, or reaching for that book,
// makes him get up and move on. Stroke him (rub back and forth over him) and he purrs, stretches, yawns and goes to lie on the next
// most-ignored book; a tap only makes him flick an ear. Once a visit, when the room has been left alone for a
// while, he gets up, walks along the shelf and knocks a book onto the desk mat, open at some page: tap it to read
// there. Left alone, it goes back to its place.
export default function init(api) {
  const { clamp, hash } = api;
  const caseEl = document.getElementById("case");
  const desk = api.rooms.desk, mat = desk.querySelector(".mat");
  const KEY = "cat.st", ABORT = { abort: true };
  const safe = (f) => function (...a) { try { return f.apply(this, a); } catch (e) { console.error("cat", e); } };
  const canSound = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;

  // books he has been stroked off: code -> SEEN at the time (opening the book clears it)
  const ST = (() => {
    const v = api.keep(KEY, {});
    const off = v && typeof v === "object" && v.off && typeof v.off === "object" && !Array.isArray(v.off) ? v.off : {};
    for (const c of Object.keys(off)) if (typeof off[c] !== "number") delete off[c];
    return { off };
  })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { /* full */ } };

  // ---------- the drawing: a curled sleeper and a standing rig (legs, head, tail move) ----------
  const W1 = "url(#bkn-w)", INK = "#131316";
  const leg = (x, far, cls) => {
    const c = far ? "#0b0b0d" : INK, sock = far ? "#cbc4b6" : W1;
    const a = x - 3.6, b = x + 3.4;
    return `<g class="lg ${cls}"><path d="M${a} 46 L${a} 62.5 Q${a} 67.2 ${x + 0.4} 67.2 Q${x + 4.2} 67.2 ${x + 4} 63 L${b} 46 Z" fill="${c}"/>` +
      `<path d="M${a} 59.4 L${a} 62.5 Q${a} 67.2 ${x + 0.4} 67.2 Q${x + 4.2} 67.2 ${x + 4} 63 L${x + 3.8} 59.4 Q${x} 58.3 ${a} 59.4 Z" fill="${sock}"/></g>`;
  };
  const SVG = `<svg viewBox="0 0 100 70" aria-hidden="true">
<defs>
<radialGradient id="bkn-f" cx=".62" cy=".26" r=".85"><stop offset="0" stop-color="#35353c"/><stop offset=".45" stop-color="#18181c"/><stop offset="1" stop-color="#0a0a0c"/></radialGradient>
<radialGradient id="bkn-h" cx=".6" cy=".3" r=".8"><stop offset="0" stop-color="#313137"/><stop offset=".6" stop-color="#151518"/><stop offset="1" stop-color="#0b0b0d"/></radialGradient>
<radialGradient id="bkn-w" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#fbf8f1"/><stop offset="1" stop-color="#d6cebf"/></radialGradient>
<radialGradient id="bkn-i" cx=".45" cy=".45" r=".6"><stop offset="0" stop-color="#d2ef74"/><stop offset=".6" stop-color="#7fb534"/><stop offset="1" stop-color="#46701c"/></radialGradient>
</defs>
<g class="fc"><g class="curl">
<ellipse class="shd" cx="51" cy="67.6" rx="41" ry="3.2" fill="#000" opacity=".42"/>
<g class="br">
<path d="M12.5 67.2 C9 52 21 37.5 43 34.2 C66 30.8 87.5 39.5 90.6 56.5 C91.6 63 89 67.2 84 67.4 Z" fill="url(#bkn-f)"/>
<path d="M57.5 41.5 C72 36.8 88.6 45 88.4 59.6 C86 65.4 72.4 66.2 63.2 59.4 C57.2 54.6 53.8 45.8 57.5 41.5 Z" fill="#1d1d22"/>
<path d="M60.5 44.5 C70.5 42 80.5 46.8 84 54" stroke="#2e2e36" stroke-width="1.1" fill="none" stroke-linecap="round"/>
<path d="M44 36.5 l1.6 -1.8 M50 35.2 l1.4 -2 M70 37.6 l1.8 -1.2 M82 43.5 l1.8 -.4 M31 41 l-1 -1.8" stroke="#2a2a31" stroke-width=".9" stroke-linecap="round"/>
<path d="M36 36.4 C54 31.6 77 34.6 88.2 48.6" stroke="#ffcf96" stroke-opacity=".22" stroke-width="1.5" fill="none" stroke-linecap="round"/>
<path d="M15.5 67.2 C14.4 59.8 19.6 55.2 27 55.6 C34.4 56 39.4 61 40 67.2 Z" fill="${W1}"/>
</g>
<g class="tl"><path d="M86 63.4 C89.4 69.6 74.5 70.4 58 70 C46 69.7 38.5 69.1 33.4 68.3" stroke="${INK}" stroke-width="6.4" stroke-linecap="round" fill="none"/>
<g class="tip"><path d="M33.8 68.3 C27.4 67.6 22.8 67.2 20.2 64.6" stroke="${INK}" stroke-width="5.6" stroke-linecap="round" fill="none"/></g></g>
<ellipse cx="43" cy="66" rx="6.4" ry="2.7" fill="${W1}"/><ellipse cx="53.5" cy="66.6" rx="5.8" ry="2.5" fill="#e2dbcd"/>
<path d="M40.2 65.4 v1.7 M43 64.9 v1.9 M45.8 65.4 v1.7 M51.2 66 v1.5 M54 65.6 v1.6" stroke="#b5ac9c" stroke-width=".45"/>
<g class="hd">
<g class="e1"><path d="M13.6 47.4 L9.6 33.6 L22.4 41.8 Z" fill="${INK}"/><path d="M14.6 44.8 L12.2 37.2 L19.4 41.9 Z" fill="#6d4848"/></g>
<g class="e2"><path d="M28.4 40.6 L34.8 28.2 L39 43 Z" fill="${INK}"/><path d="M30.8 40.4 L34.6 31.8 L37.1 41.8 Z" fill="#6d4848"/></g>
<ellipse cx="25.6" cy="51.6" rx="14.8" ry="12.1" fill="url(#bkn-h)"/>
<path d="M11.4 55 l-2.2 1.8 M11.8 57.6 l-2 1 M39.8 55 l2.2 1.8 M39.4 57.6 l2 1" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>
<path d="M24.6 41.5 C25.6 41.5 26.4 43 26.6 45 C28.6 49.5 33.8 52.5 33.6 57.5 C33.4 61.5 28.6 63.6 24.6 63.6 C20 63.6 15.6 61.4 15.6 57.4 C15.6 52.4 21 49.4 22.8 45 C23 43 23.6 41.5 24.6 41.5 Z" fill="${W1}"/>
<path d="M14.8 48.2 Q17.8 50.4 20.8 48.4 M29.4 48.4 Q32.4 50.4 35.4 48.2" stroke="#a3ab9c" stroke-opacity=".6" stroke-width="1" fill="none" stroke-linecap="round"/>
<path d="M23.3 53.8 H26.1 L24.7 55.4 Z" fill="#c4847f"/>
<path d="M24.7 55.4 Q23.7 57.2 22.1 56.6 M24.7 55.4 Q25.7 57.2 27.3 56.6" stroke="#8e7c72" stroke-width=".55" fill="none" stroke-linecap="round"/>
<path d="M20.4 56.6 L7.2 54.4 M20.4 57.8 L7.8 59.8 M29.2 56.6 L42.4 54.2 M29.2 57.8 L41.8 60" stroke="#fff" stroke-opacity=".5" stroke-width=".4"/>
</g>
</g></g>
<g class="fs"><g class="st">
<ellipse class="shd" cx="50" cy="67.6" rx="33" ry="2.6" fill="#000" opacity=".4"/>
<g class="tail"><path d="M26 37 C14 35.5 8.5 27 10.5 17.5 C11.8 11.5 16.5 9.5 18.5 13" stroke="${INK}" stroke-width="5.6" stroke-linecap="round" fill="none"/></g>
${leg(31, true, "fb")}${leg(61, true, "ff")}
<g class="tor">
<ellipse cx="47" cy="42.5" rx="27.5" ry="15.5" fill="url(#bkn-f)"/>
<path d="M30 51 C38 60.5 58 60.5 67 51" fill="${INK}"/>
<ellipse cx="31.5" cy="44" rx="13.5" ry="13.2" fill="#1b1b20"/>
<path d="M23 40 C25 33 32 31 38 33.5" stroke="#2d2d34" stroke-width="1" fill="none" stroke-linecap="round"/>
<path d="M65 33.5 C74.5 35.5 77 47 71.5 55.5 C65.5 58.5 60.5 53 60.5 46.5 C60.5 40.5 61.5 36 65 33.5 Z" fill="${W1}"/>
<path d="M45 57.6 C51 59.4 58 59 63 55.6" stroke="#e4ddd0" stroke-width="2.6" stroke-linecap="round" fill="none"/>
<path d="M27 29.5 C40 25.5 57 26 69 31.5" stroke="#ffcf96" stroke-opacity=".22" stroke-width="1.4" fill="none" stroke-linecap="round"/>
<path d="M40 30 l1.4 -1.6 M48 28.6 l1.2 -1.8 M56 29 l1.4 -1.4" stroke="#2a2a31" stroke-width=".9" stroke-linecap="round"/>
</g>
${leg(36, false, "nb")}${leg(67, false, "nf")}
<g class="hd">
<path d="M69.5 21 L70 8.5 L78 17 Z" fill="#0d0d10"/>
<g class="e2"><path d="M76.5 18 L83.6 6.4 L87 20 Z" fill="${INK}"/><path d="M79 17.6 L83.4 10 L85.4 18.6 Z" fill="#6d4848"/></g>
<ellipse cx="78" cy="27.5" rx="12.5" ry="11.2" fill="url(#bkn-h)"/>
<path d="M67.4 31 l-2.4 1.4 M68 33.6 l-2 1.4" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>
<path d="M84.5 18.5 C85.5 21.5 87 24.5 89.6 27 C91.6 29.4 91 34 87.6 35.8 C84 37.6 79.6 36.4 78.6 33 C78 30 80.6 28 82 25.5 C83 23.5 83.8 21 84.5 18.5 Z" fill="${W1}"/>
<g class="ey"><ellipse cx="80.2" cy="25" rx="2.5" ry="2.1" fill="url(#bkn-i)"/><ellipse cx="80.6" cy="25.1" rx=".75" ry="1.85" fill="#0b0b0b"/>
<circle cx="79.6" cy="24.2" r=".5" fill="#fff" opacity=".85"/><ellipse class="lid" cx="80.2" cy="25" rx="2.8" ry="2.4" fill="#141417"/></g>
<path d="M90.6 27.6 L92.2 28.4 L90.8 29.6 Z" fill="#c4847f"/>
<g class="yw"><path d="M86 32.6 Q89 35.2 91.2 32 Q89.8 39 86 32.6 Z" fill="#7d2e36"/><path d="M87 34.6 Q88.8 36.2 90.2 34.4" stroke="#c7727a" stroke-width="1" fill="none"/></g>
<path d="M86 31 L97 29.4 M86 32 L96.6 33.6 M85.6 32.8 L95 37" stroke="#fff" stroke-opacity=".55" stroke-width=".4"/>
</g>
</g></g>
</svg>`;

  const cat = document.createElement("div");
  cat.className = "bkn";
  cat.dataset.p = "sleep"; cat.dataset.d = "-1";
  cat.innerHTML = SVG;
  cat.addEventListener("contextmenu", (e) => e.preventDefault());

  let ON = null, CX = 0, CY = 0, DIR = -1, SEQ = 0, BUSY = false, ANIM = null, SHOWN = false, INVIEW = false;
  let FALL = null, MYGAP = null;

  // ---------- where things are (px inside #case) ----------
  const K = () => (api.small() ? 0.8 : 1);
  const size = () => { const k = K(); return { w: Math.round(200 * k), h: Math.round(140 * k) }; };
  const shelves = () => [...caseEl.querySelectorAll(":scope > .shelf")];
  const floorY = (sh) => sh.offsetTop + sh.offsetHeight - 6;
  const bookX = (el) => { const row = el.parentElement, sh = row.parentElement; return sh.offsetLeft + row.offsetLeft + el.offsetLeft + el.offsetWidth / 2; };
  const clampX = (x) => { const w = size().w; return clamp(x, w * 0.42, Math.max(w * 0.42, caseEl.clientWidth - w * 0.42)); };
  function spot(c) {
    const el = api.spineEl(c); if (!el) return null;
    const row = el.parentElement, sh = row && row.parentElement;
    if (!sh || !sh.classList.contains("shelf")) return null;
    return { el, sh, x: bookX(el), y: floorY(sh) };
  }
  function place(x, y) {
    const { w, h } = size();
    CX = clampX(x); CY = y;
    cat.style.width = w + "px"; cat.style.height = h + "px";
    cat.style.left = Math.round(CX - w / 2) + "px"; cat.style.top = Math.round(CY - h) + "px";
  }
  const pose = (p) => { cat.dataset.p = p; };
  const face = (d) => { DIR = d > 0 ? 1 : -1; cat.dataset.d = String(DIR); };

  // the book ignored longest: never opened first, then the oldest open; ties by reading order
  function ranked(skip) {
    const xs = (api.ORDER || []).filter((x) => x && !x.virtual);
    const pos = new Map(xs.map((x, i) => [x.c, i]));
    let pruned = false;
    for (const c of Object.keys(ST.off)) if (!pos.has(c) || (Number(api.SEEN[c]) || 0) !== ST.off[c]) { delete ST.off[c]; pruned = true; }
    if (pruned) save();
    let list = xs.filter((x) => { const el = api.spineEl(x.c); return el && !el.classList.contains("out") && x.c !== skip; });
    const free = list.filter((x) => !(x.c in ST.off));
    if (free.length) list = free;
    return list.sort((a, b) => (Number(api.SEEN[a.c]) || 0) - (Number(api.SEEN[b.c]) || 0) || pos.get(a.c) - pos.get(b.c)).map((x) => x.c);
  }

  // ---------- showing ----------
  const roomOn = () => !!api.CAT && !api.READING && !api.SIDE;
  function abort() {
    SEQ++; BUSY = false;
    if (ANIM) { try { ANIM.cancel(); } catch (e) { /* gone */ } ANIM = null; }
    cat.classList.remove("pet", "flick", "settle");
  }
  function settle() {
    abort();
    if (!roomOn()) { hide(); return; }
    const c = ranked()[0], s = c && spot(c);
    if (!s) { hide(); return; }
    ON = c; face(hash(c) & 1 ? 1 : -1); pose("sleep");
    if (cat.parentNode !== caseEl) caseEl.append(cat);
    place(s.x, s.y);
    if (!SHOWN) { cat.style.display = ""; cat.classList.remove("show"); void cat.offsetWidth; cat.classList.add("show"); }
    SHOWN = true;
    armIdle();
  }
  function hide() {
    abort();
    cat.style.display = "none"; SHOWN = false;
    purrStop(); clearTimeout(idleT); idleT = 0;
  }
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => {
    for (const e of es) { INVIEW = e.isIntersecting && e.intersectionRatio > 0.5; cat.classList.toggle("off", !e.isIntersecting); }
  }, { threshold: [0, 0.5, 1] }) : null;
  if (io) io.observe(cat); else INVIEW = true;

  // ---------- sounds ----------
  function chirp() { if (!canSound()) return; api.tone(520, 760, 0.09, 0.045, "sine"); api.tone(760, 540, 0.16, 0.04, "sine", 6, 0.09); }
  function yawnS() { if (!canSound()) return; api.tone(640, 360, 0.75, 0.022, "sine", 5); api.burst({ dur: 0.6, type: "bandpass", f: 900, q: 0.5, vol: 0.018 }); }
  function pad() { if (!canSound()) return; api.burst({ dur: 0.09, type: "lowpass", f: 170, q: 0.6, vol: 0.1 }); }
  function tick() { if (!canSound()) return; api.burst({ dur: 0.035, type: "highpass", f: 4200, vol: 0.05 }); }
  function thud() {
    if (!canSound()) return;
    api.burst({ dur: 0.18, type: "lowpass", f: 210, q: 0.7, vol: 0.32 }); api.tone(120, 60, 0.16, 0.2, "sine");
    setTimeout(() => api.SFX.rustle(), 150);
  }
  // purr: a low rumble, noise pulsed about 24 times a second, the rate drifting with his breathing
  let PURR = null, purrT = 0;
  function purr() {
    clearTimeout(purrT); purrT = setTimeout(purrStop, 650);
    if (!canSound()) return;
    const a = api.ac(); if (!a) return;
    if (PURR) { PURR.out.gain.setTargetAtTime(0.85, a.currentTime, 0.12); return; }
    try {
      const len = a.sampleRate, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 0.7;
      const pk = a.createBiquadFilter(); pk.type = "peaking"; pk.frequency.value = 115; pk.gain.value = 9; pk.Q.value = 1.2;
      const am = a.createGain(); am.gain.value = 0.5;
      const lfo = a.createOscillator(); lfo.type = "triangle"; lfo.frequency.value = 24;
      const lg = a.createGain(); lg.gain.value = 0.48; lfo.connect(lg); lg.connect(am.gain);
      const br = a.createOscillator(); br.frequency.value = 0.42;
      const bg = a.createGain(); bg.gain.value = 2.5; br.connect(bg); bg.connect(lfo.frequency);
      const out = a.createGain(); out.gain.value = 0.0001;
      src.connect(lp); lp.connect(pk); pk.connect(am); am.connect(out); out.connect(a.destination);
      const t = a.currentTime;
      src.start(t); lfo.start(t); br.start(t);
      out.gain.setTargetAtTime(0.85, t, 0.15);
      PURR = { src, lfo, br, out };
    } catch (e) { PURR = null; }
  }
  function purrStop() {
    clearTimeout(purrT);
    const P = PURR; if (!P) return;
    PURR = null;
    const a = api.ac(); if (!a) return;
    const t = a.currentTime;
    try {
      P.out.gain.setTargetAtTime(0.0001, t, 0.25);
      P.src.stop(t + 1.3); P.lfo.stop(t + 1.3); P.br.stop(t + 1.3);
    } catch (e) { /* already stopped */ }
    setTimeout(() => { try { P.out.disconnect(); } catch (e) { /* gone */ } }, 1500);
  }

  // ---------- moving ----------
  async function run(fn) {
    const tok = ++SEQ; BUSY = true;
    const h = {
      step: (ms) => new Promise((res, rej) => setTimeout(() => (tok === SEQ ? res() : rej(ABORT)), ms)),
      live: () => { if (tok !== SEQ) throw ABORT; },
    };
    try { await fn(h); } catch (e) { if (e !== ABORT) console.error("cat", e); } finally { if (tok === SEQ) BUSY = false; }
  }
  async function glide(nx, ny, dur, frames, h) {
    const a = cat.animate(frames, { duration: dur, easing: "linear", fill: "forwards" });
    ANIM = a;
    try { await a.finished; } catch (e) { throw ABORT; }
    h.live();
    place(nx, ny); a.cancel(); ANIM = null;
  }
  async function walk(x, h) {
    x = clampX(x);
    const dx = x - CX; if (Math.abs(dx) < 3) return;
    const k = K(), speed = Math.max(46 * k, Math.abs(dx) / 5.5);
    face(dx); pose("walk");
    cat.style.setProperty("--st", clamp(15 * k / speed, 0.13, 0.42).toFixed(3) + "s");
    await glide(x, CY, Math.abs(dx) / speed * 1000, [{ transform: "translate(0,0)" }, { transform: `translate(${dx.toFixed(1)}px,0)` }], h);
  }
  async function jump(nx, ny, h) {
    nx = clampX(nx);
    const dx = nx - CX, dy = ny - CY, k = K();
    if (Math.abs(dx) > 2) face(dx);
    pose("crouch"); await h.step(230);
    pose("leap");
    const up = dy < 0, off = up ? 0.62 : 0.3, peak = Math.min(0, dy) - 28 * k;
    await glide(nx, ny, 430 + Math.abs(dy) * 0.55, [
      { transform: "translate(0,0)", easing: "cubic-bezier(.25,.6,.45,1)" },
      { transform: `translate(${(dx * off).toFixed(1)}px,${peak.toFixed(1)}px)`, offset: off, easing: "cubic-bezier(.55,0,.75,.45)" },
      { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)` },
    ], h);
    pose("crouch"); pad(); await h.step(200);
    pose("stand");
  }
  async function goTo(c, h) {
    let s = spot(c); if (!s) throw ABORT;
    const list = shelves(), to = list.indexOf(s.sh);
    let from = list.findIndex((sh) => Math.abs(floorY(sh) - CY) < 4);
    await walk(s.x, h);
    if (from >= 0 && to >= 0 && from !== to) {
      const step = to > from ? 1 : -1;
      for (let i = from + step; ; i += step) {
        const wob = i === to ? 0 : (i % 2 ? 1 : -1) * 14 * K();
        await jump(s.x + wob, floorY(list[i]), h);
        if (i === to) break;
      }
      s = spot(c); if (!s) throw ABORT;
      await walk(s.x, h);
    }
  }
  function curl() {
    pose("sleep");
    cat.classList.remove("settle"); void cat.offsetWidth; cat.classList.add("settle");
    setTimeout(() => cat.classList.remove("settle"), 600);
  }

  // ---------- stroking ----------
  const SK = { n: 0, last: 0, t: 0, id: -1, x: 0, y: 0, dx: 0, dy: 0, rx: 0, ry: 0 };
  let DOWN = null, petT = 0;
  const sleeping = () => SHOWN && !BUSY && cat.dataset.p === "sleep";
  function flick() {
    cat.classList.remove("flick"); void cat.offsetWidth; cat.classList.add("flick");
    setTimeout(() => cat.classList.remove("flick"), 520);
  }
  function stroke() {
    const t = performance.now();
    if (t - SK.last > 2500) SK.n = 0;
    SK.n++; SK.last = t;
    if (SK.n >= 6) wake();
  }
  function track(e, first) {
    const t = performance.now();
    if (first || SK.id !== e.pointerId || t - SK.t > 400) {
      Object.assign(SK, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, rx: 0, ry: 0, t });
      return;
    }
    const mx = e.clientX - SK.x, my = e.clientY - SK.y, min = 9 * K();
    SK.x = e.clientX; SK.y = e.clientY; SK.t = t;
    if (Math.abs(mx) > 0.5) {
      const s = Math.sign(mx);
      if (s !== SK.dx) { if (SK.dx && SK.rx > min) stroke(); SK.dx = s; SK.rx = 0; }
      SK.rx += Math.abs(mx);
    }
    if (Math.abs(my) > 0.5) {
      const s = Math.sign(my);
      if (s !== SK.dy) { if (SK.dy && SK.ry > min) stroke(); SK.dy = s; SK.ry = 0; }
      SK.ry += Math.abs(my);
    }
    if (sleeping() && Math.abs(mx) + Math.abs(my) > 1.5) {
      purr();
      cat.classList.add("pet");
      clearTimeout(petT); petT = setTimeout(() => cat.classList.remove("pet"), 700);
    }
  }
  cat.addEventListener("pointerdown", safe((e) => {
    if (!sleeping()) return;
    e.stopPropagation();
    api.ac();
    DOWN = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
    try { cat.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
    track(e, true);
  }));
  cat.addEventListener("pointermove", safe((e) => {
    if (!sleeping()) return;
    if (DOWN && e.pointerId === DOWN.id) DOWN.moved = Math.max(DOWN.moved, Math.hypot(e.clientX - DOWN.x, e.clientY - DOWN.y));
    else if (e.pointerType !== "mouse" || e.buttons) return;   // the mouse may stroke him without pressing
    track(e, false);
  }));
  const up = safe((e) => {
    const d = DOWN; if (!d || e.pointerId !== d.id) return;
    DOWN = null;
    if (e.type === "pointerup" && d.moved < 6 && performance.now() - d.t < 500 && sleeping()) wake();
  });
  cat.addEventListener("pointerup", up);
  cat.addEventListener("pointercancel", up);

  function wake() {
    if (!ON || BUSY) return;
    SK.n = 0;
    const from = ON;
    ST.off[from] = Number(api.SEEN[from]) || 0; save();
    cat.classList.remove("pet");
    run(async (h) => {
      chirp();
      await h.step(300);
      purrStop();
      face(DIR); pose("stretch");
      setTimeout(() => { if (cat.dataset.p === "stretch") yawnS(); }, 520);
      await h.step(1850);
      pose("stand"); await h.step(260);
      const next = ranked(from)[0];
      if (!next) { curl(); return; }
      await goTo(next, h);
      ON = next;
      curl();
    });
  }

  // While he lies on a book it cannot be taken: the press never reaches the shelf (capture phase, only then).
  const covers = (t) => {
    if (!sleeping() || !ON || !t || !t.closest) return false;
    const b = t.closest(".bk");
    if (!b || !caseEl.contains(b)) return false;
    // any book his body lies over, not only the one he chose
    const r = b.getBoundingClientRect(), k = cat.getBoundingClientRect();
    return b.dataset.c === ON || (r.right > k.left + k.width * 0.1 && r.left < k.right - k.width * 0.1 && r.bottom > k.top + k.height * 0.4 && r.top < k.bottom);
  };
  // Reaching for the book he lies on wakes him: he moves off and the book can be taken.
  addEventListener("pointerdown", (e) => { if (covers(e.target)) wake(); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Enter" && covers(e.target)) wake(); }, true);

  // ---------- once a visit: a book onto the desk ----------
  const NEED = (20 + Math.random() * 40) * 1000;
  let lastAct = performance.now(), idleT = 0, PUSHED = false;
  const poke = () => { lastAct = performance.now(); };
  for (const t of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) addEventListener(t, poke, { capture: true, passive: true });
  addEventListener("scroll", poke, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clearTimeout(idleT); idleT = 0; purrStop(); } else { poke(); armIdle(); }
  });
  function armIdle() {
    clearTimeout(idleT); idleT = 0;
    if (PUSHED || !SHOWN || document.hidden) return;
    idleT = setTimeout(safe(idleCheck), Math.max(800, lastAct + NEED - performance.now()));
  }
  function idleCheck() {
    idleT = 0;
    if (PUSHED || !SHOWN || document.hidden || !roomOn()) return;
    if (performance.now() - lastAct < NEED - 50) { armIdle(); return; }
    if (!sleeping() || !INVIEW || FALL || (history.state && history.state.view)) { poke(); armIdle(); return; }
    PUSHED = true;
    prowl();
  }

  function prowl() {
    const s0 = ON && spot(ON); if (!s0) return;
    const k = K(), home = ON;
    const all = [...s0.sh.querySelectorAll(".bk[data-c]")]
      .filter((el) => el.dataset.c !== ON && !el.classList.contains("out") && api.BY[el.dataset.c])
      .map((el) => ({ c: el.dataset.c, x: bookX(el) }));
    const near = all.filter((o) => Math.abs(o.x - CX) > 40 * k && Math.abs(o.x - CX) < 320 * k);
    const pool = near.length ? near : all;
    if (!pool.length) return;
    const vic = pool[Math.floor(Math.random() * pool.length)];
    run(async (h) => {
      pose("stand"); await h.step(600);
      const dir = vic.x >= CX ? 1 : -1;
      await walk(vic.x - dir * size().w * 0.38, h);
      face(dir); pose("stand"); await h.step(800);
      pose("paw"); await h.step(400); tick(); await h.step(380); tick();
      const el = api.spineEl(vic.c);
      if (el && !el.classList.contains("out") && roomOn()) knock(el, dir);
      pose("look"); await h.step(1800);
      pose("stand"); await h.step(300);
      const back = spot(home) && !api.spineEl(home).classList.contains("out") ? home : ranked()[0];
      if (!back) { curl(); return; }
      await goTo(back, h);
      ON = back;
      curl();
    });
  }

  function knock(el, dir) {
    const c = el.dataset.c, x = api.BY[c]; if (!x) return;
    const r = el.getBoundingClientRect(), m = mat.getBoundingClientRect();
    const fly = el.cloneNode(true);
    fly.querySelectorAll("canvas").forEach((n) => n.remove());
    fly.className = ["bk", "bkn-fly", ...[...el.classList].filter((k) => /^(v\d|read|prog|wr-r|wr-soft)$/.test(k))].join(" ");
    fly.removeAttribute("tabindex"); fly.removeAttribute("data-c"); fly.removeAttribute("aria-label");
    for (const p of ["--pr", "--ps", "--d", "--ly"]) fly.style.removeProperty(p);
    fly.style.left = r.left + "px"; fly.style.top = r.top + "px"; fly.style.transformOrigin = "50% 100%";
    document.body.append(fly);
    el.classList.add("out");
    if (api.shelf.busy) api.shelf.busy(c, true);
    api.shelf.gap(el); MYGAP = el;
    const dx = m.left + m.width / 2 - (r.left + r.width / 2), dy = m.top + m.height * 0.55 - r.bottom;
    const dur = 700 + Math.sqrt(Math.max(0, dy)) * 22;
    const a = fly.animate([
      { transform: "none", easing: "ease-out" },
      { transform: `translate(${-dir * 3}px,-4px) rotate(${-dir * 5}deg)`, offset: 0.14, easing: "ease-in" },
      { transform: `translate(${-dir * 5}px,${(r.height * 0.06).toFixed(1)}px) perspective(600px) rotateX(-38deg)`, offset: 0.32, easing: "cubic-bezier(.5,0,1,.6)" },
      { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) perspective(600px) rotateX(-74deg) rotate(${dir * 84}deg) scale(.9)`, opacity: 1, offset: 0.93 },
      { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) perspective(600px) rotateX(-80deg) rotate(${dir * 90}deg) scale(.88)`, opacity: 0 },
    ], { duration: dur, fill: "forwards" });
    const n = x.p && x.p[0] > 0 ? x.p[0] : 30;
    FALL = { c, x, fly, a, ob: null, t: 0, page: n > 3 ? 2 + Math.floor(Math.random() * (n - 2)) : 1 };
    const F = FALL;
    a.onfinish = safe(() => { fly.remove(); if (FALL === F) land(F); });
    if (canSound()) api.burst({ dur: 0.12, f: 1400, q: 0.8, vol: 0.06 });
  }
  function land(F) {
    const ob = document.createElement("div");
    ob.className = "bkn-ob";
    ob.style.setProperty("--c", (api.COL[F.c] || ["#6e2a26"])[0]);
    ob.style.setProperty("--pp", api.paperOf(F.x).css);
    ob.style.setProperty("--rz", ((Math.random() - 0.5) * 14).toFixed(1) + "deg");
    ob.innerHTML = '<i class="cv"></i><i class="pg l"><b></b></i><i class="pg r"><b></b></i><i class="lf"><b></b></i>';
    ob.addEventListener("click", safe(openFallen));
    desk.append(ob);
    F.ob = ob;
    thud();
    F.t = setTimeout(safe(() => putBack(true)), 50000);
  }
  function openFallen() {
    const F = FALL;
    if (!F || api.READING || api.BUSY || api.SIDE) return;
    clearTimeout(F.t); FALL = null; MYGAP = null;
    if (api.shelf.busy) api.shelf.busy(F.c, false);
    F.ob.remove();
    api.openBook(F.x, { page: F.page });
  }
  function putBack(anim) {
    const F = FALL; if (!F) return;
    FALL = null; clearTimeout(F.t);
    if (F.fly.isConnected) { try { F.a.cancel(); } catch (e) { /* done */ } F.fly.remove(); }
    if (F.ob) {
      const ob = F.ob;
      if (anim) { ob.classList.add("bye"); setTimeout(() => ob.remove(), 420); } else ob.remove();
    }
    if (api.shelf.busy) api.shelf.busy(F.c, false);
    const el = api.spineEl(F.c);
    if (el && !(api.READING && api.READING.c === F.c)) {
      el.classList.remove("out");
      if (anim) { el.classList.add("home"); setTimeout(() => el.classList.remove("home"), 650); }
    }
    const g = MYGAP; MYGAP = null;
    if (g && !api.READING && !document.querySelector("body > .ghost") && !caseEl.querySelector(".bk.out")) api.shelf.ungap();
  }

  // ---------- the rest of the house ----------
  api.on("layout", () => {
    if (FALL) {
      const el = api.spineEl(FALL.c);
      if (el) { el.classList.add("out"); if (!api.READING) { api.shelf.gap(el); MYGAP = el; } }
    }
    settle();
  });
  api.ready(settle);
  api.on("open", ({ x }) => {
    if (FALL) {
      if (x && x.c === FALL.c) { const F = FALL; FALL = null; MYGAP = null; clearTimeout(F.t); if (F.ob) F.ob.remove(); if (api.shelf.busy) api.shelf.busy(F.c, false); }
      else putBack(false);
    }
    hide();
  });
  api.on("closed", () => settle());
  api.on("side", ({ on }) => { if (on) hide(); else setTimeout(() => { if (!api.SIDE) settle(); }, 760); });
}
