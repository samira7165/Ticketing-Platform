# Members plan: the band line-up in 3D on the stage

Each band has two scroll steps in `/experience`. Step 1 (logo and name on the arch screen) stays as it is. Step 2 now brings the band members onto the stage as photo cut-outs ("standees") standing in a real line-up, instead of drawing them on the screen.

Not changed: the crowd, the stage build, the HUD layout, the normal site, the API shapes.

## Decisions, and where they differ from the brief

| Brief | What we do | Why |
|---|---|---|
| drei `<Html>`, `<Text>`, `ContactShadows` | Not used. Labels and hit areas are plain DOM positioned from the 3D scene each frame. Contact shadows are a soft dark ellipse decal. | drei isn't installed. Adding it costs bundle size we don't have (budget ≤ 400 kB gzipped before the stage shows). |
| KTX2 textures | WebP (PNG fallback) | The project has no KTX2 pipeline. |
| rembg background removal | `scripts/prepare-members.mjs` runs `rembg` if it is on the PATH; otherwise it expects PNGs that are already cut out | rembg isn't installed here. |
| Depth model | Optional. The script runs the command in `MEMBERS_DEPTH_CMD` if set; otherwise it skips silently | No depth model is installed. |
| Real SpotLights (max 8) | All spotlights are faked: an additive light cone, a bright floor pool, and a lighting factor in the standee shader | Same look with no extra lights, on desktop and on phones. |
| "Test assets: 3 bands with 4, 5 and 7 placeholder members" | Grey silhouette cut-outs in `public/bands/test/`, used only with `?members=test` on the dev server (Warfaze 7, LRB 4, Miles 5) | Test dummies must never show on the live site. |
| The attached Warfaze photo | Used as a visual reference only (seven people in a row, lit from above, with a coloured backlight) | It isn't in `assets-src/`, and cut-outs need one photo per member. |

## Data (`src/lib/event.ts`)

```ts
type BandMember = {
  name: string; role: string;
  photo: string;              // '/bands/<id>/members/<slug>.png' (a .webp copy is used when it exists)
  depth?: string;             // '/bands/<id>/members/<slug>.depth.png'
  position?: 'center' | 'left-1' | 'left-2' | 'left-3' | 'right-1' | 'right-2' | 'right-3' | 'drums';
  bio?: string;
};
export const BAND_MEMBERS: Record<string, BandMember[]> = { /* by band id; empty until the bands send their details */ };
```

- `lineupBands()` uses `BAND_MEMBERS[id]` and falls back to 4 placeholders (`[MEMBER NAME]`, `[ROLE]`), as now.
- The page checks which photo, webp and depth files exist on disk (as it already does), so missing files never 404.

## Stage layout (`lineup/layout.ts`, numbers in `XP.lineup`)

- **Front row:** a gentle arc, its middle 4 m in front of the arch screen (stage z −5) and its ends 1.5 m further back. Spacing is 1.7 m on wide screens and 1.05 m on portrait phones, capped so the row fits within 14 m.
- **Order:**
  - the lead vocalist in the centre (`role` contains "vocal");
  - guitars either side, alternating left and right;
  - bass next;
  - keys at the outer ends;
  - everyone else fills the remaining places.
  - The drummer (`role` contains "drum") goes on the riser at the back centre.
  - A member's `position` field overrides all of this.
- **Riser:** 3.2 × 2.2 m, 0.9 m high, centred 1.6 m in front of the arch. A drummer on it shows above the singer's head from the crowd.
- **Props** (low-poly, dark, one merged mesh per band):
  - a mic stand in front of every vocalist;
  - a drum-kit silhouette on the riser;
  - an amp box behind each guitarist and bassist.

## The standee (`lineup/standee.ts`)

- **Billboard:** a 1.8 m tall plane. Its width comes from the photo's aspect ratio. Its feet sit on the deck or riser, and it turns on Y only, so it stays upright.
- **Shader:**
  - photo texture, unlit, multiplied by a light factor;
  - `alphaTest` for clean edges;
  - a 1 px dark edge that hides halos;
  - a rim light in the band colour where the alpha falls off;
  - a hover boost and a dim level.
- **Depth:** with a depth map (desktop only), the plane is subdivided 64×128 and the body pushed forward up to 0.25 m.
- **No photo:** a dark silhouette drawn with the crowd's silhouette style, so the line-up still works.
- **Lighting per member (all faked):**
  - a narrow light cone from above;
  - a floor pool;
  - a contact shadow;
  - one ankle-height haze strip across the line-up.

## The sequence (scroll step 2 of each band)

Driven by a small state machine in `lineup/Lineup.tsx`. It only reads `xp.phase` and `xp.band`.

1. **Enter:**
   - stage lights fade to 20%;
   - the beams freeze;
   - the arch screen redraws with the band logo small at the top.
2. **Members appear** left to right, 180 ms apart. For each one:
   - a white cone snaps on;
   - the standee rises from under the deck over 600 ms with a slight overshoot (`easeOutBack`), while the deck face hides the part still below the floor;
   - a smoke puff and a few sparks go off at their feet;
   - after the rise, the cone warms to the band colour.
3. **After the last member:**
   - the lights return to 100% in the band colour;
   - the beams sweep again;
   - a pyro burst fires from the roof (the existing pyro, through a new `xp.pyroAt` cue).
4. **Labels:**
   - DOM, under each member: the name in Bricolage bold, the role in JetBrains Mono small caps;
   - the drummer's label sits above their head;
   - overlapping labels are pushed down a row;
   - phones show the name only.
5. **Camera:** while the step is on, it eases to a closer view from the photo pit, about 3.2 m high and looking at chest height. The distance is worked out from the line-up width and the screen's aspect ratio, so the whole row fits and no heads are cut off.
6. **Leave** (scrolling to the next band, or back):
   - members sink in reverse order, 300 ms each, 90 ms apart;
   - the cones switch off;
   - then the next step runs as before;
   - scrolling back brings this band's line-up back.

With reduced motion: the members and labels fade in together, with no lift, smoke, sparks or pyro. (Reduced motion normally opens the simple version, which already shows member cards.)

## Interaction (`lineup/LineupLayer.tsx`)

- **Hit areas:** a transparent button over each member, positioned from the scene every frame.
- **Hover (mouse):**
  - that member's light brightens and they scale to 1.04;
  - the others dim slightly;
  - the label turns into a glass tooltip (name · role).
- **Click or tap:** opens a member card in the HUD panel spot (photo, name, role, bio if there is one, "Request a song from {band}"). Esc closes it.
- **Keyboard:** Tab moves through the members left to right, and Enter opens their card.
- **Screen readers:** the aria-live region says "{band} on stage: {n} members".
- **Now on screen card:**
  - the member circles become buttons;
  - hovering a member on stage highlights their circle;
  - clicking a circle focuses that member on stage, going to the members step first if needed.
- **Shared state:** a tiny store, `lineup/store.ts`. The 3D scene writes positions into it; React only re-renders when hover, focus or the open card changes.

## Performance

- **Lazy loading:** `Lineup` (3D) loads with `React.lazy` after the stage is ready, and `LineupLayer` and `MemberPanel` with `next/dynamic`. The JS before the stage appears doesn't grow.
- **Textures:** only the current band and the next one are loaded; earlier ones are disposed. Phones cap textures at 1024 px and skip depth.
- **Draw calls:** about 6 per member (standee, cone, pool, shadow, puff and sparks share materials), plus one props mesh and one haze strip.

## Asset pipeline

`scripts/prepare-members.mjs` works through `assets-src/bands/<id>/members/*`. For each photo it:
1. removes the background with `rembg`, if rembg is available;
2. trims the transparent edges;
3. scales it to 1600 px tall;
4. adds 20 px of padding;
5. writes a PNG and a WebP to `public/bands/<id>/members/`;
6. optionally writes a depth map.

It uses Playwright's Chromium, which is already a dev dependency, so nothing new is installed. It never downloads anything. The README covers what photos to ask the bands for.

## Checks

- `npm run build` passes.
- The rest of `/experience` and the normal site are unchanged.
- Playwright screenshots at 1440×900 and 390×844 for each test band (`?members=test`):
  - logo step;
  - members mid-entrance;
  - full line-up;
  - hover on one member;
  - member card open.

  Check that no heads are cut off, labels don't overlap, and the drummer is on the riser.

## Changed while testing

- Camera framing keeps the line-up inside 70% of the screen's width on wide screens (94% on portrait), so the HUD's side panels don't cover the outer members. While framed, the cursor turns the camera 85% less.
- The band logo on the arch sits a little lower on the wall (120 px from the top of the canvas), so it stays visible under the top bar when the camera drops.
- Front-row labels share one baseline under the lowest feet and drop to a second or third row when they would touch. They are also kept inside the screen's edges.
- The HUD's direction tags (Contest tent ←, → Game booth) are hidden while members are on stage, because on phones they sat on top of the band.
- The drummer's hit area sits behind the front row's.

## Upgrade: real footage

Each member is shown as the best option available: a Gaussian splat (desktop, fast connection), then a looping
cut-out video, then a photo or poster frame, then a silhouette. Layout, timing, interaction and fallbacks are as above.

- **Video:** `members[].video = { webm, mov, poster }` is drawn with a `THREE.VideoTexture`. Safari plays the `.mov`
  (HEVC with alpha); every other browser plays the `.webm` (VP9 with alpha), or `-720.webm` on phones. If neither can
  play, the member shows the poster. Each clip starts at a random point of its loop. Only the band on stage has clips
  open, and they are closed and freed when its members leave.
- **Loop seam:** the 0.3 s crossfade is baked into the file by the prepare script rather than done at runtime, so there
  is one decoder per member and no seam. Measured on a test clip: the frame jump across the loop point (24.5 dB PSNR)
  is about the same as between two neighbouring frames (26.7 dB).
- **Keying:** the prepare script uses a green-difference matte (alpha from how much green exceeds red and blue), not
  ffmpeg's `chromakey`. A key on a single colour either missed the darker edges of the screen or also removed black
  clothes and hair. The video is encoded in BT.709 and tagged, because untagged BT.601 changed colours in Chrome.
- **Relighting (shader, photo and video):**
  - colour = footage × (the member's spotlight colour and level + the stage mood colour × `ambient`) × a slight
    contrast lift;
  - edges: ~1.5 px alpha erosion and a 1 px blur, despill, and no dark outline;
  - a band-colour rim on the edge, stronger at the top and on the side facing the nearest hung beam (Lights writes
    where the beams hit the deck).
  - Video frames are uploaded as sRGB by three, so the shader decodes them itself (`uSrgb`).
  - Splats are tinted with the same light through Spark's `recolor`.
- **Scale:** real height from `members[].height`, kept within 1.70–1.85 m (default 1.78). The cut-out is sized so the
  person, not the image with its 20 px padding, is that tall, with the feet on the deck.
- **Camera:** the brief asked for the camera ~1.1 m below the stage floor. From below deck height the front edge of the
  stage hides every member's feet, so the framing camera sits just above the deck (2.15 m: 0.35 m above it). We still
  look up at the band and the feet stay visible. Tunable as `XP.lineup.camera.height`.
- **One look:** film grain over the whole frame (`XP.grain`), plus a desktop-only depth of field while members are on
  stage (`XP.dof`). The depth of field reads the main render's depth texture, so cut-outs blur by their real outline.
  It is off while a splat is showing, because splats don't write depth.
- **Look-around:** turning is Y-only; while any flat (photo/video) member is on stage, the look-around stops at ±35°
  from the stage front (`XP.lineup.lookClamp`). An all-splat line-up has no limit.
- **Splats:** loaded with Spark (`@sparkjsdev/spark`, 2.7 MB) in its own chunk, only when a band on stage has one and the
  device is a desktop on a 4G-class connection without Data Saver. Fitted to height from the bounding box; y-down
  captures by default (`splatUp`).
