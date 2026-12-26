import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { withDatabase } from '@/lib/mysql';
import Link from 'next/link';
import { getContent } from '@/lib/content';
import { daysWithStatus, type DayStatus, type DayWithStatus } from '@/lib/store';
import { SOUNDCHECK } from '@/lib/event';
import { bandLogo } from '@/lib/bands';
import { QrBlock } from '@/components/QrBlock';
import { LandingMotion } from '@/components/motion/LandingMotion';
import { IntroTear } from '@/components/motion/IntroTear';
import { Soundcheck } from '@/components/motion/Soundcheck';
import { Crate, type CrateCard } from '@/components/motion/Crate';
import { ModeChoice } from '@/components/ModeChoice';
import './landing.css';

export const dynamic = 'force-dynamic';

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

const STATUS_LABEL: Record<DayStatus, string> = { open: 'Open', upcoming: 'Upcoming', closed: 'Closed' };

const STEPS = [
  ['01', 'Tell us who you are', 'Your name, a contact number and your Grameenphone number.'],
  ['02', 'Verify by OTP', 'A 6-digit code goes to your GP number. It works for 5 minutes.'],
  ['03', 'Your pass prints itself', 'Your QR pass appears on screen, and a copy comes by SMS.'],
  ['04', 'Show your QR at the gate', 'No printing. One pass per GP number.'],
] as const;

const MARQUEE = ['Free for GP users', 'OTP verified entry', 'One night only', 'Digital merch', 'Sing every word'];

function renderHome() {
  // One concert day: a single registration window and a single line-up.
  const days = daysWithStatus();
  const { event, nights } = getContent();
  const day = days[0];
  const night = nights[0];
  const openDay = day?.status === 'open' ? day : undefined;
  const date = night?.date || day?.concertDate || '[DATE]';
  const cta = openDay ? 'Register now' : 'Get your pass';
  // Soundcheck previews are placeholders until real files are added to public/audio/soundcheck.
  const soundcheck = SOUNDCHECK.map((t) => ({ ...t, available: existsSync(join(/* turbopackIgnore: true */ process.cwd(), 'public', t.src)) }));

  // The crate: the headliner first (if one is set), then every other band in line-up order.
  const names = [...(night?.headliner ? [night.headliner] : []), ...(night?.bands ?? []).filter((b) => b !== night?.headliner)];
  const cards: CrateCard[] = names.map((name, i) => {
    const logo = bandLogo(name);
    return { name, headliner: i === 0 && !!night?.headliner, next: names[i + 1] ?? null, logo: logo ? { src: logo.logo, w: logo.w, h: logo.h, bg: logo.bg } : null };
  });

  return (
    <LandingMotion>
      <IntroTear venue={event.venue} />

      {/* HERO */}
      <section className="hero" data-m="hero" aria-labelledby="hero-title">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <ModeChoice />
            <p className="label">Side stage 01 — Free for GP customers</p>
            <h1 id="hero-title" className="display hero-h1">
              <span className="line"><span style={{ '--i': 0 } as React.CSSProperties}>Cholo,</span></span>
              <span className="line"><span style={{ '--i': 1, color: 'var(--gp)' } as React.CSSProperties}>Bangladesh.</span></span>
            </h1>
            <p className="bn hero-bn" lang="bn">এক রাত। এক গলা। পুরো দেশ।</p>
            <p className="hero-body">One night, one crowd. Register with your GP number, verify by OTP and your pass lands on your phone.</p>
            <div className="hero-cta">
              <Link className="btn btn-sun" href="/register" data-magnetic>{cta}</Link>
              <span className="hero-status">
                <span className={`pill pill-${day?.status ?? 'upcoming'}`}>{STATUS_LABEL[day?.status ?? 'upcoming']}</span>
                <span className="mono">{openDay ? `${openDay.left.toLocaleString('en-US')} passes left` : day?.status === 'closed' ? 'Registration closed' : `Opens ${day ? fmt(day.opensAt) : 'soon'}`}</span>
              </span>
            </div>
            <Soundcheck tracks={soundcheck} />
          </div>

          <div className="stubs" aria-hidden="true">
            {(['sun', 'gp', 'paper'] as const).map((tone, i) => (
              <div key={tone} className={`stub-drift stub-drift-${i}`} data-m="stub-drift">
                <div className="stub-tilt" data-m="stub-tilt">
                  <div className={`stub stub-${tone}`}>
                    <div className="stub-top">
                      <span className="mono">Admit one</span>
                      <span className="mono">Night 01</span>
                    </div>
                    <p className="display stub-name">Cholo<br />Bangladesh</p>
                    <p className="stub-meta">{date} · {event.venue}</p>
                    <div className="stub-tear" />
                    <div className="stub-foot">
                      <span><small className="mono">Gate</small><b className="display">{'ABC'[i]}</b></span>
                      <span className="mono">No. GPC-000{i + 1}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MARQUEE */}
      <div className="marquee" role="img" aria-label={MARQUEE.join(', ')}>
        <div className="marquee-track" data-m="marquee" aria-hidden="true">
          {[0, 1].map((copy) => (
            <span key={copy} className="marquee-set">
              {MARQUEE.map((t, i) => (
                <span key={t}>{t} <span className="star" style={{ color: i % 2 ? 'var(--sun)' : 'var(--gp)' }}>✦</span> </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* CHAPTER 01: THE PASS */}
      <section className="chapter ch-pass" id="how" data-m="pass" aria-labelledby="ch1-title">
        <div className="wrap ch-pass-grid">
          <div>
            <p className="label">Chapter 01 — The pass</p>
            <h2 id="ch1-title" className="display h-chapter">From your phone to the front row.</h2>
            <ol className="steps" data-m="steps">
              {STEPS.map(([n, t, s]) => (
                <li key={n} className="step">
                  <span className="mono step-n">{n}</span>
                  <span className="step-t">{t}</span>
                  <span className="step-s">{s}</span>
                </li>
              ))}
            </ol>
            <div className="hairline-progress" aria-hidden="true"><span data-m="pass-progress" /></div>
          </div>

          <figure className="pass-demo on-paper" aria-label="Example pass" data-m="pass-card">
            <div className="pass-demo-top">
              <span className="label">Admit one</span>
              <span className="label">Night 01 · {date}</span>
            </div>
            <p className="display pass-demo-name" data-m="pass-name" data-text="Ayesha Rahman">Ayesha Rahman</p>
            <p className="mono pass-demo-num" data-m="pass-num" data-text="+88 017•••••342">+88 017•••••342</p>
            <div className="pass-demo-tear" />
            <div className="pass-demo-body">
              <div data-m="qr"><QrBlock seed="GPC-0001" size={132} /></div>
              <span className="stamp" data-m="stamp">Verified</span>
            </div>
            <dl className="pass-demo-facts">
              <div><dt className="label">Gates</dt><dd>{event.gatesOpen}</dd></div>
              <div><dt className="label">Venue</dt><dd>{event.venue}</dd></div>
              <div><dt className="label">Pass</dt><dd className="mono">GPC-0001</dd></div>
            </dl>
          </figure>
        </div>
      </section>

      {/* CHAPTER 02: THE SET LIST */}
      <Crate cards={cards} date={date} status={day?.status ?? 'upcoming'} statusLabel={STATUS_LABEL[day?.status ?? 'upcoming']} />

      {/* CHAPTER 03: THE DOORS */}
      <section className="chapter ch-doors" id="doors" data-m="doors" aria-labelledby="ch3-title">
        <div className="wrap">
          <p className="label">Chapter 03 — The doors</p>
          <h2 id="ch3-title" className="display h-chapter">Doors close when the passes run out.</h2>
          <p className="ch-intro">Registration closes when the window ends or the passes run out, whichever comes first. One pass per GP number.</p>
          <ol className="doors">
            {days.map((d, i) => <DoorRow key={d.id} d={d} i={i} />)}
          </ol>
          <div className="faq">
            <p className="label">Good to know</p>
            <dl>
              {[
                ['Do I need a GP number?', 'Yes. Passes are for Grameenphone customers and the OTP goes to that number.'],
                ['Can I register more than once?', 'No. Each GP number gets one free pass for the concert.'],
                ['Lost my pass?', `Find the copy we sent by SMS, or open this site on the phone you registered with. Still stuck? Call ${event.hotline}.`],
              ].map(([q, a]) => (
                <div key={q}><dt>{q}</dt><dd>{a}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* CHAPTER 04: BACKSTAGE */}
      <section className="chapter ch-back" id="backstage" data-m="back" aria-labelledby="ch4-title">
        <div className="wrap back-head">
          <div>
            <p className="label">Chapter 04 — Backstage</p>
            <h2 id="ch4-title" className="display h-chapter">Before the lights go down.</h2>
          </div>
          <div className="hairline-progress back-progress" aria-hidden="true"><span data-m="back-progress" /></div>
        </div>
        <div className="back-viewport">
          <ul className="back-row" data-m="back-row">
            <li><Link href="/merch" className="back-card back-gp">
              <span className="label">Merch table</span>
              <span className="display back-title">Wallpapers, stickers, ringtones and AR frames.</span>
              <span className="back-go">Browse the drop <span aria-hidden="true">→</span></span>
            </Link></li>
            <li><Link href="/lyrics" className="back-card back-sun">
              <span className="label">Songbook</span>
              <span className="display back-title">Learn the words before the crowd does.</span>
              <span className="back-go">Open the songbook <span aria-hidden="true">→</span></span>
            </Link></li>
            <li><Link href="/game" className="back-card back-paper">
              <span className="label">Game · Finish the line</span>
              <span className="display back-title">Five lyrics, each missing its ending.</span>
              <span className="back-go">Play now <span aria-hidden="true">→</span></span>
            </Link></li>
            <li><div className="back-card back-soon">
              <span className="label">Set list predictor</span>
              <span className="display back-title">Guess the set before the band plays it.</span>
              <span className="back-go mono">Coming soon</span>
            </div></li>
          </ul>
        </div>
      </section>

      {/* ENCORE */}
      <section className="encore" aria-labelledby="encore-title">
        <div className="wrap" data-m="encore">
          <p className="label">Encore</p>
          <h2 id="encore-title" className="display encore-h">Your night is <span style={{ color: 'var(--sun)' }}>waiting.</span></h2>
          <Link className="btn btn-sun encore-btn" href="/register" data-magnetic>Get your pass</Link>
        </div>
      </section>
    </LandingMotion>
  );
}

function DoorRow({ d, i }: { d: DayWithStatus; i: number }) {
  const pct = d.status === 'upcoming' ? 0 : d.capacity ? d.taken / d.capacity : 0;
  const fill = d.status === 'closed' && d.left > 0 ? 1 : Math.max(pct, d.status === 'open' ? 0.03 : 0);
  const windowText = `${fmt(d.opensAt)} → ${fmt(d.closesAt)}`;
  return (
    <li className={`door door-${d.status}`} data-m="door">
      <span className="display door-day">Day {i + 1}</span>
      <div className="door-info">
        <p className="door-title">{d.label}{d.concertDate ? ` · ${d.concertDate}` : ''}</p>
        <p className="mono door-window">{windowText}</p>
      </div>
      <div className="door-meter">
        <span className="door-bar"><span data-m="door-bar" style={{ transform: `scaleX(${fill})` }} /></span>
        <p className="mono door-left">
          {d.status === 'upcoming' ? 'Not started' : d.left === 0 ? 'All passes claimed' : <><span data-m="count">{d.left.toLocaleString('en-US')}</span> passes left</>}
        </p>
      </div>
      <span className={`pill pill-${d.status}`}>{STATUS_LABEL[d.status]}</span>
      {d.status === 'open' ? <Link className="btn btn-sun door-cta" href="/register" data-magnetic>Register now</Link> : <span className="door-cta" />}
    </li>
  );
}

export default async function Home() {
  return withDatabase(renderHome);
}
