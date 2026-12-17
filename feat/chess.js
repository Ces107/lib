// The chess set on the wall. Tap it and a walnut-and-maple board fills the room: you play white by dragging
// pieces, Bakunin walks in and plays black with his paw.
//
// ENGINE: Stockfish.js 10.0.2 (nmrugg, the chess.com build of Stockfish 10, GPL-3; npm "stockfish@10.0.2"),
// single-threaded WASM (stockfish.wasm 367 KB + stockfish.js 62 KB) in a Web Worker. It needs no
// SharedArrayBuffer, so it runs on GitHub Pages (no COOP/COEP headers there).
// Why this one: Stockfish 10 still has "Contempt" (dropped from Stockfish 14 on), the only style knob
// Stockfish has. Rodent IV has aggressive personality files but no browser build; Fairy-Stockfish WASM needs
// threads; the stockfish@11 npm build is 3.7 MB and has no UCI_Elo either; lozza has no style options.
//
// UCI settings sent: Contempt 100 (the maximum: he scores a draw as a pawn down, so he dodges trades,
// repetitions and dead-equal endings), MultiPV 6, Hash 16, then "go depth 4" per move (DEPTH).
// "Skill Level" is NOT used: in Stockfish it picks almost at random among the MultiPV moves of a depth 1+level
// search, which is noise rather than style and would drown the aggression layer below.
//
// STRENGTH (~1500, not formally calibrated): a depth-4 search; every move within TOL = 80 centipawns of the
// best is "playable". With probability SLIP = 0.15 the window widens to TOL_SLIP = 180 cp, but only for a
// move that is itself aggressive (aggression >= 3): his speculative sacrifices and club-player inaccuracies.
// Node check (Dec 2026): at depth 5 he beat or drew a Stockfish depth-6 player that picks a random top-3 move
// 30 % of the time (2 wins, 2 draws of 4); at depth 4 he lost 5 of 6 to it and beat a noisy depth-3 player
// every time. Depth 4 is the ~1500 setting; raise DEPTH for a stronger cat.
//
// STYLE (extremely aggressive): among the playable moves he plays the one with the highest
//   aggression(move) + (score - best) / 45 + a little noise.
// aggression(): mate 1000; check +3.5; capture +0.8 + victim/2; each square around your king (and two in front
// of it) the moved piece now hits +0.9; overall pressure on that zone +0.35 per extra attacker; the piece
// coming nearer your king +0.5 per step (queen and rook lifts, knight jumps); pawn storm on the files next to
// your king +1.4 (+0.5 once past the middle); a piece left en prise near your king or with check (a sacrifice
// that opens it) +2.2; promotion +2; castling +0.6 (+1 more on the side opposite your king, so pawns can
// storm); every extra white piece under attack +0.25; retreat -1.6; equal trade of pieces -1.2; offering or
// taking a queen trade -5; any move that lets the game be drawn (repetition, stalemate, fifty moves,
// bare kings) -40. A drawing move survives only if every non-drawing move loses more than 3 pawns.
// He never offers or accepts a draw. Mate in hand: he plays the shortest. Being mated: Stockfish's best defence.
//
// Rules, legality, check, mate, stalemate, castling, en passant, promotion: chess.js 1.4.0 (BSD-2).
// Pieces: cburnett set (GPLv2+), recoloured to boxwood and ebony, in vendor/chess/pieces.svg.
// Saved: localStorage "chess.game" = {fen, moves:[uci...], end:null|"cat"|"you"|"draw"}.
// The engine worker lives only while the board is open or the cat is still thinking; then it is terminated.

import { Chess } from "../vendor/chess/chess.js";

// Dec 2026, owner's ask: he sees far (depth 7) but is so reckless that he ends up a ~1000 player. Any move
// within 3 pawns of the best is playable, half the time an attacking move up to 6 pawns worse (wild
// sacrifices), and the score barely counts against aggression. The notes above describe the old ~1500 settings.
// Then (same day): he judges each candidate by the INITIATIVE along the whole line Stockfish expects, not by
// the first move: aggression() of each of his own moves in the next ~10 plies, the nearer the more it weighs.
// He accepts any move down to 5 pawns of material if its attack is bigger; 3 pawns of material cost him only
// as much as one check, so he gives material away for attacks that are not there: a reckless ~1000 player.
// FINAL (owner, 17 Dec 2026, replaces the aggressive cat above): extremely strong and extremely POSITIONAL.
// Stockfish searches deep (depth 12, cut at 6 s); he only considers moves within TOL = 45 cp of the best and,
// among those, plays the one whose position is safest by caution(): every piece of his is gold and must survive.
// He hardly captures (free, undefended pieces only), avoids trades, never leaves a piece attacked by something
// cheaper or undefended, likes his pieces defended and tucked behind his pawns. Score still counts a lot
// (PER_CP 25), so he stays a strong player who squeezes slowly. aggression() and initiative() are unused now.
// Owner, same day: he considers moves up to 4 pawns worse than the best; keeping every piece alive comes first.
// Then: even more defensive. His own pieces are worth three times their value (a pawn of his = a knight),
// and every piece of his the expected line loses in the next 20 plies counts against the move at that price.
const DEPTH = 18, MULTIPV = 8, CONTEMPT = 40, TOL = 400, PER_CP = 100, PLIES = 20;
const OWN = { p: 3, n: 9, b: 9.6, r: 15, q: 27, k: 0 };
const MATE = 100000;
const VAL = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 };
const FILES = "abcdefgh";
const fi = (s) => s.charCodeAt(0) - 97;
const ri = (s) => s.charCodeAt(1) - 49;
const dist = (a, b) => Math.max(Math.abs(fi(a) - fi(b)), Math.abs(ri(a) - ri(b)));
const uciOf = (m) => m.from + m.to + (m.promotion || "");
const BASE = new URL("../vendor/chess/", import.meta.url).href;

// ---------------------------------------------------------------- the cat's taste in moves (pure, testable)

function kingZone(k, color) {
  const fwd = color === "w" ? 1 : -1, z = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 2; dr++) {
    const f = fi(k) + df, r = ri(k) + dr * fwd;
    if (f >= 0 && f < 8 && r >= 0 && r < 8) z.push(FILES[f] + (r + 1));
  }
  return z;
}
function hitTargets(g, me) {
  let n = 0;
  for (const row of g.board()) for (const c of row) if (c && c.color !== me && c.type !== "k" && g.isAttacked(c.square, me)) n++;
  return n;
}
function pieceVal(g, s, defended) {
  const p = g.get(s);
  if (!p) return 99;
  return p.type === "k" ? (defended ? 99 : 0) : VAL[p.type];
}

export function aggression(g, m) {
  const me = m.color, them = me === "w" ? "b" : "w";
  const k = (g.findPiece({ type: "k", color: them }) || [])[0];
  if (!k) return 0;
  const zone = kingZone(k, them);
  const hitsBefore = zone.filter((z) => g.attackers(z, me).includes(m.from)).length;
  const pressBefore = zone.reduce((s, z) => s + g.attackers(z, me).length, 0);
  const targetsBefore = hitTargets(g, me);
  g.move({ from: m.from, to: m.to, promotion: m.promotion });
  try {
    if (g.isCheckmate()) return 1000;
    let a = 0;
    if (g.isDraw() || g.isStalemate()) a -= 40;
    const check = g.isCheck();
    if (check) a += 3.5;
    const hitsAfter = zone.filter((z) => g.attackers(z, me).includes(m.to)).length;
    a += 0.9 * hitsAfter - 0.4 * hitsBefore;
    a += 0.35 * (zone.reduce((s, z) => s + g.attackers(z, me).length, 0) - pressBefore);
    if (m.captured) a += 0.8 + VAL[m.captured] / 2;
    const p = m.piece;
    if (p !== "p" && p !== "k") {
      const dd = dist(m.from, k) - dist(m.to, k);
      a += 0.5 * dd;
      const back = me === "b" ? ri(m.to) > ri(m.from) : ri(m.to) < ri(m.from);
      if (back && dd < 0 && !m.captured) a -= 1.6;
    }
    if (p === "p") {
      if (Math.abs(fi(m.from) - fi(k)) <= 1) a += 1.4 + ((me === "b" ? ri(m.to) <= 3 : ri(m.to) >= 4) ? 0.5 : 0);
      else a += 0.2;
    }
    if (m.promotion) a += 2;
    if (/[kq]/.test(m.flags)) {
      a += 0.6;
      const kingside = m.flags.includes("k");
      if ((kingside && fi(k) <= 3) || (!kingside && fi(k) >= 4)) a += 1;
    }
    const att = g.attackers(m.to, them), def = g.attackers(m.to, me).length > 0;
    if (att.length && p !== "k") {
      const minAtt = Math.min(...att.map((s) => pieceVal(g, s, def)));
      const loss = def ? Math.max(0, VAL[p] - minAtt) : VAL[p];
      if (loss >= 1.5 && (dist(m.to, k) <= 2 || check || hitsAfter >= 2)) a += 2.2;
      if (m.captured && m.captured !== "p" && Math.abs(VAL[m.captured] - VAL[p]) < 0.5) a -= 1.2;
      if (p === "q" && def && att.some((s) => (g.get(s) || {}).type === "q")) a -= 5;
      if (p === "q" && m.captured === "q") a -= 5;
    }
    a += 0.25 * (hitTargets(g, me) - targetsBefore);
    return a;
  } finally {
    g.undo();
  }
}

// The attack a line keeps up: aggression of each of the cat's own moves along the expected line, decaying.
export function initiative(g, pv) {
  const c = new Chess(g.fen());
  let sum = 0, w = 1;
  for (let i = 0; i < Math.min(PLIES, pv.length); i++) {
    const m = c.moves({ verbose: true }).find((x) => uciOf(x) === pv[i]);
    if (!m) break;
    if (i % 2 === 0) { sum += w * Math.max(-3, Math.min(12, aggression(c, m))); w *= 0.8; }
    c.move({ from: m.from, to: m.to, promotion: m.promotion });
    if (c.isGameOver()) break;
  }
  return sum;
}

// How safe and solid the position is after move m, for the side making it (higher = more careful).
export function caution(g, m) {
  const me = m.color, them = me === "w" ? "b" : "w";
  let freeTake = false;
  if (m.captured) freeTake = g.attackers(m.to, them).length === 0;   // nobody defends what he takes
  g.move({ from: m.from, to: m.to, promotion: m.promotion });
  try {
    if (g.isCheckmate()) return 1000;
    let a = 0;
    if (g.isDraw() || g.isStalemate()) a -= 5;
    if (m.captured) a += freeTake ? 0.6 : -2 - (m.captured === "q" ? 2 : 0);
    for (const row of g.board()) for (const c of row) {
      if (!c || c.color !== me || c.type === "k") continue;
      const att = g.attackers(c.square, them), def = g.attackers(c.square, me).length;
      if (att.length) {
        const cheapest = Math.min(...att.map((s) => VAL[(g.get(s) || {}).type] ?? 99));
        if (!def) a -= 3 * OWN[c.type];
        else if (cheapest < VAL[c.type]) a -= 2 * (OWN[c.type] - cheapest);
        else a -= 1.2;
      }
      if (def) a += 0.15;
      if (c.type !== "p") {
        const f = fi(c.square), r = ri(c.square), step = me === "w" ? 1 : -1;
        for (let k = 1; k <= 2; k++) { const rr = r + k * step; if (rr < 0 || rr > 7) break; const q = g.get(FILES[f] + (rr + 1)); if (q && q.type === "p" && q.color === me) { a += 0.25; break; } }
      }
    }
    return a;
  } finally {
    g.undo();
  }
}

// Own material the expected line gives up over the next PLIES plies, at his inflated prices.
export function lossAlong(g, pv) {
  const c = new Chess(g.fen()), me = c.turn();
  let lost = 0;
  for (let i = 0; i < Math.min(PLIES, pv.length); i++) {
    const m = c.moves({ verbose: true }).find((x) => uciOf(x) === pv[i]);
    if (!m) break;
    if (m.captured && m.color !== me) lost += OWN[m.captured];
    c.move({ from: m.from, to: m.to, promotion: m.promotion });
    if (c.isGameOver()) break;
  }
  return lost;
}

// lines: [{uci, score, pv}] from the side to move's point of view (centipawns, mate = +-(MATE - n)).
export function pickMove(g, lines, rnd = Math.random) {
  const legal = g.moves({ verbose: true });
  const by = new Map(legal.map((m) => [uciOf(m), m]));
  const L = [];
  const seen = new Set();
  for (const l of lines || []) {
    if (!l || seen.has(l.uci) || !by.has(l.uci) || !Number.isFinite(l.score)) continue;
    seen.add(l.uci);
    L.push({ uci: l.uci, score: l.score, pv: l.pv || [l.uci], m: by.get(l.uci) });
  }
  if (!L.length) return null;
  L.sort((a, b) => b.score - a.score);
  const best = L[0].score;
  if (best >= MATE - 500 || best <= -MATE + 500) return { ...L[0], best };
  for (const l of L) {
    l.a = caution(g, l.m);
    if (l.a >= 900) return { ...l, best };
  }
  const cands = L.filter((l) => l.score >= best - TOL);
  let pick = null, top = -Infinity;
  for (const l of cands) {
    const v = l.a - lossAlong(g, l.pv) + (l.score - best) / PER_CP + (rnd() - 0.5) * 0.2;
    if (v > top) { top = v; pick = l; }
  }
  return { ...pick, best };
}

// Without the engine (worker failed): one ply of material, then the same taste.
export function fallbackLines(g) {
  return g.moves({ verbose: true }).map((m) => {
    let s = m.captured ? VAL[m.captured] * 100 : 0;
    if (m.promotion) s += 800;
    g.move({ from: m.from, to: m.to, promotion: m.promotion });
    const att = g.attackers(m.to, m.color === "w" ? "b" : "w");
    if (att.length) s -= (g.attackers(m.to, m.color).length ? Math.max(0, VAL[m.piece] - Math.min(...att.map((x) => VAL[g.get(x).type] || 99))) : VAL[m.piece]) * 100;
    if (g.isCheckmate()) s = MATE - 1;
    g.undo();
    return { uci: uciOf(m), score: s };
  });
}

// ---------------------------------------------------------------- the engine in a worker

export function makeEngine() {
  const w = new Worker(BASE + "stockfish.js#" + BASE + "stockfish.wasm");
  let job = null, dead = false;
  const send = (s) => { try { w.postMessage(s); } catch (e) { dead = true; } };
  const fail = (err) => { if (job) { const j = job; job = null; clearTimeout(j.to); j.rej(err); } };
  w.onmessage = (e) => { for (const l of String(e.data).split("\n")) line(l.trim()); };
  w.onerror = (e) => { dead = true; try { e.preventDefault(); } catch (x) { /* fine */ } fail(new Error("engine")); };
  function line(l) {
    if (!job) return;
    if (l.startsWith("info ") && l.includes(" pv ") && l.includes(" score ") && !/bound/.test(l)) {
      const mp = l.match(/ multipv (\d+)/), sc = l.match(/ score (cp|mate) (-?\d+)/), pv = l.match(/ pv (.+)$/);
      if (!sc || !pv) return;
      const v = +sc[2], moves = pv[1].trim().split(/\s+/);
      job.lines[mp ? +mp[1] : 1] = { uci: moves[0], pv: moves, score: sc[1] === "cp" ? v : v > 0 ? MATE - v : -MATE - v };
    } else if (l.startsWith("bestmove")) {
      const j = job; job = null; clearTimeout(j.to);
      j.res({ bm: l.split(" ")[1], lines: Object.values(j.lines) });
    }
  }
  send("uci");
  send("setoption name Contempt value " + CONTEMPT);
  send("setoption name MultiPV value " + MULTIPV);
  send("setoption name Hash value 16");
  send("isready");
  return {
    get busy() { return !!job; },
    search(fen) {
      return new Promise((res, rej) => {
        if (dead) { rej(new Error("dead")); return; }
        fail(new Error("replaced"));
        job = { res, rej, lines: {}, to: setTimeout(() => send("stop"), 9000) };
        send("position fen " + fen);
        send("go depth " + DEPTH);
      });
    },
    fresh() { send("ucinewgame"); send("isready"); },
    kill() { dead = true; fail(new Error("stopped")); try { w.terminate(); } catch (e) { /* gone */ } },
  };
}

// ---------------------------------------------------------------- the room and the board

export default function init(api) {
  try { setup(api); } catch (e) { console.error("chess", e); }
}

function setup(api) {
  const slot = api.slot("chess");
  if (!slot) return;

  // ---------- state ----------
  let game = new Chess(), END = null;
  (function load() {
    const s = api.keep("chess.game", null);
    if (!s || typeof s !== "object") return;
    try {
      const g = new Chess();
      for (const u of Array.isArray(s.moves) ? s.moves : []) {
        if (typeof u !== "string" || u.length < 4) throw new Error("bad");
        g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
      }
      if (typeof s.fen === "string" && g.fen() !== s.fen) throw new Error("mismatch");
      game = g;
    } catch (e) {
      try { if (typeof s.fen === "string") game = new Chess(s.fen); } catch (x) { game = new Chess(); }
    }
    END = ["cat", "you", "draw"].includes(s.end) ? s.end : null;
    if (!game.isGameOver()) END = null;
    else if (!END) END = game.isCheckmate() ? (game.turn() === "w" ? "cat" : "you") : "draw";
  })();
  function save() {
    try {
      localStorage.setItem("chess.game", JSON.stringify({ fen: game.fen(), moves: game.history({ verbose: true }).map(uciOf), end: END }));
    } catch (e) { /* private mode */ }
  }

  // ---------- pieces sprite ----------
  fetch(BASE + "pieces.svg").then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((t) => {
    if (document.getElementById("cp-wK")) return;
    const d = document.createElement("div");
    d.innerHTML = t;
    const svg = d.querySelector("svg");
    if (svg) { document.body.append(svg); mini(); }
  }).catch((e) => console.warn("chess pieces", e && e.message));
  const sym = (code) => `<svg viewBox="0 0 45 45"><use href="#cp-${code}"/></svg>`;
  const codeOf = (p) => p.color + p.type.toUpperCase();

  // ---------- the little table in the room ----------
  slot.classList.add("cz-slot");
  slot.addEventListener("click", () => { api.ac(); try { open(); } catch (e) { console.error("chess", e); } });
  function mini() {
    const wb = 58, wf = 84, yb = 44, yf = 80, inner = 0.055;
    const s = (d) => 1 / (1 / wf + (1 - d) * (1 / wb - 1 / wf));
    const pt = (u, d) => { const w = s(d); return [50 + (u - 0.5) * w, yb + ((w - wb) / (wf - wb)) * (yf - yb)]; };
    const bp = (u, d) => pt(inner + u * (1 - 2 * inner), inner + d * (1 - 2 * inner));
    const poly = (a) => a.map((p) => p[0].toFixed(2) + "," + p[1].toFixed(2)).join(" ");
    let sq = "";
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const u0 = f / 8, u1 = (f + 1) / 8, d0 = r / 8, d1 = (r + 1) / 8;
      sq += `<polygon points="${poly([bp(u0, d0), bp(u1, d0), bp(u1, d1), bp(u0, d1)])}" fill="${(r + f) % 2 ? "#6b4326" : "#dcc08f"}"/>`;
    }
    let pcs = "";
    const showPieces = END !== "you";
    if (showPieces) {
      const rows = game.board();
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const c = rows[r][f];
        if (!c) continue;
        const [x, y] = bp((f + 0.5) / 8, (r + 0.5) / 8);
        const h = s((r + 0.5) / 8) * 0.108;
        const lie = END === "cat" && c.type === "k" && c.color === "w";
        pcs += `<use href="#cp-${codeOf(c)}" x="${(x - h / 2).toFixed(2)}" y="${(y - h * 0.86).toFixed(2)}" width="${h.toFixed(2)}" height="${h.toFixed(2)}"${lie ? ` transform="rotate(80 ${x.toFixed(2)} ${(y - h * 0.2).toFixed(2)})"` : ""}/>`;
      }
    }
    const [a, b, c2, d] = [pt(0, 0), pt(1, 0), pt(1, 1), pt(0, 1)];
    slot.innerHTML = `<svg class="cz-mini" viewBox="0 0 100 120" preserveAspectRatio="xMidYMax meet" aria-label="Ajedrez">
      <defs><radialGradient id="czMl" cx=".85" cy="0" r="1.1"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".32"/><stop offset=".6" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient>
      <linearGradient id="czMw" x1="0" x2="1"><stop offset="0" stop-color="#3e2716"/><stop offset=".5" stop-color="#7a5031"/><stop offset="1" stop-color="#3e2716"/></linearGradient></defs>
      <ellipse cx="50" cy="118" rx="40" ry="3" fill="rgba(0,0,0,.45)"/>
      <path d="M14 84 L12 118 H19 L21 86 Z M86 84 L88 118 H81 L79 86 Z" fill="#4e321d"/><path d="M15 86 L13.5 116" stroke="#8a5c38" stroke-width="1"/>
      <path d="M26 80 L25 106 H29 L30 80 Z M74 80 L75 106 H71 L70 80 Z" fill="#2e1c0f"/>
      <polygon points="${poly([[a[0] - 4, a[1] - 1.5], [b[0] + 4, b[1] - 1.5], [c2[0] + 5, c2[1] + 2], [d[0] - 5, d[1] + 2]])}" fill="#5a3a22"/>
      <path d="M${d[0] - 5} ${d[1] + 2} H${c2[0] + 5} V${c2[1] + 6} H${d[0] - 5} Z" fill="#3e2716"/>
      <polygon points="${poly([a, b, c2, d])}" fill="#4a2d18"/>
      ${sq}${pcs}
      <polygon points="${poly([[a[0] - 5, a[1] - 2], [b[0] + 5, b[1] - 2], [c2[0] + 6, c2[1] + 7], [d[0] - 6, d[1] + 7]])}" fill="url(#czMl)" pointer-events="none"/>
    </svg>`;
  }
  mini();

  // ---------- the zoomed scene (built on first open) ----------
  let V = null, OPEN = false, TOKEN = 0, closeView = null, hideT = 0;
  let LY = null;                       // layout in px
  const PE = new Map();                // square -> element on the board
  let DEADW = [], DEADB = [], LOOSE = [];
  let BUSY = false, CAT_HERE = false, THINKING = false, CATRUN = false, ENG = null;
  let drag = null, sel = null, fanEl = null;

  function build() {
    V = document.createElement("div");
    V.id = "chessv";
    V.innerHTML = `<div class="cz-bg"></div>
      <div class="cz-cat"><svg viewBox="0 0 200 200">${catSVG()}</svg></div>
      <div class="cz-frame"></div>
      <div class="cz-grid"><div class="cz-hints"></div><div class="cz-light"></div></div>
      <div class="cz-layer"></div>
      <svg class="cz-arm"><path class="cz-leg0" fill="none" stroke="#141414" stroke-linecap="round"/><path class="cz-sock" fill="none" stroke="#f2eee6" stroke-linecap="round"/>
        <g class="cz-paw"><circle r="1" fill="#f2eee6"/><path fill="none" stroke="#b9b0a2" stroke-linecap="round"/></g></svg>
      <div class="cz-fan"></div>`;
    document.body.append(V);
    V.$ = (s) => V.querySelector(s);
    V.cat = V.$(".cz-cat"); V.grid = V.$(".cz-grid"); V.frame = V.$(".cz-frame"); V.layer = V.$(".cz-layer");
    V.hints = V.$(".cz-hints"); V.arm = V.$(".cz-arm"); V.fan = V.$(".cz-fan");
    V.grid.style.backgroundImage = boardTexture();
    const bg = V.$(".cz-bg");
    let downBg = false;
    bg.addEventListener("pointerdown", () => { downBg = true; });
    bg.addEventListener("pointerup", () => { if (downBg && closeView) closeView(); downBg = false; });
    V.grid.addEventListener("pointerdown", guard(onDown));
    V.grid.addEventListener("pointermove", guard(onMove));
    V.grid.addEventListener("pointerup", guard(onUp));
    V.grid.addEventListener("pointercancel", guard(onCancel));
    V.cat.addEventListener("click", guard(() => {
      if (!CAT_HERE || BUSY) return;
      api.ac(); purr(0.9); catClass("smug", 1400);
    }));
    addEventListener("resize", () => { if (OPEN) { try { layout(); placeAll(); } catch (e) { console.error(e); } } });
  }
  const guard = (f) => (e) => { try { f(e); } catch (err) { console.error("chess", err); } };

  function boardTexture() {
    let r = "";
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const dark = (x + y) % 2 === 1;
      r += `<rect x="${x * 100}" y="${y * 100}" width="100" height="100" fill="${dark ? "#6b4326" : "#dcc08f"}"/>`;
    }
    const body = `${r}<filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".004 .09" numOctaves="3" seed="4"/>` +
      `<feColorMatrix values="0 0 0 0 .18  0 0 0 0 .1  0 0 0 0 .03  0 0 0 .9 -.32"/></filter><rect width="800" height="800" filter="url(#g)"/>` +
      `<g fill="none" stroke="rgba(30,15,5,.35)" stroke-width="1.2">${[1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M${i * 100} 0V800M0 ${i * 100}H800"/>`).join("")}</g>`;
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">${body}</svg>`)}")`;
  }

  function layout() {
    const W = innerWidth, H = innerHeight;
    const S = Math.floor(Math.min(W * 0.9, (H - 24) / 1.62, 640));
    const sq = S / 8, fw = Math.round(S * 0.045), catW = S * 0.56;
    const total = 0.7 * catW + 2 * fw + S + 0.9 * sq;
    const top = Math.max(8, (H - total) / 2);
    const catTop = top - 0.15 * catW;
    const gy = Math.round(catTop + 0.85 * catW + fw), gx = Math.round((W - S) / 2);
    LY = { W, H, S, sq, fw, catW, catTop, catCX: W / 2, gx, gy, deadY: gy + S + fw + 0.08 * sq };
    Object.assign(V.grid.style, { left: gx + "px", top: gy + "px", width: S + "px", height: S + "px" });
    Object.assign(V.frame.style, { left: gx - fw + "px", top: gy - fw + "px", width: S + 2 * fw + "px", height: S + 2 * fw + "px" });
    Object.assign(V.cat.style, { width: catW + "px", height: catW + "px", top: catTop + "px" });
    V.style.setProperty("--sq", sq + "px");
    V.style.setProperty("--table", Math.round(catTop + 0.8 * catW) + "px");
    V.arm.setAttribute("viewBox", `0 0 ${W} ${H}`);
    V.arm.querySelector(".cz-leg0").setAttribute("stroke-width", (sq * 0.62).toFixed(1));
    V.arm.querySelector(".cz-sock").setAttribute("stroke-width", (sq * 0.62).toFixed(1));
    V.arm.querySelector(".cz-paw path").setAttribute("stroke-width", (sq * 0.05).toFixed(1));
    if (!catMoving) catAt(CAT_HERE ? LY.catCX : -9999);
  }

  // ---------- geometry ----------
  const sqXY = (s) => ({ x: LY.gx + fi(s) * LY.sq, y: LY.gy + (7 - ri(s)) * LY.sq });
  function squareAt(e) {
    const r = V.grid.getBoundingClientRect();
    const f = Math.floor(((e.clientX - r.left) / r.width) * 8), row = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (f < 0 || f > 7 || row < 0 || row > 7) return null;
    return FILES[f] + (8 - row);
  }
  function put(el, x, y, rot = 0, sc = 1) {
    el._x = x; el._y = y; el._r = rot; el._s = sc;
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
  }
  function deadXY(color, i, n) {
    const { gx, S, sq, deadY } = LY, half = S / 2 - sq * 0.2;
    const sp = Math.min(sq * 0.46, (half - sq * 0.6) / Math.max(1, n - 1));
    return color === "w" ? { x: gx + i * sp - sq * 0.1, y: deadY, r: -80 } : { x: gx + S - sq * 0.9 - i * sp, y: deadY, r: 80 };
  }
  function looseXY(i) {
    const r = api.rnd(api.hash(game.fen() + i));
    const { W, H, sq, gy, S } = LY;
    const below = r() < 0.6;
    return {
      x: below ? r() * (W - sq) : (r() < 0.5 ? -sq * 0.3 + r() * sq * 0.5 : W - sq * 0.7 - r() * sq * 0.5),
      y: below ? Math.min(H - sq * 0.8, gy + S + sq * 0.2 + r() * sq * 1.4) : gy + r() * S,
      r: (r() < 0.5 ? -1 : 1) * (70 + r() * 30),
    };
  }

  // ---------- piece elements ----------
  function mk(code) {
    const el = document.createElement("i");
    el.className = "cz-p";
    el._c = code;
    el.innerHTML = sym(code);
    V.layer.append(el);
    return el;
  }
  function rebuild() {
    V.layer.textContent = "";
    PE.clear(); DEADW = []; DEADB = []; LOOSE = [];
    for (const m of game.history({ verbose: true })) if (m.captured) {
      const c = m.color === "w" ? "b" : "w", el = mk(c + m.captured.toUpperCase());
      el.classList.add("dead");
      (c === "w" ? DEADW : DEADB).push(el);
    }
    for (const row of game.board()) for (const c of row) {
      if (!c) continue;
      const el = mk(codeOf(c));
      if (END === "you") { el.classList.add("dead"); LOOSE.push(el); } else { el._sq = c.square; PE.set(c.square, el); }
    }
    placeAll();
  }
  function placeAll() {
    if (!LY) return;
    for (const [s, el] of PE) {
      const { x, y } = sqXY(s);
      const lie = END === "cat" && el._c === "wK";
      put(el, x + (lie ? LY.sq * 0.18 : 0), y + (lie ? LY.sq * 0.12 : 0), lie ? 82 : 0);
    }
    DEADW.forEach((el, i) => { const p = deadXY("w", i, DEADW.length); put(el, p.x, p.y, p.r, 0.7); });
    DEADB.forEach((el, i) => { const p = deadXY("b", i, DEADB.length); put(el, p.x, p.y, p.r, 0.7); });
    LOOSE.forEach((el, i) => { const p = looseXY(i); put(el, p.x, p.y, p.r, 0.85); });
  }

  // ---------- tweens (one rAF loop, only while something moves) ----------
  const TW = new Set();
  let raf = 0;
  const ease = { io: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2), out: (k) => 1 - Math.pow(1 - k, 3), in: (k) => k * k * k, lin: (k) => k };
  function tween(ms, fn, e = ease.io) {
    if (!OPEN) return Promise.resolve();
    return new Promise((res) => {
      TW.add({ t0: performance.now(), ms, fn, e, res });
      if (!raf) raf = requestAnimationFrame(tick);
    });
  }
  function tick(now) {
    raf = 0;
    for (const t of [...TW]) {
      const k = Math.max(0, Math.min(1, (now - t.t0) / t.ms));
      let done = k >= 1;
      try { t.fn(t.e(k), k); } catch (err) { console.error(err); done = true; }
      if (done) { TW.delete(t); t.res(); }
    }
    if (TW.size) raf = requestAnimationFrame(tick);
  }
  function stopTweens() {
    for (const t of TW) { try { t.fn(1, 1); } catch (e) { /* ignore */ } t.res(); }
    TW.clear();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const alive = (tok) => OPEN && tok === TOKEN;

  // ---------- sound ----------
  function tok(v = 1) {
    if (!OPEN) return;
    api.tone(620 + Math.random() * 80, 330, 0.07, 0.1 * v, "triangle");
    api.burst({ dur: 0.04, type: "bandpass", f: 2200, q: 1.2, vol: 0.06 * v });
  }
  function purr(len = 1.2) {
    if (!OPEN) return;
    for (let i = 0; i < len / 0.16; i++) api.burst({ dur: 0.12, type: "lowpass", f: 140, q: 0.7, vol: 0.12, at: i * 0.16 });
  }
  function mew(sad) {
    if (!OPEN) return;
    if (sad) api.tone(620, 380, 0.5, 0.05, "sine", 5);
    else { api.tone(520, 760, 0.18, 0.05, "sine", 0); api.tone(760, 560, 0.3, 0.05, "sine", 6, 0.17); }
  }
  const whoosh = () => OPEN && api.burst({ dur: 0.25, type: "bandpass", f: 900, q: 0.5, vol: 0.12 });

  // ---------- the cat ----------
  let catMoving = false, catX = -9999, gazeT = 0;
  function catAt(x) {
    catX = x;
    V.cat.style.transform = `translate3d(${(x - LY.catW / 2).toFixed(1)}px,0,0)`;
  }
  function catClass(c, ms) {
    V.cat.classList.add(c);
    if (ms) setTimeout(() => V && V.cat.classList.remove(c), ms);
  }
  function gaze(x, y) {
    const p = V.cat.querySelector(".cz-sit .cz-pup");
    if (!p) return;
    if (x == null) { p.style.transform = ""; return; }
    const ex = catX, ey = LY.catTop + LY.catW * 0.34;
    const dx = x - ex, dy = y - ey, n = Math.hypot(dx, dy) || 1;
    p.style.transform = `translate(${((dx / n) * 3.2).toFixed(2)}px,${((dy / n) * 2.6).toFixed(2)}px)`;
  }
  async function walk(from, to, tk) {
    catMoving = true;
    V.cat.classList.remove("think", "smug");
    V.cat.classList.add("walk");
    V.cat.classList.toggle("left", to < from);
    const ms = Math.min(2600, Math.abs(to - from) / (LY.S * 0.55) * 1000 + 300);
    await tween(ms, (k) => catAt(from + (to - from) * k), ease.lin);
    catMoving = false;
    V.cat.classList.remove("walk");
    return alive(tk);
  }
  let walking = null;
  function walkIn(tk) {
    if (CAT_HERE) return Promise.resolve(true);
    if (walking) return walking.then(() => alive(tk));
    const fromLeft = Math.random() < 0.5;
    V.cat.classList.remove("flat");
    walking = walk(fromLeft ? -LY.catW : LY.W + LY.catW, LY.catCX, tk).then((ok) => { CAT_HERE = true; walking = null; return ok; });
    return walking;
  }
  async function walkOff(tk) {
    gaze();
    CAT_HERE = false;
    const right = Math.random() < 0.5;
    return walk(LY.catCX, right ? LY.W + LY.catW : -LY.catW, tk);
  }

  // the paw: a black leg from his chest, a white sock at the end
  function arm(px, py) {
    if (px == null) { V.arm.style.display = "none"; return; }
    V.arm.style.display = "block";
    const side = px >= catX ? 1 : -1;
    const sx = catX + side * LY.catW * 0.12, sy = LY.catTop + LY.catW * 0.76;
    const d = Math.hypot(px - sx, py - sy);
    const cx = sx + (px - sx) * 0.4 + side * d * 0.06, cy = sy + (py - sy) * 0.4 - d * 0.1;
    const t0 = Math.max(0.55, 1 - (LY.sq * 0.9) / Math.max(d, 1));
    const bx = (1 - t0) ** 2 * sx + 2 * (1 - t0) * t0 * cx + t0 * t0 * px, by = (1 - t0) ** 2 * sy + 2 * (1 - t0) * t0 * cy + t0 * t0 * py;
    const qx = (1 - t0) * cx + t0 * px, qy = (1 - t0) * cy + t0 * py;
    const f = (n) => n.toFixed(1);
    V.arm.querySelector(".cz-leg0").setAttribute("d", `M${f(sx)} ${f(sy)} Q${f(cx)} ${f(cy)} ${f(px)} ${f(py)}`);
    V.arm.querySelector(".cz-sock").setAttribute("d", `M${f(bx)} ${f(by)} Q${f(qx)} ${f(qy)} ${f(px)} ${f(py)}`);
    const c = V.arm.querySelector(".cz-paw circle"), toes = V.arm.querySelector(".cz-paw path"), r = LY.sq * 0.36;
    c.setAttribute("cx", f(px)); c.setAttribute("cy", f(py)); c.setAttribute("r", f(r));
    const ang = Math.atan2(py - sy, px - sx);
    let tp = "";
    for (const o of [-0.5, 0, 0.5]) {
      const a = ang + o, x1 = px + Math.cos(a) * r * 0.45, y1 = py + Math.sin(a) * r * 0.45, x2 = px + Math.cos(a) * r * 0.92, y2 = py + Math.sin(a) * r * 0.92;
      tp += `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
    }
    toes.setAttribute("d", tp);
  }
  const shoulder = () => ({ x: catX, y: LY.catTop + LY.catW * 0.76 });
  let paw = null;
  async function pawTo(x, y, ms, e = ease.out) {
    const p0 = paw || shoulder();
    await tween(ms, (k) => { paw = { x: p0.x + (x - p0.x) * k, y: p0.y + (y - p0.y) * k }; arm(paw.x, paw.y); }, e);
  }
  async function pawHome(ms = 360) {
    const s = shoulder();
    await pawTo(s.x, s.y, ms, ease.in);
    paw = null; arm(null);
  }

  // ---------- knocking things about ----------
  function knockOff(el, color, tk) {
    el.classList.add("dead");
    PE.forEach((v, k) => { if (v === el) PE.delete(k); });
    const list = color === "w" ? DEADW : DEADB;
    list.push(el);
    const p = deadXY(color, list.length - 1, list.length);
    const x0 = el._x, y0 = el._y, r0 = el._r || 0, H = LY.sq * 1.3;
    let landed = false;
    return tween(760, (k) => {
      if (k < 0.72) {
        const s = k / 0.72;
        put(el, x0 + (p.x - x0) * s, y0 + (p.y - y0) * s - H * 4 * s * (1 - s), r0 + (p.r - r0) * s, 1 - 0.3 * s);
      } else {
        if (!landed) { landed = true; if (alive(tk)) tok(0.8); }
        const s = (k - 0.72) / 0.28;
        put(el, p.x, p.y - LY.sq * 0.22 * 4 * s * (1 - s), p.r, 0.7);
      }
    }, ease.lin).then(() => {
      DEADW.forEach((d, i) => { const q = deadXY("w", i, DEADW.length); put(d, q.x, q.y, q.r, 0.7); });
      DEADB.forEach((d, i) => { const q = deadXY("b", i, DEADB.length); put(d, q.x, q.y, q.r, 0.7); });
    });
  }
  function slide(el, s, ms = 240) {
    const { x, y } = sqXY(s), x0 = el._x, y0 = el._y;
    return tween(ms, (k) => put(el, x0 + (x - x0) * k, y0 + (y - y0) * k), ease.io);
  }
  // after a move is in `game`: rook for castling, captured piece off, promotion swap
  async function aftermath(m, el, tk, glide) {
    const anims = [];
    if (m.captured) {
      const cs = m.flags.includes("e") ? m.to[0] + m.from[1] : m.to;
      const cel = PE.get(cs);
      if (cel && cel !== el) { PE.delete(cs); anims.push(knockOff(cel, m.color === "w" ? "b" : "w", tk)); }
    }
    PE.delete(m.from);
    PE.set(m.to, el); el._sq = m.to;
    if (glide) anims.push(glide());
    if (/[kq]/.test(m.flags)) {
      const r = m.color === "w" ? "1" : "8", k = m.flags.includes("k");
      const rf = (k ? "h" : "a") + r, rt = (k ? "f" : "d") + r, rel = PE.get(rf);
      if (rel) { PE.delete(rf); PE.set(rt, rel); rel._sq = rt; anims.push(sleep(120).then(() => slide(rel, rt, 300))); }
    }
    await Promise.all(anims);
    if (m.promotion) { el._c = m.color + m.promotion.toUpperCase(); el.innerHTML = sym(el._c); }
    tok();
  }

  // ---------- your moves ----------
  function targetsOf(s) { return game.moves({ square: s, verbose: true }); }
  function hints(list) {
    V.hints.textContent = "";
    if (!list) return;
    const seen = new Set();
    for (const m of list) {
      if (seen.has(m.to)) continue;
      seen.add(m.to);
      const h = document.createElement("i");
      h.className = "cz-h" + (m.captured ? " cap" : "");
      h.style.left = fi(m.to) * 12.5 + "%";
      h.style.top = (7 - ri(m.to)) * 12.5 + "%";
      V.hints.append(h);
    }
  }
  function canPlay() { return OPEN && !BUSY && !END && game.turn() === "w"; }
  function lift(s, e) {
    const el = PE.get(s);
    if (!el) return;
    const list = targetsOf(s);
    sel = { from: s, el, list };
    el.classList.add("up");
    put(el, el._x, el._y, 0, 1.1);
    hints(list);
    api.burst({ dur: 0.05, type: "bandpass", f: 1400, vol: 0.04 });
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, touch: e.pointerType === "touch", over: null, holdT: 0 };
    try { V.grid.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
  }
  function drop() {
    if (!sel) return;
    const el = sel.el;
    el.classList.remove("up");
    const { x, y } = sqXY(sel.from);
    const x0 = el._x, y0 = el._y;
    tween(140, (k) => put(el, x0 + (x - x0) * k, y0 + (y - y0) * k, 0, 1.1 - 0.1 * k));
    sel = null; hints(null); fan(null);
  }
  function onDown(e) {
    api.ac();
    if (!OPEN || BUSY) return;
    if (END) { reset(); return; }
    if (game.turn() !== "w") { if (!CATRUN) catTurn(); return; }
    const s = squareAt(e);
    if (sel && s && s !== sel.from && sel.list.some((m) => m.to === s)) { play(sel.from, s, null, false); return; }
    const p = s && game.get(s);
    if (sel && (!p || p.color !== "w" || s === sel.from)) {
      if (s === sel.from) { drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, again: true, touch: e.pointerType === "touch", over: null, holdT: 0 }; try { V.grid.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } return; }
      drop(); return;
    }
    if (sel) drop();
    if (p && p.color === "w" && canPlay()) { e.preventDefault(); lift(s, e); }
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id || !sel) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    const r = V.grid.getBoundingClientRect(), sq = LY.sq;
    const up = drag.touch ? sq * 0.55 : sq * 0.12;
    put(sel.el, LY.gx + (e.clientX - r.left) - sq / 2, LY.gy + (e.clientY - r.top) - sq / 2 - up, 0, 1.12);
    const s = squareAt({ clientX: e.clientX, clientY: e.clientY - up });
    if (fanEl) { fanPick(e.clientX, e.clientY - up); return; }
    if (s !== drag.over) {
      drag.over = s;
      clearTimeout(drag.holdT);
      const promo = s && sel.list.some((m) => m.to === s && m.promotion);
      if (promo) { const d = drag; drag.holdT = setTimeout(() => { if (drag === d && sel && d.over === s) fan(s); }, 1000); }
    }
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    clearTimeout(d.holdT);
    try { V.grid.releasePointerCapture(e.pointerId); } catch (x) { /* fine */ }
    if (!sel) return;
    if (!d.moved) { if (d.again) drop(); return; }
    const up = d.touch ? LY.sq * 0.55 : LY.sq * 0.12;
    let to = squareAt({ clientX: e.clientX, clientY: e.clientY - up }), promo = null;
    if (fanEl) {
      if (!fanEl._near && to !== fanEl._sq) { drop(); return; }
      promo = fanEl._pick || "q"; to = fanEl._sq;
    }
    if (to && to !== sel.from && sel.list.some((m) => m.to === to)) play(sel.from, to, promo, true);
    else drop();
  }
  function onCancel() { if (drag) { clearTimeout(drag.holdT); drag = null; drop(); } }

  // the promotion fan: four pieces spread above the square after a second's hold
  function fan(s) {
    V.fan.textContent = "";
    fanEl = null;
    if (!s) return;
    const { x, y } = sqXY(s), sq = LY.sq;
    fanEl = { _sq: s, _pick: "q", items: [] };
    ["n", "b", "r", "q"].forEach((t, i) => {
      const a = (-160 + i * 46.7) * (Math.PI / 180);
      const el = document.createElement("i");
      el.className = "cz-p cz-f";
      el.innerHTML = sym("w" + t.toUpperCase());
      const fx = Math.max(4, Math.min(LY.W - sq - 4, x + Math.cos(a) * sq * 1.35)), fy = y + Math.sin(a) * sq * 1.35;
      el.style.transform = `translate3d(${fx}px,${fy}px,0)`;
      el._t = t; el._cx = fx + sq / 2; el._cy = fy + sq / 2;
      V.fan.append(el);
      fanEl.items.push(el);
    });
    api.burst({ dur: 0.08, type: "bandpass", f: 2600, vol: 0.05 });
    fanPick(-1e4, -1e4);
  }
  function fanPick(cx, cy) {
    if (!fanEl) return;
    let best = null, bd = LY.sq * 0.95;
    for (const it of fanEl.items) {
      const d = Math.hypot(cx - it._cx, cy - it._cy);
      if (d < bd) { bd = d; best = it; }
    }
    fanEl._pick = best ? best._t : "q";
    fanEl._near = !!best;
    for (const it of fanEl.items) it.classList.toggle("on", it._t === fanEl._pick);
  }

  async function play(from, to, promo, dragged) {
    const s0 = sel;
    if (!s0) return;
    const cand = s0.list.filter((m) => m.to === to);
    if (!cand.length) { drop(); return; }
    const want = cand.some((m) => m.promotion) ? promo || "q" : undefined;
    let m;
    try { m = game.move({ from, to, promotion: want }); } catch (e) { drop(); return; }
    settle();
    const el = s0.el, tk = TOKEN;
    sel = null; hints(null); fan(null);
    el.classList.remove("up");
    BUSY = true;
    try {
      save(); mini();
      const { x, y } = sqXY(to), x0 = el._x, y0 = el._y;
      await aftermath(m, el, tk, () => tween(dragged ? 110 : 260, (k) => put(el, x0 + (x - x0) * k, y0 + (y - y0) * k, 0, 1.1 - 0.1 * k)));
      if (!alive(tk)) return;
      if (game.isGameOver()) { await gameOver(tk); return; }
    } finally { BUSY = false; }
    if (alive(tk)) setTimeout(() => { if (alive(tk)) catTurn(); }, 380);
  }

  // ---------- his moves ----------
  async function think(fen) {
    try {
      if (!ENG) ENG = makeEngine();
      const r = await Promise.race([ENG.search(fen), sleep(9000).then(() => null)]);
      if (r && r.lines.length) return r;
    } catch (e) { console.warn("chess engine", e && e.message); }
    try { if (ENG) ENG.kill(); } catch (e) { /* gone */ }
    ENG = null;
    return null;
  }
  async function catTurn() {
    if (BUSY || END || game.turn() !== "b" || game.isGameOver()) return;
    const tk = TOKEN;
    BUSY = true; CATRUN = true;
    try {
      if (!(await walkIn(tk))) return;
      await sleep(250);
      if (!alive(tk)) return;
      V.cat.classList.add("think");
      THINKING = true;
      const fen = game.fen(), t0 = performance.now();
      const legalN = game.moves().length;
      const want = legalN === 1 ? 700 : 1000 + Math.random() * 3000;
      wander(tk);
      const res = await think(fen);
      THINKING = false;
      if (game.fen() !== fen) return;
      const pick = pickMove(game, res ? res.lines : fallbackLines(game)) || pickMove(game, fallbackLines(game));
      if (!pick) return;
      const m = game.move({ from: pick.m.from, to: pick.m.to, promotion: pick.m.promotion });
      settle();
      save(); mini();
      if (!OPEN) return;
      const rest = want - (performance.now() - t0);
      if (rest > 0) await sleep(rest);
      clearTimeout(gazeT);
      if (!alive(tk)) { rebuild(); return; }
      V.cat.classList.remove("think");
      V.cat.classList.toggle("flat", pick.best < -150);
      // stare at the piece, then reach for it
      const el = PE.get(m.from);
      const a = sqXY(m.from), b = sqXY(m.to), sq = LY.sq;
      gaze(a.x + sq / 2, a.y + sq / 2);
      await sleep(450);
      if (!alive(tk) || !el) { rebuild(); return; }
      await pawTo(a.x + sq / 2, a.y + sq * 0.3, 430, ease.out);
      tok(0.5);
      await pawTo(a.x + sq / 2, a.y + sq * 0.38, 110, ease.io);
      gaze(b.x + sq / 2, b.y + sq / 2);
      const p0 = { ...paw };
      await aftermath(m, el, tk, () => tween(520, (k) => {
        paw = { x: p0.x + (b.x - a.x) * k, y: p0.y + (b.y - a.y) * k };
        arm(paw.x, paw.y);
        put(el, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
      }, ease.io));
      if (!alive(tk)) { arm(null); paw = null; return; }
      await pawHome();
      gaze();
      if (game.isGameOver()) { await gameOver(tk); return; }
      if (game.isCheck()) { catClass("smug", 1900); purr(1.2); }
    } catch (e) {
      console.error("chess", e);
    } finally {
      THINKING = false; CATRUN = false;
      BUSY = false;
      if (V) V.cat.classList.remove("think");
      if (!OPEN && ENG) { ENG.kill(); ENG = null; }
    }
  }
  function wander(tk) {
    clearTimeout(gazeT);
    const step = () => {
      if (!alive(tk) || !THINKING) return;
      const sqs = [...PE.keys()];
      const s = sqs[Math.floor(Math.random() * sqs.length)];
      if (s) { const p = sqXY(s); gaze(p.x + LY.sq / 2, p.y + LY.sq / 2); }
      gazeT = setTimeout(step, 600 + Math.random() * 900);
    };
    step();
  }

  // ---------- endings ----------
  function settle() {
    if (game.isGameOver()) END = game.isCheckmate() ? (game.turn() === "w" ? "cat" : "you") : "draw";
  }
  async function gameOver(tk) {
    settle();
    save(); mini();
    if (END === "cat") {
      // he knocks your king over and strolls off
      const k = (game.findPiece({ type: "k", color: "w" }) || [])[0], el = k && PE.get(k);
      catClass("smug");
      purr(1.6);
      await sleep(600);
      if (!alive(tk)) return;
      if (el) {
        const p = sqXY(k), sq = LY.sq;
        await pawTo(p.x + sq * 0.2, p.y + sq * 0.2, 480);
        whoosh();
        const p0 = paw || shoulder();
        await tween(420, (q) => { put(el, p.x + sq * 0.18 * q, p.y + sq * 0.12 * q, 82 * q); paw = { x: p0.x + sq * 0.25 * q, y: p0.y + sq * 0.15 * q }; arm(paw.x, paw.y); }, ease.in);
        if (!alive(tk)) return;
        tok(1);
        await tween(240, (q) => put(el, p.x + sq * 0.18, p.y + sq * 0.12 - Math.sin(q * Math.PI) * sq * 0.06, 82 + Math.sin(q * Math.PI) * 6), ease.lin);
        await pawHome();
      }
      await sleep(700);
      if (!alive(tk)) return;
      mew(false);
      V.cat.classList.remove("smug");
      await walkOff(tk);
    } else if (END === "you") {
      // he swats everything off the board
      V.cat.classList.add("flat");
      mew(true);
      await sleep(700);
      if (!alive(tk)) return;
      const sq = LY.sq, { gx, gy, S } = LY;
      const els = [...PE.values()];
      PE.clear();
      LOOSE = els;
      els.forEach((el) => el.classList.add("dead"));
      const flying = [];
      const launched = new Set();
      const launch = (el, i) => {
        launched.add(el);
        const p = looseXY(i), x0 = el._x, y0 = el._y, hop = sq * (1 + Math.random() * 1.5);
        flying.push(tween(700 + Math.random() * 300, (q) => put(el, x0 + (p.x - x0) * q, y0 + (p.y - y0) * q - hop * 4 * q * (1 - q), p.r * q, 1 - 0.15 * q), ease.lin).then(() => { if (alive(tk)) tok(0.4); }));
      };
      for (const pass of [0, 1]) {
        const ltr = pass === 0;
        const y = gy + S * (pass ? 0.72 : 0.3);
        await pawTo(ltr ? gx - sq * 0.2 : gx + S + sq * 0.2, y, 300);
        whoosh();
        await tween(520, (q) => {
          const x = ltr ? gx + S * q : gx + S * (1 - q);
          paw = { x, y: y + Math.sin(q * Math.PI) * sq * 0.6 };
          arm(paw.x, paw.y);
          els.forEach((el, i) => {
            if (launched.has(el)) return;
            const cx = el._x + sq / 2, cy = el._y + sq / 2;
            const hit = Math.abs(cx - paw.x) < sq * 0.9 && (pass === 1 || cy < gy + S * 0.5);
            if (hit) launch(el, i);
          });
        }, ease.io);
        if (!alive(tk)) return;
      }
      els.forEach((el, i) => { if (!launched.has(el)) launch(el, i); });
      await pawHome();
      await Promise.all(flying);
      await sleep(300);
      if (!alive(tk)) return;
      await walkOff(tk);
    } else {
      // a draw: he will not have it, and leaves
      V.cat.classList.add("flat");
      await sleep(900);
      if (!alive(tk)) return;
      await walkOff(tk);
    }
    if (V) V.cat.classList.remove("flat", "smug");
  }

  // tap the board after the end: the pieces stand up again and he comes back
  async function reset() {
    if (BUSY) return;
    BUSY = true;
    const tk = TOKEN;
    try {
      game = new Chess(); END = null;
      save(); mini();
      if (ENG) ENG.fresh();
      const old = [...V.layer.children];
      await tween(260, (k) => old.forEach((el) => { el.style.opacity = String(1 - k); }));
      rebuild();
      const els = [...PE.values()].sort((a, b) => ri(a._sq) - ri(b._sq));
      els.forEach((el) => { el.style.opacity = "0"; });
      await tween(1100, (t) => els.forEach((el, i) => {
        const k = Math.max(0, Math.min(1, (t * 1100 - i * 22) / 320)), e = ease.out(k);
        const p = sqXY(el._sq);
        el.style.opacity = String(k);
        put(el, p.x, p.y - LY.sq * 0.5 * (1 - e), 0, 1.25 - 0.25 * e);
        if (k >= 1 && !el._t) { el._t = 1; if (i % 4 === 0) tok(0.35); }
      }), ease.lin);
      els.forEach((el) => { el.style.opacity = ""; el._t = 0; });
    } finally { BUSY = false; }
    if (alive(tk)) walkIn(tk);
  }

  // ---------- open / close ----------
  function open() {
    if (OPEN) return;
    if (!V) build();
    clearTimeout(hideT);
    OPEN = true;
    TOKEN++;
    BUSY = CATRUN; sel = null; drag = null; fan(null); hints(null);
    CAT_HERE = !END && (game.history().length > 0 || CATRUN);
    V.cat.className = CATRUN ? "cz-cat think" : "cz-cat";
    V.style.display = "block";
    layout();
    rebuild();
    arm(null); paw = null;
    requestAnimationFrame(() => V && V.classList.add("on"));
    closeView = api.openView(hide);
    if (!ENG) { try { ENG = makeEngine(); } catch (e) { ENG = null; } }
    const tk = TOKEN;
    if (!END) setTimeout(async () => {
      if (!alive(tk)) return;
      if (game.turn() === "b") catTurn();
      else walkIn(tk);
    }, 650);
  }
  function hide() {
    OPEN = false;
    closeView = null;
    TOKEN++;
    clearTimeout(gazeT);
    if (drag) { clearTimeout(drag.holdT); drag = null; }
    stopTweens();
    catMoving = false;
    if (sel) { sel.el.classList.remove("up"); sel = null; }
    fan(null); hints(null); arm(null); paw = null;
    if (ENG && !THINKING) { ENG.kill(); ENG = null; }
    V.classList.remove("on");
    hideT = setTimeout(() => { if (!OPEN && V) V.style.display = "none"; }, 450);
    mini();
  }
}

// ---------------------------------------------------------------- Bakunin, drawn once

function headSVG() {
  return `<g class="cz-head">
    <g class="cz-ear l"><path d="M60 58 L53 13 L91 40 Z" fill="#141414"/><path d="M63 50 L59 24 L82 41 Z" fill="#d38b97"/></g>
    <g class="cz-ear r"><path d="M140 58 L147 13 L109 40 Z" fill="#141414"/><path d="M137 50 L141 24 L118 41 Z" fill="#d38b97"/></g>
    <ellipse cx="100" cy="72" rx="48" ry="41" fill="#141414"/>
    <path d="M100 46 Q96 62 86 77 Q74 92 82 104 Q100 115 118 104 Q126 92 114 77 Q104 62 100 46 Z" fill="#f2eee6"/>
    <ellipse cx="80" cy="68" rx="10.5" ry="9.5" fill="#86c64e" stroke="#2c4a18" stroke-width="1.3"/>
    <ellipse cx="120" cy="68" rx="10.5" ry="9.5" fill="#86c64e" stroke="#2c4a18" stroke-width="1.3"/>
    <g class="cz-pup"><ellipse cx="80" cy="68" rx="2.6" ry="7.4" fill="#0b0b0b"/><ellipse cx="120" cy="68" rx="2.6" ry="7.4" fill="#0b0b0b"/>
      <circle cx="83.5" cy="64" r="1.7" fill="#fff" opacity=".85"/><circle cx="123.5" cy="64" r="1.7" fill="#fff" opacity=".85"/></g>
    <rect class="cz-lid" x="68" y="57.5" width="24" height="10.5" fill="#141414"/>
    <rect class="cz-lid" x="108" y="57.5" width="24" height="10.5" fill="#141414"/>
    <path d="M95 86 H105 L100 92 Z" fill="#e0909c"/>
    <path class="cz-mouth" d="M100 92 Q97 97 92 95 M100 92 Q103 97 108 95" stroke="#4a4040" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path class="cz-grin" d="M100 92 Q96 99 89 94 M100 92 Q104 99 111 94" stroke="#4a4040" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M86 92 L50 85 M86 96 L52 101 M114 92 L150 85 M114 96 L148 101" stroke="#fff" stroke-width="1" opacity=".7" stroke-linecap="round"/>
  </g>`;
}
function leg(x, y, h, cls) {
  return `<g class="cz-leg ${cls}"><rect x="${x}" y="${y}" width="16" height="${h}" rx="7.5" fill="#141414"/><rect x="${x}" y="${y + h - 15}" width="16" height="15" rx="7" fill="#f2eee6"/></g>`;
}
function catSVG() {
  return `<g class="cz-sit">
      <path class="cz-tail" d="M146 186 C184 188 194 160 186 132 C182 118 171 116 168 126" stroke="#141414" stroke-width="13" fill="none" stroke-linecap="round"/>
      <path d="M38 200 C30 144 60 104 100 102 C140 104 170 144 162 200 Z" fill="#141414"/>
      <path d="M80 110 Q100 101 120 110 Q124 150 100 194 Q76 150 80 110 Z" fill="#f2eee6"/>
      <rect x="70" y="148" width="20" height="54" rx="9" fill="#141414"/><rect x="70" y="182" width="20" height="20" rx="8" fill="#f2eee6"/>
      <rect x="110" y="148" width="20" height="54" rx="9" fill="#141414"/><rect x="110" y="182" width="20" height="20" rx="8" fill="#f2eee6"/>
      ${headSVG()}
    </g>
    <g class="cz-walk">
      <path class="cz-wtail" d="M44 116 C20 108 16 82 28 62 C33 55 40 57 38 64" stroke="#141414" stroke-width="12" fill="none" stroke-linecap="round"/>
      ${leg(52, 124, 50, "a")}${leg(126, 124, 50, "b")}
      <g class="cz-bob"><ellipse cx="94" cy="122" rx="62" ry="33" fill="#141414"/>
      <path d="M122 146 Q134 114 158 116 Q164 146 134 156 Z" fill="#f2eee6"/></g>
      ${leg(70, 128, 48, "b")}${leg(144, 126, 50, "a")}
      <g class="cz-bob"><g transform="translate(97 50) scale(.64)">${headSVG()}</g></g>
    </g>`;
}
