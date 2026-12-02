// All event content lives here. Replace the [PLACEHOLDERS] with real details.
// Later, this can come from your NestJS backend or a CMS instead.

export type DayConfig = {
  id: 1 | 2 | 3;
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

// Registration closes day by day: each night has its own window and capacity.
export const DAYS: DayConfig[] = [
  { id: 1, label: 'Day 1', concertDate: '[DATE]', opensAt: '2026-11-25T10:00:00+06:00', closesAt: '2026-12-05T23:59:00+06:00', capacity: 5000 },
  { id: 2, label: 'Day 2', concertDate: '[DATE]', opensAt: '2026-12-06T10:00:00+06:00', closesAt: '2026-12-12T23:59:00+06:00', capacity: 5000 },
  { id: 3, label: 'Day 3', concertDate: '[DATE]', opensAt: '2026-11-01T10:00:00+06:00', closesAt: '2026-11-20T23:59:00+06:00', capacity: 5000 },
];

export const NIGHTS = [
  { day: 'Night 1', date: '[DATE]', headliner: '[HEADLINER]', support: '[BAND] · [BAND] · [BAND]' },
  { day: 'Night 2', date: '[DATE]', headliner: '[HEADLINER]', support: '[BAND] · [BAND] · [BAND]' },
  { day: 'Night 3', date: '[DATE]', headliner: '[HEADLINER]', support: '[BAND] · [BAND] · [BAND]' },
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
  { id: 1, kind: 'Wallpaper', title: 'Night 1 phone wallpaper', detail: '1080 × 2400 · PNG', art: 'CHOLO NIGHT 1', swatch: '#19AAF8', ink: '#0E1116' },
  { id: 2, kind: 'Sticker pack', title: 'Crowd chant stickers', detail: '12 stickers for WhatsApp and Messenger', art: 'চলো!', swatch: '#FFD23F', ink: '#0E1116' },
  { id: 3, kind: 'Ringtone', title: '[HEADLINER] live intro', detail: '30 s · MP3 ringtone', art: '♪ 0:30', swatch: '#2B2F8F', ink: '#F6F3EC' },
  { id: 4, kind: 'AR frame', title: 'Front-row photo frame', detail: 'Camera filter for your selfies', art: 'I WAS THERE', swatch: '#FF7A59', ink: '#0E1116', unlockAtGate: true },
  { id: 5, kind: 'Wallpaper', title: 'Line-up poster', detail: 'Desktop and phone sizes', art: '3 NIGHTS ONE CROWD', swatch: '#0E1116', ink: '#FFD23F' },
  { id: 6, kind: 'Badge', title: 'All-three-nights badge', detail: 'Profile badge after 3 check-ins', art: '3/3', swatch: '#3DDC84', ink: '#0E1116', unlockAtGate: true },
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
  { title: '[SONG TITLE]', band: '[HEADLINER]', night: 2, bn: bnPlaceholder, ro: roPlaceholder },
  { title: '[SONG TITLE]', band: '[BAND]', night: 2, bn: bnPlaceholder, ro: roPlaceholder },
  { title: '[SONG TITLE]', band: '[HEADLINER]', night: 3, bn: bnPlaceholder, ro: roPlaceholder },
];
