// An hourglass and a candle, on the desk and next to the open book (same glass, same candle).
// Tap the hourglass to turn it: 25 minutes of sand, a soft glass chime when it has run out.
// Tap the candle to light it (it burns down over an hour), tap it again to blow it out. A fast hand going past
// makes the flame lean away. While it burns, the reading table gets a faint warm flicker.
export default function init(api) {
  try { setup(api); } catch (e) { console.error("timer", e); }
}

function setup(api) {
  const { clamp } = api;
  const HG = 25 * 60000, CD = 60 * 60000, KEY = "timer.state";
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const S = (() => {
    const v = api.keep(KEY, null) || {};
    const hg = v.hg && typeof v.hg === "object" ? v.hg : {}, cd = v.cd && typeof v.cd === "object" ? v.cd : {};
    return { hg: { t0: num(hg.t0) || null }, cd: { lit: num(cd.lit), burned: clamp(num(cd.burned), 0, CD) } };
  })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* full */ } };

  const topSand = (now) => (S.hg.t0 ? clamp(1 - (now - S.hg.t0) / HG, 0, 1) : 0);
  const running = (now) => topSand(now) > 0;
  const burnt = (now) => clamp((S.cd.burned + (S.cd.lit ? now - S.cd.lit : 0)) / CD, 0, 1);
  const lit = () => !!S.cd.lit;

  // ---------- sounds ----------
  const knock = () => { api.burst({ dur: 0.07, type: "lowpass", f: 380, vol: 0.25 }); api.burst({ dur: 0.7, f: 5200, q: 0.4, vol: 0.025, at: 0.1 }); };
  const chime = () => { api.tone(2637, 2630, 1.8, 0.05, "sine", 0, 0); api.tone(3951, 3940, 1.3, 0.022, "sine", 0, 0.01); api.tone(1318, 1316, 2.2, 0.03, "sine", 0, 0.02); };
  const strikeMatch = () => { api.burst({ dur: 0.13, type: "highpass", f: 2800, vol: 0.2, crackle: true }); api.burst({ dur: 0.5, f: 850, q: 0.6, vol: 0.1, at: 0.1 }); };
  const blow = () => { api.burst({ dur: 0.38, type: "lowpass", f: 650, vol: 0.16 }); api.burst({ dur: 0.22, f: 320, q: 0.7, vol: 0.08, at: 0.06 }); };
  const setDown = () => api.burst({ dur: 0.06, type: "lowpass", f: 500, vol: 0.18 });

  // ---------- drawings ----------
  let UID = 0;
  function hourglass() {
    const u = "tm" + UID++, el = document.createElement("div");
    el.className = "tm-hg";
    el.setAttribute("aria-label", "Reloj de arena");
    el.innerHTML = `<svg viewBox="0 0 40 80" aria-hidden="true"><defs>
        <clipPath id="${u}t"><path d="M8.6 9 C8.6 25 18 33.6 19.4 40 H20.6 C22 33.6 31.4 25 31.4 9 Z"/></clipPath>
        <clipPath id="${u}b"><path d="M19.4 40 C18 46.4 8.6 55 8.6 71 H31.4 C31.4 55 22 46.4 20.6 40 Z"/></clipPath>
        <linearGradient id="${u}s" x1="0" x2="1"><stop offset="0" stop-color="#a98450"/><stop offset=".45" stop-color="#e6c992"/><stop offset="1" stop-color="#9b7746"/></linearGradient>
        <linearGradient id="${u}w" x1="0" x2="1"><stop offset="0" stop-color="#3e2614"/><stop offset=".45" stop-color="#8a5a35"/><stop offset="1" stop-color="#3a2312"/></linearGradient>
        <linearGradient id="${u}g" x1="0" x2="1"><stop offset="0" stop-color="rgba(255,255,255,.05)"/><stop offset=".3" stop-color="rgba(255,255,255,.28)"/><stop offset=".55" stop-color="rgba(255,255,255,.04)"/><stop offset="1" stop-color="rgba(255,255,255,.14)"/></linearGradient>
      </defs>
      <rect x="18.4" y="7" width="3.2" height="66" rx="1.5" fill="url(#${u}w)" opacity=".55"/>
      <path d="M8.6 9 C8.6 25 18 33.6 19.4 40 C18 46.4 8.6 55 8.6 71 H31.4 C31.4 55 22 46.4 20.6 40 C22 33.6 31.4 25 31.4 9 Z" fill="rgba(200,220,225,.1)"/>
      <path class="st" clip-path="url(#${u}t)" fill="url(#${u}s)" d=""/>
      <path class="sb" clip-path="url(#${u}b)" fill="url(#${u}s)" d=""/>
      <path class="fall" d="M20 40.5 V70" stroke="#e0c28a" stroke-width=".9" stroke-dasharray="1 1.3" fill="none"/>
      <path d="M8.6 9 C8.6 25 18 33.6 19.4 40 C18 46.4 8.6 55 8.6 71 H31.4 C31.4 55 22 46.4 20.6 40 C22 33.6 31.4 25 31.4 9 Z" fill="url(#${u}g)" stroke="rgba(235,245,248,.45)" stroke-width=".6"/>
      <rect x="3.4" y="7" width="3.2" height="66" rx="1.5" fill="url(#${u}w)"/><rect x="33.4" y="7" width="3.2" height="66" rx="1.5" fill="url(#${u}w)"/>
      <rect x="1" y="2" width="38" height="6.5" rx="2.4" fill="url(#${u}w)"/><rect x="1" y="71.5" width="38" height="6.5" rx="2.4" fill="url(#${u}w)"/>
      <rect x="2" y="2.6" width="36" height="1.2" rx=".6" fill="rgba(255,225,180,.25)"/><rect x="2" y="72.1" width="36" height="1.2" rx=".6" fill="rgba(255,225,180,.25)"/>
    </svg>`;
    const svg = el.firstElementChild, st = svg.querySelector(".st"), sb = svg.querySelector(".sb"), fall = svg.querySelector(".fall");
    return {
      el, kind: "hg",
      draw(now) {
        const ft = topSand(now), fb = 1 - ft, run = ft > 0;
        const yT = 40 - 30 * Math.pow(ft, 0.62), dip = run ? 2.6 : 0.4;
        st.setAttribute("d", ft > 0.003 ? `M0 ${yT.toFixed(2)} Q20 ${(yT + dip * 2).toFixed(2)} 40 ${yT.toFixed(2)} V41 H0 Z` : "");
        const hb = 29 * Math.pow(fb, 0.78), side = 72 - hb * 0.78, peak = 72 - hb - (run ? 2.4 : 1.2);
        sb.setAttribute("d", fb > 0.003 ? `M0 72 V${side.toFixed(2)} Q20 ${(2 * peak - side).toFixed(2)} 40 ${side.toFixed(2)} V72 Z` : "");
        fall.setAttribute("d", `M20 40.5 V${Math.max(41, peak + 0.6).toFixed(2)}`);
        el.classList.toggle("run", run);
      },
    };
  }
  function candle() {
    const u = "tm" + UID++, el = document.createElement("div");
    el.className = "tm-cd";
    el.setAttribute("aria-label", "Vela");
    el.innerHTML = `<svg viewBox="0 0 30 80" aria-hidden="true"><defs>
        <linearGradient id="${u}x" x1="0" x2="1"><stop offset="0" stop-color="#cdbf9c"/><stop offset=".4" stop-color="#f6eed8"/><stop offset="1" stop-color="#b9aa86"/></linearGradient>
        <linearGradient id="${u}m" x1="0" x2="1"><stop offset="0" stop-color="#6d5426"/><stop offset=".5" stop-color="#e6c87e"/><stop offset="1" stop-color="#6d5426"/></linearGradient>
        <radialGradient id="${u}f" cx=".5" cy=".72" r=".6"><stop offset="0" stop-color="#fffbe8"/><stop offset=".35" stop-color="#ffe08a"/><stop offset=".7" stop-color="#ff9a2e" stop-opacity=".85"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
        <radialGradient id="${u}h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(255,190,100,.45)"/><stop offset="1" stop-color="rgba(255,190,100,0)"/></radialGradient>
      </defs>
      <ellipse cx="15" cy="74.5" rx="14" ry="4.2" fill="url(#${u}m)"/>
      <ellipse cx="15" cy="73.3" rx="10.5" ry="2.6" fill="#8a6a2e"/>
      <path d="M26 74 Q31 72 29.5 68.5 Q28.5 66.5 26.5 68" stroke="url(#${u}m)" stroke-width="1.6" fill="none"/>
      <rect class="wax" x="9.5" y="20" width="11" height="52" rx="1.2" fill="url(#${u}x)"/>
      <path class="drip" d="" fill="#efe5cb"/>
      <g class="top"><ellipse cx="15" cy="0" rx="5.5" ry="1.2" fill="#e2d6b8"/>
        <path class="wick" d="M15 0 Q15.4 -2 14.6 -3.6" stroke="#2a211a" stroke-width=".9" fill="none" stroke-linecap="round"/>
        <g class="flame"><circle class="halo" cx="0" cy="-8" r="13" fill="url(#${u}h)"/>
          <g class="fl"><path d="M0 -15.5 C2.6 -11 3.4 -8 3 -5.6 C2.6 -3.2 1.4 -2.2 0 -2.2 C-1.4 -2.2 -2.6 -3.2 -3 -5.6 C-3.4 -8 -2.6 -11 0 -15.5 Z" fill="url(#${u}f)"/>
            <ellipse cx="0" cy="-3.4" rx="1.3" ry="1.6" fill="rgba(80,120,255,.45)"/></g></g>
        <path class="smoke" d="M15 -4 C13 -9 17 -12 15 -17 C13 -22 17 -25 15.5 -30" stroke="rgba(200,200,200,.7)" stroke-width="1.1" fill="none" stroke-linecap="round" opacity="0"/>
      </g>
    </svg>`;
    const svg = el.firstElementChild, wax = svg.querySelector(".wax"), top = svg.querySelector(".top"), flame = svg.querySelector(".flame");
    const drip = svg.querySelector(".drip"), smoke = svg.querySelector(".smoke");
    const o = {
      el, kind: "cd", flame, lean: 0, top: 20,
      draw(now) {
        const fb = burnt(now), L = 3 + 49 * (1 - fb), y = 72 - L;
        o.top = y;
        wax.setAttribute("y", y.toFixed(2)); wax.setAttribute("height", L.toFixed(2));
        top.setAttribute("transform", `translate(0 ${y.toFixed(2)})`);
        flame.setAttribute("transform", `translate(15 ${(-2.6).toFixed(1)}) rotate(${o.lean.toFixed(1)})`);
        const dl = Math.min(L - 1, 3 + fb * 14);
        drip.setAttribute("d", fb > 0.02 ? `M9.5 ${y + 0.5} Q8.6 ${y + dl * 0.6} 9.3 ${y + dl} Q10.4 ${y + dl + 1} 10.6 ${y + dl * 0.5} Z M20.5 ${y + 0.5} Q21.3 ${y + dl * 0.35} 20.6 ${y + dl * 0.55} Q19.7 ${y + dl * 0.4} 19.6 ${y + 0.5} Z` : "");
        el.classList.toggle("lit", lit());
        el.classList.toggle("out", fb >= 1);
      },
      puff() { smoke.animate([{ opacity: 0, transform: "none" }, { opacity: 0.75, offset: 0.15 }, { opacity: 0, transform: "translate(1px, -12px) scale(1.25)" }], { duration: 2000, easing: "ease-out" }); },
    };
    return o;
  }

  // ---------- where they stand ----------
  const deskHG = hourglass(), deskCD = candle(), trayHG = hourglass(), trayCD = candle();
  const sl = api.slot("desk-l"), sr = api.slot("desk-r");
  const holder = (o, s) => { const d = document.createElement("div"); d.className = "tm-desk"; d.append(o.el); if (s) s.append(d); };
  holder(deskCD, sl); holder(deskHG, sr);
  api.tray.add(trayHG.el, 60);
  api.tray.add(trayCD.el, 61);
  const ALL = [deskHG, deskCD, trayHG, trayCD];
  const warm = document.createElement("div");
  warm.className = "tm-warm";
  const surface = api.rooms.reader.querySelector(".surface");
  if (surface) surface.after(warm); else api.rooms.reader.prepend(warm);

  // ---------- only what is on screen moves ----------
  const shown = () => document.visibilityState === "visible";
  const deskOn = () => shown() && !api.READING && !api.SIDE;
  const trayOn = () => shown() && !!api.READING;
  let tickT = 0;
  function tick() {
    clearTimeout(tickT); tickT = 0;
    const now = Date.now();
    if (S.cd.lit && burnt(now) >= 1) { S.cd.burned = CD; S.cd.lit = 0; save(); }
    const d = deskOn(), t = trayOn();
    if (d) { deskHG.draw(now); deskCD.draw(now); }
    if (t) { trayHG.draw(now); trayCD.draw(now); }
    deskHG.el.classList.toggle("anim", d); deskCD.el.classList.toggle("anim", d);
    trayHG.el.classList.toggle("anim", t); trayCD.el.classList.toggle("anim", t);
    warm.classList.toggle("on", t && lit());
    if ((d || t) && (running(now) || lit())) tickT = setTimeout(tick, 1000);
  }
  function placeWarm() {
    if (!api.READING) return;
    const r = trayCD.el.getBoundingClientRect();
    if (!r.width) return;
    warm.style.setProperty("--wx", Math.round(r.left + r.width / 2) + "px");
    warm.style.setProperty("--wy", Math.round(r.top + r.height * 0.3) + "px");
  }
  api.on("open", () => { tick(); setTimeout(placeWarm, 60); });
  api.on("built", () => setTimeout(placeWarm, 60));
  api.on("closed", tick);
  api.on("side", () => setTimeout(tick, 750));
  document.addEventListener("visibilitychange", tick);
  addEventListener("resize", () => { tick(); setTimeout(placeWarm, 300); });

  // ---------- the end of the sand, the end of the wax ----------
  let endHG = 0, endCD = 0;
  function schedule() {
    clearTimeout(endHG); clearTimeout(endCD);
    const now = Date.now();
    if (running(now)) endHG = setTimeout(() => { chime(); tick(); }, topSand(now) * HG + 120);
    if (lit()) endCD = setTimeout(() => { tick(); ALL.forEach((o) => o.kind === "cd" && o.puff()); }, (1 - burnt(now)) * CD + 200);
  }
  schedule();

  // ---------- turning the glass ----------
  let flipping = false;
  const onFlip = [];
  function flip(o) {
    if (flipping) return;
    flipping = true; api.ac(); knock();
    const svg = o.el.firstElementChild;
    const a = svg.animate([{ transform: "none" }, { transform: "translateY(-6%) rotate(90deg)", offset: 0.45 }, { transform: "rotate(180deg)" }],
      { duration: 620, easing: "cubic-bezier(.4,0,.3,1)" });
    a.onfinish = a.oncancel = () => {
      const now = Date.now();
      S.hg.t0 = now - topSand(now) * HG;   // the sand that had fallen is now on top
      save(); schedule(); flipping = false; setDown(); tick(); onFlip.forEach((f) => f());
    };
  }
  // ---------- the candle ----------
  function touchCandle(o) {
    api.ac();
    const now = Date.now();
    if (burnt(now) >= 1) { S.cd = { lit: 0, burned: 0 }; save(); setDown(); schedule(); tick(); return; }   // a fresh candle
    if (lit()) {
      S.cd.burned = clamp(S.cd.burned + (now - S.cd.lit), 0, CD); S.cd.lit = 0;
      blow(); ALL.forEach((x) => x.kind === "cd" && x.puff());
    } else {
      S.cd.lit = now; strikeMatch();
      o.el.classList.add("catch"); setTimeout(() => o.el.classList.remove("catch"), 700);
    }
    save(); schedule(); tick();
  }
  for (const o of ALL) {
    o.el.addEventListener("click", (e) => {
      e.stopPropagation();
      try { if (o.kind === "hg") flip(o); else touchCandle(o); } catch (err) { console.error(err); }
    });
  }

  // ---------- the flame leans away from a fast hand ----------
  let lastP = null, raf = 0, vel = 0;
  const visibleCandle = () => (trayOn() ? trayCD : deskOn() ? deskCD : null);
  addEventListener("pointermove", (e) => {
    if (!lit()) { lastP = null; return; }
    const o = visibleCandle(); if (!o) return;
    const t = performance.now();
    if (lastP && t - lastP.t > 0) {
      const sp = Math.hypot(e.clientX - lastP.x, e.clientY - lastP.y) / (t - lastP.t);
      if (sp > 0.5) {
        const r = o.flame.getBoundingClientRect(), fx = r.left + r.width / 2, fy = r.top + r.height / 2;
        const dist = Math.hypot(e.clientX - fx, e.clientY - fy), R = 170;
        if (dist < R) {
          const away = Math.sign(fx - e.clientX) || 1;
          vel += away * Math.min(3, sp) * (1 - dist / R) * 55;
          if (!raf) { o.prev = performance.now(); raf = requestAnimationFrame((n) => leanStep(o, n)); }
        }
      }
    }
    lastP = { x: e.clientX, y: e.clientY, t };
  }, { passive: true });
  function leanStep(o, now) {
    const dt = Math.min(0.033, (now - (o.prev || now)) / 1000); o.prev = now;
    vel += (-90 * o.lean - 9 * vel) * dt;
    o.lean = clamp(o.lean + vel * dt, -38, 38);
    o.flame.setAttribute("transform", `translate(15 -2.6) rotate(${o.lean.toFixed(1)})`);
    if ((Math.abs(o.lean) > 0.3 || Math.abs(vel) > 0.5) && lit() && visibleCandle() === o) { raf = requestAnimationFrame((n) => leanStep(o, n)); return; }
    raf = 0; vel = 0; o.lean = 0;
    o.flame.setAttribute("transform", "translate(15 -2.6) rotate(0)");
  }

  // the real hourglass on the 3D desk (feat/desk3d.js) reads the sand and turns the glass through this
  api.TIMER = { sand: () => topSand(Date.now()), running: () => running(Date.now()), flip: () => flip(deskHG), on: (f) => { onFlip.push(f); } };

  tick();
}
