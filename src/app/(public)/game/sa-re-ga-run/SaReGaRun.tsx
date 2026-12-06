'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { NOTES } from '@/lib/games/sing/game';
import { decimate, detectPitch, median, rms, semitonesNear } from '@/lib/games/sing/pitch';
import styles from './run.module.css';

const lanes = NOTES.slice(0, 4);
const colors = ['#dcff79', '#72efd2', '#9ad0ff', '#ffc996'];
const bestKey = 'gpc-sa-re-ga-run-best';
const maxSaHz = 1000;
const maxNoteHz = Math.ceil(maxSaHz * 2 ** (lanes[lanes.length - 1].semi / 12)) + 60;
const gateTime = (cleared: number) => Math.max(1.65, 3.6 - cleared * 0.12);
const trackRibs = Array.from({ length: 7 }, (_, index) => index);
type Phase = 'idle' | 'permission' | 'calibrate' | 'ready' | 'running' | 'paused' | 'over';
type Mic = {
  context: AudioContext;
  stream: MediaStream;
  analyser: AnalyserNode;
  samples: Float32Array<ArrayBuffer>;
  half: Float32Array<ArrayBuffer>;
};
const newRun = () => ({
  score: 0, lives: 3, combo: 0, target: 0, lane: 0, position: 0, progress: 0,
  gates: 0, feedback: '', outcome: null as 'clear' | 'miss' | null,
});

function sungLane(hz: number, sa: number) {
  return lanes.findIndex(({ semi }) => Math.abs(semitonesNear(hz, sa, semi) - semi) <= 0.48);
}

export function SaReGaRun() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [mode, setMode] = useState<'voice' | 'practice'>('practice');
  const [best, setBest] = useState(0);
  const [sa, setSa] = useState(0);
  const [error, setError] = useState('');
  const [calibration, setCalibration] = useState(0);
  const [detected, setDetected] = useState(-1);
  const [previewNote, setPreviewNote] = useState(-1);
  const [view, setView] = useState(newRun);
  const run = useRef(newRun());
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

  function playReferenceNote(index: number) {
    stopReferenceTone();
    setPreviewNote(-1);
    if (typeof AudioContext === 'undefined') return;
    const context = new AudioContext();
    const note = context.createOscillator();
    const envelope = context.createGain();
    const now = context.currentTime;
    note.type = 'triangle';
    note.frequency.value = (sa || 196) * 2 ** (lanes[index].semi / 12);
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    note.connect(envelope).connect(context.destination);
    note.start(now);
    note.stop(now + 0.66);
    setPreviewNote(index);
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
    run.current = newRun();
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
    let stableLane = -1;
    let repetitions = 0;

    function update(now: number) {
      const dt = previous ? Math.min(0.045, (now - previous) / 1000) : 0;
      previous = now;
      const audio = mic.current;
      if (audio && now - sampled >= 35) {
        sampled = now;
        const { analyser, samples, half, context } = audio;
        analyser.getFloatTimeDomainData(samples);
        const reading = rms(samples) >= 0.004
          ? detectPitch(decimate(samples, half), context.sampleRate / 2, { maxHz: maxNoteHz })
          : null;
        const ceiling = phase === 'calibrate' ? maxSaHz : maxNoteHz;
        const hz = reading && reading.clarity >= 0.75 && reading.hz >= 70 && reading.hz <= ceiling ? reading.hz : 0;
        if (phase === 'calibrate') {
          if (!hz || (held.length && Math.abs(12 * Math.log2(hz / held[0])) > 0.8)) held.length = 0;
          if (hz) held.push(hz);
          setCalibration(held.length / 20);
          if (held.length === 20) {
            setSa(median(held));
            setPhase('ready');
            return;
          }
        } else {
          const lane = hz ? sungLane(hz, sa) : -1;
          repetitions = lane === stableLane ? repetitions + 1 : 1;
          stableLane = lane;
          if (lane >= 0 && repetitions >= 2) {
            run.current.lane = lane;
            voiceAt.current = now;
            setDetected(lane);
          } else if (now - voiceAt.current > 240) {
            setDetected(-1);
          }
        }
      }

      if (phase === 'running') {
        const current = run.current;
        current.position += (current.lane - current.position) * (1 - Math.exp(-dt * 22));
        current.progress += dt / gateTime(current.score);
        if (current.progress >= 1) {
          const cleared = Math.abs(current.position - current.target) < 0.35
            && (mode === 'practice' || now - voiceAt.current <= 240);
          if (cleared) {
            current.outcome = 'clear';
            current.score++;
            current.combo++;
            current.feedback = `Gate cleared. ${current.combo} in a row.`;
            if (mode === 'voice') {
              setBest((record) => Math.max(record, current.score));
              try {
                if (current.score > (Number(localStorage.getItem(bestKey)) || 0)) {
                  localStorage.setItem(bestKey, String(current.score));
                }
              } catch {}
            }
          } else {
            current.outcome = 'miss';
            current.lives--;
            current.combo = 0;
            current.feedback = `Missed ${lanes[current.target].name}. ${current.lives} lives left.`;
          }
          if (current.lives === 0) {
            setView({ ...current });
            setDetected(-1);
            setPhase('over');
            return;
          }
          current.gates++;
          current.target = current.gates < lanes.length
            ? current.gates
            : (current.target + 1 + Math.floor(Math.random() * 3)) % lanes.length;
          current.progress = 0;
        }
        setView({ ...current });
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
        run.current.lane = Number(event.key) - 1;
      }
    }
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, phase]);

  const playing = phase === 'running' || phase === 'paused';
  const preview = !playing && phase !== 'over';
  const target = preview ? (phase === 'ready' ? 0 : 2) : view.target;
  const depth = preview ? 0.48 : view.progress;
  const active = mode === 'voice' ? detected : view.lane;
  const canHearNotes = phase === 'idle' || phase === 'ready' || phase === 'over';
  const ballPosition = preview ? (previewNote >= 0 ? previewNote : target) : view.position;
  const ballColor = colors[Math.round(ballPosition)];

  return (
    <section className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.heading}>
          <Link href="/game" className={styles.back}><span aria-hidden="true">‹</span> Music games</Link>
          <h1>Sa Re Ga <em>Run<span>.</span></em></h1>
          <p>Sing Sa, Re, Ga or Ma to steer the ball through the open lane.</p>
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
          {playing && <button className={styles.secondary} onClick={() => { releaseMic(); setPhase('idle'); setView(newRun()); }}>End run</button>}
        </div>

        <div className={styles.console}>
          <div className={styles.hud}>
            <div><span>Gates cleared</span><strong>{view.score}</strong></div>
            <div><span>Voice best</span><strong>{best}</strong></div>
            <div>
              <span>Lives</span>
              <strong className={styles.lives} aria-label={`${view.lives} of 3 lives`}>
                {lanes.slice(0, 3).map(({ id }, index) => <i key={id} data-remaining={index < view.lives} aria-hidden="true" />)}
              </strong>
            </div>
            {playing && <button className={styles.secondary} onClick={() => phase === 'paused' ? resumeRun() : setPhase('paused')}>{phase === 'paused' ? 'Resume' : 'Pause'}</button>}
          </div>

          <div className={styles.arena} aria-hidden="true">
            <div className={styles.ceiling} />
            <div className={styles.portal} />
            <div className={styles.leftWall} />
            <div className={styles.rightWall} />
            <div className={styles.road} />
            {view.outcome && (
              <div key={view.gates + (phase === 'over' ? 1 : 0)} className={styles.impact} data-outcome={view.outcome} />
            )}
            <div className={styles.openLane} style={{
              '--start': `${40 + target * 5}%`,
              '--end': `${-5.13 + target * 27.565}%`,
              '--note': colors[target],
            } as React.CSSProperties} />
            {trackRibs.map((index) => {
              const travel = ((index + depth * trackRibs.length) % trackRibs.length) / trackRibs.length;
              const distance = travel * travel;
              return <div key={index} className={styles.rib} style={{
                top: `${45 + distance * 55}%`,
                width: `${20 + distance * 90.26}%`,
                opacity: travel * Math.min(1, (1 - travel) * 10),
              }} />;
            })}
            {Array.from({ length: 5 }, (_, line) => (
              <div key={line} className={styles.line} data-edge={line === 0 || line === 4} style={{
                '--start': `${40 + line * 5}%`,
                '--end': `${-5.13 + line * 27.565}%`,
              } as React.CSSProperties} />
            ))}
            <div className={styles.gate} style={{ top: `${45 + depth * depth * 39}%`, width: `${20 + depth * depth * 64}%`, '--depth': depth } as React.CSSProperties}>
              {lanes.map(({ id, name }, index) => (
                <div key={id} className={index === target ? styles.gap : styles.block} style={{ '--note': colors[index] } as React.CSSProperties}>
                  {index === target && name}
                </div>
              ))}
            </div>
            <div className={styles.marble} style={{
              left: `${18.5 + ballPosition * 21}%`,
              '--note': ballColor,
              '--roll': `${(preview ? 0.48 : view.gates + depth) * 720}deg`,
            } as React.CSSProperties}>
              <div className={styles.shadow} />
              <div className={styles.ball}><div className={styles.ballSeam} /></div>
            </div>
          </div>

          <div className={styles.readout}>
            <strong aria-live="polite" style={{ color: playing ? colors[target] : undefined }}>
              {playing ? `${mode === 'voice' ? 'Sing' : 'Choose'} ${lanes[target].name}` : phase === 'over' ? 'Run finished' : 'Ready when you are'}
            </strong>
            <span role="status">{playing ? view.feedback || (mode === 'voice' ? 'Hold the note through the gate.' : 'Press 1–4 or tap a key.') : phase === 'over' ? view.feedback : ''}</span>
          </div>

          <div className={styles.instrument}>
            <div className={styles.instrumentHeader}>
              <span>Sargam keyboard</span>
              <span>{canHearNotes ? 'Play a key to hear its note' : mode === 'voice' ? 'Voice pitch' : 'Keys 1–4'}</span>
            </div>
          <div className={styles.lanes} role="group" aria-label="Sargam keys">
            {lanes.map(({ id, name, bn }, index) => (
              <button key={id} className={styles.lane} type="button" data-active={playing ? active === index : previewNote === index}
                style={{ '--note': colors[index] } as React.CSSProperties}
                disabled={!canHearNotes && (phase !== 'running' || mode !== 'practice')}
                aria-label={canHearNotes ? `Hear ${name}` : `${name}, key ${index + 1}`}
                onClick={() => {
                  if (canHearNotes) playReferenceNote(index);
                  else run.current.lane = index;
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
