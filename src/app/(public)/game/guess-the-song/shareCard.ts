// Branded result card (1080×1350 PNG) drawn on a canvas in the browser, in the site's colours and fonts.
// Shares the image where the Web Share API supports files; otherwise downloads it and copies the text.
import type { Result } from './GuessTheSong';

const INK = '#0e1116', PAPER = '#f6f3ec', SUN = '#ffd23f', GP = '#19aaf8', GO = '#3ddc84';

export async function shareResultCard(r: Result, name: string, title: string): Promise<string> {
  const url = `${location.origin}/game/guess-the-song`;
  const text = `I scored ${r.score} in ${title} at Cholo Bangladesh: ${r.correct}/${r.questions} songs, ${Math.round(r.accuracy)}% accuracy. Think you know your music?`;
  const blob = await drawCard(r, name, title);
  const file = blob ? new File([blob], 'cholo-guess-the-song.png', { type: 'image/png' }) : null;

  try {
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title, text: `${text} ${url}` });
      return 'Shared. Thanks for spreading the word!';
    }
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return 'Shared. Thanks for spreading the word!';
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return '';
  }
  if (blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cholo-guess-the-song.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'Your result card was downloaded and the text copied. Post it anywhere!';
  } catch {
    return 'Your result card was downloaded.';
  }
}

async function drawCard(r: Result, name: string, title: string): Promise<Blob | null> {
  try { await document.fonts.ready; } catch {}
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const x = c.getContext('2d');
  if (!x) return null;
  const display = '"Telenor Evolution", system-ui, sans-serif';
  const body = '"Telenor Evolution", system-ui, sans-serif';

  x.fillStyle = INK;
  x.fillRect(0, 0, 1080, 1350);
  // sound bars across the top
  const bars = [40, 90, 150, 70, 180, 110, 60, 140, 95, 170, 75, 130, 55, 160, 100, 45];
  bars.forEach((h, i) => {
    x.fillStyle = i % 3 === 0 ? GP : SUN;
    x.globalAlpha = 0.9;
    roundRect(x, 80 + i * 58, 230 - h, 30, h, 15);
  });
  x.globalAlpha = 1;

  // logo
  x.fillStyle = GP;
  x.beginPath(); x.arc(118, 330, 38, 0, Math.PI * 2); x.fill();
  x.fillStyle = INK; x.font = `800 30px ${display}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('GP', 118, 332);
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  x.fillStyle = PAPER; x.font = `800 40px ${display}`;
  x.fillText('Cholo Bangladesh', 176, 345);

  x.fillStyle = SUN; x.font = `700 34px ${body}`;
  x.fillText(title.toUpperCase(), 80, 470);
  x.fillStyle = PAPER; x.font = `800 72px ${display}`;
  x.fillText(r.newBest ? 'New personal best!' : `${name || 'I'} scored`, 80, 560);

  x.fillStyle = SUN; x.font = `800 300px ${display}`;
  x.fillText(r.score.toLocaleString(), 64, 860);
  x.fillStyle = '#c9ced6'; x.font = `600 40px ${body}`;
  x.fillText(`out of ${r.maxScore.toLocaleString()} points`, 80, 930);

  const stats: [string, string][] = [
    ['Songs right', `${r.correct}/${r.questions}`],
    ['Accuracy', `${Math.round(r.accuracy)}%`],
    ['Avg answer', r.avgResponseMs ? `${(r.avgResponseMs / 1000).toFixed(1)}s` : '—'],
  ];
  stats.forEach(([k, v], i) => {
    const bx = 80 + i * 316;
    x.fillStyle = '#1c2029'; roundRect(x, bx, 1000, 292, 170, 28);
    x.fillStyle = '#c9ced6'; x.font = `600 30px ${body}`; x.fillText(k, bx + 28, 1054);
    x.fillStyle = i === 0 ? GO : PAPER; x.font = `800 72px ${display}`; x.fillText(v, bx + 28, 1136);
  });

  x.fillStyle = PAPER; x.font = `700 36px ${body}`;
  x.fillText('Think you know your music? Play at Cholo Bangladesh', 80, 1260);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}

function roundRect(x: CanvasRenderingContext2D, left: number, top: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(left + r, top);
  x.arcTo(left + w, top, left + w, top + h, r);
  x.arcTo(left + w, top + h, left, top + h, r);
  x.arcTo(left, top + h, left, top, r);
  x.arcTo(left, top, left + w, top, r);
  x.closePath();
  x.fill();
}
