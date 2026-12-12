import * as THREE from 'three';

export interface CharacterRig {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

export function buildCharacterModel(
  jacketHex: string,
  pantsHex: string,
  contactShadowTex: THREE.Texture,
  isHero: boolean
): CharacterRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.68 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jacketHex),
    roughness: 0.55,
    metalness: 0.12,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pantsHex),
    roughness: 0.8,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const glassesMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    metalness: 0.85,
    roughness: 0.12,
  });

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  // Torso (jacket)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.28), jacketMat);
  torso.position.y = 1.12;
  torso.castShadow = isHero;
  group.add(torso);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.3), skinMat);
  head.position.y = 1.61;
  head.castShadow = isHero;
  group.add(head);

  // Hair cap
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.32), hairMat);
  hair.position.y = 1.75;
  group.add(hair);

  // Aviator sunglasses on hero
  if (isHero) {
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.06), glassesMat);
    shades.position.set(0, 1.63, -0.15);
    group.add(shades);
  }

  // Arms (pivoted at shoulder)
  const armGeo = new THREE.BoxGeometry(0.16, 0.56, 0.16);
  armGeo.translate(0, -0.24, 0);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 1.38, 0);
  leftArm.add(new THREE.Mesh(armGeo, jacketMat));
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 1.38, 0);
  rightArm.add(new THREE.Mesh(armGeo, jacketMat));
  group.add(rightArm);

  // Legs (pivoted at hip)
  const legGeo = new THREE.BoxGeometry(0.2, 0.74, 0.2);
  legGeo.translate(0, -0.37, 0);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.78, 0);
  leftLeg.add(new THREE.Mesh(legGeo, pantsMat));
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.78, 0);
  rightLeg.add(new THREE.Mesh(legGeo, pantsMat));
  group.add(rightLeg);

  return { group, leftArm, rightArm, leftLeg, rightLeg };
}

export function animateCharacterWalk(
  rig: CharacterRig,
  walkPhase: number,
  moving: boolean
): void {
  const amp = moving ? 0.65 : 0;
  rig.leftLeg.rotation.x = Math.sin(walkPhase) * amp;
  rig.rightLeg.rotation.x = -Math.sin(walkPhase) * amp;
  rig.leftArm.rotation.x = -Math.sin(walkPhase) * amp * 0.75;
  rig.rightArm.rotation.x = Math.sin(walkPhase) * amp * 0.75;
}
