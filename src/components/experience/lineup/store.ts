// Shared between the 3D line-up (lineup/Lineup.tsx), the labels and hit areas over the canvas (LineupLayer.tsx) and
// the HUD. Positions change every frame and are read directly (no React). React subscribes only to `version`, which
// changes when the band on stage or the hovered member changes.
import { useSyncExternalStore } from 'react';

export type MemberScreen = {
  /** Screen position in CSS pixels: centre x, head top, feet, and half the body's width. */
  x: number;
  top: number;
  bottom: number;
  half: number;
  /** 0 = not on stage, 1 = fully up. */
  shown: number;
  drums: boolean;
  /** Left-to-right order on stage (Tab order). */
  order: number;
};

export const lineup = {
  /** Index of the band whose members are on stage (or rising / sinking), -1 for none. */
  band: -1,
  /** Per band member (same index as band.members). */
  screen: [] as MemberScreen[],
  /** The member under the pointer or keyboard focus, -1 for none. */
  hover: -1,
  /** The member whose card is open; lit like a hover while nothing else is hovered. */
  selected: -1,
  version: 0,
};

const listeners = new Set<() => void>();
export function emit() {
  lineup.version++;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export const useLineup = () => useSyncExternalStore(subscribe, () => lineup.version, () => 0);

export function setHover(i: number) {
  if (lineup.hover === i) return;
  lineup.hover = i;
  emit();
}
