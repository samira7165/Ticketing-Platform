import { withDatabase } from '@/lib/mysql';
import { getContent } from '@/lib/content';

function renderFooter() {
  const EVENT = getContent().event;
  return (
    <footer className="site-footer">
      <div className="wrap site-footer-inner">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
          <span className="logo-gp" aria-hidden="true">GP</span>
          <span><strong style={{ color: 'var(--paper)', fontWeight: 600 }}>{EVENT.name}</strong> · Presented by Grameenphone</span>
        </span>
        <span className="mono" style={{ fontSize: 13 }}>Terms · Privacy · Help: {EVENT.hotline}</span>
      </div>
    </footer>
  );
}

export async function Footer() {
  return withDatabase(renderFooter);
}
