// The pigeons. Drag a sheet or a stapled bundle onto the pigeon at the table and it carries the PDF away
// (share sheet with the file; else download + mail client). A delivered sheet goes back into its book.
// Above it, a dovecote on the balcony: six pigeons, each with a brass plate. The one at the table is on duty;
// after a delivery another one comes down, and the next day the carrier comes back with a letter: a passage
// from another book of the library that answers what was sent (found by word overlap in the PDFs' text).
// Bottom right of the side table: candle, sealing wax and a brass stamp to seal sheets and bundles.
export default function init(api) {
  const { SFX, rooms } = api;
  const pigeon = document.getElementById("pigeon");
  const sideEl = rooms.side, stable = rooms.stable;
  const TEST = (() => { try { return new URLSearchParams(location.search).get("palomas") === "ya"; } catch (e) { return false; } })();
  let HELD = null;

  if (!document.querySelector("link[data-mfont]")) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.dataset.mfont = "";
    l.href = "https://fonts.googleapis.com/css2?family=Caveat:wght@500;600&display=swap";
    document.head.append(l);
  }

  // ---------- the six pigeons ----------
  const BIRDS = [
    { n: "Fermina", k: 1.0, plum: ["#a3a9b2", "#7a8089"], wing: "#b5bbc3", bars: "#454a52", head: "#7d838c", tail: "#5d636c", neck: ["#4f8f86", "#5f7f6e", "#7d6a86"] },
    { n: "Vicent", k: 0.86, plum: ["#5c6068", "#3f434a"], wing: "#6d727b", bars: "#25282d", head: "#4a4e55", tail: "#2f3237", neck: ["#3f7a6c", "#4b5e52", "#6a4f72"] },
    { n: "Remedios", k: 1.1, plum: ["#c9b2a6", "#a88d80"], wing: "#d8c4b8", bars: "#8a4a3a", head: "#b09a90", tail: "#8c7468", neck: ["#b0806a", "#a07868", "#9a7088"] },
    { n: "Pepet", k: 1.18, plum: ["#eeeae4", "#cfcac2"], wing: "#f4f1ec", bars: "#c9c3ba", head: "#e6e2dc", tail: "#bdb8b0", neck: ["#d8d4cc", "#cfd8d0", "#d4ccd8"] },
    { n: "Amparo", k: 1.04, plum: ["#a08a70", "#7c6650"], wing: "#e9e2d6", bars: "#6b5541", head: "#8d775f", tail: "#5f4c3a", neck: ["#6f8f7a", "#7a7a5e", "#8a6a76"] },
    { n: "Toni", k: 0.93, plum: ["#8a95a3", "#66707e"], wing: "#9aa5b3", bars: "#8592a1", head: "#6c7684", tail: "#4b5360", neck: ["#3f8a8f", "#4f7385", "#725f8c"] },
  ];
  const keepArr = (k) => { const v = api.keep(k, []); return Array.isArray(v) ? v : []; };
  // flights: {id, p (pigeon), day, at, codes, pages [[c, p]], t0 (sent title), text, st, n (tries), r (reply), item}
  // st: new (text to read) → find (looking for a reply) → ready (waiting for the next day) → back (letter on the
  // table, pigeon perched by it) → done
  let FL = keepArr("mail.flights").filter((f) => f && typeof f.id === "string" && BIRDS[f.p] && typeof f.st === "string");
  let DUTY = Number(api.keep("mail.duty", 0));
  if (!BIRDS[DUTY]) DUTY = 0;
  const save = () => {
    try { localStorage.setItem("mail.flights", JSON.stringify(FL)); localStorage.setItem("mail.duty", String(DUTY)); }
    catch (e) { /* storage full */ }
  };
  const away = (i) => FL.some((f) => f.p === i && (f.st === "new" || f.st === "find" || f.st === "ready"));
  const perched = (i) => FL.some((f) => f.p === i && f.st === "back");
  const atHome = (i) => i !== DUTY && !away(i) && !perched(i);
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const coo = (k = 1) => { api.tone(380 * k, 300 * k, 0.42, 0.14, "sine", 22); api.tone(360 * k, 290 * k, 0.5, 0.12, "sine", 20, 0.5); };

  function bird(B, uid, letter) {
    return `<svg viewBox="0 0 120 100" aria-hidden="true"><defs>` +
      `<linearGradient id="${uid}n" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${B.neck[0]}"/><stop offset=".55" stop-color="${B.neck[1]}"/><stop offset="1" stop-color="${B.neck[2]}"/></linearGradient>` +
      `<linearGradient id="${uid}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${B.plum[0]}"/><stop offset="1" stop-color="${B.plum[1]}"/></linearGradient></defs>` +
      `<path d="M58 78 L55 93 M55 93 L50 95 M55 93 L58 96 M68 78 L70 93 M70 93 L65 95 M70 93 L74 96" stroke="#c46a6a" stroke-width="2.6" stroke-linecap="round" fill="none"/>` +
      `<path d="M32 58 L4 50 L7 58 L3 64 L34 70 Z" fill="${B.tail}"/>` +
      `<ellipse cx="62" cy="60" rx="34" ry="21" fill="url(#${uid}p)"/>` +
      `<path d="M78 46 Q86 32 84 24 L98 26 Q101 42 93 56 Q86 58 78 46 Z" fill="url(#${uid}n)"/>` +
      `<g class="mw"><path d="M40 48 Q66 32 92 54 Q74 72 42 66 Z" fill="${B.wing}"/><path d="M52 56 Q66 50 80 58 M50 62 Q64 57 78 64" stroke="${B.bars}" stroke-width="3" fill="none" stroke-linecap="round"/></g>` +
      `<g class="mh"><circle cx="92" cy="22" r="11.5" fill="${B.head}"/><circle cx="95.5" cy="19.5" r="2.8" fill="#e8742a"/><circle cx="96" cy="19.5" r="1.2" fill="#111"/>` +
      `<ellipse cx="102" cy="20.5" rx="2.6" ry="1.6" fill="#e9e4dc"/><path d="M102.5 21.5 L113 24.5 L102.5 26 Z" fill="#3a3a3a"/>` +
      (letter ? `<g class="mletter"><rect x="106" y="21" width="16" height="11" rx="1" fill="#efe5cf" stroke="#8a7b60" stroke-width=".8"/><path d="M106 21 L114 27 L122 21" stroke="#8a7b60" stroke-width=".8" fill="none"/><circle cx="114" cy="27" r="2.2" fill="#a51b18"/></g>` : "") +
      `</g></svg>`;
  }

  // the pigeon at the table wears the colours of the one on duty
  const PIG = (() => {
    try {
      const svg = pigeon.querySelector("svg");
      return {
        plum: [...svg.querySelectorAll("#plum stop")], neck: [...svg.querySelectorAll("#neck stop")],
        tail: svg.querySelector(':scope > path[fill="#5d636c"]'), wing: svg.querySelector(".wing path"),
        bars: svg.querySelector(".wing path[stroke]"), head: svg.querySelector(".head circle"),
      };
    } catch (e) { return null; }
  })();
  function dress(B) {
    if (!PIG) return;
    try {
      PIG.plum.forEach((s, i) => s.setAttribute("stop-color", B.plum[i] || B.plum[0]));
      PIG.neck.forEach((s, i) => s.setAttribute("stop-color", B.neck[i] || B.neck[0]));
      if (PIG.tail) PIG.tail.setAttribute("fill", B.tail);
      if (PIG.wing) PIG.wing.setAttribute("fill", B.wing);
      if (PIG.bars) PIG.bars.setAttribute("stroke", B.bars);
      if (PIG.head) PIG.head.setAttribute("fill", B.head);
    } catch (e) { console.warn(e); }
  }

  // ---------- the dovecote on the balcony ----------
  function nest(B, i, cx, cy) {
    return `<g class="mnest" data-i="${i}">` +
      `<rect x="${cx - 21}" y="${cy - 22}" width="42" height="50" fill="transparent"/>` +
      `<path d="M${cx - 12} ${cy + 12} V${cy - 1} A12 12 0 0 1 ${cx + 12} ${cy - 1} V${cy + 12} Z" fill="#0f0905"/>` +
      `<g class="mglint"><circle cx="${cx - 3}" cy="${cy + 4}" r="1.3" fill="#e8742a"/><circle cx="${cx + 3.5}" cy="${cy + 4.4}" r="1.1" fill="#e8742a" opacity=".7"/></g>` +
      `<g class="mpk" style="transform-origin:${cx}px ${cy + 12}px"><g class="mph" style="transform-origin:${cx}px ${cy + 6}px">` +
      `<path d="M${cx - 6} ${cy + 12} Q${cx - 6} ${cy + 3} ${cx} ${cy + 2} Q${cx + 6} ${cy + 3} ${cx + 6} ${cy + 12} Z" fill="${B.neck[0]}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="7" fill="${B.head}"/>` +
      `<circle cx="${cx + 2.6}" cy="${cy - 1.2}" r="1.8" fill="#e8742a"/><circle cx="${cx + 2.9}" cy="${cy - 1.2}" r=".8" fill="#111"/>` +
      `<ellipse cx="${cx + 6.2}" cy="${cy - .4}" rx="1.6" ry="1" fill="#e9e4dc"/><path d="M${cx + 6.5} ${cy + .2} L${cx + 12} ${cy + 1.8} L${cx + 6.5} ${cy + 2.6} Z" fill="#3a3a3a"/>` +
      `</g></g>` +
      `<rect x="${cx - 17}" y="${cy + 12}" width="34" height="4.5" rx="1" fill="#a77b4f"/><rect x="${cx - 17}" y="${cy + 15.5}" width="34" height="1.2" fill="rgba(0,0,0,.35)"/>` +
      `<rect x="${cx - 16}" y="${cy + 19}" width="32" height="8.6" rx="1.2" fill="url(#mdbr)" stroke="#5a4320" stroke-width=".5"/>` +
      `<text x="${cx}" y="${cy + 25.4}" text-anchor="middle" font-family="EB Garamond, Georgia, serif" font-weight="600" font-size="6.3" fill="#3a2a10">${B.n}</text>` +
      `</g>`;
  }
  function doveSVG() {
    let bars = "";
    for (let x = 5; x < 200; x += 11) bars += `<rect x="${x}" y="166" width="2.4" height="36" fill="#1c1a18"/>`;
    let scroll = "";
    for (let x = 16; x < 196; x += 22) scroll += `<circle cx="${x}" cy="184" r="4.2" fill="none" stroke="#1c1a18" stroke-width="1.6"/>`;
    let tiles = "";
    for (let r = 0; r < 4; r++) {
      const y = 16 + r * 9, half = 12 + r * 20;
      tiles += `<path d="M${100 - half} ${y + 4} H${100 + half}" stroke="rgba(0,0,0,.3)" stroke-width="1.2"/>`;
    }
    const holes = BIRDS.map((B, i) => nest(B, i, 50 + (i % 3) * 50, 76 + Math.floor(i / 3) * 48)).join("");
    return `<svg viewBox="0 0 200 222" aria-hidden="true"><defs>` +
      `<linearGradient id="mdw" x1="0" x2="1"><stop offset="0" stop-color="#4c2f1a"/><stop offset=".5" stop-color="#76502f"/><stop offset="1" stop-color="#4a2d18"/></linearGradient>` +
      `<linearGradient id="mdr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a4a2c"/><stop offset="1" stop-color="#6a2e1b"/></linearGradient>` +
      `<linearGradient id="mdbr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d791"/><stop offset=".5" stop-color="#c49a48"/><stop offset="1" stop-color="#8d6c2b"/></linearGradient>` +
      `<linearGradient id="mds" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9c968a"/><stop offset="1" stop-color="#6c675e"/></linearGradient></defs>` +
      `<rect x="93" y="150" width="14" height="54" fill="#3a2414"/>` +
      `<rect x="20" y="44" width="160" height="110" fill="url(#mdw)"/>` +
      `<path d="M52 44V154 M84 44V154 M116 44V154 M148 44V154" stroke="rgba(0,0,0,.28)" stroke-width="1"/>` +
      `<rect x="16" y="150" width="168" height="7" fill="#5b3a21"/>` +
      `<path d="M100 4 L2 52 H198 Z" fill="url(#mdr)"/>${tiles}` +
      `<rect x="0" y="50" width="200" height="6" rx="1" fill="#3e2715"/>` +
      holes +
      `<rect x="0" y="202" width="200" height="11" fill="url(#mds)"/><rect x="0" y="213" width="200" height="6" fill="#4d4942"/>` +
      `<rect x="0" y="162" width="200" height="5" rx="2" fill="#1c1a18"/>${bars}${scroll}` +
      `<rect x="0" y="196" width="200" height="3" fill="#1c1a18"/>` +
      `</svg>`;
  }
  const dove = document.createElement("div");
  dove.className = "mdove";
  dove.innerHTML = doveSVG();
  sideEl.append(dove);
  const nests = [...dove.querySelectorAll(".mnest")];
  function drawDove() { nests.forEach((g, i) => g.classList.toggle("out", !atHome(i))); }
  function placeDove() {
    const s = stable.getBoundingClientRect(), D = s.width || 600;
    const pl = s.left + D / 2 + D * 0.26, pt = s.top + D / 2 - D * 0.56, pw = D * 0.26;
    const above = pt - 10, right = innerWidth - (pl + pw) - 10;
    let w, x, y;
    if (above >= 96) {
      w = Math.min(210, (above - 6) / 1.11, innerWidth * 0.48);
      x = api.clamp(pl + pw / 2 - w / 2, 6, innerWidth - w - 6); y = Math.max(4, pt - 6 - w * 1.11);
    } else if (right >= 96) {
      w = Math.min(210, right - 8); x = innerWidth - w - 12; y = 10;
    } else { w = 96; x = innerWidth - w - 6; y = 4; }
    Object.assign(dove.style, { left: Math.round(x) + "px", top: Math.round(y) + "px", width: Math.round(w) + "px" });
  }
  const PEEKT = new Map();
  function peek(i) {
    const g = nests[i]; if (!g || !atHome(i) || g.classList.contains("pk")) return;
    if (performance.now() - (PEEKT.get(i) || 0) < 900) return;
    g.classList.add("pk"); api.ac(); coo(BIRDS[i].k);
    setTimeout(() => { g.classList.remove("pk"); PEEKT.set(i, performance.now()); }, 1700);
  }
  dove.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const g = e.target.closest && e.target.closest(".mnest"); if (g) peek(Number(g.dataset.i));
  });
  dove.addEventListener("pointerdown", (e) => {
    const g = e.target.closest && e.target.closest(".mnest"); if (g) { e.preventDefault(); peek(Number(g.dataset.i)); }
  });

  // perched on the small tables while a letter waits
  function perch() {
    for (const m of [rooms.mesa, rooms.mesaR]) if (m) m.querySelectorAll(".mperch").forEach((n) => n.remove());
    const f = FL.find((x) => x.st === "back"); if (!f) return;
    const B = BIRDS[f.p];
    [rooms.mesa, rooms.mesaR].forEach((m, k) => {
      if (!m) return;
      const d = document.createElement("div");
      d.className = "mperch"; d.innerHTML = bird(B, "mpc" + k);
      m.append(d);
    });
  }

  // ---------- handing things to the pigeon (unchanged behaviour) ----------
  api.target({ el: pigeon, accept: () => !HELD, drop: (o) => give(o) });

  pigeon.addEventListener("click", () => {
    api.ac();
    if (HELD && HELD.job.blob && !pigeon.classList.contains("fly")) { send(); return; }
    if (!HELD) { coo(BIRDS[DUTY].k); pigeon.classList.remove("peck"); void pigeon.getBoundingClientRect(); pigeon.classList.add("peck"); }
  });
  api.on("side", ({ on }) => {
    if (!on && HELD) { api.unhide(HELD.o.id); HELD = null; pigeon.className = "pigeon"; }
    if (on) { placeDove(); drawDove(); arrive(); }
    wake();
  });
  addEventListener("resize", () => { if (api.SIDE) placeDove(); });

  function give(o) {
    const job = api.prebuild(o); if (!job) return;
    HELD = { o, job };
    api.hide(o.id);
    pigeon.classList.add("hold"); coo(BIRDS[DUTY].k);
    if (job.blob) { send(); return; }   // still inside the drop gesture, so the share sheet may open
    job.p.then(() => { if (HELD && HELD.job === job) { pigeon.classList.add("ready"); coo(BIRDS[DUTY].k); } },
      () => { if (HELD && HELD.job === job) giveBack(true); });
  }
  function giveBack(failed) {
    if (HELD) api.unhide(HELD.o.id);
    HELD = null;
    pigeon.className = "pigeon" + (failed ? " no" : "");
  }
  function fileName(ids) {
    const t = api.items.find((x) => x.id === ids[0]);
    if (ids.length === 1 && t && t.c && t.p) return `${t.c}-p${t.p}.pdf`;
    const d = new Date(), z = (n) => String(n).padStart(2, "0");
    return `grapado-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.pdf`;
  }
  function send() {
    const { o, job } = HELD, ids = api.idsOf(o), name = fileName(ids);
    const text = ids.map((i) => api.label(api.items.find((y) => y.id === i))).filter(Boolean).join("\n");
    const file = new File([job.blob], name, { type: "application/pdf" });
    pigeon.classList.remove("ready"); pigeon.classList.add("fly", "flap"); SFX.flap();
    let shared = null;
    try {
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) shared = navigator.share({ files: [file], title: "Páginas", text });
    } catch (e) { shared = null; }
    if (shared) {
      shared.then(() => delivered(o, job), (err) => {
        if (err && err.name === "AbortError") comeBack();
        else { mailFallback(job.blob, name, text); delivered(o, job); }
      });
    } else {
      mailFallback(job.blob, name, text);
      delivered(o, job);
    }
  }
  function delivered(o) {
    HELD = null;
    const ids = api.idsOf(o);
    try { record(ids); } catch (e) { console.error(e); }
    api.emit("sent", { o, ids });
    api.dropItem(o);
    setTimeout(() => pigeon.classList.remove("hold"), 1200);
    // another pigeon comes down from the dovecote
    setTimeout(() => { dress(BIRDS[DUTY]); drawDove(); pigeon.classList.remove("fly"); }, 2200);
    setTimeout(() => pigeon.classList.remove("flap"), 3400);
  }
  function comeBack() {
    pigeon.classList.remove("fly");
    setTimeout(() => { pigeon.classList.remove("flap"); giveBack(false); }, 1200);
  }
  function mailFallback(blob, name, text) {
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setTimeout(() => {
      location.href = `mailto:?subject=${encodeURIComponent("Páginas")}&body=${encodeURIComponent(text + "\n\n(adjunto: " + name + ")")}`;
    }, 400);
  }

  // what was sent, so the carrier can answer it tomorrow
  function record(ids) {
    const items = ids.map((i) => api.items.find((t) => t.id === i)).filter(Boolean);
    const pages = items.filter((t) => (t.k || "page") === "page" && t.c && t.p).map((t) => [t.c, t.p]);
    const codes = [...new Set(items.map((t) => t.c).filter((c) => c && api.BY[c]))];
    const extra = items.filter((t) => (t.k || "page") !== "page")
      .map((t) => [t.q, t.text, api.label(t)].filter((s) => typeof s === "string").join(" ")).join("\n");
    const first = pages.length ? api.BY[pages[0][0]] : codes.length ? api.BY[codes[0]] : null;
    const carrier = DUTY;
    FL.push({ id: "f" + Date.now().toString(36), p: carrier, day: dayKey(), at: Date.now(), codes, pages: pages.slice(0, 40),
      t0: first ? api.short(first.o) : "", text: extra.slice(0, 4000), st: "new", n: 0 });
    while (FL.length > 40) { const i = FL.findIndex((f) => f.st === "done"); if (i < 0) break; FL.splice(i, 1); }
    let next = (carrier + 1) % BIRDS.length;
    for (let k = 1; k < BIRDS.length; k++) {
      const i = (carrier + k) % BIRDS.length;
      if (!away(i) && !perched(i)) { next = i; break; }
    }
    DUTY = next;
    save(); kick();
  }

  // ---------- reading text out of the PDFs ----------
  const STOP = new Set((
    "para como pero porque cuando donde mientras desde hasta hacia entre sobre tras contra segun sino tambien tampoco aunque ademas antes despues " +
    "luego entonces siempre nunca todo toda todos todas otro otra otros otras mismo misma mismos mismas este esta estos estas esto aquel aquella " +
    "aquellos aquellas cual cuales quien quienes cuyo cuya cuanto cuanta cuantos cuantas mucho mucha muchos muchas poco poca pocos pocas tanto tanta " +
    "tantos tantas algo alguien alguno alguna algunos algunas ninguno ninguna nada nadie cada solo sola solos solas ellos ellas nosotros nosotras " +
    "vosotros usted ustedes suyo suya suyos suyas nuestro nuestra nuestros nuestras vuestro vuestra tuyo tuya mios mias tiene tienen tener tenia " +
    "tenian tenemos tengo habia habian haber hemos habra habria hace hacen hacer hacia hecho hizo hicieron puede pueden poder podria podrian pudo " +
    "debe deben deber debia sera seran seria serian fueron fuera fuese fuesen siendo sido estar estan estaba estaban estoy estamos somos eres eran " +
    "sean bien asi aqui alli ahora manera modo forma veces cosa cosas parte partes dice dicen dicho decir dijo pues bajo cerca dentro fuera lejos " +
    "durante mediante incluso casi tales cualquier cualquiera quizas acaso pagina capitulo vease unos unas tres primer primero primera segundo segunda " +
    "ultimo ultima gran grande grandes mayor menor mejor peor nuevo nueva nuevos nuevas sido cuya ella esto eso esos esas aquello demas mediante " +
    "that this with from have been were they them their there these those which what when where while would could should about into over under " +
    "than then also only such other some more most very much many your yours ours himself herself itself themselves will shall being does done doing " +
    "each every here just like make made upon whom whose because before after again against between both during through until above below once " +
    "same nor cannot said says even though thus therefore however among without within whether either neither another first second last still well"
  ).split(/\s+/));
  const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const stem = (w) => (w.length > 6 ? w.slice(0, 6) : w.length >= 5 && w.endsWith("s") ? w.slice(0, -1) : w);
  function toks(s) {
    const out = [];
    for (const m of fold(String(s || "")).matchAll(/[a-z]{4,}/g)) {
      const w = m[0]; if (w.length > 22 || STOP.has(w)) continue;
      out.push(stem(w));
    }
    return out;
  }
  function profile(text) {
    const tf = new Map();
    for (const s of toks(text)) tf.set(s, (tf.get(s) || 0) + 1);
    return new Map([...tf].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 90).map(([s, n]) => [s, 1 + Math.log(n)]));
  }
  const clean = (s) => s.normalize("NFKC").replace(/\u00ad/g, "")
    .replace(/([a-záéíóúñü])-\n([a-záéíóúñü])/gi, "$1$2").replace(/[ \t]*\n[ \t]*/g, "\n");
  async function pageText(d, p) {
    if (!(p >= 1 && p <= d.numPages)) return "";
    const page = await d.getPage(p);
    const tc = await page.getTextContent();
    let s = "";
    for (const it of tc.items) { if (typeof it.str === "string") s += it.str; if (it.hasEOL) s += "\n"; }
    try { page.cleanup(); } catch (e) { /* fine */ }
    return clean(s);
  }
  async function ownDoc(c, fn) {
    const bytes = await api.fetchPdf(c, () => {}), lib = await api.pdfLib();
    const d = await lib.getDocument({ data: bytes, ...api.pdfOpts() }).promise;
    try { return await fn(d); } finally { api.freeDoc(d); }
  }
  async function withDoc(c, fn) {
    if (api.SIDE) { try { return await fn(await api.pjsDoc(c)); } catch (e) { /* the table closed: read it ourselves */ } }
    return ownDoc(c, fn);
  }
  function windows(s) {
    const flat = s.replace(/\s+/g, " ").trim(); if (flat.length < 120) return [];
    const sents = flat.split(/(?<=[.!?…])\s+(?=[«"“¿¡(—-]?\s?[A-ZÁÉÍÓÚÑÜ])/u);
    const out = [];
    for (let i = 0; i < sents.length; i++) {
      let w = "";
      for (let j = i; j < sents.length && w.length < 300; j++) w += (w ? " " : "") + sents[j];
      if (w.length >= 160 && w.length <= 900) out.push(w);
    }
    return out;
  }

  // ---------- the slow part: idle time, never while hidden or while a book is open ----------
  const WAKE = new Set();
  function wake() { const fs = [...WAKE]; WAKE.clear(); fs.forEach((f) => f()); }
  async function calm() { while (document.hidden || api.READING) await new Promise((r) => WAKE.add(r)); }
  const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 1500 }) : setTimeout(r, 40)));
  api.on("closed", wake);
  let midT = 0, kickT = 0, BUSY = false;
  document.addEventListener("visibilitychange", () => {
    wake();
    if (document.hidden) { clearTimeout(midT); midT = 0; } else { arrive(); armMidnight(); }
  });
  function armMidnight() {
    clearTimeout(midT); midT = 0;
    if (document.hidden || !FL.some((f) => f.st === "ready" || f.st === "new" || f.st === "find")) return;
    const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 5);
    midT = setTimeout(() => { midT = 0; arrive(); armMidnight(); }, Math.min(next - n, 2147483000));
  }
  function kick() { if (!kickT) kickT = setTimeout(() => { kickT = 0; work(); }, 1200); }
  async function work() {
    if (BUSY || !api.CAT) return;
    BUSY = true;
    try {
      for (;;) {
        const f = FL.find((x) => x.st === "new" || x.st === "find"); if (!f) break;
        await calm();
        try {
          if (f.st === "new") await extract(f); else await findReply(f);
        } catch (e) {
          console.warn("mail", e);
          f.n = (f.n || 0) + 1;
          if (f.n >= 3) { if (f.st === "new") { f.st = "find"; f.n = 0; } else { f.r = null; f.st = "ready"; delete f.text; } }
          else await new Promise((r) => setTimeout(r, 4000));
        }
        save();
      }
    } finally { BUSY = false; }
    arrive(); armMidnight();
  }
  async function extract(f) {
    let text = f.text || "";
    const by = new Map();
    for (const [c, p] of f.pages || []) { if (!api.BY[c]) continue; if (!by.has(c)) by.set(c, []); by.get(c).push(p); }
    for (const [c, ps] of by) {
      text += "\n" + await withDoc(c, async (d) => { let s = ""; for (const p of ps.slice(0, 30)) s += "\n" + await pageText(d, p); return s; });
    }
    f.text = text.slice(0, 14000); f.st = "find"; f.n = 0;
  }
  function candidates(f, Q) {
    const CAT = api.CAT, sent = new Set(f.codes || []);
    const stageOf = (c) => CAT.stages.findIndex((s) => Array.isArray(s.codes) && s.codes.includes(c));
    const mine = new Set((f.codes || []).map(stageOf).filter((i) => i >= 0));
    const themes = new Set((f.codes || []).map((c) => api.BY[c] && api.BY[c].t).filter(Boolean));
    const r = api.rnd(api.hash(f.id));
    const scored = CAT.items.filter((x) => x && x.c && !sent.has(x.c)).map((x) => {
      let m = 0;
      for (const s of new Set(toks(`${x.o} ${x.l || ""}`))) m += Q.get(s) || 0;
      const big = (x.b || 0) > 10e6 ? 2.5 : (x.b || 0) > 5e6 ? 1 : 0;
      return { x, same: mine.has(stageOf(x.c)), s: m * 1.5 + (themes.has(x.t) ? 1 : 0) - big + r() * 1.2 };
    }).sort((a, b) => b.s - a.s);
    const A = scored.filter((o) => o.same).map((o) => o.x), B = scored.filter((o) => !o.same).map((o) => o.x);
    // same reading stage first, then the rest
    return [...A.slice(0, 3), ...B.slice(0, 2), ...A.slice(3), ...B.slice(2)];
  }
  async function findReply(f) {
    let Q = profile(f.text || "");
    if (Q.size < 6) {
      const meta = (f.codes || []).map((c) => api.BY[c]).filter(Boolean).map((x) => `${x.o} ${x.l || ""}`).join(" ");
      const M = profile(meta);
      for (const [s, w] of M) if (!Q.has(s)) Q.set(s, w);
    }
    let best = null;
    if (Q.size) {
      const wins = [], seedR = api.rnd(api.hash(f.id + "p"));
      let books = 0, tries = 0;
      for (const x of candidates(f, Q)) {
        if (books >= 5 || tries >= 8) break;
        tries++;
        await calm();
        let got = 0;
        try {
          got = await ownDoc(x.c, async (d) => {
            const n = d.numPages, pick = [];
            if (n <= 40) for (let p = n > 6 ? 2 : 1; p <= n; p++) pick.push(p);
            else {
              const a = 3, b = n - 2, step = (b - a) / 40, off = seedR() * step;
              for (let i = 0; i < 40; i++) pick.push(Math.min(b, Math.round(a + off + i * step)));
            }
            let k = 0, empty = 0;
            for (const p of [...new Set(pick)]) {
              await idle(); await calm();
              const s = await pageText(d, p);
              if (s.replace(/\s/g, "").length < 80) { if (++empty >= 6 && k === 0) break; continue; }
              for (const w of windows(s)) { wins.push({ c: x.c, pg: p, q: w, st: new Set(toks(w)) }); k++; }
            }
            return k;
          });
        } catch (e) { console.warn("mail scan", x.c, e); }
        if (got) books++;
      }
      const df = new Map();
      for (const w of wins) for (const s of w.st) if (Q.has(s)) df.set(s, (df.get(s) || 0) + 1);
      const N = wins.length, idf = (s) => Math.log(1 + N / (df.get(s) || 1));
      let bs = 0;
      for (const w of wins) {
        let sc = 0, hits = 0;
        for (const s of w.st) { const q = Q.get(s); if (q) { sc += q * idf(s); hits++; } }
        if (hits < 2) sc *= 0.5;
        sc /= Math.sqrt(1 + w.st.size / 40);
        if (!/^[«"“¿¡(—-]?\s?[A-ZÁÉÍÓÚÑÜ]/u.test(w.q)) sc *= 0.75;
        if (sc > bs) { bs = sc; best = w; }
      }
      if (best) {
        const shared = [...best.st].filter((s) => Q.has(s)).sort((a, b) => Q.get(b) * idf(b) - Q.get(a) * idf(a));
        const surf = new Map();
        for (const m of best.q.matchAll(/\p{L}+/gu)) {
          const w = fold(m[0]); if (w.length < 4 || STOP.has(w)) continue;
          const s = stem(w); if (!surf.has(s)) surf.set(s, m[0].toLowerCase());
        }
        const x = api.BY[best.c] || {};
        best = { c: best.c, pg: best.pg, q: trimQ(best.q), a: x.a || "", o: x.o || "", w: shared.slice(0, 2).map((s) => surf.get(s)).filter(Boolean) };
      }
    }
    f.r = best; f.st = "ready"; f.n = 0; delete f.text;
  }
  function trimQ(s, max = 520) {
    s = s.replace(/\s+/g, " ").trim();
    if (s.length <= max) return s;
    const cut = s.slice(0, max), k = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
    return k > max * 0.5 ? cut.slice(0, k + 1) : cut.slice(0, cut.lastIndexOf(" ")) + "…";
  }

  // ---------- the carrier comes back ----------
  function arrive() {
    if (!api.CAT) return;
    const today = dayKey();
    let any = false;
    for (const f of FL) {
      if (f.st !== "ready" || !(TEST || today > f.day)) continue;
      const r = f.r || {};
      const id = "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      const fly = api.SIDE;
      if (fly) api.hide(id);
      api.addItem({ id, k: "reply", f: f.id, n: f.p, d: today, t0: f.t0 || "", c: r.c || "", pg: r.pg || 0, q: r.q || "", a: r.a || "", o: r.o || "", w: r.w || [] });
      f.st = "back"; f.item = id; any = true;
      if (fly) flyIn(BIRDS[f.p], () => api.unhide(id));
    }
    if (any) { save(); perch(); drawDove(); }
  }
  function flyIn(B, done) {
    const el = document.createElement("div");
    el.className = "mflyer";
    const w = Math.round((stable.offsetWidth || 500) * 0.2);
    el.style.width = w + "px";
    el.innerHTML = bird(B, "mfy", true);
    sideEl.append(el);
    const s = stable.getBoundingClientRect(), tx = s.left + s.width * 0.5 - w / 2, ty = s.top + s.height * 0.42 - w * 0.4;
    const sx = innerWidth + 30, sy = -w;
    const dv = dove.getBoundingClientRect(), hx = dv.left + dv.width / 2 - w / 2, hy = dv.top + dv.height * 0.3 - w * 0.4;
    SFX.flap();
    const a = el.animate([{ transform: `translate(${sx}px, ${sy}px) scale(.5)` }, { transform: `translate(${tx}px, ${ty}px) scale(1)` }],
      { duration: 1100, easing: "cubic-bezier(.3,.6,.3,1)", fill: "forwards" });
    a.onfinish = () => {
      try { done(); } catch (e) { console.error(e); }
      coo(B.k);
      const l = el.querySelector(".mletter"); if (l) l.remove();
      setTimeout(() => {
        SFX.flap();
        el.animate([{ transform: `translate(${tx}px, ${ty}px) scale(1)` }, { transform: `translate(${hx}px, ${hy}px) scale(.3)`, opacity: 0.4 }],
          { duration: 900, easing: "ease-in", fill: "forwards" }).onfinish = () => el.remove();
      }, 600);
    };
  }
  function settle(t) {
    const f = FL.find((x) => x.id === t.f || (x.item && x.item === t.id));
    if (f && f.st === "back") { f.st = "done"; save(); perch(); drawDove(); }
  }
  api.on("dropped", ({ ids }) => {
    if (!Array.isArray(ids)) return;
    let ch = false;
    for (const f of FL) if (f.st === "back" && ids.includes(f.item)) { f.st = "done"; ch = true; }
    if (ch) { save(); perch(); drawDove(); }
  });

  // ---------- the letter ----------
  function letter(t) {
    const r = api.rnd(api.hash(t.id + "L")), pick = (a) => a[Math.floor(r() * a.length)];
    const B = BIRDS[t.n] || BIRDS[0];
    const T = t.t0 ? `«${t.t0}»` : "";
    const open = T ? pick([`Lo de ${T} ya está entregado.`, `Entregué lo de ${T} sin novedad.`, `Ya dejé lo de ${T} donde tocaba.`,
      `Lo de ${T} llegó bien, aunque con viento de cara todo el camino.`]) : pick(["Ya entregué lo que me diste.", "Lo tuyo ya está entregado."]);
    let date = "";
    try { const [y, m, d] = String(t.d).split("-").map(Number); date = new Date(y, m - 1, d).toLocaleDateString("es-ES", { day: "numeric", month: "long" }); } catch (e) { date = ""; }
    const P = { date, sig: B.n, close: pick(["Un abrazo,", "Hasta la próxima,", "Me vuelvo al palomar.", "Cuídate,"]) };
    if (t.q) {
      P.intro = open + " " + pick(["A la vuelta me acordé de otro libro tuyo que dice algo parecido. Te copio el trozo:",
        "Por el camino me vino a la cabeza esto, que lo tienes en la estantería:",
        "Esta noche he estado mirando tus libros y creo que este le contesta:",
        "No sé si lo habrás leído, pero en tu estantería hay un párrafo que va de lo mismo:"]);
      P.quote = t.q;
      const o = String(t.o || ""), oo = o.length > 90 ? o.slice(0, 88).trim() + "…" : o;
      P.cite = `${t.a ? t.a + ", " : ""}«${oo}», p. ${t.pg}`;
      const w = Array.isArray(t.w) ? t.w : [];
      P.ps = w.length >= 2 ? `P. D.: Los dos hablan de «${w[0]}» y de «${w[1]}», por si no te habías fijado.`
        : w.length === 1 ? `P. D.: Fíjate en lo de «${w[0]}».`
        : pick(["P. D.: Si te sobra pan, ya sabes dónde estoy.", "P. D.: Arriba hacía un frío que pelaba.", ""]);
    } else {
      P.intro = open + " Busqué en tus libros algo que le respondiera y esta vez no di con nada. Otra vez será.";
      P.ps = pick(["P. D.: Si te sobra pan, ya sabes dónde estoy.", ""]);
    }
    return P;
  }
  const esc = api.esc;
  function body(P) {
    return `<p class="mdate">${esc(P.date)}</p><p class="mhand">${esc(P.intro)}</p>` +
      (P.quote ? `<blockquote class="mq">«${esc(P.quote)}»</blockquote><p class="mcite">${esc(P.cite)}</p>` : "") +
      `<p class="mhand mclose">${esc(P.close)}</p><p class="msig">${esc(P.sig)}</p>` +
      (P.ps ? `<p class="mhand mps">${esc(P.ps)}</p>` : "");
  }
  let LV = null;
  function openLetter(t) {
    if (LV) return;
    const P = letter(t);
    if (!t.read) { t.read = true; settle(t); api.itemsChanged(); }
    const W = Math.round(Math.min(innerWidth * 0.9, innerHeight * 0.88 * 0.707, 560)), H = Math.round(W / 0.707), h3 = H / 3;
    const inner = (k) => `<div class="mlv-in" style="height:${H}px;top:${(-k * h3).toFixed(1)}px">${body(P)}</div>`;
    const v = document.createElement("div");
    v.className = "mlv";
    v.innerHTML = `<div class="mlv-sheet" style="--lw:${W}px;width:${W}px;height:${H}px">` +
      `<div class="mlv-p mid" style="top:${h3.toFixed(1)}px;height:${h3.toFixed(1)}px">${inner(1)}</div>` +
      `<div class="mlv-f f2" style="top:${(2 * h3).toFixed(1)}px;height:${h3.toFixed(1)}px"><div class="mlv-p">${inner(2)}</div><div class="mlv-p bk"></div></div>` +
      `<div class="mlv-f f0" style="top:0;height:${h3.toFixed(1)}px"><div class="mlv-p">${inner(0)}</div><div class="mlv-p bk"></div></div></div>`;
    document.body.append(v);
    LV = v;
    const sh = v.querySelector(".mlv-sheet");
    sh.animate([{ transform: "translateY(40px) scale(.55)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, easing: "cubic-bezier(.2,.8,.3,1)" });
    v.querySelector(".f0").animate([{ transform: "rotateX(-177deg)" }, { transform: "rotateX(0deg)" }], { duration: 560, delay: 280, easing: "cubic-bezier(.4,.1,.3,1)", fill: "backwards" });
    v.querySelector(".f2").animate([{ transform: "rotateX(178deg)" }, { transform: "rotateX(0deg)" }], { duration: 560, delay: 720, easing: "cubic-bezier(.4,.1,.3,1)", fill: "backwards" });
    setTimeout(() => SFX.rustle(), 300); setTimeout(() => SFX.rustle(), 740);
    const close = api.openView(() => { v.classList.add("out"); setTimeout(() => v.remove(), 260); if (LV === v) LV = null; });
    v.addEventListener("click", () => close());
  }

  // reply sheets: a folded letter in an envelope with the pigeon's wax seal
  api.register("reply", {
    aspect: () => 1.42,
    html: (t) => {
      const B = BIRDS[t.n] || BIRDS[0];
      const seal = sealURL(t.read ? 2 : 1, api.hash(t.id), B.n[0]);
      return `<div class="paper mrep${t.read ? " op" : ""}" data-id="${t.id}" style="aspect-ratio:1.42">` +
        `<svg viewBox="0 0 142 100" preserveAspectRatio="none" aria-hidden="true">` +
        (t.read
          ? `<path d="M0 0 L71 56 L142 0 Z" fill="rgba(60,40,20,.22)"/><path d="M0 0 L71 -42 L142 0 Z" fill="#e3d4b2" stroke="rgba(90,60,30,.35)" stroke-width=".8"/>` +
            `<rect x="14" y="-24" width="114" height="30" fill="#f1e8d4" stroke="rgba(90,60,30,.2)" stroke-width=".6"/>`
          : `<path d="M0 0 L71 58 L142 0" fill="#ebdfc2" stroke="rgba(90,60,30,.4)" stroke-width="1"/>`) +
        `<path d="M0 100 L60 48 M142 100 L82 48" stroke="rgba(90,60,30,.25)" stroke-width=".8" fill="none"/></svg>` +
        `<i class="mrep-s" style="background-image:url(${seal})"></i></div>`;
    },
    label: (t) => {
      const B = BIRDS[t.n] || BIRDS[0];
      return t.q ? `Carta de ${B.n}: ${t.a ? t.a + ", " : ""}«${t.o}», p. ${t.pg}` : `Carta de ${B.n}`;
    },
    tap: (t) => { if (!TAPWAX) openLetter(t); },
    pdf: async ({ out, t, L }) => replyPdf(out, t, L),
  });

  const WIN = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
  const wa = (s) => [...String(s || "").normalize("NFC").replace(/[\t\r\n]+/g, " ").replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl")]
    .filter((ch) => { const c = ch.codePointAt(0); return (c >= 32 && c <= 126) || (c >= 160 && c <= 255) || WIN.has(ch); }).join("");
  function wrap(text, font, size, maxW) {
    const lines = []; let line = "";
    for (const w of wa(text).split(/\s+/).filter(Boolean)) {
      const tryL = line ? line + " " + w : w;
      if (line && font.widthOfTextAtSize(tryL, size) > maxW) { lines.push(line); line = w; } else line = tryL;
    }
    if (line) lines.push(line);
    return lines;
  }
  async function replyPdf(out, t, L) {
    const P = letter(t);
    const W = 595.28, H = 841.89, page = out.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: L.rgb(0.972, 0.948, 0.892) });
    const R = await out.embedFont(L.StandardFonts.TimesRoman), I = await out.embedFont(L.StandardFonts.TimesRomanItalic);
    const ink = L.rgb(0.16, 0.14, 0.22), brown = L.rgb(0.2, 0.15, 0.1), x0 = 80, mw = W - 160;
    let y = H - 84;
    const right = (s, f, size) => { const v = wa(s); page.drawText(v, { x: x0 + mw - f.widthOfTextAtSize(v, size), y, size, font: f, color: brown }); };
    const para = (s, f, size, lead, x = x0, w = mw, color = ink) => {
      for (const l of wrap(s, f, size, w)) { page.drawText(l, { x, y, size, font: f, color }); y -= lead; }
    };
    if (P.date) { right(P.date, I, 11.5); y -= 44; }
    para(P.intro, R, 13, 19.5);
    if (P.quote) {
      y -= 14;
      para(`«${P.quote}»`, I, 12, 17.5, x0 + 24, mw - 48, brown);
      y -= 4; right("— " + P.cite, R, 10.5); y -= 30;
    } else y -= 16;
    para(P.close, R, 13, 19.5); y -= 18;
    page.drawText(wa(P.sig), { x: x0 + mw * 0.52, y, size: 26, font: I, color: ink }); y -= 46;
    if (P.ps) para(P.ps, R, 11.5, 17);
  }

  // ---------- the wax seal ----------
  const SEALS = new Map(), PNGS = new Map();
  function sealCanvas(st, seed, glyph, px) {
    const c = document.createElement("canvas"); c.width = c.height = px;
    const g = c.getContext("2d"), R = px * 0.42, cx = px / 2, cy = px / 2, r = api.rnd(seed >>> 0);
    const a1 = r() * 6.28, a2 = r() * 6.28, bumps = [0, 1, 2, 3, 4, 5].map(() => [r() * 6.28, r() * 0.07]);
    const rad = (t) => R * (0.9 + 0.045 * Math.sin(3 * t + a1) + 0.035 * Math.sin(5 * t + a2) +
      bumps.reduce((s, [p, h]) => s + h * Math.max(0, Math.cos(t - p)) ** 10, 0));
    const blob = () => {
      g.beginPath();
      for (let i = 0; i <= 72; i++) { const t = (i / 72) * Math.PI * 2, q = rad(t); g[i ? "lineTo" : "moveTo"](cx + Math.cos(t) * q, cy + Math.sin(t) * q); }
      g.closePath();
    };
    g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = px * 0.04; g.shadowOffsetY = px * 0.02;
    blob(); g.fillStyle = "#7d1012"; g.fill(); g.restore();
    const gr = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.08, cx, cy, R * 1.05);
    gr.addColorStop(0, "#e2564c"); gr.addColorStop(0.35, "#b81f1e"); gr.addColorStop(0.8, "#8a1214"); gr.addColorStop(1, "#5e0a0c");
    blob(); g.fillStyle = gr; g.fill();
    if (st === 0) {
      g.fillStyle = "rgba(255,232,220,.5)";
      g.beginPath(); g.ellipse(cx - R * 0.32, cy - R * 0.38, R * 0.3, R * 0.15, -0.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,232,220,.25)";
      g.beginPath(); g.ellipse(cx + R * 0.35, cy + R * 0.3, R * 0.12, R * 0.06, -0.6, 0, Math.PI * 2); g.fill();
      return c;
    }
    const ri = R * 0.68;
    const gi = g.createLinearGradient(cx - ri, cy - ri, cx + ri, cy + ri);
    gi.addColorStop(0, "#5f0b0d"); gi.addColorStop(0.55, "#981818"); gi.addColorStop(1, "#c02f2a");
    g.beginPath(); g.arc(cx, cy, ri, 0, Math.PI * 2); g.fillStyle = gi; g.fill();
    const rim = g.createLinearGradient(cx - ri, cy - ri, cx + ri, cy + ri);
    rim.addColorStop(0, "rgba(40,0,0,.75)"); rim.addColorStop(1, "rgba(255,170,150,.6)");
    g.lineWidth = R * 0.07; g.strokeStyle = rim; g.stroke();
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2, x = cx + Math.cos(a) * ri * 0.84, y = cy + Math.sin(a) * ri * 0.84;
      g.fillStyle = "rgba(255,160,140,.45)"; g.beginPath(); g.arc(x + R * 0.012, y + R * 0.012, R * 0.024, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(50,0,0,.6)"; g.beginPath(); g.arc(x - R * 0.01, y - R * 0.01, R * 0.02, 0, Math.PI * 2); g.fill();
    }
    g.font = `italic 400 ${Math.round(R * 1.0)}px "EB Garamond", Georgia, serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    const gy = cy + R * 0.04;
    g.fillStyle = "rgba(255,160,140,.55)"; g.fillText(glyph, cx + R * 0.035, gy + R * 0.035);
    g.fillStyle = "rgba(45,0,0,.7)"; g.fillText(glyph, cx - R * 0.03, gy - R * 0.03);
    g.fillStyle = "#a41d1c"; g.fillText(glyph, cx, gy);
    g.strokeStyle = "rgba(255,220,205,.32)"; g.lineWidth = R * 0.05;
    g.beginPath(); g.arc(cx, cy, R * 0.82, 3.5, 4.6); g.stroke();
    if (st === 2) {
      g.strokeStyle = "rgba(25,0,0,.85)"; g.lineWidth = Math.max(1, px * 0.014);
      g.beginPath(); g.moveTo(cx - R, cy - R * 0.15);
      for (let i = 1; i <= 6; i++) g.lineTo(cx - R + (i / 6) * 2 * R, cy - R * 0.15 + (i / 6) * R * 0.4 + (r() - 0.5) * R * 0.22);
      g.stroke();
    }
    return c;
  }
  function sealURL(st, seed, glyph = "L") {
    const k = `${st}|${seed}|${glyph}`;
    if (!SEALS.has(k)) { try { SEALS.set(k, sealCanvas(st, seed, glyph, 128).toDataURL()); } catch (e) { return ""; } }
    return SEALS.get(k);
  }
  async function sealPng(st, seed) {
    const k = `${st}|${seed}`;
    if (!PNGS.has(k)) {
      PNGS.set(k, new Promise((res, rej) => sealCanvas(st, seed, "L", 256).toBlob((b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a)), rej) : rej(new Error("png"))), "image/png")));
      PNGS.get(k).catch(() => PNGS.delete(k));
    }
    return PNGS.get(k);
  }
  try {
    if (document.fonts && document.fonts.load) {
      document.fonts.load('italic 400 48px "EB Garamond"').then(() => { SEALS.clear(); PNGS.clear(); if (api.SIDE) api.renderItems(); }, () => {});
    }
  } catch (e) { /* no font loading API */ }

  const okSeal = (s) => !!s && typeof s === "object" && isFinite(s.x) && isFinite(s.y);
  // the object whose seal shows on this table item: the item itself, or the top sheet of a bundle
  function sealHolder(o) {
    if (!o) return null;
    if (okSeal(o.seal)) return o;
    if (o.ids) { const t = api.items.find((x) => x.id === o.ids[0]); if (t && okSeal(t.seal)) return t; }
    return null;
  }
  api.on("items", () => {
    for (const el of stable.querySelectorAll(":scope > .it")) {
      const h = sealHolder(api.thingOf(el.dataset.id)); if (!h) continue;
      const s = h.seal, i = document.createElement("i");
      i.className = "mwax";
      i.style.left = (s.x * 100).toFixed(1) + "%"; i.style.top = (s.y * 100).toFixed(1) + "%";
      i.style.setProperty("--wr", (Number(s.r) || 0) + "deg");
      i.style.backgroundImage = `url(${sealURL(s.st ? 1 : 0, Number(s.s) || 1)})`;
      el.append(i);
    }
  });

  // sealed PDFs: the seal goes on the page of the sealed sheet (the first page for a sealed bundle)
  const PGI = new WeakMap();
  api.pdfHook.page.push(async ({ out, page, t }) => {
    if (!t) return;
    let m = PGI.get(out); if (!m) { m = new Map(); PGI.set(out, m); }
    if (!m.has(t.id)) m.set(t.id, out.getPages().indexOf(page));
  });
  api.pdfHook.done.push(async ({ out, ids, o }) => {
    const m = PGI.get(out) || new Map(), list = [];
    if (o && okSeal(o.seal)) list.push([o.ids ? 0 : (m.get(o.id) ?? 0), o.seal]);
    for (const id of ids || []) {
      const t = api.items.find((x) => x.id === id);
      if (t && t !== o && okSeal(t.seal)) list.push([m.get(id) ?? 0, t.seal]);
    }
    for (const [i, s] of list) {
      try {
        const pg = out.getPage(api.clamp(i < 0 ? 0 : i, 0, out.getPageCount() - 1));
        const img = await out.embedPng(await sealPng(s.st ? 1 : 0, Number(s.s) || 1));
        const box = pg.getCropBox ? pg.getCropBox() : { x: 0, y: 0, ...pg.getSize() };
        const d = (Math.min(box.width, box.height * 0.75) * 0.15) / 0.84;
        const cx = box.x + api.clamp(s.x, 0, 1) * box.width, cy = box.y + (1 - api.clamp(s.y, 0, 1)) * box.height;
        pg.drawImage(img, { x: cx - d / 2, y: cy - d / 2, width: d, height: d });
      } catch (e) { console.warn("seal pdf", e); }
    }
  });

  // the kit: candle, stick of wax, brass stamp
  const kitSlot = api.slot("side-br");
  const kit = document.createElement("div");
  kit.className = "mwx";
  kit.innerHTML =
    `<div class="mwx-candle"><svg viewBox="0 0 44 84" aria-hidden="true"><defs>` +
    `<radialGradient id="mwgl"><stop offset="0" stop-color="rgba(255,214,140,.55)"/><stop offset="1" stop-color="rgba(255,190,100,0)"/></radialGradient>` +
    `<linearGradient id="mwbr" x1="0" x2="1"><stop offset="0" stop-color="#6d5426"/><stop offset=".5" stop-color="#e6c87e"/><stop offset="1" stop-color="#6d5426"/></linearGradient>` +
    `<linearGradient id="mwfl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7d6"/><stop offset=".55" stop-color="#ffc24a"/><stop offset="1" stop-color="#e8641c"/></linearGradient></defs>` +
    `<circle cx="22" cy="22" r="22" fill="url(#mwgl)"/>` +
    `<path d="M39 77 q9 -2 4 -9" stroke="url(#mwbr)" stroke-width="2.6" fill="none"/>` +
    `<ellipse cx="22" cy="78" rx="20" ry="5.4" fill="url(#mwbr)"/><ellipse cx="22" cy="76.6" rx="15.5" ry="3.4" fill="#8a6a30"/>` +
    `<rect x="16.5" y="69" width="11" height="8" rx="1" fill="url(#mwbr)"/>` +
    `<path d="M16 37 Q22 34.5 28 37 V70 H16 Z" fill="#efe3c6"/><path d="M24 37 V70 H28 V37 Z" fill="rgba(0,0,0,.13)"/>` +
    `<path d="M17 37.5 q-1.2 6 0 9.5 q1.2 1.6 1.6 -1 V38 Z" fill="#e4d6b4"/>` +
    `<path d="M22 36.5 q.6 -2.5 -.3 -4.5" stroke="#2a1d12" stroke-width="1.2" fill="none"/>` +
    `<g class="mflame"><path d="M22 32 C16 26 18.5 18 22 10 C25.5 18 28 26 22 32 Z" fill="url(#mwfl)"/>` +
    `<path d="M22 31 C19.8 28 20.4 24.5 22 21.5 C23.6 24.5 24.2 28 22 31 Z" fill="#8fb8ff" opacity=".6"/></g></svg></div>` +
    `<div class="mwx-wax"><svg viewBox="0 0 100 16" aria-hidden="true"><defs>` +
    `<linearGradient id="mwxg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d43a30"/><stop offset=".45" stop-color="#a51b18"/><stop offset="1" stop-color="#5e0c0b"/></linearGradient>` +
    `<linearGradient id="mwxb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d791"/><stop offset=".5" stop-color="#c49a48"/><stop offset="1" stop-color="#8d6c2b"/></linearGradient></defs>` +
    `<path d="M7 3.5 H96 Q98.5 3.5 98.5 6 V10 Q98.5 12.5 96 12.5 H7 Q2.5 12.5 2 8 Q2.5 3.5 7 3.5 Z" fill="url(#mwxg)"/>` +
    `<rect x="70" y="3.5" width="10" height="9" fill="url(#mwxb)"/><path d="M8 5 H95" stroke="rgba(255,220,200,.3)" stroke-width="1"/>` +
    `<g class="mhot"><ellipse cx="5" cy="8" rx="4.2" ry="4.7" fill="#ee5646"/><ellipse cx="4" cy="6.2" rx="1.7" ry="1" fill="rgba(255,236,222,.85)"/>` +
    `<path d="M3.4 11.8 Q4.4 16 5 17.6 Q5.8 16 6.1 11.8 Z" fill="#c62c24"/></g></svg></div>` +
    `<div class="mwx-stamp"><svg viewBox="0 0 30 72" aria-hidden="true"><defs>` +
    `<linearGradient id="mwsb" x1="0" x2="1"><stop offset="0" stop-color="#6d5426"/><stop offset=".45" stop-color="#ead08a"/><stop offset="1" stop-color="#7a5e28"/></linearGradient>` +
    `<linearGradient id="mwsw" x1="0" x2="1"><stop offset="0" stop-color="#24160c"/><stop offset=".4" stop-color="#6b4528"/><stop offset="1" stop-color="#341f11"/></linearGradient></defs>` +
    `<path d="M15 1 C22 1 24 7 22 12 C20.5 16 18.5 18 19 22 C19.6 27 23 30 22 36 C21.5 39 8.5 39 8 36 C7 30 10.4 27 11 22 C11.5 18 9.5 16 8 12 C6 7 8 1 15 1 Z" fill="url(#mwsw)"/>` +
    `<path d="M12 4 C10 8 11 12 12.5 15" stroke="rgba(255,230,200,.25)" stroke-width="1.4" fill="none"/>` +
    `<rect x="7.5" y="36" width="15" height="5" rx="1.2" fill="url(#mwsb)"/><path d="M10 41 H20 L19 56 H11 Z" fill="url(#mwsb)"/>` +
    `<path d="M5 56 H25 Q27 56 27 58 V64 Q27 66 25 66 H5 Q3 66 3 64 V58 Q3 56 5 56 Z" fill="url(#mwsb)"/>` +
    `<rect x="3" y="65" width="24" height="2.4" rx="1" fill="#5a4320"/></svg></div>`;
  if (kitSlot) kitSlot.append(kit);
  const flame = kit.querySelector(".mflame"), wax = kit.querySelector(".mwx-wax"), stamp = kit.querySelector(".mwx-stamp");
  const hot = kit.querySelector(".mhot");
  let heat = 0, heatAt = 0;
  const heatNow = () => Math.max(0, heat - (performance.now() - heatAt) / 9000);
  function showHeat(h, cooling) {
    hot.style.transition = "none"; hot.style.opacity = h.toFixed(3);
    if (cooling && h > 0) { void hot.getBoundingClientRect(); hot.style.transition = `opacity ${(h * 9).toFixed(1)}s linear`; hot.style.opacity = "0"; }
  }
  showHeat(0);

  function draggable(el, h) {
    let d = null;
    el.addEventListener("pointerdown", (e) => {
      if (d) return;
      e.preventDefault(); e.stopPropagation(); api.ac();
      d = { id: e.pointerId, sx: e.clientX, sy: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* pointer gone */ }
      el.style.transition = "rotate .25s"; el.classList.add("drag");
      try { if (h.start) h.start(e); } catch (err) { console.error(err); }
    });
    el.addEventListener("pointermove", (e) => {
      if (!d || e.pointerId !== d.id) return;
      el.style.translate = `${e.clientX - d.sx}px ${e.clientY - d.sy}px`;
    });
    const end = (e) => {
      if (!d || e.pointerId !== d.id) return;
      d = null; el.classList.remove("drag");
      let wait = 0;
      try { wait = h.end(e.type === "pointercancel") || 0; } catch (err) { console.error(err); }
      setTimeout(() => { el.style.transition = "translate .5s cubic-bezier(.3,.7,.3,1), rotate .3s"; el.style.translate = "0px 0px"; }, wait);
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }
  function itemAt(x, y) {
    for (const n of document.elementsFromPoint(x, y)) {
      const it = n.closest && n.closest("#stable .it"); if (it) return it;
    }
    return null;
  }
  function tipOf(el) {
    const r = el.getBoundingClientRect(), w = el.offsetWidth;
    const a = (parseFloat(getComputedStyle(el).rotate) || 0) * Math.PI / 180, lx = -w / 2 + w * 0.04;
    return { x: r.left + r.width / 2 + lx * Math.cos(a), y: r.top + r.height / 2 + lx * Math.sin(a) };
  }
  function drip(p) {
    const d = document.createElement("i");
    d.className = "mdrop"; d.style.left = p.x + "px"; d.style.top = p.y + "px";
    sideEl.append(d);
    const fall = 26 + Math.random() * 30;
    d.animate([{ transform: "translateY(0) scale(.6)", opacity: 1 }, { transform: `translateY(${fall}px) scale(1, 1.25)`, opacity: 1, offset: 0.85 },
      { transform: `translateY(${fall + 2}px) scale(1.7, .45)`, opacity: 0 }], { duration: 560, easing: "cubic-bezier(.5,0,.9,.6)" }).onfinish = () => d.remove();
  }
  let raf = 0, last = 0, lastDrip = 0, lastHiss = 0;
  function melt(now) {
    const dt = Math.min(64, now - last); last = now;
    const tp = tipOf(wax), fr = flame.getBoundingClientRect();
    const inF = Math.hypot(tp.x - (fr.left + fr.width / 2), tp.y - (fr.top + fr.height * 0.5)) < Math.max(16, fr.height * 0.85);
    let h = heatNow();
    if (inF) h = Math.min(1, h + dt / 1600);
    heat = h; heatAt = now;
    showHeat(h);
    kit.classList.toggle("melt", inF);
    if (inF && now - lastHiss > 280) { lastHiss = now; api.burst({ dur: 0.16, type: "highpass", f: 4200, vol: 0.025, crackle: true }); }
    if (h > 0.55 && now - lastDrip > (inF ? 420 : 1300)) { lastDrip = now; drip(tp); }
    raf = requestAnimationFrame(melt);
  }
  draggable(wax, {
    start() { heat = heatNow(); heatAt = performance.now(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(melt); },
    end(cancel) {
      cancelAnimationFrame(raf); raf = 0; kit.classList.remove("melt");
      let h = heatNow();
      const tp = tipOf(wax), el = cancel ? null : itemAt(tp.x, tp.y);
      if (el && h >= 0.45 && putBlob(el, tp)) h = Math.max(0, h - 0.3);
      heat = h; heatAt = performance.now();
      showHeat(h, true);
      return 0;
    },
  });
  function localPt(el, pt) {
    const r = el.getBoundingClientRect(), w = el.offsetWidth || 1, h = el.offsetHeight || 1;
    const o = api.thingOf(el.dataset.id), a = -((o && Number(o.r)) || 0) * Math.PI / 180;
    const dx = pt.x - (r.left + r.width / 2), dy = pt.y - (r.top + r.height / 2);
    return { x: api.clamp(0.5 + (dx * Math.cos(a) - dy * Math.sin(a)) / w, 0.06, 0.94), y: api.clamp(0.5 + (dx * Math.sin(a) + dy * Math.cos(a)) / h, 0.04, 0.96) };
  }
  function putBlob(el, pt) {
    const o = api.thingOf(el.dataset.id); if (!o || sealHolder(o)) return false;
    const p = localPt(el, pt);
    o.seal = { x: +p.x.toFixed(3), y: +p.y.toFixed(3), st: 0, s: (Math.random() * 1e9) | 0, r: Math.round(Math.random() * 40 - 20) };
    api.itemsChanged(); api.bump();
    api.tone(190, 90, 0.16, 0.12, "triangle"); api.burst({ dur: 0.12, type: "lowpass", f: 700, vol: 0.1 });
    return true;
  }
  draggable(stamp, {
    end(cancel) {
      if (cancel) return 0;
      const r = stamp.getBoundingClientRect(), pt = { x: r.left + r.width / 2, y: r.top + r.height * 0.93 };
      const el = itemAt(pt.x, pt.y); if (!el) return 0;
      const h = sealHolder(api.thingOf(el.dataset.id)), mw = el.querySelector(":scope > .mwax");
      if (!h || !mw) { api.burst({ dur: 0.04, type: "highpass", f: 2500, vol: 0.12 }); return 0; }
      const sr = mw.getBoundingClientRect(), sx = sr.left + sr.width / 2, sy = sr.top + sr.height / 2;
      if (Math.hypot(sx - pt.x, sy - pt.y) > Math.max(sr.width * 1.4, 22)) { api.burst({ dur: 0.04, type: "highpass", f: 2500, vol: 0.12 }); return 0; }
      // centre the stamp on the blob and press
      const cur = (stamp.style.translate || "0px 0px").split(" ").map(parseFloat);
      stamp.style.transition = "translate .12s ease-out";
      stamp.style.translate = `${(cur[0] || 0) + sx - pt.x}px ${(cur[1] || 0) + sy - pt.y}px`;
      setTimeout(() => { stamp.classList.remove("press"); void stamp.offsetWidth; stamp.classList.add("press"); }, 120);
      setTimeout(() => {
        if (h.seal && !h.seal.st) { h.seal.st = 1; api.itemsChanged(); api.bump(); }
        api.burst({ dur: 0.06, type: "lowpass", f: 500, vol: 0.35 }); api.tone(120, 70, 0.14, 0.22, "triangle"); api.buzz(14);
      }, 280);
      setTimeout(() => stamp.classList.remove("press"), 700);
      return 560;
    },
  });

  // breaking a seal: a quick yank of the sheet, or two taps on the wax
  function shards(r) {
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < 6; i++) {
      const s = document.createElement("i"), sz = r.width * (0.3 + Math.random() * 0.2);
      const pts = [0, 1, 2, 3].map((k) => { const a = (k / 4) * Math.PI * 2 + Math.random() * 1.2; return `${(50 + Math.cos(a) * (30 + Math.random() * 20)).toFixed(0)}% ${(50 + Math.sin(a) * (30 + Math.random() * 20)).toFixed(0)}%`; });
      s.className = "mshard";
      Object.assign(s.style, { left: cx - sz / 2 + "px", top: cy - sz / 2 + "px", width: sz + "px", height: sz + "px", clipPath: `polygon(${pts.join(",")})` });
      sideEl.append(s);
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.6, dist = r.width * (0.8 + Math.random());
      s.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${Math.cos(a) * dist}px, ${Math.sin(a) * dist + r.width * 1.6}px) rotate(${Math.random() * 540 - 270}deg)`, opacity: 0 }],
        { duration: 650 + Math.random() * 250, easing: "cubic-bezier(.2,.6,.5,1)" }).onfinish = () => s.remove();
    }
  }
  function crack(el, holder) {
    const w = el && el.querySelector(":scope > .mwax");
    if (w) { shards(w.getBoundingClientRect()); w.remove(); }
    delete holder.seal;
    api.saveItems(); api.bump();
    api.burst({ dur: 0.08, type: "highpass", f: 2600, vol: 0.3 }); api.burst({ dur: 0.2, f: 1200, q: 1.5, vol: 0.12, crackle: true, at: 0.03 });
  }
  let FD = null, LASTWAX = null, TAPWAX = false;
  stable.addEventListener("pointerdown", (e) => {
    const t = e.target;
    TAPWAX = !!(t.closest && t.closest(".mwax"));
    const el = t.closest && t.closest(".it");
    FD = el ? { id: e.pointerId, el, item: el.dataset.id, pts: [[e.clientX, e.clientY, performance.now()]], sx: e.clientX, sy: e.clientY, wax: TAPWAX } : null;
  }, true);
  stable.addEventListener("pointermove", (e) => {
    const f = FD; if (!f || e.pointerId !== f.id || f.cracked) return;
    const now = performance.now();
    f.pts.push([e.clientX, e.clientY, now]);
    while (f.pts.length > 2 && now - f.pts[0][2] > 90) f.pts.shift();
    const [x0, y0, t0] = f.pts[0], v = Math.hypot(e.clientX - x0, e.clientY - y0) / Math.max(16, now - t0);
    if (v > (stable.offsetWidth || 600) * 0.0042) {
      const h = sealHolder(api.thingOf(f.item));
      if (h) { f.cracked = true; crack(f.el, h); }
    }
  }, true);
  stable.addEventListener("pointerup", (e) => {
    const f = FD; FD = null;
    if (!f || e.pointerId !== f.id || !f.wax || f.cracked || Math.hypot(e.clientX - f.sx, e.clientY - f.sy) >= 6) return;
    const now = performance.now();
    if (LASTWAX && LASTWAX.item === f.item && now - LASTWAX.t < 450) {
      LASTWAX = null;
      setTimeout(() => {
        const el = stable.querySelector(`.it[data-id="${f.item}"]`), h = sealHolder(api.thingOf(f.item));
        if (h) crack(el, h);
      }, 0);
    } else LASTWAX = { item: f.item, t: now };
  }, true);
  stable.addEventListener("pointercancel", () => { FD = null; }, true);

  // ---------- start ----------
  dress(BIRDS[DUTY]); drawDove();
  api.ready(() => {
    for (const f of FL) if (f.st === "back" && !api.items.some((t) => t.id === f.item)) f.st = "done";
    save(); perch(); drawDove();
    arrive(); armMidnight(); kick();
  });
}
