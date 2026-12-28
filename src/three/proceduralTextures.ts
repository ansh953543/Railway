import * as THREE from 'three';
import { CoachStyle, LocomotiveModel } from '../types/railway';

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function setupTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, anisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createBallastTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#4e4841';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, size, size);

  // Subtle rust / grease center strip between rails
  const gCenter = ctx.createLinearGradient(0, 0, size, 0);
  gCenter.addColorStop(0, 'rgba(30,26,22,0.0)');
  gCenter.addColorStop(0.28, 'rgba(72,46,32,0.28)');
  gCenter.addColorStop(0.5, 'rgba(26,22,19,0.42)');
  gCenter.addColorStop(0.72, 'rgba(72,46,32,0.28)');
  gCenter.addColorStop(1, 'rgba(30,26,22,0.0)');

  // Angular crushed granite stones (multi-scale)
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.2 + Math.random() * 4.2;
    const base = 54 + Math.floor(Math.random() * 68);
    const warm = Math.floor(Math.random() * 14) - 4;
    ctx.fillStyle = `rgb(${base + warm + 4},${base + warm},${base - 4})`;
    ctx.fillRect(x, y, r, r * (0.7 + Math.random() * 0.5));

    const bv = 70 + Math.floor(Math.random() * 160);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, r, r * 0.85);
  }

  ctx.fillStyle = gCenter;
  ctx.fillRect(0, 0, size, size);

  return {
    map: setupTexture(c, anisotropy, 1, 220, true),
    bumpMap: setupTexture(b, anisotropy, 1, 220, false),
  };
}

export function createGrassTerrainTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const random = createSeededRandom(72193);

  // Natural North Indian field colours. Avoid the hard 6x6 checkerboard that
  // made the old terrain look like a tiled procedural demo.
  ctx.fillStyle = '#747957';
  ctx.fillRect(0, 0, size, size);
  const palette = ['#69764a', '#7b784e', '#897e58', '#5e6a43', '#92835b', '#58633d', '#756b4b', '#81805a'];

  for (let field = 0; field < 22; field += 1) {
    const cx = random() * size;
    const cy = random() * size;
    const rx = 34 + random() * 78;
    const ry = 28 + random() * 74;
    const points = 9 + Math.floor(random() * 5);
    const phase = random() * Math.PI * 2;
    ctx.beginPath();
    for (let p = 0; p < points; p += 1) {
      const angle = phase + (p / points) * Math.PI * 2;
      const irregular = 0.78 + random() * 0.42;
      const x = cx + Math.cos(angle) * rx * irregular;
      const y = cy + Math.sin(angle) * ry * irregular;
      if (p === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = palette[Math.floor(random() * palette.length)];
    ctx.globalAlpha = 0.28 + random() * 0.2;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Curved furrows clipped to each irregular field patch.
    ctx.save();
    ctx.clip();
    const horizontal = random() > 0.5;
    ctx.strokeStyle = 'rgba(43, 39, 25, 0.12)';
    ctx.lineWidth = 1.5;
    for (let line = -size; line < size * 2; line += 11 + random() * 7) {
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(line, cy - size);
        ctx.quadraticCurveTo(line + 18, cy, line - 7, cy + size);
      } else {
        ctx.moveTo(cx - size, line);
        ctx.quadraticCurveTo(cx, line + 16, cx + size, line - 8);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Soft field edges, not rigid rectangular borders.
    ctx.strokeStyle = 'rgba(190, 173, 124, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Fine soil grain and sparse dry-grass marks add texture without a noisy
  // high-contrast repeating pattern.
  for (let i = 0; i < 12500; i += 1) {
    const shade = random() > 0.5 ? 255 : 24;
    ctx.fillStyle = `rgba(${shade}, ${Math.max(0, shade - 12)}, ${Math.max(0, shade - 28)}, ${0.025 + random() * 0.045})`;
    ctx.fillRect(random() * size, random() * size, 1 + random() * 2, 1 + random() * 2);
  }
  for (let i = 0; i < 1900; i += 1) {
    const x = random() * size;
    const y = random() * size;
    ctx.strokeStyle = random() > 0.5 ? 'rgba(45, 67, 35, 0.24)' : 'rgba(180, 158, 91, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 3, y - 2 - random() * 4);
    ctx.stroke();
  }

  return setupTexture(c, anisotropy, 16, 40, true);
}

export function createPlatformTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  // Weathered warm gray Kota-stone / concrete pavers
  ctx.fillStyle = '#979187';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#b0b0b0';
  bctx.fillRect(0, 0, size, size);

  // Paving grid joints
  ctx.strokeStyle = 'rgba(58, 54, 48, 0.45)';
  ctx.lineWidth = 2;
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 3;
  for (let y = 0; y <= size; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(size, y);
    bctx.stroke();
  }
  for (let x = 0; x <= size; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x, size);
    bctx.stroke();
  }

  // Foot-traffic weathering & edge grime
  for (let i = 0; i < 3800; i++) {
    const shade = 110 + Math.floor(Math.random() * 60);
    ctx.fillStyle = `rgba(${shade},${shade - 3},${shade - 7},0.16)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
  }
  const edgeGrimeL = ctx.createLinearGradient(0, 0, 72, 0);
  edgeGrimeL.addColorStop(0, 'rgba(35,32,28,0.48)');
  edgeGrimeL.addColorStop(1, 'rgba(35,32,28,0)');
  ctx.fillStyle = edgeGrimeL;
  ctx.fillRect(0, 0, 72, size);

  const edgeGrimeR = ctx.createLinearGradient(size, 0, size - 72, 0);
  edgeGrimeR.addColorStop(0, 'rgba(35,32,28,0.48)');
  edgeGrimeR.addColorStop(1, 'rgba(35,32,28,0)');
  ctx.fillStyle = edgeGrimeR;
  ctx.fillRect(size - 72, 0, 72, size);

  // Tactile yellow safety edge tiles (both sides)
  const drawEdgeStrip = (xStart: number) => {
    ctx.fillStyle = '#cf9f17';
    ctx.fillRect(xStart, 0, 26, size);
    ctx.fillStyle = '#d4d0c8';
    ctx.fillRect(xStart === 14 ? 0 : size - 14, 0, 14, size);
    ctx.fillStyle = 'rgba(40, 32, 12, 0.35)';
    for (let y = 0; y < size; y += 16) {
      ctx.fillRect(xStart + 4, y + 3, 18, 3);
      ctx.fillRect(xStart + 4, y + 10, 18, 3);
    }
  };
  drawEdgeStrip(14);
  drawEdgeStrip(size - 40);

  return {
    map: setupTexture(c, anisotropy, 1, 22, true),
    bumpMap: setupTexture(b, anisotropy, 1, 22, false),
  };
}

export function createStationBoardTexture(
  englishName: string,
  hindiName: string,
  code: string,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Authentic weathered Indian Railways concrete-yellow platform board
  ctx.fillStyle = '#e5b81a';
  ctx.fillRect(0, 0, 768, 256);

  // Subtle grime gradient along bottom
  const grime = ctx.createLinearGradient(0, 180, 0, 256);
  grime.addColorStop(0, 'rgba(60,48,18,0)');
  grime.addColorStop(1, 'rgba(60,48,18,0.18)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 180, 768, 76);

  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 748, 236);

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText(hindiName, 384, 96);
  ctx.font = 'bold 48px "Barlow Condensed", sans-serif';
  ctx.fillText(englishName.toUpperCase(), 384, 166);
  ctx.font = '600 24px "IBM Plex Mono", monospace';
  ctx.fillText(`${code}   ·   MEAN SEA LEVEL 216m`, 384, 214);

  return setupTexture(c, anisotropy, 1, 1, true);
}

export function createCoachDisplayTexture(
  trainNumber: string,
  destination: string,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d12';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 46px "IBM Plex Mono", monospace';
  ctx.fillText(trainNumber, 28, 60);
  ctx.fillStyle = '#e5e7eb';
  ctx.font = '600 32px "Barlow Condensed", sans-serif';
  ctx.fillText(`→ ${destination}   ·   PF BOARD`, 28, 102);

  ctx.fillStyle = '#22c55e';
  ctx.font = 'bold 28px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('ON TIME', 484, 58);

  return setupTexture(c, anisotropy, 1, 1, true);
}

export function createCoachSideTexture(style: CoachStyle, anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  if (style === 'LHB_RAJDHANI') {
    ctx.fillStyle = '#9e1c20';
    ctx.fillRect(0, 0, w, h);
    // Silver brushed mid-band
    const band = ctx.createLinearGradient(0, 82, 0, 178);
    band.addColorStop(0, '#cbd2d9');
    band.addColorStop(0.5, '#e2e6ea');
    band.addColorStop(1, '#adb5bd');
    ctx.fillStyle = band;
    ctx.fillRect(0, 82, w, 96);
    // Deep maroon roof edge & underframe skirt
    ctx.fillStyle = '#641316';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#3a3d42';
    ctx.fillRect(0, 234, w, 22);
    // Accent gold hairline
    ctx.fillStyle = '#d4a62a';
    ctx.fillRect(0, 178, w, 4);
  } else if (style === 'LHB_SHATABDI') {
    ctx.fillStyle = '#1b4787';
    ctx.fillRect(0, 0, w, h);
    const band = ctx.createLinearGradient(0, 82, 0, 176);
    band.addColorStop(0, '#d8dee6');
    band.addColorStop(0.5, '#eef1f5');
    band.addColorStop(1, '#bcc5cf');
    ctx.fillStyle = band;
    ctx.fillRect(0, 82, w, 94);
    ctx.fillStyle = '#0d264d';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 234, w, 22);
  } else if (style === 'VANDE_BHARAT') {
    ctx.fillStyle = '#eceff2';
    ctx.fillRect(0, 0, w, h);
    // Continuous aerodynamic tinted window band
    ctx.fillStyle = '#111827';
    ctx.fillRect(24, 78, w - 48, 84);
    // Crisp cobalt lower body stripe & subtle saffron trim
    ctx.fillStyle = '#0e4f96';
    ctx.fillRect(0, 198, w, 58);
    ctx.fillStyle = '#d96b1f';
    ctx.fillRect(0, 186, w, 10);
  } else if (style === 'ICF_BLUE') {
    ctx.fillStyle = '#1a366b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#4e7eb5';
    ctx.fillRect(0, 76, w, 98);
    ctx.fillStyle = '#d4a017';
    ctx.fillRect(0, 196, w, 7);
    ctx.fillStyle = '#102247';
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = '#2b2d30';
    ctx.fillRect(0, 232, w, 24);
  } else {
    // Weathered BOXN-HL oxide freight steel
    ctx.fillStyle = '#53392c';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = '#38251c';
      ctx.fillRect(x, 12, 10, h - 24);
      ctx.fillStyle = 'rgba(130, 88, 62, 0.35)';
      ctx.fillRect(x + 12, 12, 6, h - 24);
    }
    ctx.fillStyle = '#d6d3d1';
    ctx.font = 'bold 30px "IBM Plex Mono", monospace';
    ctx.fillText('BOXN-HL  ·  LOAD 71.0 T  ·  IR', 180, 128);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(24, 188, 96, 10);
    ctx.fillRect(w - 120, 188, 96, 10);
    return setupTexture(c, anisotropy, 1, 1, true);
  }

  // Horizontal LHB corrugated panel ribs
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 32; y < 74; y += 8) ctx.fillRect(0, y, w, 2);
  for (let y = 186; y < 228; y += 8) ctx.fillRect(0, y, w, 2);

  // Recessed vestibule doors at both ends with chrome handrails & glass porthole
  const drawDoor = (dx: number) => {
    ctx.fillStyle = style === 'VANDE_BHARAT' ? '#cfd6de' : '#26303d';
    ctx.fillRect(dx, 38, 62, 192);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeRect(dx, 38, 62, 192);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(dx + 16, 68, 30, 54);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.fillRect(dx + 19, 71, 10, 48);
    // Yellow grab handles
    ctx.fillStyle = '#eab308';
    ctx.fillRect(dx - 8, 92, 4, 82);
    ctx.fillRect(dx + 66, 92, 4, 82);
  };
  drawDoor(26);
  drawDoor(w - 88);

  // Framed windows with glass reflection & interior curtains/warm lighting
  const winCount = 9;
  const startX = 128;
  const step = 86;
  for (let i = 0; i < winCount; i++) {
    const wx = startX + i * step;
    if (style !== 'VANDE_BHARAT') {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(wx - 4, 90, 68, 68);
    }
    ctx.fillStyle = '#0c131d';
    ctx.fillRect(wx, 94, 60, 60);
    // Subtle angled sky reflection streak
    ctx.fillStyle = 'rgba(186, 220, 245, 0.22)';
    ctx.beginPath();
    ctx.moveTo(wx + 4, 94);
    ctx.lineTo(wx + 24, 94);
    ctx.lineTo(wx + 8, 154);
    ctx.lineTo(wx, 154);
    ctx.closePath();
    ctx.fill();
    // Warm subtle interior tint
    ctx.fillStyle = i % 3 === 0 ? 'rgba(250, 204, 110, 0.22)' : 'rgba(148, 163, 184, 0.08)';
    ctx.fillRect(wx + 28, 98, 28, 52);
    // Window mullion bar for ICF
    if (style === 'ICF_BLUE') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(wx, 122, 60, 4);
      ctx.fillRect(wx, 134, 60, 3);
    }
  }

  // Destination plate + authentic IR stencil
  ctx.fillStyle = style === 'VANDE_BHARAT' ? '#f8fafc' : '#e2e8f0';
  ctx.font = 'bold 20px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('भारतीय रेल   ·   INDIAN RAILWAYS', w / 2, 220);

  // Subtle underframe grime
  const grime = ctx.createLinearGradient(0, 205, 0, h);
  grime.addColorStop(0, 'rgba(38,28,20,0)');
  grime.addColorStop(1, 'rgba(38,28,20,0.42)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 205, w, 51);

  return setupTexture(c, anisotropy, 1, 1, true);
}

export function createLocoSideTexture(
  model: LocomotiveModel,
  number: string,
  anisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  if (model === 'WAP-7') {
    ctx.fillStyle = '#e8ebef';
    ctx.fillRect(0, 0, w, h);
    // Classic WAP-7 red beltline + lower skirt
    ctx.fillStyle = '#b42327';
    ctx.fillRect(0, 174, w, 38);
    ctx.fillRect(0, 272, w, 48);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, w, 24);
  } else if (model === 'WDP-4D') {
    ctx.fillStyle = '#18437f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9cc5ec';
    ctx.fillRect(0, 168, w, 46);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 272, w, 48);
  } else if (model === 'WAG-9') {
    ctx.fillStyle = '#185432';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e3b522';
    ctx.fillRect(0, 162, w, 46);
    ctx.fillStyle = '#17281e';
    ctx.fillRect(0, 272, w, 48);
  } else {
    ctx.fillStyle = '#eef1f4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0e4f96';
    ctx.fillRect(0, 114, w, 74);
    ctx.fillRect(0, 250, w, 70);
    ctx.fillStyle = '#d96b1f';
    ctx.fillRect(0, 232, w, 14);
  }

  // Corrugated equipment room louvres & radiator shutters
  for (let x = 180; x < 840; x += 62) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.fillRect(x, 54, 42, 86);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let ly = 60; ly < 138; ly += 8) {
      ctx.fillRect(x + 2, ly, 38, 2);
    }
  }

  // Cab side windows + recessed entry doors
  const drawCabEnd = (cx: number) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx, 54, 72, 72);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
    ctx.fillRect(cx + 6, 60, 22, 60);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(cx + 92, 54, 44, 210);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(cx + 82, 112, 5, 110);
  };
  drawCabEnd(34);
  drawCabEnd(w - 106);

  // Shed & road number stencilling
  const shedCode = model === 'WAP-7' ? 'GZB 30328' : model === 'WDP-4D' ? 'TKD 40182' : model === 'WAG-9' ? 'CNB 31405' : 'NDLS SET-09';
  ctx.fillStyle = model === 'WAG-9' ? '#111827' : '#ffffff';
  ctx.font = 'bold 42px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${model}   ·   ${shedCode}   (${number})`, w / 2, 246);

  // Subtle grime weathering along lower skirt
  const grime = ctx.createLinearGradient(0, 240, 0, h);
  grime.addColorStop(0, 'rgba(30,24,18,0)');
  grime.addColorStop(1, 'rgba(30,24,18,0.45)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 240, w, 80);

  return setupTexture(c, anisotropy, 1, 1, true);
}

export function createBuildingFacadeTexture(
  baseHex: string,
  windowHex: string,
  anisotropy: number,
  isHeritage = false
): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const seed = [...baseHex].reduce((value, char) => value + char.charCodeAt(0), isHeritage ? 901 : 401);
  const random = createSeededRandom(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle plaster/masonry variation and floor bands.
  for (let y = 0; y < size; y += 84) {
    ctx.fillStyle = 'rgba(35, 31, 25, 0.10)';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fillRect(0, y + 4, size, 2);
    for (let x = (y / 84) % 2 === 0 ? 0 : 32; x < size; x += 64) {
      ctx.fillStyle = 'rgba(35, 31, 25, 0.055)';
      ctx.fillRect(x, y + 3, 1, 78);
    }
  }

  // Irregular rain and dust weathering.
  for (let i = 0; i < 54; i += 1) {
    const x = random() * size;
    const width = 2 + random() * 12;
    const stain = ctx.createLinearGradient(x, 0, x + width, 0);
    stain.addColorStop(0, 'rgba(38, 34, 28, 0)');
    stain.addColorStop(0.5, `rgba(38, 34, 28, ${0.025 + random() * 0.055})`);
    stain.addColorStop(1, 'rgba(38, 34, 28, 0)');
    ctx.fillStyle = stain;
    ctx.fillRect(x, random() * 18, width, size);
  }

  const cols = 4;
  const rows = 5;
  const cellW = 118;
  const cellH = 91;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (random() < 0.09) continue;
      const wx = 20 + col * cellW + (random() - 0.5) * 12;
      const wy = 15 + row * cellH + (random() - 0.5) * 8;
      const ww = 45 + random() * 12;
      const wh = 39 + random() * 9;
      const lit = random() > 0.72;

      // Recessed dark frame and reflective glass.
      ctx.fillStyle = 'rgba(20, 24, 28, 0.55)';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 9);
      const glass = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      glass.addColorStop(0, lit ? '#8d8060' : '#111c27');
      glass.addColorStop(0.38, lit ? '#d1b77f' : '#233b4c');
      glass.addColorStop(1, lit ? '#655c49' : '#0b141d');
      ctx.fillStyle = glass;

      if (isHeritage) {
        ctx.beginPath();
        ctx.moveTo(wx, wy + 12);
        ctx.quadraticCurveTo(wx + ww / 2, wy - 8, wx + ww, wy + 12);
        ctx.lineTo(wx + ww, wy + wh);
        ctx.lineTo(wx, wy + wh);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(wx, wy, ww, wh);
      }

      // Window mullions, reflection and a shallow sill.
      ctx.fillStyle = 'rgba(10, 17, 24, 0.78)';
      ctx.fillRect(wx + ww * 0.48, wy + 2, 2, wh - 2);
      ctx.fillRect(wx + 2, wy + wh * 0.56, ww - 4, 2);
      ctx.fillStyle = 'rgba(220, 235, 244, 0.18)';
      ctx.beginPath();
      ctx.moveTo(wx + 4, wy + 4);
      ctx.lineTo(wx + ww * 0.32, wy + 4);
      ctx.lineTo(wx + 9, wy + wh - 5);
      ctx.lineTo(wx + 3, wy + wh - 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(30, 25, 22, 0.36)';
      ctx.fillRect(wx - 7, wy + wh + 2, ww + 14, 5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.fillRect(wx - 7, wy + wh + 2, ww + 14, 1);
    }
  }

  // Fine surface grain and small chipped-paint marks.
  for (let i = 0; i < 6500; i += 1) {
    const shade = random() > 0.5 ? 255 : 18;
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, ${0.018 + random() * 0.035})`;
    ctx.fillRect(random() * size, random() * size, 1 + random() * 2, 1 + random() * 2);
  }

  return setupTexture(c, anisotropy, 1, 1, true);
}

export function createCabDashboardCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, texture };
}

export function drawCabDashboard(
  ctx: CanvasRenderingContext2D,
  speedKmh: number,
  limitKmh: number,
  throttleNotch: number,
  brakePercent: number,
  signalAspect: string,
  pantoUp: boolean
) {
  ctx.fillStyle = '#090e14';
  ctx.fillRect(0, 0, 768, 256);

  ctx.strokeStyle = '#253240';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 760, 248);

  // Subtle top bar
  ctx.fillStyle = '#111a24';
  ctx.fillRect(8, 8, 752, 26);
  ctx.fillStyle = '#8b9eb2';
  ctx.font = 'bold 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MEDHA DDU  ·  INDIAN RAILWAYS TRACTION UNIT', 20, 26);
  ctx.textAlign = 'right';
  ctx.fillStyle = pantoUp ? '#38bdf8' : '#64748b';
  ctx.fillText(pantoUp ? 'OHE 25.0 kV' : 'OHE ISOLATED', 748, 26);

  // Circular analog speedometer
  const cx = 148;
  const cy = 148;
  const r = 82;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
  ctx.strokeStyle = '#1f2d3b';
  ctx.lineWidth = 14;
  ctx.stroke();

  // Speed arc
  const absSpd = Math.abs(speedKmh);
  const ratio = Math.max(0, Math.min(1, absSpd / 160));
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * (0.75 + ratio * 1.5));
  ctx.strokeStyle = absSpd > limitKmh ? '#dc2626' : '#d97706';
  ctx.lineWidth = 14;
  ctx.stroke();

  // Speed limit tick marker
  const limAngle = Math.PI * (0.75 + Math.min(1, limitKmh / 160) * 1.5);
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(limAngle) * (r - 12), cy + Math.sin(limAngle) * (r - 12));
  ctx.lineTo(cx + Math.cos(limAngle) * (r + 12), cy + Math.sin(limAngle) * (r + 12));
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 46px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(absSpd)).padStart(3, '0'), cx, cy + 12);
  ctx.fillStyle = '#7d8c9d';
  ctx.font = '12px "IBM Plex Mono", monospace';
  ctx.fillText(`KM/H · MAX ${limitKmh}`, cx, cy + 36);

  // Center bar instruments (Notch, BP Pressure, BC Pressure)
  const drawBar = (x: number, y: number, label: string, valText: string, pct: number, color: string) => {
    ctx.fillStyle = '#8b9eb2';
    ctx.font = 'bold 13px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e6edf3';
    ctx.fillText(valText, x + 280, y);

    ctx.fillStyle = '#141e29';
    ctx.fillRect(x, y + 8, 280, 18);
    ctx.fillStyle = color;
    ctx.fillRect(x, y + 8, Math.max(0, Math.min(1, pct)) * 280, 18);
  };

  const bpBar = (5.0 - (brakePercent / 100) * 1.8).toFixed(1);
  const bcBar = ((brakePercent / 100) * 3.8).toFixed(1);

  drawBar(272, 76, 'TE NOTCH', `N${throttleNotch} / 8`, throttleNotch / 8, '#d97706');
  drawBar(272, 134, 'BRAKE PIPE (BP)', `${bpBar} kg/cm²`, (5.0 - Number(bpBar)) / 5.0 + 0.65, '#38bdf8');
  drawBar(272, 192, 'BRAKE CYL (BC)', `${bcBar} kg/cm²`, brakePercent / 100, '#dc2626');

  // Right 4-aspect vertical signal repeater
  ctx.fillStyle = '#10161e';
  ctx.fillRect(606, 52, 120, 178);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(606, 52, 120, 178);

  const lamps = [
    { y: 80, on: signalAspect === 'double_yellow', col: '#facc15' },
    { y: 118, on: signalAspect === 'green', col: '#22c55e' },
    { y: 156, on: signalAspect === 'yellow' || signalAspect === 'double_yellow', col: '#facc15' },
    { y: 194, on: signalAspect === 'red', col: '#ef4444' },
  ];
  lamps.forEach((l) => {
    ctx.beginPath();
    ctx.arc(666, l.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = l.on ? l.col : '#1f2937';
    ctx.fill();
  });
}
