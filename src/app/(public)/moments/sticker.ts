// The year sticker on every moment: a tilted sun-yellow tag reading "CHOLO BANGLADESH / <year>".
// Drawn in the browser (with the site's fonts) onto photos, and sent as a PNG for videos, which FFmpeg burns in.

const INK = '#0e1116';
const SUN = '#ffd23f';

export async function stickerFontsReady() {
  await Promise.all([
    document.fonts.load('800 100px "Telenor Evolution"', '2025'),
    document.fonts.load('700 100px "Telenor Evolution"', 'CHOLO BANGLADESH'),
  ]).catch(() => {});
}

/** The sticker on a transparent canvas: the tag is `width` px wide, with a little room around it for the tilt and shadow. */
export function yearSticker(year: number, width: number) {
  const w = Math.round(width), h = Math.round(w * 0.44), pad = Math.round(w * 0.07);
  const c = document.createElement('canvas');
  c.width = w + pad * 2;
  c.height = h + pad * 2;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(-0.06);
  const r = h * 0.2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.roundRect(-w / 2 + w * 0.015, -h / 2 + w * 0.02, w, h, r);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, r);
  ctx.fillStyle = SUN;
  ctx.fill();
  ctx.lineWidth = Math.max(2, w * 0.022);
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 ${Math.round(h * 0.15)}px "Telenor Evolution", system-ui, sans-serif`;
  ctx.fillText('CHOLO BANGLADESH', 0, -h / 2 + h * 0.3, w * 0.86);
  ctx.font = `800 ${Math.round(h * 0.56)}px "Telenor Evolution", system-ui, sans-serif`;
  ctx.fillText(String(year), 0, h / 2 - h * 0.15, w * 0.86);
  return c;
}

/** Sticker size for a picture: about a third of its short side. */
export const stickerWidthFor = (w: number, h: number) => Math.round(Math.min(w, h) * 0.36);

/** Draws the sticker into the bottom-right corner of a picture already on ctx. */
export function stampYear(ctx: CanvasRenderingContext2D, w: number, h: number, year: number) {
  const s = yearSticker(year, stickerWidthFor(w, h));
  const margin = Math.round(Math.min(w, h) * 0.02);
  ctx.drawImage(s, w - s.width - margin, h - s.height - margin);
}
