'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { decimate, detectPitch, median, rms, semitonesNear } from '@/lib/games/sing/pitch';
import { advanceSideRun, ballX, gapHeight, gateWidth, gateX, gateY, newSideRun, pitchY, runNotes as notes } from '@/lib/games/sing/game';
import { gateSpacing, newFieldSignal, RunField } from './RunField';
import styles from './run.module.css';

const colors = ['#dcff79', '#72efd2', '#9ad0ff', '#ffc996'];
const bestKey = 'gpc-sa-re-ga-side-run-best';
const maxSaHz = 1000;
/** Maps microphone RMS (about 0.004 quiet to 0.16 loud) onto 0–1. */
const loudness = (value: number) => Math.min(1, Math.max(0, (Math.log10(Math.max(value, 1e-6)) + 2.4) / 1.6));
const maxNoteHz = Math.ceil(maxSaHz * 2 ** (notes[notes.length - 1].semi / 12)) + 60;
type Phase = 'idle' | 'permission' | 'calibrate' | 'ready' | 'running' | 'paused' | 'over';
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
  const [sa, setSa] = useState(0);
  const [error, setError] = useState('');
  const [calibration, setCalibration] = useState(0);
  const [detected, setDetected] = useState(-1);
  const [previewNote, setPreviewNote] = useState(-1);
  const [view, setView] = useState(newSideRun);
  const run = useRef(newSideRun());
  const mic = useRef<Mic | null>(null);
  const pendingContext = useRef<AudioContext | null>(null);
  const request = useRef(0);
  const voiceAt = useRef(-Infinity);
  const field = useRef(newFieldSignal());
  const referenceTone = useRef<{ context: AudioContext; timer: ReturnType<typeof setTimeout> } | null>(null);

  function stopReferenceTone() {
    const tone = referenceTone.current;
    if (!tone) return;
    clearTimeout(tone.timer);
    void tone.context.close().catch(() => {});
    referenceTone.current = null;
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
    note.frequency.value = (sa || 196) * 2 ** (notes[index].semi / 12);
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    note.connect(envelope).connect(context.destination);
    note.start(now);
    note.stop(now + 0.66);
    setPreviewNote(index);
    field.current.plucks.push(index);
    referenceTone.current = {
      context,
      timer: setTimeout(() => {
        stopReferenceTone();
        setPreviewNote(-1);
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
    try { setBest(Number(localStorage.getItem(bestKey)) || 0); } catch {}
    return () => {
      releaseMic();
      stopReferenceTone();
    };
  }, []);

  async function enableVoice() {
    setError('');
    stopReferenceTone();
    setPreviewNote(-1);
    releaseMic();
    const attempt = request.current;
    setPhase('permission');
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Open the game over HTTPS or localhost to use voice controls.');
      context = new AudioContext();
      pendingContext.current = context;
      void context.resume().catch(() => {});
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false } });
      if (request.current !== attempt) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      context.createMediaStreamSource(stream).connect(analyser);
      mic.current = { context, stream, analyser, samples: new Float32Array(2048), half: new Float32Array(1024) };
      pendingContext.current = null;
      stream.getAudioTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (request.current !== attempt) return;
          releaseMic();
          setDetected(-1);
          setError('Microphone disconnected. Reconnect it to play with voice or choose practice.');
          setPhase('idle');
        }, { once: true });
      });
      setMode('voice');
      setSa(0);
      setCalibration(0);
      setPhase('calibrate');
      context = undefined;
      stream = undefined;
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
    run.current = newSideRun();
    voiceAt.current = -Infinity;
    setView({ ...run.current });
    setDetected(-1);
    setError('');
    setMode(nextMode);
    setPhase('running');
  }

  useEffect(() => {
    if (phase !== 'calibrate' && phase !== 'running') return;
    let frame = 0;
    let previous = 0;
    let sampled = -Infinity;
    const held: number[] = [];
    let voiceY = gateY(0);
    let lastPitch: number | null = null;

    function update(now: number) {
      const dt = previous ? Math.min(0.045, (now - previous) / 1000) : 0;
      previous = now;
      const audio = mic.current;
      if (audio && now - sampled >= 35) {
        sampled = now;
        const { analyser, samples, half, context } = audio;
        analyser.getFloatTimeDomainData(samples);
        const power = rms(samples);
        field.current.level += (loudness(power) - field.current.level) * 0.5;
        const reading = power >= 0.004
          ? detectPitch(decimate(samples, half), context.sampleRate / 2, { maxHz: maxNoteHz })
          : null;
        const ceiling = phase === 'calibrate' ? maxSaHz : maxNoteHz;
        const hz = reading && reading.clarity >= 0.75 && reading.hz >= 70 && reading.hz <= ceiling ? reading.hz : 0;
        if (phase === 'calibrate') {
          if (!hz || (held.length && Math.abs(12 * Math.log2(hz / held[0])) > 0.8)) held.length = 0;
          if (hz) held.push(hz);
          field.current.voiced = Boolean(hz);
          field.current.note = hz ? 0 : -1;
          field.current.y = gateY(0);
          setCalibration(held.length / 20);
          if (held.length === 20) {
            setSa(median(held));
            setPhase('ready');
            return;
          }
        } else {
          if (hz) {
            const pitch = semitonesNear(hz, sa, 2.5);
            const smoothed = lastPitch === null ? pitch : (lastPitch + pitch) / 2;
            lastPitch = pitch;
            voiceY = pitchY(smoothed);
            voiceAt.current = now;
            const note = notes.findIndex(({ semi }) => Math.abs(smoothed - semi) <= 0.48);
            field.current.note = note;
            setDetected(note);
          } else if (now - voiceAt.current > 240) {
            lastPitch = null;
            field.current.note = -1;
            setDetected(-1);
          }
        }
      }

      if (phase === 'running') {
        const current = run.current;
        const previousScore = current.score;
        const previousOutcome = current.outcome;
        const gateNote = current.queue[0];
        const hasPitch = mode === 'practice' || now - voiceAt.current <= 240;
        advanceSideRun(current, dt, mode === 'practice' ? gateY(current.inputNote) : hasPitch ? voiceY : 88);
        const signal = field.current;
        signal.live = true;
        signal.y = current.y;
        signal.voiced = hasPitch;
        signal.world = (current.score + current.progress) * gateSpacing;
        signal.target = current.queue[0];
        if (mode === 'practice') {
          signal.level = 0.5;
          signal.note = current.inputNote;
        }
        if (current.outcome && (current.outcome !== previousOutcome || current.score > previousScore)) {
          signal.bursts.push({ kind: current.outcome, note: gateNote });
        }
        if (mode === 'voice' && current.score > previousScore) {
          const score = current.score;
          setBest((record) => Math.max(record, score));
          try {
            if (score > (Number(localStorage.getItem(bestKey)) || 0)) localStorage.setItem(bestKey, String(score));
          } catch {}
        }
        setView({ ...current });
        if (current.outcome === 'miss') {
          signal.live = false;
          signal.target = -1;
          setDetected(-1);
          setPhase('over');
          return;
        }
      }
      frame = requestAnimationFrame(update);
    }

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [mode, phase, sa]);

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
        run.current.inputNote = Number(event.key) - 1;
        field.current.plucks.push(run.current.inputNote);
      }
    }
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, phase]);

  useEffect(() => {
    // Outside a running frame loop, stop recording and let the strings settle.
    const signal = field.current;
    signal.held = phase === 'paused';
    if (phase === 'running') return;
    signal.live = false;
    signal.voiced = phase === 'calibrate' && signal.voiced;
    if (phase !== 'paused') signal.target = -1;
  }, [phase]);

  function pressString(index: number) {
    if (phase === 'running' && mode === 'practice') {
      run.current.inputNote = index;
      field.current.plucks.push(index);
    } else if (phase === 'idle' || phase === 'ready' || phase === 'over') {
      playReferenceNote(index);
    }
  }

  const playing = phase === 'running' || phase === 'paused';
  const preview = !playing && phase !== 'over';
  const target = preview ? 0 : view.queue[0];
  const progress = preview ? 0 : view.progress;
  const active = mode === 'voice' ? detected : view.inputNote;
  const canHearNotes = phase === 'idle' || phase === 'ready' || phase === 'over';
  const ballPosition = preview ? gateY(Math.max(0, previewNote)) : view.y;
  const ballColor = colors[preview ? Math.max(0, previewNote) : Math.max(0, active)];
  const obstacles = preview ? [null, 0, 1, 2, 3] : [view.previous, ...view.queue];

  return (
    <section className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.heading}>
          <Link href="/game" className={styles.back}><span aria-hidden="true">‹</span> Music games</Link>
          <h1>Sa Re Ga <em>Run<span>.</span></em></h1>
          <p>Match each gate’s note to fly through the gap. Touch a wall and the run ends.</p>
        </header>

        <div className={styles.controls}>
          {error && <p role="alert">{error}</p>}
          {phase === 'idle' && (
            <button className={styles.primary} onClick={() => void enableVoice()}>
              <span className={styles.micIcon} aria-hidden="true" /> Play with voice
            </button>
          )}
          {phase === 'permission' && <p role="status">Allow microphone access to continue.</p>}
          {phase === 'calibrate' && (
            <div className={styles.setup}>
              <strong>Hold a comfortable “Saaa” for one second.</strong>
              <progress aria-label="Sa calibration" max={1} value={calibration} />
              <button className={styles.secondary} onClick={() => void mic.current?.context.resume().catch(() => {})}>Resume microphone</button>
            </div>
          )}
          {phase === 'ready' && <><p>Your Sa is set to {Math.round(sa)} Hz.</p><button className={styles.primary} onClick={() => start()}>Start run</button></>}
          {phase === 'over' && <><p role="status">Run complete. {view.score} {view.score === 1 ? 'gate' : 'gates'} cleared.</p><button className={styles.primary} onClick={() => start()}>Play again</button></>}
          {phase === 'over' && mode === 'practice' && <button className={styles.secondary} onClick={() => void enableVoice()}>Play with voice</button>}
          {!playing && !(phase === 'over' && mode === 'practice') && <button className={styles.secondary} onClick={() => start('practice')}>Practice mode</button>}
          {playing && <button className={styles.secondary} onClick={() => { releaseMic(); setPhase('idle'); setView(newSideRun()); }}>End run</button>}
        </div>

        <div className={styles.console}>
          <div className={styles.hud}>
            <div><span>Gates cleared</span><strong>{view.score}</strong></div>
            <div><span>Voice best</span><strong>{best}</strong></div>
            {playing && <button className={styles.secondary} onClick={() => phase === 'paused' ? resumeRun() : setPhase('paused')}>{phase === 'paused' ? 'Resume' : 'Pause'}</button>}
          </div>

          <div className={styles.arena} aria-hidden="true">
            <RunField signal={field} colors={colors} onStringPress={pressString}
              interactive={canHearNotes || (phase === 'running' && mode === 'practice')} />
            {view.outcome && (
              <div key={`${view.score}-${view.outcome}`} className={styles.impact} data-outcome={view.outcome} />
            )}
            {obstacles.map((note, index) => {
              if (note === null) return null;
              return (
                <div key={index} className={styles.gate} data-current={index === 1} style={{
                  left: `${gateX(progress, index - 1)}%`,
                  width: `${gateWidth}%`,
                  '--gap-top': `${gateY(note) - gapHeight / 2}%`,
                  '--gap-bottom': `${100 - gateY(note) - gapHeight / 2}%`,
                  '--note': colors[note],
                } as React.CSSProperties}>
                  <div className={styles.upperBlock}><span>{notes[note].name}</span></div>
                  <div className={styles.lowerBlock} />
                </div>
              );
            })}
            <div className={styles.marble} style={{
              left: `${ballX}%`,
              top: `${ballPosition}%`,
              '--note': ballColor,
              '--roll': `${(preview ? 0 : view.score + progress) * 600}deg`,
            } as React.CSSProperties}>
              <div className={styles.ball}><div className={styles.ballSeam} /></div>
            </div>
          </div>

          <div className={styles.readout}>
            <strong aria-live="polite" style={{ color: playing ? colors[target] : undefined }}>
              {playing ? `${mode === 'voice' ? 'Sing' : 'Choose'} ${notes[target].name}` : phase === 'over' ? 'Run finished' : 'Ready when you are'}
            </strong>
            <span role="status">{playing ? view.feedback || (mode === 'voice' ? 'Hold the note through the gate.' : 'Press 1–4 or tap a key.') : phase === 'over' ? view.feedback : ''}</span>
          </div>

          <div className={styles.instrument}>
            <div className={styles.instrumentHeader}>
              <span>Sargam keyboard</span>
              <span>{canHearNotes ? 'Play a key to hear its note' : mode === 'voice' ? 'Voice pitch' : 'Keys 1–4'}</span>
            </div>
          <div className={styles.lanes} role="group" aria-label="Sargam keys">
            {notes.map(({ id, name, bn }, index) => (
              <button key={id} className={styles.lane} type="button" data-active={playing ? active === index : previewNote === index}
                style={{ '--note': colors[index] } as React.CSSProperties}
                disabled={!canHearNotes && (phase !== 'running' || mode !== 'practice')}
                aria-label={canHearNotes ? `Hear ${name}` : `${name}, key ${index + 1}`}
                onClick={() => {
                  if (canHearNotes) playReferenceNote(index);
                  else {
                    run.current.inputNote = index;
                    field.current.plucks.push(index);
                  }
                }}>
                <span className={styles.keyLabel}>{name} <small lang="bn">{bn}</small></span>
                {canHearNotes
                  ? <span className={styles.equalizer} aria-hidden="true"><i /><i /><i /><i /></span>
                  : <kbd aria-hidden="true">{index + 1}</kbd>}
              </button>
            ))}
          </div>
          </div>
        </div>

        <p className={styles.privacy}>Pitch is analysed on your device. Your voice is never recorded or uploaded.</p>
      </div>
    </section>
  );
}
