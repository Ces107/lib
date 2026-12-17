// The gramophone (item 17). A real gramophone stands on the side table. Every open book carries a record inside
// its front cover; pick it up and drag it: the gramophone comes to the corner of the desk. Drop the record on it
// and the browser reads the book aloud from the page you are on (a Spanish voice for Spanish text), turning the
// pages as it goes. Tap the gramophone (the needle lifts) or close the book to stop; the record goes back in the cover.
export default function init(api) {
  const synth = window.speechSynthesis;
  const DOCK_IMG = "assets/3d/previews/gramophone-dock.webp";
  let playing = null;          // { x, n, stop }
  let spin3d = null;           // (on) => 3D record shown/spinning

  // ---------- 3D: the gramophone on the side table, its record spins while it reads ----------
  let T3 = null;
  // a gramophone with its record (hidden) on the platter; the same build serves the room and the corner dock
  async function build(t) {
    const { THREE } = t;
    const [inner, rec] = await Promise.all([t.loadGLTF("assets/3d/gramophone.glb"), t.loadGLTF("assets/3d/record.glb")]);
    const b = t.place(inner, { x: 0, y: 0, z: 0, h: 0.46 });
    const size = b.getSize(new THREE.Vector3());
    // platter centre, measured on the model's top view (fractions of its box)
    const pc = new THREE.Vector3(b.min.x + size.x * 0.5445, 0, b.min.z + size.z * 0.5596), R = size.x * 0.119;
    const grp = new THREE.Group(); grp.add(inner); grp.name = "Gramophone";
    const ray = new THREE.Raycaster(new THREE.Vector3(pc.x, size.y * 0.55, pc.z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(inner, true)[0];
    const py = hit ? hit.point.y : size.y * 0.36;
    const rb = new THREE.Box3().setFromObject(rec), rs = rb.getSize(new THREE.Vector3());
    const disc = new THREE.Group(); disc.add(rec);
    rec.position.sub(rb.getCenter(new THREE.Vector3())).setY(-rb.min.y);
    disc.scale.setScalar((R * 1.92) / Math.max(rs.x, rs.z));
    disc.position.set(pc.x, py + 0.002, pc.z); disc.visible = false; grp.add(disc);
    return { grp, disc, py, size };
  }
  api.ready3d((t) => {
    T3 = t;
    build(t).then(({ grp, disc }) => {
      t.scene.add(grp);
      const put = () => {
        const s = t.side; grp.position.set(s.x + 0.14, s.top, s.z - 0.08); grp.rotation.y = 0.6;
        t.blob(s.x + 0.14, s.top, s.z - 0.08, 0.36, 0.36, 0.6); t.invalidate(true);
      };
      put(); setTimeout(put, 2500);
      let off = null;
      spin3d = (on) => {
        disc.visible = on;
        if (on && !off) off = t.onFrame((now) => { disc.rotation.y = -now * 0.00352; });   // 33⅓ rpm
        if (!on && off) { off(); off = null; }
        t.invalidate(true);
      };
      t.addPickable(grp, { tap() { if (playing) stop(); } });
    }).catch((e) => console.warn("gramophone", e));
  });

  // ---------- the same gramophone, live, in the corner while you hold the record (its own small renderer) ----------
  const D = { r: null, scene: null, cam: null, disc: null, py: 0, raf: 0, land: 0, lift: 0, bye: 0 };
  async function dockOn() {
    clearTimeout(D.bye);
    if (D.r || !T3) return;
    const { THREE } = T3;
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    const w = dock.clientWidth || 200; r.setSize(w, w, false);
    r.domElement.className = "gv";
    D.r = r;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight("#fff3df", "#2b2018", 1.5));
    const dl = new THREE.DirectionalLight("#fff0d6", 2.2); dl.position.set(1, 2, 1.5); sc.add(dl);
    if (T3.scene.environment) sc.environment = T3.scene.environment;
    D.scene = sc;
    const { grp, disc, py, size } = await build(T3);
    if (D.r !== r) return;
    grp.rotation.y = -0.5; sc.add(grp);
    D.disc = disc; D.py = disc.position.y;
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 10);
    const c = new THREE.Box3().setFromObject(grp).getCenter(new THREE.Vector3());
    cam.position.set(c.x + 0.55, c.y + 0.62, c.z + 0.95); cam.lookAt(c.x, c.y - 0.02, c.z);
    D.cam = cam;
    dock.querySelector("img").replaceWith(r.domElement);
    draw();
  }
  function draw() { if (D.r && D.cam) D.r.render(D.scene, D.cam); }
  function loop(now) {
    D.raf = 0;
    if (!D.r || !D.disc) return;
    const d = D.disc;
    if (D.land) {             // the record comes down onto the platter, then spins
      const k = Math.min(1, (now - D.land) / 600), e = 1 - Math.pow(1 - k, 3);
      d.visible = true; d.position.y = D.py + 0.14 * (1 - e);
      d.rotation.y = -now * 0.00352;
    } else if (D.lift) {      // and back up, gone
      const k = Math.min(1, (now - D.lift) / 450);
      d.position.y = D.py + 0.14 * k; d.rotation.y = -now * 0.00352 * (1 - k);
      if (k >= 1) { d.visible = false; D.lift = 0; draw(); return; }
    } else return;
    draw();
    D.raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!D.raf) D.raf = requestAnimationFrame(loop); };
  function dockOff() {
    D.land = 0; if (D.disc && D.disc.visible) { D.lift = performance.now(); kick(); }
    clearTimeout(D.bye);
    D.bye = setTimeout(() => {      // gone from the corner: free the renderer
      if (dock.classList.contains("on") || !D.r) return;
      cancelAnimationFrame(D.raf); D.raf = 0;
      const im = document.createElement("img"); im.src = DOCK_IMG; im.alt = ""; im.draggable = false;
      D.r.domElement.replaceWith(im);
      D.r.dispose(); D.r.forceContextLoss(); D.r = null; D.disc = null;
    }, 1500);
  }

  // ---------- the record inside the front cover ----------
  const dock = document.createElement("div");
  dock.className = "gramo";
  dock.innerHTML = `<img src="${DOCK_IMG}" alt="" draggable="false"><b class="pl"><i class="disc"></i></b>`;
  document.body.append(dock);
  dock.addEventListener("click", () => { if (playing) stop(); });

  function addDisc() {
    const ep = api.PAGES && api.PAGES[1];
    if (!ep || ep.querySelector(".rec") || !synth) return;
    const d = document.createElement("i"); d.className = "rec";
    if (playing && playing.x === api.READING) d.classList.add("gone");
    ep.append(d);
    d.addEventListener("pointerdown", (e) => grab(e, d), { capture: true });
    for (const ev of ["mousedown", "touchstart"]) d.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  }
  api.on("built", addDisc);

  function grab(e, d) {
    if (playing) return;
    e.stopPropagation(); e.preventDefault();
    const r = d.getBoundingClientRect();
    const fly = document.createElement("i"); fly.className = "rec fly";
    fly.style.width = r.width + "px"; fly.style.height = r.height + "px";
    document.body.append(fly); d.classList.add("gone");
    dock.classList.add("on"); dockOn();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mv = (ev) => { fly.style.transform = `translate(${ev.clientX - dx}px, ${ev.clientY - dy}px)`; };
    mv(e);
    const up = (ev) => {
      removeEventListener("pointermove", mv, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true);
      const dr = dock.getBoundingClientRect();
      const over = ev.type === "pointerup" && ev.clientX > dr.left && ev.clientX < dr.right && ev.clientY > dr.top && ev.clientY < dr.bottom;
      fly.remove();
      if (over) play(); else { d.classList.remove("gone"); dock.classList.remove("on"); dockOff(); }
    };
    addEventListener("pointermove", mv, true); addEventListener("pointerup", up, true); addEventListener("pointercancel", up, true);
  }

  // ---------- reading aloud ----------
  const ES = /\b(que|los|las|del|para|una|por|con|pero|como)\b/gi, EN = /\b(the|and|of|that|with|for|which|is)\b/gi;
  function voiceFor(text) {
    const es = (text.match(ES) || []).length, en = (text.match(EN) || []).length;
    const lang = en > es * 1.3 ? "en" : "es";
    const vs = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
    return { lang: lang === "es" ? "es-ES" : "en-GB", voice: vs.find((v) => /es-ES|Spain|España/i.test(v.lang + v.name)) || vs[0] || null };
  }
  function chunks(text) {
    const out = []; let cur = "";
    for (const s of text.split(/(?<=[.!?;:])\s+/)) {
      if ((cur + " " + s).length > 220 && cur) { out.push(cur); cur = s; } else cur = cur ? cur + " " + s : s;
    }
    if (cur.trim()) out.push(cur);
    return out.flatMap((c) => c.length > 300 ? c.match(/.{1,280}(\s|$)/g) : [c]);
  }
  // A page is read as lines, so whole pages that are not the book's text (contents, copyright/credits) and lines that
  // are not prose (tables, page numbers, running heads) can be left out.
  const TOC_HEAD = /^\s*(índice|indice|sumario|contenidos?|tabla de contenidos?|table of contents|contents|index)\b/i;
  const LEGAL = /©|copyright|\bisbn\b|dep[oó]sito legal|todos los derechos|reservados|creative commons|licencia|\bedita\b|editorial|impreso en|imprenta|maquetaci[oó]n|dise[ñn]o de (la )?(portada|cubierta)|primera edici[oó]n|\bedici[oó]n\b|printed in|all rights reserved|published by|traducci[oó]n de/gi;
  let heads = [];
  async function pageText(n) {
    const d = api.doc; if (!d || n < 1 || n > api.N) return null;
    const p = await d.getPage(n);
    const tc = await p.getTextContent();
    // group the text pieces into lines by their baseline
    const rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || 10;
      let r = rows.find((r) => Math.abs(r.y - y) < h * 0.5);
      if (!r) { r = { y, h, parts: [] }; rows.push(r); }
      r.parts.push({ x, w: it.width || 0, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    const lines = rows.map((r) => {
      r.parts.sort((a, b) => a.x - b.x);
      let gaps = 0, t = "";
      r.parts.forEach((q, k) => { if (k) { const g = q.x - (r.parts[k - 1].x + r.parts[k - 1].w); if (g > r.h * 2) gaps++; t += g > r.h * 0.15 ? " " : ""; } t += q.s; });
      return { t: t.replace(/\s+/g, " ").trim(), gaps };
    }).filter((l) => l.t);
    if (!lines.length) return "";
    const all = lines.map((l) => l.t).join(" ");
    // whole pages to skip: contents (a heading, or most lines ending in a page number) and copyright/credits pages
    const numEnd = lines.filter((l) => /(\.{2,}|…|\s)\s*\d{1,4}$/.test(l.t)).length;
    if (lines.slice(0, 4).some((l) => TOC_HEAD.test(l.t)) && numEnd >= 2) return "";
    if (lines.length >= 5 && numEnd / lines.length > 0.35) return "";
    const legal = (all.match(LEGAL) || []).length;
    if (legal >= 3 || (legal >= 2 && all.length < 1500)) return "";
    // lines to skip: page numbers, running heads (the same first/last line as on other pages), table rows
    const prev = new Set(heads); heads = [...heads, lines[0].t, lines[lines.length - 1].t].slice(-8);   // heads of the last 4 pages
    const keep = lines.filter((l, k) => {
      const t = l.t, digits = (t.match(/\d/g) || []).length, letters = (t.match(/\p{L}/gu) || []).length;
      if (/^[\divxlcIVXLC]{1,6}$/.test(t) || t.length <= 2) return false;
      if ((k === 0 || k === lines.length - 1) && prev.has(t)) return false;
      if (digits > letters) return false;
      if (l.gaps >= 2 && (digits / Math.max(1, t.length) > 0.15 || t.split(" ").length <= l.gaps * 3)) return false;
      return true;
    });
    return speakable(keep.map((l) => l.t).join(" ").replace(/-\s+(?=[a-záéíóúñ])/g, ""));
  }
  // What a voice must not read aloud: separator lines (____, ----, ****, ····), links, and loose symbols. Real
  // punctuation stays only as pauses: dashes and bullets become commas, brackets and quotes go.
  function speakable(t) {
    return t
      .replace(/(\d)\s*%/g, "$1 por ciento").replace(/\s&\s/g, " y ")
      .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
      .replace(/([_\-=*~·•.…—–#+|\/\<>^`])\1{1,}/g, " ")
      .replace(/(?:[_\-=*~·•…—–#+|]\s*){2,}/g, " ")
      .replace(/\s[—–-]\s|[•·▪►◆■□●○]/g, ", ")
      .replace(/[_*#|\/<>\[\]{}()^`~«»"“”‘’'§¶©®™°@&%$=+\\]/g, " ")
      .replace(/\s*([,.;:!?¡¿])(?:\s*[,.;:])+/g, "$1")
      .replace(/^[\s,.;:]+/, "")
      .replace(/\s+/g, " ").trim();
  }
  function firstVisible() { return Math.max(1, api.curIdx() - 1); }

  function play() {
    const x = api.READING; if (!x) return;
    dock.classList.add("on", "play");
    dockOn(); D.lift = 0; D.land = performance.now(); kick();
    // a first (silent) utterance inside the drop gesture: Safari/iOS only lets pages speak from a user gesture
    try { synth.cancel(); const u0 = new SpeechSynthesisUtterance(" "); u0.volume = 0; synth.speak(u0); } catch (e) { /* no voice */ }
    let alive = true;
    playing = { x, stop: () => { alive = false; } };
    if (spin3d) spin3d(true);
    if (synth.getVoices().length === 0) synth.addEventListener("voiceschanged", () => {}, { once: true });
    (async () => {
      let n = firstVisible(), V = null;
      while (alive && api.READING === x && n <= api.N) {
        // turn so page n is in view
        const idx = n + 1, cur = api.curIdx(), land = api.G && api.G.land;
        if (idx > cur + (land ? 1 : 0)) { api.flipTo(land && idx % 2 === 1 ? idx - 1 : idx); await wait(900); }
        const text = await pageText(n).catch(() => "");
        if (!alive) break;
        if (text) {
          V = V || voiceFor(text);
          for (const c of chunks(text)) { if (!alive) break; await say(c, V); }
        }
        n++;
      }
      if (alive) stop();
    })();
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function say(text, V) {
    return new Promise((res) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = V.lang; if (V.voice) u.voice = V.voice; u.rate = 0.98;
      u.onend = u.onerror = () => res();
      synth.speak(u);
    });
  }
  function stop() {
    if (!playing) return;
    playing.stop(); playing = null;
    try { synth.cancel(); } catch (e) { /* none */ }
    dock.classList.remove("play", "on");
    dockOff();
    if (spin3d) spin3d(false);
    const ep = api.PAGES && api.PAGES[1], d = ep && ep.querySelector(".rec");
    if (d) d.classList.remove("gone");
  }
  api.on("close", stop);
  addEventListener("pagehide", stop);
  api.GRAMOPHONE = { stop, get playing() { return !!playing; } };
}
