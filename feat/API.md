# Features for lib.cesio.es (Lecturas)

Static site on GitHub Pages: no server, no logins, no uploads, no cloud. Everything lives in the browser
(localStorage). Core = `app.js` + `index.html` (read both before writing anything). Each feature is
`feat/<name>.js` (ES module, `export default function init(api)`) plus an optional `feat/<name>.css`; the core
loads both. A feature never edits app.js, index.html or another feature's files.

## Rules every feature follows

- **No buttons, no labels, no instructions on screen.** Everything is done by touching, dragging or tapping
  objects drawn in the scene (a lamp cord, a pencil, a drawer knob). Position, shape and colour explain the
  object. Any in-world text (letters, notes, manuscripts) is Spanish, written like a person, never like an AI.
- Works with mouse and touch, on a phone in portrait (390×844) and on a desktop (1280×860). Use pointer
  events and `setPointerCapture`; set `touch-action:none` on things you drag.
- Look: walnut bookcase in lamplight. Palette walnut #5a3a22, wall #1b201d, paper #efe5cf, gilt #d9b86a,
  bookcloth oxblood/bottle green/navy/ochre. Fonts loaded: "EB Garamond", "Courier Prime". Draw with SVG,
  canvas or CSS; free images (CC0 etc.) are allowed if put under `feat/img/` with a line in `feat/CREDITS.md`.
- Sound: synthesize with `api.burst` / `api.tone` (WebAudio, see app.js). Short and quiet.
- Performance: no `requestAnimationFrame` loop or timer running while your thing is not on screen. No CSS
  `filter`/`mix-blend-mode` on anything inside the open book's pages (it makes page turns stutter).
- localStorage keys start with your feature name (`cat.x`, `pen.notes`...). Survive bad/missing stored data.
- Back button: a zoomed scene you open is registered with `const close = api.openView(onClose)`; call
  `close()` to leave it (it goes through history). `onClose` must hide your scene.
- Errors stay inside your module (try/catch around handlers you are unsure of). Never break the core.
- The cat: one cat in the whole site, **Bakunin**, a black-and-white tuxedo cat with green eyes, white chest
  and white socks, plump, slow, smug. Anyone who draws him keeps to that.

## Places to put things (all exist in index.html)

| slot (`api.slot(name)`) | where |
|---|---|
| `window` | wall above the bookcase, left 38 % |
| `chess` | wall above the bookcase, middle 18 % |
| `cork` | wall above the bookcase, right 38 % |
| `desk-l` | desk, between the small table and the leather mat |
| `desk-r` | desk, between the mat and the lamp |
| `side-tl`, `side-br` | side-table view (#side), top-left and bottom-right corners |

The reader (open book) has a **tray**: `api.tray.add(el, order)` puts your tool next to the book (a column on
the left in landscape, a row under the book in portrait). Tool size is the CSS var `--tool` (30–56 px).
Other parents: `api.rooms.{room, desk, reader, box, side, stable, mesa, mesaR, card}` and `#case`, `#wall`.

## api (window.LECTURAS is the same object)

State (getters): `CAT` (catalogue: `items`, `stages`), `BY[code]` → item `{c code, a author, o title, y year,
l note, p:[pages, widthPt, heightPt], b bytes}`, `ORDER` (reading order, null = bookend), `READING` (open item
or null), `SIDE` (side view open), `pf` (page-flip instance), `doc` (PDF.js document of the open book), `G`
(book geometry `{land, pw, ph, bw, left, top}`), `PAGES` (page elements; a PDF page has `dataset.pdf` = page
number), `N`, `HOLD`, `items`, `bundles`, `READ` (Set), `POS[c]` (last page), `SEEN[c]` (ms of last open),
`OPENS[c]` (times opened), `BORN` (first visit ms), `COL[c]` = [cloth, ink].

Events: `api.on(name, fn(detail))`
- `start` catalogue ready (also `api.ready(fn)` runs fn now if already started)
- `layout` the shelves were rebuilt (re-decorate spines: `#case .bk[data-c]`)
- `open {x}` a book opened; `built {x}` pages (re)built; `page {el, n, x}` a page element was created
  (add overlays inside `el`); `drawn {el, n, page, x}` its canvas was drawn (`page` = PDF.js page);
  `flip {idx, x}`; `tear {x, n, el}`; `close {x}`; `closed {x}`
- `side {on}`; `items` side table re-rendered; `stapled {b}`; `dropped {ids}`; `sent {o, ids}` (pigeon)

Doing things:
- `api.openBook(x, {page, bytes})` open a book at a page; `bytes` = a PDF you made (Uint8Array) for a book that
  is not on the shelf: `x = {c:"X1", a, o, y, p:[n,w,h], virtual:true}`. `api.closeReq()`.
- `api.turn(+1|-1)`, `api.flipTo(idx)`, `api.curIdx()`, `api.pageUnder(clientX)` → page index or null.
- `api.hold(name)` / `api.release(name)`: while a tool is in the hand, page turning and tearing stop (pointer
  events still reach you). Always release.
- `api.fetchPdf(c, onProgress)` decrypted bytes of a book; `api.srcBytes(c)` cached; `api.pjsDoc(c)` PDF.js doc;
  `api.pdfLib()` PDF.js module; `api.pdfLibMod()` pdf-lib module (`PDFDocument`, `rgb`, `StandardFonts`, `degrees`).
- `api.paperOf(x)` paper tone of a book `{age 0..1, css}`.
- Side table items: `api.addItem({k, ...fields})` puts a sheet on the side table (x/y/r/z filled in);
  `api.flyToTable(node, rect)` animates a node from `rect` `{left, top, w, h}` to the visible side table.
  `api.register(kind, {html(t), aspect(t), label(t), pdf({out, t, L, api}), tap(t)})` defines a new kind of
  sheet: `html` returns `<div class="paper" data-id="${t.id}" ...>`; `pdf` adds page(s) to the pdf-lib `out`.
  `api.itemsChanged()` after you edit items; `api.dropItem(o)`; `api.hide(id)` / `api.unhide(id)`;
  `api.target({el, accept(o), drop(o, itemEl, e)})` makes `el` a place sheets can be dropped on.
  `api.pdfHook.page.push(async ({out, page, t, L}) => {})` draw on every page of an outgoing PDF;
  `api.pdfHook.done.push(async ({out, ids, o, L}) => {})` once per PDF. `api.bump()` after changing anything
  those hooks draw, so cached PDFs are rebuilt.
- `api.shelf.gap(el)` / `api.shelf.ungap()` make the books beside `el` fall into its gap and stand up again.
- Sound: `api.ac()`, `api.burst({dur, type, f, q, vol, crackle, at})`, `api.tone(f0, f1, dur, vol, type, vib, at)`,
  `api.SFX.{rip, rustle, clack, crumple, flap, coo}`, `api.buzz(ms)`.
- Helpers: `esc, hash, rnd(seed)→()=>0..1, clamp, keep(key, default), ragged(side, seed, depth), snapshot`.

The core does the side table (sheets, stapler, bin), tearing, the shelf physics and the reader. `feat/mail.js`
owns the pigeon.
