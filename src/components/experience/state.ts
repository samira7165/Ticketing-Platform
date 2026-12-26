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
};

export type XpState = typeof xp;
