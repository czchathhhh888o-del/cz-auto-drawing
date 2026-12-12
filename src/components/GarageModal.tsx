import React from 'react';
import { Shield, Gauge, Flame, Wrench, X, Check } from 'lucide-react';
import { CAR_ORDER, CAR_SPECS, PAINT_SWATCHES } from '../game/constants';
import type { CarId, PlayerProgress } from '../game/types';

interface GarageModalProps {
  progress: PlayerProgress;
  currentHp: number;
  maxHp: number;
  onSelectCar: (id: CarId) => void;
  onBuyCar: (id: CarId) => void;
  onSetPaint: (id: CarId, hex: string) => void;
  onUpgrade: (part: 'engine' | 'nitro' | 'armor') => void;
  onRepair: () => void;
  onClose: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  progress,
  currentHp,
  maxHp,
  onSelectCar,
  onBuyCar,
  onSetPaint,
  onUpgrade,
  onRepair,
  onClose,
}) => {
  const activeSpec = CAR_SPECS[progress.selectedCar];
  const upgradeCost = (level: number) => (level + 1) * 450;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto scrollbar-thin rounded-2xl border border-white/15 bg-[#0B1120] shadow-2xl">
        {/* Header with generated garage backdrop */}
        <div className="relative h-40 sm:h-44 w-full overflow-hidden border-b border-white/10 bg-slate-900">
          <img
            src="/src/assets/images/shadow_garage_backdrop_1796846860370.jpg"
            alt="Underground automotive garage hideout"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/60 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5 sm:p-6">
            <div>
              <p className="text-xs font-medium text-amber-400">Underground Hideout</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Shadow Garage & Upgrades
              </h2>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-xs text-slate-400">Available Cash</div>
                <div className="font-mono-tabular text-xl font-bold text-emerald-400">
                  ${progress.cash.toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close garage"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-900/90 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* Vehicle Fleet Selection */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-white">Vehicles</h3>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono-tabular text-slate-400">
                  Hull: {currentHp}/{maxHp}
                </span>
                {currentHp < maxHp && (
                  <button
                    type="button"
                    onClick={onRepair}
                    disabled={progress.cash < 100}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Repair Hull ($100)
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {CAR_ORDER.map((id) => {
                const car = CAR_SPECS[id];
                const owned = progress.ownedCars.includes(id);
                const selected = progress.selectedCar === id;
                const canAfford = progress.cash >= car.price;
                const paint = progress.carColors[id] || car.defaultColor;

                return (
                  <div
                    key={id}
                    className={`rounded-xl border p-4 transition-colors ${
                      selected
                        ? 'border-cyan-400 bg-slate-900/90'
                        : 'border-white/10 bg-slate-900/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-display text-base font-bold text-white">{car.name}</h4>
                        <p className="text-xs text-slate-400 mt-0.5">{car.subtitle}</p>
                      </div>
                      <span
                        className="h-5 w-5 rounded border border-white/25 shrink-0"
                        style={{ backgroundColor: paint }}
                      />
                    </div>

                    <div className="mt-4 space-y-1.5 text-xs font-mono-tabular text-slate-300">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Top Speed</span>
                        <span>{Math.round(car.baseSpeed * 3.6)} km/h</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Armor HP</span>
                        <span>{car.maxHp}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Handling</span>
                        <span>{car.handling.toFixed(1)}</span>
                      </div>
                    </div>

                    <div className="mt-4">
                      {owned ? (
                        <button
                          type="button"
                          onClick={() => onSelectCar(id)}
                          disabled={selected}
                          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            selected
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                              : 'bg-slate-800 text-white hover:bg-slate-700'
                          }`}
                        >
                          {selected ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Active Vehicle
                            </>
                          ) : (
                            'Drive This Car'
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onBuyCar(id)}
                          disabled={!canAfford}
                          className="w-full rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors cursor-pointer"
                        >
                          Unlock (${car.price.toLocaleString()})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Paint & Performance Upgrades */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-white/10">
            <div>
              <h3 className="font-display text-base font-semibold text-white mb-2">
                Custom Paint — {activeSpec.name}
              </h3>
              <p className="text-xs text-slate-400 mb-3">
                Change metallic clearcoat finish at no cost.
              </p>
              <div className="flex flex-wrap gap-2.5">
                {PAINT_SWATCHES.map((swatch) => {
                  const isCurrent =
                    (progress.carColors[progress.selectedCar] || activeSpec.defaultColor) ===
                    swatch.hex;
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => onSetPaint(progress.selectedCar, swatch.hex)}
                      title={swatch.name}
                      className={`h-9 w-9 rounded-lg border-2 transition-transform cursor-pointer ${
                        isCurrent ? 'border-white scale-110' : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="font-display text-base font-semibold text-white mb-3">
                Performance Upgrades
              </h3>
              <div className="space-y-2.5">
                {(
                  [
                    {
                      key: 'engine' as const,
                      label: 'Twin-Turbo Engine',
                      desc: '+16 km/h top speed & faster launch',
                      icon: Gauge,
                    },
                    {
                      key: 'nitro' as const,
                      label: 'Nitrous Injector',
                      desc: 'Longer boost & faster recharge',
                      icon: Flame,
                    },
                    {
                      key: 'armor' as const,
                      label: 'Reinforced Chassis',
                      desc: '+30 Max Hull Integrity per tier',
                      icon: Shield,
                    },
                  ] as const
                ).map((item) => {
                  const level = progress.upgrades[item.key];
                  const maxed = level >= 3;
                  const cost = upgradeCost(level);
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/60 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="h-4 w-4 text-cyan-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {item.label} · Tier {level}/3
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{item.desc}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onUpgrade(item.key)}
                        disabled={maxed || progress.cash < cost}
                        className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {maxed ? 'Maxed' : `$${cost}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-white px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Return to Streets
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
