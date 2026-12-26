// The roof sign: outlined neon lettering. Uses the official sign artwork (/brand/cholo-sign.svg) when the page says
// it exists; otherwise draws "চলো বাংলাদেশ" in Hind Siliguri as outlines only (white tube, pink-red glow edge), as
// in the photo. Never traces the official logo.
import * as THREE from 'three';

const W = 1024;
const H = 256;

export function NeonSign(text: string, svg: string | null) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const drawText = () => {
    const family = getComputedStyle(document.documentElement).getPropertyValue('--font-bn').trim() || 'sans-serif';
    ctx.clearRect(0, 0, W, H);
    let size = 190;
    ctx.font = `700 ${size}px ${family}`;
    while (size > 40 && ctx.measureText(text).width > W - 60) {
      size -= 6;
      ctx.font = `700 ${size}px ${family}`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    // Pink-red outer edge, then the white tube on top.
    ctx.strokeStyle = 'rgba(255, 70, 110, 0.9)';
    ctx.lineWidth = 13;
    ctx.strokeText(text, W / 2, H / 2 + 8);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeText(text, W / 2, H / 2 + 8);
    texture.needsUpdate = true;
  };

  const redraw = () => {
    if (!svg) return drawText();
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, W, H);
      const s = Math.min(W / img.width, H / img.height);
      ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
      texture.needsUpdate = true;
    };
    img.onerror = drawText;
    img.src = svg;
  };
  redraw();
  return { texture, redraw, aspect: W / H };
}
