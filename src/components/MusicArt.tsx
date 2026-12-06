// Built-in game illustrations (inline SVG, no image downloads). Used when no thumbnail is uploaded.
export function MusicArt({ variant, accent = 'var(--sun)' }: { variant: string; accent?: string }) {
  if (variant === 'sa-re-ga-run') {
    return (
      <svg viewBox="0 0 320 160" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation">
        <rect width="320" height="160" fill="#0b2220" />
        <circle cx="160" cy="63" r="52" fill="#193e37" />
        <path d="M124 63H196L298 160H22Z" fill="#24544a" />
        {[0, 1, 2, 3, 4].map((lane) => (
          <line key={lane} x1={124 + 18 * lane} y1="63" x2={22 + 69 * lane} y2="160" stroke="#89c5aa" strokeOpacity=".55" />
        ))}
        {[93, 126, 159].map((x) => <rect key={x} x={x} y="87" width="27" height="17" rx="3" fill="#ef8c70" />)}
        <circle cx="184" cy="130" r="13" fill={accent} />
        <circle cx="180" cy="126" r="4" fill="#fffbd9" />
      </svg>
    );
  }
  if (variant === 'finish-the-line') {
    return (
      <svg viewBox="0 0 320 160" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation">
        <rect width="320" height="160" fill="var(--indigo)" />
        {[40, 72, 104].map((y, i) => <rect key={y} x="28" y={y} width={[210, 170, 120][i]} height="14" rx="7" fill="var(--paper)" opacity={0.9 - i * 0.2} />)}
        <rect x="160" y="104" width="120" height="14" rx="7" fill="none" stroke={accent} strokeWidth="4" strokeDasharray="10 8" />
      </svg>
    );
  }
  if (variant === 'sing-the-note') {
    // A ball rising through the gap in a wall, over the sargam ladder.
    return (
      <svg viewBox="0 0 320 160" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation">
        <rect width="320" height="160" fill="var(--night)" />
        {[28, 52, 76, 100, 124].map((y) => <line key={y} x1="0" x2="320" y1={y} y2={y} stroke="var(--paper)" strokeOpacity=".12" />)}
        <rect x="196" y="-10" width="40" height="66" rx="8" fill="var(--sand)" />
        <rect x="196" y="96" width="40" height="80" rx="8" fill="var(--sand)" />
        <text x="216" y="44" textAnchor="middle" fontFamily="var(--display)" fontWeight="800" fontSize="16" fill="var(--ink)">Ga</text>
        {[0, 1, 2, 3].map((i) => <circle key={i} cx={70 + i * 22} cy={120 - i * 12} r={6 + i * 2} fill={accent} opacity={0.2 + i * 0.2} />)}
        <circle cx="150" cy="76" r="15" fill={accent} stroke="var(--ink)" strokeWidth="2" />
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
