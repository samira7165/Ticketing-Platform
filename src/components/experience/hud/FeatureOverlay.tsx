'use client';

// A feature in full (merch table, game, songbook, poster maker, moments, contest, I'm going clip): the site's own
// component, not a copy, in a full-screen overlay over the concert. Each one loads only when it is opened.
import dynamic from 'next/dynamic';
import { useRef } from 'react';
import { MERCH } from '@/lib/event';
import { useDialogFocus } from '../Overlays';
import type { ContentSong, Feature } from './ZoneContent';

const loading = () => <p className="hud-label hud-feature-loading">Loading…</p>;
const MerchGrid = dynamic(() => import('@/app/(public)/merch/MerchGrid').then((m) => m.MerchGrid), { ssr: false, loading });
const FinishTheLine = dynamic(() => import('@/app/(public)/game/finish-the-line/FinishTheLine').then((m) => m.FinishTheLine), { ssr: false, loading });
const LyricsReader = dynamic(() => import('@/app/(public)/lyrics/LyricsReader').then((m) => m.LyricsReader), { ssr: false, loading });
const PosterMaker = dynamic(() => import('@/app/(public)/poster/PosterMaker').then((m) => m.PosterMaker), { ssr: false, loading });
const MomentWall = dynamic(() => import('@/app/(public)/moments/MomentWall').then((m) => m.MomentWall), { ssr: false, loading });
const MusicContest = dynamic(() => import('@/app/(public)/contest/MusicContest').then((m) => m.MusicContest), { ssr: false, loading });
const GoingClip = dynamic(() => import('@/app/(public)/going/GoingClip').then((m) => m.GoingClip), { ssr: false, loading });

const TITLES: Record<Feature, string> = {
  merch: 'Merch table', game: 'Finish the line', lyrics: 'Songbook', poster: 'Fan poster', moments: 'Moments', contest: 'Music contest', going: "I'm going!",
};
// The merch table and songbook are dark pages on the normal site; the rest are on paper.
const DARK: Feature[] = ['merch', 'lyrics'];

export function FeatureOverlay({ feature, songs, onClose }: { feature: Feature; songs: ContentSong[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(true, ref);
  const unlocks = MERCH.filter((m) => m.unlockPoints).map((m) => ({ title: m.title, points: m.unlockPoints! })).sort((a, b) => a.points - b.points);
  return (
    <div ref={ref} className={`hud-feature ${DARK.includes(feature) ? 'stage is-dark' : 'is-paper'}`} role="dialog" aria-modal="true" aria-labelledby="hud-feature-title">
      <div className="hud-feature-bar">
        <h2 id="hud-feature-title" className="hud-title">{TITLES[feature]}</h2>
        <button type="button" className="hud-btn hud-outline" onClick={onClose} data-autofocus>← Back to the show</button>
      </div>
      <div className="hud-feature-body">
        {feature === 'merch' && <MerchGrid items={MERCH} />}
        {feature === 'game' && <FinishTheLine unlocks={unlocks} />}
        {feature === 'lyrics' && <LyricsReader songs={songs} />}
        {feature === 'poster' && <PosterMaker />}
        {feature === 'moments' && <MomentWall />}
        {feature === 'contest' && <MusicContest />}
        {feature === 'going' && <GoingClip />}
      </div>
    </div>
  );
}
