// The festival grounds as the HUD sees them: eight zones placed around the crowd, in world metres (the same space as
// the 3D scene: +x right, −z towards the stage). Nothing here is drawn in 3D; the festival map, the direction tags
// and the distances come from these positions. Move a zone by changing its x and z.

export type ZoneId = 'request' | 'doors' | 'merch' | 'game' | 'lyrics' | 'poster' | 'moments' | 'contest';
export type Zone = {
  id: ZoneId;
  /** Dock label. */
  label: string;
  /** Name on the map, in direction tags and in the panel's "where" line. */
  place: string;
  /** Short name for phone-sized direction tags. */
  short: string;
  title: string;
  color: string;
  x: number;
  z: number;
};

export const ZONES: Zone[] = [
  { id: 'request', label: 'Request', place: 'Main stage · LED arch', short: 'Stage', title: 'Request a song', color: '#FFD23F', x: 0, z: -45 },
  { id: 'doors', label: 'Doors', place: 'Gate', short: 'Gate', title: 'The doors', color: '#3DDC84', x: 0, z: 22 },
  { id: 'merch', label: 'Merch', place: 'Merch tent', short: 'Merch', title: 'Merch table', color: '#19AAF8', x: -34, z: -6 },
  { id: 'game', label: 'Game', place: 'Game booth', short: 'Game', title: 'Finish the line', color: '#FF6B8A', x: 34, z: -18 },
  { id: 'lyrics', label: 'Lyrics', place: 'Songbook corner', short: 'Lyrics', title: 'Songbook', color: '#FFD23F', x: -26, z: 14 },
  { id: 'poster', label: 'Poster', place: 'Poster wall', short: 'Poster', title: 'Fan poster', color: '#19D3F0', x: 28, z: 14 },
  { id: 'moments', label: 'Moments', place: 'Moments wall', short: 'Moments', title: 'Moments', color: '#3DDC84', x: 36, z: -2 },
  { id: 'contest', label: 'Contest', place: 'Contest tent', short: 'Contest', title: 'Music contest', color: '#FFB27A', x: -34, z: -24 },
];

export const zoneById = (id: ZoneId) => ZONES.find((z) => z.id === id)!;

/** The grounds for the map (world metres): the stage deck, runway, crowd area and the gate line. These match
 *  STAGE in scene/layout.ts, copied as numbers so the HUD never loads three.js. */
export const GROUNDS = {
  x: [-44, 44] as const,
  z: [-54, 26] as const,
  stage: { x: [-12, 12], z: [-51.6, -39.6] },
  runway: { z: [-39.6, -30.6] },
  crowd: { front: -29, back: 16, frontHalf: 16, backHalf: 30 },
  gateZ: 22,
};
