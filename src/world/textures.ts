import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface TissueTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Generates seamless-feeling organic tissue color + bump canvas textures
 * tailored to each organ's biological pattern (veins, rugae, lobules, cortex, alveoli).
 */
export function createOrganicTexture(
  variant: 'mucosa' | 'muscle' | 'brain' | 'lung' | 'liver' | 'rugae' | 'kidney' | 'villi' | 'tongue',
  baseHex: string,
  veinHex: string,
  highlightHex: string,
  seed = 42
): TissueTextureSet {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  const rng = seededRand(seed);

  // Base fill
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Soft mottled organic patches
  const blobCount = variant === 'lung' ? 140 : variant === 'brain' ? 90 : 110;
  for (let i = 0; i < blobCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 64;
    const isLight = rng() > 0.48;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, isLight ? highlightHex : veinHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = variant === 'brain' ? 0.25 : 0.22;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bGrad = bCtx.createRadialGradient(x, y, 2, x, y, r);
    bGrad.addColorStop(0, isLight ? '#c8c8c8' : '#3a3a3a');
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.globalAlpha = 0.32;
    bCtx.fillStyle = bGrad;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  if (variant === 'muscle' || variant === 'rugae') {
    // Striated muscle fibers or deep folded rugae ridges
    const lines = variant === 'muscle' ? 38 : 18;
    for (let i = 0; i < lines; i++) {
      const baseY = (i / lines) * size;
      ctx.beginPath();
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wave =
          Math.sin((x / size) * Math.PI * 2 * (variant === 'muscle' ? 2 : 3) + i * 0.9) *
          (variant === 'muscle' ? 6 : 16);
        if (x === 0) {
          ctx.moveTo(x, baseY + wave);
          bCtx.moveTo(x, baseY + wave);
        } else {
          ctx.lineTo(x, baseY + wave);
          bCtx.lineTo(x, baseY + wave);
        }
      }
      ctx.strokeStyle = i % 2 === 0 ? veinHex : highlightHex;
      ctx.globalAlpha = variant === 'muscle' ? 0.3 : 0.4;
      ctx.lineWidth = variant === 'muscle' ? 6 + rng() * 5 : 14 + rng() * 8;
      ctx.stroke();

      bCtx.strokeStyle = i % 2 === 0 ? '#2b2b2b' : '#efefef';
      bCtx.globalAlpha = 0.5;
      bCtx.lineWidth = variant === 'muscle' ? 7 : 18;
      bCtx.stroke();
    }
    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
  }

  if (variant === 'brain') {
    // Folded cortical gyri/sulci ribbons
    for (let i = 0; i < 42; i++) {
      let x = rng() * size;
      let y = rng() * size;
      let angle = rng() * Math.PI * 2;
      ctx.beginPath();
      bCtx.beginPath();
      ctx.moveTo(x, y);
      bCtx.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        angle += (rng() - 0.5) * 1.1;
        x += Math.cos(angle) * 18;
        y += Math.sin(angle) * 18;
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
      ctx.strokeStyle = veinHex;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      ctx.stroke();

      ctx.strokeStyle = highlightHex;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.28;
      ctx.stroke();

      bCtx.strokeStyle = '#1f1f1f';
      bCtx.lineWidth = 12;
      bCtx.lineCap = 'round';
      bCtx.globalAlpha = 0.65;
      bCtx.stroke();
    }
    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
  }

  if (variant === 'liver') {
    // Hexagonal lobule lattice
    const r = 34;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    ctx.strokeStyle = highlightHex;
    bCtx.strokeStyle = '#dcdcdc';
    ctx.globalAlpha = 0.25;
    bCtx.globalAlpha = 0.45;
    ctx.lineWidth = 2.5;
    bCtx.lineWidth = 4;
    for (let row = -1; row < size / dy + 2; row++) {
      for (let col = -1; col < size / dx + 2; col++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
        ctx.beginPath();
        bCtx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          const px = cx + Math.cos(a) * (r - 2);
          const py = cy + Math.sin(a) * (r - 2);
          if (k === 0) {
            ctx.moveTo(px, py);
            bCtx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
            bCtx.lineTo(px, py);
          }
        }
        ctx.closePath();
        bCtx.closePath();
        ctx.stroke();
        bCtx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
  }

  if (variant === 'lung') {
    // Spongy cellular alveolar honeycomb dots
    for (let i = 0; i < 220; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 5 + rng() * 14;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = veinHex;
      ctx.globalAlpha = 0.25;
      ctx.fill();
      ctx.strokeStyle = highlightHex;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.35;
      ctx.stroke();

      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fillStyle = '#333333';
      bCtx.globalAlpha = 0.45;
      bCtx.fill();
      bCtx.strokeStyle = '#ececec';
      bCtx.lineWidth = 2;
      bCtx.stroke();
    }
    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
  }

  if (variant === 'tongue' || variant === 'villi') {
    // Tiny papillae / villi bumps
    const dots = variant === 'tongue' ? 600 : 400;
    for (let i = 0; i < dots; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = variant === 'tongue' ? 3 + rng() * 4.5 : 4 + rng() * 7;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = rng() > 0.35 ? highlightHex : veinHex;
      ctx.globalAlpha = 0.28;
      ctx.fill();

      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fillStyle = '#dedede';
      bCtx.globalAlpha = 0.45;
      bCtx.fill();
    }
    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
  }

  // Fine capillary veins across every organic surface
  const veins = variant === 'brain' ? 18 : 26;
  for (let i = 0; i < veins; i++) {
    let x = rng() * size;
    let y = rng() * size;
    let angle = rng() * Math.PI * 2;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, y);
    bCtx.moveTo(x, y);
    const steps = 10 + Math.floor(rng() * 14);
    for (let s = 0; s < steps; s++) {
      angle += (rng() - 0.5) * 0.65;
      x += Math.cos(angle) * 14;
      y += Math.sin(angle) * 14;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.strokeStyle = veinHex;
    ctx.lineWidth = 1.5 + rng() * 2.5;
    ctx.globalAlpha = 0.42;
    ctx.stroke();

    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = 2 + rng() * 2;
    bCtx.globalAlpha = 0.35;
    bCtx.stroke();
  }
  ctx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(cMap);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);

  return { map, bumpMap };
}

/** Creates a soft glowing radial sprite texture for particles, flares, and bio-motes. */
export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/** Creates a floating 3D organic wayfinding sign sprite pointing toward a connected organ. */
export function createSignSprite(label: string, colorHex: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const hexStr = '#' + colorHex.toString(16).padStart(6, '0');

  ctx.clearRect(0, 0, 512, 128);

  // Pill background
  ctx.fillStyle = 'rgba(7, 16, 24, 0.78)';
  ctx.strokeStyle = hexStr;
  ctx.lineWidth = 4;
  roundRect(ctx, 20, 22, 472, 84, 42);
  ctx.fill();
  ctx.stroke();

  // Leading dot
  ctx.beginPath();
  ctx.arc(62, 64, 12, 0, Math.PI * 2);
  ctx.fillStyle = hexStr;
  ctx.shadowColor = hexStr;
  ctx.shadowBlur = 16;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Text
  ctx.font = '600 32px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 92, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(7.2, 1.8, 1);
  return sprite;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
