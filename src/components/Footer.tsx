import { withDatabase } from '@/lib/mysql';
import { getContent } from '@/lib/content';

function renderFooter() {
  const EVENT = getContent().event;
  return (
    <footer style={{ background: 'var(--ink)', color: 'var(--muted-dark)' }}>
      {/* The close: the hero's outlined চলো comes back and fills with sun as the page ends */}
      <div className="outro" data-progress="read">
        <p className="outro-line">See you at the gate.</p>
        <div className="outro-word bn" aria-hidden="true">
          <span className="outro-stroke">চলো</span>
          <span className="outro-fill">চলো</span>
        </div>
      </div>
      <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, padding: '40px 32px', fontSize: 14 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/cholo-bangladesh-480.webp" width={480} height={263} alt="Cholo Bangladesh" style={{ height: 56, width: 'auto' }} />
          Presented by Grameenphone
        </span>
        <span>Terms · Privacy · Help: {EVENT.hotline}</span>
      </div>
    </footer>
  );
}

export async function Footer() {
  return withDatabase(renderFooter);
}
