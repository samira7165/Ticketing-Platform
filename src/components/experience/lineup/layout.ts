// Where each band member stands on stage, and how the camera frames the line-up. World metres (see stage/stageLayout.ts:
// the stage front edge is at z = ORIGIN_Z, the deck top at LAYOUT.deck.h). No three.js here.
import type { BandMember, MemberSpot } from '@/lib/event';
import { XP } from '@/lib/experience';
import { LAYOUT, ORIGIN_Z } from '../stage/stageLayout';

const L = XP.lineup;
export const DECK_Y = LAYOUT.deck.h;
export const RISER = { ...L.riser, y: DECK_Y + L.riser.h, zWorld: ORIGIN_Z + L.riser.z };

export type Slot = {
  /** Index into band.members. */
  member: number;
  x: number;
  /** Floor height under the member (deck or riser top). */
  y: number;
  z: number;
  /** Width of a group photo in metres; absent for one person. */
  width?: number;
  /** Height of a group photo in metres; absent for one person. */
  height?: number;
  drums: boolean;
  /** Left-to-right order, for the entrance. */
  order: number;
  role: 'vocal' | 'guitar' | 'bass' | 'keys' | 'drums' | 'other';
};

const kind = (role: string): Slot['role'] => {
  const r = role.toLowerCase();
  if (/drum|percussion/.test(r)) return 'drums';
  if (/vocal|singer|voice/.test(r) && !/backing/.test(r)) return 'vocal';
  if (/bass/.test(r)) return 'bass';
  if (/guitar/.test(r)) return 'guitar';
  if (/key|piano|synth/.test(r)) return 'keys';
  return 'other';
};
// Who stands closest to the middle: the singer, then guitars, bass, everyone else, keys at the outer ends.
const RANK: Record<Slot['role'], number> = { vocal: 0, guitar: 1, bass: 2, other: 3, keys: 4, drums: 5 };

/** The front row's spacing for this many members on this screen shape. */
export function spacingFor(front: number, portrait: boolean) {
  const base = portrait ? L.spacing.portrait : L.spacing.wide;
  return front > 1 ? Math.min(base, L.maxWidth / (front - 1)) : base;
}

/** A spot like 'left-2' → its offset from the middle in places (−2), or null for 'center' / 'drums'. */
const spotOffset = (spot: MemberSpot | undefined) => {
  const m = spot?.match(/^(left|right)-(\d)$/);
  return m ? (m[1] === 'left' ? -1 : 1) * Number(m[2]) : spot === 'center' ? 0 : null;
};

export function lineupSlots(members: BandMember[], portrait: boolean): Slot[] {
  const roles = members.map((m) => kind(m.role));
  // One drummer at most goes on the riser: an explicit 'drums' spot wins, otherwise the first drummer by role.
  let drummer = members.findIndex((m) => m.position === 'drums');
  if (drummer < 0) drummer = roles.findIndex((r, i) => r === 'drums' && !members[i].position);
  const front = members.map((_, i) => i).filter((i) => i !== drummer);
  const n = front.length;
  const spacing = spacingFor(n, portrait);
  // Places in the front row, as offsets from the middle (half-steps when the count is even), nearest first.
  const places = Array.from({ length: n }, (_, k) => k - (n - 1) / 2).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  const taken = new Map<number, number>(); // member → place
  // Explicit spots first (nearest free place to what they asked for).
  for (const i of front) {
    const want = spotOffset(members[i].position);
    if (want === null) continue;
    const free = places.filter((p) => ![...taken.values()].includes(p));
    if (!free.length) break;
    taken.set(i, free.reduce((best, p) => (Math.abs(p - want) < Math.abs(best - want) ? p : best)));
  }
  // Everyone else by role, nearest the middle first; ties alternate left and right (the place order already does).
  const rest = front.filter((i) => !taken.has(i)).sort((a, b) => RANK[roles[a]] - RANK[roles[b]] || a - b);
  const free = places.filter((p) => ![...taken.values()].includes(p));
  rest.forEach((i, k) => taken.set(i, free[k]));

  const half = Math.max(((n - 1) / 2) * spacing, 1);
  const slots: Slot[] = front.map((i) => {
    const x = taken.get(i)! * spacing;
    const t = x / half;
    return { member: i, x, y: DECK_Y, z: ORIGIN_Z + L.front - L.arc * t * t, width: members[i].group?.width, height: members[i].group?.height, drums: false, order: 0, role: roles[i] };
  });
  if (drummer >= 0) slots.push({ member: drummer, x: 0, y: RISER.y, z: RISER.zWorld, drums: true, order: 0, role: 'drums' });
  [...slots].sort((a, b) => a.x - b.x || (a.drums ? 1 : -1)).forEach((s, k) => { s.order = k; });
  return slots;
}

/** Where the camera stands and looks so the whole arch screen and the whole line-up fit the screen. */
export function lineupFraming(slots: Slot[], aspect: number, vfovDeg: number) {
  const C = L.camera;
  const portrait = aspect < 1;
  const half = (s: Slot) => (s.width ?? 1) / 2; // one person is about a metre wide
  const width = slots.length ? Math.max(...slots.map((s) => s.x + half(s))) - Math.min(...slots.map((s) => s.x - half(s))) : 1;
  const vHalf = (vfovDeg * Math.PI) / 360;
  const tanH = Math.tan(vHalf) * aspect;
  const lineZ = slots.length ? slots.reduce((a, s) => a + s.z, 0) / slots.length : ORIGIN_Z + L.front;
  const archZ = ORIGIN_Z + LAYOUT.arch.z;
  // Distance to the line-up: enough for the arch, or for the line-up itself when that needs more.
  const back = portrait ? C.archWidth / 2 / tanH : C.back;
  const d = Math.max(archZ + back - lineZ, (width / 2 + C.margin) / (tanH * (portrait ? C.fill.portrait : C.fill.wide)));
  const eye = DECK_Y + C.eye;
  const z = lineZ + d;
  // Tilt so the top of the arch (and its neon) sits just inside the top of the frame.
  const archTop = Math.atan((DECK_Y + LAYOUT.arch.h + 0.5 - eye) / (z - archZ));
  const tilt = archTop - Math.atan(Math.tan(vHalf) * (portrait ? C.top.portrait : C.top.wide));
  return { pos: [0, eye, z] as [number, number, number], look: [0, eye + Math.tan(tilt) * d, lineZ] as [number, number, number] };
}
