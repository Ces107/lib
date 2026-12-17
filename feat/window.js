// The window above the bookcase: Puerto de Sagunto as it is right now. Sun and moon are computed on the
// device (position + real moon phase), the weather comes from Open-Meteo (cached 20 min, offline = clear).
// The view faces east-south-east: the Mediterranean, the old blast furnace (Alto Horno nº 2), low roofs,
// a balcony rail. Tap it: the two casements open a little and the outside comes in; tap again to close.
// Test: ?fecha=YYYY-MM-DD  ?hora=HH:MM  ?tiempo=despejado|nubes|lluvia|tormenta|niebla|nieve
export default function init(api) {
  const slot = api.slot("window");
  if (!slot) return;
  try { setup(api, slot); } catch (e) { console.error("window", e); }
}

const LAT = 39.66, LON = -0.23, FACE = 135, FOV = 120, ALTMAX = 46;
const WKEY = "window.wx", WTTL = 20 * 60e3;
const WURL = "https://api.open-meteo.com/v1/forecast?latitude=39.66&longitude=-0.23" +
  "&current=temperature_2m,precipitation,rain,cloud_cover,weather_code,wind_speed_10m,wind_direction_10m,is_day";

// ---------- astronomy (low-precision formulas, good to a fraction of a degree) ----------
const RAD = Math.PI / 180, DAYMS = 864e5, J1970 = 2440588, J2000 = 2451545, OBL = RAD * 23.4397;
const toDays = (d) => d.valueOf() / DAYMS - 0.5 + J1970 - J2000;
const raOf = (l, b) => Math.atan2(Math.sin(l) * Math.cos(OBL) - Math.tan(b) * Math.sin(OBL), Math.cos(l));
const decOf = (l, b) => Math.asin(Math.sin(b) * Math.cos(OBL) + Math.cos(b) * Math.sin(OBL) * Math.sin(l));
function sunCoords(d) {
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  return { dec: decOf(L, 0), ra: raOf(L, 0) };
}
function moonCoords(d) {
  const L = RAD * (218.316 + 13.176396 * d), M = RAD * (134.963 + 13.064993 * d), F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M), b = RAD * 5.128 * Math.sin(F);
  return { ra: raOf(l, b), dec: decOf(l, b), dist: 385001 - 20905 * Math.cos(M) };
}
function horiz(c, d) {
  const phi = RAD * LAT, H = RAD * (280.16 + 360.9856235 * d) + RAD * LON - c.ra;
  let alt = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H)) / RAD;
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi)) / RAD;
  if (alt > -2) alt += 1.02 / Math.tan(RAD * (alt + 10.3 / (alt + 5.11))) / 60;   // refraction
  return { alt, az: (az + 180 + 360) % 360 };
}
function moonPhase(d) {
  const s = sunCoords(d), m = moonCoords(d), sd = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sd * Math.sin(phi), m.dist - sd * Math.cos(phi));
  const ang = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { frac: (1 + Math.cos(inc)) / 2, phase: 0.5 + 0.5 * inc * (ang < 0 ? -1 : 1) / Math.PI };
}

// ---------- colour ----------
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (c, m) => [c[0] * m[0], c[1] * m[1], c[2] * m[2]];
const sc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const css = (c, a = 1) => `rgba(${Math.max(0, Math.min(255, c[0] | 0))},${Math.max(0, Math.min(255, c[1] | 0))},${Math.max(0, Math.min(255, c[2] | 0))},${a})`;
const sstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const SKYTAB = [
  [-90, [3, 5, 12], [5, 8, 18], [8, 12, 24]],
  [-18, [4, 7, 18], [7, 11, 26], [12, 18, 36]],
  [-12, [8, 14, 36], [14, 22, 50], [30, 38, 68]],
  [-8, [16, 28, 66], [32, 46, 90], [74, 72, 108]],
  [-4, [28, 48, 98], [62, 80, 132], [170, 120, 124]],
  [-1, [44, 74, 128], [104, 124, 164], [236, 146, 96]],
  [2, [58, 98, 158], [128, 156, 196], [248, 182, 116]],
  [6, [68, 118, 184], [140, 176, 214], [236, 208, 170]],
  [12, [62, 122, 194], [124, 172, 220], [196, 216, 232]],
  [30, [48, 110, 190], [108, 160, 216], [178, 208, 232]],
  [90, [40, 100, 182], [100, 152, 212], [168, 202, 230]],
];
function skyCols(alt) {
  for (let i = 1; i < SKYTAB.length; i++) {
    if (alt <= SKYTAB[i][0]) {
      const a = SKYTAB[i - 1], b = SKYTAB[i], t = (alt - a[0]) / (b[0] - a[0]);
      return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)];
    }
  }
  return SKYTAB[SKYTAB.length - 1].slice(1);
}
const FACADES = [[217, 205, 184], [203, 183, 154], [227, 220, 207], [191, 159, 132], [214, 194, 160], [169, 154, 136], [224, 210, 189], [196, 176, 150]];

// The date the page pretends it is (?fecha, ?hora); time keeps running from there.
function clockOffset(q) {
  const base = new Date(), t = new Date(base);
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(q.get("fecha") || "");
  if (f) t.setFullYear(+f[1], +f[2] - 1, +f[3]);
  const h = /^(\d{1,2}):(\d{2})$/.exec(q.get("hora") || "");
  if (h) t.setHours(+h[1], +h[2], 0, 0);
  const off = t - base;
  return isFinite(off) ? off : 0;
}

function setup(api, slot) {
  const { rnd, hash } = api;
  const Q = new URLSearchParams(location.search);
  const OFF = clockOffset(Q);
  const nowD = () => new Date(Date.now() + OFF);
  const FORCE = (Q.get("tiempo") || "").toLowerCase();

  const cv = document.createElement("canvas");
  cv.className = "win-c";
  cv.setAttribute("aria-hidden", "true");
  slot.classList.add("win");
  slot.append(cv);
  const g = cv.getContext("2d");
  if (!g) return;

  let W = 0, H = 0, DPR = 1, Gm = null, dirty = true;
  let back = null, front = null, frame = null, sashC = [null, null], dropImg = null, frostImg = null;
  let S = null, town = null, stars = [], sprites = [], clouds = [], streaks = [], flakes = [], drops = [[], []];
  let WX = null, wxT = 0, wxBusy = false, lastStatic = 0, lastFrame = 0;
  let visible = !("IntersectionObserver" in window), sideOn = false, raf = 0, timer = 0;
  let openK = 0, openTo = 0, ambT = 0, flash = null, nextFlash = 0, cloudSig = "";

  // ---------- weather ----------
  function readWx() {
    const v = api.keep(WKEY, null);
    if (v && typeof v === "object" && v.c && typeof v.c === "object") return v;
    return null;
  }
  function useWx(c) {
    const n = (x, d = 0) => (Number.isFinite(+x) ? +x : d);
    WX = { cover: Math.max(0, Math.min(1, n(c.cloud_cover) / 100)), code: n(c.weather_code), rain: Math.max(n(c.rain), n(c.precipitation)),
      wind: n(c.wind_speed_10m, 8), dir: n(c.wind_direction_10m, 270), temp: n(c.temperature_2m, 18) };
    dirty = true; cloudSig = "";
  }
  async function fetchWx() {
    if (wxBusy) return;
    wxBusy = true; wxT = Date.now();
    try {
      const r = await fetch(WURL, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      if (!j || !j.current) throw new Error("no current");
      try { localStorage.setItem(WKEY, JSON.stringify({ t: Date.now(), c: j.current })); } catch (e) { /* full */ }
      useWx(j.current);
    } catch (e) {
      if (!WX) WX = { cover: 0, code: 0, rain: 0, wind: 6, dir: 270, temp: 18 };   // offline: clear sky
    } finally { wxBusy = false; wake(); }
  }
  const cached = readWx();
  if (cached && Date.now() - (+cached.t || 0) < WTTL) { useWx(cached.c); wxT = +cached.t; } else fetchWx();

  function weather() {
    const w = Object.assign({ cover: 0, code: 0, rain: 0, wind: 6, dir: 270, temp: 18 }, WX || {});
    const F = { despejado: [0, 0, 0], nubes: [0.6, 3, 0], lluvia: [0.95, 63, 2.5], tormenta: [1, 95, 6], niebla: [0.9, 45, 0], nieve: [0.95, 73, 0] }[FORCE];
    if (F) { w.cover = F[0]; w.code = F[1]; w.rain = F[2]; if (FORCE === "tormenta") w.wind = Math.max(w.wind, 30); }
    const c = w.code;
    w.fog = c === 45 || c === 48;
    w.storm = c >= 95;
    w.snow = (c >= 71 && c <= 77) || c === 85 || c === 86;
    w.wet = !w.snow && (w.rain > 0.05 || (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || w.storm);
    w.drizzle = c >= 51 && c <= 57;
    w.inten = w.wet ? Math.max(w.drizzle ? 0.25 : 0.45, Math.min(1.3, w.rain / 3 + (c === 65 || c === 82 ? 0.5 : 0) + (w.storm ? 0.4 : 0))) : 0;
    if (w.wet || w.snow) w.cover = Math.max(w.cover, 0.85);
    if (w.fog) w.cover = Math.max(w.cover, 0.6);
    api.WEATHER = w;     // the 3D window (props3d.js) puts drops or flakes on its glass
    return w;
  }

  // ---------- calendar bits the window shows (frost in winter, Sant Joan bonfires) ----------
  function cal(d) {
    const md = (d.getMonth() + 1) * 100 + d.getDate();
    const winter = md >= 1221 || md <= 320;
    let frost = 0;
    if (winter) {
      const doy = (d - new Date(d.getFullYear(), 0, 1)) / DAYMS;   // coldest around 15 Jan
      const x = md >= 1221 ? doy - 365 : doy;
      frost = 0.45 + 0.55 * Math.max(0, 1 - Math.abs(x - 15) / 75);
    }
    return { frost, sanjoan: md === 623 || md === 624 };
  }

  // ---------- geometry ----------
  function geom() {
    const m = Math.min(W, H);
    const rx0 = Math.round(W * 0.045), rx1 = W - rx0, ry0 = Math.round(H * 0.025);
    const sd = Math.max(4, Math.round(H * 0.035));            // visible depth of the sill's top
    const sillTop = Math.round(H * 0.885), sillBot = sillTop + Math.max(4, Math.round(H * 0.05));
    const d = Math.max(4, Math.round(m * 0.065));             // reveal depth
    const fx0 = rx0 + d, fx1 = rx1 - d, fy0 = ry0 + d, fy1 = sillTop - sd;
    const f = Math.max(4, Math.round(m * 0.042));
    const vx0 = fx0 + f, vx1 = fx1 - f, vy0 = fy0 + f, vy1 = fy1 - Math.round(f * 1.15);
    const vw = vx1 - vx0, vh = vy1 - vy0;
    const b = Math.max(3, Math.round(f * 0.78)), mu = Math.max(1.5, f * 0.3);
    const rows = vh > 118 ? 3 : 2;
    Gm = { rx0, rx1, ry0, sd, sillTop, sillBot, d, fx0, fx1, fy0, fy1, f, vx0, vx1, vy0, vy1, vw, vh, b, mu, rows,
      sw: vw / 2, sh: vh, yH: Math.round(vh * 0.46) };
    slot.style.setProperty("--wsill", (H - sillTop + sd * 0.45).toFixed(1) + "px");
    slot.style.setProperty("--wx0", rx0 + "px");
  }
  function panes() {
    const { sw, sh, b, mu, rows } = Gm, out = [];
    const ih = (sh - 2 * b - (rows - 1) * mu) / rows;
    for (let i = 0; i < rows; i++) out.push([b, b + i * (ih + mu), sw - 2 * b, ih]);
    return out;
  }
  const mk = (w, h) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * DPR)); c.height = Math.max(1, Math.round(h * DPR));
    const x = c.getContext("2d"); x.scale(DPR, DPR);
    return [c, x];
  };
  function resize() {
    const w = slot.clientWidth, h = slot.clientHeight;
    if (w < 40 || h < 40) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === W && h === H && dpr === DPR && Gm) return true;
    W = w; H = h; DPR = dpr;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    geom();
    const r = rnd(7);
    town = genTown(rnd(1931));   // the year the furnaces of Puerto de Sagunto got going, near enough
    stars = Array.from({ length: Math.round(30 + Gm.vw * Gm.yH / 260) }, () => ({ x: r(), y: Math.pow(r(), 1.25), m: Math.pow(r(), 3) }));
    dropImg = makeDrop(); frostImg = null;
    drops = [[], []]; cloudSig = ""; dirty = true;
    return true;
  }

  // ---------- sky state ----------
  function sky() {
    const d = nowD(), days = toDays(d), w = weather();
    const sun = horiz(sunCoords(days), days), moon = horiz(moonCoords(days), days), mp = moonPhase(days);
    const alt = sun.alt, cover = w.cover;
    let [top, mid, hor] = skyCols(alt);
    // the horizon facing away from the sun at dusk goes pink and violet, not orange
    const front = Math.cos((sun.az - FACE) * RAD);
    const warmK = Math.exp(-Math.pow((alt - 1) / 5, 2));
    hor = mix(hor, mix(mid, [206, 152, 170], 0.55), (1 - front) / 2 * 0.75 * warmK);
    const moonUp = moon.alt > 0 ? mp.frac * sstep(0, 12, moon.alt) : 0;
    const nightK = 1 - sstep(-14, -3, alt);
    top = mix(top, [14, 24, 52], moonUp * nightK * 0.45);
    mid = mix(mid, [26, 40, 74], moonUp * nightK * 0.45);
    const dayG = sstep(-10, 8, alt), gTop = mix([20, 22, 28], [150, 158, 170], dayG), gHor = mix([30, 32, 38], [192, 196, 202], dayG);
    top = mix(top, gTop, cover * 0.82); mid = mix(mid, mix(gTop, gHor, 0.5), cover * 0.8); hor = mix(hor, gHor, cover * 0.7);
    const dark = (w.wet ? 1 - 0.22 * Math.min(1, w.inten) : 1) * (w.storm ? 0.72 : 1);
    top = sc(top, dark); mid = sc(mid, dark); hor = sc(hor, dark);
    let L = sstep(-9, 10, alt) * (1 - 0.4 * cover) * dark;
    const warm = alt > -3 ? warmK * (1 - cover * 0.8) * Math.max(0.35, (1 + front) / 2) : 0;
    let amb = mix([0.13 + moonUp * 0.05, 0.15 + moonUp * 0.06, 0.24 + moonUp * 0.08], [1, 1, 1], L);
    amb = mul(amb, mix([1, 1, 1], [1.12, 0.84, 0.6], warm * 0.75));
    const starA = (1 - sstep(-14, -6, alt)) * (1 - cover) * (1 - moonUp * 0.45);
    const c = cal(d);
    return { d, sun, moon, mp, top, mid, hor, L, amb, warm, cover, starA, w, moonUp, nightK, front, cal: c,
      sunVis: (1 - sstep(0.55, 0.92, cover)) * (w.fog ? 0.25 : 1) };
  }
  const azX = (az) => { const d = ((az - FACE + 540) % 360) - 180; return Gm.vw / 2 + d * (Gm.vw / FOV); };
  const altY = (alt) => Gm.yH - (alt / ALTMAX) * Gm.yH;

  // ---------- town, port and furnace (fixed shapes, lit afresh each time) ----------
  function genTown(r) {
    const far = [], near = [];
    let x = -0.03;
    while (x < 1.03) {
      const w = 0.045 + r() * 0.07;
      far.push({ x, w, top: x < 0.36 ? 0.668 + r() * 0.025 : 0.62 + r() * 0.045, col: (r() * FACADES.length) | 0,
        tank: r() < 0.3, ant: r() < 0.45, pitched: r() < 0.18, seed: r() });
      x += w;
    }
    x = -0.04;
    let laundry = false;
    while (x < 1.04) {
      const w = 0.085 + r() * 0.11;
      const b = { x, w, top: (x < 0.34 ? 0.755 : 0.715) + r() * 0.065, col: (r() * FACADES.length) | 0,
        tank: r() < 0.35, ant: r() < 0.5, pitched: r() < 0.12, seed: r(), dish: r() < 0.3, laundry: false };
      if (!laundry && x > 0.12 && !b.pitched && r() < 0.5) { b.laundry = laundry = true; }
      near.push(b);
      x += w + (r() < 0.18 ? 0.015 : 0);
    }
    return { far, near };
  }

  function lit(c, k, haze) { return mix(mul(c, sc(S.amb, k)), S.hor, haze); }
  function facadeK() {
    const up = sstep(-2, 6, S.sun.alt);
    const k = 0.55 + 0.45 * Math.max(0, -Math.cos((S.sun.az - FACE) * RAD)) * up;
    return k + (0.8 - k) * S.cover;
  }

  function drawBuildings(x, list, vw, vh, haze, near) {
    const fk = facadeK(), night = 1 - S.L;
    for (const b of list) {
      const bx = b.x * vw, bw = b.w * vw + 0.6, by = b.top * vh, rr = rnd(hash("b" + b.seed));
      const base = FACADES[b.col];
      x.fillStyle = css(lit(base, fk, haze)); x.fillRect(bx, by, bw, vh - by + 1);
      // parapet: a thin lighter coping and its shadow
      const ph = Math.max(1, vh * (near ? 0.008 : 0.005));
      x.fillStyle = css(lit(mix(base, [240, 236, 226], 0.4), fk * 1.05, haze)); x.fillRect(bx - 0.5, by - ph, bw + 1, ph);
      x.fillStyle = css(lit(sc(base, 0.6), fk, haze), 0.6); x.fillRect(bx, by, bw, Math.max(0.6, ph * 0.7));
      if (b.pitched) {
        const rh = vh * (near ? 0.03 : 0.02);
        x.fillStyle = css(lit([150, 74, 50], fk, haze));
        x.beginPath(); x.moveTo(bx - 1, by); x.lineTo(bx + bw * 0.2, by - rh); x.lineTo(bx + bw * 0.8, by - rh); x.lineTo(bx + bw + 1, by); x.fill();
        x.strokeStyle = css(lit([96, 44, 30], fk, haze), 0.6); x.lineWidth = 0.5;
        for (let yy = by - rh + 1.5; yy < by; yy += 1.6) { x.beginPath(); x.moveTo(bx, yy); x.lineTo(bx + bw, yy); x.stroke(); }
      }
      // windows
      const wy0 = by + vh * 0.022, ww = Math.max(1.2, vw * (near ? 0.013 : 0.008)), wh = Math.max(1.4, vh * (near ? 0.03 : 0.018));
      const gx = Math.max(ww * 2.2, vw * (near ? 0.034 : 0.022)), gy = wh * 2.1;
      for (let yy = wy0; yy < vh; yy += gy) {
        for (let xx = bx + gx * 0.45; xx < bx + bw - ww; xx += gx) {
          const q = rr();
          if (night > 0.55 && q < 0.26) {
            x.fillStyle = q < 0.04 ? "rgba(150,175,255,.75)" : `rgba(255,${190 + ((q * 400) % 30) | 0},110,${0.65 + q})`;
          } else if (q > 0.78) x.fillStyle = css(lit([70, 104, 82], fk * 0.9, haze));   // green persiana down
          else x.fillStyle = css(lit([42, 44, 48], 1, haze * 0.8), 0.85);
          x.fillRect(xx, yy, ww, wh);
        }
      }
      // roof things
      x.fillStyle = css(lit([186, 186, 180], fk, haze));
      x.strokeStyle = css(lit([40, 40, 40], 1, haze), 0.9);
      x.lineWidth = Math.max(0.5, vw * 0.0016);
      if (b.tank && !b.pitched) {
        const tw = Math.max(2, vw * (near ? 0.016 : 0.01)), th = tw * 0.8, tx = bx + bw * (0.25 + 0.4 * b.seed);
        x.fillRect(tx, by - ph - th, tw, th);
        x.beginPath(); x.ellipse(tx + tw / 2, by - ph - th, tw / 2, th * 0.18, 0, 0, Math.PI * 2); x.fill();
      }
      if (b.ant) {
        const ax = bx + bw * (0.6 + 0.3 * b.seed), ah = vh * (near ? 0.06 : 0.04);
        x.beginPath(); x.moveTo(ax, by - ph); x.lineTo(ax, by - ah);
        for (let k = 0; k < 3; k++) { const yy = by - ah + k * ah * 0.16, s = ah * (0.22 - k * 0.04); x.moveTo(ax - s, yy); x.lineTo(ax + s, yy); }
        x.stroke();
      }
      if (b.dish) {
        const dx = bx + bw * 0.2, dr = Math.max(1.2, vw * 0.007);
        x.fillStyle = css(lit([214, 214, 210], fk, haze));
        x.beginPath(); x.ellipse(dx, by - ph - dr, dr * 0.55, dr, -0.3, 0, Math.PI * 2); x.fill();
      }
      if (b.laundry) {
        const lx0 = bx + bw * 0.12, lx1 = bx + bw * 0.88, ly = by - ph - vh * 0.035;
        x.beginPath(); x.moveTo(lx0, by - ph); x.lineTo(lx0, ly); x.moveTo(lx1, by - ph); x.lineTo(lx1, ly);
        x.moveTo(lx0, ly); x.quadraticCurveTo((lx0 + lx1) / 2, ly + vh * 0.006, lx1, ly); x.stroke();
        const cols = [[236, 232, 222], [70, 96, 150], [178, 58, 50], [236, 232, 222], [214, 180, 80]];
        const sway = Math.min(0.5, (S.w.wind || 0) / 60);
        for (let k = 0; k < 5; k++) {
          const cx = lx0 + (lx1 - lx0) * (0.12 + k * 0.19), cw = (lx1 - lx0) * 0.12, ch = vh * (0.018 + (k % 2) * 0.008);
          x.fillStyle = css(lit(cols[k], fk, haze));
          x.save(); x.translate(cx, ly + vh * 0.004); x.transform(1, 0, sway, 1, 0, 0); x.fillRect(-cw / 2, 0, cw, ch); x.restore();
        }
      }
      // sodium streetlight wash from below and a shadow between buildings
      if (near) {
        const gr = x.createLinearGradient(0, vh, 0, by);
        gr.addColorStop(0, `rgba(255,150,70,${0.2 * night})`); gr.addColorStop(1, "rgba(255,150,70,0)");
        x.fillStyle = gr; x.fillRect(bx, by, bw, vh - by);
        x.fillStyle = "rgba(0,0,0,.12)"; x.fillRect(bx + bw - 1, by, 1, vh - by);
      }
    }
  }

  function drawFurnace(x, vw, vh) {
    const Hf = Math.min(vh * 0.56, vw * 0.42), cx = vw * (vw / vh < 1.5 ? 0.71 : 0.66), by = vh * 0.745;
    const [c, f] = mk(vw, vh);
    const X = (u) => cx + u * Hf, Y = (v) => by - v * Hf;
    const rect = (x0, y0, x1, y1) => f.rect(X(x0), Y(y1), (x1 - x0) * Hf, (y1 - y0) * Hf);
    const lw = Math.max(0.6, Hf * 0.007);
    f.fillStyle = "#000"; f.strokeStyle = "#000"; f.lineCap = "round";
    f.beginPath();
    // cast house
    f.moveTo(X(-0.26), Y(0)); f.lineTo(X(-0.26), Y(0.12)); f.lineTo(X(0.02), Y(0.17)); f.lineTo(X(0.3), Y(0.12)); f.lineTo(X(0.3), Y(0)); f.closePath();
    // furnace shell: hearth, bosh, stack
    f.moveTo(X(-0.085), Y(0.1)); f.lineTo(X(-0.105), Y(0.27)); f.lineTo(X(-0.075), Y(0.67)); f.lineTo(X(0.075), Y(0.67));
    f.lineTo(X(0.105), Y(0.27)); f.lineTo(X(0.085), Y(0.1)); f.closePath();
    // tower legs, platforms, top house
    rect(-0.135, 0, -0.115, 0.72); rect(0.115, 0, 0.135, 0.72);
    rect(-0.17, 0.3, 0.17, 0.315); rect(-0.155, 0.5, 0.155, 0.512); rect(-0.14, 0.66, 0.14, 0.675);
    rect(-0.05, 0.675, 0.05, 0.84); rect(-0.075, 0.8, 0.065, 0.885);
    // dust catcher with its cones and legs
    rect(-0.37, 0.4, -0.25, 0.6);
    f.moveTo(X(-0.37), Y(0.6)); f.lineTo(X(-0.31), Y(0.67)); f.lineTo(X(-0.25), Y(0.6)); f.closePath();
    f.moveTo(X(-0.37), Y(0.4)); f.lineTo(X(-0.31), Y(0.33)); f.lineTo(X(-0.25), Y(0.4)); f.closePath();
    rect(-0.36, 0, -0.35, 0.4); rect(-0.27, 0, -0.26, 0.4);
    // three cowper stoves with domes, and the chimney
    for (const u of [-0.53, -0.69, -0.85]) {
      rect(u - 0.068, 0, u + 0.068, 0.6);
      f.moveTo(X(u + 0.068), Y(0.6)); f.ellipse(X(u), Y(0.6), 0.068 * Hf, 0.06 * Hf, 0, 0, Math.PI, true);
    }
    f.moveTo(X(-1.03), Y(0)); f.lineTo(X(-1.015), Y(0.94)); f.lineTo(X(-0.985), Y(0.94)); f.lineTo(X(-0.97), Y(0)); f.closePath();
    f.fill();
    // pipes: uptakes over the top, the downcomer to the dust catcher, the hot-blast main to the stoves
    f.lineWidth = Math.max(1, Hf * 0.022);
    f.beginPath();
    f.moveTo(X(-0.03), Y(0.86)); f.lineTo(X(-0.03), Y(0.99)); f.quadraticCurveTo(X(-0.04), Y(1.04), X(-0.1), Y(0.99));
    f.lineTo(X(-0.31), Y(0.67));
    f.moveTo(X(0.03), Y(0.86)); f.lineTo(X(0.03), Y(0.97)); f.quadraticCurveTo(X(0.02), Y(1.02), X(-0.04), Y(1.0));
    f.moveTo(X(-0.9), Y(0.44)); f.lineTo(X(-0.12), Y(0.44));
    f.moveTo(X(-0.31), Y(0.33)); f.lineTo(X(-0.31), Y(0.2)); f.lineTo(X(-0.62), Y(0.2));
    f.stroke();
    // skip incline: a lattice girder from the ground up to the throat, with two trestles
    f.lineWidth = lw * 1.3;
    const p0 = [0.62, 0], p1 = [0.05, 0.85], off = 0.032;
    const nx = -(p1[1] - p0[1]), ny = p1[0] - p0[0], nl = Math.hypot(nx, ny), ox = nx / nl * off, oy = ny / nl * off;
    f.beginPath();
    f.moveTo(X(p0[0]), Y(p0[1])); f.lineTo(X(p1[0]), Y(p1[1]));
    f.moveTo(X(p0[0] + ox), Y(p0[1] + oy)); f.lineTo(X(p1[0] + ox), Y(p1[1] + oy));
    f.stroke();
    f.lineWidth = lw * 0.8; f.beginPath();
    for (let i = 0; i < 16; i++) {
      const t0 = i / 16, t1 = (i + 1) / 16;
      const a = [p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0], b = [p0[0] + (p1[0] - p0[0]) * t1 + ox, p0[1] + (p1[1] - p0[1]) * t1 + oy];
      f.moveTo(X(a[0]), Y(a[1])); f.lineTo(X(b[0]), Y(b[1]));
    }
    for (const t of [0.35, 0.65]) { const px = p0[0] + (p1[0] - p0[0]) * t, py = p0[1] + (p1[1] - p0[1]) * t; f.moveTo(X(px), Y(py)); f.lineTo(X(px), Y(0)); f.moveTo(X(px + 0.02), Y(py)); f.lineTo(X(px + 0.05), Y(0)); }
    // tower bracing and platform railings
    for (let k = 0; k < 6; k++) { const y0 = k * 0.12, y1 = y0 + 0.12; f.moveTo(X(-0.125), Y(y0)); f.lineTo(X(0.125), Y(y1)); f.moveTo(X(0.125), Y(y0)); f.lineTo(X(-0.125), Y(y1)); }
    for (const [y, w] of [[0.315, 0.17], [0.512, 0.155], [0.675, 0.14]]) {
      f.moveTo(X(-w), Y(y + 0.035)); f.lineTo(X(w), Y(y + 0.035));
      for (let u = -w; u <= w + 1e-6; u += w / 4) { f.moveTo(X(u), Y(y)); f.lineTo(X(u), Y(y + 0.035)); }
    }
    f.stroke();
    // colour it: rusted iron, rim-lit on the sun side, floodlit from below at night
    f.globalCompositeOperation = "source-in";
    f.fillStyle = css(lit([78, 60, 50], facadeK() * 0.9, 0.22 + (S.w.fog ? 0.45 : 0)));
    f.fillRect(0, 0, vw, vh);
    f.globalCompositeOperation = "source-atop";
    const sx = azX(S.sun.az) > vw / 2 ? 1 : -1, rim = S.L * (1 - S.cover) * 0.22;
    if (rim > 0.01) {
      const gr = f.createLinearGradient(cx - sx * Hf, 0, cx + sx * Hf, 0);
      gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, css(mix([255, 236, 200], [255, 170, 100], S.warm), rim));
      f.fillStyle = gr; f.fillRect(0, 0, vw, vh);
    }
    const night = 1 - S.L;
    if (night > 0.3) {
      for (const u of [-0.7, -0.3, 0.0, 0.35]) {
        const gr = f.createRadialGradient(X(u), by, 0, X(u), by, Hf * 0.55);
        gr.addColorStop(0, `rgba(255,170,90,${0.55 * night})`); gr.addColorStop(1, "rgba(255,170,90,0)");
        f.fillStyle = gr; f.fillRect(0, 0, vw, vh);
      }
    }
    f.globalCompositeOperation = "source-over";
    if (night > 0.4) { f.fillStyle = `rgba(255,60,40,${0.9 * night})`; f.beginPath(); f.arc(X(-1.0), Y(0.95), Math.max(0.9, Hf * 0.012), 0, Math.PI * 2); f.fill(); }
    x.drawImage(c, 0, 0, vw, vh);
  }

  function drawPort(x, vw, vh) {
    const y = vh * 0.555, x0 = vw * 0.78, haze = 0.42, fk = facadeK();
    x.fillStyle = css(lit([150, 144, 132], fk, haze));
    x.fillRect(x0, y, vw - x0, Math.max(1.2, vh * 0.011));
    x.fillStyle = css(lit([96, 92, 86], fk, haze)); x.fillRect(x0, y + Math.max(1.2, vh * 0.011), vw - x0, Math.max(0.8, vh * 0.006));
    // the light at the end of the breakwater
    const lh = vh * 0.035, lwid = Math.max(1.2, vw * 0.006);
    x.fillStyle = css(lit([220, 214, 204], fk, haze)); x.fillRect(x0, y - lh, lwid, lh);
    x.fillStyle = css(lit([170, 50, 40], fk, haze)); x.fillRect(x0, y - lh, lwid, lh * 0.3);
    // container stacks and two quay cranes
    const cols = [[168, 60, 46], [52, 90, 140], [196, 150, 60], [74, 120, 90], [150, 150, 150]];
    for (let i = 0; i < 9; i++) {
      x.fillStyle = css(lit(cols[i % 5], fk, haze + 0.05));
      x.fillRect(vw * (0.85 + i * 0.016), y - vh * (0.012 + (i % 3) * 0.006), vw * 0.015, vh * (0.012 + (i % 3) * 0.006));
    }
    x.strokeStyle = css(lit([120, 70, 50], fk, haze)); x.lineWidth = Math.max(0.6, vw * 0.0022);
    for (const u of [0.885, 0.955]) {
      const cx = vw * u, ch = vh * 0.12, cw = vw * 0.022;
      x.beginPath();
      x.moveTo(cx - cw / 2, y); x.lineTo(cx - cw / 2, y - ch); x.moveTo(cx + cw / 2, y); x.lineTo(cx + cw / 2, y - ch);
      x.moveTo(cx - cw * 1.6, y - ch * 0.82); x.lineTo(cx + cw * 1.2, y - ch * 0.82);
      x.moveTo(cx - cw / 2, y - ch); x.lineTo(cx - cw * 1.6, y - ch * 0.82); x.moveTo(cx + cw / 2, y - ch); x.lineTo(cx + cw * 1.2, y - ch * 0.82);
      x.stroke();
      if (S.L < 0.5) { x.fillStyle = "rgba(255,50,40,.9)"; x.fillRect(cx - 0.6, y - ch - 1.2, 1.3, 1.3); }
    }
    if (S.L < 0.5) { x.fillStyle = "rgba(90,255,140,.9)"; x.beginPath(); x.arc(x0 + lwid / 2, y - lh - 1, Math.max(0.9, vw * 0.003), 0, Math.PI * 2); x.fill(); }
  }

  function drawShip(x, vw, vh) {
    const d = S.d, r = rnd(hash("ship" + d.getFullYear() + d.getMonth() + d.getDate() + (d.getHours() >> 2)));
    if (r() > 0.75) return;
    const sx = vw * (0.06 + 0.5 * r()), len = vw * (0.04 + 0.03 * r()), hh = Math.max(1.2, vh * 0.009), y = Gm.yH;
    x.fillStyle = css(mix(sc(S.hor, 0.45), [30, 32, 38], 0.3), 0.85);
    x.fillRect(sx, y - hh, len, hh);
    x.fillRect(sx + len * 0.78, y - hh * 2.4, len * 0.16, hh * 1.5);
    x.fillRect(sx + len * 0.1, y - hh * 1.7, len * 0.6, hh * 0.8);
    if (S.L < 0.5) { x.fillStyle = "rgba(255,240,200,.9)"; x.fillRect(sx + len * 0.85, y - hh * 2.6, 1, 1); x.fillRect(sx + len * 0.05, y - hh * 1.3, 1, 1); }
  }

  // ---------- caches ----------
  function rebuild() {
    S = sky();
    const { vw, vh, yH } = Gm, w = S.w;
    // back: sky, glow, stars, moon, sun
    const [bc, b] = mk(vw, vh);
    let gr = b.createLinearGradient(0, 0, 0, yH);
    gr.addColorStop(0, css(S.top)); gr.addColorStop(0.58, css(S.mid)); gr.addColorStop(1, css(S.hor));
    b.fillStyle = gr; b.fillRect(0, 0, vw, yH + 2);
    const alt = S.sun.alt;
    if (alt > -12 && alt < 22) {
      const gx = Math.max(-vw * 0.4, Math.min(vw * 1.4, azX(S.sun.az))), a = 0.55 * Math.exp(-Math.pow(alt / 7, 2)) * (1 - S.cover * 0.75) * Math.max(0, S.front + 0.2);
      if (a > 0.01) {
        const rg = b.createRadialGradient(gx, yH, 0, gx, yH, vw * 0.9);
        rg.addColorStop(0, css([255, 170, 96], a)); rg.addColorStop(0.45, css([255, 150, 110], a * 0.35)); rg.addColorStop(1, "rgba(255,150,110,0)");
        b.fillStyle = rg; b.fillRect(0, 0, vw, yH + 2);
      }
      if (S.front < 0 && alt > -6 && alt < 3) {   // belt of Venus over the sea at dusk, the earth's shadow under it
        const k = Math.exp(-Math.pow((alt + 1.5) / 2.5, 2)) * (1 - S.cover) * -S.front;
        const lg = b.createLinearGradient(0, yH * 0.55, 0, yH);
        lg.addColorStop(0, "rgba(220,150,170,0)"); lg.addColorStop(0.55, `rgba(222,156,172,${0.35 * k})`);
        lg.addColorStop(0.8, `rgba(80,86,128,${0.3 * k})`); lg.addColorStop(1, `rgba(60,70,112,${0.35 * k})`);
        b.fillStyle = lg; b.fillRect(0, yH * 0.55, vw, yH * 0.45 + 2);
      }
    }
    const night = 1 - S.L;
    if (night > 0.3) {   // the town's own glow on low cloud and haze
      const lg = b.createLinearGradient(0, yH * 0.6, 0, yH);
      lg.addColorStop(0, "rgba(255,150,80,0)"); lg.addColorStop(1, `rgba(255,150,80,${(0.08 + 0.12 * S.cover) * night})`);
      b.fillStyle = lg; b.fillRect(0, yH * 0.6, vw, yH * 0.4 + 2);
    }
    if (S.starA > 0.02) {
      const tw = rnd((Date.now() / 15000) | 0);
      for (const s of stars) {
        const a = S.starA * (0.25 + 0.75 * s.m) * (0.75 + 0.25 * tw());
        const y = s.y * yH * 0.95;
        if (a < 0.03 || y > yH * (0.97 - 0.1 * (1 - s.m))) continue;
        b.fillStyle = `rgba(${s.m > 0.6 ? "255,244,220" : "220,230,255"},${a.toFixed(3)})`;
        const rr = 0.28 + s.m * 0.62;
        b.beginPath(); b.arc(s.x * vw, y, rr, 0, Math.PI * 2); b.fill();
      }
    }
    const rs = Math.max(2.4, vw * 0.017);
    if (S.moon.alt > -1) drawMoon(b, azX(S.moon.az), altY(S.moon.alt), rs * 0.95);
    if (alt > -1.5 && S.sunVis > 0.02) drawSun(b, azX(S.sun.az), altY(alt), rs);
    if (w.fog) { b.fillStyle = css(mix(S.hor, [190, 192, 196], 0.4 * S.L), 0.55); b.fillRect(0, 0, vw, yH + 2); }
    back = bc;

    // front: sea, beach, port, town, furnace, rail
    const [fc, f] = mk(vw, vh);
    const seaBot = vh * 0.63;
    const deep = mix([6, 10, 18], [28, 74, 108], S.L), near = mix([4, 7, 12], [22, 58, 86], S.L);
    gr = f.createLinearGradient(0, yH, 0, seaBot);
    gr.addColorStop(0, css(mix(S.hor, deep, 0.45))); gr.addColorStop(0.25, css(mix(S.hor, deep, 0.75))); gr.addColorStop(1, css(near));
    f.fillStyle = gr; f.fillRect(0, yH, vw, seaBot - yH + 1);
    f.fillStyle = css(mix(S.hor, [255, 255, 255], 0.25), 0.5); f.fillRect(0, yH, vw, Math.max(0.6, vh * 0.004));
    // ripples, then the sun's or moon's path on the water
    const rr = rnd(hash("sea" + ((Date.now() / 15000) | 0)));
    for (let i = 0; i < 46; i++) {
      const t = Math.pow(rr(), 1.6), y = yH + 2 + t * (seaBot - yH - 2), l = 2 + t * vw * 0.05;
      f.fillStyle = rr() < 0.5 ? css(S.hor, 0.08 + 0.06 * S.L) : "rgba(0,0,0,.12)";
      f.fillRect(rr() * vw, y, l, Math.max(0.5, t * 1.2));
    }
    const glint = (gx, k, col) => {
      if (gx < -20 || gx > vw + 20 || k < 0.02) return;
      for (let i = 0; i < 70; i++) {
        const t = Math.pow(rr(), 1.3), y = yH + 1 + t * (seaBot - yH - 1);
        const spread = (2 + t * vw * 0.06) * (rr() + rr() - 1), l = 0.8 + t * 4 * rr();
        f.fillStyle = css(col, k * (0.35 + 0.65 * rr()) * (1 - Math.abs(spread) / (4 + t * vw * 0.07)));
        f.fillRect(gx + spread, y, l, Math.max(0.5, 0.5 + t));
      }
    };
    if (alt > -0.5 && alt < 45) glint(azX(S.sun.az), S.sunVis * (1 - alt / 50), mix([255, 250, 230], [255, 176, 90], S.warm));
    if (S.moon.alt > 0 && S.L < 0.4) glint(azX(S.moon.az), S.mp.frac * (1 - S.cover) * 0.8, [236, 236, 220]);
    drawShip(f, vw, vh);
    drawPort(f, vw, vh);
    // beach: foam, wet sand, dry sand
    const by0 = seaBot - 0.5, by1 = vh * 0.665;
    f.fillStyle = css(lit([214, 192, 152], facadeK(), 0.2)); f.fillRect(0, by0, vw, by1 - by0);
    f.fillStyle = css(lit([168, 150, 120], facadeK(), 0.2)); f.fillRect(0, by0, vw, Math.max(1, vh * 0.008));
    f.fillStyle = css(mix([255, 255, 255], S.hor, 0.4), 0.35 + 0.3 * S.L); f.fillRect(0, by0 - 0.5, vw, Math.max(0.6, vh * 0.004));
    if (w.fog) { f.fillStyle = css(mix(S.hor, [190, 192, 196], 0.4 * S.L), 0.6); f.fillRect(0, yH - 2, vw, vh); }
    drawBuildings(f, town.far, vw, vh, 0.28 + (w.fog ? 0.35 : 0), false);
    if (w.fog) { f.fillStyle = css(mix(S.hor, [190, 192, 196], 0.4 * S.L), 0.35); f.fillRect(0, yH - 2, vw, vh); }
    drawFurnace(f, vw, vh);
    if (w.fog) { f.fillStyle = css(mix(S.hor, [190, 192, 196], 0.4 * S.L), 0.25); f.fillRect(0, 0, vw, vh); }
    drawBuildings(f, town.near, vw, vh, 0.06 + (w.fog ? 0.12 : 0), true);
    if (w.wet) { f.fillStyle = css(S.hor, 0.12 * w.inten); f.fillRect(0, 0, vw, vh); }
    drawBlind(f, vw, vh);
    drawRail(f, vw, vh);
    front = fc;

    frame = drawFrame();
    sashC = [drawSash(0), drawSash(1)];
    makeSprites();
    syncClouds();
    syncPrecip();
    lastStatic = Date.now(); dirty = false;
  }

  function drawSun(x, sx, sy, r) {
    const a = S.sunVis, low = 1 - sstep(0, 14, S.sun.alt);
    const core = mix([255, 252, 238], [255, 150, 70], low * 0.9);
    const gr = x.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * (5 + 6 * S.cover));
    gr.addColorStop(0, css(core, 0.55 * a)); gr.addColorStop(0.3, css(core, 0.16 * a)); gr.addColorStop(1, css(core, 0));
    x.fillStyle = gr; x.beginPath(); x.arc(sx, sy, r * (5 + 6 * S.cover), 0, Math.PI * 2); x.fill();
    x.fillStyle = css(core, Math.min(1, a * 1.1)); x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill();
  }
  function drawMoon(x, mx, my, r) {
    const { frac, phase } = S.mp, day = S.L, vis = (1 - S.cover * 0.85) * (S.w.fog ? 0.3 : 1);
    if (vis < 0.05) return;
    const col = mix([250, 246, 230], [255, 196, 120], 1 - sstep(2, 16, S.moon.alt));
    const halo = x.createRadialGradient(mx, my, r, mx, my, r * 6);
    halo.addColorStop(0, css(col, 0.22 * frac * (1 - day) * vis)); halo.addColorStop(1, css(col, 0));
    x.fillStyle = halo; x.beginPath(); x.arc(mx, my, r * 6, 0, Math.PI * 2); x.fill();
    x.save(); x.translate(mx, my);
    x.globalAlpha = vis * (day > 0.5 ? 0.55 : 1);
    x.fillStyle = css(mix(S.top, [60, 66, 80], 0.5), 0.55 * (1 - day)); x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();   // earthshine
    if (phase > 0.5) x.scale(-1, 1);
    const k = Math.cos(phase * 2 * Math.PI);
    x.beginPath(); x.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    x.ellipse(0, 0, Math.abs(k) * r + 0.01, r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
    x.closePath(); x.fillStyle = css(col); x.fill();
    x.save(); x.clip();
    x.fillStyle = "rgba(120,118,110,.22)";   // the seas
    for (const [u, v, s] of [[-0.25, -0.3, 0.32], [0.2, -0.15, 0.26], [0.05, 0.25, 0.3], [-0.35, 0.2, 0.18]]) { x.beginPath(); x.arc(u * r, v * r, s * r, 0, Math.PI * 2); x.fill(); }
    x.restore(); x.restore();
    x.globalAlpha = 1;
  }

  function drawBlind(x, vw, vh) {   // the roller shutter, pulled down a hand's breadth
    const bh = Math.round(vh * 0.075), fk = 0.55 + 0.45 * S.L;
    const base = lit([200, 190, 164], Math.max(0.5, facadeK()) * 0.95, 0.05);
    x.fillStyle = css(base); x.fillRect(0, 0, vw, bh);
    x.fillStyle = css(sc(base, 0.72));
    const step = Math.max(2.4, vh * 0.016);
    for (let y = step; y < bh; y += step) x.fillRect(0, y, vw, Math.max(0.6, step * 0.22));
    x.fillStyle = css(sc(base, 0.55)); x.fillRect(0, bh - Math.max(1.5, step * 0.6), vw, Math.max(1.5, step * 0.6));
    const gr = x.createLinearGradient(0, bh, 0, bh + vh * 0.04);
    gr.addColorStop(0, `rgba(0,0,0,${0.18 * fk})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr; x.fillRect(0, bh, vw, vh * 0.04);
  }

  function drawRail(x, vw, vh) {   // wrought-iron balcony rail just outside
    const top = vh * 0.8, bot = vh * 0.975, th = Math.max(1.8, vh * 0.017);
    const iron = mix([22, 20, 19], mul([60, 56, 52], S.amb), 0.6);
    const sp = Math.max(6, vw / 19), bw = Math.max(1.1, vw * 0.0042);
    x.fillStyle = css(iron);
    for (let xx = sp * 0.5; xx < vw; xx += sp) {
      x.fillRect(xx - bw / 2, top, bw, bot - top);
      x.beginPath(); x.ellipse(xx, top + (bot - top) * 0.5, bw * 1.5, bw * 2.4, 0, 0, Math.PI * 2); x.fill();
      x.fillRect(xx - bw, top + (bot - top) * 0.12, bw * 2, bw * 0.7);
    }
    x.fillRect(0, top - th, vw, th);
    x.fillRect(0, bot - th * 0.55, vw, th * 0.7);
    x.fillStyle = css(mix(S.hor, [255, 255, 255], 0.2), 0.25 + 0.2 * S.L); x.fillRect(0, top - th, vw, Math.max(0.6, th * 0.3));
  }

  function drawFrame() {
    const G = Gm, [c, x] = mk(W, H);
    const day = S.L, sky = mix(S.hor, [235, 240, 245], 0.4);
    const wall = [27, 32, 29], lamp = [255, 196, 130];
    const plaster = (k, dk) => mix(mix(sc(wall, k), sc(lamp, 0.12 * k), 0.25), sky, day * dk);
    // reveal: left (catches the lamp), right, top
    const quad = (pts, fill) => { x.fillStyle = fill; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) x.lineTo(p[0], p[1]); x.closePath(); x.fill(); };
    let gr = x.createLinearGradient(G.rx0, 0, G.fx0, 0);
    gr.addColorStop(0, css(plaster(1.35, 0.18))); gr.addColorStop(1, css(plaster(1.9, 0.32)));
    quad([[G.rx0, G.ry0], [G.fx0, G.fy0], [G.fx0, G.fy1], [G.rx0, G.sillTop]], gr);
    gr = x.createLinearGradient(G.rx1, 0, G.fx1, 0);
    gr.addColorStop(0, css(plaster(0.9, 0.12))); gr.addColorStop(1, css(plaster(1.25, 0.26)));
    quad([[G.rx1, G.ry0], [G.fx1, G.fy0], [G.fx1, G.fy1], [G.rx1, G.sillTop]], gr);
    gr = x.createLinearGradient(0, G.ry0, 0, G.fy0);
    gr.addColorStop(0, css(plaster(0.7, 0.08))); gr.addColorStop(1, css(plaster(1.1, 0.2)));
    quad([[G.rx0, G.ry0], [G.rx1, G.ry0], [G.fx1, G.fy0], [G.fx0, G.fy0]], gr);
    // fixed frame
    const wood = mix([84, 54, 32], [118, 84, 56], day * 0.4);
    x.fillStyle = css(wood);
    x.beginPath(); x.rect(G.fx0, G.fy0, G.fx1 - G.fx0, G.fy1 - G.fy0); x.rect(G.vx0, G.vy0, G.vw, G.vh); x.fill("evenodd");
    x.save(); x.clip("evenodd"); x.translate(G.fx0, G.fy0); grain(x, G.fx1 - G.fx0, G.fy1 - G.fy0, 40); x.restore();
    x.fillStyle = "rgba(0,0,0,.35)";
    x.fillRect(G.vx0 - 1, G.vy0 - 1, G.vw + 2, 1.2); x.fillRect(G.vx0 - 1, G.vy0, 1.2, G.vh);
    x.fillStyle = "rgba(255,214,160,.16)";
    x.fillRect(G.fx0, G.fy1 - 1.2, G.fx1 - G.fx0, 1.2); x.fillRect(G.vx1, G.vy0, 1, G.vh + 1);
    x.fillStyle = "rgba(255,220,170,.1)"; x.fillRect(G.fx0, G.fy0, G.fx1 - G.fx0, 1);
    // marble sill: top surface, front edge, shadow on the wall
    const sx0 = Math.round(W * 0.012), sx1 = W - sx0;
    // white Macael marble: daylight from the window on its top, lamplight on its front
    const marble = mix([150, 132, 112], [238, 236, 230], 0.3 + day * 0.65);
    gr = x.createLinearGradient(0, G.fy1, 0, G.sillTop);
    gr.addColorStop(0, css(mix(marble, sky, 0.12 * day))); gr.addColorStop(0.3, css(sc(marble, 0.97))); gr.addColorStop(1, css(sc(marble, 0.9)));
    quad([[G.fx0, G.fy1], [G.fx1, G.fy1], [sx1, G.sillTop], [sx0, G.sillTop]], gr);
    gr = x.createLinearGradient(0, G.sillTop, 0, G.sillBot);
    gr.addColorStop(0, css(sc(mix(marble, [255, 214, 160], 0.12), 0.92))); gr.addColorStop(0.35, css(sc(marble, 0.78))); gr.addColorStop(1, css(sc(marble, 0.58)));
    x.fillStyle = gr; x.fillRect(sx0, G.sillTop, sx1 - sx0, G.sillBot - G.sillTop);
    x.save();
    x.beginPath(); x.moveTo(G.fx0, G.fy1); x.lineTo(G.fx1, G.fy1); x.lineTo(sx1, G.sillTop); x.lineTo(sx1, G.sillBot); x.lineTo(sx0, G.sillBot); x.lineTo(sx0, G.sillTop); x.closePath(); x.clip();
    const vr = rnd(33), sw_ = sx1 - sx0;
    for (let i = 0; i < 6; i++) {   // cloudy grey patches
      const px = sx0 + vr() * sw_, py = G.fy1 + vr() * (G.sillBot - G.fy1), pr = sw_ * (0.05 + 0.08 * vr());
      const pg = x.createRadialGradient(px, py, 0, px, py, pr);
      pg.addColorStop(0, css(sc(marble, 0.7), 0.16)); pg.addColorStop(1, css(sc(marble, 0.7), 0));
      x.fillStyle = pg; x.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }
    for (let i = 0; i < 9; i++) {   // veins, a soft one and a fine one inside it
      const y0 = G.fy1 + vr() * (G.sillBot - G.fy1), xa = sx0 - 10 + vr() * sw_, len = sw_ * (0.12 + 0.25 * vr());
      const pts = [xa, y0, xa + len * 0.3, y0 + 3 * (vr() - 0.5), xa + len * 0.6, y0 + 3 * (vr() - 0.5), xa + len, y0 + 4 * (vr() - 0.5)];
      for (const [wd, al] of [[1.6, 0.1], [0.5, 0.35]]) {
        x.strokeStyle = css(sc(marble, 0.55), al); x.lineWidth = wd;
        x.beginPath(); x.moveTo(pts[0], pts[1]); x.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]); x.stroke();
      }
    }
    x.restore();
    x.fillStyle = "rgba(255,255,255,.4)"; x.fillRect(sx0, G.sillTop, sx1 - sx0, 0.9);
    x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(sx0, G.sillBot - 0.8, sx1 - sx0, 0.8);
    x.fillStyle = "rgba(0,0,0,.3)"; x.fillRect(G.fx0, G.fy1, G.fx1 - G.fx0, 1);   // where frame meets sill
    gr = x.createLinearGradient(0, G.sillBot, 0, Math.min(H, G.sillBot + H * 0.08));
    gr.addColorStop(0, "rgba(0,0,0,.5)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr; x.fillRect(sx0 + 2, G.sillBot, sx1 - sx0 - 4, H * 0.08);
    return c;
  }

  function grain(x, w, h, seed) {   // long faint streaks: vertical in the stiles, horizontal in the rails
    const r = rnd(seed), band = Math.max(4, Gm.f * 1.2);
    x.lineWidth = 0.5;
    for (let i = 0; i < 70; i++) {
      const dark = r() < 0.6;
      x.strokeStyle = dark ? `rgba(40,22,10,${(0.12 + 0.18 * r()).toFixed(2)})` : `rgba(255,220,170,${(0.04 + 0.06 * r()).toFixed(2)})`;
      x.beginPath();
      if (i % 2) {
        const xx = r() < 0.5 ? r() * band : w - r() * band, y0 = r() * h, l = h * (0.2 + 0.6 * r());
        x.moveTo(xx, y0); x.bezierCurveTo(xx + 0.8, y0 + l * 0.3, xx - 0.8, y0 + l * 0.6, xx + 0.4 * (r() - 0.5), y0 + l);
      } else {
        const yy = r() * h, x0 = r() * w, l = w * (0.15 + 0.5 * r());
        x.moveTo(x0, yy); x.bezierCurveTo(x0 + l * 0.3, yy + 0.7, x0 + l * 0.6, yy - 0.7, x0 + l, yy + 0.3 * (r() - 0.5));
      }
      x.stroke();
    }
  }

  function makeFrost(sz) {
    const [c, x] = mk(sz, sz), r = rnd(1221);
    const gr = x.createRadialGradient(0, sz, 0, 0, sz, sz);
    gr.addColorStop(0, "rgba(236,244,255,.42)"); gr.addColorStop(0.45, "rgba(236,244,255,.12)"); gr.addColorStop(1, "rgba(236,244,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, sz, sz);
    x.strokeStyle = "rgba(240,248,255,.4)"; x.lineCap = "round";
    const grow = (px, py, a, len, w, depth) => {
      if (depth > 4 || len < 1.2) return;
      x.lineWidth = w; x.beginPath(); x.moveTo(px, py);
      let cx = px, cy = py;
      const n = 4;
      for (let i = 0; i < n; i++) { a += (r() - 0.5) * 0.5; cx += Math.cos(a) * len / n; cy += Math.sin(a) * len / n; x.lineTo(cx, cy); }
      x.stroke();
      const k = 1 + (r() * 2 | 0);
      for (let i = 0; i < k; i++) grow(px + (cx - px) * (0.3 + r() * 0.6), py + (cy - py) * (0.3 + r() * 0.6), a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.5), len * 0.55, w * 0.7, depth + 1);
    };
    for (let i = 0; i < 22; i++) {
      const onBottom = r() < 0.55, t = Math.pow(r(), 1.7) * sz * 0.85;
      const px = onBottom ? t : 0, py = onBottom ? sz : sz - t;
      const a = onBottom ? -Math.PI / 2 + (r() - 0.3) * 0.9 : (r() - 0.7) * 0.9;
      grow(px, py, a, sz * (0.14 + 0.24 * r()) * (1 - t / sz * 0.7), 0.6, 0);
    }
    return c;
  }

  function drawSash(i) {
    const G = Gm, [c, x] = mk(G.sw, G.sh), P = panes(), night = 1 - S.L;
    for (const [px, py, pw, ph] of P) {
      x.save(); x.beginPath(); x.rect(px, py, pw, ph); x.clip();
      x.fillStyle = "rgba(180,198,206,.05)"; x.fillRect(px, py, pw, ph);
      // a soft sheen across the glass, and the lamp-lit room mirrored in it at night
      let gr = x.createLinearGradient(px, py, px + pw, py + ph);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.42, `rgba(255,255,255,${0.035 + 0.03 * S.L})`);
      gr.addColorStop(0.5, "rgba(255,255,255,0)"); gr.addColorStop(0.62, `rgba(255,255,255,${0.02 + 0.02 * S.L})`); gr.addColorStop(0.7, "rgba(255,255,255,0)");
      x.fillStyle = gr; x.fillRect(px, py, pw, ph);
      if (night > 0.2) {
        x.fillStyle = `rgba(60,36,20,${0.16 * night})`; x.fillRect(px, py, pw, ph);
        const lx = i === 1 ? px + pw * 0.2 : px + pw * 0.85;
        gr = x.createRadialGradient(lx, G.sh, 0, lx, G.sh, G.sh * 0.7);
        gr.addColorStop(0, `rgba(255,196,120,${0.2 * night})`); gr.addColorStop(1, "rgba(255,196,120,0)");
        x.fillStyle = gr; x.fillRect(px, py, pw, ph);
      }
      if (S.cal.frost > 0) {
        const sz = Math.min(pw, ph) * 0.62;
        if (!frostImg || Math.abs(frostImg.sz - sz) > 2) { frostImg = makeFrost(sz); frostImg.sz = sz; }
        const k = 0.42 * S.cal.frost * (1 - 0.55 * S.L), low = py + ph > G.sh * 0.7 ? 1 : 0.6;
        x.globalAlpha = k * low;
        x.drawImage(frostImg, px, py + ph - sz, sz, sz);
        x.globalAlpha = k * low * 0.8;
        x.save(); x.translate(px + pw, py + ph); x.scale(-1, 1); x.drawImage(frostImg, 0, -sz * 0.7, sz * 0.7, sz * 0.7); x.restore();
        x.globalAlpha = 1;
      }
      x.restore();
    }
    // the sash: stiles, rails, glazing bars, a putty line, a little light on the lower edges
    const wood = mix([92, 60, 36], [126, 90, 60], S.L * 0.4);
    x.fillStyle = css(wood);
    x.beginPath(); x.rect(0, 0, G.sw, G.sh); for (const p of P) x.rect(p[0], p[1], p[2], p[3]); x.fill("evenodd");
    x.save(); x.clip("evenodd"); grain(x, G.sw, G.sh, 50 + i); x.restore();
    x.strokeStyle = "rgba(0,0,0,.35)"; x.lineWidth = 0.8;
    for (const [px, py, pw, ph] of P) {
      x.strokeRect(px + 0.4, py + 0.4, pw - 0.8, ph - 0.8);
      x.fillStyle = "rgba(255,214,160,.18)"; x.fillRect(px, py + ph, pw, 0.9);
      x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(px, py - 0.9, pw, 0.9);
    }
    x.fillStyle = "rgba(0,0,0,.4)"; x.fillRect(G.sw - 0.8, 0, 0.8, G.sh);
    x.fillStyle = "rgba(255,220,170,.12)"; x.fillRect(0, 0, 0.8, G.sh);
    if (i === 1) {   // brass espagnolette on the meeting stile
      const bx = G.sw - G.b * 0.5, rodW = Math.max(1, G.b * 0.18);
      const brass = mix([120, 92, 40], [214, 178, 100], 0.4 + 0.3 * S.L);
      x.fillStyle = css(brass); x.fillRect(bx - rodW / 2, G.b * 0.3, rodW, G.sh - G.b * 0.6);
      const hy = G.sh * 0.52, hl = Math.max(5, G.sh * 0.1);
      x.fillStyle = css(sc(brass, 0.75)); x.beginPath(); x.ellipse(bx, hy, G.b * 0.42, G.b * 0.42, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = css(brass); x.beginPath(); x.roundRect ? x.roundRect(bx - rodW * 0.9, hy - hl, rodW * 1.8, hl, rodW) : x.rect(bx - rodW * 0.9, hy - hl, rodW * 1.8, hl); x.fill();
      x.fillStyle = "rgba(255,250,220,.5)"; x.fillRect(bx - rodW * 0.4, hy - hl + 1, rodW * 0.4, hl - 2);
    }
    return c;
  }

  function makeDrop() {
    const s = 24, [c, x] = mk(s, s), m = s / 2;
    let gr = x.createRadialGradient(m, m * 0.85, 0, m, m, m);
    gr.addColorStop(0, "rgba(255,255,255,.05)"); gr.addColorStop(0.7, "rgba(200,215,230,.12)"); gr.addColorStop(0.9, "rgba(0,0,0,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr; x.beginPath(); x.arc(m, m, m, 0, Math.PI * 2); x.fill();
    gr = x.createRadialGradient(m, m * 1.45, 0, m, m * 1.45, m * 0.6);
    gr.addColorStop(0, "rgba(255,255,255,.4)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, s, s);
    x.fillStyle = "rgba(255,255,255,.75)"; x.beginPath(); x.arc(m * 0.7, m * 0.62, m * 0.14, 0, Math.PI * 2); x.fill();
    return c;
  }

  // ---------- clouds, rain, snow ----------
  function makeSprites() {
    const { vw } = Gm;
    let lit_ = mix([40, 44, 58], [246, 246, 244], sstep(-8, 6, S.sun.alt));
    lit_ = mix(lit_, [255, 186, 140], S.warm * 0.85);
    if (S.sun.alt < -3 && S.sun.alt > -10) lit_ = mix(lit_, [150, 120, 150], 0.5);
    lit_ = mix(lit_, [70, 74, 86], S.moonUp * S.nightK * 0.4);
    if (S.w.wet || S.w.storm) lit_ = sc(mix(lit_, [150, 150, 150], 0.5), S.w.storm ? 0.7 : 0.85);
    const shade = mix(sc(lit_, 0.62), S.hor, 0.2), night = 1 - S.L;
    const under = mix(shade, [255, 150, 80], 0.18 * night);   // town light on the cloud bellies
    sprites = [];
    for (let k = 0; k < 4; k++) {
      const r = rnd(100 + k), cw = vw * (0.24 + 0.09 * k), ch = cw * 0.46;
      const [c, x] = mk(cw, ch), n = 8 + k * 2;
      const puffs = [];
      for (let j = 0; j < n; j++) {
        const t = j / (n - 1), rad = ch * (0.16 + 0.26 * Math.sin(Math.PI * t)) * (0.8 + 0.4 * r());
        puffs.push([cw * (0.1 + 0.8 * t) + (r() - 0.5) * cw * 0.05, ch * 0.78 - rad * 0.55 - r() * ch * 0.08, rad]);
      }
      for (const [px, py, rad] of puffs) {
        const gr = x.createRadialGradient(px, py + rad * 0.3, 0, px, py + rad * 0.3, rad);
        gr.addColorStop(0, css(under, 0.95)); gr.addColorStop(0.65, css(under, 0.7)); gr.addColorStop(1, css(under, 0));
        x.fillStyle = gr; x.fillRect(px - rad, py - rad, rad * 2, rad * 2.4);
      }
      for (const [px, py, rad] of puffs) {
        const gr = x.createRadialGradient(px - rad * 0.15, py - rad * 0.25, 0, px, py - rad * 0.1, rad * 0.85);
        gr.addColorStop(0, css(lit_, 0.9)); gr.addColorStop(0.6, css(lit_, 0.5)); gr.addColorStop(1, css(lit_, 0));
        x.fillStyle = gr; x.fillRect(px - rad, py - rad * 1.2, rad * 2, rad * 2.2);
      }
      x.globalCompositeOperation = "destination-out";   // flatten the base
      const fg = x.createLinearGradient(0, ch * 0.7, 0, ch);
      fg.addColorStop(0, "rgba(0,0,0,0)"); fg.addColorStop(1, "rgba(0,0,0,1)");
      x.fillStyle = fg; x.fillRect(0, ch * 0.7, cw, ch * 0.3);
      sprites.push({ c, w: cw, h: ch });
    }
  }
  function cloudVx() {
    const w = S.w, toward = (w.dir + 180) % 360, s = Math.sin((toward - FACE) * RAD);
    const v = (0.6 + w.wind * 0.07) * (Gm.vw / 300) * (Math.abs(s) < 0.2 ? (s < 0 ? -0.2 : 0.2) : s);
    return v;
  }
  function syncClouds() {
    const cov = S.cover, sig = Gm.vw + ":" + Math.round(cov * 10);
    if (sig === cloudSig) return;
    cloudSig = sig;
    const r = rnd(hash(sig + (Date.now() / 3.6e6 | 0)));
    const n = cov < 0.06 ? 0 : Math.round(cov * (2 + Gm.vw / 55) + (cov > 0.8 ? 4 : 0));
    clouds = [];
    for (let i = 0; i < n; i++) {
      const s = (r() * 4) | 0, y = Math.pow(r(), 1.1) * Gm.yH * 0.78, k = 0.45 + 0.8 * (1 - y / Gm.yH);
      clouds.push({ s, x: r() * (Gm.vw + sprites[s].w) - sprites[s].w * 0.8, y: y - sprites[s].h * k * 0.4, k, a: 0.7 + 0.3 * r() });
    }
    clouds.sort((a, b) => a.k - b.k);
  }
  function syncPrecip() {
    const w = S.w, { vw, vh } = Gm, area = vw * vh / 40000;
    const nR = w.wet ? Math.round((25 + 90 * Math.min(1, w.inten)) * area) : 0;
    while (streaks.length < nR) streaks.push({ x: Math.random() * vw, y: Math.random() * vh, l: 0.6 + Math.random() * 0.8, z: 0.5 + Math.random() * 0.5 });
    streaks.length = nR;
    const nS = w.snow ? Math.round(70 * area) : 0;
    while (flakes.length < nS) flakes.push({ x: Math.random() * vw, y: Math.random() * vh, z: 0.4 + Math.random() * 0.6, p: Math.random() * 6 });
    flakes.length = nS;
    if (!w.wet) drops = [[], []];
  }

  function step(dt) {
    const { vw, vh } = Gm;
    // window swing
    if (openK !== openTo) {
      const d = openTo - openK, v = dt / 0.75;
      openK = Math.abs(d) <= v ? openTo : openK + Math.sign(d) * v;
    }
    if (!S) return;
    const vx = cloudVx();
    for (const c of clouds) {
      const sp = sprites[c.s], w = sp.w * c.k;
      c.x += vx * c.k * dt;
      if (c.x > vw + 4) c.x = -w - 4; else if (c.x < -w - 4) c.x = vw + 4;
    }
    const w = S.w;
    if (streaks.length) {
      const slant = Math.max(-0.6, Math.min(0.6, vx * 0.08)), fall = vh * 1.6;
      for (const s of streaks) {
        s.y += fall * s.z * dt; s.x += fall * s.z * slant * dt;
        if (s.y > vh) { s.y -= vh + 10; s.x = Math.random() * vw; }
        if (s.x > vw) s.x -= vw; else if (s.x < 0) s.x += vw;
      }
      // drops landing on the glass and now and then running down
      const G = Gm;
      for (let i = 0; i < 2; i++) {
        const list = drops[i], max = Math.round((10 + 30 * Math.min(1, w.inten)) * (G.sw * G.sh / 12000));
        if (list.length < max && Math.random() < dt * (3 + 10 * w.inten)) {
          list.push({ x: G.b + Math.random() * (G.sw - 2 * G.b), y: G.b + Math.random() * (G.sh - 2 * G.b), r: 0.7 + Math.random() * Math.random() * 2.6 * Math.max(0.6, G.vw / 250), v: 0, y0: 0, a: 1 });
        }
        for (let j = list.length - 1; j >= 0; j--) {
          const d = list[j];
          if (!d.v && d.r > 1.7 && Math.random() < dt * 0.06) { d.v = 6 + Math.random() * 18; d.y0 = d.y; }
          if (d.v) { d.y += d.v * dt; d.x += (Math.random() - 0.5) * 0.4; d.v = Math.min(40, d.v + dt * 4); }
          if (d.y > G.sh - G.b) list.splice(j, 1);
        }
        if (list.length > max * 1.3) list.splice(0, list.length - max);
      }
    }
    if (flakes.length) {
      for (const f of flakes) {
        f.y += vh * 0.12 * f.z * dt; f.p += dt * 1.5; f.x += (Math.sin(f.p) * 4 + vx * 0.5) * f.z * dt;
        if (f.y > vh) { f.y = -2; f.x = Math.random() * vw; }
        if (f.x > vw) f.x -= vw; else if (f.x < 0) f.x += vw;
      }
    }
    // lightning
    if (w.storm) {
      const t = performance.now();
      if (!nextFlash) nextFlash = t + 2500 + Math.random() * 6000;
      if (!flash && t > nextFlash) {
        flash = { t0: t, path: boltPath() };
        nextFlash = t + 5000 + Math.random() * 14000;
        if (openK > 0.3) { const k = Math.random(); api.burst({ dur: 2.6 + k, type: "lowpass", f: 140 + 80 * k, q: 0.6, vol: 0.16, at: 0.6 + 2 * k }); api.burst({ dur: 1.2, type: "lowpass", f: 400, q: 0.5, vol: 0.06, crackle: true, at: 0.5 + 2 * k }); }
      }
      if (flash && t - flash.t0 > 420) flash = null;
    } else { flash = null; nextFlash = 0; }
  }
  function boltPath() {
    const { vw, yH } = Gm, pts = [];
    let x = vw * (0.15 + Math.random() * 0.7), y = Gm.vh * 0.08;
    pts.push([x, y]);
    while (y < yH) { y += yH * (0.06 + Math.random() * 0.08); x += (Math.random() - 0.5) * vw * 0.06; pts.push([x, Math.min(y, yH)]); }
    return pts;
  }
  function flashLevel(t) {
    if (!flash) return 0;
    const e = t - flash.t0;
    return e < 70 ? 1 : e < 140 ? 0.25 : e < 220 ? 0.8 : Math.max(0, 1 - (e - 220) / 200) * 0.5;
  }

  function fires(x, t) {   // Sant Joan: bonfires on the beach
    const night = 1 - sstep(-6, 4, S.sun.alt);
    if (!S.cal.sanjoan || night < 0.05) return;
    const { vw, vh } = Gm, y = vh * 0.655;
    for (const [u, s] of [[0.05, 1], [0.14, 0.7], [0.25, 0.85], [0.33, 0.55]]) {
      const fx = vw * u, fl = 0.75 + 0.25 * Math.sin(t / 90 + u * 40) * Math.sin(t / 53 + u * 13);
      const R = vh * 0.09 * s * fl;
      const gr = x.createRadialGradient(fx, y, 0, fx, y, R);
      gr.addColorStop(0, `rgba(255,190,90,${0.75 * night})`); gr.addColorStop(0.35, `rgba(255,120,40,${0.3 * night})`); gr.addColorStop(1, "rgba(255,100,30,0)");
      x.fillStyle = gr; x.fillRect(fx - R, y - R, R * 2, R * 2);
      const fh = vh * 0.035 * s * fl, fw = Math.max(1.5, vw * 0.008 * s);
      x.fillStyle = `rgba(255,${200 + (fl * 40) | 0},120,${0.9 * night})`;
      x.beginPath(); x.moveTo(fx - fw, y); x.quadraticCurveTo(fx - fw * 0.3, y - fh * 0.6, fx + Math.sin(t / 70 + u) * fw * 0.5, y - fh); x.quadraticCurveTo(fx + fw * 0.3, y - fh * 0.5, fx + fw, y); x.fill();
      x.fillStyle = `rgba(255,230,170,${0.8 * night})`;
      for (let k = 0; k < 3; k++) { const ph = ((t / 900 + k / 3 + u) % 1); x.fillRect(fx + Math.sin(ph * 9 + k) * fw * 1.5, y - fh - ph * vh * 0.08, 0.8, 0.8); }
    }
  }

  // ---------- one frame ----------
  function draw(t) {
    const G = Gm, { vx0, vy0, vw, vh } = G;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath(); g.rect(vx0, vy0, vw, vh); g.clip();
    g.translate(vx0, vy0);
    g.drawImage(back, 0, 0, vw, vh);
    for (const c of clouds) { const sp = sprites[c.s]; g.globalAlpha = c.a; g.drawImage(sp.c, c.x, c.y, sp.w * c.k, sp.h * c.k); }
    g.globalAlpha = 1;
    const fl = flashLevel(t);
    if (fl > 0) {
      g.fillStyle = `rgba(214,220,255,${0.45 * fl})`; g.fillRect(0, 0, vw, G.yH);
      if (fl > 0.6 && flash.path) {
        g.strokeStyle = `rgba(250,250,255,${fl})`; g.lineWidth = Math.max(1, vw * 0.004); g.lineJoin = "round";
        g.beginPath(); flash.path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      }
    }
    g.drawImage(front, 0, 0, vw, vh);
    fires(g, t);
    if (streaks.length) {
      g.strokeStyle = css(mix(S.hor, [220, 228, 236], 0.5), 0.32); g.lineWidth = Math.max(0.6, vw * 0.0022);
      const slant = Math.max(-0.6, Math.min(0.6, cloudVx() * 0.08));
      g.beginPath();
      for (const s of streaks) { const l = vh * 0.07 * s.l * s.z; g.moveTo(s.x, s.y); g.lineTo(s.x - l * slant, s.y - l); }
      g.stroke();
    }
    if (flakes.length) {
      g.fillStyle = "rgba(245,248,255,.85)";
      for (const f of flakes) { g.beginPath(); g.arc(f.x, f.y, 0.6 + f.z * 1.2, 0, Math.PI * 2); g.fill(); }
    }
    if (fl > 0) { g.fillStyle = `rgba(200,210,255,${0.18 * fl})`; g.fillRect(0, 0, vw, vh); }
    g.restore();
    g.drawImage(frame, 0, 0, W, H);
    // the two casements, swinging inwards round their hinges
    const th = openK * openK * (3 - 2 * openK) * 34 * RAD, cos = Math.cos(th), sin = Math.sin(th);
    const P = panes();
    for (let i = 0; i < 2; i++) {
      const hx = i ? G.vx1 : G.vx0, dir = i ? -1 : 1, grow = 1 + 0.085 * sin;
      g.save();
      g.translate(hx, G.vy0 + G.sh / 2);
      g.scale(dir * cos, grow);
      g.translate(0, -G.sh / 2);
      g.drawImage(sashC[i], 0, 0, G.sw, G.sh);
      const dl = drops[i];
      if (dl.length) {
        g.save(); g.beginPath(); for (const p of P) g.rect(p[0], p[1], p[2], p[3]); g.clip();
        g.strokeStyle = "rgba(210,222,232,.18)"; g.lineWidth = 0.8;
        for (const d of dl) {
          if (d.v) { g.beginPath(); g.moveTo(d.x, d.y0); g.lineTo(d.x, d.y - d.r); g.stroke(); }
          g.drawImage(dropImg, d.x - d.r, d.y - d.r * 1.1, d.r * 2, d.r * 2.2);
        }
        g.restore();
      }
      if (sin > 0.01) {   // turned glass mirrors the room; the sash darkens as it leaves the light
        g.fillStyle = `rgba(30,20,14,${0.35 * sin})`; g.fillRect(0, 0, G.sw, G.sh);
        g.fillStyle = `rgba(255,200,140,${0.08 * sin})`; g.fillRect(G.b, G.b, G.sw - 2 * G.b, G.sh - 2 * G.b);
      }
      g.restore();
      if (sin > 0.01) {   // the edge of the sash, now seen
        const ex = hx + dir * G.sw * cos, ew = Math.max(1, G.f * 0.9 * sin), eh = G.sh * grow;
        g.fillStyle = css(mix([70, 46, 28], [110, 78, 50], S.L * 0.4));
        g.fillRect(dir > 0 ? ex : ex - ew, G.vy0 + G.sh / 2 - eh / 2, ew, eh);
      }
    }
  }

  // ---------- the loop: only while the window can be seen ----------
  const active = () => visible && !document.hidden && !api.READING && !sideOn;
  function stop() { if (raf) cancelAnimationFrame(raf); if (timer) clearTimeout(timer); raf = timer = 0; }
  function needFps() {
    if (openK !== openTo) return 40;
    if (!S) return 0;
    if (streaks.length || flakes.length || S.w.storm || (S.cal.sanjoan && S.sun.alt < 4)) return 30;
    if (drops[0].length || drops[1].length) return 24;
    if (clouds.length) return 12;
    return 0;
  }
  function tick() {
    raf = timer = 0;
    if (!active()) { stopAmb(); return; }
    try {
      if (!resize()) { timer = setTimeout(tick, 1000); return; }
      if (dirty || Date.now() - lastStatic > 15000 || !back) rebuild();
      if (!wxBusy && Date.now() - wxT > WTTL) fetchWx();
      const t = performance.now(), dt = lastFrame ? Math.min(0.1, (t - lastFrame) / 1000) : 0;
      lastFrame = t;
      step(dt); draw(t);
    } catch (e) { console.error("window", e); timer = setTimeout(tick, 15000); return; }
    const fps = needFps();
    if (fps) {
      const due = lastFrame + 1000 / fps - 3;
      const next = (ts) => { raf = 0; if (ts < due) { raf = requestAnimationFrame(next); return; } tick(); };
      raf = requestAnimationFrame(next);
    } else {
      lastFrame = 0;
      timer = setTimeout(tick, Math.max(1000, 15000 - (Date.now() - lastStatic)));
    }
  }
  function wake() {
    if (!active()) { stop(); stopAmb(); return; }
    if (!raf && !timer) tick();
    if (openTo && !ambT) amb();
  }

  // ---------- the outside, heard through the open window ----------
  function amb() {
    ambT = 0;
    if (!openTo || !active() || !S) return;
    try {
      const w = S.w, ac = api.ac();
      if (!ac) return;
      const day = S.L > 0.4, wind = Math.min(1, (w.wind || 0) / 40);
      // the sea: a wave breaks, its wash follows
      api.burst({ dur: 2.8 + Math.random() * 1.6, type: "lowpass", f: 380 + Math.random() * 300, q: 0.4, vol: 0.055 + 0.04 * wind });
      api.burst({ dur: 1.6, type: "bandpass", f: 1800 + Math.random() * 900, q: 0.5, vol: 0.012 + 0.01 * wind, at: 0.35 });
      if (wind > 0.25) api.burst({ dur: 2.4, type: "bandpass", f: 260 + Math.random() * 300, q: 2.2, vol: 0.02 + 0.035 * wind });
      if (w.wet) { api.burst({ dur: 2.2, type: "highpass", f: 3200, q: 0.5, vol: 0.02 + 0.035 * Math.min(1, w.inten), crackle: true }); api.burst({ dur: 2.2, type: "bandpass", f: 900, q: 0.6, vol: 0.015 * Math.min(1, w.inten), crackle: true, at: 0.9 }); }
      if (day && !w.wet && Math.random() < 0.22) {   // a gull
        const at = Math.random() * 1.2;
        api.tone(1450, 1050, 0.22, 0.025, "triangle", 0, at); api.tone(1550, 1000, 0.3, 0.022, "triangle", 0, at + 0.28); api.tone(1500, 980, 0.26, 0.018, "triangle", 0, at + 0.62);
      }
      if (!day && S.d.getMonth() >= 5 && S.d.getMonth() <= 8 && Math.random() < 0.5) {   // summer night: crickets
        for (let k = 0; k < 3; k++) api.tone(4300, 4200, 0.12, 0.008, "sine", 30, k * 0.3 + Math.random() * 0.1);
      }
    } catch (e) { /* no sound, no matter */ }
    ambT = setTimeout(amb, 1900 + Math.random() * 900);
  }
  function stopAmb() { if (ambT) clearTimeout(ambT); ambT = 0; }

  cv.addEventListener("click", () => {
    try {
      api.ac();
      openTo = openTo ? 0 : 1;
      api.burst({ dur: 0.045, type: "highpass", f: 3200, vol: 0.18 });            // the latch
      api.tone(260, 190, 0.09, 0.08, "triangle");
      api.tone(540, 410, 0.32, 0.012, "sawtooth", 9, 0.06);                       // the hinge
      if (openTo) { api.burst({ dur: 0.9, type: "lowpass", f: 700, q: 0.5, vol: 0.07, at: 0.12 }); stopAmb(); ambT = setTimeout(amb, 250); }
      else { stopAmb(); api.burst({ dur: 0.12, type: "lowpass", f: 500, vol: 0.12, at: 0.5 }); }
      slot.classList.toggle("ajar", !!openTo);
      stop(); tick();
    } catch (e) { console.error("window", e); }
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; wake(); }, { threshold: 0.02 }).observe(slot);
  }
  if ("ResizeObserver" in window) new ResizeObserver(() => { dirty = true; if (active()) { stop(); tick(); } }).observe(slot);
  else addEventListener("resize", () => { dirty = true; wake(); });
  document.addEventListener("visibilitychange", wake);
  api.on("open", wake);
  api.on("closed", () => setTimeout(wake, 50));
  api.on("side", ({ on }) => { sideOn = !!on; wake(); });
  wake();
}
