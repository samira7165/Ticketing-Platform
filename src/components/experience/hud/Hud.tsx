'use client';

// The on-screen interface over the 3D concert (design/immersive-hud.png). Plain React and CSS; the story state
// (step, band, look-around) and the request/registration flows stay in Experience.tsx and come in as props.
// Camera-driven parts (map dot, direction tags) read hud/camera.ts at ~4 Hz, so this tree doesn't re-render per frame.
import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { Band } from '@/lib/event';
import type { RequestState } from '../Overlays';
import { TopBar } from './TopBar';
import { NowOnScreen } from './NowOnScreen';
import { ZoneDock } from './ZoneDock';
import { DirectionTags } from './DirectionTags';
import { FestivalMap, MapCaption } from './FestivalMap';
import { CrowdActions } from './CrowdActions';
import { ScrollHint } from './ScrollHint';
import { FirstTips } from './FirstTips';
import type { ZoneId } from './zones';
import { lineup, useLineup } from '../lineup/store';
import type { ContentSong, Feature } from './ZoneContent';

// The panel's content (and its API calls) loads the first time a zone is opened.
const ZonePanel = dynamic(() => import('./ZonePanel').then((m) => m.ZonePanel), { ssr: false });
// A feature in full (merch table, game…) loads only when opened. It sits beside the HUD, which fades behind it.
// A band member's card (clicked on stage or in Now on screen) takes the panel's place.
const MemberPanel = dynamic(() => import('./MemberPanel').then((m) => m.MemberPanel), { ssr: false });
const FeatureOverlay = dynamic(() => import('./FeatureOverlay').then((m) => m.FeatureOverlay), { ssr: false });

export function Hud(p: {
  bands: Band[];
  band: number;
  step: number;
  ending: boolean;
  look: boolean;
  behind: boolean;
  available: Set<string>;
  songs: ContentSong[];
  zone: ZoneId | null;
  selected: ZoneId;
  feature: Feature | null;
  onCloseFeature: () => void;
  req: RequestState;
  sentSong: string | null;
  onZone: (id: ZoneId | null) => void;
  onFeature: (f: Feature) => void;
  onLook: () => void;
  onGetPass: () => void;
  onSend: (song: string) => void;
  goBand: (band: number) => void;
  /** The current band's member whose card is open, or null; onMember opens (or closes) one. */
  member: number | null;
  onMember: (member: number | null) => void;
}) {
  const [mapOpen, setMapOpen] = useState(false);
  useLineup();
  const story = !p.look;
  const open = (id: ZoneId) => { setMapOpen(false); p.onMember(null); p.onZone(p.zone === id ? null : id); };
  const person = p.member !== null && p.band >= 0 ? p.bands[p.band] : null;
  return (
    <>
    <div className={`hud${p.behind ? ' is-behind' : ''}${p.zone || person ? ' has-panel' : ''}${p.ending ? ' is-ending' : ''}`} inert={p.behind}>
      <TopBar onGetPass={p.onGetPass} />
      <NowOnScreen bands={p.bands} band={p.band} showNav={story} available={p.available} onMember={(i) => p.onMember(i)}
        onPrev={() => p.goBand(p.band - 1)} onNext={() => p.goBand(p.band + 1)} />
      {/* Not while a band's members are on stage: the tags would sit on top of them. */}
      {lineup.band < 0 && <DirectionTags hideRight={!!p.zone || !!person} onOpen={open} />}

      <section className={`hud-glass hud-map${mapOpen ? ' is-open' : ''}`} aria-labelledby="hud-map-label">
        <div className="hud-map-head">
          <p id="hud-map-label" className="hud-label">Festival map</p>
          <button type="button" className="hud-round hud-map-close" onClick={() => setMapOpen(false)} aria-label="Close the map">×</button>
        </div>
        <FestivalMap selected={p.selected} onOpen={open} />
        <MapCaption selected={p.selected} />
      </section>
      <button type="button" className="hud-glass hud-pill hud-map-btn" onClick={() => setMapOpen(true)} aria-expanded={mapOpen}>Map</button>

      {story && p.step === 0 && <ScrollHint />}
      <ZoneDock active={p.zone} onOpen={open} />
      <CrowdActions look={p.look} onLook={p.onLook} onGoing={() => p.onFeature('going')} />
      {!p.behind && <FirstTips />}

      {person && p.member !== null && (
        <MemberPanel band={person} index={p.member} available={p.available} onClose={() => p.onMember(null)} onRequest={() => open('request')} />
      )}
      {p.zone && !person && (
        <ZonePanel id={p.zone} onClose={() => p.onZone(null)} band={p.band >= 0 ? p.bands[p.band] : null} songs={p.songs}
          req={p.req} sentSong={p.sentSong} onSend={p.onSend} onGetPass={p.onGetPass} onFeature={p.onFeature} onFirstBand={() => p.goBand(0)} />
      )}
    </div>
    {p.feature && <FeatureOverlay feature={p.feature} songs={p.songs} onClose={p.onCloseFeature} />}
    </>
  );
}
