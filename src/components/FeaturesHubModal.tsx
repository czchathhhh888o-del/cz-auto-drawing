import React, { useMemo, useState } from 'react';
import {
  Bell,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  Ghost,
  Languages,
  Lock,
  MessageCircle,
  Mic,
  Moon,
  Paintbrush,
  Palette,
  Phone,
  QrCode,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  SmilePlus,
  Sparkles,
  Timer,
  Trash2,
  Users,
  Volume2,
  Wand2,
  X,
  Zap,
  BarChart3,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useBackHandler } from '../lib/backHandler';
import { playSoundboardClip, SOUNDBOARD_CLIPS, type SoundClipId } from '../lib/funAudio';
import type { ChatHubTool } from '../types';
import type { RainEffectKind } from './ChatFunTools';
import type { VaultConfig } from './VaultLockScreen';

type FeatureCategory = 'all' | 'privacy' | 'fun' | 'voice' | 'social';

interface FeaturesHubModalProps {
  vaultConfig: VaultConfig;
  darkMode: boolean;
  hasChatsOrFriends: boolean;
  activeChatName?: string;
  onUpdateVault: (next: VaultConfig) => void;
  onToggleDarkMode: () => void;
  onOpenPinSetup: () => void;
  onOpenAddFriend: () => void;
  onOpenCreateGroup: () => void;
  onOpenSettings: () => void;
  onOpenUpdatesTab: () => void;
  onOpenCallsTab: () => void;
  onTestRain: (kind: RainEffectKind) => void;
  onLaunchChatTool: (tool: ChatHubTool) => void;
  onClose: () => void;
}

interface FeatureEntry {
  id: string;
  category: Exclude<FeatureCategory, 'all'>;
  name: string;
  description: string;
  location: string;
  icon: React.ComponentType<{ className?: string }>;
  kind: 'toggle' | 'action' | 'sound-preview';
  checked?: boolean;
  actionLabel?: string;
  onToggle?: () => void;
  onAction?: () => void;
}

const CATEGORY_TABS: Array<{ id: FeatureCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'fun', label: 'Fun & Games' },
  { id: 'voice', label: 'Voice & Translate' },
  { id: 'social', label: 'Social & Groups' },
];

export const FeaturesHubModal: React.FC<FeaturesHubModalProps> = ({
  vaultConfig,
  darkMode,
  hasChatsOrFriends,
  activeChatName,
  onUpdateVault,
  onToggleDarkMode,
  onOpenPinSetup,
  onOpenAddFriend,
  onOpenCreateGroup,
  onOpenSettings,
  onOpenUpdatesTab,
  onOpenCallsTab,
  onTestRain,
  onLaunchChatTool,
  onClose,
}) => {
  const [category, setCategory] = useState<FeatureCategory>('all');
  const [query, setQuery] = useState('');
  const [soundIdx, setSoundIdx] = useState(0);
  const [lastPlayedLabel, setLastPlayedLabel] = useState('');

  useBackHandler(true, onClose);

  const chatActionSuffix = hasChatsOrFriends
    ? activeChatName
      ? activeChatName
      : 'Chat'
    : 'Add Friend';

  const features: FeatureEntry[] = useMemo(
    () => [
      // --- PRIVACY & SECURITY ---
      {
        id: 'vault-pin',
        category: 'privacy',
        name: 'App Lock & Secret Chat PIN',
        description:
          'Poore app ya kisi khaas chat par 4-digit PIN lock lagayein taake koi aur aapke messages na dekh sake.',
        location: vaultConfig.enabled
          ? 'Active — PIN lock ON hai'
          : 'Settings > Privacy Vault',
        icon: Lock,
        kind: 'action',
        actionLabel: vaultConfig.enabled ? 'Edit PIN' : 'Setup PIN',
        onAction: onOpenPinSetup,
      },
      {
        id: 'decoy-pin',
        category: 'privacy',
        name: 'Decoy PIN (Fake Mode)',
        description:
          'Agar koi zabardasti PIN maange to Decoy PIN daalein — locked chats chup jayengi aur saaf chat list dikhegi.',
        location: vaultConfig.decoyHash
          ? 'Active — Decoy PIN set hai'
          : 'Vault PIN Setup ke andar',
        icon: ShieldCheck,
        kind: 'action',
        actionLabel: vaultConfig.decoyHash ? 'Update' : 'Set Decoy',
        onAction: onOpenPinSetup,
      },
      {
        id: 'anti-screenshot',
        category: 'privacy',
        name: 'Anti-Screenshot Guard',
        description:
          'Android app mein screenshot lena aur screen recording karna block karta hai.',
        location: 'Live switch — yahan se directly ON/OFF karein',
        icon: ShieldAlert,
        kind: 'toggle',
        checked: vaultConfig.antiScreenshot,
        onToggle: () =>
          onUpdateVault({
            ...vaultConfig,
            antiScreenshot: !vaultConfig.antiScreenshot,
          }),
      },
      {
        id: 'ghost-mode',
        category: 'privacy',
        name: 'Ghost Mode (Invisible)',
        description:
          'Aapka online status aur typing indicator doosron ko nazar nahi aayega, jabke aap sab messages parh sakte hain.',
        location: 'Live switch — yahan se directly ON/OFF karein',
        icon: EyeOff,
        kind: 'toggle',
        checked: vaultConfig.ghostMode,
        onToggle: () =>
          onUpdateVault({
            ...vaultConfig,
            ghostMode: !vaultConfig.ghostMode,
          }),
      },
      {
        id: 'burner-uid',
        category: 'privacy',
        name: '24-Hour Burner CZ UID',
        description:
          'Apna asli CZ-UID diye baghair 24 ghante wala temporary ID banayein jo time khatam hone par khud expire ho jata hai.',
        location: 'Add Friend modal > 24h Burner ID',
        icon: Flame,
        kind: 'action',
        actionLabel: 'Create ID',
        onAction: onOpenAddFriend,
      },
      {
        id: 'view-once',
        category: 'privacy',
        name: 'View-Once Photo',
        description:
          'Aisi photo bhejein jo dost ke ek baar kholne ke baad hamesha ke liye khud delete ho jati hai.',
        location: 'Chat > + Fun Tray > View Once',
        icon: Eye,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Open Tray' : chatActionSuffix,
        onAction: () => onLaunchChatTool('view_once'),
      },
      {
        id: 'disappear-timer',
        category: 'privacy',
        name: 'Disappearing Messages Timer',
        description:
          'Naye messages ko 30 second, 5 minute, ya 24 ghante ke baad auto-delete hone par set karein.',
        location: 'Chat > Top ⋮ Menu > Disappearing Timer',
        icon: Timer,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Cycle Timer' : chatActionSuffix,
        onAction: () => onLaunchChatTool('disappear'),
      },
      {
        id: 'vanish-mode',
        category: 'privacy',
        name: 'Vanish Mode (90s Auto-Delete)',
        description:
          'Ultra-private chat ke liye har naya message sirf 90 seconds baad khud gayab ho jata hai.',
        location: 'Chat > Top ⋮ Menu > Vanish Mode',
        icon: Ghost,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Toggle Now' : chatActionSuffix,
        onAction: () => onLaunchChatTool('vanish'),
      },
      {
        id: 'lock-single-chat',
        category: 'privacy',
        name: 'Lock Specific Chat',
        description:
          'Poore app ke bajaye sirf kisi ek khaas dost ki chat par 4-digit PIN lock lagayein.',
        location: 'Chat > Top ⋮ Menu > Lock Chat with PIN',
        icon: Lock,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Lock Chat' : chatActionSuffix,
        onAction: () => onLaunchChatTool('lock_chat'),
      },
      {
        id: 'clear-both',
        category: 'privacy',
        name: 'Clear Chat for Both Sides',
        description:
          'Sirf apne phone se nahi balke dono sides (aapke aur dost ke phone) se poori chat history saaf karein.',
        location: 'Chat > Top ⋮ Menu > Clear for Both Sides',
        icon: Trash2,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Open Chat' : chatActionSuffix,
        onAction: () => onLaunchChatTool('clear_both'),
      },

      // --- FUN, GAMES & CHAT TOOLS ---
      {
        id: 'doodle',
        category: 'fun',
        name: 'Live Doodle Pad (Drawing)',
        description:
          'Haath se apni marzi ke colors aur brush ke saath sketch ya note draw karke chat mein bhejein.',
        location: 'Chat > + Fun Tray > Doodle',
        icon: Paintbrush,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Draw Now' : chatActionSuffix,
        onAction: () => onLaunchChatTool('doodle'),
      },
      {
        id: 'poll',
        category: 'fun',
        name: 'Live Polls & Voting',
        description:
          'Kisi bhi sawal par options bana kar live voting karwayein — results turant chat mein update hote hain.',
        location: 'Chat > + Fun Tray > Poll',
        icon: BarChart3,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Create Poll' : chatActionSuffix,
        onAction: () => onLaunchChatTool('poll'),
      },
      {
        id: 'mini-games',
        category: 'fun',
        name: '2-Player Mini Games',
        description:
          'Chat ke andar hi dost ke saath Tic-Tac-Toe, Stone-Paper-Scissors, ya Quick Trivia Quiz khelein.',
        location: 'Chat > + Fun Tray > Games',
        icon: Gamepad2,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Play Game' : chatActionSuffix,
        onAction: () => onLaunchChatTool('games'),
      },
      {
        id: 'nudge',
        category: 'fun',
        name: 'Screen-Shake Nudge ⚡',
        description:
          'Dost ki screen ko hila kar (shake + zap alert) turant unki tawajjo apni taraf laayein.',
        location: 'Chat > + Fun Tray > Nudge',
        icon: Zap,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Send Nudge' : chatActionSuffix,
        onAction: () => onLaunchChatTool('nudge'),
      },
      {
        id: 'soundboard',
        category: 'fun',
        name: 'Fun Soundboard Clips 🔊',
        description:
          'Applause, Rimshot, Airhorn, Victory, Laugh, aur Wow jaise mazedaar reaction sounds play karein ya chat mein bhejein.',
        location: 'Chat > + Fun Tray > Sounds',
        icon: Volume2,
        kind: 'sound-preview',
        actionLabel: hasChatsOrFriends ? 'In Chat' : chatActionSuffix,
        onAction: () => onLaunchChatTool('soundboard'),
      },
      {
        id: 'emoji-rain',
        category: 'fun',
        name: 'Emoji Rain FX 🎉',
        description:
          'Congrats, Eid, Love, ya Birthday jaise alfaaz bhejne par poori screen par confetti aur emojis ki barish hoti hai.',
        location: 'Automatic on celebration words + Fun Tray',
        icon: Sparkles,
        kind: 'action',
        actionLabel: 'Test 🎉',
        onAction: () => {
          onTestRain('celebrate');
        },
      },
      {
        id: 'schedule-msg',
        category: 'fun',
        name: 'Scheduled Messages ⏰',
        description:
          'Message abhi likh kar koi bhi aage ka waqt set karein — app khud us waqt message send kar dega.',
        location: 'Chat > + Fun Tray > Schedule',
        icon: Clock,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Schedule' : chatActionSuffix,
        onAction: () => onLaunchChatTool('schedule'),
      },
      {
        id: 'streaks',
        category: 'fun',
        name: 'Daily Chat Streaks 🔥',
        description:
          'Rozana baat karne par aapki aur dost ki chat par fire streak counter badhta hai.',
        location: 'Chat header aur Chats list mein auto show hota hai',
        icon: Flame,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'View Chat' : chatActionSuffix,
        onAction: () => onLaunchChatTool('open_chat'),
      },

      // --- VOICE, TRANSLATE & CALLS ---
      {
        id: 'live-translate',
        category: 'voice',
        name: 'Auto Live Translate',
        description:
          'Urdu, Hindi, English, Arabic aur doosri zubanon ke messages ko chat ke andar hi khud-ba-khud translate karein.',
        location: 'Chat header > Translate selector / Message menu',
        icon: Languages,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Translate' : chatActionSuffix,
        onAction: () => onLaunchChatTool('translate'),
      },
      {
        id: 'voice-changer',
        category: 'voice',
        name: 'Voice Changer Effects',
        description:
          'Voice note record karte waqt apni awaaz Deep Bass, Robot, Chipmunk, ya Echo mein badal kar bhejein.',
        location: 'Voice record karte waqt upar Voice FX bar',
        icon: Wand2,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Record FX' : chatActionSuffix,
        onAction: () => onLaunchChatTool('voice_fx'),
      },
      {
        id: 'voice-to-text',
        category: 'voice',
        name: 'Voice-to-Text Transcript',
        description:
          'Kisi bhi voice note ke neeche "Read Text" daba kar bina audio sunay uski likhi hui baat parhein.',
        location: 'Voice note message > Read Text button',
        icon: MessageCircle,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Open Chat' : chatActionSuffix,
        onAction: () => onLaunchChatTool('open_chat'),
      },
      {
        id: 'walkie-talkie',
        category: 'voice',
        name: 'Walkie-Talkie Mode 📻',
        description:
          'Radio style push-to-talk voice messages jo dost ke phone par walkie beep ke saath turant play hote hain.',
        location: 'Chat composer mein Mic ke saath Radio icon',
        icon: Radio,
        kind: 'action',
        actionLabel: hasChatsOrFriends ? 'Start Radio' : chatActionSuffix,
        onAction: () => onLaunchChatTool('walkie'),
      },
      {
        id: 'notifications',
        category: 'voice',
        name: 'Push & Android Alerts',
        description:
          'Naye message, friend request, ya call aane par turant phone notification hasil karein.',
        location: 'Live switch — yahan se ON/OFF karein',
        icon: Bell,
        kind: 'toggle',
        checked: vaultConfig.notificationsEnabled,
        onToggle: () =>
          onUpdateVault({
            ...vaultConfig,
            notificationsEnabled: !vaultConfig.notificationsEnabled,
          }),
      },
      {
        id: 'hd-calls',
        category: 'voice',
        name: 'HD Audio & Video Calls',
        description:
          'Bina phone number ke sirf CZ-UID ke zariye crystal-clear voice aur video calls karein.',
        location: 'Calls tab ya Chat header ke Phone/Video icon',
        icon: Phone,
        kind: 'action',
        actionLabel: 'Calls Tab',
        onAction: onOpenCallsTab,
      },

      // --- SOCIAL, STATUS, GROUPS & THEME ---
      {
        id: 'voice-status',
        category: 'social',
        name: 'Voice, Photo & Text Status',
        description:
          '24 ghante chalne wali stories mein text aur photo ke saath apni awaaz (Voice Status) bhi post karein.',
        location: 'Updates tab > Mic / Camera / Text buttons',
        icon: Mic,
        kind: 'action',
        actionLabel: 'Updates',
        onAction: onOpenUpdatesTab,
      },
      {
        id: 'mood-bubble',
        category: 'social',
        name: 'Live Mood Status Bubble',
        description:
          'Apne naam ke saath apna mood dikhayein jaise "Chai Time", "Gaming", "Busy", ya "Music".',
        location: 'Profile & Settings > Mood Bubble',
        icon: SmilePlus,
        kind: 'action',
        actionLabel: 'Set Mood',
        onAction: onOpenSettings,
      },
      {
        id: 'qr-invite',
        category: 'social',
        name: 'QR Code & Shareable Invite Card',
        description:
          'Apna branded QR card image save ya share karein, ya kisi dost ka QR scan karke turant add karein.',
        location: 'Add Friend (+) > My QR Card & Scan QR',
        icon: QrCode,
        kind: 'action',
        actionLabel: 'Open QR',
        onAction: onOpenAddFriend,
      },
      {
        id: 'private-groups',
        category: 'social',
        name: 'Private UID-Only Groups',
        description:
          'Doston ke saath private group chat banayein jahan phone numbers chhupe rehte hain aur Doodle/Polls bhi chalte hain.',
        location: 'Chats toolbar > Group button',
        icon: Users,
        kind: 'action',
        actionLabel: 'New Group',
        onAction: onOpenCreateGroup,
      },
      {
        id: 'themes-wallpapers',
        category: 'social',
        name: 'Dark Theme & Luxury Wallpapers',
        description:
          'Light aur Dark Royal Gold mode ke saath chat background wallpaper apni pasand se badlein.',
        location: 'Live switch ya Settings > Chat Wallpaper',
        icon: darkMode ? Moon : Palette,
        kind: 'toggle',
        checked: darkMode,
        onToggle: onToggleDarkMode,
      },
    ],
    [
      vaultConfig,
      darkMode,
      hasChatsOrFriends,
      chatActionSuffix,
      onOpenPinSetup,
      onUpdateVault,
      onOpenAddFriend,
      onLaunchChatTool,
      onTestRain,
      onOpenCallsTab,
      onOpenUpdatesTab,
      onOpenSettings,
      onOpenCreateGroup,
      onToggleDarkMode,
    ]
  );

  const visibleFeatures = useMemo(() => {
    const q = query.trim().toLowerCase();
    return features.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q)
      );
    });
  }, [features, category, query]);

  const handlePreviewSound = () => {
    const clip = SOUNDBOARD_CLIPS[soundIdx % SOUNDBOARD_CLIPS.length];
    playSoundboardClip(clip.id as SoundClipId);
    setLastPlayedLabel(`${clip.emoji} ${clip.label}`);
    setSoundIdx((i) => (i + 1) % SOUNDBOARD_CLIPS.length);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-no-tab-swipe="true"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl h-[90vh] sm:h-[84vh] bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-[#2A261C] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-700" />
        </div>

        {/* Sticky Top Bar */}
        <div className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b border-neutral-200/80 dark:border-[#2A261C] shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#FAF2D6] dark:bg-[#221C0D] border border-[#D4AF37]/40 flex items-center justify-center text-[#9A6F07] dark:text-[#E5C158] shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                  CZ Chat Features ({features.length})
                </h2>
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] truncate">
                  Neeche scroll karein — har feature ka naam, kaam aur button saath hai
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close features hub"
              className="min-h-[44px] min-w-[44px] rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center justify-center text-[#57534E] dark:text-[#A1A1AA] cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search input */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Feature search karein (e.g. Lock, Game, Translate, Voice)..."
              className="w-full min-h-[40px] pl-9 pr-9 rounded-xl bg-[#F4F2EC] dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear feature search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category Filter Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#D4AF37] text-[#09090B]'
                      : 'bg-[#F4F2EC] dark:bg-[#17171D] text-[#57534E] dark:text-[#A1A1AA] hover:text-[#0B0B0E] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Separated Features List */}
        <div className="flex-1 overflow-y-auto scrollbar-thin px-4 sm:px-5 py-3.5 space-y-3">
          {visibleFeatures.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                &ldquo;{query}&rdquo; se koi feature nahi mila
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold cursor-pointer"
              >
                Show All Features
              </button>
            </div>
          ) : (
            visibleFeatures.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl border border-neutral-200/90 dark:border-[#2A261C] bg-[#FAF8F2]/60 dark:bg-[#17171D] flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#101014] border border-neutral-200/80 dark:border-[#2A261C] flex items-center justify-center text-[#9A6F07] dark:text-[#E5C158] shrink-0 mt-0.5">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA] leading-snug">
                        {item.name}
                      </h3>
                      <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed mt-1">
                        {item.description}
                      </p>
                      <p className="text-[11px] font-medium text-[#9A6F07] dark:text-[#E5C158] mt-1.5">
                        {item.location}
                        {item.id === 'soundboard' && lastPlayedLabel
                          ? ` · Played: ${lastPlayedLabel}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  {/* Right Action Control */}
                  <div className="shrink-0 flex flex-col items-end gap-1.5 pt-0.5">
                    {item.kind === 'toggle' ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(item.checked)}
                        aria-label={`Toggle ${item.name}`}
                        onClick={item.onToggle}
                        className={`min-h-[44px] px-3 rounded-xl flex items-center gap-2 cursor-pointer transition-colors border ${
                          item.checked
                            ? 'bg-[#D4AF37] border-[#C19A24] text-[#09090B]'
                            : 'bg-white dark:bg-[#101014] border-neutral-300 dark:border-neutral-700 text-[#57534E] dark:text-[#A1A1AA]'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            item.checked
                              ? 'bg-[#09090B]'
                              : 'bg-neutral-400 dark:bg-neutral-600'
                          }`}
                        />
                        <span className="text-xs font-bold whitespace-nowrap">
                          {item.checked ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    ) : item.kind === 'sound-preview' ? (
                      <>
                        <button
                          type="button"
                          onClick={handlePreviewSound}
                          className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-xs font-bold whitespace-nowrap cursor-pointer shadow-xs"
                        >
                          Play 🔊
                        </button>
                        <button
                          type="button"
                          onClick={item.onAction}
                          className="min-h-[34px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101014] text-[#0B0B0E] dark:text-[#FAFAFA] text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                        >
                          {item.actionLabel}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={item.onAction}
                        className="min-h-[42px] px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-xs font-bold whitespace-nowrap cursor-pointer shadow-xs"
                      >
                        {item.actionLabel}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
