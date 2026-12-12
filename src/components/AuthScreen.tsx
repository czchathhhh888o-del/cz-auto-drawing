import React, { useState } from 'react';
import { signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
  Lock,
  Mail,
  PhoneCall,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import firebaseConfig from '../../firebase-applet-config.json';
import { firebaseAuth, googleProvider } from '../firebase';
import {
  isNativeAndroidAuthAvailable,
  signInWithNativeGoogle,
} from '../lib/nativeGoogleAuth';
import { CZLogo } from './CZLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  externalError?: string;
  onRetrySync?: () => Promise<void>;
  onOpenLegal?: (doc: 'privacy' | 'terms' | 'delete-account') => void;
}

function formatFriendlyError(raw: string): string {
  if (!raw) return '';
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; path?: string };
      if (parsed?.error) {
        return parsed.path
          ? `${parsed.error} (${parsed.path})`
          : parsed.error;
      }
    } catch {
      // fall through
    }
  }
  return raw;
}

function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  externalError,
  onRetrySync,
  onOpenLegal,
}) => {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    if (!firebaseAuth) {
      setError('Google Sign-In is not configured for this build.');
      return;
    }
    setError('');
    setGoogleLoading(true);
    try {
      if (firebaseAuth.currentUser && onRetrySync) {
        await onRetrySync();
        if (firebaseAuth.currentUser) {
          return;
        }
      }
      if (isNativeAndroidAuthAvailable()) {
        const cred = await signInWithNativeGoogle(firebaseAuth, firebaseConfig);
        if (cred.user && onRetrySync) {
          await onRetrySync();
        }
        return;
      }
      const cred = await signInWithPopup(firebaseAuth, googleProvider);
      if (cred.user && onRetrySync) {
        await onRetrySync();
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: string }).code)
          : '';
      const msg =
        err instanceof Error ? err.message : 'Google Sign-In failed.';

      if (
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment') &&
        !isEmbeddedIframe()
      ) {
        try {
          await signInWithRedirect(firebaseAuth, googleProvider);
          return;
        } catch (redirectErr) {
          setError(
            redirectErr instanceof Error
              ? redirectErr.message
              : 'Unable to complete Google Sign-In.'
          );
        }
      } else if (
        code === 'auth/popup-closed-by-user' ||
        msg.includes('popup-closed-by-user')
      ) {
        // User closed popup intentionally
      } else if (code === 'auth/popup-blocked') {
        setError(
          'Sign-in popup was blocked. Allow popups or open CZ Chat in its own browser tab, then tap Continue with Google.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          'This domain is not authorized in Firebase Auth settings yet.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const displayError = formatFriendlyError(error || externalError || '');

  return (
    <div className="min-h-full w-full flex flex-col bg-[#FAFAFA] dark:bg-[#070709] overflow-y-auto relative">
      {/* Luxury Obsidian Black & Royal Gold Top Banner */}
      <div className="h-52 sm:h-60 w-full bg-gradient-to-br from-[#050507] via-[#111115] to-[#1D170B] border-b border-[#D4AF37]/25 px-4 sm:px-8 pt-6 flex items-start justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(rgba(212, 175, 55, 0.35) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
        <div className="absolute -right-12 -top-12 w-72 h-72 rounded-full bg-[#D4AF37]/15 blur-3xl pointer-events-none" />

        <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 relative z-10">
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32 }}
            className="flex items-center gap-2.5 sm:gap-3 text-white min-w-0"
          >
            <CZLogo size={40} className="shadow-lg rounded-2xl shrink-0" />
            <div className="min-w-0">
              <span className="text-lg sm:text-xl font-bold tracking-tight block leading-none">
                CZ Chat
              </span>
              <span className="text-[11px] text-[#F3D578] font-medium mt-1 block truncate">
                Private UID Messenger
              </span>
            </div>
          </motion.div>

          <PWAInstallButton variant="header" />
        </div>
      </div>

      {/* Main Card Container */}
      <div className="flex-1 px-4 pb-10 -mt-24 sm:-mt-28 flex items-start justify-center relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-4xl bg-white dark:bg-[#101014] rounded-3xl shadow-2xl shadow-black/10 dark:shadow-black/60 border border-neutral-200/90 dark:border-[#2A261C] overflow-hidden grid grid-cols-1 md:grid-cols-12"
        >
          {/* Left Feature Column */}
          <div className="md:col-span-5 bg-[#FAF8F2] dark:bg-[#0B0B0E] p-6 sm:p-8 border-b md:border-b-0 md:border-r border-neutral-200/80 dark:border-neutral-800 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9A6F07] dark:text-[#E5C158] mb-3">
                <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />
                <span>Next-Gen UID Messaging</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0B0B0E] dark:text-[#FAFAFA] leading-tight">
                One Gmail, One Permanent CZ UID
              </h1>
              <p className="mt-2.5 text-sm text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                Zero phone numbers exposed. Sign in with Google to unlock your lifelong CZ UID, real-time chats, stories, and HD audio/video calls.
              </p>

              <div className="mt-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF2D6] dark:bg-[#1E1A0F] border border-[#E7D49C] dark:border-[#D4AF37]/30 text-[#9A6F07] dark:text-[#E5C158] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                      1 Gmail = 1 Account Lock
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                      Log in from any phone or browser and always return to your exact account.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#0A0A0C] dark:bg-[#17171D] border border-[#D4AF37]/35 text-[#F3D578] flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                      UID &amp; QR Friend Networking
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                      Share or scan your personal CZ-UID code to connect safely.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-[#0B0B0E] dark:text-[#FAFAFA] flex items-center justify-center shrink-0">
                    <PhoneCall className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                      HD Voice, Video &amp; Stories
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                      Peer-to-peer calling, voice notes, photo sharing, and 24h status updates.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A1A1AA]">
              <Lock className="w-3.5 h-3.5 shrink-0 text-[#9A6F07] dark:text-[#E5C158]" />
              <span>Installable on Android, iOS &amp; Desktop</span>
            </div>
          </div>

          {/* Right Form Column */}
          <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
            <div className="space-y-6">
              <div className="flex items-center gap-3.5">
                <CZLogo size={48} className="hidden sm:block shrink-0 shadow-sm rounded-2xl" />
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Welcome to CZ Chat
                  </h2>
                  <p className="mt-1 text-sm text-[#57534E] dark:text-[#A1A1AA]">
                    Sign in with your Gmail / Google account to restore your CZ UID, friends, and messages.
                  </p>
                </div>
              </div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.008 }}
                whileTap={{ scale: 0.985 }}
                disabled={googleLoading}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[54px] px-5 rounded-2xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] font-bold text-sm flex items-center justify-center gap-3 shadow-lg shadow-[#D4AF37]/25 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span className="w-8 h-8 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-xs">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                </span>
                <span>
                  {googleLoading ? 'Signing in with Google...' : 'Continue with Google'}
                </span>
              </motion.button>

              {displayError && (
                <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
                  {displayError}
                </div>
              )}

              <div className="p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B0B0E] border border-neutral-200/80 dark:border-neutral-800 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#9A6F07] dark:text-[#E5C158] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    Automatic Account Sync Across Devices
                  </p>
                  <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                    Each verified Gmail is permanently mapped to a single CZ UID. Logging in again always restores your existing profile, friends, and chat history.
                  </p>
                </div>
              </div>

              <div className="md:hidden">
                <PWAInstallButton variant="full" />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1.5 text-[11px] text-[#78716C] dark:text-[#A1A1AA]">
                <a
                  href="/privacy"
                  onClick={(e) => {
                    if (onOpenLegal) {
                      e.preventDefault();
                      onOpenLegal('privacy');
                    }
                  }}
                  className="hover:text-[#9A6F07] dark:hover:text-[#E5C158] underline-offset-2 hover:underline"
                >
                  Privacy Policy
                </a>
                <a
                  href="/terms"
                  onClick={(e) => {
                    if (onOpenLegal) {
                      e.preventDefault();
                      onOpenLegal('terms');
                    }
                  }}
                  className="hover:text-[#9A6F07] dark:hover:text-[#E5C158] underline-offset-2 hover:underline"
                >
                  Terms of Service
                </a>
                <a
                  href="/delete-account"
                  onClick={(e) => {
                    if (onOpenLegal) {
                      e.preventDefault();
                      onOpenLegal('delete-account');
                    }
                  }}
                  className="hover:text-[#9A6F07] dark:hover:text-[#E5C158] underline-offset-2 hover:underline"
                >
                  Delete Account
                </a>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
