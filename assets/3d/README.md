# assets/3d: models from the "assets" stream

All files are GLB, Y up, metres, standing on y=0, meshopt-compressed (load with `GLTFLoader.setMeshoptDecoder`, already in vendor/three/addons).
Textures are WebP, at most 1024 px. Previews are in `previews/`.

| file | size | real size | parts |
|---|---|---|---|
| gramophone.glb | 310 KB | about 0.46 m high (scaled at load) | CGTrader "Gramophone with disc", PBR wood/brass, one mesh (no separate platter/tonearm). Platter centre at 54.45 % / 55.96 % of its x/z box (ry=0), radius 11.9 % of its width: feat/gramophone.js puts record.glb there and spins it. `previews/gramophone-dock.webp` = transparent render used as the drop target while reading. |
| record.glb | 64 KB | Ø 2.2 model units (scale it to the platter) | CGTrader disc with PBR grooves and red label, lying flat. |
| computer.glb | 24 KB | 0.50 × 0.33 × 0.30 m | Beige 90s PC with monitor, keyboard, mouse and speakers. Mesh **`Screen`** has planar UVs (0..1, v up): `screen.material = new MeshBasicMaterial({map: new CanvasTexture(canvas)})`, keeping the default `flipY = true`. The canvas should be about 4:3. |
| candle.glb | 600 KB | Ø 0.10 × 0.37 m | Brass candlestick with a white taper (PBR, Poly Haven). Mesh `Vert005` = holder + wax; `Vert005_1` = flame card (give it an additive/transparent material; put the PointLight there, at about y=0.35). Burn-down: a local clipping plane on the wax material (`material.clippingPlanes`, y from 0.36 down to 0.20), and move the flame and the light down with it. |

| cat.glb | 400 KB | about 0.43 m long, 0.39 m high standing (already scaled ×0.6 inside the `Bakunin` root node) | Tuxedo domestic shorthair (black, white chest, muzzle and socks), skinned, one material `coat`. 37 clips: arch, flop, flop_idle, groom, head_tilt, idle, jump, knead, knead_lie, lie_down, lie_idle, lie_to_stand, loaf, loaf_idle, loaf_to_stand, paw_swipe, pounce, run, scratch_ear, sit, sit_idle, sit_to_stand, sleep, sleep_idle, slow_blink, sneak, stretch, tail_bat, tail_flick, tail_question, tail_quiver, tail_swish, tail_wave, trot, wake, walk, wiggle. For Bakunin: `sleep_idle` on a book, on a tap `wake` → `stretch` → `idle`/`slow_blink`, `walk` to move, `groom` and `loaf_idle` for variety. The eyes are dark lines in the texture (no green). Previews: `previews/cat.png`, `previews/cat-clips.png`. |

`props/` (Poly Haven, CC0, PBR, meshopt, real size in metres; the chess set in use is `models/chess_set.glb`): magnifying_glass_01, mantel_clock_01, round_spectacles, stationery_supplies, tea_set_01, vintage_stapler, fancy_picture_frame_01.

Cat size: a real cat should be about as long as 2–3 book spines are wide (body about 0.40–0.45 m from nose to the base of the tail, about 0.25 m high at the shoulder), never 5 books. A real cat should be about as long as 2–3 book spines are wide (body about 0.40–0.45 m from nose to the base of the tail, about 0.25 m high), never 5 books.
Wall calendar: better drawn on a CanvasTexture plane (Spanish month, crosses). The models we found have their own fixed printed grid.

Window photos: `../window/<season>-<time>[-rain|-snow].jpg`, 1280×1024, about 0.15–0.5 MB each: spring/summer/autumn × day/dusk/night, winter-day, winter-dusk, winter-night-snow, winter-day-snow, spring-day-rain, autumn-day-rain. The rain photos are only overcast and desaturated, so add the drops on the glass in the shader. autumn-night is a day photo graded to night.

Fonts: `../fonts/*.woff2`: IM Fell English 400 and italic, Cormorant Garamond 500/700/500 italic, Libre Caslon Text 400/700, Libre Caslon Display 400 (Latin subset).

`models/typewriter.glb` (300 KB, CGTrader 1940s typewriter, PBR) stands on the side table (feat/things3d.js, tap = feat/type.js). `models/pigeon.glb` (17 KB, CGTrader low-poly pigeon) sits on the window sill (tap = side table, feat/mail.js).
