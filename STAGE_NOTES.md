# Stage notes: the Cholo Bangladesh stage in /experience

References:

- `design/cholo-stage-full.png`: the full stage, straight on (the brief calls it `.jpg`).
- `design/cholo-stage-reference.png`: a second, wider angle from further back and slightly left (the same photo as `design/immersive-reference.png`).

Units are metres. The origin is the centre of the stage front edge. +x is right, +y is up, −z is towards the back of the stage and +z is towards the crowd. All positions live in `src/components/experience/stage/stageLayout.ts`.

## What the photos show

### Roof (the most recognisable part)

- **Pitched (A-frame) roof**, not a flat grid. Two sloped rafters at the front meet at a peak above the centre; the same shape repeats at the back, and a ridge beam runs front to back.
- **A deep horizontal box truss at eave height** across the whole front. It is wider than the towers and laced with dense zig-zag diagonals. In the photo it is the brightest silver element.
- **Vertical posts** inside the front triangle, from the eave beam up to the rafters, plus diagonal web members.
- **Corner towers**: tall square lattice towers at both ends of the roof. Their tops stick up above the eave beam and end in small square plates.
- **Secondary legs**: thinner towers under the roof, closer in, near the edges of the arch.
- **Roof sign**: "চলো বাংলাদেশ" in outlined neon letters, white with a pink/red edge. It sits in the front triangle under the peak, about 10 m wide.
- The truss reads silver and warm against a black sky because it is front-lit.

### Main screen

- **Arch screen** at the back centre: a doorway shape (flat bottom, semicircle top), about 10 m wide and 8–9 m tall.
- It shows bright blue/cyan content with the brush-stroke logo.
- **Two green neon outlines** follow the arch, a hand's width apart.

### Stage deck, runway and platform

- A dark deck about 1.8 m high. A **red neon line** runs along its front edge, with a step where it meets the runway.
- A **runway** goes from the centre front into the crowd. Its edges are lit white/grey.
- The runway ends in a **round platform** ringed with **red neon**.

### Side wings (left and right, mirrored)

- They start beside the arch and run far out to both sides, bending slightly towards the crowd at the ends.
- **Cyan LED columns** of very different widths and heights in an uneven rhythm. Some stand on the ground; some float as panels higher up. There are two depths of them.
- **Horizontal neon lines** cross each wing in front of the columns, alternating **red** and **green**. They are not perfectly straight: they dip and kink slightly.
- A **blue/purple strip** runs along the ground at the base of the wings.
- Dark scaffolding stands behind the wings.

### Further out

- **Delay / scaffold towers** stand well to the left and right of the stage, in front of it, with small lamps on top.

### Effects

- **Pyro fountains** stand on the roof: fans pointing straight up and slightly outward at four places, plus a pair that crosses in an **X above the arch and the sign**. The sparks are white-gold with long trails that fall back.
- **CO2 smoke jets**: white bursts at the stage front, left and right of the runway.

### Sky and atmosphere

- The sky is a deep blue-black, with faint haze lit by the stage and no stars.
- The crowd is a dark mass with phone lights. The crowd is kept as it is.

## How it maps to the kit

| Element | Kit piece | Where (stage coordinates) |
|---|---|---|
| Deck | box | 24 × 12 m, 1.8 m high; red NeonLine on the front edge |
| Runway + platform | box + cylinder | 3 m wide, 9 m long in total; platform radius 3 m centred at z = 6, red NeonLine ring |
| Arch screen | ArchScreen | 10 × 8.5 m, centred at x = 0, z = −9, on the deck; two green NeonLines 0.25 m apart |
| Roof | TrussBeam | span 36 m (x = ±18), eaves 14 m, ridge 19 m, z = +2 … −12 (2 m cantilever) |
| Corner towers | TrussTower | x = ±17 at z = 0 and z = −12, poking above the eaves |
| Roof sign | NeonSign | under the front peak, about 10 m wide |
| Wings | LedColumn + NeonLine | x = ±6 … ±32, curving 5 m towards the crowd; two rows of columns; lines at 1, 2.6, 4.2, 5.8, 7.4 m; purple ground strip |
| Delay towers | TrussBeam (scaffold) | x = ±42, z = +10, 13 m tall, 6 lamps each |
| Pyro | PyroFountain | roof at x = −15, −7, +7, +15 (fans); x = ±3 (crossing X) |
| Smoke | SmokeJet | stage front at x = ±4 and ±10 |

The whole stage sits at `ORIGIN_Z = −39.6` in scene space. This puts the edge of the round platform 0.6 m behind the crowd barrier (z = −30), so the camera walk is unchanged.

## Wide shot against the photo

Left: `design/cholo-stage-full.png`. Right: the render from (0, 12, 60) with a 24° lens and the full pyro show (`design/cholo-stage-render-tele.png`). The same position with the normal 50° lens is `design/cholo-stage-render-wide.png`. At 50° the stage is small in the frame, because the photo was taken with a long lens.

![Photo and render side by side](design/cholo-stage-compare.png)

To retake these shots, run `npm run dev` and open `/experience?pyro&camera=0,12,60&fov=24`. `?camera`, `?pyro` and `?debug` only work on the dev server and are removed from the production bundle.

### What already matches

The pitched A-frame roof and its deep eave truss. The corner towers poking above the roof. The neon sign under the peak. The arch with two green outlines. The red deck edge stepping down to the runway. The round platform with its red ring. Cyan LED wings with red and green lines across them and a purple strip along the ground. Delay towers. Pyro fans on the roof and the crossing X above the arch.

### What still differs

1. **Arch screen content.** In the photo the arch is bright blue with the brush logo. Ours shows the existing band screen content, which is navy with text when idle. The content logic was to be kept, so only the dome above it takes the view's colour.
2. **Pyro height.** The photo's fountains reach far above the roof, and the X crosses high over the sign. Ours are shorter, so the sparks stay in frame on phones during the walk.
3. **Sky.** The photo's sky is brown-grey haze lit by the stage. Ours is near black (#05070D) with faint haze and a vignette.
4. **Moving beams.** We keep the moving beams tied to band colours, as the brief asks. The photo was taken in a moment without them.
5. **Not built:** the dark scaffolding behind the wings, performers on the deck, and the crowd in front of the stage. The crowd is there, but the review camera hides the foreground crowd.
6. **Wing columns.** Ours are uniformly cyan. The photo mixes teal and green and has darker gaps.

### Fixed after the first comparison

- The roof was washed out. The stage light moved and was dimmed (260 → 90), and the warm wash dropped from 3.2 to 0.9.
- The neon and LED faces were close to white. Glow was lowered to 1.45 (neon) and 0.78 (LED).
- The deck neon kinked where it steps down to the runway. It is now made of straight pieces.
- The wing lines were barely visible from far away. They are now 0.13 m thick (from 0.09).
- The ending had a green cast. The ending background on the screen is now neutral, and the neon dims slightly instead of brightening.
- The barrier strip bloomed across the portrait ending. It is dimmed.

## Deliberate changes from the brief

- **Runway length.** The runway is 9 m long including the platform, so the platform is centred at z = +6. This keeps the platform behind the barrier.
- **Secondary legs** at x = ±10.5, seen in the photo, were added to the roof.
- **Lights.** The front wash uses two point lights instead of spotlights, which keeps the bundle smaller. The floor beams now stand beside the arch rather than on the stage lip, where they glared into the camera.
- **Camera and fog.** The 360° orbit radius is now 34–42 m so it clears the wings and towers. Fog density is 0.008. The camera's look target follows the arch's z position.
- **Brand files.** `/public/brand/cholo-sign.svg` does not exist, so the roof sign is drawn as outlined "চলো বাংলাদেশ" text in Hind Siliguri. `/public/brand/cholo-logo.png` does not exist either, so the intro uses the existing official logo `/brand/cholo-bangladesh-480.webp`. Add either file and the page picks it up on its own.
- **Reference files.** The brief names `.jpg` reference files. The copies in `design/` are `.png`.

## Tunables

Everything is in `src/components/experience/stage/stageLayout.ts`:

- `LAYOUT`: sizes and positions.
- `colors`.
- `glow`: neon, LED and sign brightness.
- `light`: wash and stage light.
- `bpm`: idle tempo and one tempo per band.
- `sparks`: particle counts, life, speed, gravity and trail length.
- `cues`: durations for band changes, the ending and arrival, and how often the ending repeats.
- `fixtures`: lamps under the roof.
- `truss`: member thickness and lacing spacing.

Phones get half the LED columns, half the lacing diagonals, half the sparks and fewer smoke particles.

## Measurements

These were taken on the production build, except draw calls, which come from `?debug` on the dev server.

| Check | Result |
|---|---|
| Draw calls / triangles, desktop at the crowd start | 47 / 69.5k |
| Draw calls / triangles, wide shot | 46 / 69.4k |
| Draw calls / triangles, phone | 43 / 44.6k |
| `/experience` JavaScript, gzipped | 399.8 kB (budget 400) |
| Frame rate, 390×844 with CPU slowed ×4 | 59 at arrival, 60 at a band step |
| Reduced motion | no canvas, the simple show is used |

## Realism and smoothness

- **Arch screen** (`stage/screen.ts`): each picture is drawn once, then cross-faded in the shader (`XP.screenFade`). The same shader inputs draw its reflection in the deck.
- **No freezes on a band change**: `lineup/Lineup.tsx` rehearses the first band unseen while the visitor is in the crowd, keeps the shared shaders alive between bands, and uploads the next photo in a quiet moment. Photos are decoded in the background (`lineup/standee.ts`).
- **Slower computers**: resolution steps down by itself when frames keep taking too long (`XP.dpr.slowFrame`, `XP.dpr.floor`). `XP.smoothEdges` is the edge smoothing.
- **Home page still** (`public/brand/stage-night.webp`): a picture of this stage. Take a new one if the stage changes a lot.
