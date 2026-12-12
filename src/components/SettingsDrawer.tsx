import React, { useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  Copy,
  EyeOff,
  FileText,
  Lock,
  LogOut,
  Moon,
  Palette,
  Rocket,
  Share2,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  SmilePlus,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { compressImageFile } from '../lib/api';
import { useBackHandler } from '../lib/backHandler';
import { unblockUser, updateMyProfile } from '../lib/czStore';
import type { BlockedUserItem, ChatWallpaper, SelfUser } from '../types';
import { Avatar } from './Avatar';
import { PWAInstallButton } from './PWAInstallButton';
import { PinSetupModal, type VaultConfig } from './VaultLockScreen';

interface SettingsDrawerProps {
  selfUser: SelfUser;
  blockedUsers: BlockedUserItem[];
  darkMode: boolean;
  wallpaper: ChatWallpaper;
  vaultConfig: VaultConfig;
  onUpdateVault: (next: VaultConfig) => void;
  onToggleDarkMode: () => void;
  onChangeWallpaper: (w: ChatWallpaper) => void;
  onProfileUpdated: (user: SelfUser) => void;
  onRefreshFriends: () => void;
  onLogout: () => void;
  onOpenPlayStoreKit?: () => void;
  onOpenLegal?: (doc: 'privacy' | 'terms' | 'delete-account') => void;
  onClose: () => void;
}

const WALLPAPERS: Array<{ id: ChatWallpaper; label: string; swatch: string }> = [
  { id: 'doodle', label: 'Royal Alabaster', swatch: 'linear-gradient(135deg, #ffffff 0%, #f5ecd4 55%, #d4af37 100%)' },
  { id: 'emerald', label: 'Royal Gold', swatch: 'linear-gradient(135deg, #f8e294 0%, #d4af37 55%, #7c5808 100%)' },
  { id: 'slate', label: 'Obsidian Pearl', swatch: 'linear-gradient(135deg, #fafafa 0%, #a1a1aa 50%, #101014 100%)' },
  { id: 'sand', label: 'Champagne Silk', swatch: 'linear-gradient(135deg, #fbf7ee 0%, #e7d49c 100%)' },
];

const ABOUT_PRESETS = [
  'Hey there! I am using CZ Chat.',
  'Available',
  'Busy — text only',
  'At work',
];

const MOOD_PRESETS = [
  '',
  '🎧 Music',
  '☕ Chai Time',
  '🎮 Gaming',
  '💼 Busy',
  '✈️ Traveling',
  '🔥 Hyped',
];

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  selfUser,
  blockedUsers,
  darkMode,
  wallpaper,
  vaultConfig,
  onUpdateVault,
  onToggleDarkMode,
  onChangeWallpaper,
  onProfileUpdated,
  onRefreshFriends,
  onLogout,
  onOpenPlayStoreKit,
  onOpenLegal,
  onClose,
}) => {
  const [displayName, setDisplayName] = useState(selfUser.displayName);
  const [about, setAbout] = useState(selfUser.about);
  const [mood, setMood] = useState(selfUser.mood || '');
  const [avatarUrl, setAvatarUrl] = useState(selfUser.avatarUrl);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [showPinSetup, setShowPinSetup] = useState(false);

  useBackHandler(true, onClose);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 360, 0.72);
      if (compressed.length > 440_000) {
        const smaller = await compressImageFile(file, 256, 0.6);
        setAvatarUrl(smaller);
      } else {
        setAvatarUrl(compressed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process photo.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const updated = await updateMyProfile(selfUser, {
        displayName: displayName.trim(),
        about: about.trim(),
        mood: mood.trim(),
        avatarUrl,
      });
      onProfileUpdated(updated);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (peerAuthUid: string) => {
    try {
      await unblockUser(selfUser.authUid, peerAuthUid);
      onRefreshFriends();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unblock user.');
    }
  };

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(selfUser.uid);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleShareUid = async () => {
    const shareText = `Add me on CZ Chat! My UID: ${selfUser.uid}\n${window.location.origin}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'My CZ Chat UID', text: shareText });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyUid();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-start"
    >
      <motion.div
        initial={{ x: '-100%' }}
        animate={{ x: 0 }}
        exit={{ x: '-100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 320 }}
        className="w-full max-w-md h-full bg-white dark:bg-[#101014] flex flex-col shadow-2xl border-r border-neutral-200 dark:border-[#2A261C]"
      >
        <div className="h-[60px] px-4 bg-[#0A0A0C] text-white flex items-center justify-between shrink-0 border-b border-[#D4AF37]/25">
          <h2 className="text-base font-bold">Profile &amp; Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-5 space-y-6">
          {/* Avatar + UID */}
          <div className="p-5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B0B0E] border border-neutral-200/80 dark:border-[#2A261C] flex flex-col items-center gap-3">
            <div className="relative">
              <Avatar
                name={displayName || selfUser.displayName}
                color={selfUser.avatarColor}
                avatarUrl={avatarUrl}
                size="xl"
                ring="unseen"
              />
              <label
                title="Change profile photo"
                className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] flex items-center justify-center shadow-md cursor-pointer border-2 border-white dark:border-[#0B0B0E]"
              >
                <Camera className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleAvatarUpload(e)}
                />
              </label>
            </div>

            <div className="text-center">
              <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                {selfUser.email}
              </p>
              <div className="mt-1.5 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyUid()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#17171D] border border-neutral-200/80 dark:border-[#D4AF37]/30 text-sm font-bold font-mono-uid text-[#9A6F07] dark:text-[#E5C158] cursor-pointer"
                >
                  <span>{selfUser.uid}</span>
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareUid()}
                  aria-label="Share UID"
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-white dark:bg-[#17171D] border border-neutral-200/80 dark:border-[#D4AF37]/30 text-[#9A6F07] dark:text-[#E5C158] flex items-center justify-center cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Profile Form */}
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA] mb-1">
                Display Name
              </label>
              <input
                type="text"
                maxLength={40}
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA] mb-1">
                About
              </label>
              <input
                type="text"
                maxLength={140}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ABOUT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAbout(preset)}
                    className="px-2.5 py-1 rounded-lg bg-[#F4F2EC] dark:bg-[#17171D] text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] hover:text-[#9A6F07] dark:hover:text-[#E5C158] cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA] mb-1.5">
                <SmilePlus className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158]" />
                Mood Bubble (Friends see this)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_PRESETS.map((m) => (
                  <button
                    key={m || 'none'}
                    type="button"
                    onClick={() => setMood(m)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      mood === m
                        ? 'bg-[#D4AF37] text-[#09090B]'
                        : 'bg-[#F4F2EC] dark:bg-[#17171D] text-[#57534E] dark:text-[#A1A1AA]'
                    }`}
                  >
                    {m || 'Clear Mood'}
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="text-xs text-red-600">{error}</p>}

            <motion.button
              type="submit"
              whileTap={{ scale: 0.985 }}
              disabled={saving}
              className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold shadow-md shadow-[#D4AF37]/20 cursor-pointer"
            >
              {saving ? 'Saving...' : savedToast ? 'Profile Saved' : 'Save Profile'}
            </motion.button>
          </form>

          {/* Privacy & Security Vault Suite */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#9A6F07] dark:text-[#E5C158]">
              Privacy &amp; Security Vault
            </p>

            <button
              type="button"
              onClick={() => setShowPinSetup(true)}
              className="w-full p-3 rounded-xl bg-[#FAF8F2] dark:bg-[#17171D] border border-neutral-200 dark:border-[#2A261C] flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                <div>
                  <p className="text-xs font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    App &amp; Secret Chat PIN + Decoy PIN
                  </p>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                    {vaultConfig.enabled
                      ? 'Active · Protects app & locked chats'
                      : 'Tap to set 4-digit PIN & decoy PIN'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                  vaultConfig.enabled
                    ? 'bg-[#D4AF37] text-[#09090B]'
                    : 'bg-neutral-200 dark:bg-neutral-800 text-[#57534E] dark:text-[#A1A1AA]'
                }`}
              >
                {vaultConfig.enabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF8F2] dark:bg-[#17171D] border border-neutral-200 dark:border-[#2A261C]">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                <div>
                  <p className="text-xs font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Anti-Screenshot Guard
                  </p>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                    Blocks screenshots &amp; screen recording
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={vaultConfig.antiScreenshot}
                onClick={() =>
                  onUpdateVault({
                    ...vaultConfig,
                    antiScreenshot: !vaultConfig.antiScreenshot,
                  })
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer flex items-center ${
                  vaultConfig.antiScreenshot
                    ? 'bg-[#D4AF37] justify-end'
                    : 'bg-neutral-300 dark:bg-neutral-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF8F2] dark:bg-[#17171D] border border-neutral-200 dark:border-[#2A261C]">
              <div className="flex items-center gap-2.5">
                <EyeOff className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                <div>
                  <p className="text-xs font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Ghost Mode
                  </p>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                    Hide online status, typing &amp; story views
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={vaultConfig.ghostMode}
                onClick={() =>
                  onUpdateVault({
                    ...vaultConfig,
                    ghostMode: !vaultConfig.ghostMode,
                  })
                }
                className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer flex items-center ${
                  vaultConfig.ghostMode
                    ? 'bg-[#D4AF37] justify-end'
                    : 'bg-neutral-300 dark:bg-neutral-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF8F2] dark:bg-[#17171D] border border-neutral-200 dark:border-[#2A261C]">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                <div>
                  <p className="text-xs font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Message &amp; Call Notifications
                  </p>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                    Alert bar notifications for incoming chats
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={vaultConfig.notificationsEnabled}
                onClick={() => {
                  const nextVal = !vaultConfig.notificationsEnabled;
                  if (nextVal && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                    void Notification.requestPermission().catch(() => {});
                  }
                  onUpdateVault({
                    ...vaultConfig,
                    notificationsEnabled: nextVal,
                  });
                }}
                className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer flex items-center ${
                  vaultConfig.notificationsEnabled
                    ? 'bg-[#D4AF37] justify-end'
                    : 'bg-neutral-300 dark:bg-neutral-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
            </div>
          </div>

          {/* Appearance */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {darkMode ? (
                  <Moon className="w-5 h-5 text-[#F3D578]" />
                ) : (
                  <Sun className="w-5 h-5 text-[#9A6F07]" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Dark Theme
                  </p>
                  <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                    Switch between light and dark mode
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={darkMode}
                aria-label="Toggle dark theme"
                onClick={onToggleDarkMode}
                className={`w-14 h-8 rounded-full p-1 transition-colors cursor-pointer flex items-center ${
                  darkMode
                    ? 'bg-[#D4AF37] justify-end'
                    : 'bg-neutral-300 justify-start'
                }`}
              >
                <motion.span
                  layout
                  transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                  className="w-6 h-6 rounded-full bg-white shadow-sm flex items-center justify-center"
                >
                  {darkMode ? (
                    <Moon className="w-3.5 h-3.5 text-[#09090B]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#9A6F07]" />
                  )}
                </motion.span>
              </button>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <Palette className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                <span className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                  Chat Wallpaper
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {WALLPAPERS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onChangeWallpaper(w.id)}
                    className={`min-h-[48px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition-all ${
                      wallpaper === w.id
                        ? 'border-[#D4AF37] bg-[#FAF2D6]/70 dark:bg-[#1E1A0F] ring-2 ring-[#D4AF37]/30 text-[#0B0B0E] dark:text-[#FAFAFA]'
                        : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-[#17171D] text-[#0B0B0E] dark:text-[#FAFAFA]'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-lg border border-black/15 shrink-0"
                      style={{ background: w.swatch }}
                    />
                    <span className="truncate">{w.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Blocked Contacts */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
            <div className="flex items-center gap-2">
              <ShieldBan className="w-4 h-4 text-[#57534E] dark:text-[#A1A1AA]" />
              <span className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                Blocked Users ({blockedUsers.length})
              </span>
            </div>
            {blockedUsers.length === 0 ? (
              <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                No blocked contacts.
              </p>
            ) : (
              <div className="space-y-2">
                {blockedUsers.map((b) => (
                  <div
                    key={b.blockId}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF8F2] dark:bg-[#17171D]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate text-[#0B0B0E] dark:text-[#FAFAFA]">
                        {b.user.displayName}
                      </p>
                      <p className="text-[11px] font-mono-uid text-[#57534E] dark:text-[#A1A1AA]">
                        {b.user.uid}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleUnblock(b.user.authUid)}
                      className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#101014] border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158] cursor-pointer shrink-0"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Install PWA + Play Store Publish Kit + Legal + Logout */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
            <PWAInstallButton variant="full" />

            {onOpenPlayStoreKit && (
              <button
                type="button"
                onClick={onOpenPlayStoreKit}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#0A0A0C] hover:bg-[#141419] border border-[#D4AF37]/40 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Rocket className="w-4 h-4 text-[#F3D578]" />
                <span>Download APK &amp; Play Store Kit</span>
              </button>
            )}

            {onOpenLegal && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="min-h-[40px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF8F2] dark:bg-[#17171D] text-xs font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158]" />
                  <span>Privacy Policy</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="min-h-[40px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF8F2] dark:bg-[#17171D] text-xs font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158]" />
                  <span>Terms</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[46px] rounded-xl border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Log Out
            </button>

            {onOpenLegal && (
              <button
                type="button"
                onClick={() => onOpenLegal('delete-account')}
                className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-red-600/80 dark:text-red-400/80 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Account &amp; Data</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>

      {showPinSetup && (
        <PinSetupModal
          vault={vaultConfig}
          onSave={onUpdateVault}
          onClose={() => setShowPinSetup(false)}
        />
      )}
    </motion.div>
  );
};
