'use client';

// What each zone panel shows, from the real data and APIs (see HUD_PLAN.md). The primary button opens the feature's
// full UI (FeatureOverlay) or runs the existing action (song request, registration, merch claim).
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { MERCH, type Band } from '@/lib/event';
import { localGamePoints } from '@/lib/game';
import type { SongInfo } from '@/lib/content';
import type { RequestState } from '../Overlays';
import { PanelBody, type Row } from './ZonePanel';
import type { ZoneId } from './zones';

export type Feature = 'merch' | 'game' | 'lyrics' | 'poster' | 'moments' | 'contest' | 'going';
export type ContentSong = SongInfo;

export type ZoneProps = {
  band: Band | null;
  songs: ContentSong[];
  req: RequestState;
  sentSong: string | null;
  onSend: (song: string) => void;
  onGetPass: () => void;
  onFeature: (f: Feature) => void;
  onFirstBand: () => void;
};

const n = (v: number) => v.toLocaleString('en-US');
const fmt = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(+d) ? iso : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' });
};
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Fetches once per zone; null while loading, or { error }. */
function useData<T>(path: string) {
  const [data, setData] = useState<T | { error: string } | null>(null);
  useEffect(() => {
    let live = true;
    api<T>(path).then((d) => live && setData(d)).catch((e: Error) => live && setData({ error: e.message }));
    return () => { live = false; };
  }, [path]);
  return data;
}
const failed = (d: unknown): d is { error: string } => !!d && typeof d === 'object' && 'error' in d;

function Request({ band, req, sentSong, onSend, onFirstBand }: ZoneProps) {
  const board = useData<{ requests: { title: string; artist: string; votes: number }[] }>('/requests?night=1');
  const [song, setSong] = useState<string | null>(sentSong);
  const [nudge, setNudge] = useState(false);
  if (!band) {
    return <PanelBody lead="Requests open when the first band is on the screen. Scroll to walk up to the stage." rows={[]} primary={{ label: 'Go to the first band', onClick: onFirstBand }} />;
  }
  const votes = (s: string) => (failed(board) || !board ? 0 : board.requests.find((r) => same(r.title, s) && same(r.artist, band.name))?.votes ?? 0);
  const top = Math.max(0, ...band.songs.map(votes));
  const done = req.status === 'sent' || !!sentSong;
  const rows: Row[] = band.songs.map((s) => {
    const v = votes(s);
    return {
      key: s, label: s,
      meta: board === null ? ' ' : v ? `${n(v)} request${v === 1 ? '' : 's'} so far` : 'No requests yet',
      tag: sentSong === s || (req.status === 'sent' && req.song === s) ? 'Sent' : top > 0 && v === top ? 'Top pick' : 'Request',
      tone: sentSong === s || (req.status === 'sent' && req.song === s) ? 'go' : 'plain',
    };
  });
  return (
    <PanelBody
      lead={<>Pick a song for {band.name}. Requests need a pass for this night.</>}
      rows={rows}
      selected={song}
      onSelect={done ? undefined : setSong}
      primary={{ label: done ? 'Request sent' : req.status === 'sending' ? 'Sending…' : 'Send request', disabled: done || req.status === 'sending', onClick: () => (song ? onSend(song) : setNudge(true)) }}
      status={req.status === 'error' ? <p className="hud-err">{req.message}</p> : nudge && !song ? <p className="hud-err">Pick a song first.</p> : done ? <p className="hud-ok">You asked for {req.status === 'sent' ? req.song : sentSong}. One request per band.</p> : null}
      note="No pass yet? Registration opens first."
    />
  );
}

type Day = { id: number; label: string; status: 'open' | 'upcoming' | 'closed'; opensAt: string; closesAt: string; left: number; taken: number };
function Doors({ onGetPass }: ZoneProps) {
  const data = useData<{ days: Day[] }>('/days');
  const rows: Row[] | null = data === null ? null : failed(data) ? [] : data.days.map((d) => ({
    key: String(d.id),
    label: d.label,
    meta: d.status === 'upcoming' ? `Opens ${fmt(d.opensAt)}` : d.status === 'open' ? `Closes ${fmt(d.closesAt)} · ${n(d.left)} passes left` : d.left === 0 ? 'All passes claimed' : 'Registration closed',
    tag: d.status, tone: d.status === 'open' ? 'go' : d.status === 'upcoming' ? 'warn' : 'muted',
  }));
  return (
    <PanelBody lead={failed(data) ? data.error : 'Registration closes when the window ends or the passes run out.'} rows={rows}
      primary={{ label: 'Get your pass', onClick: onGetPass }} note="One pass per GP number." />
  );
}

function Merch({ onGetPass, onFeature }: ZoneProps) {
  const [state, setState] = useState<{ pass: boolean; claimed: Record<number, boolean>; points: number } | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => {
    let pass = false;
    let claimed = {};
    try {
      pass = JSON.parse(localStorage.getItem('gpc-passes') || '[]').length > 0;
      claimed = JSON.parse(localStorage.getItem('gpc-merch') || '{}');
    } catch {}
    setState({ pass, claimed, points: localGamePoints() });
  }, []);
  if (!state) return <PanelBody lead=" " rows={null} primary={{ label: 'Open the merch table', onClick: () => onFeature('merch') }} />;
  const lock = (id: number) => {
    const m = MERCH.find((x) => x.id === id)!;
    if (state.claimed[id]) return null;
    if (m.unlockAtGate) return 'At gate';
    if (m.unlockPoints && state.points < m.unlockPoints) return `${m.unlockPoints} pts`;
    return state.pass ? null : 'Pass';
  };
  const rows: Row[] = MERCH.map((m) => {
    const l = lock(m.id);
    return { key: String(m.id), label: m.title, meta: m.detail, tag: state.claimed[m.id] ? 'Claimed' : !l || l === 'Pass' ? 'Free' : l, tone: state.claimed[m.id] || !l || l === 'Pass' ? 'go' : 'warn' };
  });
  const id = pick ? Number(pick) : null;
  const claimable = id !== null && !state.claimed[id] && lock(id) === null;
  const claim = () => {
    if (id === null) return;
    const claimed = { ...state.claimed, [id]: true };
    try { localStorage.setItem('gpc-merch', JSON.stringify(claimed)); } catch {}
    setState({ ...state, claimed });
  };
  const item = id !== null ? MERCH.find((m) => m.id === id) : null;
  return (
    <PanelBody
      lead={<>Free with your GP pass. Some items unlock with game points ({n(state.points)} so far), some at the gate.</>}
      rows={rows} selected={pick} onSelect={setPick}
      primary={claimable ? { label: `Claim ${item!.title.toLowerCase()}`, onClick: claim }
        : !state.pass && id !== null && lock(id) === 'Pass' ? { label: 'Get your pass to claim', onClick: onGetPass }
        : { label: 'Open the merch table', onClick: () => onFeature('merch') }}
      status={item && state.claimed[item.id] ? <p className="hud-ok">{item.title} is saved to your pass.</p> : null}
      note="Claimed items are saved on this phone, with your pass."
    />
  );
}

function Game({ onFeature }: ZoneProps) {
  const data = useData<{ date: string; rounds: { round: number; title: string; band: string }[] }>('/game/daily');
  const [best, setBest] = useState(0);
  useEffect(() => setBest(localGamePoints()), []);
  const rows: Row[] | null = data === null ? null : failed(data) ? [] : data.rounds.map((r) => ({
    key: String(r.round), label: `Round ${r.round + 1} · ${r.title}`, meta: r.band, tag: 'Live', tone: 'go',
  }));
  return (
    <PanelBody lead={failed(data) ? data.error : <>Today&apos;s round: five lines, each missing its ending. Your best: {n(best)} points.</>}
      rows={rows} empty="Today's round isn't ready yet." primary={{ label: "Play today's round", onClick: () => onFeature('game') }} note="Points unlock merch at the tent." />
  );
}

function Lyrics({ band, songs, onFeature }: ZoneProps) {
  const mine = band ? songs.filter((s) => same(s.band, band.name)) : songs.slice(0, 5);
  const rows: Row[] = mine.length
    ? mine.map((s) => ({ key: s.id, label: s.title, meta: `${s.band} · Night ${s.night}`, tag: 'Lyrics', tone: 'go' }))
    : (band?.songs ?? []).map((s) => ({ key: s, label: s, meta: band!.name, tag: 'Soon', tone: 'muted' }));
  return (
    <PanelBody lead={band ? <>Learn the words for {band.name} before the crowd does.</> : 'Learn the words before the lights go down.'}
      rows={rows} primary={{ label: 'Open the songbook', onClick: () => onFeature('lyrics') }} note="Lyrics shown with permission of the artists." />
  );
}

function Poster({ onFeature }: ZoneProps) {
  const data = useData<{ templates: { id: string; label: string }[] }>('/fan/templates');
  const rows: Row[] | null = data === null ? null : failed(data) ? [] : data.templates.map((t) => ({ key: t.id, label: t.label, meta: 'Poster template', tag: 'Free', tone: 'go' }));
  return (
    <PanelBody lead={failed(data) ? data.error : 'Pick a template, add photos and stickers, then download it and share.'}
      rows={rows} empty="New templates are on their way. You can start from a blank poster." primary={{ label: 'Make your poster', onClick: () => onFeature('poster') }} note="Made on your phone; nothing is posted for you." />
  );
}

function Moments({ onFeature }: ZoneProps) {
  const data = useData<{ total: number; moments: { id: string; caption: string; name: string; year: number }[] }>('/moments');
  const rows: Row[] | null = data === null ? null : failed(data) ? [] : data.moments.slice(0, 6).map((m) => ({
    key: m.id, label: m.caption || 'A moment from the crowd', meta: m.name, tag: String(m.year), tone: 'warn',
  }));
  return (
    <PanelBody lead={failed(data) ? data.error : data ? <>{n(data.total)} moments from past concerts on the wall.</> : ' '}
      rows={rows} empty="Be the first to share a photo or video from a past concert." primary={{ label: 'Share a moment', onClick: () => onFeature('moments') }} note="New moments appear after a quick review." />
  );
}

type Contest = { title: string; description: string; prize: string; closesAt: string; state: { phase: 'off' | 'upcoming' | 'open' | 'closed'; message: string } };
function ContestZone({ onFeature }: ZoneProps) {
  const data = useData<{ contest: Contest }>('/contest');
  const c = data && !failed(data) ? data.contest : null;
  const tone = c?.state.phase === 'open' ? 'go' : c?.state.phase === 'upcoming' ? 'warn' : 'muted';
  const rows: Row[] | null = data === null ? null : !c ? [] : [
    { key: 'state', label: c.title, meta: c.state.message || 'Entries are open.', tag: c.state.phase === 'off' ? 'Closed' : c.state.phase, tone },
    ...(c.prize ? [{ key: 'prize', label: 'Prize', meta: c.prize }] : []),
    ...(c.closesAt ? [{ key: 'closes', label: 'Entries close', meta: fmt(c.closesAt) }] : []),
  ];
  return (
    <PanelBody lead={failed(data) ? data.error : c?.description || 'Make a song, send it in, win.'}
      rows={rows} primary={{ label: 'Enter the contest', onClick: () => onFeature('contest') }} note="Sign in with your pass to send an entry." />
  );
}

const BY_ZONE: Record<ZoneId, (p: ZoneProps) => React.ReactNode> = {
  request: Request, doors: Doors, merch: Merch, game: Game, lyrics: Lyrics, poster: Poster, moments: Moments, contest: ContestZone,
};

export function ZoneContent({ id, ...props }: ZoneProps & { id: ZoneId }) {
  const C = BY_ZONE[id];
  return <C {...props} />;
}
