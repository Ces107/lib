// The room follows the calendar: Christmas lights on the bookcase, the nativity, the grapes, the Kings' shoes on
// the window sill, a ninot for Fallas (it burns on the night of 19 March), the mona at Easter, a fan in summer,
// the mocadorà on 9 d'Octubre, dry leaves in autumn, chestnuts and a pumpkin for Tots Sants, orange blossom in spring.
// Frost and the Sant Joan bonfires live in feat/window.js. Test any day with ?fecha=YYYY-MM-DD (and ?hora=HH:MM).
export default function init(api) {
  try { setup(api); } catch (e) { console.error("seasons", e); }
}

const DAYMS = 864e5;

function clockOffset(q) {
  const base = new Date(), t = new Date(base);
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(q.get("fecha") || "");
  if (f) t.setFullYear(+f[1], +f[2] - 1, +f[3]);
  const h = /^(\d{1,2}):(\d{2})$/.exec(q.get("hora") || "");
  if (h) t.setHours(+h[1], +h[2], 0, 0);
  const off = t - base;
  return isFinite(off) ? off : 0;
}

function easter(y) {   // anonymous Gregorian computus
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}

function flags(d) {
  const y = d.getFullYear(), md = (d.getMonth() + 1) * 100 + d.getDate(), hr = d.getHours() + d.getMinutes() / 60;
  const de = Math.round((new Date(y, d.getMonth(), d.getDate()) - easter(y)) / DAYMS);
  return {
    y, hr,
    xmas: md >= 1201 || md <= 106, grapes: md === 1231, reyes: md === 105 || md === 106,
    fallas: md >= 301 && md <= 319, crema: md === 319 && hr >= 20,
    easter: de >= -7 && de <= 8,
    summer: md >= 621 && md <= 922, nou: md === 1009,
    autumn: md >= 923 && md <= 1220, tots: md >= 1031 && md <= 1102,
    spring: md >= 321 && md <= 620,
  };
}

// ---------- the pieces, drawn as small SVGs ----------
const svg = (vb, body, cls = "") => `<svg class="${cls}" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const f1 = (n) => (Math.round(n * 10) / 10).toString();

function nativity() {
  return svg("0 0 100 78", `
  <defs>
    <linearGradient id="ss-cork" x1="0" x2="1"><stop offset="0" stop-color="#4f3520"/><stop offset=".5" stop-color="#7d5a38"/><stop offset="1" stop-color="#4a301c"/></linearGradient>
    <radialGradient id="ss-star"><stop offset="0" stop-color="#fff6d0"/><stop offset=".4" stop-color="#f2cf6e" stop-opacity=".8"/><stop offset="1" stop-color="#f2cf6e" stop-opacity="0"/></radialGradient>
    <radialGradient id="ss-skin" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#f8d8bc"/><stop offset="1" stop-color="#c98f6c"/></radialGradient>
  </defs>
  <path d="M3 71 Q18 63 50 65 Q82 63 97 71 Q82 77 50 76 Q18 77 3 71 Z" fill="#3d5a2c"/>
  <path d="M8 71 Q22 66 40 67 M60 67 Q80 66 92 71" stroke="#5f7d3e" stroke-width="1.4" fill="none" stroke-dasharray="1.5 2"/>
  <path d="M36 70 Q50 66 66 70 Q50 73 36 70 Z" fill="#c9b27e"/>
  <rect x="22" y="30" width="56" height="36" fill="#2a1d13"/>
  <path d="M22 30 H78 V40 Q50 34 22 42 Z" fill="#1c130c"/>
  <path d="M17 28 L21 28 L22 68 L17 68 Z M78 24 L83 24 L83 68 L78 68 Z" fill="url(#ss-cork)"/>
  <path d="M18 34 l3 2 M18 44 l3 -1 M18 55 l3 2 M79 32 l3 1 M79 46 l3 -2 M79 58 l3 1" stroke="#2e1f12" stroke-width=".8"/>
  <path d="M8 31 L52 12 L92 24 L91 30 L52 19.5 L10 37 Z" fill="url(#ss-cork)"/>
  <path d="M14 32 L50 17 M30 23 L33 28 M60 17 L62 22 M76 21 L74 25 M44 18 L46 21" stroke="#3a2614" stroke-width=".9" fill="none"/>
  <path d="M12 35 Q30 26 52 16" stroke="rgba(255,226,180,.25)" stroke-width="1" fill="none"/>
  <circle cx="52" cy="7" r="9" fill="url(#ss-star)"/>
  <path d="M52 1 L53.3 5.6 L58 7 L53.3 8.4 L52 13 L50.7 8.4 L46 7 L50.7 5.6 Z" fill="#f6d97e"/>
  <path d="M53 6 Q64 2 74 6" stroke="#f2cf6e" stroke-width=".7" fill="none" opacity=".6"/>
  <ellipse cx="27" cy="44" rx="5.6" ry="4.6" fill="#6b5442"/>
  <ellipse cx="24.4" cy="46.8" rx="3" ry="2.2" fill="#a58a70"/>
  <path d="M29 40.5 Q33 37 35 39 M25 40.5 Q22 37.5 20 39" stroke="#e6dcc6" stroke-width="1.2" fill="none"/>
  <circle cx="26.6" cy="43" r=".7" fill="#111"/>
  <ellipse cx="73.4" cy="44" rx="4.4" ry="5.2" fill="#8c8a86"/>
  <path d="M71 40 L69.6 32.5 L72.4 39 M75.8 40 L77.4 32.5 L74.8 39" fill="#7c7a76" stroke="#7c7a76" stroke-width="1.6" stroke-linejoin="round"/>
  <ellipse cx="74.4" cy="48" rx="2.6" ry="2" fill="#bdb9b2"/>
  <circle cx="72.6" cy="43" r=".7" fill="#111"/>
  <path d="M42 59 L58 59 L56 66 L44 66 Z" fill="#8a5a30"/>
  <path d="M42 59 l2 -2 l1.5 2 l2 -2.5 l1.6 2.5 l2 -2.4 l1.6 2.4 l2 -2.2 l1.6 2.2 l1.7 -2 l1 2 Z" fill="#e3c25e"/>
  <ellipse cx="51" cy="57.6" rx="5" ry="2.5" fill="#f7f2e6"/>
  <circle cx="46.6" cy="57" r="1.9" fill="url(#ss-skin)"/>
  <circle cx="46.6" cy="57" r="2.9" fill="none" stroke="#f2cf6e" stroke-width=".5" opacity=".8"/>
  <path d="M29 67 Q28 54 35 49 Q41 52 42 67 Z" fill="#33589a"/>
  <path d="M33 52 Q36 50 39 53 L39 66 Q36 67 33 66 Z" fill="#c9463e" opacity=".9"/>
  <path d="M31 50 Q35 41 40 49 Q38 47 35 47.5 Q32 48 31 50 Z" fill="#f1ece0"/>
  <circle cx="35.6" cy="46.6" r="3" fill="url(#ss-skin)"/>
  <path d="M31.5 49 Q33 42 36 42.4 Q39.6 43 40 48" stroke="#f1ece0" stroke-width="1.8" fill="none"/>
  <circle cx="35.6" cy="46.4" r="4.6" fill="none" stroke="#f2cf6e" stroke-width=".5" opacity=".7"/>
  <path d="M60 67 Q58 49 65 43 Q72 49 71 67 Z" fill="#7a4a26"/>
  <path d="M63.5 48 L66.5 48 L67 67 L63 67 Z" fill="#3f6a42"/>
  <circle cx="65" cy="40.4" r="3.1" fill="url(#ss-skin)"/>
  <path d="M62.2 41.4 Q65 47 67.8 41.4 Q65 43 62.2 41.4 Z" fill="#7d6a58"/>
  <path d="M61.8 39.6 Q65 35 68.2 39.6" stroke="#5a4332" stroke-width="1.2" fill="none"/>
  <path d="M73 30 Q74 29 74.5 31 L74 67" stroke="#8a6a40" stroke-width="1.3" fill="none" stroke-linecap="round"/>
  <path d="M30 56 Q31 52 34 51 M61 54 Q62 49 64.5 46" stroke="rgba(255,255,255,.25)" stroke-width=".8" fill="none"/>`);
}

function grapes() {
  const pos = [[17, 18.5], [23, 18], [29, 17.8], [35, 18], [41, 18.5], [14, 22.6], [20, 22.4], [26, 22.2], [32, 22.2], [38, 22.4], [44, 22.6], [29, 26.4]];
  return svg("0 0 60 34", `
  <defs><radialGradient id="ss-grape" cx=".38" cy=".32" r=".7"><stop offset="0" stop-color="#eef2b0"/><stop offset=".55" stop-color="#bccb6a"/><stop offset="1" stop-color="#7f9632"/></radialGradient></defs>
  <ellipse cx="30" cy="25" rx="27.5" ry="8" fill="#f3f0e8"/>
  <ellipse cx="30" cy="24.4" rx="25" ry="6.8" fill="none" stroke="#3a5a9a" stroke-width=".6"/>
  <ellipse cx="30" cy="24" rx="19" ry="5" fill="#e6e1d5"/>
  <path d="M5 26 Q30 36 55 26" stroke="#c7bfae" stroke-width=".8" fill="none"/>
  ${pos.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="url(#ss-grape)"/><circle cx="${f1(x - 1.1)}" cy="${f1(y - 1.2)}" r=".8" fill="#fff" opacity=".7"/><circle cx="${f1(x + 0.6)}" cy="${f1(y - 3)}" r=".45" fill="#6b5a2a"/>`).join("")}`);
}

function shoe(col, sole, shine) {
  return svg("0 0 40 22", `
  <path d="M3 18 Q2 11 9 10 L16 9 Q19 4 25 4 L30 4 Q34.5 4.6 35.5 10 Q38.6 12 38.6 16.5 L38.6 18.6 L3 18.6 Z" fill="${col}"/>
  <path d="M17 9.4 Q20 6 25.5 6.2 L30.5 6.2 Q33 6.6 33.4 9 Q28 10 17 9.4 Z" fill="rgba(0,0,0,.45)"/>
  <path d="M18 11 l3 2 M21 10.4 l3 2 M24 10.2 l3 2" stroke="${shine ? "#f2efe6" : "#d9c7a6"}" stroke-width=".8"/>
  <rect x="2.6" y="18.2" width="36.2" height="2.8" rx="1.2" fill="${sole}"/>
  <path d="M6 14 Q10 11.5 16 11.6" stroke="rgba(255,255,255,${shine ? ".55" : ".2"})" stroke-width="1.1" fill="none"/>`);
}
function crown() {
  return svg("0 0 34 20", `
  <defs><linearGradient id="ss-gold" x1="0" x2="1"><stop offset="0" stop-color="#a8822c"/><stop offset=".45" stop-color="#f6dc86"/><stop offset="1" stop-color="#9a7424"/></linearGradient></defs>
  <path d="M2 18 L2 7 L8 12 L12 3 L17 11 L22 3 L26 12 L32 7 L32 18 Z" fill="url(#ss-gold)"/>
  <path d="M2 15.5 H32" stroke="#8a6620" stroke-width=".7"/>
  <circle cx="9" cy="15" r="1.2" fill="#b3261e"/><circle cx="17" cy="15" r="1.2" fill="#2e6a3e"/><circle cx="25" cy="15" r="1.2" fill="#2a4f9a"/>
  <path d="M3 9 L8 13" stroke="rgba(255,255,255,.5)" stroke-width=".7"/>`);
}

function ninot() {
  return `<div class="fig">${svg("0 0 60 90", `
  <defs>
    <linearGradient id="ss-nsuit" x1="0" x2="1"><stop offset="0" stop-color="#1b1b25"/><stop offset=".45" stop-color="#3c3c50"/><stop offset="1" stop-color="#14141b"/></linearGradient>
    <radialGradient id="ss-nskin" cx=".4" cy=".35" r=".72"><stop offset="0" stop-color="#ffe2c8"/><stop offset=".7" stop-color="#eaae88"/><stop offset="1" stop-color="#c78763"/></radialGradient>
    <linearGradient id="ss-nbase" x1="0" x2="1"><stop offset="0" stop-color="#1d4a84"/><stop offset=".5" stop-color="#3b78c0"/><stop offset="1" stop-color="#173c6a"/></linearGradient>
  </defs>
  <path d="M8 77 H52 L49 89 H11 Z" fill="url(#ss-nbase)"/>
  <rect x="6" y="74" width="48" height="3.6" rx="1" fill="#d9b86a"/>
  <path d="M12 82 h36" stroke="#f3e9cf" stroke-width="1.1" stroke-dasharray="2.5 2"/>
  <path d="M13 86 h34" stroke="#c9302a" stroke-width=".8"/>
  <path d="M23 58 L22 72 H28 L29 60 Z M31 60 L32 72 H38 L37 58 Z" fill="#23232e"/>
  <ellipse cx="24" cy="73" rx="5" ry="2" fill="#0d0d10"/><ellipse cx="36.5" cy="73" rx="5" ry="2" fill="#0d0d10"/>
  <ellipse cx="30" cy="50" rx="15" ry="13.5" fill="url(#ss-nsuit)"/>
  <path d="M26.6 37 Q30 50 30 62 Q30 50 33.4 37 Z" fill="#f4efe3"/>
  <path d="M18 42 L42 56" stroke="#b8262a" stroke-width="3.2"/>
  <circle cx="24.5" cy="52.5" r="1.7" fill="#d9b86a"/><circle cx="24.5" cy="52.5" r=".7" fill="#b8262a"/>
  <path d="M17 44 Q11 38 9 29" stroke="url(#ss-nsuit)" stroke-width="5" stroke-linecap="round" fill="none"/>
  <circle cx="9" cy="27" r="3" fill="url(#ss-nskin)"/>
  <path d="M43 45 Q48 50 48 56" stroke="#2a2a36" stroke-width="5" stroke-linecap="round" fill="none"/>
  <path d="M44 59 Q42 70 50 70 Q58 70 56 59 Q53 56 50 57 Q47 56 44 59 Z" fill="#b48a3e"/>
  <path d="M46 58 Q50 55 54 58" stroke="#6d4f1e" stroke-width="1.4" fill="none"/>
  <circle cx="51" cy="64" r="2.4" fill="#d9b86a"/>
  <circle cx="48" cy="56.5" r="2.6" fill="url(#ss-nskin)"/>
  <circle cx="30" cy="25" r="12" fill="url(#ss-nskin)"/>
  <ellipse cx="22.5" cy="29" rx="3" ry="2" fill="#e98a7a" opacity=".55"/><ellipse cx="37.5" cy="29" rx="3" ry="2" fill="#e98a7a" opacity=".55"/>
  <ellipse cx="25.5" cy="23" rx="2.1" ry="2.4" fill="#fff"/><ellipse cx="34.5" cy="23" rx="2.1" ry="2.4" fill="#fff"/>
  <circle cx="26" cy="23.8" r="1.1" fill="#1a1a1a"/><circle cx="34" cy="23.8" r="1.1" fill="#1a1a1a"/>
  <path d="M23 21.6 Q25.5 23 28 22 M32 22 Q34.5 23 37 21.6" stroke="#eaae88" stroke-width="1.4" fill="none"/>
  <path d="M22.6 19.4 q2.5 -2 5 -.4 M32.4 19 q2.5 -1.6 5 .4" stroke="#3a2a20" stroke-width="1" fill="none"/>
  <ellipse cx="30.5" cy="27.5" rx="3.4" ry="3" fill="#e0907a"/>
  <path d="M23.5 31 Q27 29.5 30 31 Q33 29.5 36.5 31 Q33 33 30 32 Q27 33 23.5 31 Z" fill="#4a3426"/>
  <path d="M27 34.5 Q30 36 33 34" stroke="#8a3a30" stroke-width="1" fill="none"/>
  <path d="M33 33.4 L41 35.2" stroke="#6b4022" stroke-width="2" stroke-linecap="round"/>
  <circle cx="41.3" cy="35.3" r="1" fill="#ff6a2a"/>
  <rect x="21" y="2" width="18" height="13" rx="1.5" fill="#15151b"/>
  <rect x="21" y="11" width="18" height="2.4" fill="#9a2226"/>
  <ellipse cx="30" cy="15" rx="13.5" ry="2.6" fill="#0f0f14"/>
  <path d="M24 4 V11" stroke="rgba(255,255,255,.25)" stroke-width="1.6"/>
  <path d="M21.5 21 Q23.5 15.6 29 14.8" stroke="rgba(255,255,255,.55)" stroke-width="1.1" fill="none"/>
  <ellipse cx="24" cy="46" rx="3" ry="5" fill="rgba(255,255,255,.13)"/>
  <path d="M10 79 L14 79" stroke="rgba(255,255,255,.4)" stroke-width="1"/>`)}</div>
  <div class="fl">${svg("0 0 60 90", `
  <defs>
    <linearGradient id="ss-fo" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#c8281a"/><stop offset=".5" stop-color="#f06a1e"/><stop offset="1" stop-color="#f9a43a" stop-opacity=".1"/></linearGradient>
    <linearGradient id="ss-fm" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f7a12a"/><stop offset="1" stop-color="#ffe07a" stop-opacity=".2"/></linearGradient>
  </defs>
  <g class="f a"><path d="M8 90 C2 72 13 62 10 46 C19 56 19 38 25 24 C29 40 33 30 35 14 C42 34 50 42 47 56 C53 52 56 66 52 90 Z" fill="url(#ss-fo)"/></g>
  <g class="f b"><path d="M14 90 C10 76 18 68 17 56 C23 62 24 50 29 40 C32 52 37 46 39 36 C44 52 48 60 44 90 Z" fill="url(#ss-fm)"/></g>
  <g class="f c"><path d="M21 90 C19 80 24 74 25 66 C28 72 31 66 32 60 C36 70 39 78 37 90 Z" fill="#fff1b8" opacity=".9"/></g>`)}</div>
  <div class="ash">${svg("0 0 60 90", `
  <path d="M4 90 Q8 80 18 78 Q24 72 32 76 Q42 72 48 79 Q56 82 57 90 Z" fill="#35302d"/>
  <path d="M10 86 Q20 82 28 84 M34 82 Q42 80 50 85" stroke="#5c5550" stroke-width="1.2" fill="none"/>
  <path d="M22 79 l4 -6 l1.6 6 M38 78 l-1 -7 l3 6" stroke="#1d1a18" stroke-width="1.4" fill="none"/>
  <g class="emb"><circle cx="18" cy="85" r="1.4" fill="#ff7a2a"/><circle cx="30" cy="82" r="1.1" fill="#ffb040"/><circle cx="41" cy="86" r="1.3" fill="#ff6a20"/><circle cx="48" cy="84" r=".9" fill="#ffa030"/><circle cx="25" cy="87" r=".8" fill="#ff8a30"/></g>`)}</div>
  <i class="smk"></i><i class="smk"></i><i class="smk"></i>`;
}

function banderitas(cw) {
  const L = -6, R = cw + 6, n = Math.max(3, Math.round((R - L) / 110)), step = (R - L) / n, sag = 6, y0 = 5;
  const cols = ["#c8302a", "#f2c230", "#2a62b0", "#2f8a4a", "#efe5cf", "#e07a2a", "#c8302a", "#f2c230"];
  let wire = `M${L} ${y0}`, flagsS = "", k = 0;
  for (let i = 0; i < n; i++) {
    const a = L + i * step, b = a + step, mx = (a + b) / 2, cy = y0 + 2 * sag;
    wire += ` Q${f1(mx)} ${cy} ${f1(b)} ${y0}`;
    const m = Math.max(2, Math.round(step / 12));
    for (let j = 0; j < m; j++) {
      const t = (j + 0.5) / m, x = (1 - t) * (1 - t) * a + 2 * (1 - t) * t * mx + t * t * b, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y0;
      const slope = Math.atan2(2 * (1 - t) * (cy - y0) + 2 * t * (y0 - cy), 2 * (1 - t) * (mx - a) + 2 * t * (b - mx)) * 180 / Math.PI;
      const c = cols[k++ % cols.length], rot = f1(slope * 0.6 + ((k * 37) % 9) - 4);
      flagsS += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})"><path d="M-4.6 0 H4.6 L0 12 Z" fill="${c}"/><path d="M0 0 H4.6 L0 12 Z" fill="rgba(0,0,0,.18)"/><path d="M-4 .8 H3.6" stroke="rgba(255,255,255,.4)" stroke-width=".7"/></g>`;
    }
  }
  return `<svg class="ss-flags" viewBox="-8 0 ${cw + 16} 32" style="left:-8px;width:${cw + 16}px;height:32px" aria-hidden="true">
    <path d="${wire}" stroke="#2a2420" stroke-width=".8" fill="none"/>${flagsS}</svg>`;
}

function lights(cw, ch, side, r) {
  const L = -6, R = cw + 6, n = Math.max(3, Math.round((R - L) / 120)), step = (R - L) / n, sag = 5.5, y0 = 6;
  const bulbs = [];
  let wire = `M${L} ${y0}`;
  for (let i = 0; i < n; i++) {
    const a = L + i * step, b = a + step, mx = (a + b) / 2, cy = y0 + 2 * sag;
    wire += ` Q${f1(mx)} ${cy} ${f1(b)} ${y0}`;
    const k = Math.max(2, Math.round(step / 24));
    for (let j = 1; j < k; j++) {
      const t = j / k;
      bulbs.push([(1 - t) * (1 - t) * a + 2 * (1 - t) * t * mx + t * t * b, (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y0, 0]);
    }
  }
  const wires = [wire];
  for (const [sx, s] of [[side / 2, 1], [cw - side / 2, -1]]) {
    let d = `M${f1(sx)} ${y0}`, y = y0, flip = s;
    while (y < ch - 24) {
      const ny = Math.min(ch - 14, y + 72);
      d += ` C${f1(sx + 3.5 * flip)} ${f1(y + 26)} ${f1(sx + 3.5 * flip)} ${f1(ny - 26)} ${f1(sx)} ${f1(ny)}`;
      flip = -flip; y = ny;
    }
    wires.push(d);
    for (let yy = 38 + r() * 10; yy < ch - 20; yy += 30 + r() * 10) bulbs.push([sx + (r() < 0.5 ? -2.2 : 2.2), yy, r() < 0.5 ? -25 : 25]);
  }
  const glows = [[], [], []];
  let bs = "";
  bulbs.forEach(([x, y, rot], i) => {
    const amber = (i * 7) % 5 === 0;
    bs += `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})"><rect x="-1.2" y="-.6" width="2.4" height="2.8" rx=".5" fill="#1d3322"/>` +
      `<ellipse cx="0" cy="4.9" rx="2.1" ry="3" fill="url(#${amber ? "ss-bulba" : "ss-bulb"})"/><ellipse cx="-.6" cy="4" rx=".5" ry="1" fill="#fff" opacity=".7"/></g>`;
    glows[i % 3].push(`<circle cx="${f1(x)}" cy="${f1(y + 4.5)}" r="9" fill="url(#ss-glow)"/>`);
  });
  const box = `viewBox="-8 0 ${cw + 16} ${ch}" style="left:-8px;width:${cw + 16}px;height:${ch}px"`;
  return `<svg class="ss-lights" ${box} aria-hidden="true">
    <defs>
      <radialGradient id="ss-bulb" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#fffbe6"/><stop offset=".55" stop-color="#ffe2a0"/><stop offset="1" stop-color="#f0b858"/></radialGradient>
      <radialGradient id="ss-bulba" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#fff0c0"/><stop offset=".55" stop-color="#ffb860"/><stop offset="1" stop-color="#d87a2a"/></radialGradient>
      <radialGradient id="ss-glow"><stop offset="0" stop-color="#ffd890" stop-opacity=".55"/><stop offset=".4" stop-color="#ffc870" stop-opacity=".2"/><stop offset="1" stop-color="#ffc870" stop-opacity="0"/></radialGradient>
    </defs>
    ${wires.map((d) => `<path d="${d}" stroke="#1a2a1e" stroke-width=".9" fill="none"/>`).join("")}${bs}</svg>` +
    glows.map((gl, i) => `<svg class="ss-glows ss-anim g${i}" ${box} aria-hidden="true">${gl.join("")}</svg>`).join("");
}

function pumpkin() {
  return svg("0 0 60 50", `
  <defs>
    <radialGradient id="ss-pk" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#f7a84c"/><stop offset=".6" stop-color="#df781e"/><stop offset="1" stop-color="#8f4410"/></radialGradient>
    <radialGradient id="ss-pkin" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#fff4b8"/><stop offset=".6" stop-color="#ffb43e"/><stop offset="1" stop-color="#c85a12"/></radialGradient>
  </defs>
  <ellipse cx="15" cy="30" rx="11" ry="16" fill="url(#ss-pk)" stroke="rgba(110,44,8,.4)" stroke-width=".8"/>
  <ellipse cx="45" cy="30" rx="11" ry="16" fill="url(#ss-pk)" stroke="rgba(110,44,8,.4)" stroke-width=".8"/>
  <ellipse cx="22" cy="31" rx="12" ry="17" fill="url(#ss-pk)" stroke="rgba(110,44,8,.4)" stroke-width=".8"/>
  <ellipse cx="38" cy="31" rx="12" ry="17" fill="url(#ss-pk)" stroke="rgba(110,44,8,.4)" stroke-width=".8"/>
  <ellipse cx="30" cy="31" rx="12.5" ry="18" fill="url(#ss-pk)" stroke="rgba(110,44,8,.4)" stroke-width=".8"/>
  <path d="M28.6 14 Q27 6 31 3 Q33.6 3.4 32.6 5.6 Q30.6 8 32 14 Z" fill="#5e5a2a"/>
  <g class="pkf ss-anim">
    <path d="M19 25 L25 25 L22 19.5 Z M35 25 L41 25 L38 19.5 Z" fill="url(#ss-pkin)"/>
    <path d="M28.4 31 L31.6 31 L30 28 Z" fill="url(#ss-pkin)"/>
    <path d="M17 35 Q30 44 43 35 L40.5 36.8 L39 35.6 L37 38.2 L35 36.6 L33 39 L30.4 37.4 L28 39.2 L25.6 37.2 L23.4 38.6 L21.4 36.2 L19.6 37.2 Z" fill="url(#ss-pkin)"/>
  </g>
  <path d="M22 18 Q26 15 30 15" stroke="rgba(255,240,200,.45)" stroke-width="1.2" fill="none"/>`);
}

function chestnuts() {
  const nut = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-4.4 1.4 Q-4.6 -4 0 -4.6 Q4.6 -4 4.4 1.4 Q0 3.2 -4.4 1.4 Z" fill="url(#ss-nut)"/>` +
    `<path d="M-2.6 -2 Q0 -3.2 2.6 -2.2 Q1 -1.2 0 .4 Q-1 -1.2 -2.6 -2 Z" fill="#ecd6a4"/><path d="M-3 .9 Q0 2 3 .9" stroke="#c9a87a" stroke-width=".7" fill="none"/></g>`;
  return svg("0 0 36 60", `
  <defs>
    <radialGradient id="ss-nut" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#9a5a30"/><stop offset=".6" stop-color="#5e2f14"/><stop offset="1" stop-color="#2e160a"/></radialGradient>
    <linearGradient id="ss-paper" x1="0" x2="1"><stop offset="0" stop-color="#c9c2b0"/><stop offset=".5" stop-color="#e8e2d2"/><stop offset="1" stop-color="#b9b29f"/></linearGradient>
  </defs>
  <path d="M2 14 L34 12 L20 59 Z" fill="url(#ss-paper)"/>
  <path d="M4 14 L32 12.4 L30 15.6 L6 16.4 Z" fill="#6e6a5e"/>
  ${nut(10, 11.6, -14)}${nut(18.6, 9.4, 8)}${nut(26.4, 11.4, 22)}${nut(14.6, 14, -4)}${nut(22.4, 14.2, 10)}
  <path class="stm ss-anim" d="M13 6 q-2 -2.5 0 -5 q2 -2.5 0 -5 M22 5 q2 -2.5 0 -5 q-2 -2.5 0 -5" stroke="rgba(255,255,255,.22)" stroke-width=".8" fill="none"/>
  <path d="M6 17 L30 16 M8 21 L29 20 M9 25 L28 24 M11 29 L27 28 M12 33 L25.6 32.4 M14 37 L24.6 36.6 M15.4 41 L23.4 40.6" stroke="#8e8878" stroke-width=".5" stroke-dasharray="2.2 .8 1.4 .8"/>
  <path d="M18 15 L19.5 50" stroke="#8e8878" stroke-width=".4"/>
  <path d="M2 14 L6 18 L30 16.6 L34 12 L30 15 L6 16.4 Z" fill="#d6cfbd"/>
  <path d="M2 14 L20 59" stroke="rgba(0,0,0,.25)" stroke-width=".8"/>`);
}

function mona() {
  let sp = "";
  const cols = ["#d8342e", "#2f7ad0", "#f2c230", "#3a9a4a", "#ffffff", "#e07ab0"];
  let s = 11;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const x = 35 + Math.cos(a) * d * 26, y = 24 + Math.sin(a) * d * 11;
    if (Math.abs(x - 35) < 8 && y < 26) continue;
    sp += `<rect x="${f1(x)}" y="${f1(y)}" width="1.8" height=".7" rx=".3" fill="${cols[i % cols.length]}" transform="rotate(${(r() * 180) | 0} ${f1(x)} ${f1(y)})"/>`;
  }
  return svg("0 0 70 46", `
  <defs>
    <radialGradient id="ss-bun" cx=".45" cy=".3" r=".75"><stop offset="0" stop-color="#eaaa52"/><stop offset=".55" stop-color="#bd6c24"/><stop offset="1" stop-color="#743a10"/></radialGradient>
    <radialGradient id="ss-egg" cx=".38" cy=".3" r=".75"><stop offset="0" stop-color="#fbf8ee"/><stop offset=".7" stop-color="#e2d8c2"/><stop offset="1" stop-color="#b9ac90"/></radialGradient>
  </defs>
  <ellipse cx="35" cy="40" rx="30" ry="5" fill="rgba(0,0,0,.25)"/>
  <path d="M5 31 Q5 13 35 11 Q65 13 65 31 Q65 39.5 35 40 Q5 39.5 5 31 Z" fill="url(#ss-bun)"/>
  <path d="M10 26 Q18 15 35 14 Q50 14 58 22" stroke="rgba(255,236,190,.35)" stroke-width="2.2" fill="none"/>
  <path d="M8 34 Q35 42 62 34" stroke="rgba(90,40,10,.4)" stroke-width="1.2" fill="none"/>
  ${sp}
  <ellipse cx="35" cy="15.5" rx="7.6" ry="9.8" fill="url(#ss-egg)"/>
  <path d="M28 14 Q35 17 42 14 M27.8 18 Q35 21 42.2 18" stroke="#3a6ab0" stroke-width="1.3" fill="none"/>
  <path d="M29 11 Q35 13 41 11" stroke="#c9463e" stroke-width="1" fill="none"/>
  <path d="M26 25 Q30 14 39.5 9 M44 25 Q40 14 30.5 9" stroke="#a85e1c" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  <path d="M27 23 Q31 14 39 10 M43 23 Q39 14 31 10" stroke="rgba(255,226,170,.35)" stroke-width="1" fill="none"/>
  <ellipse cx="32.6" cy="10.4" rx="1.6" ry="2.4" fill="#fff" opacity=".6"/>`);
}

function fan() {
  const cx = 40, cy = 44, R0 = 13, R1 = 38, a0 = -158, a1 = -22, n = 16;
  const P = (r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
  let pleats = "", ribs = "", lace = "";
  for (let i = 0; i < n; i++) {
    const aa = a0 + (a1 - a0) * i / n, ab = a0 + (a1 - a0) * (i + 1) / n;
    const p = [P(R0, aa), P(R1, aa), P(R1, ab), P(R0, ab)].map((q) => q.map(f1).join(" "));
    pleats += `<path d="M${p[0]} L${p[1]} A${R1} ${R1} 0 0 1 ${p[2]} L${p[3]} Z" fill="${i % 2 ? "#ece2c8" : "#f7efdb"}"/>`;
    const q = P(R0, aa);
    ribs += `<path d="M${cx} ${cy} L${f1(q[0])} ${f1(q[1])}" stroke="#6e4222" stroke-width="1.1"/>`;
    const l = P(R1 + 1, (aa + ab) / 2);
    lace += `<circle cx="${f1(l[0])}" cy="${f1(l[1])}" r="1.5" fill="#fbf7ee" stroke="#d6cbb2" stroke-width=".3"/>`;
  }
  const flower = (r, a, s) => { const [x, y] = P(r, a); return `<g transform="translate(${f1(x)} ${f1(y)})"><circle r="${s}" fill="#c0303a"/><circle cx="${f1(s * 0.9)}" cy="${f1(-s * 0.5)}" r="${f1(s * 0.75)}" fill="#d9454c"/><circle cx="${f1(-s * 0.8)}" cy="${f1(-s * 0.4)}" r="${f1(s * 0.7)}" fill="#a82632"/><circle r="${f1(s * 0.35)}" fill="#f2c94a"/><path d="M${f1(s)} ${f1(s * 0.6)} q${f1(s * 1.6)} ${f1(s * 0.4)} ${f1(s * 2.2)} ${f1(-s * 0.4)}" stroke="#4a7a3a" stroke-width="${f1(s * 0.55)}" fill="none" stroke-linecap="round"/></g>`; };
  const g0 = P(R1 + 1, a0), g1 = P(R1 + 1, a1);
  return svg("0 0 80 50", `
  <ellipse cx="40" cy="44" rx="34" ry="4" fill="rgba(0,0,0,.22)"/>
  <g transform="translate(0 6) translate(40 44) scale(1 .72) translate(-40 -44)">
    ${ribs}${pleats}${lace}
    ${flower(28, -120, 3.4)}${flower(31, -84, 4)}${flower(26, -52, 3)}${flower(33, -140, 2.4)}${flower(23, -100, 2.2)}
    <path d="M${cx} ${cy} L${f1(g0[0])} ${f1(g0[1])} M${cx} ${cy} L${f1(g1[0])} ${f1(g1[1])}" stroke="#5a341a" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="1.8" fill="#d9b86a" stroke="#6e4222" stroke-width=".5"/>
  </g>`);
}

function mocadora() {
  return svg("0 0 66 50", `
  <defs>
    <radialGradient id="ss-cloth" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#fbf9f3"/><stop offset=".7" stop-color="#e6e0d2"/><stop offset="1" stop-color="#bdb5a2"/></radialGradient>
  </defs>
  <ellipse cx="33" cy="45" rx="27" ry="4" fill="rgba(0,0,0,.22)"/>
  <path d="M10 40 Q5 30 12 23 Q18 18 26 17 Q32 15 40 17 Q50 19 55 26 Q60 34 54 41 Q46 46 32 46 Q17 46 10 40 Z" fill="url(#ss-cloth)"/>
  <path d="M12 39 Q22 44 32 44 Q46 44 53 39" stroke="#2c5aa0" stroke-width="1" fill="none" stroke-dasharray="1.4 1.2"/>
  <path d="M11 37 Q22 42 32 42 Q46 42 54 37" stroke="#c8302a" stroke-width=".6" fill="none"/>
  <path d="M20 22 Q24 30 22 40 M41 21 Q38 30 42 40 M30 18 Q32 28 30 36" stroke="rgba(120,110,95,.35)" stroke-width=".9" fill="none"/>
  <path d="M32 15 Q21 4 13 7 Q16 11 22 13 Q27 15 31 17 Z" fill="url(#ss-cloth)"/>
  <path d="M33 15 Q44 3 53 7 Q50 11 44 13 Q39 15 34 17 Z" fill="url(#ss-cloth)"/>
  <path d="M14 7.4 Q16 11 22 13 M52 7.4 Q50 11 44 13" stroke="#2c5aa0" stroke-width=".8" fill="none" stroke-dasharray="1.2 1"/>
  <ellipse cx="32.5" cy="16.4" rx="4.2" ry="3.4" fill="#ede7da"/>
  <path d="M29 16 Q32.5 13.6 36 16.4" stroke="rgba(110,100,86,.5)" stroke-width=".8" fill="none"/>
  <circle cx="48" cy="44" r="4.2" fill="#ee8a26"/><circle cx="48" cy="44" r="4.2" fill="none" stroke="#c96a14" stroke-width=".4" stroke-dasharray=".6 .8"/>
  <path d="M48 39.8 q1.6 -1.8 3.4 -1" stroke="#3f7a32" stroke-width="1.3" fill="none" stroke-linecap="round"/>
  <path d="M56 47.6 Q52.6 44 54.2 40.6 Q56 38.6 57.8 40.6 Q59.4 44 56 47.6 Z" fill="#d23a3a"/>
  <circle cx="55.4" cy="42.6" r=".35" fill="#f2d27a"/><circle cx="57" cy="44" r=".35" fill="#f2d27a"/><circle cx="55.8" cy="45.4" r=".35" fill="#f2d27a"/>
  <ellipse cx="9" cy="46" rx="2.4" ry="1.5" fill="#f7f3ea"/><ellipse cx="14" cy="47.2" rx="2.3" ry="1.4" fill="#f4efe4" transform="rotate(14 14 47.2)"/>
  <path d="M20 21 Q26 18 32 18.5" stroke="rgba(255,255,255,.7)" stroke-width="1.2" fill="none"/>`);
}

function azahar() {
  const star = (x, y, r, rot) => {
    let p = "";
    for (let i = 0; i < 5; i++) { const a = (rot + i * 72) * Math.PI / 180; p += `<ellipse cx="${f1(x + Math.cos(a) * r * 0.62)}" cy="${f1(y + Math.sin(a) * r * 0.62)}" rx="${f1(r * 0.62)}" ry="${f1(r * 0.3)}" transform="rotate(${f1(rot + i * 72)} ${f1(x + Math.cos(a) * r * 0.62)} ${f1(y + Math.sin(a) * r * 0.62)})" fill="#fffdf4" stroke="#e2dccb" stroke-width=".25"/>`; }
    return p + `<circle cx="${x}" cy="${y}" r="${f1(r * 0.28)}" fill="#e8c84a"/>`;
  };
  const leaf = (x, y, rot, s) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M0 0 Q${f1(4 * s)} ${f1(-2.4 * s)} ${f1(9 * s)} 0 Q${f1(4 * s)} ${f1(2.4 * s)} 0 0 Z" fill="url(#ss-leaf)"/><path d="M.5 0 H${f1(8.4 * s)}" stroke="#7a9a58" stroke-width=".35"/></g>`;
  return svg("0 0 52 78", `
  <defs>
    <linearGradient id="ss-leaf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f7a3a"/><stop offset="1" stop-color="#1f4220"/></linearGradient>
    <linearGradient id="ss-jar" x1="0" x2="1"><stop offset="0" stop-color="#cfc9bb"/><stop offset=".35" stop-color="#fbf9f2"/><stop offset=".7" stop-color="#ece7da"/><stop offset="1" stop-color="#b8b1a0"/></linearGradient>
  </defs>
  <path d="M26 40 Q22 28 13 13 M26 40 Q25 24 26 5 M26 40 Q30 28 38 15 M26 40 Q31 33 36 27" stroke="#5c6a36" stroke-width="1" fill="none"/>
  ${leaf(17, 24, 210, 1)}${leaf(26, 20, -60, 0.9)}${leaf(33, 25, -25, 1)}${leaf(22, 31, 160, 0.8)}${leaf(30, 12, -110, 0.8)}${leaf(36, 22, 20, 0.7)}
  ${star(13, 13, 3.6, 10)}${star(26, 5, 3.8, 40)}${star(38, 15, 3.6, 0)}${star(36, 27, 3, 25)}${star(19, 19, 2.6, 60)}${star(31, 10, 2.4, 15)}
  <ellipse cx="22" cy="10" rx="1.1" ry="1.7" fill="#fbf7ea"/><ellipse cx="41" cy="20" rx="1" ry="1.6" fill="#fbf7ea" transform="rotate(30 41 20)"/><ellipse cx="16" cy="26" rx="1" ry="1.5" fill="#f6f1e2"/>
  <path d="M17 76 Q11 66 13.6 56 Q16 48 20.6 45.6 L20.6 41.6 Q20.6 39 26 39 Q31.4 39 31.4 41.6 L31.4 45.6 Q36 48 38.4 56 Q41 66 35 76 Z" fill="url(#ss-jar)"/>
  <ellipse cx="26" cy="40" rx="5.6" ry="1.4" fill="#d9d3c4" stroke="#2a4f9a" stroke-width=".6"/>
  <path d="M15.6 50 Q26 53 36.4 50 M13.2 70 Q26 73.4 38.8 70" stroke="#2a4f9a" stroke-width="1.1" fill="none"/>
  <path d="M26 56 q-3 3 0 8 q3 -5 0 -8 M26 60 q-4.6 -1 -6 2 q3.6 1.6 6 -2 M26 60 q4.6 -1 6 2 q-3.6 1.6 -6 -2" fill="#2a4f9a" opacity=".85"/>
  <path d="M17 61 q1 -2 2.4 0 M33 61 q1 -2 2.4 0" stroke="#2a4f9a" stroke-width=".7" fill="none"/>
  <path d="M18.4 50 Q16.4 58 18 68" stroke="rgba(255,255,255,.7)" stroke-width="1.4" fill="none"/>`);
}

function leafSvg(col) {
  return svg("0 0 20 16", `
  <path d="M10 15.4 L10 11.6 C6.4 12.6 3 10.6 1.6 7.2 C3.8 7.4 5 6.6 4.2 4 C6.8 5.2 8.2 4.2 8.2 .8 C9.6 2.8 10.6 2.8 11.8 .8 C11.8 4.2 13.2 5.2 15.8 4 C15 6.6 16.2 7.4 18.4 7.2 C17 10.6 13.6 12.6 10 11.6" fill="${col}"/>
  <path d="M10 11.6 L10 3 M10 9 L5 6 M10 9 L15 6 M10 6.4 L7.2 4.4 M10 6.4 L12.8 4.4" stroke="rgba(60,30,10,.45)" stroke-width=".45" fill="none"/>
  <path d="M3 8 Q6 9.6 8 9.4" stroke="rgba(255,230,180,.3)" stroke-width=".6" fill="none"/>`);
}

// ---------- putting things in the room ----------
function setup(api) {
  const Q = new URLSearchParams(location.search);
  const OFF = clockOffset(Q);
  const nowD = () => new Date(Date.now() + OFF);
  const caseEl = document.getElementById("case");
  const desk = api.rooms && api.rooms.desk;
  const win = api.slot("window");
  const made = {};                 // pieces are drawn once and moved between containers
  const piece = (k, html, cls) => {
    if (!made[k]) { const el = document.createElement("div"); el.className = "ss-p ss-" + k + (cls ? " " + cls : ""); el.innerHTML = html(); made[k] = el; }
    return made[k];
  };
  let caseLayer = null, deskLayer = null, sillLayer = null, warm = null, F = null, sideOn = false;
  const shown = new Set();
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => {
    for (const e of es) { if (e.isIntersecting) shown.add(e.target); else shown.delete(e.target); }
    still();
    for (const e of es) if (e.isIntersecting && e.target.contains(made.ninot || null)) maybeBurn();
  }, { threshold: 0.05 }) : null;
  const live = () => !document.hidden && !api.READING && !sideOn;
  function still() {   // CSS twinkles and flickers run only while seen
    for (const el of [caseLayer, deskLayer, sillLayer]) if (el) el.classList.toggle("ss-run", live() && (!io || shown.has(el)));
  }
  const watch = (el) => { if (io && el) io.observe(el); };
  const drop = (el) => { if (!el) return; if (io) io.unobserve(el); shown.delete(el); el.remove(); };

  function run() {
    try {
      F = flags(nowD());
      decorateCase();
      decorateDesk();
      decorateSill();
      decorateAir();
      still();
    } catch (e) { console.error("seasons", e); }
  }

  function decorateCase() {
    drop(caseLayer); caseLayer = null;
    if (!caseEl) return;
    for (const l of caseEl.querySelectorAll(".ss-leaf")) l.remove();
    const cw = caseEl.offsetWidth, ch = caseEl.offsetHeight;
    if (cw < 50) return;
    const side = parseFloat(getComputedStyle(caseEl).paddingLeft) || 14;
    const want = F.xmas || F.fallas || F.tots || F.autumn;
    if (!want) return;
    caseLayer = document.createElement("div");
    caseLayer.className = "ss-case";
    caseLayer.setAttribute("aria-hidden", "true");
    let html = "";
    if (F.xmas) html += lights(cw, ch, side, api.rnd(1225));
    if (F.fallas) html += banderitas(cw);
    caseLayer.innerHTML = html;
    const top = document.createElement("div");
    top.className = "ss-top";
    if (F.fallas) { const n = piece("ninot", ninot); top.append(n); setNinot(n); }
    if (F.tots) { top.append(piece("cone", chestnuts)); const p = piece("pumpkin", pumpkin); top.append(p); }
    if (top.children.length) caseLayer.append(top);
    caseEl.append(caseLayer);
    watch(caseLayer);
    if (F.autumn) {
      const cols = ["#c4862e", "#a8502a", "#7a4a26", "#d0a038", "#b8642a"];
      caseEl.querySelectorAll(".shelf").forEach((sh, i) => {
        const r = api.rnd(9000 + i * 31), n = 1 + (r() < 0.5 ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const l = document.createElement("div");
          l.className = "ss-leaf";
          l.style.left = (6 + r() * 86).toFixed(1) + "%";
          l.style.transform = `rotate(${((r() - 0.5) * 70).toFixed(0)}deg) scaleY(${(0.55 + r() * 0.25).toFixed(2)})`;
          l.innerHTML = leafSvg(cols[(r() * cols.length) | 0]);
          sh.append(l);
        }
      });
    }
  }

  function decorateDesk() {
    drop(deskLayer); deskLayer = null;
    if (!desk) return;
    const a = F.xmas ? piece("belen", nativity) : F.spring ? piece("azahar", azahar) : F.summer ? piece("fan", fan) : null;
    const b = F.grapes ? piece("grapes", grapes) : F.easter ? piece("mona", mona) : F.nou ? piece("mocadora", mocadora) : null;
    if (!a && !b) return;
    deskLayer = document.createElement("div");
    deskLayer.className = "ss-desk";
    deskLayer.setAttribute("aria-hidden", "true");
    if (a) { const s = document.createElement("div"); s.className = "ss-a"; s.append(a); deskLayer.append(s); }
    if (b) { const s = document.createElement("div"); s.className = "ss-b"; s.append(b); deskLayer.append(s); }
    const before = desk.querySelector(".dslot");
    if (before) desk.insertBefore(deskLayer, before); else desk.append(deskLayer);
    watch(deskLayer);
  }

  function decorateSill() {
    drop(sillLayer); sillLayer = null;
    if (!win || !F.reyes) return;
    sillLayer = document.createElement("div");
    sillLayer.className = "ss-sill";
    sillLayer.setAttribute("aria-hidden", "true");
    const shoes = [["#b3261e", "#2a1a14", true], ["#24324a", "#efe9dc", false], ["#6b4528", "#2a1a10", false]];
    sillLayer.innerHTML = shoes.map(([c, s, sh], i) => `<div class="ss-shoe s${i}">${shoe(c, s, sh)}</div>`).join("") +
      `<div class="ss-crown">${crown()}</div>`;
    win.append(sillLayer);
    watch(sillLayer);
  }

  function decorateAir() {
    if (F.summer && !warm) { warm = document.createElement("div"); warm.className = "ss-warm"; document.body.append(warm); }
    if (!F.summer && warm) { warm.remove(); warm = null; }
    if (F.summer) cicada();
  }

  // the cicada, once per visit, quiet, in daylight
  let cicadaDone = false;
  function cicada() {
    if (cicadaDone || F.hr < 9 || F.hr > 21) return;
    cicadaDone = true;
    const sing = () => {
      try {
        const ac = api.ac(); if (!ac || ac.state !== "running") return false;
        for (let k = 0; k < 3; k++) {
          api.burst({ dur: 1.6 + k * 0.5, type: "bandpass", f: 4700 + k * 260, q: 7, vol: 0.022 - k * 0.005, crackle: true, at: 0.3 + k * 0.9 });
        }
        api.burst({ dur: 0.8, type: "bandpass", f: 5200, q: 9, vol: 0.012, crackle: true, at: 3.2 });
      } catch (e) { /* silence */ }
      return true;
    };
    const once = () => { removeEventListener("pointerdown", once, true); try { api.ac(); } catch (e) { /* none */ } setTimeout(sing, 400); };
    addEventListener("pointerdown", once, true);   // sound may only start after a touch
  }

  // ---------- the ninot: burns on the night of 19 March, once ----------
  const CKEY = "seasons.crema";
  function setNinot(n) {
    if (n.classList.contains("burn")) return;
    n.classList.remove("ash", "cool");
    if (!F.crema) return;
    if (Number(api.keep(CKEY, 0)) === F.y) n.classList.add("ash");
  }
  function maybeBurn() {
    const n = made.ninot;
    if (!n || !F || !F.crema || !live() || n.classList.contains("burn") || n.classList.contains("ash")) return;
    if (Number(api.keep(CKEY, 0)) === F.y) { n.classList.add("ash"); return; }
    try { localStorage.setItem(CKEY, String(F.y)); } catch (e) { /* private */ }
    n.classList.add("burn");
    try {
      api.ac();
      for (let i = 0; i < 16; i++) api.burst({ dur: 0.05, type: "highpass", f: 2400 + (i % 3) * 400, vol: 0.09, at: i * 0.085 + Math.random() * 0.03 });
      api.tone(90, 50, 0.4, 0.12, "sine", 0, 1.45);
      for (let k = 0; k < 7; k++) api.burst({ dur: 1.3, f: 1100 + k * 90, q: 0.6, vol: 0.035, crackle: true, at: 1.5 + k * 1.05 });
    } catch (e) { /* no sound */ }
    setTimeout(() => { if (n.classList.contains("burn")) { n.classList.remove("burn"); n.classList.add("ash", "cool"); setTimeout(() => n.classList.remove("cool"), 40000); } }, 10500);
  }

  // ---------- when to run ----------
  api.on("layout", run);
  let rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(run, 250); });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && F) { const f = flags(nowD()); if (JSON.stringify(f, ["xmas", "grapes", "reyes", "fallas", "crema", "easter", "summer", "nou", "autumn", "tots", "spring"]) !== JSON.stringify(F, ["xmas", "grapes", "reyes", "fallas", "crema", "easter", "summer", "nou", "autumn", "tots", "spring"])) run(); }
    still(); maybeBurn();
  });
  api.on("open", still);
  api.on("closed", () => setTimeout(() => { still(); maybeBurn(); }, 60));
  api.on("side", ({ on }) => { sideOn = !!on; still(); });
  // the cremà starts at 20:00: a page left open on the 19th notices
  if (F === null) run();
  const d0 = nowD();
  if (d0.getMonth() === 2 && d0.getDate() === 19 && !F.crema) {
    const at = new Date(d0); at.setHours(20, 0, 5, 0);
    setTimeout(() => { run(); maybeBurn(); }, Math.max(1000, at - d0));
  }
}
