// Procedurally painted textures (no image downloads).
import * as THREE from 'three';

const cache = new Map();

function make(key, w, h, draw, repeat = [1, 1]) {
  const k = `${key}|${repeat.join(',')}`;
  if (cache.has(k)) return cache.get(k);
  let base = cache.get(key + '|base');
  if (!base) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    base = new THREE.CanvasTexture(c);
    base.colorSpace = THREE.SRGBColorSpace;
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.anisotropy = 4;
    cache.set(key + '|base', base);
  }
  const t = base.clone();
  t.needsUpdate = true;
  t.repeat.set(repeat[0], repeat[1]);
  cache.set(k, t);
  return t;
}

const shade = (hex, f) => {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, f);
  return '#' + c.getHexString();
};

export function patternTexture(kind, color, accent, repeat) {
  switch (kind) {
    case 'checker':
      return make(`checker${color}${accent}`, 128, 128, (g, w, h) => {
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        g.fillStyle = accent; g.globalAlpha = 0.55;
        g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2);
        g.globalAlpha = 0.25; g.fillStyle = '#ffffff';
        g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
      }, repeat);
    case 'stripes':
      return make(`stripes${color}${accent}`, 128, 128, (g, w, h) => {
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        g.fillStyle = accent; g.globalAlpha = 0.45;
        for (let i = -2; i < 4; i++) {
          g.beginPath();
          g.moveTo(i * 64, 0); g.lineTo(i * 64 + 32, 0); g.lineTo(i * 64 + 32 + h, h); g.lineTo(i * 64 + h, h);
          g.closePath(); g.fill();
        }
      }, repeat);
    case 'rings':
      return make(`rings${color}${accent}`, 512, 512, (g, w, h) => {
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        for (let r = 256; r > 0; r -= 48) {
          g.beginPath(); g.arc(256, 256, r, 0, Math.PI * 2);
          g.fillStyle = (r / 48) % 2 < 1 ? shade(color, -0.06) : color; g.fill();
        }
        g.strokeStyle = accent; g.globalAlpha = 0.6; g.lineWidth = 10;
        for (let a = 0; a < 8; a++) {
          const an = (a / 8) * Math.PI * 2;
          g.beginPath(); g.moveTo(256 + Math.cos(an) * 40, 256 + Math.sin(an) * 40); g.lineTo(256 + Math.cos(an) * 240, 256 + Math.sin(an) * 240); g.stroke();
        }
      }, repeat);
    default:
      return null;
  }
}

export function candyTexture(color) {
  return make(`candy${color}`, 128, 32, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = color;
    for (let i = -1; i < 5; i++) {
      g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 + 16 + h, h); g.lineTo(i * 32 + h, h); g.closePath(); g.fill();
    }
  }, [3, 1]);
}

export function bannerTexture(text, bg = '#ffffff', fg = '#ff3d8b') {
  return make(`banner${text}${bg}${fg}`, 1024, 192, (g, w, h) => {
    const sq = 24;
    for (let y = 0; y < h; y += sq) for (let x = 0; x < w; x += sq) {
      g.fillStyle = ((x + y) / sq) % 2 ? '#222' : '#fff';
      if (y < sq || y >= h - sq) g.fillRect(x, y, sq, sq);
    }
    g.fillStyle = bg; g.fillRect(0, sq, w, h - sq * 2);
    g.font = '120px "Lilita One", "Arial Black", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#2a1050'; g.strokeText(text, w / 2, h / 2 + 6);
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 6);
  });
}

export { shade };
