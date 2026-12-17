# assets/3d: models from the "assets" stream

All files are GLB, Y up, metres, standing on y=0, meshopt-compressed (load with `GLTFLoader.setMeshoptDecoder`, already in vendor/three/addons).
Textures are WebP, at most 1024 px. Previews are in `previews/`.

| file | size | real size | parts |
|---|---|---|---|
| gramophone.glb | 44 KB | 0.39 × 0.55 × 0.46 m | `Gramophone` > `Body` (static), `Platter` (spin it about local Y; its origin is the record centre), `Platter/Record` (the disc: show or hide it when the record is put on or taken off), `Tonearm` (origin at the horn joint; rotate about local Z by about +0.3 rad to lift the needle). The needle tip in Tonearm-local model units is about (-0.348, -0.15, 0.038); multiply by the root scale 0.579. Low-poly, flat colours. |
| record.glb | 6 KB | Ø 0.19 m, 1 cm thick | `RecordDisc` > `Record`: the same disc as on the gramophone, centred and lying flat. Goes inside the front cover. |
| computer.glb | 24 KB | 0.50 × 0.33 × 0.30 m | Beige 90s PC with monitor, keyboard, mouse and speakers. Mesh **`Screen`** has planar UVs (0..1, v up): `screen.material = new MeshBasicMaterial({map: new CanvasTexture(canvas)})`, keeping the default `flipY = true`. The canvas should be about 4:3. |
| candle.glb | 600 KB | Ø 0.10 × 0.37 m | Brass candlestick with a white taper (PBR, Poly Haven). Mesh `Vert005` = holder + wax; `Vert005_1` = flame card (give it an additive/transparent material; put the PointLight there, at about y=0.35). Burn-down: a local clipping plane on the wax material (`material.clippingPlanes`, y from 0.36 down to 0.20), and move the flame and the light down with it. |

| cat.glb | 400 KB | about 0.43 m long, 0.39 m high standing (already scaled ×0.6 inside the `Bakunin` root node) | Tuxedo domestic shorthair (black, white chest, muzzle and socks), skinned, one material `coat`. 37 clips: arch, flop, flop_idle, groom, head_tilt, idle, jump, knead, knead_lie, lie_down, lie_idle, lie_to_stand, loaf, loaf_idle, loaf_to_stand, paw_swipe, pounce, run, scratch_ear, sit, sit_idle, sit_to_stand, sleep, sleep_idle, slow_blink, sneak, stretch, tail_bat, tail_flick, tail_question, tail_quiver, tail_swish, tail_wave, trot, wake, walk, wiggle. For Bakunin: `sleep_idle` on a book, on a tap `wake` → `stretch` → `idle`/`slow_blink`, `walk` to move, `groom` and `loaf_idle` for variety. The eyes are dark lines in the texture (no green). Previews: `previews/cat.png`, `previews/cat-clips.png`. |

`props/` (Poly Haven, CC0, PBR, meshopt, real size in metres; the chess set in use is `models/chess_set.glb`): magnifying_glass_01, mantel_clock_01, round_spectacles, stationery_supplies, tea_set_01, vintage_stapler, fancy_picture_frame_01.

Cat size: a real cat should be about as long as 2–3 book spines are wide (body about 0.40–0.45 m from nose to the base of the tail, about 0.25 m high at the shoulder), never 5 books. A real cat should be about as long as 2–3 book spines are wide (body about 0.40–0.45 m from nose to the base of the tail, about 0.25 m high), never 5 books.
Wall calendar: better drawn on a CanvasTexture plane (Spanish month, crosses). The models we found have their own fixed printed grid.

Window photos: `../window/<season>-<time>[-rain|-snow].jpg`, 1280×1024, about 0.15–0.5 MB each: spring/summer/autumn × day/dusk/night, winter-day, winter-dusk, winter-night-snow, winter-day-snow, spring-day-rain, autumn-day-rain. The rain photos are only overcast and desaturated, so add the drops on the glass in the shader. autumn-night is a day photo graded to night.

Fonts: `../fonts/*.woff2`: IM Fell English 400 and italic, Cormorant Garamond 500/700/500 italic, Libre Caslon Text 400/700, Libre Caslon Display 400 (Latin subset).
