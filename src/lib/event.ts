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
  { id: 1, kind: 'Wallpaper', title: 'Concert phone wallpaper', detail: '1080 × 2400 · PNG', art: 'CHOLO LIVE', swatch: '#19AAF8', ink: '#0E1116' },
  { id: 2, kind: 'Sticker pack', title: 'Crowd chant stickers', detail: '12 stickers for WhatsApp and Messenger', art: 'চলো!', swatch: '#FFD23F', ink: '#0E1116' },
  { id: 3, kind: 'Ringtone', title: '[HEADLINER] live intro', detail: '30 s · MP3 ringtone', art: '♪ 0:30', swatch: '#2B2F8F', ink: '#F6F3EC' },
  { id: 4, kind: 'AR frame', title: 'Front-row photo frame', detail: 'Camera filter for your selfies', art: 'I WAS THERE', swatch: '#FF7A59', ink: '#0E1116', unlockAtGate: true },
  { id: 5, kind: 'Wallpaper', title: 'Line-up poster', detail: 'Desktop and phone sizes', art: 'ONE NIGHT ONE CROWD', swatch: '#0E1116', ink: '#FFD23F' },
  { id: 6, kind: 'Badge', title: 'I was there badge', detail: 'Profile badge after you check in', art: 'I WAS HERE', swatch: '#3DDC84', ink: '#0E1116', unlockAtGate: true },
  // Game rewards: earned by playing Finish the Line at /game.
  { id: 7, kind: 'Wallpaper', title: 'Finish the Line wallpaper', detail: 'Phone wallpaper · game reward', art: 'FINISH THE LINE', swatch: '#2B2F8F', ink: '#FFD23F', unlockPoints: 50 },
  { id: 8, kind: 'Sticker pack', title: 'Sing-along sticker pack', detail: '8 stickers · game reward', art: 'গাও!', swatch: '#3DDC84', ink: '#0E1116', unlockPoints: 150 },
  { id: 9, kind: 'Ringtone', title: '[HEADLINER] chorus ringtone', detail: '30 s · MP3 · game reward', art: 'CHORUS 0:30', swatch: '#FFD23F', ink: '#0E1116', unlockPoints: 300 },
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
