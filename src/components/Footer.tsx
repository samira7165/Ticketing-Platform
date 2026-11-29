import { EVENT } from '@/lib/event';

export function Footer() {
  return (
    <footer style={{ background: 'var(--ink)', color: 'var(--muted-dark)' }}>
      <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, padding: '40px 32px', fontSize: 14 }}>
        <span>{EVENT.name} · Presented by Grameenphone</span>
        <span>Terms · Privacy · Help: {EVENT.hotline}</span>
      </div>
    </footer>
  );
}
