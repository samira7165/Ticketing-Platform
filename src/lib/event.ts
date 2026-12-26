// All event content lives here. Replace the [PLACEHOLDERS] with real details.
// Later, this can come from your NestJS backend or a CMS instead.

// Cholo Bangladesh is a one-day concert. The site keeps a single "day" record (id 1) for registration,
// passes, the line-up and songs, so stored data and admin tools keep working.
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
  { day: 'Concert day', date: '[DATE]', headliner: '', support: 'Warfaze · LRB · Miles · Artcell · Aurthohin · Shironamhin · Nemesis · Black · Arbovirus · Chirkutt · Shunno' },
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

// Immersive mode (/experience): the bands that appear one by one on the LED wall. Placeholders only: add real
// names, logos, member photos and songs once the artists have given permission. Images go in
// public/bands/<id>/ (logo.png and one photo per member); a missing image shows the name in type instead.
// `color` tints the stage lights while that band is on the screen. `night` is 1: Cholo Bangladesh is one night.
export type BandMember = { name: string; role: string; photo: string };
export type Band = { id: string; name: string; night: number; logo: string; color: string; members: BandMember[]; songs: string[] };

const placeholderBand = (n: number, color: string, members: number): Band => {
  const id = `band-${String(n).padStart(2, '0')}`;
  return {
    id,
    name: `[BAND NAME ${n}]`,
    night: 1,
    logo: `/bands/${id}/logo.png`,
    color,
    members: Array.from({ length: members }, (_, i) => ({ name: '[MEMBER NAME]', role: '[ROLE]', photo: `/bands/${id}/member-${i + 1}.jpg` })),
    songs: ['[SONG TITLE 1]', '[SONG TITLE 2]', '[SONG TITLE 3]', '[SONG TITLE 4]'],
  };
};

export const BANDS: Band[] = [
  placeholderBand(1, '#19AAF8', 4), // GP blue
  placeholderBand(2, '#FF3D8B', 5), // pink
  placeholderBand(3, '#FFB020', 4), // amber
  placeholderBand(4, '#3DDC84', 3), // green
  placeholderBand(5, '#8B5CFF', 5), // violet
  placeholderBand(6, '#FF6B4A', 4), // coral
];
