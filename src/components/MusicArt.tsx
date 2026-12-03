// Built-in game illustrations (inline SVG, no image downloads). Used when no thumbnail is uploaded.
export function MusicArt({ variant, accent = 'var(--sun)' }: { variant: string; accent?: string }) {
  if (variant === 'finish-the-line') {
    return (
      <svg viewBox="0 0 320 160" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation">
        <rect width="320" height="160" fill="var(--indigo)" />
        {[40, 72, 104].map((y, i) => <rect key={y} x="28" y={y} width={[210, 170, 120][i]} height="14" rx="7" fill="var(--paper)" opacity={0.9 - i * 0.2} />)}
        <rect x="160" y="104" width="120" height="14" rx="7" fill="none" stroke={accent} strokeWidth="4" strokeDasharray="10 8" />
      </svg>
    );
  }
  if (variant === 'beat-tap') {
    return (
      <svg viewBox="0 0 320 160" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation">
        <rect width="320" height="160" fill="var(--sand)" />
        {[60, 130, 200, 270].map((x, i) => <circle key={x} cx={x} cy={80} r={i % 2 ? 22 : 30} fill="none" stroke="var(--ink)" strokeWidth="4" opacity={0.4 + i * 0.15} />)}
      </svg>
    );
  }
  // Guess the Song: a record with sound bars
  const bars = [18, 34, 52, 28, 60, 40, 22, 48, 30, 56, 36, 20];
  return (
    <svg viewBox="0 0 320 160" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation">
      <rect width="320" height="160" fill="var(--ink)" />
      <circle cx="92" cy="80" r="58" fill="#1C2029" stroke="var(--paper)" strokeWidth="3" />
      {[44, 34, 24].map((r) => <circle key={r} cx="92" cy="80" r={r} fill="none" stroke="#3A404A" strokeWidth="2" />)}
      <circle cx="92" cy="80" r="14" fill={accent} />
      <circle cx="92" cy="80" r="3" fill="var(--ink)" />
      {bars.map((h, i) => <rect key={i} x={176 + i * 11} y={80 - h / 2} width="6" height={h} rx="3" fill={i % 3 === 0 ? 'var(--gp)' : accent} />)}
    </svg>
  );
}
