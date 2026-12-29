// Shared, mutable state between the page shell (scroll, buttons, keyboard) and the 3D scene, which reads it every
// frame. Plain object on purpose: scroll and pointer updates must not re-render React.
import type { Band } from '@/lib/event';

export const xp = {
  /** Scroll position in steps (fractional): 0 = arrival, STEPS.length - 1 = ending. */
  stepF: 0,
  /** The step the visitor is on (rounded), and the band shown on the LED wall (-1 = none yet). */
  step: 0,
  band: -1,
  phase: 'idle' as 'idle' | 'logo' | 'members' | 'ending',
  /** Pointer position, -1…1 from the centre of the screen. Only set on devices with a mouse. */
  pointer: { x: 0, y: 0 },
  /** Free look: on/off, and how far the visitor has dragged (degrees). */
  orbiting: false,
  drag: { az: 0, el: 0 },
  /** performance.now() of the last band change: drives the light burst. */
  burstAt: -1e9,
  /** The line-up (set by the page before the scene mounts) and where the story's band steps and ending are. */
  bands: [] as Band[],
  story: { firstBand: 2, ending: 2 },
  /** Set by the scene once the first frame has drawn. */
  ready: false,
  /** The band line-up (lineup/Lineup.tsx) drives these while members come on stage: the stage light level (0–1),
   *  frozen beams, a pyro cue (performance.now()), and where the camera should frame the line-up (null = walk). */
  stageDim: 1,
  beamsHold: false,
  pyroAt: -1e9,
  framing: null as null | { pos: [number, number, number]; look: [number, number, number]; amount: number },
  /** While flat (photo / video) members are on stage: how far (degrees) the look-around may turn from the stage front,
   *  so they're never seen side-on. 0 = no limit. */
  lookClamp: 0,
  /** A splat member is showing (the depth of field skips frames with splats: they don't write depth). */
  splatsOn: false,
  /** Where the hung beams currently hit the deck (x, metres), written by scene/Lights.tsx: the rim light on a member
   *  is stronger on the side facing the nearest one. */
  beamAims: new Float32Array(16),
  beamAimCount: 0,
};

export type XpState = typeof xp;
