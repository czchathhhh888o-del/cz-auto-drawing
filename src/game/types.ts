export type GameScreenState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GARAGE' | 'COMMS' | 'GAME_OVER';

export type CarId = 'shadow_coupe' | 'viper_gt' | 'rhino_suv';

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  price: number;
  baseSpeed: number; // m/s
  accel: number;
  handling: number;
  maxHp: number;
  nitroCapacity: number;
  defaultColor: string;
}

export interface PlayerProgress {
  cash: number;
  ownedCars: CarId[];
  selectedCar: CarId;
  carColors: Record<CarId, string>;
  upgrades: {
    engine: number; // 0..3
    nitro: number; // 0..3
    armor: number; // 0..3
  };
  completedMissions: number;
  bestScore: number;
}

export type MissionKind = 'PACKAGE_DROP' | 'VIP_ESCAPE' | 'SPEED_BLITZ' | 'SYNDICATE_RUN';

export interface ActiveMission {
  id: string;
  kind: MissionKind;
  title: string;
  description: string;
  targetX: number;
  targetZ: number;
  stage: 'PICKUP' | 'DELIVER';
  dropoffX: number;
  dropoffZ: number;
  reward: number;
  timeLeft: number;
  maxTime: number;
}

export interface RadarBlip {
  x: number;
  z: number;
  kind: 'police' | 'mission' | 'stash' | 'traffic';
}

export interface GameHudTelemetry {
  speedKmh: number;
  nitro: number; // 0..100
  hp: number;
  maxHp: number;
  wantedStars: number; // 0..5
  heatProgress: number; // 0..100 (progress toward cooling down or next star)
  inPoliceSight: boolean;
  playerX: number;
  playerZ: number;
  playerHeading: number; // radians
  activeMission: ActiveMission | null;
  blips: RadarBlip[];
  toastMessage: string | null;
  districtName: string;
  score: number;
  onFoot: boolean;
  nearVehicle: boolean;
}

export interface ControlInputs {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  nitro: boolean;
  brake: boolean;
}

export interface UndercoverContact {
  id: 'vikram' | 'zara' | 'malik';
  name: string;
  codename: string;
  role: string;
  accent: string;
  greeting: string;
}

export interface CommsMessage {
  id: string;
  role: 'user' | 'contact';
  text: string;
  actionTag?: string;
}
