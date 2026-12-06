import { withDatabase } from '@/lib/mysql';
import Link from 'next/link';
import { getContent, type EventInfo } from '@/lib/content';
import { daysWithStatus, type DayWithStatus } from '@/lib/store';
import { Words } from '@/components/Words';
import { DeltaField } from '@/components/DeltaField';
import { PassArt } from '@/components/PassArt';

export const dynamic = 'force-dynamic';

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const statusStyle = {
  open: { bg: 'var(--ink)', fg: 'var(--paper)', track: '#2A2F38', bar: 'var(--go)', label: 'Open' },
  upcoming: { bg: '#fff', fg: 'var(--ink)', track: 'var(--sand)', bar: '#B8B2A4', label: 'Upcoming' },
  closed: { bg: 'var(--sand)', fg: 'var(--muted)', track: '#CFC9BB', bar: '#6A707A', label: 'Closed' },
} as const;

function renderHome() {
  const days = daysWithStatus();
  const { event, nights } = getContent();
  const openDay = days.find((d) => d.status === 'open');

  return (
    <>
      {/* HERO */}
      <section className="hero" data-progress="exit" data-spot style={{ background: 'var(--ink)', color: 'var(--paper)' }}>
        <DeltaField className="hero-delta" />
        <div className="hero-spot" aria-hidden="true" />
        <p className="hero-word" aria-hidden="true">চলো</p>
        <div className="wrap" style={{ paddingTop: 72, paddingBottom: 96, display: 'flex', flexWrap: 'wrap', gap: 56, alignItems: 'center' }}>
          <div className="hero-copy" style={{ flex: '999 1 520px', minWidth: 0 }}>
            <p className="eyebrow" style={{ color: 'var(--sun)', display: 'inline-flex', gap: 10, alignItems: 'center', marginBottom: 20 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: openDay ? 'var(--go)' : '#6A707A' }} />
              {openDay ? `${openDay.label} registration is open` : 'Registration opens soon'}
            </p>
            <h1 className="display" style={{ fontSize: 'clamp(52px, 8vw, 112px)', lineHeight: 0.92, letterSpacing: '-0.04em' }}>
              <span className="hero-line"><span style={{ '--d': 0 } as React.CSSProperties}>Cholo,</span></span>
              <span className="hero-line"><span style={{ '--d': 1, color: 'var(--gp)' } as React.CSSProperties}>Bangladesh.</span></span>
              <span className="hero-line"><span style={{ '--d': 2 } as React.CSSProperties}>Let&apos;s get loud.</span></span>
            </h1>
            <p className="bn" style={{ margin: '28px 0 0', fontSize: 22, fontWeight: 500, color: 'var(--muted-dark)' }}>চলো একসাথে গাই সারা দেশের সবচেয়ে বড় কনসার্ট</p>
            <p style={{ margin: '14px 0 0', fontSize: 18, lineHeight: 1.55, maxWidth: 540, color: 'var(--muted-dark)' }}>
              Free passes for Grameenphone customers. Register with your GP number, verify by OTP, and your digital ticket lands on your phone.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 36 }}>
              <Link className="btn btn-sun" href={openDay ? `/register?day=${openDay.id}` : '/register'} style={{ minHeight: 56, fontSize: 17 }}>
                {openDay ? `Register for ${openDay.label}` : 'Get your pass'}
              </Link>
              <Link className="btn btn-ghost-light" href="#days" style={{ minHeight: 56, fontSize: 17 }}>See all days</Link>
            </div>
          </div>
          <div className="hero-ticket" style={{ flex: '1 1 340px', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
            <div className="ticket-in" style={{ width: 380, maxWidth: '100%' }}>
              <div data-tilt="8">
                <HeroTicket event={event} date={nights[0]?.date ?? ''} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* On phones a second, blue tape runs the other way and crosses the yellow one */}
      <div className="tapes" aria-hidden="true">
        <div className="marquee tape-b">
          <div className="marquee-track" data-marquee="rev">
            {Array.from({ length: 4 }).map((_, i) => (
              <span key={i}>চলো ✦ Cholo ✦ চলো ✦ Let&apos;s get loud ✦&nbsp;</span>
            ))}
          </div>
        </div>
        <div className="marquee tape-a">
          <div className="marquee-track" data-marquee>
            {Array.from({ length: 4 }).map((_, i) => (
              <span key={i}>Free for GP users ✦ OTP verified entry ✦ 3 nights ✦ Digital merch ✦ Sing every word ✦&nbsp;</span>
            ))}
          </div>
        </div>
      </div>

      {/* LINEUP */}
      <section id="lineup" className="wrap" style={{ paddingTop: 96, paddingBottom: 40 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'end', gap: 16, marginBottom: 36 }}>
          <h2 className="display rv scrub-words" data-progress="read" style={{ fontSize: 'clamp(40px, 5vw, 56px)' }}><Words text="Who's on stage" /></h2>
          <p className="rv" style={{ margin: 0, color: 'var(--muted-2)', '--d': 1 } as React.CSSProperties}>Line-up by night. Final order may change.</p>
        </div>
        <div className="grid-auto rail" data-rail>
          {nights.map((n, i) => (
            <article key={n.id} className="card rv" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 14, '--d': i + 1 } as React.CSSProperties}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="display" style={{ fontSize: 22 }}>Night {n.id}</span>
                <span style={{ fontSize: 14, color: 'var(--muted-2)' }}>{n.date}</span>
              </div>
              <p className="display" style={{ fontSize: 34, lineHeight: 1.05 }}>{n.headliner || 'To be announced'}</p>
              {n.bands.length > 0 && <p style={{ margin: 0, lineHeight: 1.5, color: 'var(--muted)' }}>{n.bands.join(' · ')}</p>}
            </article>
          ))}
        </div>
      </section>

      {/* DAY-WISE REGISTRATION */}
      <section id="days" className="wrap" style={{ paddingTop: 72, paddingBottom: 72 }}>
        <h2 className="display rv scrub-words" data-progress="read" style={{ fontSize: 'clamp(40px, 5vw, 56px)' }}><Words text="Registration, day by day" /></h2>
        <p className="rv" style={{ '--d': 1, margin: '14px 0 36px', fontSize: 18, color: 'var(--muted)', maxWidth: 680, lineHeight: 1.5 } as React.CSSProperties}>
          Each night opens its own registration window and closes when the window ends or the passes run out. One pass per GP number per night.
        </p>
        <div className="day-stack" data-stack style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {days.map((d, i) => <DayRow key={d.id} d={d} i={i} />)}
        </div>
      </section>

      {/* HOW IT WORKS: pinned on desktop, the ticket path draws through the three steps */}
      <section className="how" data-progress="pin" aria-labelledby="how-title">
        <div className="how-stage">
          <div className="wrap">
            <h2 id="how-title" className="display rv scrub-words" data-progress="read" style={{ fontSize: 'clamp(40px, 5vw, 56px)', marginBottom: 48 }}><Words text="From your phone to the gate" /></h2>
            <div style={{ position: 'relative' }}>
              <span className="how-track" aria-hidden="true" />
              <ol className="how-steps" data-progress="through" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {[
                  ['01', 'Tell us who you are', 'Name, contact number and your Grameenphone number.'],
                  ['02', 'Verify by OTP', 'A 6-digit code goes to your GP number. Valid for 5 minutes.'],
                  ['03', 'Show your QR at the gate', 'Your pass lives on this site and comes by SMS. No printing.'],
                ].map(([n, t, s], i) => (
                  <li key={n} className="how-step" style={{ '--at': i * 0.5 - 0.12, '--i': i } as React.CSSProperties}>
                    <span className="how-num" data-n={n} aria-hidden="true"><span>{n}</span></span>
                    <div className="how-txt">
                      <p style={{ margin: 0, fontWeight: 700, fontSize: 22 }}>{t}</p>
                      <p style={{ margin: '8px 0 0', color: 'var(--muted-dark)', lineHeight: 1.5, maxWidth: 320 }}>{s}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="how-done" data-stamp>
              <span className="how-stamp">You&apos;re in</span>
              <p style={{ margin: 0, fontWeight: 600, fontSize: 18, flex: '1 1 260px' }}>That&apos;s it. Three steps, about a minute, and the pass is yours.</p>
              <Link className="btn btn-sun" href={openDay ? `/register?day=${openDay.id}` : '/register'}>{openDay ? `Register for ${openDay.label}` : 'Get your pass'}</Link>
            </div>
          </div>
        </div>
      </section>

      {/* TEASERS */}
      <section className="wrap teasers" style={{ paddingTop: 96, paddingBottom: 96 }}>
        <Teaser i={0} href="/merch" bg="var(--gp)" fg="var(--ink)" eyebrowColor="var(--ink)" eyebrow="Digital merch" title="Wallpapers, stickers, ringtones and AR frames." cta="Browse the drop →" />
        <Teaser i={1} href="/lyrics" bg="var(--indigo)" fg="var(--paper)" eyebrowColor="var(--sun)" eyebrow="Lyrics" title="Learn the words before the crowd does." cta="Open the songbook →" />
        <Teaser i={2} href="/game" bg="var(--ink)" fg="var(--paper)" eyebrowColor="var(--go)" eyebrow="Music games" title="Guess the song. Finish the line. Top the board." cta="Play now →" />
        <Teaser i={3} href="/requests" bg="var(--sun)" fg="var(--ink)" eyebrowColor="var(--ink)" eyebrow="Song requests" title="Tell the bands what you want to hear." cta="Request a song →" />
      </section>

      {/* FAQ */}
      <section className="wrap" style={{ paddingBottom: 96 }}>
        <h2 className="display rv scrub-words" data-progress="read" style={{ fontSize: 40, marginBottom: 24 }}><Words text="Good to know" /></h2>
        <div className="grid-auto" style={{ gap: 16 }}>
          {[
            ['Do I need a GP number?', 'Yes. Passes are for Grameenphone customers and the OTP goes to that number.'],
            ['Can I register for all nights?', "Yes, one pass per night, while each night's window is open."],
            ['Lost my pass?', 'Register again with the same GP number for that night and we will show your existing pass.'],
          ].map(([q, a], i) => (
            <div key={q} className="rv faq-item" data-progress="read" style={{ '--d': i, '--side': i % 2 ? 1 : -1, borderTop: '2px solid var(--ink)', paddingTop: 16 } as React.CSSProperties}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: 17 }}>{q}</p>
              <p style={{ margin: '8px 0 0', color: 'var(--muted)', lineHeight: 1.5 }}>{a}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function DayRow({ d, i }: { d: DayWithStatus; i: number }) {
  const s = statusStyle[d.status];
  const pct = d.status === 'upcoming' ? 0 : Math.round((d.taken / d.capacity) * 100);
  const windowText =
    d.status === 'open' ? `Closes ${fmt(d.closesAt)}` : d.status === 'upcoming' ? `Opens ${fmt(d.opensAt)}` : `Closed ${fmt(d.closesAt)}`;
  const leftText = d.status === 'upcoming' ? 'Not started' : d.left === 0 ? 'All passes claimed' : `${d.left.toLocaleString()} passes left`;
  return (
    <div className="rv day-card" style={{ '--d': i + 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 20, background: s.bg, color: s.fg, borderRadius: 20, padding: '24px 28px', border: d.status === 'upcoming' ? '2px solid var(--ink)' : '2px solid transparent' } as React.CSSProperties}>
      <span className="display" style={{ fontSize: 40, minWidth: 120 }}>{d.label}</span>
      <div style={{ flex: '1 1 240px', minWidth: 0 }}>
        <p style={{ margin: 0, fontWeight: 700, fontSize: 18 }}>
          {d.status === 'open' ? 'Registration open' : d.status === 'upcoming' ? 'Opens soon' : 'Registration closed'} · Concert {d.concertDate}
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 15, opacity: 0.85 }}>{windowText}</p>
      </div>
      <div style={{ flex: '0 1 220px', minWidth: 160 }}>
        <div style={{ height: 10, borderRadius: 999, background: s.track, overflow: 'hidden' }}>
          <div className="bar-fill" style={{ '--fill': (d.status === 'closed' && d.left > 0 ? 100 : Math.max(pct, d.status === 'open' ? 3 : 0)) / 100, background: s.bar } as React.CSSProperties} />
        </div>
        <p style={{ margin: '6px 0 0', fontSize: 13, opacity: 0.85 }}>{leftText}</p>
      </div>
      <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', padding: '8px 12px', borderRadius: 999, border: `2px solid ${s.fg}` }}>{s.label}</span>
      {d.status === 'open' && <Link className="btn btn-sun" href={`/register?day=${d.id}`}>Register now</Link>}
    </div>
  );
}

function Teaser(p: { i: number; href: string; bg: string; fg: string; eyebrow: string; eyebrowColor: string; title: string; cta: string }) {
  return (
    <Link href={p.href} className="teaser rv-wipe" style={{ '--d': p.i, minWidth: 0, textDecoration: 'none', color: p.fg, background: p.bg, borderRadius: 24, padding: 36, display: 'flex', flexDirection: 'column', gap: 16, minHeight: 300 } as React.CSSProperties}>
      <span className="eyebrow" style={{ color: p.eyebrowColor }}>{p.eyebrow}</span>
      <span className="display teaser-title">{p.title}</span>
      <span className="teaser-cta" style={{ marginTop: 'auto', fontWeight: 700, fontSize: 17 }}>{p.cta}</span>
    </Link>
  );
}

function HeroTicket({ event: EVENT, date }: { event: EventInfo; date: string }) {
  const label = { margin: 0, fontSize: 11, color: '#5A606A', textTransform: 'uppercase' as const, letterSpacing: '0.08em' };
  return (
    <div style={{ width: '100%', transform: 'rotate(-4deg)', color: 'var(--ink)', position: 'relative' }}>
      <div className="ticket-body" style={{ padding: '28px 28px 22px', background: 'var(--paper)', borderRadius: '20px 20px 0 0' }}>
        <div style={{ margin: '-28px -28px 22px' }}><PassArt id="GPC-0001" night={1} height={84} radius="20px 20px 0 0" /></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Admit one · Day 1</span>
          <span style={{ background: 'var(--gp)', fontSize: 12, fontWeight: 700, padding: '6px 10px', borderRadius: 999 }}>GP verified</span>
        </div>
        <p className="display" style={{ margin: '22px 0 4px', fontSize: 40 }}>Cholo<br />Bangladesh</p>
        <p style={{ margin: '16px 0 0', fontSize: 15, color: 'var(--muted-2)' }}>{EVENT.venue}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 18 }}>
          <div><p style={label}>Date</p><p style={{ margin: '4px 0 0', fontWeight: 700 }}>{date}</p></div>
          <div><p style={label}>Gates</p><p style={{ margin: '4px 0 0', fontWeight: 700 }}>{EVENT.gatesOpen}</p></div>
          <div><p style={label}>Zone</p><p style={{ margin: '4px 0 0', fontWeight: 700 }}>Fan pit</p></div>
        </div>
      </div>
      {/* The stub tears off along the perforation as the hero scrolls away (globals.css: .ticket-stub) */}
      <div className="ticket-stub" style={{ background: 'var(--paper)', borderRadius: '0 0 20px 20px', position: 'relative' }}>
        <div style={{ position: 'relative', borderTop: '2px dashed #B8B2A4', margin: '0 20px' }}>
          <span style={{ position: 'absolute', left: -34, top: -15, width: 28, height: 28, borderRadius: '50%', background: 'var(--ink)' }} />
          <span style={{ position: 'absolute', right: -34, top: -15, width: 28, height: 28, borderRadius: '50%', background: 'var(--ink)' }} />
        </div>
        <div style={{ padding: '20px 28px 26px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div aria-hidden="true" style={{ display: 'flex', gap: 3, height: 44 }}>
            {[3, 6, 2, 4, 2, 7, 3, 2, 5, 2, 4, 6].map((w, i) => <span key={i} style={{ width: w, background: 'var(--ink)' }} />)}
          </div>
          <span className="display" style={{ fontSize: 14, fontWeight: 700 }}>#GPC-0001</span>
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  return withDatabase(renderHome);
}
