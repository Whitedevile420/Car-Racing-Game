import * as THREE from 'three';
import type { WeatherSpec } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createAsphaltTextures(maxAnisotropy: number, wetness: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const [cColor, ctx] = makeCanvas(w, h);
  const [cRough, rCtx] = makeCanvas(w, h);
  const [cBump, bCtx] = makeCanvas(w, h);

  // Base dark asphalt
  const baseTone = Math.round(46 - wetness * 18);
  ctx.fillStyle = `rgb(${baseTone},${baseTone + 2},${baseTone + 6})`;
  ctx.fillRect(0, 0, w, h);

  const roughBase = Math.round(215 - wetness * 135);
  rCtx.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
  rCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Fine mineral grain
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 16000; i++) {
    const x = Math.floor(rand() * w);
    const y = Math.floor(rand() * h);
    const delta = Math.floor((rand() - 0.5) * 32);
    const v = Math.max(12, Math.min(115, baseTone + delta));
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(x, y, 2, 2);

    const bv = Math.max(40, Math.min(220, 128 + delta * 2));
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  // Rubber racing lane grooves
  const gradL = ctx.createLinearGradient(w * 0.16, 0, w * 0.42, 0);
  gradL.addColorStop(0, 'rgba(0,0,0,0)');
  gradL.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  gradL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradL;
  ctx.fillRect(w * 0.16, 0, w * 0.26, h);

  const gradR = ctx.createLinearGradient(w * 0.58, 0, w * 0.84, 0);
  gradR.addColorStop(0, 'rgba(0,0,0,0)');
  gradR.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  gradR.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradR;
  ctx.fillRect(w * 0.58, 0, w * 0.26, h);

  // Subtle wet puddle patches in roughness map
  if (wetness > 0.25) {
    for (let i = 0; i < 16; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const rx = 24 + rand() * 72;
      const ry = 40 + rand() * 110;
      const pg = rCtx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
      pg.addColorStop(0, `rgba(22,22,22,${0.55 * wetness})`);
      pg.addColorStop(1, 'rgba(22,22,22,0)');
      rCtx.fillStyle = pg;
      rCtx.beginPath();
      rCtx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Crisp edge lines
  ctx.fillStyle = '#d8dee9';
  ctx.fillRect(14, 0, 10, h);
  ctx.fillRect(w - 24, 0, 10, h);

  // Dashed center line (amber on dusk/city look or crisp white)
  ctx.fillStyle = '#e5e7eb';
  for (let y = 0; y < h; y += 128) {
    ctx.fillRect(w * 0.5 - 4, y + 18, 8, 68);
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap, bumpMap };
}

export function createKerbTexture(theme: 'coast' | 'city' | 'alpine', maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  const colorA = theme === 'city' ? '#f59e0b' : '#dc2626';
  const colorB = theme === 'city' ? '#1e293b' : '#f1f5f9';
  const stripeH = 64;
  for (let y = 0; y < 256; y += stripeH) {
    ctx.fillStyle = (y / stripeH) % 2 === 0 ? colorA : colorB;
    ctx.fillRect(0, y, 128, stripeH);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(116, 0, 12, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTerrainTexture(theme: 'coast' | 'city' | 'alpine', maxAnisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  let base = '#47593c';
  let alt = '#5b6c46';
  if (theme === 'city') {
    base = '#1e242f';
    alt = '#28313f';
  } else if (theme === 'alpine') {
    base = '#cbd5e1';
    alt = '#a8b7c9';
  }
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  let s = 42;
  const r = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    ctx.fillStyle = r() > 0.5 ? alt : base;
    const x = r() * 512;
    const y = r() * 512;
    const sz = 2 + r() * 9;
    ctx.globalAlpha = 0.25 + r() * 0.25;
    ctx.fillRect(x, y, sz, sz);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createStartLineTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const rh = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(col * cw, r * rh, cw, rh);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(title: string, subtitle: string, bg: string, accent: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 192);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 180, 1024, 12);
  ctx.fillStyle = '#f8fafc';
  const titleFontSize = title.length > 18 ? 50 : title.length > 12 ? 62 : 76;
  ctx.font = `800 ${titleFontSize}px "Oxanium", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, 82, 940);
  ctx.fillStyle = accent;
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 512, 146, 940);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCityFacadeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 512);
  let seed = 918;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 12; y < 500; y += 22) {
    for (let x = 10; x < 246; x += 26) {
      const lit = rand();
      if (lit > 0.34) {
        ctx.fillStyle = lit > 0.85 ? '#f59e0b' : lit > 0.65 ? '#fde68a' : '#7dd3fc';
        ctx.globalAlpha = 0.35 + rand() * 0.55;
        ctx.fillRect(x, y, 16, 10);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.globalAlpha = 0.6;
        ctx.fillRect(x, y, 16, 10);
      }
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  g.addColorStop(0, 'rgba(0,0,0,0.82)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

export function createSkyGradientTexture(weather: WeatherSpec): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(16, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, weather.skyTop);
  g.addColorStop(0.58, weather.skyBottom);
  g.addColorStop(1, weather.fogColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
