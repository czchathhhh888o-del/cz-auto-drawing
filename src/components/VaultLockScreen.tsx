import React, { useState } from 'react';
import { Delete, Lock, ShieldAlert, Unlock, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useBackHandler } from '../lib/backHandler';
import { CZLogo } from './CZLogo';

export interface VaultConfig {
  enabled: boolean;
  pinHash: string;
  decoyHash: string;
  lockedPeerUids: string[];
  antiScreenshot: boolean;
  ghostMode: boolean;
  notificationsEnabled: boolean;
}

const STORAGE_KEY = 'cz_vault_config_v1';

export function hashPin(pin: string): string {
  // Simple salted deterministic hash for local PIN vault (no plaintext storage)
  let h = 2166136261;
  const salted = `CZ_VAULT_${pin}_9401`;
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function getVaultConfig(): VaultConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<VaultConfig>;
      return {
        enabled: Boolean(p.enabled && p.pinHash),
        pinHash: String(p.pinHash || ''),
        decoyHash: String(p.decoyHash || ''),
        lockedPeerUids: Array.isArray(p.lockedPeerUids) ? p.lockedPeerUids : [],
        antiScreenshot: Boolean(p.antiScreenshot),
        ghostMode: Boolean(p.ghostMode),
        notificationsEnabled: p.notificationsEnabled !== false,
      };
    }
  } catch {
    // ignore
  }
  return {
    enabled: false,
    pinHash: '',
    decoyHash: '',
    lockedPeerUids: [],
    antiScreenshot: false,
    ghostMode: false,
    notificationsEnabled: true,
  };
}

export function saveVaultConfig(next: VaultConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export const VaultLockScreen: React.FC<{
  title?: string;
  subtitle?: string;
  pinHash: string;
  decoyHash?: string;
  allowCancel?: boolean;
  onCancel?: () => void;
  onUnlock: (isDecoy: boolean) => void;
}> = ({
  title = 'CZ Vault Locked',
  subtitle = 'Enter your 4-digit PIN to unlock',
  pinHash,
  decoyHash = '',
  allowCancel = false,
  onCancel,
  onUnlock,
}) => {
  const [digits, setDigits] = useState('');
  const [shake, setShake] = useState(false);

  useBackHandler(Boolean(allowCancel && onCancel), () => onCancel?.());

  const handleDigit = (d: string) => {
    if (digits.length >= 4) return;
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      const h = hashPin(next);
      if (h === pinHash) {
        setDigits('');
        onUnlock(false);
      } else if (decoyHash && h === decoyHash) {
        setDigits('');
        onUnlock(true);
      } else {
        setShake(true);
        window.setTimeout(() => {
          setShake(false);
          setDigits('');
        }, 420);
      }
    }
  };

  return (
    <div
      data-no-tab-swipe="true"
      className="fixed inset-0 z-50 bg-[#070709] text-white flex flex-col items-center justify-center p-6 select-none"
    >
      {allowCancel && onCancel && (
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel unlock"
          className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      <div className="max-w-xs w-full flex flex-col items-center space-y-6">
        <CZLogo size={64} className="rounded-2xl shadow-lg shadow-[#D4AF37]/20" />
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-[#F3D578] font-bold">
            <Lock className="w-3.5 h-3.5" />
            <span>{title}</span>
          </div>
          <p className="text-xs text-[#A1A1AA]">{subtitle}</p>
        </div>

        <motion.div
          animate={shake ? { x: [-10, 10, -8, 8, 0] } : { x: 0 }}
          transition={{ duration: 0.35 }}
          className="flex items-center gap-4 py-2"
        >
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`w-4 h-4 rounded-full border-2 transition-all ${
                i < digits.length
                  ? 'bg-[#D4AF37] border-[#D4AF37] scale-110'
                  : shake
                  ? 'border-red-500'
                  : 'border-white/30'
              }`}
            />
          ))}
        </motion.div>

        <div className="grid grid-cols-3 gap-3.5 w-full max-w-[260px]">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map(
            (key, idx) => {
              if (!key) return <div key={idx} />;
              if (key === 'del') {
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDigits((d) => d.slice(0, -1))}
                    aria-label="Backspace"
                    className="h-15 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    <Delete className="w-5 h-5 text-[#A1A1AA]" />
                  </button>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleDigit(key)}
                  className="h-15 rounded-2xl bg-[#141419] hover:bg-[#1E1A0F] border border-[#D4AF37]/20 text-xl font-bold flex items-center justify-center cursor-pointer active:scale-95"
                >
                  {key}
                </button>
              );
            }
          )}
        </div>
      </div>
    </div>
  );
};

export const PinSetupModal: React.FC<{
  vault: VaultConfig;
  onSave: (next: VaultConfig) => void;
  onClose: () => void;
}> = ({ vault, onSave, onClose }) => {
  const [pin, setPin] = useState('');
  const [decoyPin, setDecoyPin] = useState('');
  const [err, setErr] = useState('');

  useBackHandler(true, onClose);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
      setErr('Main PIN must be exactly 4 digits.');
      return;
    }
    if (decoyPin && !/^\d{4}$/.test(decoyPin)) {
      setErr('Decoy PIN must be 4 digits (or leave blank).');
      return;
    }
    if (decoyPin && decoyPin === pin) {
      setErr('Decoy PIN must be different from Main PIN.');
      return;
    }
    onSave({
      ...vault,
      enabled: true,
      pinHash: hashPin(pin),
      decoyHash: decoyPin ? hashPin(decoyPin) : '',
    });
    onClose();
  };

  return (
    <div
      data-no-tab-swipe="true"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full sm:max-w-md bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-[#2A261C] overflow-hidden shadow-2xl"
      >
        <div className="px-4 py-3.5 bg-[#0A0A0C] text-white flex items-center justify-between border-b border-[#D4AF37]/25">
          <div className="flex items-center gap-2">
            <Unlock className="w-4 h-4 text-[#F3D578]" />
            <h3 className="text-sm font-bold">App Vault &amp; Decoy PIN</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA] mb-1">
              4-Digit Main Vault PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              placeholder="e.g. 1234"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D] text-base font-mono-uid tracking-[0.4em] text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA] mb-1">
              Optional 4-Digit Decoy PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="Hides locked secret chats cleanly"
              value={decoyPin}
              onChange={(e) =>
                setDecoyPin(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D] text-base font-mono-uid tracking-[0.4em] text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#78716C] dark:text-[#A1A1AA] flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              Entering the Decoy PIN opens CZ Chat with locked chats hidden.
            </p>
          </div>

          {err && <p className="text-xs text-red-500">{err}</p>}

          <div className="flex gap-2">
            {vault.enabled && (
              <button
                type="button"
                onClick={() => {
                  onSave({
                    ...vault,
                    enabled: false,
                    pinHash: '',
                    decoyHash: '',
                  });
                  onClose();
                }}
                className="flex-1 min-h-[44px] rounded-xl border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer"
              >
                Disable PIN Lock
              </button>
            )}
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
            >
              Save Vault PIN
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
