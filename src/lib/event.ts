// All event content lives here. Replace the [PLACEHOLDERS] with real details.
// Later, this can come from your NestJS backend or a CMS instead.

// Cholo Bangladesh is a one-day concert. The site keeps a single "day" record (id 1) for registration,
// passes, the line-up and songs, so stored data and admin tools keep working.
import { bandLogo } from './bands';

export type DayConfig = {
  id: 1;
  label: string;
  concertDate: string; // shown to users
  opensAt: string; // ISO time, Asia/Dhaka (+06:00)
  closesAt: string;
  capacity: number;
};

export const EVENT = {
  name: 'Cholo Bangladesh',
  venue: '[VENUE], Dhaka',
  gatesOpen: '[TIME]',
  hotline: '[HOTLINE]',
};

// Registration: one window and one capacity for the concert day. Set the real dates before launch.
export const DAYS: DayConfig[] = [
  { id: 1, label: 'Concert day', concertDate: '[DATE]', opensAt: '2026-11-25T10:00:00+06:00', closesAt: '2027-01-15T23:59:00+06:00', capacity: 5000 },
];

export const NIGHTS = [
  // No single headliner: every band gets equal billing on the logo wall (logos: lib/bands.ts).
  { day: 'Concert day', date: '[DATE]', headliner: '', support: 'Warfaze · Miles · Artcell · Aurthohin · Shironamhin' },
];

export type MerchItem = {
  id: number;
  kind: 'Wallpaper' | 'Sticker pack' | 'Ringtone' | 'AR frame' | 'Badge';
  title: string;
  detail: string;
  art: string;
  swatch: string;
  ink: string;
  unlockAtGate?: boolean;
  unlockPoints?: number; // claimable once the player's "Finish the Line" game points reach this (see /game)
  file?: string; // put real files in /public/merch and set the path here
};

export const MERCH: MerchItem[] = [
  { id: 1, kind: 'Wallpaper', title: 'Concert phone wallpaper', detail: '1080 × 2400 · PNG', art: 'CHOLO LIVE', swatch: '#19AAF8', ink: '#141311' },
  { id: 2, kind: 'Sticker pack', title: 'Crowd chant stickers', detail: '12 stickers for WhatsApp and Messenger', art: 'চলো!', swatch: '#FFD23F', ink: '#141311' },
  { id: 3, kind: 'Ringtone', title: '[HEADLINER] live intro', detail: '30 s · MP3 ringtone', art: '♪ 0:30', swatch: '#1F1D1A', ink: '#FFD23F' },
  { id: 4, kind: 'AR frame', title: 'Front-row photo frame', detail: 'Camera filter for your selfies', art: 'I WAS THERE', swatch: '#FF6B4A', ink: '#141311', unlockAtGate: true },
  { id: 5, kind: 'Wallpaper', title: 'Line-up poster', detail: 'Desktop and phone sizes', art: 'ONE NIGHT ONE CROWD', swatch: '#F3EEE4', ink: '#141311' },
  { id: 6, kind: 'Badge', title: 'I was there badge', detail: 'Profile badge after you check in', art: 'I WAS HERE', swatch: '#3DDC84', ink: '#141311', unlockAtGate: true },
  // Game rewards: earned by playing Finish the Line at /game.
  { id: 7, kind: 'Wallpaper', title: 'Finish the Line wallpaper', detail: 'Phone wallpaper · game reward', art: 'FINISH THE LINE', swatch: '#1F1D1A', ink: '#19AAF8', unlockPoints: 50 },
  { id: 8, kind: 'Sticker pack', title: 'Sing-along sticker pack', detail: '8 stickers · game reward', art: 'গাও!', swatch: '#3DDC84', ink: '#141311', unlockPoints: 150 },
  { id: 9, kind: 'Ringtone', title: '[HEADLINER] chorus ringtone', detail: '30 s · MP3 · game reward', art: 'CHORUS 0:30', swatch: '#FFD23F', ink: '#141311', unlockPoints: 300 },
];

// Soundcheck on the home page: 15-second previews. These files don't exist yet: put licensed clips in
// public/audio/soundcheck/ and set the band and song. A missing file shows as "Preview coming soon"; nothing autoplays.
export type SoundcheckTrack = { band: string; song: string; src: string };
export const SOUNDCHECK: SoundcheckTrack[] = [
  { band: '[BAND]', song: '[SONG TITLE]', src: '/audio/soundcheck/01.mp3' },
  { band: '[BAND]', song: '[SONG TITLE]', src: '/audio/soundcheck/02.mp3' },
  { band: '[HEADLINER]', song: '[SONG TITLE]', src: '/audio/soundcheck/03.mp3' },
];

// Lyrics: only add real lyrics once the artists/labels have given permission.
export type Song = { title: string; band: string; night: number; bn: string[]; ro: string[] };

const bnPlaceholder = ['[প্রথম লাইন — অনুমোদিত গানের কথা]', '[দ্বিতীয় লাইন]', '[তৃতীয় লাইন]', '[চতুর্থ লাইন]', '— কোরাস —', '[কোরাসের প্রথম লাইন]', '[কোরাসের দ্বিতীয় লাইন]', '[কোরাসের শেষ লাইন]'];
const roPlaceholder = ['[Verse line 1 — licensed lyrics]', '[Verse line 2]', '[Verse line 3]', '[Verse line 4]', '— Chorus —', '[Chorus line 1]', '[Chorus line 2]', '[Chorus line 3]'];

export const SONGS: Song[] = [
  { title: '[SONG TITLE]', band: '[HEADLINER]', night: 1, bn: bnPlaceholder, ro: roPlaceholder },
  { title: '[SONG TITLE]', band: '[BAND]', night: 1, bn: bnPlaceholder, ro: roPlaceholder },
  { title: '[SONG TITLE]', band: '[BAND]', night: 1, bn: bnPlaceholder, ro: roPlaceholder },
  { title: '[SONG TITLE]', band: '[BAND]', night: 1, bn: bnPlaceholder, ro: roPlaceholder },
  { title: '[SONG TITLE]', band: '[BAND]', night: 1, bn: bnPlaceholder, ro: roPlaceholder },
];

// Immersive mode (/experience): the bands that appear one by one on the arch screen, in line-up order (Admin →
// Content, headliner first, like the home page). Names come from the line-up and logos from lib/bands.ts. Members
// and songs are placeholders until the artists have given permission. Members come from BAND_MEMBERS below; their
// photos are full-body cut-outs in public/bands/<id>/members/ (made by scripts/prepare-members.mjs). A missing photo
// shows a silhouette instead. `color` tints the stage lights while that band is on stage. `night` is 1.
/** Where a member stands in the 3D line-up, when the automatic order (by role) isn't right. */
export type MemberSpot = 'center' | 'left-1' | 'left-2' | 'left-3' | 'left-4' | 'right-1' | 'right-2' | 'right-3' | 'right-4' | 'drums';
export type BandMember = {
  name: string;
  role: string;
  /** Full-body cut-out PNG with a transparent background. A .webp beside it is used when it exists. */
  photo: string;
  /** Optional depth map for the photo (white = near), for a little real relief on desktop. */
  depth?: string;
  position?: MemberSpot;
  bio?: string;
  /** Real height in metres (1.70–1.85; 1.78 when not given). Sets the cut-out's size on stage. */
  height?: number;
  /** A short looping clip of the member, cut out (scripts/prepare-member-video.mjs). Played in place of the photo.
   *  webm: VP9 with alpha (Chrome, Edge, Firefox; a "-720.webm" beside it is used on phones); mov: HEVC with alpha
   *  (Safari); poster: the frame shown until it plays, and if it can't (defaults to the photo). */
  video?: { webm?: string; mov?: string; poster?: string };
  /** A Gaussian splat of the member (.splat, .ply or .spz), shown on fast desktop connections: real 3D, so the camera
   *  may look around it freely. Captures are usually stored y-down; set splatUp: 'y' if it shows upside down. */
  splat?: string;
  splatUp?: 'y' | '-y';
  /** Set when the photo is the whole band in one picture, used as the band's only entry. people: how many are in it;
   *  width, height: the cut-out's size on stage in metres (same proportions as the picture without its padding). */
  group?: { people: number; width: number; height: number };
};

/** How many people a band's entries stand for (a group photo counts everyone in it). */
export const memberCount = (members: BandMember[]) => members.reduce((n, m) => n + (m.group?.people ?? 1), 0);

/** Every file a member may use, for the page's list of what exists on disk. */
export function memberFiles(m: BandMember): string[] {
  const v = m.video;
  return [
    m.photo, m.photo.replace(/\.png$/, '.webp'),
    ...(m.depth ? [m.depth] : []),
    ...(v?.webm ? [v.webm, v.webm.replace(/\.webm$/, '-720.webm')] : []),
    ...(v?.mov ? [v.mov] : []),
    ...(v?.poster ? [v.poster, v.poster.replace(/\.png$/, '.webp')] : []),
    ...(m.splat ? [m.splat] : []),
  ];
}
export type Band = {
  id: string;
  name: string;
  night: number;
  logo: string;
  /** The logo image's own background colour, so it sits on a matching tile; absent when there is no logo file. */
  logoBg?: string;
  color: string;
  members: BandMember[];
  songs: string[];
};

// Stage colours, given to the bands in turn: GP blue, pink, amber, green, violet, coral.
const BAND_COLORS = ['#19AAF8', '#FF3D8B', '#FFB020', '#3DDC84', '#8B5CFF', '#FF6B4A'];
const MEMBERS = 4;
const memberPhoto = (band: string, slug: string) => `/bands/${band}/members/${slug}.png`;

/**
 * Band members by band id (the id is the logo slug in lib/bands.ts, e.g. 'warfaze'). Fill these in once a band has
 * sent its details and photos; photo slugs match the files scripts/prepare-members.mjs writes. Bands not listed here
 * show four placeholder members. Roles drive the stage order: "vocal" stands in the middle, "drum" goes on the riser.
 *
 *   warfaze: [
 *     { name: '[MEMBER NAME]', role: 'Lead vocals', photo: memberPhoto('warfaze', 'member-1') },
 *     { name: '[MEMBER NAME]', role: 'Drums', photo: memberPhoto('warfaze', 'member-2'), bio: 'One line about them.' },
 *   ],
 */
export const BAND_MEMBERS: Record<string, BandMember[]> = {
  // One group photo: the members overlap in it, so it stays in one piece.
  warfaze: [
    { name: 'Warfaze', role: 'Full band', photo: memberPhoto('warfaze', 'warfaze'), bio: 'All six members, together on stage.', group: { people: 6, width: 3.41, height: 2.05 } },
  ],
  miles: [
    { name: 'Miles', role: 'Full band', photo: memberPhoto('miles', 'miles'), bio: 'All four members, together on stage.', group: { people: 4, width: 2.32, height: 1.95 } },
  ],
  artcell: [
    { name: 'Artcell', role: 'Full band', photo: memberPhoto('artcell', 'artcell'), bio: 'All five members, together on stage.', group: { people: 5, width: 2.57, height: 1.95 } },
  ],
  aurthohin: [
    { name: 'Aurthohin', role: 'Full band', photo: memberPhoto('aurthohin', 'aurthohin'), bio: 'All four members, together on stage.', group: { people: 4, width: 2.08, height: 1.95 } },
  ],
  shironamhin: [
    { name: 'Shironamhin', role: 'Full band', photo: memberPhoto('shironamhin', 'shironamhin'), bio: 'All five members, together on stage.', group: { people: 5, width: 2.24, height: 1.95 } },
  ],
};

/** The line-up's band names in show order: the headliner first (if set), then every other band. */
export function lineupNames(night: { headliner?: string; bands?: string[] } | undefined): string[] {
  const names = [...(night?.headliner ? [night.headliner] : []), ...(night?.bands ?? []).filter((b) => b !== night?.headliner)];
  return names.length ? names : Array.from({ length: 6 }, (_, i) => `[BAND NAME ${i + 1}]`);
}

/** One Band per line-up name, with its logo from lib/bands.ts when there is one. Ids are unique and stable. */
export function lineupBands(names: string[]): Band[] {
  const seen = new Set<string>();
  return names.map((name, i) => {
    const known = bandLogo(name);
    let id = known?.slug ?? (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `band-${i + 1}`);
    while (seen.has(id)) id = `${id}-${i + 1}`;
    seen.add(id);
    return {
      id,
      name,
      night: 1,
      logo: known?.logo ?? `/bands/${id}/logo.png`,
      logoBg: known?.bg,
      color: BAND_COLORS[i % BAND_COLORS.length],
      members: BAND_MEMBERS[id] ?? Array.from({ length: MEMBERS }, (_, k) => ({ name: '[MEMBER NAME]', role: '[ROLE]', photo: memberPhoto(id, `member-${k + 1}`) })),
      songs: ['[SONG TITLE 1]', '[SONG TITLE 2]', '[SONG TITLE 3]', '[SONG TITLE 4]'],
    };
  });
}
