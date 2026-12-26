# HUD plan: the 2D layer over /experience

Reference: `design/immersive-hud.png` (1440 × 900, page 7 of the design PDF; `design/immersive-hud@3x.jpg` is the full-resolution original).

The HUD is plain React and CSS over the canvas. It does not change the 3D scene, the normal site or any API shapes. All of it lives in `src/components/experience/hud/`, with its styles in `hud/hud.css`. `Experience.tsx` keeps the story state (scroll → step → band) and passes it in.

## Decisions agreed with the product owner

- **Zones are HUD-only.** The 3D scene has no zones. One config (`hud/zones.ts`) places the eight zones on the festival grounds in world metres. The map, direction tags and distances are drawn from it. Nothing new is added to the scene.
- **Primary buttons open features directly.** Because there are no 3D zones to walk to, a zone's primary button opens the feature's full UI in the overlay, with no camera glide.
- **No "Explore the grounds".** It is left out until an explore mode exists in the scene. "Look around 360°" stays.
- **Mute is a shared setting only.** It is a toggle (`hud/mute.ts`, remembered in localStorage) that any future audio follows. The experience has no sound yet.
- **No 3D phone light.** "Light up the crowd" changes the HUD and the count only.

## Elements → state, components and APIs

| # | Element | File | Reads / calls |
|---|---|---|---|
| 1 | Top bar: logo pill, mode switch, mute, Get your pass | `TopBar.tsx` | Logo links to `/`. "Normal site" calls `rememberMode('normal')` (lib/experience), the same as the old switch. Mute uses `hud/mute.ts`. Get your pass opens the existing `RegisterOverlay` (RegisterFlow). |
| 2 | Now on screen card | `NowOnScreen.tsx` | Line-up `bands` (lib/event `lineupBands`, from the page) and `band` / `step` from `Experience`. Member photo if `available` has it, otherwise initials. Previous and Next call `goTo(story step)`, the same scroll as the keyboard. `aria-live="polite"`. |
| 3 | Zone dock | `ZoneDock.tsx` | `zones.ts`. Active zone = `zone` state in `Hud`. `aria-pressed`. |
| 4 | Zone panel | `ZonePanel.tsx` (lazy) and `zone-content.tsx` | See the per-zone table below. Esc closes it. |
| 5 | Direction tags | `DirectionTags.tsx` | The camera store (`hud/camera.ts`), written about 4 times a second by `CameraProbe` (a read-only `useFrame` hook in the canvas) and read with `useSyncExternalStore`. The nearest off-screen zone on each side is shown. Click opens that zone. |
| 6 | Festival map | `FestivalMap.tsx` | Inline SVG scaled from `zones.ts` and `STAGE` (scene/layout values copied as plain numbers, so no three.js is loaded). "You are here" comes from the camera store. The dots open zones. |
| 7 | Light up the crowd, Look around 360° | `CrowdActions.tsx` | The count is the real number of passes taken (`GET /api/days` → `taken`); your own light adds one locally. Lit state is remembered in localStorage. Look around uses the existing `look` state. "I'm going" (the selfie clip maker) opens from a "Make your I'm going clip" link once your light is on. |
| 8 | Scroll hint | `ScrollHint.tsx` | Hidden after the first scroll (`step > 0`) and in look-around mode. |
| — | First-visit tips | `FirstTips.tsx` | Shown once (localStorage `gpc-hud-tips`), and can be dismissed. |
| — | Full feature UI | `FeatureOverlay.tsx` (lazy) | The site's own components: `MerchGrid`, `FinishTheLine`, `LyricsReader`, `PosterMaker`, `MomentWall`, `MusicContest`, `GoingClip`. Each is loaded with `next/dynamic` only when opened. The HUD fades to 30% and is made `inert` behind it. |

## Zone panels: data sources

| Zone | Where line | Rows | Tags | Primary button → |
|---|---|---|---|---|
| Request | MAIN STAGE · LED ARCH | The current band's songs, with request counts matched from `GET /api/requests?night=1` (title + artist) | TOP PICK (most requested), REQUEST, SENT (green) | **Send request**: the existing `sendRequest` → `POST /api/song-request`. Without a pass, RegisterFlow opens first and the request is sent after. |
| Doors | GATE · n M BEHIND | `GET /api/days`: the label, the close date and passes left | OPEN (green), UPCOMING (amber), CLOSED (muted) | **Get your pass** → RegisterOverlay |
| Merch | MERCH TENT · n M LEFT | `MERCH`, with claim state from the same localStorage keys as `MerchGrid` (`gpc-passes`, `gpc-merch`, game points) | FREE / CLAIMED (green), n PTS / AT GATE (amber), LOCKED (muted) | **Claim** on the selected item (same storage as the merch page). Otherwise **Open the merch table** → `MerchGrid` |
| Game | GAME BOOTH · n M RIGHT | `GET /api/game/daily`: today's 5 rounds (song · band); best score from `localGamePoints()` | LIVE (green) | **Play today's round** → `FinishTheLine` |
| Lyrics | SONGBOOK · n M | The current band's songs from the content songbook (`getContent().songs`, passed in by the page), else the band's set list | LYRICS (green), SOON (muted) | **Open the songbook** → `LyricsReader` |
| Poster | POSTER WALL · n M | `GET /api/fan/templates` | FREE (green) | **Make your poster** → `PosterMaker` |
| Moments | MOMENTS WALL · n M | `GET /api/moments`: the latest moments (caption, name · year) and the total | the year (amber) | **Share a moment** → `MomentWall` |
| Contest | CONTEST STAGE · n M | `GET /api/contest`: the phase, prize and closing date | OPEN (green), UPCOMING (amber), CLOSED (muted) | **Enter the contest** → `MusicContest` |

## States

- **Scroll story:** everything is shown.
- **Look around:** the card's Previous/Next and the scroll hint are hidden, and "Look around 360°" becomes "Back to the show".
- **Feature or register overlay open:** the HUD gets `.is-behind` (30% opacity) and `inert`.
- **Ending step:** the existing ending card shows. The HUD stays, but the dock and scroll hint step aside so the card stays readable.

## What it replaces

The old top bar (`.xp-bar`), the bottom HUD (`.xp-hud`: progress, hint, look button), the request button and `RequestPanel.tsx`. The Request zone panel does the old panel's job with the same API and the same "register first" flow.

## Performance

- Camera-driven values are written at about 4 Hz into a tiny external store. Only the map dot and the direction tags subscribe to it, and the rest of the HUD never re-renders per frame.
- The panel content and the feature overlays load only when opened.
