import type { CarId, CarSpec, PlayerProgress, UndercoverContact } from './types';

export const CAR_SPECS: Record<CarId, CarSpec> = {
  shadow_coupe: {
    id: 'shadow_coupe',
    name: 'Shadow Coupe',
    subtitle: 'Balanced Stealth Street Racer',
    price: 0,
    baseSpeed: 38,
    accel: 24,
    handling: 2.7,
    maxHp: 100,
    nitroCapacity: 100,
    defaultColor: '#1e293b',
  },
  viper_gt: {
    id: 'viper_gt',
    name: 'Viper GT',
    subtitle: 'Twin-Turbo Highway Interceptor',
    price: 1500,
    baseSpeed: 48,
    accel: 31,
    handling: 3.1,
    maxHp: 115,
    nitroCapacity: 120,
    defaultColor: '#0284c7',
  },
  rhino_suv: {
    id: 'rhino_suv',
    name: 'Rhino Armored',
    subtitle: 'Heavy Ramming Syndicate SUV',
    price: 3000,
    baseSpeed: 42,
    accel: 26,
    handling: 2.35,
    maxHp: 185,
    nitroCapacity: 110,
    defaultColor: '#b45309',
  },
};

export const CAR_ORDER: CarId[] = ['shadow_coupe', 'viper_gt', 'rhino_suv'];

export const PAINT_SWATCHES = [
  { name: 'Obsidian Slate', hex: '#1e293b' },
  { name: 'Electric Cyan', hex: '#0284c7' },
  { name: 'Crimson Fury', hex: '#dc2626' },
  { name: 'Amber Gold', hex: '#d97706' },
  { name: 'Emerald Stealth', hex: '#059669' },
  { name: 'Pearl Silver', hex: '#94a3b8' },
];

export const UNDERCOVER_CONTACTS: UndercoverContact[] = [
  {
    id: 'vikram',
    name: 'Vikram "Ghost"',
    codename: 'INFORMANT-01',
    role: 'Street Intel & Police Routes',
    accent: '#06b6d4',
    greeting:
      'Signal encrypted hai. Police patrols Main Boulevard par tight hain — bolo kya chahiye, shortcut ya naya kaam?',
  },
  {
    id: 'zara',
    name: 'Agent Zara',
    codename: 'NET-HANDLER',
    role: 'Police Comms & Heat Clearance',
    accent: '#f59e0b',
    greeting:
      'Channel secure. Main police radar spoof kar sakti hoon ($250) ya tumhein covert intel run bhej sakti hoon.',
  },
  {
    id: 'malik',
    name: 'Don Malik',
    codename: 'SYNDICATE-BOSS',
    role: 'High-Stakes Smuggling Runs',
    accent: '#ef4444',
    greeting:
      'Shadow driver, agar gaari tez hai aur dil mazboot hai to mere paas high-cash drops hain. Batao ready ho?',
  },
];

const STORAGE_KEY = 'shadow_city_save_v1';

export const DEFAULT_PROGRESS: PlayerProgress = {
  cash: 450,
  ownedCars: ['shadow_coupe'],
  selectedCar: 'shadow_coupe',
  carColors: {
    shadow_coupe: CAR_SPECS.shadow_coupe.defaultColor,
    viper_gt: CAR_SPECS.viper_gt.defaultColor,
    rhino_suv: CAR_SPECS.rhino_suv.defaultColor,
  },
  upgrades: {
    engine: 0,
    nitro: 0,
    armor: 0,
  },
  completedMissions: 0,
  bestScore: 0,
};

export function loadPlayerProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      cash: typeof parsed.cash === 'number' ? Math.max(0, parsed.cash) : DEFAULT_PROGRESS.cash,
      ownedCars: Array.isArray(parsed.ownedCars) && parsed.ownedCars.length > 0
        ? (parsed.ownedCars as CarId[])
        : ['shadow_coupe'],
      selectedCar: parsed.selectedCar && CAR_SPECS[parsed.selectedCar]
        ? parsed.selectedCar
        : 'shadow_coupe',
      carColors: {
        ...DEFAULT_PROGRESS.carColors,
        ...(parsed.carColors || {}),
      },
      upgrades: {
        engine: Math.min(3, Math.max(0, Number(parsed.upgrades?.engine ?? 0))),
        nitro: Math.min(3, Math.max(0, Number(parsed.upgrades?.nitro ?? 0))),
        armor: Math.min(3, Math.max(0, Number(parsed.upgrades?.armor ?? 0))),
      },
      completedMissions: Number(parsed.completedMissions ?? 0),
      bestScore: Number(parsed.bestScore ?? 0),
    };
  } catch {
    return structuredClone(DEFAULT_PROGRESS);
  }
}

export function savePlayerProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}
