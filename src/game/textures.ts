import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  buildingFacades: THREE.CanvasTexture[];
  contactShadow: THREE.CanvasTexture;
  neonSigns: THREE.CanvasTexture[];
  lampGlow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const created: THREE.Texture[] = [];
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Sunset Wet Asphalt Albedo + Roughness Map (1024x1024)
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 1024;
  asphaltCanvas.height = 1024;
  const actx = asphaltCanvas.getContext('2d')!;
  actx.fillStyle = '#1f2633';
  actx.fillRect(0, 0, 1024, 1024);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#b4b4b4';
  rctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 1024;
    const v = 26 + Math.floor(Math.random() * 26);
    actx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
    actx.fillRect(x, y, 2, 2);
  }

  for (let i = 0; i < 24; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rx = 24 + Math.random() * 64;
    const ry = 18 + Math.random() * 48;
    const grad = rctx.createRadialGradient(px, py, 4, px, py, rx);
    grad.addColorStop(0, '#181818');
    grad.addColorStop(0.7, '#3a3a3a');
    grad.addColorStop(1, 'rgba(180,180,180,0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
    rctx.fill();
  }

  // Double amber center divider & crisp white lane dashes
  actx.fillStyle = '#f59e0b';
  actx.fillRect(504, 0, 6, 1024);
  actx.fillRect(514, 0, 6, 1024);
  actx.fillStyle = 'rgba(248, 250, 252, 0.42)';
  for (let y = 24; y < 1024; y += 128) {
    actx.fillRect(254, y, 6, 62);
    actx.fillRect(764, y, 6, 62);
  }

  const asphalt = new THREE.CanvasTexture(asphaltCanvas);
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(24, 24);
  asphalt.anisotropy = aniso;
  created.push(asphalt);

  const asphaltRoughness = new THREE.CanvasTexture(roughCanvas);
  asphaltRoughness.wrapS = THREE.RepeatWrapping;
  asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.repeat.set(24, 24);
  asphaltRoughness.anisotropy = aniso;
  created.push(asphaltRoughness);

  // 2. Warm Miami Sidewalk Paving (512x512)
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 512;
  sideCanvas.height = 512;
  const sctx = sideCanvas.getContext('2d')!;
  sctx.fillStyle = '#57534e';
  sctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2500; i++) {
    sctx.fillStyle = `rgba(255,245,230,${Math.random() * 0.06})`;
    sctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  sctx.strokeStyle = 'rgba(28, 25, 23, 0.35)';
  sctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    sctx.beginPath();
    sctx.moveTo(i, 0);
    sctx.lineTo(i, 512);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, i);
    sctx.lineTo(512, i);
    sctx.stroke();
  }
  const sidewalk = new THREE.CanvasTexture(sideCanvas);
  sidewalk.colorSpace = THREE.SRGBColorSpace;
  sidewalk.wrapS = THREE.RepeatWrapping;
  sidewalk.wrapT = THREE.RepeatWrapping;
  sidewalk.repeat.set(4, 4);
  sidewalk.anisotropy = aniso;
  created.push(sidewalk);

  // 3. Golden Beach Sand Texture
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 256;
  sandCanvas.height = 256;
  const sandCtx = sandCanvas.getContext('2d')!;
  sandCtx.fillStyle = '#d6b484';
  sandCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    sandCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,240,210,0.18)' : 'rgba(140,100,60,0.12)';
    sandCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sand = new THREE.CanvasTexture(sandCanvas);
  sand.colorSpace = THREE.SRGBColorSpace;
  sand.wrapS = THREE.RepeatWrapping;
  sand.wrapT = THREE.RepeatWrapping;
  sand.repeat.set(22, 22);
  sand.anisotropy = aniso;
  created.push(sand);

  // 4. Pastel Art-Deco & Modern Glass Skyscraper Facades (512x1024)
  const themes = [
    { wall: '#3b485e', mullion: '#222b3a', litA: '#fde68a', litB: '#67e8f9', litC: '#f9a8d4' },
    { wall: '#5c4b51', mullion: '#352a2e', litA: '#fcd34d', litB: '#fdba74', litC: '#e2e8f0' },
    { wall: '#314e52', mullion: '#1d3033', litA: '#5eead4', litB: '#fde047', litC: '#f8fafc' },
  ];

  const buildingFacades = themes.map((theme) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 1024;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = theme.wall;
    ctx.fillRect(0, 0, 512, 1024);

    ctx.fillStyle = theme.mullion;
    for (let x = 0; x < 512; x += 64) {
      ctx.fillRect(x, 0, 8, 1024);
    }
    for (let y = 0; y < 1024; y += 56) {
      ctx.fillRect(0, y, 512, 10);
    }

    for (let row = 0; row < 18; row++) {
      const floorLitBias = Math.random();
      for (let col = 0; col < 8; col++) {
        const wx = col * 64 + 12;
        const wy = row * 56 + 14;
        const ww = 44;
        const wh = 34;

        const roll = Math.random();
        if (roll < 0.25 + floorLitBias * 0.22) {
          const color =
            roll < 0.14 ? theme.litA : roll < 0.28 ? theme.litB : theme.litC;
          const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          g.addColorStop(0, color);
          g.addColorStop(1, '#334155');
          ctx.fillStyle = g;
          ctx.fillRect(wx, wy, ww, wh);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
          ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
        } else {
          // Sunset-reflecting glass panes
          const rg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          rg.addColorStop(0, '#475569');
          rg.addColorStop(1, '#1e293b');
          ctx.fillStyle = rg;
          ctx.fillRect(wx, wy, ww, wh);
        }
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = aniso;
    created.push(tex);
    return tex;
  });

  // 5. Contact Shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  created.push(contactShadow);

  // 6. Warm Streetlight Glow Pool
  const lampCanvas = document.createElement('canvas');
  lampCanvas.width = 128;
  lampCanvas.height = 128;
  const lctx = lampCanvas.getContext('2d')!;
  const lgrad = lctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  lgrad.addColorStop(0, 'rgba(253, 224, 71, 0.28)');
  lgrad.addColorStop(0.5, 'rgba(244, 114, 182, 0.1)');
  lgrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  lctx.fillStyle = lgrad;
  lctx.fillRect(0, 0, 128, 128);
  const lampGlow = new THREE.CanvasTexture(lampCanvas);
  lampGlow.colorSpace = THREE.SRGBColorSpace;
  created.push(lampGlow);

  // 7. Vice-Style Neon Hotel & Storefront Signs
  const signDefs = [
    { text: 'OCEAN DRIVE', bg: '#1e1024', border: '#ec4899', color: '#fbcfe8' },
    { text: 'VICE PALMS', bg: '#0c1f24', border: '#22d3ee', color: '#a5f3fc' },
    { text: 'SHADOW CLUB', bg: '#24140a', border: '#f59e0b', color: '#fde68a' },
    { text: 'APEX MOTORS', bg: '#141824', border: '#38bdf8', color: '#bae6fd' },
  ];

  const neonSigns = signDefs.map((s) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = s.border;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.shadowColor = s.border;
    ctx.shadowBlur = 16;
    ctx.fillStyle = s.color;
    ctx.font = 'bold 52px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.text, 256, 66);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    created.push(tex);
    return tex;
  });

  return {
    asphalt,
    asphaltRoughness,
    sidewalk,
    sand,
    buildingFacades,
    contactShadow,
    neonSigns,
    lampGlow,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
