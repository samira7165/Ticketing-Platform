'use client';

// Music contest page: verify a GP number, upload a song made on Suno (or anywhere), see your entries and, later, the winners.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PlayerSignIn } from '@/components/PlayerSignIn';
import { ApiError, gameApi, savePlayer, savedPasses, savedPlayer, signInWithPass } from '@/lib/player-client';

type State = { phase: 'off' | 'upcoming' | 'open' | 'closed'; open: boolean; message: string };
type MyEntry = { id: string; title: string; story: string; sunoUrl: string; createdAt: number; audioUrl: string; result: 'received' | 'winner' | 'not-selected'; canWithdraw: boolean };
type Winner = { id: string; title: string; name: string; gp: string; story: string; sunoUrl: string; audioUrl: string };
type Info = {
  contest: { title: string; description: string; prize: string; maxPerPlayer: number; maxUploadMb: number; fileTypes: string[]; state: State };
  winners: Winner[];
  player: { name: string; gp: string; entries: MyEntry[] } | null;
};

const BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const SUNO_CREATE = 'https://suno.com/create';
const fmtDate = (t: number) => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Multipart upload with progress and the player token (fetch can't report upload progress). */
function uploadEntry(form: FormData, onProgress: (share: number) => void): Promise<{ entry: MyEntry }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/api/contest/entries`);
    const token = savedPlayer()?.token;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let data: { ok?: boolean; error?: string; needsLogin?: boolean; entry?: MyEntry } = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status === 401 && data.needsLogin) savePlayer(null);
      if (xhr.status >= 400 || data.ok === false) reject(new Error(data.error || 'Upload failed. Try again.'));
      else resolve(data as { entry: MyEntry });
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.send(form);
  });
}

export function MusicContest() {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await gameApi<Info>('/contest');
      if (!r.player && savedPlayer()) savePlayer(null); // token no longer valid
      setInfo(r);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    (async () => {
      // Pass holders on this phone are already verified: sign them in quietly.
      if (!savedPlayer() && savedPasses().length) await signInWithPass();
      await load();
    })();
  }, [load]);

  if (!info) {
    return (
      <div className="game-stage">
        {error ? <><p role="alert" style={{ margin: 0, fontWeight: 600 }}>{error}</p><button className="btn btn-sun" onClick={load} style={{ marginTop: 14 }}>Try again</button></> : <p style={{ margin: 0 }}>Loading the contest…</p>}
      </div>
    );
  }

  const c = info.contest;
  const p = info.player;

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <div className="game-stage" style={{ display: 'grid', gap: 22 }}>
        <div style={{ display: 'grid', gap: 10 }}>
          <span className="game-pill" style={{ justifySelf: 'start', background: c.state.open ? 'var(--go)' : 'var(--line)', color: c.state.open ? 'var(--ink)' : 'var(--paper)' }}>
            {c.state.open ? 'Entries open' : c.state.phase === 'upcoming' ? 'Opening soon' : 'Entries closed'}
          </span>
          {c.state.message && <p style={{ margin: 0, color: 'var(--muted-dark)' }}>{c.state.message}</p>}
          {c.prize && <p style={{ margin: 0, fontSize: 18, fontWeight: 600, lineHeight: 1.5 }}><span style={{ color: 'var(--sun)' }}>Prize:</span> {c.prize}</p>}
        </div>

        <ol className="contest-steps">
          <li>
            <strong>Make your song on Suno</strong>
            <span>Describe the song you want, or write your own lyrics. Make it about Bangladesh, music or the concert.</span>
            <a className="btn btn-ghost-light" href={SUNO_CREATE} target="_blank" rel="noopener noreferrer">Open Suno <span aria-hidden="true">↗</span></a>
          </li>
          <li>
            <strong>Download it</strong>
            <span>On your song in Suno, open the ⋯ menu, then Download → MP3 Audio. Copy the song’s Share link too.</span>
          </li>
          <li>
            <strong>Upload it here</strong>
            <span>Up to {c.maxPerPlayer} {c.maxPerPlayer === 1 ? 'song' : 'songs'} per GP number. We’ll pick the winners after entries close.</span>
          </li>
        </ol>

        {c.state.open && !p && !signingIn && (
          <div style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
            <button className="btn btn-sun" onClick={() => setSigningIn(true)} style={{ minHeight: 56, fontSize: 18, paddingInline: 28 }}>Verify my GP number to enter</button>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-dark)' }}>We check your number with a one-time code so we can reach you if you win.</p>
          </div>
        )}
      </div>

      {signingIn && !p && (
        <PlayerSignIn
          className="game-stage"
          heading="Who’s entering?"
          why="We send a one-time code to your GP number. It’s how we know each song’s maker and how we reach you if you win."
          verifyLabel="Verify and continue"
          onDone={() => { setSigningIn(false); load(); }}
          onCancel={() => setSigningIn(false)}
        />
      )}

      {p && c.state.open && p.entries.length < c.maxPerPlayer && <EntryForm info={info} onSent={load} />}

      {p && (
        <section className="game-stage" style={{ display: 'grid', gap: 14 }} aria-labelledby="mine-h">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'baseline', justifyContent: 'space-between' }}>
            <h2 id="mine-h" className="display" style={{ fontSize: 30 }}>Your songs</h2>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-dark)' }}>
              {p.name} · {p.gp} · <button className="gts-link" onClick={() => { savePlayer(null); load(); }}>Not you?</button>
            </p>
          </div>
          {p.entries.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--muted-dark)' }}>{c.state.open ? 'You haven’t sent a song yet.' : 'You didn’t send a song this time.'}</p>
          ) : (
            p.entries.map((e) => <MyEntryRow key={e.id} entry={e} onChange={load} />)
          )}
          {c.state.open && p.entries.length >= c.maxPerPlayer && (
            <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-dark)' }}>That’s the most songs one number can send. Withdraw one to send a different song.</p>
          )}
        </section>
      )}

      {info.winners.length > 0 && (
        <section className="game-stage" style={{ display: 'grid', gap: 16 }} aria-labelledby="win-h">
          <h2 id="win-h" className="display" style={{ fontSize: 34, color: 'var(--sun)' }}>{info.winners.length === 1 ? 'The winner' : 'The winners'}</h2>
          {info.winners.map((w) => (
            <article key={w.id} className="contest-entry">
              <p style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 800, fontSize: 24 }}>{w.title}</p>
              <p style={{ margin: 0, color: 'var(--muted-dark)' }}>by {w.name} · {w.gp}</p>
              {w.story && <p style={{ margin: 0, lineHeight: 1.5 }}>{w.story}</p>}
              <audio controls preload="none" src={w.audioUrl} style={{ width: '100%' }} />
              {w.sunoUrl && <a className="gts-link" href={w.sunoUrl} target="_blank" rel="noopener noreferrer">Listen on Suno ↗</a>}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

function EntryForm({ info, onSent }: { info: Info; onSent: () => void }) {
  const c = info.contest;
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [sunoUrl, setSunoUrl] = useState('');
  const [story, setStory] = useState('');
  const [agree, setAgree] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [inputKey, setInputKey] = useState(0);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function pick(f: File | null) {
    setError('');
    setDone('');
    if (!f) return setFile(null);
    const ext = (f.name.split('.').pop() ?? '').toLowerCase();
    if (!c.fileTypes.includes(ext)) { setFile(null); return setError('Choose an MP3, M4A, WAV or OGG file. On Suno: ⋯ → Download → MP3 Audio.'); }
    if (f.size > c.maxUploadMb * 1024 * 1024) { setFile(null); return setError(`That file is over ${c.maxUploadMb} MB. Download the MP3 version instead.`); }
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setDone('');
    if (!file) return setError('Choose your song file first.');
    if (title.trim().length < 2) return setError('Give your song a title.');
    if (!agree) return setError('Please tick the box to confirm the song is yours.');
    const form = new FormData();
    form.set('file', file);
    form.set('title', title);
    form.set('sunoUrl', sunoUrl);
    form.set('story', story);
    form.set('agree', 'true');
    setProgress(0);
    try {
      const r = await uploadEntry(form, setProgress);
      setDone(`“${r.entry.title}” is in. Good luck!`);
      setFile(null);
      setTitle('');
      setSunoUrl('');
      setStory('');
      setAgree(false);
      setInputKey((k) => k + 1);
      onSent();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setProgress(null);
    }
  }

  const busy = progress !== null;
  return (
    <form className="game-stage" onSubmit={submit} style={{ display: 'grid', gap: 16 }} aria-labelledby="send-h">
      <h2 id="send-h" className="display" style={{ fontSize: 30 }}>Send your song</h2>
      <label className="field" style={{ color: 'var(--paper)' }}>Song file (MP3, M4A or WAV, up to {c.maxUploadMb} MB)
        <input key={inputKey} className="input contest-file" type="file" accept=".mp3,.m4a,.wav,.ogg,audio/*" onChange={(e) => pick(e.target.files?.[0] ?? null)} disabled={busy} />
      </label>
      {preview && <audio controls src={preview} style={{ width: '100%' }} aria-label="Preview your song" />}
      <label className="field" style={{ color: 'var(--paper)' }}>Song title
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} disabled={busy} />
      </label>
      <label className="field" style={{ color: 'var(--paper)' }}>Suno link <span style={{ fontWeight: 400, color: 'var(--muted-dark)' }}>(optional, from the song’s Share button)</span>
        <input className="input" value={sunoUrl} onChange={(e) => setSunoUrl(e.target.value)} placeholder="https://suno.com/song/…" inputMode="url" disabled={busy} />
      </label>
      <label className="field" style={{ color: 'var(--paper)' }}>About your song <span style={{ fontWeight: 400, color: 'var(--muted-dark)' }}>(optional)</span>
        <textarea className="input" value={story} onChange={(e) => setStory(e.target.value)} maxLength={500} rows={3} disabled={busy} style={{ height: 'auto', padding: 12 }} placeholder="What it’s about, who it’s for, the prompt you used…" />
      </label>
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', lineHeight: 1.5, fontSize: 15 }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} disabled={busy} style={{ width: 22, height: 22, marginTop: 2, flex: '0 0 auto' }} />
        <span>I made this song (with Suno or another tool), it doesn’t copy anyone else’s music or lyrics, and Cholo Bangladesh may play and share it if it’s chosen.</span>
      </label>
      {error && <p className="error" role="alert" style={{ color: '#FF9C8F', margin: 0 }}>{error}</p>}
      {done && <p role="status" style={{ color: 'var(--go)', margin: 0, fontWeight: 700 }}>{done}</p>}
      {busy && (
        <div className="game-timer" role="progressbar" aria-label="Uploading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((progress ?? 0) * 100)}>
          <div className="game-timer-fill" style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}
      <button className="btn btn-sun" type="submit" disabled={busy} style={{ justifySelf: 'start', minHeight: 56, fontSize: 18, paddingInline: 28 }}>
        {busy ? `Uploading… ${Math.round((progress ?? 0) * 100)}%` : 'Send my song'}
      </button>
    </form>
  );
}

function MyEntryRow({ entry: e, onChange }: { entry: MyEntry; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function withdraw() {
    if (!confirm(`Withdraw “${e.title}”? It will be deleted.`)) return;
    setBusy(true);
    setError('');
    try {
      await gameApi(`/contest/entries/${e.id}`, undefined, 'DELETE');
      onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Couldn’t withdraw it. Try again.');
      setBusy(false);
    }
  }
  const badge = e.result === 'winner' ? { text: 'Winner!', bg: 'var(--sun)' } : e.result === 'not-selected' ? { text: 'Not selected this time', bg: 'var(--line)' } : { text: 'Received', bg: 'var(--go)' };
  return (
    <article className="contest-entry">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <p style={{ margin: 0, fontFamily: 'var(--display)', fontWeight: 800, fontSize: 22 }}>{e.title}</p>
        <span className="game-pill" style={{ background: badge.bg, color: badge.bg === 'var(--line)' ? 'var(--paper)' : 'var(--ink)' }}>{badge.text}</span>
      </div>
      <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-dark)' }}>Sent {fmtDate(e.createdAt)}{e.sunoUrl && <> · <a className="gts-link" href={e.sunoUrl} target="_blank" rel="noopener noreferrer">Suno link ↗</a></>}</p>
      <audio controls preload="none" src={e.audioUrl} style={{ width: '100%' }} />
      {e.canWithdraw && <button className="gts-link" onClick={withdraw} disabled={busy} style={{ justifySelf: 'start' }}>{busy ? 'Withdrawing…' : 'Withdraw this song'}</button>}
      {error && <p className="error" role="alert" style={{ color: '#FF9C8F', margin: 0 }}>{error}</p>}
    </article>
  );
}
