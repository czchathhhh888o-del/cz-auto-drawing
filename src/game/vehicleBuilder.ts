import * as THREE from 'three';
import type { CarId } from './types';

export interface VehicleRig {
  group: THREE.Group;
  wheels: THREE.Group[];
  frontSteerPivots: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  headlightBeam?: THREE.SpotLight;
  policeRedLight?: THREE.Mesh;
  policeBlueLight?: THREE.Mesh;
  policePointLight?: THREE.PointLight;
  paintMaterial: THREE.MeshPhysicalMaterial;
}

function createExtrudedBodyGeometry(
  profilePts: Array<[number, number]>,
  width: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(profilePts[0][0], profilePts[0][1]);
  for (let i = 1; i < profilePts.length; i++) {
    shape.lineTo(profilePts[i][0], profilePts[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 3,
  });

  // ExtrudeGeometry extrudes along +Z, profile X/Y. Rotate so length is along Z (front = -Z) and width centered on X!
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildVehicleModel(
  kind: CarId | 'police' | 'traffic',
  bodyHex: string,
  contactShadowTex: THREE.Texture,
  isPlayer: boolean
): VehicleRig {
  const group = new THREE.Group();
  const wheels: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const nitroFlames: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];

  const isSuv = kind === 'rhino_suv';
  const isViper = kind === 'viper_gt';
  const isPolice = kind === 'police';

  const bodyWidth = isSuv ? 2.02 : 1.84;
  const bodyLen = isSuv ? 4.55 : isViper ? 4.45 : 4.25;
  const rideHeight = isSuv ? 0.36 : 0.24;

  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(isPolice ? '#0f172a' : bodyHex),
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.4,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x0b101b,
    metalness: 0.45,
    roughness: 0.62,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x071222,
    metalness: 0.15,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.16,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.05,
    roughness: 0.88,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: isViper ? 0x06b6d4 : 0xef4444,
    emissive: isViper ? 0x0891b2 : 0x991b1b,
    emissiveIntensity: 0.8,
    metalness: 0.6,
    roughness: 0.3,
  });

  // Ground contact shadow
  const shadowGeo = new THREE.PlaneGeometry(bodyWidth * 1.55, bodyLen * 1.32);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  group.add(shadowMesh);

  // Subtle cyan underglow strip on player supercars
  if (isPlayer) {
    const glowColor = isSuv ? 0xf59e0b : 0x22d3ee;
    const underMat = new THREE.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const underPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(bodyWidth * 0.95, bodyLen * 0.78),
      underMat
    );
    underPlane.rotation.x = -Math.PI / 2;
    underPlane.position.y = 0.04;
    group.add(underPlane);
  }

  // 1. Sculpted Aerodynamic Side-Profile Extruded Body
  // Note: shape X maps to +Z (rear) when rotated +90deg around Y, and -X maps to -Z (front)
  // Wait: let's verify rotationY(PI/2): local +X -> world -Z (FRONT!), local +Z -> world +X.
  // So positive X in profile = FRONT of car (-Z), negative X = REAR of car (+Z)!
  const supercarProfile: Array<[number, number]> = [
    [-2.12, 0.14], // rear bottom diffuser
    [2.05, 0.12],  // front splitter bottom
    [2.16, 0.34],  // aggressive nose tip
    [1.45, 0.58],  // sloped hood
    [0.55, 0.72],  // cowl / base of windshield
    [-0.15, 1.12], // raked roof peak
    [-1.05, 1.06], // fastback roof end
    [-1.85, 0.76], // rear decklid
    [-2.14, 0.64], // rear tail lip
  ];

  const suvProfile: Array<[number, number]> = [
    [-2.2, 0.18],
    [2.15, 0.18],
    [2.22, 0.58],
    [1.35, 0.84],
    [0.75, 1.38],
    [-1.75, 1.36],
    [-2.15, 0.96],
    [-2.22, 0.55],
  ];

  const profile = isSuv ? suvProfile : supercarProfile;
  const bodyGeo = createExtrudedBodyGeometry(profile, bodyWidth - 0.18);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMaterial);
  bodyMesh.position.y = rideHeight;
  bodyMesh.castShadow = isPlayer;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Police white center door panel wrap
  if (isPolice) {
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      metalness: 0.2,
      roughness: 0.2,
      clearcoat: 1.0,
    });
    const doorStrip = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth + 0.03, 0.56, 1.8),
      whiteMat
    );
    doorStrip.position.set(0, rideHeight + 0.52, 0.05);
    group.add(doorStrip);
  }

  // 2. Sculpted Recessed Cabin Glass Canopy
  const cabinProfile: Array<[number, number]> = isSuv
    ? [
        [-1.62, 0.86],
        [0.85, 0.86],
        [0.62, 1.34],
        [-1.48, 1.32],
      ]
    : [
        [-1.35, 0.74],
        [0.72, 0.68],
        [-0.08, 1.13],
        [-0.95, 1.08],
      ];
  const glassGeo = createExtrudedBodyGeometry(cabinProfile, bodyWidth * 0.78);
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.y = rideHeight + 0.02;
  group.add(glassMesh);

  // 3. Carbon Side Skirts & Front Chin Splitter
  [-1, 1].forEach((side) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, bodyLen * 0.64), carbonMat);
    skirt.position.set(side * (bodyWidth * 0.5 - 0.02), rideHeight + 0.16, 0.02);
    group.add(skirt);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.18), carbonMat);
    mirror.position.set(side * (bodyWidth * 0.5 + 0.07), rideHeight + 0.78, -0.45);
    group.add(mirror);
  });

  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth + 0.08, 0.08, 0.45),
    carbonMat
  );
  splitter.position.set(0, rideHeight + 0.14, -bodyLen * 0.48);
  group.add(splitter);

  // 4. Aggressive GT Rear Wing (on sports cars & police)
  if (!isSuv && kind !== 'traffic') {
    const wingBlade = new THREE.Mesh(
      new THREE.BoxGeometry(bodyWidth * 0.96, 0.06, 0.34),
      carbonMat
    );
    wingBlade.position.set(0, rideHeight + 1.05, bodyLen * 0.44);
    wingBlade.rotation.x = 0.12;
    group.add(wingBlade);

    [-0.55, 0.55].forEach((sx) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.2), carbonMat);
      strut.position.set(sx, rideHeight + 0.88, bodyLen * 0.44);
      group.add(strut);
    });
  }

  // 5. Crisp Glowing LED Headlight Strips (Front = -Z)
  const headMat = new THREE.MeshBasicMaterial({
    color: isViper ? 0x67e8f9 : 0xfef9c3,
  });
  [-1, 1].forEach((side) => {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.12), headMat);
    lens.position.set(side * (bodyWidth * 0.33), rideHeight + 0.42, -bodyLen * 0.48);
    lens.rotation.y = side * -0.18;
    group.add(lens);
  });

  let headlightBeam: THREE.SpotLight | undefined;
  if (isPlayer) {
    headlightBeam = new THREE.SpotLight(0xe0f2fe, 24, 58, Math.PI / 4, 0.55, 1.3);
    headlightBeam.position.set(0, rideHeight + 0.6, -bodyLen * 0.44);
    const beamTarget = new THREE.Object3D();
    beamTarget.position.set(0, 0, -28);
    group.add(beamTarget);
    headlightBeam.target = beamTarget;
    group.add(headlightBeam);
  }

  // 6. Full-Width Cyber LED Taillight Bar (Rear = +Z)
  const tailBarMat = new THREE.MeshBasicMaterial({
    color: 0xff2a4b,
  });
  const tailBar = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth * 0.86, 0.08, 0.09),
    tailBarMat
  );
  tailBar.position.set(0, rideHeight + 0.62, bodyLen * 0.48);
  group.add(tailBar);
  brakeLights.push(tailBar);

  // 7. Twin Chrome Exhausts + Layered Nitro Flames
  if (isPlayer) {
    const outerFlameGeo = new THREE.ConeGeometry(0.16, 1.15, 10);
    outerFlameGeo.rotateX(Math.PI / 2);
    const outerFlameMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.85,
    });
    const innerFlameGeo = new THREE.ConeGeometry(0.08, 0.72, 8);
    innerFlameGeo.rotateX(Math.PI / 2);
    const innerFlameMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

    [-0.44, 0.44].forEach((ex) => {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.24, 12),
        alloyMat
      );
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, rideHeight + 0.2, bodyLen * 0.49);
      group.add(pipe);

      const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
      outerFlame.position.set(ex, rideHeight + 0.2, bodyLen * 0.49 + 0.62);
      const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
      innerFlame.position.z = -0.15;
      outerFlame.add(innerFlame);
      outerFlame.visible = false;
      group.add(outerFlame);
      nitroFlames.push(outerFlame);
    });
  }

  // 8. Police Roof Strobe Lightbar
  let policeRedLight: THREE.Mesh | undefined;
  let policeBlueLight: THREE.Mesh | undefined;
  let policePointLight: THREE.PointLight | undefined;
  if (isPolice) {
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.26), carbonMat);
    barBase.position.set(0, rideHeight + 1.15, -0.35);
    group.add(barBase);

    policeRedLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.13, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 3.5 })
    );
    policeRedLight.position.set(-0.3, rideHeight + 1.2, -0.35);
    group.add(policeRedLight);

    policeBlueLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.13, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 3.5 })
    );
    policeBlueLight.position.set(0.3, rideHeight + 1.2, -0.35);
    group.add(policeBlueLight);

    policePointLight = new THREE.PointLight(0xef4444, 8, 22, 2);
    policePointLight.position.set(0, rideHeight + 1.55, -0.35);
    group.add(policePointLight);
  }

  // 9. Multi-Spoke Alloy Wheels + Glowing Brake Calipers
  const wheelRadius = isSuv ? 0.45 : 0.37;
  const wheelWidth = isSuv ? 0.32 : 0.28;
  const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.64, wheelRadius * 0.64, wheelWidth + 0.02, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelRadius * 0.24, wheelRadius * 0.24, wheelWidth + 0.04, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const axleX = bodyWidth * 0.5 - 0.03;
  const frontZ = -bodyLen * 0.31;
  const rearZ = bodyLen * 0.31;

  const wheelCoords: Array<{ x: number; z: number; front: boolean }> = [
    { x: -axleX, z: frontZ, front: true },
    { x: axleX, z: frontZ, front: true },
    { x: -axleX, z: rearZ, front: false },
    { x: axleX, z: rearZ, front: false },
  ];

  wheelCoords.forEach((wc) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wc.x, wheelRadius, wc.z);

    const spinGroup = new THREE.Group();
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    const rimMesh = new THREE.Mesh(rimGeo, alloyMat);
    const hubMesh = new THREE.Mesh(hubGeo, caliperMat);
    spinGroup.add(tireMesh, rimMesh, hubMesh);

    // 5 alloy spokes
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(wheelWidth + 0.03, wheelRadius * 1.1, 0.055),
        carbonMat
      );
      spoke.rotation.x = (s * Math.PI) / 5;
      spinGroup.add(spoke);
    }

    steerPivot.add(spinGroup);
    group.add(steerPivot);
    wheels.push(spinGroup);
    if (wc.front) {
      frontSteerPivots.push(steerPivot);
    }
  });

  return {
    group,
    wheels,
    frontSteerPivots,
    nitroFlames,
    brakeLights,
    headlightBeam,
    policeRedLight,
    policeBlueLight,
    policePointLight,
    paintMaterial,
  };
}
