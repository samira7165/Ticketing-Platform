import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getMoment, publicMoment } from '@/lib/moments';
import { withDatabase } from '@/lib/mysql';
import s from '../moments.module.css';
import { ShareButtons } from '../ShareButtons';

// One moment, with its own address so it can be shared: social apps read the Open Graph tags for the preview.
type Props = { params: Promise<{ id: string }> };

const load = (id: string) => withDatabase(() => {
  const m = getMoment(id);
  return m?.status === 'approved' ? publicMoment(m) : null;
});

/** This site's address as the visitor reached it, for absolute preview-image URLs. */
async function origin() {
  const h = await headers();
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000').split(',')[0].trim();
  const proto = (h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')).split(',')[0].trim();
  return `${proto}://${host}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const m = await load((await params).id);
  if (!m) return { title: 'Moment not found — Cholo Bangladesh' };
  const base = await origin();
  const title = `${m.name}’s ${m.year} moment — Cholo Bangladesh`;
  const description = m.caption || `A moment from Cholo Bangladesh ${m.year}. Share yours!`;
  const image = `${base}${m.kind === 'photo' ? m.mediaUrl : m.thumbUrl}`;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website', url: `${base}/moments/${m.id}`, images: [image], ...(m.kind === 'video' ? { videos: [`${base}${m.mediaUrl}`] } : {}) },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

export default async function MomentPage({ params }: Props) {
  const m = await load((await params).id);
  if (!m) notFound();
  return (
    <section className="wrap" style={{ paddingTop: 56, paddingBottom: 96 }}>
      <div className={s.single}>
        <div className={s.singleMedia}>
          {m.kind === 'video'
            ? <video src={m.mediaUrl} poster={m.thumbUrl} controls playsInline preload="metadata" />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={m.mediaUrl} alt={m.caption || `${m.name}'s moment from ${m.year}`} />}
        </div>
        <div className={s.singleText}>
          <p className="eyebrow" style={{ color: 'var(--muted-light)' }}>Cholo Bangladesh {m.year}</p>
          <h1 className="display" style={{ fontSize: 'clamp(32px, 4.5vw, 56px)', marginTop: 8 }}>{m.caption || `${m.name}’s moment`}</h1>
          <p className={s.muted} style={{ fontSize: 16 }}>Shared by {m.name}</p>
          <ShareButtons id={m.id} kind={m.kind} year={m.year} mediaUrl={m.mediaUrl} />
          <Link className="btn btn-ghost" href="/moments" style={{ justifySelf: 'start' }}>See all moments and share yours</Link>
        </div>
      </div>
    </section>
  );
}
