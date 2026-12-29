import { withDatabase } from '@/lib/mysql';
export const dynamic = 'force-dynamic';

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { getContent } from '@/lib/content';
import { lineupBands, lineupNames, memberFiles } from '@/lib/event';
import { BRAND } from '@/lib/experience';
import { Experience } from '@/components/experience/Experience';
import './experience.css';
import '@/components/experience/hud/hud.css';

// Immersive mode: a first-person walk through the crowd to the stage. Outside the (public) group on purpose:
// it has its own minimal top bar instead of the site's nav and footer. The normal site is unchanged.
export const metadata: Metadata = {
  title: 'The experience — Cholo Bangladesh',
  description: 'Stand in the crowd, walk up to the stage and meet the bands one by one. Request a song and get your free pass.',
};

function renderExperience() {
  const content = getContent();
  // Only images that exist are handed to the page, so missing logos, photos and brand art fall back without 404s.
  const bands = lineupBands(lineupNames(content.nights[0]));
  // Members: photo, WebP copy, depth map, videos, poster, splat (lib/event.ts memberFiles).
  const paths = [...bands.flatMap((b) => [b.logo, ...b.members.flatMap(memberFiles)]), BRAND.sign, BRAND.screen, ...BRAND.logo];
  const available = paths.filter((p) => existsSync(join(process.cwd(), 'public', p)));
  return (
    <main className="xp-main">
      <Experience venue={content.event.venue} lineup={content.nights[0]?.bands ?? []} bands={bands} songs={content.songs} available={available} />
    </main>
  );
}

export default async function ExperiencePage() {
  return withDatabase(renderExperience);
}
