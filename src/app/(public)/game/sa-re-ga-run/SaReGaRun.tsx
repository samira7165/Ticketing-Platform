'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { decimate, detectPitch, median, rms, runnerVoiceGate } from '@/lib/games/sing/pitch';
import { advanceSideRun, gateY, groundY, newSideRun, runnerCombo, runnerDifficulties, runnerPowerLabels, runnerVoiceY, runNotes as notes, type RunnerDifficulty, type RunnerPower } from '@/lib/games/sing/game';
import { RunField, VoiceWaveform, type ArcadeEffects } from './RunField';
import styles from './run.module.css';

const colors = ['#ffdc63', '#62efd0', '#a8bbff', '#ff91cc'];
const bestKey = 'gpc-sa-re-ga-side-run-best';
const pointsKey = 'gpc-sa-re-ga-arcade-best';
const powerSymbolsForHud: Record<RunnerPower, string> = { shield: '⬡', slow: '◷', double: '×2', magnet: '∩' };
const maxSaHz = 1000;
const voiceReleaseMs = 140;
/** Maps microphone RMS (about 0.004 quiet to 0.16 loud) onto 0–1. */
const loudness = (value: number) => Math.min(1, Math.max(0, (Math.log10(Math.max(value, 1e-6)) + 2.4) / 1.6));
const maxNoteHz = Math.ceil(maxSaHz * 2 ** (notes[notes.length - 1].semi / 12)) + 60;
type Phase = 'idle' | 'permission' | 'running' | 'paused' | 'over';
type Mic = {
  context: AudioContext;
  stream: MediaStream;
  analyser: AnalyserNode;
  samples: Float32Array<ArrayBuffer>;
  half: Float32Array<ArrayBuffer>;
};

export function SaReGaRun() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [mode, setMode] = useState<'voice' | 'practice'>('practice');
  const [best, setBest] = useState(0);
  const [bestPoints, setBestPoints] = useState(0);
  const [difficulty, setDifficulty] = useState<RunnerDifficulty>('beginner');
  const tonic = useRef(0);
  const [error, setError] = useState('');
  const [sensitivity, setSensitivity] = useState(1);
  const sensitivityRef = useRef(1);
  const [voice, setVoice] = useState({ hz: 0, pitch: 0, level: 0 });
  const [muted, setMuted] = useState(false);
  const [detected, setDetected] = useState(-1);
  const [previewNote, setPreviewNote] = useState(-1);
  const [view, setView] = useState(newSideRun);
  const run = useRef(newSideRun());
  const waveform = useRef(new Float32Array(112));
  const effects = useRef<ArcadeEffects>({ bursts: [], previewNote: -1 });
  const soundContext = useRef<AudioContext | null>(null);
  const soundTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutedRef = useRef(false);
  const voiceRange = useRef({ noise: 0.001, normal: 0.025 });
  const mic = useRef<Mic | null>(null);
  const pendingContext = useRef<AudioContext | null>(null);
  const request = useRef(0);
  const voiceAt = useRef(-Infinity);
  const referenceTone = useRef<{ context: AudioContext; timer: ReturnType<typeof setTimeout> } | null>(null);

  function stopReferenceTone() {
    const tone = referenceTone.current;
    if (!tone) return;
    clearTimeout(tone.timer);
    void tone.context.close().catch(() => {});
    referenceTone.current = null;
  }

  function closeSounds() {
    if (soundTimeout.current !== null) clearTimeout(soundTimeout.current);
    soundTimeout.current = null;
    const context = soundContext.current;
    soundContext.current = null;
    void context?.close().catch(() => {});
  }

  function playEffect(event: NonNullable<typeof view.event>) {
    const context = soundContext.current;
    if (!context || context.state !== 'running' || mutedRef.current) return;
    const root = (tonic.current || 196) * 2 ** (notes[event.note].semi / 12);
    const intervals = event.sound === 'power' || event.label === 'Perfect' ? [1, 1.5, 2]
      : event.sound === 'clear' ? [1, 2] : [event.sound === 'miss' ? 0.4 : 2];
    intervals.forEach((interval, index) => {
      const time = context.currentTime + index * 0.06;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = event.sound === 'miss' ? 'triangle' : 'sine';
      tone.frequency.value = root * interval;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.exponentialRampToValueAtTime(0.055, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
      tone.connect(gain).connect(context.destination);
      tone.start(time);
      tone.stop(time + 0.2);
    });
  }

  function playReferenceNote(index: number) {
    stopReferenceTone();
    setPreviewNote(-1);
    if (typeof AudioContext === 'undefined') return;
    const context = new AudioContext();
    const note = context.createOscillator();
    const envelope = context.createGain();
    const now = context.currentTime;
    note.type = 'triangle';
    note.frequency.value = (tonic.current || 196) * 2 ** (notes[index].semi / 12);
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    note.connect(envelope).connect(context.destination);
    note.start(now);
    note.stop(now + 0.66);
    setPreviewNote(index);
    effects.current.previewNote = index;
    referenceTone.current = {
      context,
      timer: setTimeout(() => {
        stopReferenceTone();
        setPreviewNote(-1);
        effects.current.previewNote = -1;
      }, 700),
    };
    void context.resume().catch(() => {});
  }

  function releaseMic() {
    request.current++;
    const audio = mic.current;
    const pending = pendingContext.current;
    mic.current = null;
    pendingContext.current = null;
    audio?.stream.getTracks().forEach((track) => track.stop());
    void audio?.context.close().catch(() => {});
    void pending?.close().catch(() => {});
  }

  function resumeRun() {
    voiceAt.current = -Infinity;
    setDetected(-1);
    void mic.current?.context.resume().catch(() => {});
    setPhase('running');
  }

  useEffect(() => {
    try {
      setBest(Number(localStorage.getItem(bestKey)) || 0);
      setBestPoints(Number(localStorage.getItem(pointsKey)) || 0);
    } catch {}
    return () => {
      releaseMic();
      stopReferenceTone();
      closeSounds();
    };
  }, []);

  async function enableVoice() {
    setError('');
    stopReferenceTone();
    closeSounds();
    setPreviewNote(-1);
    effects.current.previewNote = -1;
    releaseMic();
    const attempt = request.current;
    setPhase('permission');
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
        throw new Error('Voice mode needs a supported browser on HTTPS or localhost. You can still enter practice mode.');
      }
      context = new AudioContext();
      pendingContext.current = context;
      void context.resume().catch(() => {});
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, autoGainControl: false, noiseSuppression: true } });
      if (request.current !== attempt) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = context.sampleRate > 64000 ? 4096 : 2048;
      const filter = context.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 48;
      context.createMediaStreamSource(stream).connect(filter).connect(analyser);
      mic.current = { context, stream, analyser, samples: new Float32Array(analyser.fftSize), half: new Float32Array(analyser.fftSize / 2) };
      pendingContext.current = null;
      stream.getAudioTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (request.current !== attempt) return;
          releaseMic();
          closeSounds();
          setDetected(-1);
          setError('Microphone disconnected. Reconnect it to play with voice or choose practice.');
          setPhase('idle');
        }, { once: true });
      });
      setMode('voice');
      context = undefined;
      stream = undefined;
      start('voice');
    } catch (cause) {
      if (request.current === attempt) {
        setError(cause instanceof DOMException
          ? 'Microphone unavailable. Check your browser permissions or choose practice.'
          : cause instanceof Error ? cause.message : 'Could not open the microphone.');
        setPhase('idle');
      }
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      if (context && pendingContext.current === context) {
        pendingContext.current = null;
        void context.close().catch(() => {});
      }
    }
  }

  function start(nextMode = mode) {
    stopReferenceTone();
    setPreviewNote(-1);
    if (nextMode === 'practice') releaseMic();
    else void mic.current?.context.resume().catch(() => {});
    closeSounds();
    if (typeof AudioContext !== 'undefined') {
      try {
        soundContext.current = new AudioContext();
        void soundContext.current.resume().catch(() => {});
      } catch {}
    }
    run.current = newSideRun(difficulty);
    if (nextMode === 'voice') run.current.speed = 0;
    waveform.current.fill(0);
    effects.current = { bursts: [], previewNote: -1 };
    tonic.current = 0;
    voiceRange.current.normal = 0.025;
    voiceAt.current = -Infinity;
    setView({ ...run.current });
    setDetected(-1);
    setVoice({ hz: 0, pitch: 0, level: 0 });
    setError('');
    setMode(nextMode);
    setPhase('running');
  }

  useEffect(() => {
    if (phase !== 'running') return;
    let frame = 0;
    let previous = 0;
    let sampled = -Infinity;
    let hudAt = -Infinity;
    const openingPitches: number[] = [];
    const openingVolumes: number[] = [];
    let voiceY = groundY;
    let latestHz = 0;
    let latestPitch = 0;
    let inputLevel = 0;
    let voiceStrength = 1;
    let powerAtLastSample = 0;
    const recentPitches: number[] = [];
    let displayedNote = -1;

    function update(now: number) {
      const dt = previous ? Math.min(0.045, (now - previous) / 1000) : 0;
      previous = now;
      const audio = mic.current;
      if (audio && now - sampled >= 35) {
        sampled = now;
        const { analyser, samples, half, context } = audio;
        analyser.getFloatTimeDomainData(samples);
        for (let index = 0; index < waveform.current.length; index++) {
          waveform.current[index] = samples[Math.floor(index * samples.length / waveform.current.length)];
        }
        const power = rms(samples);
        powerAtLastSample = power;
        const range = voiceRange.current;
        const tracking = now - voiceAt.current <= voiceReleaseMs;
        const gate = runnerVoiceGate(power, range.noise, range.normal, sensitivityRef.current, tracking);
        const reading = gate.audible
          ? detectPitch(decimate(samples, half), context.sampleRate / 2, { minHz: 55, maxHz: maxNoteHz })
          : null;
        const hz = reading && reading.clarity >= gate.clarity && reading.hz >= 55 && reading.hz <= maxNoteHz ? reading.hz : 0;
        if (!tonic.current) {
          if (!hz || (openingPitches.length && Math.abs(12 * Math.log2(hz / openingPitches[0])) > 1)) {
            openingPitches.length = 0;
            openingVolumes.length = 0;
          }
          if (hz) {
            openingPitches.push(hz);
            openingVolumes.push(power);
            if (openingPitches.length === 3) {
              const firstNote = notes[run.current.queue[0]];
              tonic.current = median(openingPitches) / 2 ** (firstNote.semi / 12);
              range.normal = median(openingVolumes);
            }
          }
        }
        const intensity = Math.min(1, Math.max(0, (power - gate.floor) / Math.max(0.009, range.normal * 1.6 - gate.floor)));
        inputLevel += ((hz && tonic.current ? intensity : 0) - inputLevel) * 0.28;
        if (hz && tonic.current) {
          recentPitches.push(12 * Math.log2(hz / tonic.current));
          if (recentPitches.length > 3) recentPitches.shift();
          const smoothed = median(recentPitches);
          latestHz = hz;
          latestPitch = smoothed;
          const strength = power / Math.max(range.normal, 0.001);
          voiceStrength = tracking ? voiceStrength + (strength - voiceStrength) * 0.36 : strength;
          voiceY = runnerVoiceY(smoothed, voiceStrength);
          voiceAt.current = now;
          const note = notes.findIndex(({ semi }) => Math.abs(smoothed - semi) <= 0.8);
          if (note !== displayedNote) {
            displayedNote = note;
            setDetected(note);
          }
        } else if (!tracking) {
          recentPitches.length = 0;
          latestHz = 0;
          if (displayedNote !== -1) {
            displayedNote = -1;
            setDetected(-1);
          }
        }
      }

      const current = run.current;
      const previousScore = current.score;
      const previousOutcome = current.outcome;
      const previousEvent = current.event;
      const gateNote = current.queue[0];
      const hasPitch = mode === 'practice' || now - voiceAt.current <= voiceReleaseMs;
      advanceSideRun(current, dt, mode === 'practice' ? gateY(current.inputNote) : hasPitch ? voiceY : groundY,
        Math.random, mode === 'practice' ? undefined : hasPitch ? inputLevel : null,
        mode === 'voice' ? displayedNote : undefined);
      if (current.outcome && (current.outcome !== previousOutcome || current.score > previousScore)) {
        effects.current.bursts.push({ kind: current.outcome, note: gateNote });
      }
      if (current.event && current.event !== previousEvent) {
        playEffect(current.event);
        if (current.event.sound === 'note' || current.event.sound === 'power') {
          effects.current.bursts.push({ kind: 'clear', note: current.event.note });
        }
      }
      if (mode === 'voice' && current.score > previousScore) {
        const score = current.score;
        setBest((record) => Math.max(record, score));
        try {
          if (score > (Number(localStorage.getItem(bestKey)) || 0)) localStorage.setItem(bestKey, String(score));
        } catch {}
      }
      if (now - hudAt >= 100 || current.event !== previousEvent || current.score !== previousScore) {
        hudAt = now;
        setView({ ...current, powers: { ...current.powers } });
        if (mode === 'voice') setVoice({ hz: latestHz, pitch: latestPitch, level: loudness(powerAtLastSample) });
      }
      if (current.outcome === 'miss') {
        setDetected(-1);
        if (mode === 'voice') {
          setBestPoints((record) => Math.max(record, current.points));
          try {
            if (current.points > (Number(localStorage.getItem(pointsKey)) || 0)) localStorage.setItem(pointsKey, String(current.points));
          } catch {}
        }
        releaseMic();
        soundTimeout.current = setTimeout(closeSounds, 240);
        setPhase('over');
        return;
      }
      frame = requestAnimationFrame(update);
    }

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [mode, phase]);

  useEffect(() => {
    function onHidden() {
      if (document.hidden && phase === 'running') setPhase('paused');
    }
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      if (event.key === 'Escape' && (phase === 'running' || phase === 'paused')) {
        if (phase === 'running') setPhase('paused');
        else resumeRun();
      }
      if (phase === 'running' && mode === 'practice' && /^[1-4]$/.test(event.key)) {
        pressString(Number(event.key) - 1);
      }
    }
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, phase]);

  function pressString(index: number) {
    if (phase === 'running' && mode === 'practice') {
      run.current.inputNote = index;
      setView((previous) => ({ ...previous, inputNote: index }));
    } else if (phase === 'idle' || phase === 'over') {
      playReferenceNote(index);
    }
  }

  const playing = phase === 'running' || phase === 'paused';
  const preview = !playing && phase !== 'over';
  const target = preview ? 0 : view.queue[0];
  const active = mode === 'voice' ? detected : view.inputNote;
  const canHearNotes = phase === 'idle' || phase === 'over';
  const displayScore = preview ? 0 : view.points;
  const voiceActive = Boolean(mic.current) && mode === 'voice';
  const pitchPosition = Math.max(0, Math.min(1, (voice.pitch + 2) / 8));
  const difference = notes[target].semi - voice.pitch;
  const pitchPrompt = !voice.hz ? `Sing ${notes[target].name}`
    : Math.abs(difference) <= 0.8 ? `Hold ${notes[target].name}`
    : difference > 0 ? 'Sing higher ↑' : 'Sing lower ↓';
  const bestDisplay = mode === 'voice' ? Math.max(bestPoints, displayScore) : bestPoints;
  const fieldPhase = preview ? 'preview' : phase === 'running' ? 'playing' : phase === 'paused' ? 'paused' : 'over';
  const micSuspended = voiceActive && mic.current?.context.state !== 'running';
  const micLabel = phase === 'permission' ? 'Permission pending' : micSuspended ? 'Mic suspended' : voiceActive ? 'Mic active' : error ? 'Mic unavailable' : 'Mic off';

  function endRun() {
    releaseMic();
    closeSounds();
    setPhase('idle');
    setView(newSideRun(difficulty));
  }

  return (
    <section className={styles.page} aria-label="Sargam Beat">
      <div className={styles.shell}>
        <header className={styles.topbar}>
          <Link href="/game" className={styles.back}><span aria-hidden="true">←</span> Music games</Link>
          {!preview && <h1 className={styles.wordmark}>Sargam <em>Beat</em></h1>}
          <button className={styles.utility} aria-pressed={muted} onClick={() => {
            mutedRef.current = !mutedRef.current;
            setMuted(mutedRef.current);
          }}>{muted ? 'Sound off' : 'Sound on'}</button>
        </header>

        <div className={styles.hud} aria-label="Run statistics">
          <div className={styles.metric}><span>Score</span><strong key={Math.floor(displayScore / 25)}>{displayScore}</strong></div>
          <div className={styles.metric}><span>Voice best</span><strong>{bestDisplay}</strong></div>
          <div className={styles.metric}><span>Speed</span><strong>{preview ? '—' : `${view.speed.toFixed(1)}×`}</strong></div>
          <div className={styles.metric}><span>Combo</span><strong key={runnerCombo(view.streak)}>{preview ? 1 : runnerCombo(view.streak)}×</strong></div>
          <div className={styles.metric}><span>Distance</span><strong>{preview ? 0 : view.meters}<small> m</small></strong></div>
        </div>

        <div className={styles.stage} data-phase={fieldPhase}>
          <RunField run={run} effects={effects} colors={colors} phase={fieldPhase} difficulty={difficulty}
            onLane={phase === 'running' && mode === 'practice' ? pressString : undefined} />
          {preview && <section className={styles.launch} aria-label="Start game">
            <h1>SARGAM <em>BEAT</em></h1>
            <p>Sing in your own voice. Hold each gate’s note as you reach it. Sing louder to lift, and stop singing to land.</p>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            {phase === 'permission' && <p role="status">Allow microphone access to continue.</p>}
            {phase === 'idle' && <label className={styles.difficulty}><span>Difficulty</span>
              <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as RunnerDifficulty)}>
                {Object.entries(runnerDifficulties).map(([key, rules]) => <option key={key} value={key}>{rules.label}</option>)}
              </select>
            </label>}
            <div className={styles.actions}>
              {phase === 'idle' && <button className={styles.primary} onClick={() => void enableVoice()}>
                Start voice game <span aria-hidden="true">↗</span>
              </button>}
              <button className={styles.secondary} onClick={() => start('practice')}>Practice with keys</button>
            </div>
          </section>}

          {playing && <div className={styles.stageTop}>
            <div className={styles.target} style={{ '--note': colors[target] } as React.CSSProperties}>
              <span>{mode === 'voice' ? 'Sing' : 'Choose'}</span><strong aria-live="polite">{notes[target].name}</strong>
            </div>
            <div className={styles.stageActions}>
              <button className={styles.utility} onClick={() => phase === 'paused' ? resumeRun() : setPhase('paused')}>{phase === 'paused' ? 'Resume' : 'Pause'}</button>
              <button className={styles.utility} onClick={endRun}>End run</button>
            </div>
          </div>}
          {phase === 'paused' && <div className={styles.paused} role="status">Paused</div>}
          {playing && <div className={styles.stageBottom}>
            <progress aria-label="Progress toward next gate" max={1} value={view.progress} />
            {Object.entries(view.powers).filter(([, expires]) => expires > view.clock).map(([power, expires]) =>
              <span className={styles.boost} key={power}>{powerSymbolsForHud[power as RunnerPower]} {runnerPowerLabels[power as RunnerPower]} · {Math.ceil(expires - view.clock)}s</span>)}
          </div>}
          {playing && view.event && <div key={`${view.score}-${view.collected}-${view.event.label}`} className={styles.floating}>
            <span role="status">{view.event.label}</span>{view.event.points > 0 && <strong>+{view.event.points}</strong>}
          </div>}

          {phase === 'over' && <div className={styles.resultShade}>
            <section className={styles.results} aria-label="Run results">
              <h2>Run complete</h2>
              <div className={styles.finalScore}><span>Final score</span><strong>{view.points}</strong><small>Voice best {bestPoints}</small></div>
              <p role="status">{view.feedback}</p>
              <dl>
                <div><dt>Distance</dt><dd>{view.meters} m</dd></div>
                <div><dt>Notes</dt><dd>{view.collected}</dd></div>
                <div><dt>Gates avoided</dt><dd>{view.avoided}</dd></div>
                <div><dt>Highest combo</dt><dd>{runnerCombo(view.bestStreak)}×</dd></div>
                <div><dt>Gate accuracy</dt><dd>{Math.round(100 * view.avoided / (view.score + 1))}%</dd></div>
                <div><dt>Perfect gates</dt><dd>{view.perfect}</dd></div>
              </dl>
              <details className={styles.records}><summary>Run details</summary><p>Best streak {view.bestStreak} · Voice gate record {best}</p></details>
              <label className={styles.difficulty}><span>Next difficulty</span>
                <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as RunnerDifficulty)}>
                  {Object.entries(runnerDifficulties).map(([key, rules]) => <option key={key} value={key}>{rules.label}</option>)}
                </select>
              </label>
              <div className={styles.actions}>
                <button className={styles.primary} onClick={() => mode === 'voice' ? void enableVoice() : start()}>Play again <span aria-hidden="true">↗</span></button>
                <button className={styles.secondary} onClick={() => mode === 'voice' ? start('practice') : void enableVoice()}>
                  {mode === 'voice' ? 'Practice mode' : 'Start voice game'}
                </button>
              </div>
            </section>
          </div>}
        </div>

        <section className={styles.deck} aria-label="Microphone controls">
          <div className={styles.monitor}>
            <div className={styles.monitorHeading}><h2>Voice monitor</h2><span className={styles.micStatus} data-active={voiceActive && !micSuspended}>{micLabel}</span></div>
            <div className={styles.scope}>
              <VoiceWaveform samples={waveform} active={voiceActive && phase !== 'paused'} />
              <span>{voiceActive && voice.hz ? `${detected >= 0 ? notes[detected].name + ' · ' : ''}${Math.round(voice.hz)} Hz` : '— Hz'}</span>
            </div>
          </div>
          <div className={styles.meters}>
            <label><span>Pitch</span><meter min={0} max={1} value={voiceActive && voice.hz ? pitchPosition : 0} /></label>
            <label><span>Volume</span><meter min={0} max={1} value={voiceActive ? voice.level : 0} /></label>
            <label><span>Sensitivity <output>{Math.round(sensitivity * 100)}%</output></span>
              <input type="range" min={0.5} max={2} step={0.05} value={sensitivity} onChange={(event) => {
                sensitivityRef.current = Number(event.target.value);
                setSensitivity(sensitivityRef.current);
              }} />
            </label>
          </div>
          <div className={styles.guide}>
            {playing && mode === 'practice' ? <>
              <strong>Practice · keyboard or touch</strong>
              <span>Press 1–4 or tap a note.</span>
              <button className={styles.utility} onClick={() => void enableVoice()}>Switch to voice</button>
            </> : <>
              <strong>{micSuspended ? 'Microphone audio is paused' : playing ? pitchPrompt : 'Voice controls'}</strong>
              <span>↑ Higher pitch <b>↓ Lower pitch</b></span>
              <span>+ Louder lifts and speeds up <b>Silence drops</b></span>
              {voiceActive && !voice.hz && !micSuspended && <span>{voice.level > .03 ? 'Sound detected. Hold a steady sung note.' : 'Waiting for your voice.'}</span>}
            </>}
            {micSuspended && <button className={styles.utility} onClick={() => void mic.current?.context.resume().catch(() => {})}>Resume microphone</button>}
          </div>
        </section>
        {(canHearNotes || (playing && mode === 'practice')) && <div className={styles.shortcuts} role="group" aria-label="Sargam notes">
          <span>{playing ? 'Practice controls' : 'Hear the notes'}</span>
          {notes.map(({ id, name, bn }, index) => (
            <button key={id} type="button" data-selected={playing ? active === index : previewNote === index}
              style={{ '--note': colors[index] } as React.CSSProperties} disabled={phase === 'paused'}
              aria-label={canHearNotes ? `Hear ${name}` : `${name}, key ${index + 1}`}
              onClick={() => pressString(index)}>
              <span>{name} <small lang="bn">{bn}</small></span>{playing && <kbd>{index + 1}</kbd>}
            </button>
          ))}
        </div>}
        <p className={styles.privacy}>Pitch and volume are analysed on your device.</p>
      </div>
    </section>
  );
}
