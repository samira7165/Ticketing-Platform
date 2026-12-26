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
import type { ContentSong, Feature } from './ZoneContent';

// The panel's content (and its API calls) loads the first time a zone is opened.
const ZonePanel = dynamic(() => import('./ZonePanel').then((m) => m.ZonePanel), { ssr: false });
// A feature in full (merch table, game…) loads only when opened. It sits beside the HUD, which fades behind it.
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
}) {
  const [mapOpen, setMapOpen] = useState(false);
  const story = !p.look;
  const open = (id: ZoneId) => { setMapOpen(false); p.onZone(p.zone === id ? null : id); };
  return (
    <>
    <div className={`hud${p.behind ? ' is-behind' : ''}${p.zone ? ' has-panel' : ''}${p.ending ? ' is-ending' : ''}`} inert={p.behind}>
      <TopBar onGetPass={p.onGetPass} />
      <NowOnScreen bands={p.bands} band={p.band} showNav={story} available={p.available}
        onPrev={() => p.goBand(p.band - 1)} onNext={() => p.goBand(p.band + 1)} />
      <DirectionTags hideRight={!!p.zone} onOpen={open} />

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

      {p.zone && (
        <ZonePanel id={p.zone} onClose={() => p.onZone(null)} band={p.band >= 0 ? p.bands[p.band] : null} songs={p.songs}
          req={p.req} sentSong={p.sentSong} onSend={p.onSend} onGetPass={p.onGetPass} onFeature={p.onFeature} onFirstBand={() => p.goBand(0)} />
      )}
    </div>
    {p.feature && <FeatureOverlay feature={p.feature} songs={p.songs} onClose={p.onCloseFeature} />}
    </>
  );
}
