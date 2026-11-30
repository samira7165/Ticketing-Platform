// Splits a heading into words so CSS can fill them one by one off the parent's --p
// (pair with data-progress="read" and className "scrub-words" on the heading).
export function Words({ text }: { text: string }) {
  const words = text.split(' ');
  return (
    <>
      {words.map((w, i) => (
        <span key={i} className="w" style={{ '--wi': i / words.length } as React.CSSProperties}>
          {w}
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  );
}
