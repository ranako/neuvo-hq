import * as THREE from 'three';

/**
 * Palette strictly adhering to Neuvo Haus minimal architectural design language.
 */
export const SPATIAL_PALETTE = {
  offWhite: '#F5F5F2',
  warmPlaster: '#ECEAE4',
  travertine: '#E5E1D8',
  concrete: '#CFCBC3',
  charcoal: '#191919',
  darkMullion: '#262626',
  oakLight: '#C5A27A',
  oakMedium: '#A9825A',
  walnut: '#594435',
  neuvoRed: '#982D35',
  sageLeaf: '#5C7258',
  mutedSteel: '#9EA2A4',
  skyLight: '#F2F0EB',
  skyDark: '#161716',
} as const;

let cachedSoftwareGl: boolean | null = null;

/**
 * Detects software WebGL rasterizers (SwiftShader, llvmpipe, softpipe) so we can dial back
 * render cost (DPR, AA, shadow maps, glass transmission) while keeping identical scene geometry and UI.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = isSoft;
    return isSoft;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

/**
 * Creates a procedural honed travertine / architectural stone tile texture.
 */
export function createTravertineFloorTexture(isDark = false): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = isDark ? '#232423' : '#EAE6DF';
    ctx.fillRect(0, 0, size, size);

    // Subtle mineral striation
    for (let i = 0; i < 1200; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const px = Math.abs(x) * size;
      const py = Math.abs(y) * size;
      const w = 12 + (i % 28);
      const h = 1 + (i % 3);
      ctx.fillStyle = isDark
        ? i % 2 === 0
          ? 'rgba(255,255,255,0.018)'
          : 'rgba(0,0,0,0.06)'
        : i % 2 === 0
        ? 'rgba(255,255,255,0.22)'
        : 'rgba(130,122,108,0.05)';
      ctx.fillRect(px, py, w, h);
    }

    // Large architectural limestone tile joints (2x2 slabs per repeat)
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.055)' : 'rgba(130,124,114,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, 0);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, size);
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 12);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a procedural warm natural oak woodgrain texture.
 */
export function createOakWoodTexture(tone: 'light' | 'walnut' = 'light'): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = tone === 'light' ? '#C4A07A' : '#5A4535';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin(y * 0.14) * 0.5 + 0.5;
      ctx.fillStyle =
        tone === 'light'
          ? `rgba(110, 74, 42, ${0.04 + wave * 0.08})`
          : `rgba(28, 18, 12, ${0.08 + wave * 0.12})`;
      ctx.fillRect(0, y, size, 1.5);
    }

    // Fine vertical plank seams
    ctx.strokeStyle = tone === 'light' ? 'rgba(95,62,36,0.16)' : 'rgba(18,12,8,0.28)';
    ctx.lineWidth = 1;
    for (let x = 64; x < size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a subtle architectural micro-cement plaster texture for walls & monoliths.
 */
export function createConcretePlasterTexture(isDark = false): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = isDark ? '#2A2C2B' : '#E2DFD9';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 900; i++) {
      const x = Math.abs((Math.sin(i * 45.164) * 43758.5453) % 1) * size;
      const y = Math.abs((Math.sin(i * 93.719) * 43758.5453) % 1) * size;
      const r = 1 + (i % 3);
      ctx.fillStyle = isDark
        ? i % 2 === 0
          ? 'rgba(255,255,255,0.025)'
          : 'rgba(0,0,0,0.08)'
        : i % 2 === 0
        ? 'rgba(255,255,255,0.16)'
        : 'rgba(90,86,80,0.05)';
      ctx.fillRect(x, y, r * 2, r);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates crisp minimal architectural signage texture (e.g., NEUVO HAUS, cabin nameplates, room plaques).
 */
export function createSignageTexture(
  title: string,
  subtitle?: string,
  opts?: { bg?: string; fg?: string; accent?: string; width?: number; height?: number }
): THREE.CanvasTexture {
  const width = opts?.width ?? 512;
  const height = opts?.height ?? 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = opts?.bg ?? '#191919';
    ctx.fillRect(0, 0, width, height);

    if (opts?.accent) {
      ctx.fillStyle = opts.accent;
      ctx.fillRect(0, 0, 10, height);
    }

    ctx.fillStyle = opts?.fg ?? '#F5F5F2';
    ctx.font = '600 40px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 34, subtitle ? height * 0.38 : height * 0.5);

    if (subtitle) {
      ctx.fillStyle = 'rgba(245, 245, 242, 0.62)';
      ctx.font = '500 22px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(subtitle, 34, height * 0.72);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
