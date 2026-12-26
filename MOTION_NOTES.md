# Motion notes

Reference studied: beyondthegroove.app. It was used for inspiration only: none of its code, text or images is used here.
Captured with Playwright on 2026-12-24 at 1440 × 900. The capture scrolled the page with wheel steps of 120 px, paused 0.9 s at 25 positions and recorded which elements were sticky or transformed.

## What the reference does

**Scroll engine.** The reference uses native scroll (`scroll-behavior: auto`) with no smoothing library. Pinning is plain CSS `position: sticky`: a 100vh stage sits inside a taller wrapper.

**Pinned story ("side A").** The wrapper is 3780 px tall for a 900 px stage, which gives 2880 px (3.2 viewports) of pinned scroll for 4 steps, or about 0.8 viewports per step.
- The steps are discrete. The active step brightens and expands its description, while the others dim to about 45 % opacity. They change state with 0.35 s colour transitions and 0.5 s `cubic-bezier(.2, .7, .2, 1)` transforms. Nothing is scrubbed frame by frame.
- One thing does scrub continuously: a 1 px hairline under the list fills its accent colour with scroll progress.
- The illustration on the right is built up one layer per step (record sleeve, then record, then a paper receipt). Each new layer slides in with a slight rotation, and the earlier layers stay in place underneath.

**Pinned card row ("in the box").** The wrapper is 2890 px tall, so 1990 px (2.2 viewports) of vertical scroll moves 7 cards sideways. A mono `02 / 07` counter and a hairline progress bar sit top right, with the line "Keep scrolling to flip through it." The cards are about 390 px wide with a 22 px gap. The card nearest the centre is fully lit and the others are slightly dimmed.

**Entrances.** Headline lines rise in 0.8 s `cubic-bezier(.16, 1, .3, 1)`, staggered. Reveals use opacity 0.8 s ease plus transform 1 s `cubic-bezier(.2, .8, .2, 1)`. Hover lifts take 0.25 s ease. Underlines change `text-decoration-thickness` over 0.15 s.

**Loops.** The record spins in 1.1–2.4 s linear loops. A soft pulse on status dots runs 2.4 s ease-in-out. Both are decorative and quiet.

**Feel.** Long pins with discrete steps make the page read like turning pages, not like a video scrub. The easing has a quick start and a long soft settle, with no bounce except on small "stamp" moments.

## How this tunes our landing page

| Piece | Choice | Why |
|---|---|---|
| Lenis | `lerp: 0.12`, landing page only | The reference uses native scroll. Light smoothing keeps that tactile feel without making scroll feel floaty. |
| Ch. 01 pin | `end: +=280%` (about 0.7 vh per beat: name, number, QR, stamp) | Close to the reference's 0.8 vh per step. |
| Ch. 01 list | The active step is full opacity and the others are at 0.45. A hairline scrubs with progress. | Same reading pattern as the reference story list. |
| Ch. 02 flip | `end: +=` 90 vh per card. The flip is scrubbed with `scrub: 0.6`. The counter switches at each half flip. | The flip is a physical gesture, so it scrubs. The counter is a discrete state change. |
| Ch. 04 row | Horizontal travel = row overflow, plus a counter and hairline | Matches the reference's pinned card row. |
| Eases | `expo.out` (≈ `cubic-bezier(.16, 1, .3, 1)`) for entrances; `power3.out` for state changes; `back.out(2.2)` only for the VERIFIED stamp | A long soft settle, with overshoot kept to one moment. |
| Durations | Entrances 0.8 s, stagger 0.08 s; state changes 0.4–0.5 s; intro tear 1.1 s | Inside the reference's range. |

Every number above lives in `src/lib/motion-config.ts` (`MOTION`), so it can be tuned in one place.

Loading: GSAP, ScrollTrigger and Lenis are not in the landing page's first load. They are imported on the visitor's first scroll, wheel, touch, pointer move or key press (`useLazyGSAP` / `whenEngaged` in motion-config.ts). Until then every element rests in its final CSS state, and the intro, hero line rise and marquee are CSS animations. This took Lighthouse mobile performance on `/` from 69–76 to 87–89. The intro tear plays only on desktops with a fine pointer; on phones it only delayed the hero.
