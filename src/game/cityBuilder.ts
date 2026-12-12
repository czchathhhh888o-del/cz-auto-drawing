import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface BuildingBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface StuntRamp {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  dirZ: number;
  height: number;
}

export interface CashStash {
  id: string;
  x: number;
  z: number;
  mesh: THREE.Group;
  cooldown: number;
}

export interface CityWorld {
  cityHalfSize: number;
  roadCoords: number[];
  buildings: BuildingBox[];
  ramps: StuntRamp[];
  cashStashes: CashStash[];
  missionPickupRing: THREE.Group;
  missionDropoffRing: THREE.Group;
  getDistrictName: (x: number, z: number) => string;
}

export function buildShadowCityWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): CityWorld {
  const cityHalfSize = 180;
  const roadCoords = [-150, -90, -30, 30, 90, 150];
  const blockCenters = [-120, -60, 0, 60, 120];

  // 0. Vice Sunset Gradient Sky Dome + Glowing Setting Sun
  const skyGeo = new THREE.SphereGeometry(420, 28, 18);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1e1b4b) },     // Deep twilight indigo
      midColor: { value: new THREE.Color(0xbe185d) },     // Warm magenta sunset
      horizonColor: { value: new THREE.Color(0xfb923c) }, // Golden peach horizon
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = clamp(normalize(vWorldPosition).y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.24, 0.72, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Glowing Golden Setting Sun Disc
  const sunMesh = new THREE.Mesh(
    new THREE.CircleGeometry(24, 32),
    new THREE.MeshBasicMaterial({ color: 0xfde047, fog: false })
  );
  sunMesh.position.set(175, 58, -320);
  sunMesh.lookAt(0, 0, 0);
  scene.add(sunMesh);

  // 1. Tropical Turquoise Ocean + Sandy Beach + City Road Deck
  const oceanGeo = new THREE.PlaneGeometry(1200, 1200);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0e7490,
    roughness: 0.16,
    metalness: 0.78,
    envMapIntensity: 1.6,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.55;
  scene.add(ocean);

  // Sandy Coastal Beach Ring surrounding the city island
  const beachGeo = new THREE.PlaneGeometry(cityHalfSize * 2 + 56, cityHalfSize * 2 + 56);
  const beachMat = new THREE.MeshStandardMaterial({
    map: textures.sand,
    roughness: 0.92,
    metalness: 0.02,
  });
  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.rotation.x = -Math.PI / 2;
  beachMesh.position.y = -0.18;
  beachMesh.receiveShadow = !isSoftwareGl;
  scene.add(beachMesh);

  // Asphalt Boulevard Deck
  const roadGeo = new THREE.PlaneGeometry(cityHalfSize * 2, cityHalfSize * 2);
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.68,
    metalness: 0.2,
    envMapIntensity: 1.4,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.receiveShadow = !isSoftwareGl;
  scene.add(roadMesh);

  // Coastal Boulevard Curb Guardrails
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    roughness: 0.65,
    metalness: 0.15,
  });
  const railGlowMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
  const wallSpecs = [
    { x: 0, z: -cityHalfSize - 1, w: cityHalfSize * 2 + 4, d: 2 },
    { x: 0, z: cityHalfSize + 1, w: cityHalfSize * 2 + 4, d: 2 },
    { x: -cityHalfSize - 1, z: 0, w: 2, d: cityHalfSize * 2 + 4 },
    { x: cityHalfSize + 1, z: 0, w: 2, d: cityHalfSize * 2 + 4 },
  ];
  wallSpecs.forEach((ws) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ws.w, 1.15, ws.d), wallMat);
    wall.position.set(ws.x, 0.5, ws.z);
    scene.add(wall);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(ws.w * 0.99, 0.12, ws.d * 0.45), railGlowMat);
    rail.position.set(ws.x, 1.12, ws.z);
    scene.add(rail);
  });

  // 2. Art-Deco Pastel Skyscrapers & Ocean Drive Neon Hotels
  const buildings: BuildingBox[] = [];
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.82,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.78,
    metalness: 0.15,
  });
  const pinkNeonMat = new THREE.MeshBasicMaterial({ color: 0xec4899 });
  const cyanNeonMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const amberNeonMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const stripMats = [pinkNeonMat, cyanNeonMat, amberNeonMat];

  const blockSize = 42;
  const streetLampPositions: Array<{ x: number; z: number }> = [];
  const palmPositions: Array<{ x: number; z: number }> = [];

  blockCenters.forEach((bx, ix) => {
    blockCenters.forEach((bz, iz) => {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(blockSize, 0.3, blockSize),
        sidewalkMat
      );
      pad.position.set(bx, 0.15, bz);
      pad.receiveShadow = !isSoftwareGl;
      scene.add(pad);

      const lampOffset = blockSize * 0.5 - 1.2;
      streetLampPositions.push(
        { x: bx - lampOffset, z: bz - lampOffset },
        { x: bx + lampOffset, z: bz + lampOffset }
      );

      // Palm trees lining block corners
      palmPositions.push(
        { x: bx - 18.2, z: bz + 18.2 },
        { x: bx + 18.2, z: bz - 18.2 }
      );

      if (ix === 2 && iz === 2) {
        const plazaBase = new THREE.Mesh(
          new THREE.CylinderGeometry(8.5, 9.8, 0.65, 8),
          roofMat
        );
        plazaBase.position.set(0, 0.45, 0);
        scene.add(plazaBase);

        const obelisk = new THREE.Mesh(
          new THREE.CylinderGeometry(1.0, 2.2, 16, 6),
          new THREE.MeshPhysicalMaterial({
            color: 0xe2e8f0,
            metalness: 0.45,
            roughness: 0.22,
            clearcoat: 0.8,
          })
        );
        obelisk.position.set(0, 8.4, 0);
        scene.add(obelisk);

        const crown = new THREE.Mesh(new THREE.OctahedronGeometry(1.75, 0), pinkNeonMat);
        crown.position.set(0, 18.2, 0);
        scene.add(crown);

        buildings.push({
          minX: -4.2,
          maxX: 4.2,
          minZ: -4.2,
          maxZ: 4.2,
          height: 18,
        });
        return;
      }

      const splitHorizontal = (ix + iz) % 2 === 0;
      const facadeIdx = (ix * 3 + iz) % textures.buildingFacades.length;
      const buildingMat = new THREE.MeshStandardMaterial({
        map: textures.buildingFacades[facadeIdx],
        emissiveMap: textures.buildingFacades[facadeIdx],
        emissive: new THREE.Color(0xffedd5),
        emissiveIntensity: 0.22,
        roughness: 0.42,
        metalness: 0.3,
      });

      const subSpecs = splitHorizontal
        ? [
            { cx: bx - 9.5, cz: bz, w: 15.5, d: 31 },
            { cx: bx + 9.5, cz: bz, w: 15.5, d: 31 },
          ]
        : [
            { cx: bx, cz: bz - 9.5, w: 31, d: 15.5 },
            { cx: bx, cz: bz + 9.5, w: 31, d: 15.5 },
          ];

      subSpecs.forEach((sub, sIdx) => {
        const seed = Math.abs(Math.sin((ix + 1) * 12.9898 + (iz + 1) * 78.233 + sIdx * 31.7));
        const height = 18 + Math.floor(seed * 42);
        const accentMat = stripMats[(ix + iz + sIdx) % stripMats.length];

        const tier1H = height * 0.72;
        const tower1 = new THREE.Mesh(
          new THREE.BoxGeometry(sub.w, tier1H, sub.d),
          [buildingMat, buildingMat, roofMat, roofMat, buildingMat, buildingMat]
        );
        tower1.position.set(sub.cx, 0.3 + tier1H * 0.5, sub.cz);
        tower1.castShadow = !isSoftwareGl && sIdx === 0;
        tower1.receiveShadow = !isSoftwareGl;
        scene.add(tower1);

        const tier2H = height * 0.28;
        const tower2 = new THREE.Mesh(
          new THREE.BoxGeometry(sub.w * 0.76, tier2H, sub.d * 0.76),
          [buildingMat, buildingMat, roofMat, roofMat, buildingMat, buildingMat]
        );
        tower2.position.set(sub.cx, 0.3 + tier1H + tier2H * 0.5, sub.cz);
        scene.add(tower2);

        const neonRing = new THREE.Mesh(
          new THREE.BoxGeometry(sub.w * 0.79, 0.24, sub.d * 0.79),
          accentMat
        );
        neonRing.position.set(sub.cx, 0.3 + tier1H + 0.12, sub.cz);
        scene.add(neonRing);

        const shopBand = new THREE.Mesh(
          new THREE.BoxGeometry(sub.w + 0.25, 0.28, sub.d + 0.25),
          accentMat
        );
        shopBand.position.set(sub.cx, 4.1, sub.cz);
        scene.add(shopBand);

        if (height > 35) {
          const spire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.35, 8.0, 8),
            accentMat
          );
          spire.position.set(sub.cx, 0.3 + height + 4.0, sub.cz);
          scene.add(spire);
        }

        if ((ix + iz) % 3 === 0 && sIdx === 0) {
          const signTex = textures.neonSigns[(ix + iz) % textures.neonSigns.length];
          const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(11.5, 3.2),
            new THREE.MeshBasicMaterial({ map: signTex })
          );
          sign.position.set(sub.cx, 11.5, sub.cz + sub.d * 0.5 + 0.14);
          scene.add(sign);
        }

        buildings.push({
          minX: sub.cx - sub.w * 0.5,
          maxX: sub.cx + sub.w * 0.5,
          minZ: sub.cz - sub.d * 0.5,
          maxZ: sub.cz + sub.d * 0.5,
          height,
        });
      });
    });
  });

  // Extra palm trees along coastal beaches!
  for (let p = -165; p <= 165; p += 30) {
    palmPositions.push({ x: p, z: -cityHalfSize - 10 });
    palmPositions.push({ x: p, z: cityHalfSize + 10 });
    palmPositions.push({ x: -cityHalfSize - 10, z: p });
    palmPositions.push({ x: cityHalfSize + 10, z: p });
  }

  // 3. Instanced Streetlamps
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 6.4, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, streetLampPositions.length);

  const bulbGeo = new THREE.BoxGeometry(0.85, 0.2, 0.45);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, streetLampPositions.length);

  const glowGeo = new THREE.PlaneGeometry(11, 11);
  glowGeo.rotateX(-Math.PI / 2);
  const glowMat = new THREE.MeshBasicMaterial({
    map: textures.lampGlow,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glowInst = new THREE.InstancedMesh(glowGeo, glowMat, streetLampPositions.length);

  const dummy = new THREE.Object3D();
  streetLampPositions.forEach((pos, idx) => {
    dummy.position.set(pos.x, 3.2, pos.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(pos.x, 6.45, pos.z);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(pos.x, 0.04, pos.z);
    dummy.updateMatrix();
    glowInst.setMatrixAt(idx, dummy.matrix);
  });
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  glowInst.computeBoundingSphere();
  scene.add(poleInst, bulbInst, glowInst);

  // 4. Instanced Tropical Palm Trees (Tall slender trunk + splayed palm crown)
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 7.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 });
  const frondGeo = new THREE.ConeGeometry(2.8, 1.4, 7);
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPositions.length);
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmPositions.length);
  const tint = new THREE.Color();

  palmPositions.forEach((pos, idx) => {
    const s = 0.85 + (idx % 4) * 0.12;
    const tilt = ((idx % 3) - 1) * 0.08;
    dummy.position.set(pos.x, 3.6 * s, pos.z);
    dummy.rotation.set(tilt, (idx * 1.1) % Math.PI, tilt * 0.5);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(pos.x + tilt * 2.2, 7.4 * s, pos.z + tilt * 2.2);
    dummy.rotation.set(0, (idx * 0.9) % Math.PI, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    frondInst.setMatrixAt(idx, dummy.matrix);

    tint.setHSL(0.32 + (idx % 3) * 0.02, 0.65, 0.32 + (idx % 3) * 0.04);
    frondInst.setColorAt(idx, tint);
  });
  trunkInst.computeBoundingSphere();
  frondInst.computeBoundingSphere();
  scene.add(trunkInst, frondInst);

  // 5. Stunt Ramps
  const ramps: StuntRamp[] = [
    { x: -30, z: 60, halfW: 2.8, halfL: 4.5, dirZ: -1, height: 2.1 },
    { x: 90, z: -30, halfW: 2.8, halfL: 4.5, dirZ: 1, height: 2.1 },
    { x: -90, z: -90, halfW: 2.8, halfL: 4.5, dirZ: -1, height: 2.1 },
  ];
  const rampMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.7,
    roughness: 0.35,
    metalness: 0.5,
  });
  ramps.forEach((r) => {
    const rampGeo = new THREE.BoxGeometry(r.halfW * 2, 0.4, r.halfL * 2);
    const rampMesh = new THREE.Mesh(rampGeo, rampMat);
    rampMesh.position.set(r.x, r.height * 0.42, r.z);
    rampMesh.rotation.x = r.dirZ * 0.23;
    scene.add(rampMesh);
  });

  // 6. Cash Stashes
  const stashSpots = [
    { x: -90, z: 30 },
    { x: 30, z: -90 },
    { x: 150, z: 90 },
    { x: -150, z: -30 },
    { x: 90, z: 150 },
    { x: -30, z: -150 },
  ];
  const stashMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.8,
    metalness: 0.6,
    roughness: 0.2,
  });
  const cashStashes: CashStash[] = stashSpots.map((sp, i) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), stashMat);
    box.position.y = 1.45;
    g.add(box);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.75, 24),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);
    g.position.set(sp.x, 0, sp.z);
    scene.add(g);
    return { id: `stash_${i}`, x: sp.x, z: sp.z, mesh: g, cooldown: 0 };
  });

  // 7. Mission Beacons
  const createBeacon = (colorHex: number): THREE.Group => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.1, 32),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 2.2, 30, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.y = 15;
    g.add(pillar);
    g.visible = false;
    scene.add(g);
    return g;
  };

  const missionPickupRing = createBeacon(0x22d3ee);
  const missionDropoffRing = createBeacon(0xf59e0b);

  const getDistrictName = (x: number, z: number): string => {
    if (Math.abs(x) < 48 && Math.abs(z) < 48) return 'Vice Central Plaza';
    if (x < -48 && z < -48) return 'North Marina';
    if (x > 48 && z < -48) return 'Ocean Drive Beach';
    if (x < -48 && z > 48) return 'Palm Market Quarter';
    if (x > 48 && z > 48) return 'Syndicate Heights';
    return 'Sunset Boulevard';
  };

  return {
    cityHalfSize,
    roadCoords,
    buildings,
    ramps,
    cashStashes,
    missionPickupRing,
    missionDropoffRing,
    getDistrictName,
  };
}
