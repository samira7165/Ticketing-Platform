// Band logos for the line-up (files in public/bands). The line-up itself (names, order) is edited in Admin → Content;
// any band whose name matches an entry here is shown with its logo, others fall back to their name in the site font.
// bg is the logo image's own background colour, so each logo tile blends into it.
export type BandLogo = { slug: string; name: string; logo: string; w: number; h: number; bg: string; aliases?: string[] };

export const BAND_LOGOS: BandLogo[] = [
  { slug: 'warfaze', name: 'Warfaze', logo: '/bands/warfaze.webp', w: 800, h: 281, bg: '#ffffff' },
  { slug: 'lrb', name: 'LRB', logo: '/bands/lrb.webp', w: 181, h: 148, bg: '#ffffff', aliases: ['love runs blind'] },
  { slug: 'miles', name: 'Miles', logo: '/bands/miles.webp', w: 148, h: 148, bg: '#180000' },
  { slug: 'artcell', name: 'Artcell', logo: '/bands/artcell.webp', w: 164, h: 148, bg: '#b3001c' },
  { slug: 'aurthohin', name: 'Aurthohin', logo: '/bands/aurthohin.webp', w: 447, h: 447, bg: '#969a9b' },
  { slug: 'shironamhin', name: 'Shironamhin', logo: '/bands/shironamhin.webp', w: 738, h: 414, bg: '#000000' },
  { slug: 'nemesis', name: 'Nemesis', logo: '/bands/nemesis.webp', w: 447, h: 447, bg: '#050204' },
  { slug: 'black', name: 'Black', logo: '/bands/black.webp', w: 447, h: 447, bg: '#ffffff' },
  { slug: 'arbovirus', name: 'Arbovirus', logo: '/bands/arbovirus.webp', w: 596, h: 335, bg: '#175d39' },
  { slug: 'chirkutt', name: 'Chirkutt', logo: '/bands/chirkutt.webp', w: 404, h: 315, bg: '#0b0b0b', aliases: ['chirkut', 'chirtkut'] },
  { slug: 'shunno', name: 'Shunno', logo: '/bands/shunno.webp', w: 447, h: 447, bg: '#1f0934' },
];

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const byKey = new Map<string, BandLogo>();
for (const b of BAND_LOGOS) for (const k of [b.name, b.slug, ...(b.aliases ?? [])]) byKey.set(key(k), b);

/** The logo for a band name as typed in the line-up (case and spacing don't matter), or null. */
export function bandLogo(name: string): BandLogo | null {
  return byKey.get(key(name)) ?? null;
}

/** The default line-up order for the concert. */
export const DEFAULT_LINEUP = BAND_LOGOS.map((b) => b.name);
