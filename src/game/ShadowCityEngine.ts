import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { shadowAudio } from './audio';
import {
  animateCharacterWalk,
  buildCharacterModel,
  type CharacterRig,
} from './characterBuilder';
import { buildShadowCityWorld, type BuildingBox, type CityWorld } from './cityBuilder';
import { CAR_SPECS } from './constants';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  ActiveMission,
  CarId,
  ControlInputs,
  GameHudTelemetry,
  MissionKind,
  PlayerProgress,
  RadarBlip,
} from './types';
import { buildVehicleModel, type VehicleRig } from './vehicleBuilder';

const _camDesiredPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _forwardVec = new THREE.Vector3();

interface PoliceUnit {
  rig: VehicleRig;
  x: number;
  z: number;
  heading: number;
  speed: number;
  active: boolean;
  patrolAxis: 'x' | 'z';
  patrolDir: 1 | -1;
}

interface TrafficCar {
  rig: VehicleRig;
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
}

interface PedestrianNpc {
  rig: CharacterRig;
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  phase: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: GameHudTelemetry) => void;
  onCashEarned: (amount: number, missionCompleted: boolean) => void;
  onGameOver: (finalScore: number) => void;
  onContextLost: (lost: boolean) => void;
}

export class ShadowCityEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private world: CityWorld;
  private isSoftwareGl: boolean;

  private playerRig: VehicleRig;
  private heroRig: CharacterRig;
  private policeUnits: PoliceUnit[] = [];
  private trafficCars: TrafficCar[] = [];
  private pedestrians: PedestrianNpc[] = [];

  private progress: PlayerProgress;
  private inputs: ControlInputs = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    nitro: false,
    brake: false,
  };

  private isPlaying = false;
  private disposed = false;
  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hudEmitTimer = 0;

  // Player vehicle state
  private px = 0;
  private py = 0;
  private pz = 30;
  private vy = 0;
  private heading = 0;
  private speed = 0;
  private steerAngle = 0;
  private nitro = 100;
  private hp = 100;
  private maxHp = 100;
  private wantedStars = 0;
  private heatScore = 0;
  private evadeTimer = 0;
  private score = 0;

  // On-Foot character state
  private onFoot = false;
  private hx = 0;
  private hz = 30;
  private hHeading = 0;
  private hWalkPhase = 0;

  private activeMission: ActiveMission | null = null;
  private missionCooldown = 2.5;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private cameraShake = 0;

  private camX = 0;
  private camY = 4.6;
  private camZ = 39;
  private lookX = 0;
  private lookY = 1.1;
  private lookZ = 24;

  constructor(
    container: HTMLElement,
    initialProgress: PlayerProgress,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.progress = initialProgress;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x3b1c4a);
    this.scene.fog = new THREE.FogExp2(0x4c1d4c, 0.0038);

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.3, 480);
    this.camera.position.set(this.camX, this.camY, this.camZ);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    // Vice Golden-Hour Sunset Lighting Rig
    const hemi = new THREE.HemisphereLight(0xf9a8d4, 0x1e293b, 1.05);
    this.scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(0xfdba74, 2.2);
    sunKey.position.set(85, 70, -110);
    sunKey.castShadow = !this.isSoftwareGl;
    sunKey.shadow.mapSize.width = 1024;
    sunKey.shadow.mapSize.height = 1024;
    sunKey.shadow.camera.near = 10;
    sunKey.shadow.camera.far = 280;
    const d = 95;
    sunKey.shadow.camera.left = -d;
    sunKey.shadow.camera.right = d;
    sunKey.shadow.camera.top = d;
    sunKey.shadow.camera.bottom = -d;
    sunKey.shadow.bias = -0.0005;
    sunKey.shadow.normalBias = 0.02;
    this.scene.add(sunKey);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-70, 40, 90);
    this.scene.add(rimLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildShadowCityWorld(this.scene, this.textures, this.isSoftwareGl);

    // Player sculpted vehicle
    this.playerRig = this.createPlayerCar(
      this.progress.selectedCar,
      this.progress.carColors[this.progress.selectedCar] || '#1e293b'
    );
    this.scene.add(this.playerRig.group);

    // Undercover Hero Character for On-Foot Mode
    this.heroRig = buildCharacterModel('#0f172a', '#1e293b', this.textures.contactShadow, true);
    this.heroRig.group.visible = false;
    this.scene.add(this.heroRig.group);

    this.spawnPoliceTrafficAndPeds();

    // Subtle Bloom on Hardware GPUs
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
        0.38,
        0.4,
        0.84
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyCarStats(true);
    window.addEventListener('resize', this.handleResize);
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(width * 0.5), Math.floor(height * 0.5));
    }
  };

  private createPlayerCar(carId: CarId, colorHex: string): VehicleRig {
    const rig = buildVehicleModel(carId, colorHex, this.textures.contactShadow, true);
    rig.group.position.set(this.px, this.py, this.pz);
    rig.group.rotation.y = this.heading;
    return rig;
  }

  private spawnPoliceTrafficAndPeds(): void {
    const roadCoords = this.world.roadCoords;

    // Police Cruisers
    for (let i = 0; i < 5; i++) {
      const rig = buildVehicleModel('police', '#0f172a', this.textures.contactShadow, false);
      const axis = i % 2 === 0 ? 'x' : 'z';
      const lane = roadCoords[(i * 2 + 1) % roadCoords.length];
      const offset = ((i % 3) - 1) * 70;
      const x = axis === 'x' ? offset : lane + 4;
      const z = axis === 'z' ? offset : lane - 4;
      rig.group.position.set(x, 0, z);
      this.scene.add(rig.group);
      this.policeUnits.push({
        rig,
        x,
        z,
        heading: axis === 'x' ? Math.PI / 2 : 0,
        speed: 18,
        active: i < 2,
        patrolAxis: axis,
        patrolDir: i % 2 === 0 ? 1 : -1,
      });
    }

    // Civilian Traffic Cars
    const trafficPalette = ['#e2e8f0', '#ef4444', '#2563eb', '#f59e0b', '#0d9488', '#ec4899'];
    for (let i = 0; i < 10; i++) {
      const color = trafficPalette[i % trafficPalette.length];
      const rig = buildVehicleModel('traffic', color, this.textures.contactShadow, false);
      const axis = i % 2 === 0 ? 'x' : 'z';
      const lane = roadCoords[i % roadCoords.length];
      const dir: 1 | -1 = i % 3 === 0 ? -1 : 1;
      const posAlong = -130 + ((i * 53) % 260);
      const x = axis === 'x' ? posAlong : lane + dir * 4.2;
      const z = axis === 'z' ? posAlong : lane - dir * 4.2;
      rig.group.position.set(x, 0, z);
      this.scene.add(rig.group);
      this.trafficCars.push({
        rig,
        x,
        z,
        axis,
        dir,
        speed: 14 + (i % 4) * 2.5,
      });
    }

    // Street Sidewalk Pedestrians
    const pedJackets = ['#ec4899', '#38bdf8', '#f59e0b', '#10b981', '#f43f5e', '#a855f7'];
    const pedPants = ['#1e293b', '#334155', '#0f172a', '#475569'];
    for (let i = 0; i < 14; i++) {
      const rig = buildCharacterModel(
        pedJackets[i % pedJackets.length],
        pedPants[i % pedPants.length],
        this.textures.contactShadow,
        false
      );
      const axis = i % 2 === 0 ? 'x' : 'z';
      const roadLine = roadCoords[i % roadCoords.length] + (i % 2 === 0 ? 10.5 : -10.5);
      const along = -140 + ((i * 47) % 280);
      const x = axis === 'x' ? along : roadLine;
      const z = axis === 'z' ? along : roadLine;
      rig.group.position.set(x, 0.3, z);
      this.scene.add(rig.group);
      this.pedestrians.push({
        rig,
        x,
        z,
        axis,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 2.1 + (i % 3) * 0.45,
        phase: i * 0.9,
      });
    }
  }

  public syncProgress(nextProgress: PlayerProgress): void {
    const carChanged = nextProgress.selectedCar !== this.progress.selectedCar;
    const prevColor = this.progress.carColors[this.progress.selectedCar];
    const nextColor = nextProgress.carColors[nextProgress.selectedCar];
    this.progress = nextProgress;

    if (carChanged) {
      this.scene.remove(this.playerRig.group);
      this.playerRig = this.createPlayerCar(nextProgress.selectedCar, nextColor);
      this.scene.add(this.playerRig.group);
      this.applyCarStats(true);
    } else {
      if (prevColor !== nextColor && nextColor) {
        this.playerRig.paintMaterial.color.set(nextColor);
      }
      this.applyCarStats(false);
    }
  }

  private applyCarStats(fullHeal: boolean): void {
    const spec = CAR_SPECS[this.progress.selectedCar];
    this.maxHp = spec.maxHp + this.progress.upgrades.armor * 30;
    if (fullHeal) {
      this.hp = this.maxHp;
      this.nitro = 100;
    } else {
      this.hp = Math.min(this.maxHp, this.hp);
    }
  }

  public setInputs(next: Partial<ControlInputs>): void {
    Object.assign(this.inputs, next);
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    if (playing) {
      shadowAudio.init();
    }
  }

  public toggleEnterExitVehicle(): void {
    if (!this.isPlaying) return;
    if (!this.onFoot) {
      if (Math.abs(this.speed) > 12) {
        this.showToast('Slow down to exit car!');
        return;
      }
      this.speed = 0;
      this.onFoot = true;
      // Exit on driver left side
      const sideX = Math.cos(this.heading) * -2.2;
      const sideZ = -Math.sin(this.heading) * -2.2;
      this.hx = this.px + sideX;
      this.hz = this.pz + sideZ;
      this.hHeading = this.heading;
      this.heroRig.group.position.set(this.hx, 0, this.hz);
      this.heroRig.group.rotation.y = this.hHeading;
      this.heroRig.group.visible = true;
      this.showToast('On Foot — Press F near car to get back in');
    } else {
      const dist = Math.hypot(this.hx - this.px, this.hz - this.pz);
      if (dist <= 5.5) {
        this.onFoot = false;
        this.heroRig.group.visible = false;
        this.showToast(`Driving ${CAR_SPECS[this.progress.selectedCar].name}`);
      } else {
        this.showToast('Walk closer to your car to enter');
      }
    }
  }

  public clearHeat(): void {
    this.wantedStars = 0;
    this.heatScore = 0;
    this.evadeTimer = 0;
    this.showToast('Police Radar Spoofed — Heat Cleared');
  }

  public repairCar(): void {
    this.hp = this.maxHp;
    this.showToast('Hull Repaired to 100%');
  }

  public resetRun(): void {
    this.onFoot = false;
    this.heroRig.group.visible = false;
    this.px = 0;
    this.py = 0;
    this.pz = 30;
    this.vy = 0;
    this.speed = 0;
    this.heading = 0;
    this.hp = this.maxHp;
    this.nitro = 100;
    this.wantedStars = 0;
    this.heatScore = 0;
    this.score = 0;
    this.activeMission = null;
    this.missionCooldown = 1.5;
    this.world.missionPickupRing.visible = false;
    this.world.missionDropoffRing.visible = false;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.set(0, this.heading, 0);
  }

  public assignCustomMission(title: string, reward: number): void {
    this.spawnMission('SYNDICATE_RUN', title, reward);
    this.showToast(`New Intel: ${title} ($${reward})`);
  }

  private spawnMission(
    forcedKind?: MissionKind,
    customTitle?: string,
    customReward?: number
  ): void {
    const roadCoords = this.world.roadCoords;
    const pickCoord = () => roadCoords[Math.floor(Math.random() * roadCoords.length)];

    let px = pickCoord();
    let pz = pickCoord();
    if (Math.hypot(px - this.px, pz - this.pz) < 60) {
      px = -px || 90;
      pz = -pz || -90;
    }

    let dx = pickCoord();
    let dz = pickCoord();
    if (Math.hypot(dx - px, dz - pz) < 90) {
      dx = px > 0 ? -150 : 150;
      dz = pz > 0 ? -150 : 150;
    }

    const templates: Array<{ kind: MissionKind; title: string; desc: string; reward: number; time: number }> = [
      {
        kind: 'PACKAGE_DROP',
        title: 'Ocean Drive Pickup',
        desc: 'Collect the cyan briefcase and deliver to the amber dropzone.',
        reward: 550,
        time: 65,
      },
      {
        kind: 'VIP_ESCAPE',
        title: 'Marina Extraction',
        desc: 'Pick up the informant and shake police heat to the safehouse.',
        reward: 750,
        time: 75,
      },
      {
        kind: 'SPEED_BLITZ',
        title: 'Sunset Courier Run',
        desc: 'Reach the relay beacon and rush across Vice avenues.',
        reward: 620,
        time: 55,
      },
    ];

    const chosen = templates[Math.floor(Math.random() * templates.length)];
    const kind = forcedKind || chosen.kind;
    const reward = customReward || chosen.reward;
    const title = customTitle || chosen.title;

    this.activeMission = {
      id: `m_${Date.now()}`,
      kind,
      title,
      description: chosen.desc,
      targetX: px,
      targetZ: pz,
      stage: 'PICKUP',
      dropoffX: dx,
      dropoffZ: dz,
      reward,
      timeLeft: chosen.time,
      maxTime: chosen.time,
    };

    this.world.missionPickupRing.position.set(px, 0, pz);
    this.world.missionPickupRing.visible = true;
    this.world.missionDropoffRing.position.set(dx, 0, dz);
    this.world.missionDropoffRing.visible = false;
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.2;
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } catch {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.06, Math.max(0.004, rawDt));
    this.elapsed += dt;

    if (this.isPlaying) {
      if (this.onFoot) {
        this.updateHeroOnFoot(dt);
      } else {
        this.updatePlayerVehicle(dt);
      }
      this.updateTraffic(dt);
      this.updatePedestrians(dt);
      this.updatePolice(dt);
      this.updateMissionsAndStashes(dt);
    } else {
      const targetX = this.onFoot ? this.hx : this.px;
      const targetZ = this.onFoot ? this.hz : this.pz;
      this.camX = targetX + Math.sin(this.elapsed * 0.25) * 11;
      this.camZ = targetZ + Math.cos(this.elapsed * 0.25) * 11;
      this.camY = 4.6;
      this.camera.position.set(this.camX, this.camY, this.camZ);
      this.camera.lookAt(targetX, 1.1, targetZ);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private updateHeroOnFoot(dt: number): void {
    const turnInput = (this.inputs.left ? 1 : 0) - (this.inputs.right ? 1 : 0);
    this.hHeading += turnInput * 3.1 * dt;

    const moveDir = (this.inputs.forward ? 1 : 0) - (this.inputs.backward ? 1 : 0);
    const sprinting = this.inputs.nitro && moveDir > 0;
    const moveSpeed = moveDir === 0 ? 0 : sprinting ? 10.5 : 6.0;

    if (moveDir !== 0) {
      _forwardVec.set(-Math.sin(this.hHeading), 0, -Math.cos(this.hHeading));
      this.hx += _forwardVec.x * moveDir * moveSpeed * dt;
      this.hz += _forwardVec.z * moveDir * moveSpeed * dt;
      this.hWalkPhase += dt * (sprinting ? 14 : 9);
    }

    const limit = this.world.cityHalfSize + 18;
    this.hx = THREE.MathUtils.clamp(this.hx, -limit, limit);
    this.hz = THREE.MathUtils.clamp(this.hz, -limit, limit);

    // Building collisions for hero
    for (const b of this.world.buildings) {
      const cx = THREE.MathUtils.clamp(this.hx, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(this.hz, b.minZ, b.maxZ);
      const dx = this.hx - cx;
      const dz = this.hz - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < 0.65 * 0.65) {
        const d = Math.sqrt(distSq) || 0.001;
        this.hx += (dx / d) * (0.65 - d);
        this.hz += (dz / d) * (0.65 - d);
      }
    }

    this.heroRig.group.position.set(this.hx, 0, this.hz);
    this.heroRig.group.rotation.y = this.hHeading;
    animateCharacterWalk(this.heroRig, this.hWalkPhase, moveDir !== 0);

    // Third-person over-shoulder camera
    _forwardVec.set(-Math.sin(this.hHeading), 0, -Math.cos(this.hHeading));
    _camDesiredPos.set(
      this.hx - _forwardVec.x * 5.2,
      2.7,
      this.hz - _forwardVec.z * 5.2
    );
    _camLookTarget.set(
      this.hx + _forwardVec.x * 4.5,
      1.45,
      this.hz + _forwardVec.z * 4.5
    );

    this.camX = THREE.MathUtils.damp(this.camX, _camDesiredPos.x, 10, dt);
    this.camY = THREE.MathUtils.damp(this.camY, _camDesiredPos.y, 10, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, _camDesiredPos.z, 10, dt);
    this.lookX = THREE.MathUtils.damp(this.lookX, _camLookTarget.x, 12, dt);
    this.lookY = THREE.MathUtils.damp(this.lookY, _camLookTarget.y, 12, dt);
    this.lookZ = THREE.MathUtils.damp(this.lookZ, _camLookTarget.z, 12, dt);
    this.camera.position.set(this.camX, this.camY, this.camZ);
    this.camera.lookAt(this.lookX, this.lookY, this.lookZ);

    shadowAudio.updateContinuous(false, 0, false, this.wantedStars, 999, this.elapsed);
  }

  private updatePlayerVehicle(dt: number): void {
    const spec = CAR_SPECS[this.progress.selectedCar];
    const maxSpeed = spec.baseSpeed + this.progress.upgrades.engine * 4.5;
    const accel = spec.accel + this.progress.upgrades.engine * 3.5;
    const nitroDrainRate = 28 - this.progress.upgrades.nitro * 4;
    const nitroRegenRate = 9 + this.progress.upgrades.nitro * 2.5;

    const usingNitro =
      this.inputs.nitro &&
      this.nitro > 2 &&
      (this.inputs.forward || Math.abs(this.speed) > 4);
    const activeMaxSpeed = usingNitro ? maxSpeed * 1.36 : maxSpeed;
    const activeAccel = usingNitro ? accel * 1.75 : accel;

    if (usingNitro) {
      this.nitro = Math.max(0, this.nitro - nitroDrainRate * dt);
    } else {
      this.nitro = Math.min(100, this.nitro + nitroRegenRate * dt);
    }

    if (this.inputs.forward) {
      this.speed += activeAccel * dt;
    } else if (this.inputs.backward) {
      this.speed -= accel * 0.85 * dt;
    } else {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 2.2, dt);
    }

    if (this.inputs.brake) {
      this.speed = THREE.MathUtils.damp(this.speed, 0, 7.5, dt);
    }

    this.speed = THREE.MathUtils.clamp(this.speed, -maxSpeed * 0.42, activeMaxSpeed);

    const steerInput = (this.inputs.left ? 1 : 0) - (this.inputs.right ? 1 : 0);
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * 0.48, 12, dt);

    const speedFactor = Math.min(1, Math.abs(this.speed) / 8);
    const dirSign = this.speed >= -0.5 ? 1 : -1;
    const driftBoost = this.inputs.brake ? 1.32 : 1.0;
    this.heading += steerInput * spec.handling * speedFactor * dirSign * driftBoost * dt;

    _forwardVec.set(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    this.px += _forwardVec.x * this.speed * dt;
    this.pz += _forwardVec.z * this.speed * dt;

    const limit = this.world.cityHalfSize - 2.6;
    if (Math.abs(this.px) > limit) {
      this.px = THREE.MathUtils.clamp(this.px, -limit, limit);
      this.handleCollisionImpact(Math.abs(this.speed) * 0.28);
      this.speed *= -0.32;
    }
    if (Math.abs(this.pz) > limit) {
      this.pz = THREE.MathUtils.clamp(this.pz, -limit, limit);
      this.handleCollisionImpact(Math.abs(this.speed) * 0.28);
      this.speed *= -0.32;
    }

    this.resolveBuildingCollisions(this.world.buildings);

    let onRamp = false;
    for (const ramp of this.world.ramps) {
      if (
        Math.abs(this.px - ramp.x) < ramp.halfW + 0.8 &&
        Math.abs(this.pz - ramp.z) < ramp.halfL + 0.8 &&
        this.py < 2.6
      ) {
        onRamp = true;
        if (Math.abs(this.speed) > 16) {
          this.vy = Math.max(this.vy, Math.min(11.5, Math.abs(this.speed) * 0.25));
          this.score += 10;
        }
      }
    }

    if (this.py > 0 || this.vy > 0) {
      this.py += this.vy * dt;
      this.vy -= 24 * dt;
      if (this.py <= 0) {
        this.py = 0;
        if (this.vy < -7 && !onRamp) {
          this.cameraShake = 0.28;
          shadowAudio.playImpact(0.7);
        }
        this.vy = 0;
      }
    }

    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.heading;
    const targetRoll = -steerInput * speedFactor * 0.085;
    const targetPitch = usingNitro ? 0.035 : this.inputs.brake && this.speed > 5 ? -0.045 : 0;
    this.playerRig.group.rotation.z = THREE.MathUtils.damp(
      this.playerRig.group.rotation.z,
      targetRoll,
      10,
      dt
    );
    this.playerRig.group.rotation.x = THREE.MathUtils.damp(
      this.playerRig.group.rotation.x,
      targetPitch,
      10,
      dt
    );

    const wheelSpinDelta = (this.speed * dt) / 0.38;
    for (const w of this.playerRig.wheels) {
      w.rotation.x -= wheelSpinDelta;
    }
    for (const pivot of this.playerRig.frontSteerPivots) {
      pivot.rotation.y = this.steerAngle;
    }
    for (const flame of this.playerRig.nitroFlames) {
      flame.visible = usingNitro;
      if (usingNitro) {
        flame.scale.set(1, 1, 0.8 + Math.random() * 0.55);
      }
    }

    const kmh = Math.abs(this.speed) * 3.6;
    if (kmh > 135 && this.wantedStars === 0) {
      this.addHeat(14 * dt);
    }

    const targetFov = usingNitro ? 75 : 62 + Math.min(8, (Math.abs(this.speed) / 48) * 8);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    const camDist = 8.2 + Math.min(2.4, Math.abs(this.speed) * 0.045);
    _camDesiredPos.set(
      this.px - _forwardVec.x * camDist,
      this.py + 3.45 + Math.min(0.95, Math.abs(this.speed) * 0.015),
      this.pz - _forwardVec.z * camDist
    );
    _camLookTarget.set(
      this.px + _forwardVec.x * 7.5,
      this.py + 1.15,
      this.pz + _forwardVec.z * 7.5
    );

    this.camX = THREE.MathUtils.damp(this.camX, _camDesiredPos.x, 9, dt);
    this.camY = THREE.MathUtils.damp(this.camY, _camDesiredPos.y, 9, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, _camDesiredPos.z, 9, dt);
    this.lookX = THREE.MathUtils.damp(this.lookX, _camLookTarget.x, 12, dt);
    this.lookY = THREE.MathUtils.damp(this.lookY, _camLookTarget.y, 12, dt);
    this.lookZ = THREE.MathUtils.damp(this.lookZ, _camLookTarget.z, 12, dt);

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    }
    const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;
    const shakeY = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake : 0;

    this.camera.position.set(this.camX + shakeX, this.camY + shakeY, this.camZ);
    this.camera.lookAt(this.lookX, this.lookY, this.lookZ);
  }

  private resolveBuildingCollisions(buildings: BuildingBox[]): void {
    const carRadius = 1.65;
    for (const b of buildings) {
      const closestX = THREE.MathUtils.clamp(this.px, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(this.pz, b.minZ, b.maxZ);
      const dx = this.px - closestX;
      const dz = this.pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < carRadius * carRadius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = carRadius - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        this.px += nx * overlap;
        this.pz += nz * overlap;

        if (Math.abs(this.speed) > 9) {
          this.handleCollisionImpact(Math.abs(this.speed) * 0.22);
        }
        this.speed *= 0.45;
      }
    }
  }

  private handleCollisionImpact(damage: number): void {
    const applied = Math.max(2, Math.round(damage));
    this.hp = Math.max(0, this.hp - applied);
    this.cameraShake = Math.min(0.65, 0.18 + applied * 0.02);
    shadowAudio.playImpact(Math.min(2, applied / 8));

    if (this.hp <= 0) {
      this.isPlaying = false;
      shadowAudio.updateContinuous(false, 0, false, 0, 999, this.elapsed);
      this.callbacks.onGameOver(Math.round(this.score));
    }
  }

  private addHeat(amount: number): void {
    const prevStars = this.wantedStars;
    this.heatScore = Math.min(500, this.heatScore + amount);
    this.wantedStars = Math.min(5, Math.floor(this.heatScore / 80) + (this.heatScore > 10 ? 1 : 0));
    if (this.wantedStars > prevStars) {
      this.showToast(`Police Alert: ${this.wantedStars} Star Wanted!`);
    }
  }

  private updatePedestrians(dt: number): void {
    const limit = 165;
    for (const ped of this.pedestrians) {
      ped.phase += dt * ped.speed * 3.5;
      if (ped.axis === 'x') {
        ped.x += ped.dir * ped.speed * dt;
        if (Math.abs(ped.x) > limit) ped.dir *= -1;
        ped.rig.group.rotation.y = ped.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      } else {
        ped.z += ped.dir * ped.speed * dt;
        if (Math.abs(ped.z) > limit) ped.dir *= -1;
        ped.rig.group.rotation.y = ped.dir > 0 ? Math.PI : 0;
      }
      ped.rig.group.position.set(ped.x, 0.3, ped.z);
      animateCharacterWalk(ped.rig, ped.phase, true);
    }
  }

  private updateTraffic(dt: number): void {
    const limit = this.world.cityHalfSize - 10;
    for (const car of this.trafficCars) {
      if (car.axis === 'x') {
        car.x += car.dir * car.speed * dt;
        if (car.x > limit) car.x = -limit;
        if (car.x < -limit) car.x = limit;
        car.rig.group.rotation.y = car.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      } else {
        car.z += car.dir * car.speed * dt;
        if (car.z > limit) car.z = -limit;
        if (car.z < -limit) car.z = limit;
        car.rig.group.rotation.y = car.dir > 0 ? Math.PI : 0;
      }
      car.rig.group.position.set(car.x, 0, car.z);

      for (const w of car.rig.wheels) {
        w.rotation.x -= (car.speed * dt) / 0.36;
      }

      if (!this.onFoot) {
        const dx = this.px - car.x;
        const dz = this.pz - car.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.75 && this.py < 1.5) {
          const nx = dx / (dist || 1);
          const nz = dz / (dist || 1);
          this.px += nx * (2.8 - dist);
          this.pz += nz * (2.8 - dist);
          this.handleCollisionImpact(Math.abs(this.speed) * 0.35 + 4);
          this.addHeat(55);
          this.speed *= -0.35;
        }
      }
    }
  }

  private updatePolice(dt: number): void {
    const activeQuota = this.wantedStars === 0 ? 2 : Math.min(this.policeUnits.length, 1 + this.wantedStars);
    let nearestDist = 999;
    let inSight = false;

    const targetX = this.onFoot ? this.hx : this.px;
    const targetZ = this.onFoot ? this.hz : this.pz;
    const strobeFlip = Math.floor(this.elapsed * 7) % 2 === 0;

    this.policeUnits.forEach((cop, idx) => {
      cop.active = idx < activeQuota;
      cop.rig.group.visible = cop.active;
      if (!cop.active) return;

      if (cop.rig.policeRedLight && cop.rig.policeBlueLight && cop.rig.policePointLight) {
        const redMat = cop.rig.policeRedLight.material as THREE.MeshStandardMaterial;
        const blueMat = cop.rig.policeBlueLight.material as THREE.MeshStandardMaterial;
        redMat.emissiveIntensity = strobeFlip ? 5.0 : 0.3;
        blueMat.emissiveIntensity = strobeFlip ? 0.3 : 5.0;
        cop.rig.policePointLight.color.setHex(strobeFlip ? 0xef4444 : 0x3b82f6);
        cop.rig.policePointLight.intensity = this.wantedStars > 0 ? 11 : 3;
      }

      const dx = targetX - cop.x;
      const dz = targetZ - cop.z;
      const dist = Math.hypot(dx, dz);
      if (dist < nearestDist) nearestDist = dist;

      if (this.wantedStars > 0) {
        if (dist < 58) inSight = true;

        if (dist > 145) {
          const angle = this.heading + (Math.random() - 0.5) * 1.4;
          cop.x = THREE.MathUtils.clamp(targetX - Math.sin(angle) * 85, -165, 165);
          cop.z = THREE.MathUtils.clamp(targetZ - Math.cos(angle) * 85, -165, 165);
        }

        const desiredHeading = Math.atan2(-dx, -dz);
        let diff = desiredHeading - cop.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        cop.heading += THREE.MathUtils.clamp(diff, -2.5 * dt, 2.5 * dt);

        const chaseSpeed = 24 + this.wantedStars * 4.2;
        cop.speed = THREE.MathUtils.damp(cop.speed, chaseSpeed, 4, dt);
        cop.x += -Math.sin(cop.heading) * cop.speed * dt;
        cop.z += -Math.cos(cop.heading) * cop.speed * dt;
      } else {
        const patrolLimit = 155;
        if (cop.patrolAxis === 'x') {
          cop.x += cop.patrolDir * 16 * dt;
          if (Math.abs(cop.x) > patrolLimit) cop.patrolDir *= -1;
          cop.heading = cop.patrolDir > 0 ? -Math.PI / 2 : Math.PI / 2;
        } else {
          cop.z += cop.patrolDir * 16 * dt;
          if (Math.abs(cop.z) > patrolLimit) cop.patrolDir *= -1;
          cop.heading = cop.patrolDir > 0 ? Math.PI : 0;
        }
      }

      for (const b of this.world.buildings) {
        const cx = THREE.MathUtils.clamp(cop.x, b.minX, b.maxX);
        const cz = THREE.MathUtils.clamp(cop.z, b.minZ, b.maxZ);
        const bx = cop.x - cx;
        const bz = cop.z - cz;
        const bDistSq = bx * bx + bz * bz;
        if (bDistSq < 2.6 * 2.6) {
          const d = Math.sqrt(bDistSq) || 0.001;
          cop.x += (bx / d) * (2.6 - d);
          cop.z += (bz / d) * (2.6 - d);
        }
      }

      cop.rig.group.position.set(cop.x, 0, cop.z);
      cop.rig.group.rotation.y = cop.heading;

      if (!this.onFoot && dist < 2.9 && this.py < 1.5) {
        const nx = dx / (dist || 1);
        const nz = dz / (dist || 1);
        this.px += nx * (2.95 - dist);
        this.pz += nz * (2.95 - dist);
        this.handleCollisionImpact(8 + this.wantedStars * 2);
        this.addHeat(35);
        this.speed *= 0.55;
      }
    });

    if (this.wantedStars > 0) {
      if (!inSight) {
        this.evadeTimer += dt;
        this.heatScore = Math.max(0, this.heatScore - 16 * dt);
        if (this.heatScore <= 0) {
          this.wantedStars = 0;
          this.evadeTimer = 0;
          this.score += 150;
          this.showToast('Pursuit Evaded! +150 Score');
        } else {
          this.wantedStars = Math.min(5, Math.floor(this.heatScore / 80) + 1);
        }
      } else {
        this.evadeTimer = 0;
      }
    }

    if (!this.onFoot) {
      shadowAudio.updateContinuous(
        this.isPlaying,
        Math.abs(this.speed) / 45,
        this.inputs.nitro && this.nitro > 2,
        this.wantedStars,
        nearestDist,
        this.elapsed
      );
    }
  }

  private updateMissionsAndStashes(dt: number): void {
    const activeX = this.onFoot ? this.hx : this.px;
    const activeZ = this.onFoot ? this.hz : this.pz;

    for (const stash of this.world.cashStashes) {
      if (stash.cooldown > 0) {
        stash.cooldown = Math.max(0, stash.cooldown - dt);
        stash.mesh.visible = stash.cooldown === 0;
      } else {
        stash.mesh.rotation.y += dt * 1.8;
        const dist = Math.hypot(activeX - stash.x, activeZ - stash.z);
        if (dist < 3.4) {
          stash.cooldown = 35;
          stash.mesh.visible = false;
          this.score += 120;
          this.callbacks.onCashEarned(150, false);
          shadowAudio.playPickup();
          this.showToast('Cash Stash Collected: +$150');
        }
      }
    }

    if (!this.activeMission) {
      this.missionCooldown -= dt;
      if (this.missionCooldown <= 0) {
        this.spawnMission();
      }
      return;
    }

    const m = this.activeMission;
    m.timeLeft = Math.max(0, m.timeLeft - dt);
    if (m.timeLeft <= 0) {
      this.activeMission = null;
      this.missionCooldown = 4;
      this.world.missionPickupRing.visible = false;
      this.world.missionDropoffRing.visible = false;
      this.showToast('Mission Timer Expired — New Contract Incoming');
      return;
    }

    if (m.stage === 'PICKUP') {
      this.world.missionPickupRing.rotation.y += dt * 1.2;
      const dist = Math.hypot(activeX - m.targetX, activeZ - m.targetZ);
      if (dist < 5.5) {
        m.stage = 'DELIVER';
        this.world.missionPickupRing.visible = false;
        this.world.missionDropoffRing.visible = true;
        this.addHeat(90);
        shadowAudio.playPickup();
        this.showToast('Package Secured! Reach the Amber Dropzone');
      }
    } else {
      this.world.missionDropoffRing.rotation.y += dt * 1.2;
      const dist = Math.hypot(activeX - m.dropoffX, activeZ - m.dropoffZ);
      if (dist < 6.0) {
        const bonus = Math.round(m.timeLeft * 4);
        const total = m.reward + bonus;
        this.score += total;
        this.activeMission = null;
        this.missionCooldown = 4.5;
        this.world.missionDropoffRing.visible = false;
        shadowAudio.playMissionComplete();
        this.callbacks.onCashEarned(total, true);
        this.showToast(`Contract Complete! +$${total}`);
      }
    }
  }

  private emitHud(): void {
    const activeX = this.onFoot ? this.hx : this.px;
    const activeZ = this.onFoot ? this.hz : this.pz;
    const activeHeading = this.onFoot ? this.hHeading : this.heading;

    const blips: RadarBlip[] = [];
    for (const cop of this.policeUnits) {
      if (cop.active) {
        blips.push({ x: cop.x, z: cop.z, kind: 'police' });
      }
    }
    for (const stash of this.world.cashStashes) {
      if (stash.cooldown === 0) {
        blips.push({ x: stash.x, z: stash.z, kind: 'stash' });
      }
    }
    if (this.activeMission) {
      const tx =
        this.activeMission.stage === 'PICKUP'
          ? this.activeMission.targetX
          : this.activeMission.dropoffX;
      const tz =
        this.activeMission.stage === 'PICKUP'
          ? this.activeMission.targetZ
          : this.activeMission.dropoffZ;
      blips.push({ x: tx, z: tz, kind: 'mission' });
    }

    this.callbacks.onHudUpdate({
      speedKmh: this.onFoot ? 0 : Math.round(Math.abs(this.speed) * 3.6),
      nitro: Math.round(this.nitro),
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      wantedStars: this.wantedStars,
      heatProgress: Math.round((this.heatScore % 80) * (100 / 80)),
      inPoliceSight: this.wantedStars > 0 && this.evadeTimer < 0.4,
      playerX: activeX,
      playerZ: activeZ,
      playerHeading: activeHeading,
      activeMission: this.activeMission ? { ...this.activeMission } : null,
      blips,
      toastMessage: this.toastMessage,
      districtName: this.world.getDistrictName(activeX, activeZ),
      score: Math.round(this.score),
      onFoot: this.onFoot,
      nearVehicle: !this.onFoot || Math.hypot(this.hx - this.px, this.hz - this.pz) <= 5.5,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    shadowAudio.updateContinuous(false, 0, false, 0, 999, 0);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });

    this.composer?.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
