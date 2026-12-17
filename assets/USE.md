# How to use assets/tex

Colour maps only, JPG quality 80, all CC0 (see CREDITS.md). Paths below are relative to the site root.
"Tiles" = checked by tiling 2×2 and looking at the seam crossing at 1:1, plus an edge-difference metric.
Average colour = mean of all pixels, for tinting or as a fallback `background-color`.

| file | px | KB | tiles | avg | meant for |
|---|---|---|---|---|---|
| tex/walnut-v.jpg | 768×768 | 126 | yes | #593413 | bookcase sides and back, grain vertical |
| tex/walnut-h.jpg | 1024×1024 | 111 | yes | #3f220f | shelf planks, desk top, grain horizontal |
| tex/floor.jpg | 1024×1024 | 101 | yes (plank joints are part of the pattern) | #6c4314 | side-table room floor, planks run horizontally |
| tex/leather.jpg | 768×768 | 141 | yes | #1f3929 | desk mat, already dark green |
| tex/cloth.jpg | 1024×1024 | 170 | yes | #e2e2e2 | linen weave to multiply over coloured spines |
| tex/cork.jpg | 768×768 | 157 | yes | #aa703d | cork board |
| tex/paper.jpg | 1024×600 | 92 | yes | #eaeaea | paper sheets and pages, multiply |
| tex/wall.jpg | 1024×1024 | 124 | yes | #1d231f | wall behind the bookcase, already near #1b201d |
| tex/brass.jpg | 768×768 | 115 | yes | #ac8f51 | small fittings, brushed horizontally |

Total 1.11 MB.

## CSS

```css
/* bookcase sides/back */
background: #593413 url(assets/tex/walnut-v.jpg) 0 0 / 384px repeat;
/* shelf planks, desk top */
background: #3f220f url(assets/tex/walnut-h.jpg) 0 0 / 512px repeat;
/* floor */
background: #6c4314 url(assets/tex/floor.jpg) 0 0 / 512px repeat;
/* desk mat */
background: #1f3929 url(assets/tex/leather.jpg) 0 0 / 384px repeat;
/* book spine: keep the spine colour, add weave */
background: url(assets/tex/cloth.jpg) 0 0 / 256px repeat, #6b1f24;
background-blend-mode: multiply;
/* cork board */
background: #aa703d url(assets/tex/cork.jpg) 0 0 / 384px repeat;
/* paper sheet */
background: url(assets/tex/paper.jpg) 0 0 / 512px 300px repeat, #efe5cf;
background-blend-mode: multiply;
/* wall */
background: #1b201d url(assets/tex/wall.jpg) 0 0 / 512px repeat;
/* brass fittings */
background: #ac8f51 url(assets/tex/brass.jpg) 0 0 / 192px repeat;
```

Notes:
- cloth.jpg and paper.jpg are greyscale and high-key (cloth 200-255, paper 216-255), so `multiply` darkens the
  base colour by about 11 % (cloth) and 8 % (paper) on average and keeps its hue. Swap the base colour per spine (oxblood, bottle green,
  navy, ochre).
- To tint the woods or the wall, layer a colour on top with `background-blend-mode: multiply` or `color`, or use
  a semi-transparent gradient as the first background layer.
- Keep the background size at half the pixel size or smaller on phones to stay sharp on 2x screens.
- paper.jpg is not square: give both sizes (e.g. `512px 300px`) to keep its proportions.

## Not done

- marble.jpg (marbled endpaper): no CC0 marbled paper exists on ambientCG or Poly Haven (searched "marbled",
  "marbling", "endpaper", "ebru", "swirl"; only stone marble). Skipped.
- No source needed a login.
