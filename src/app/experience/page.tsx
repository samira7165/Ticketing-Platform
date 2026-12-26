import { withDatabase } from '@/lib/mysql';
export const dynamic = 'force-dynamic';

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { getContent } from '@/lib/content';
import { BANDS } from '@/lib/event';
import { Experience } from '@/components/experience/Experience';
import './experience.css';

// Immersive mode: a first-person walk through the crowd to the stage. Outside the (public) group on purpose:
// it has its own minimal top bar instead of the site's nav and footer. The normal site is unchanged.
export const metadata: Metadata = {
  title: 'The experience — Cholo Bangladesh',
  description: 'Stand in the crowd, walk up to the stage and meet the bands one by one. Request a song and get your free pass.',
};

function renderExperience() {
  const content = getContent();
  // Only images that exist are handed to the page, so missing logos and photos fall back to type without 404s.
  const paths = BANDS.flatMap((b) => [b.logo, ...b.members.map((m) => m.photo)]);
  const available = paths.filter((p) => existsSync(join(process.cwd(), 'public', p)));
  return (
    <main className="xp-main">
      <Experience venue={content.event.venue} lineup={content.nights[0]?.bands ?? []} available={available} />
    </main>
  );
}

export default async function ExperiencePage() {
  return withDatabase(renderExperience);
}
