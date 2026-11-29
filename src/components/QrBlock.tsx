// A visual stand-in for the real QR. In production, render the pass id
// with a QR library (e.g. `qrcode`) or an image from your NestJS backend.
export function QrBlock({ seed, size = 150 }: { seed: string; size?: number }) {
  const cells: boolean[] = [];
  let h = 0;
  for (let i = 0; i < 81; i++) {
    h = (h * 31 + seed.charCodeAt(i % seed.length) + i) >>> 0;
    cells.push(h % 3 !== 0);
  }
  return (
    <div role="img" aria-label={`Entry QR code for pass ${seed}`} style={{ width: size, height: size, background: 'var(--paper)', borderRadius: 12, padding: 12, display: 'grid', gridTemplateColumns: 'repeat(9, 1fr)', gap: 3 }}>
      {cells.map((on, i) => <span key={i} style={{ background: on ? 'var(--ink)' : 'transparent', borderRadius: 2 }} />)}
    </div>
  );
}
