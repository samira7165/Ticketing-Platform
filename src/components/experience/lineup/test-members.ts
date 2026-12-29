// Dev server only (/experience?members=test): gives the first three bands test line-ups of 7, 4 and 5 members, with
// the grey silhouette cut-outs from scripts/make-test-members.mjs (public/bands/test/), so the line-up, labels and
// camera can be checked before any real member photos exist. The first band also gets two video members (made by
// scripts/make-test-videos.mjs + prepare-member-video.mjs) and a splat member; the third band one video member.
// Imported only behind a NODE_ENV check.
import { memberFiles, type Band, type BandMember } from '@/lib/event';

const VIDEO = (k: string) => ({ photo: `/bands/test/members/clip-${k}.png`, video: { webm: `/bands/test/members/clip-${k}.webm`, poster: `/bands/test/members/clip-${k}.png` } });
/** Which test members (band, member) get footage or a splat instead of a silhouette photo. */
const SPECIAL: Record<string, Partial<BandMember>> = {
  '0:0': { ...VIDEO('a'), height: 1.76 },
  '0:1': { ...VIDEO('b'), height: 1.82 },
  '0:3': { splat: '/bands/test/members/splat-a.splat', height: 1.8 },
  '2:0': { ...VIDEO('b'), height: 1.72 },
};

const ROLES: Record<number, string[]> = {
  7: ['Lead vocals', 'Lead guitar', 'Rhythm guitar', 'Bass', 'Drums', 'Keyboards', 'Guitar'],
  4: ['Vocals & guitar', 'Lead guitar', 'Bass', 'Drums'],
  5: ['Lead vocals', 'Lead guitar', 'Bass', 'Drums', 'Keyboards'],
};
const NAMES = ['Arif Rahman', 'Tanvir Hossain', 'Nadia Karim', 'Shafiq Ahmed', 'Rumana Sultana', 'Imran Chowdhury', 'Sabbir Khan'];
const pose = (role: string) => (/drum/i.test(role) ? 'drums' : /vocal/i.test(role) && !/guitar/i.test(role) ? 'vocal' : /guitar|bass/i.test(role) ? 'guitar' : /key/i.test(role) ? 'keys' : 'plain');

export function testBands(bands: Band[]): { bands: Band[]; files: string[] } {
  const files: string[] = [];
  const sizes = [7, 4, 5];
  const out = bands.map((b, i) => {
    const n = sizes[i];
    if (!n) return b;
    const members: BandMember[] = ROLES[n].map((role, k) => {
      const m: BandMember = { name: NAMES[k], role, photo: `/bands/test/${pose(role)}-${(k % 2) + 1}.png`, bio: k === 0 ? `Test member: a placeholder card for ${b.name}.` : undefined, ...SPECIAL[`${i}:${k}`] };
      files.push(...memberFiles(m).filter((f) => !f.endsWith('-720.webm') || f.includes('/members/clip-')));
      return m;
    });
    return { ...b, members };
  });
  return { bands: out, files };
}
