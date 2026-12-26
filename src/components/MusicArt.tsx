// Built-in game illustrations (inline SVG, no image downloads). Used when no thumbnail is uploaded.
export function MusicArt({ variant, accent = 'var(--sun)' }: { variant: string; accent?: string }) {
  if (variant === 'sa-re-ga-run') {
    return (
      <svg viewBox="0 0 320 160" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation">
        <rect width="320" height="160" fill="#0a1819" />
        {[43, 70, 95, 120].map((y) => (
          <line key={y} x1="0" y1={y} x2="320" y2={y} stroke="#89c5aa" strokeOpacity=".4" strokeDasharray="4 5" />
        ))}
        {['Sa', 'Re', 'Ga'].map((note, index) => {
          const x = 98 + 76 * index;
          const edge = 103 - 25 * index;
          const color = [accent, '#72efd2', '#9ad0ff'][index];
          return (
            <g key={note}>
              <rect x={x} y="0" width="38" height={edge} fill="#7b5545" />
              <rect x={x} y={edge + 34} width="38" height={160 - edge - 34} fill="#7b5545" />
              <path d={`M${x} ${edge}h38m-38 34h38`} stroke={color} strokeWidth="2" />
              <text x={x + 19} y={edge - 7} fill={color} fontFamily="var(--display)" fontWeight="800" fontSize="16" textAnchor="middle">{note}</text>
            </g>
          );
        })}
        <path d="M15 120H53" stroke={accent} strokeOpacity=".55" strokeWidth="2" strokeDasharray="3 5" />
        <circle cx="59" cy="120" r="10" fill={accent} />
        <circle cx="56" cy="117" r="3" fill="#fffbd9" />
      </svg>
    );
  }
  if (variant === 'finish-the-line') {
    return (
      <svg viewBox="0 0 320 160" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="presentation">
        <rect width="320" height="160" fill="var(--gp)" />
        {[40, 72, 104].map((y, i) => <rect key={y} x="28" y={y} width={[210, 170, 120][i]} height="14" rx="7" fill="var(--ink)" opacity={0.9 - i * 0.2} />)}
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
      <circle cx="92" cy="80" r="58" fill="var(--stage-2)" stroke="var(--paper)" strokeWidth="3" />
      {[44, 34, 24].map((r) => <circle key={r} cx="92" cy="80" r={r} fill="none" stroke="var(--line-2)" strokeWidth="2" />)}
      <circle cx="92" cy="80" r="14" fill={accent} />
      <circle cx="92" cy="80" r="3" fill="var(--ink)" />
      {bars.map((h, i) => <rect key={i} x={176 + i * 11} y={80 - h / 2} width="6" height={h} rx="3" fill={i % 3 === 0 ? 'var(--gp)' : accent} />)}
    </svg>
  );
}
