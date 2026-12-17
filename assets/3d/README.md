# assets/3d: models from the "assets" stream

All files are GLB, Y up, metres, standing on y=0, meshopt-compressed (load with `GLTFLoader.setMeshoptDecoder`, already in vendor/three/addons).
Textures are WebP, at most 1024 px. Previews are in `previews/`.

| file | size | real size | parts |
|---|---|---|---|
| gramophone.glb | 44 KB | 0.39 × 0.55 × 0.46 m | `Gramophone` > `Body` (static), `Platter` (spin it about local Y; its origin is the record centre), `Platter/Record` (the disc: show or hide it when the record is put on or taken off), `Tonearm` (origin at the horn joint; rotate about local Z by about +0.3 rad to lift the needle). The needle tip in Tonearm-local model units is about (-0.348, -0.15, 0.038); multiply by the root scale 0.579. Low-poly, flat colours. |
| record.glb | 6 KB | Ø 0.19 m, 1 cm thick | `RecordDisc` > `Record`: the same disc as on the gramophone, centred and lying flat. Goes inside the front cover. |
| computer.glb | 24 KB | 0.50 × 0.33 × 0.30 m | Beige 90s PC with monitor, keyboard, mouse and speakers. Mesh **`Screen`** has planar UVs (0..1, v up): `screen.material = new MeshBasicMaterial({map: new CanvasTexture(canvas)})`, keeping the default `flipY = true`. The canvas should be about 4:3. |
| candle.glb | 600 KB | Ø 0.10 × 0.37 m | Brass candlestick with a white taper (PBR, Poly Haven). Mesh `Vert005` = holder + wax; `Vert005_1` = flame card (give it an additive/transparent material; put the PointLight there, at about y=0.35). Burn-down: a local clipping plane on the wax material (`material.clippingPlanes`, y from 0.36 down to 0.20), and move the flame and the light down with it. |

Cat: see `plusUltra/state/lib3d/assets.md`. A real cat should be about as long as 2–3 book spines are wide (body about 0.40–0.45 m from nose to the base of the tail, about 0.25 m high), never 5 books.
Wall calendar: better drawn on a CanvasTexture plane (Spanish month, crosses). The models we found have their own fixed printed grid.

Window photos: `../window/<season>-<time>[-rain|-snow].jpg`, 1280×1024, about 0.15–0.5 MB each: spring/summer/autumn × day/dusk/night, winter-day, winter-dusk, winter-night-snow, winter-day-snow, spring-day-rain, autumn-day-rain. The rain photos are only overcast and desaturated, so add the drops on the glass in the shader. autumn-night is a day photo graded to night.

Fonts: `../fonts/*.woff2`: IM Fell English 400 and italic, Cormorant Garamond 500/700/500 italic, Libre Caslon Text 400/700, Libre Caslon Display 400 (Latin subset).
