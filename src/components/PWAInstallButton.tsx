import React, { useState } from 'react';
import {
  Check,
  Chrome,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'icon' | 'full' | 'header';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'icon',
}) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isInIframe,
    chromeIntentUrl,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  // On desktop outside iframes, show button only when browser fires beforeinstallprompt
  if (!isInstallable && !isIOS && !isAndroid && !isInIframe && !isInAppBrowser) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted && (isAndroid || isIOS || isInIframe || isInAppBrowser)) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareUrl = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'CZ Chat',
          text: 'Open CZ Chat in Google Chrome or Safari to install:',
          url: window.location.href,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    await handleCopyUrl();
  };

  const isDevPreviewUrl =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  const buttonLabel = isIOS
    ? 'Install on iOS'
    : (isInIframe || isInAppBrowser) && !isInstallable
      ? 'Open to Install'
      : 'Install App';

  return (
    <>
      {variant === 'full' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] active:scale-[0.99] text-[#09090B] font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-[#D4AF37]/20"
        >
          {isIOS ? (
            <Smartphone className="w-4 h-4" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          <span>{isInstallable ? 'Install CZ Chat App' : buttonLabel}</span>
        </button>
      ) : variant === 'header' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] text-[#09090B] font-bold text-sm flex items-center gap-2 shadow-sm hover:bg-[#C19A24] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isIOS ? (
            <Smartphone className="w-4 h-4" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          <span>{buttonLabel}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          title={buttonLabel}
          aria-label={buttonLabel}
          className="min-h-[44px] min-w-[38px] sm:min-w-[44px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <Download className="w-5 h-5" />
        </button>
      )}

      <AnimatePresence>
        {showGuide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowGuide(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.97 }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#101014] p-6 shadow-2xl border border-neutral-200 dark:border-[#2A261C] text-left"
            >
              <div className="w-10 h-1 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto mb-4 sm:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF2D6] dark:bg-[#1E1A0F] border border-[#E7D49C] dark:border-[#D4AF37]/30 text-[#9A6F07] dark:text-[#E5C158] flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                    {isInIframe
                      ? 'Open in Browser to Install'
                      : isInAppBrowser
                        ? 'Open in Google Chrome'
                        : isIOS
                          ? 'Install CZ Chat on iPhone / iPad'
                          : 'Install CZ Chat on Android'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[#57534E] dark:text-[#A1A1AA] hover:bg-neutral-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isInIframe ? (
                <div className="mt-3 space-y-3 text-sm text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                  <p>
                    Browsers block app installation inside an embedded preview frame. Open CZ Chat in its own tab, then tap{' '}
                    <strong>Install App</strong> or Chrome&apos;s{' '}
                    <strong>Add to home screen</strong> option.
                  </p>
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Open in Browser Tab
                  </a>
                </div>
              ) : isInAppBrowser && isAndroid && chromeIntentUrl ? (
                <div className="mt-3 space-y-3 text-sm text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                  <p>
                    You opened CZ Chat inside an in-app browser (such as WhatsApp, Instagram, or Google App). In-app browsers block home screen installation.
                  </p>
                  <a
                    href={chromeIntentUrl}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <Chrome className="w-4 h-4" />
                    Open in Google Chrome
                  </a>
                </div>
              ) : isIOS ? (
                <p className="mt-3 text-sm text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                  1. Open this link in <strong>Safari</strong>.
                  <br />
                  2. Tap the <strong>Share</strong> icon in Safari&apos;s bottom bar.
                  <br />
                  3. Scroll down and tap <strong>Add to Home Screen</strong>, then{' '}
                  <strong>Add</strong>.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5 text-sm text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                  <p>
                    1. Make sure you are using <strong>Google Chrome</strong> (not an in-app browser).
                    <br />
                    2. Tap the{' '}
                    <MoreVertical className="inline w-4 h-4 align-text-bottom" />{' '}
                    <strong>menu</strong> in the top-right corner.
                    <br />
                    3. Tap <strong>Add to home screen</strong> &rarr;{' '}
                    <strong>Install</strong>.
                  </p>
                  {chromeIntentUrl && (
                    <a
                      href={chromeIntentUrl}
                      className="w-full min-h-[42px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] font-bold text-xs flex items-center justify-center gap-2"
                    >
                      <Chrome className="w-4 h-4" />
                      Launch in Google Chrome
                    </a>
                  )}
                </div>
              )}

              {isDevPreviewUrl && (
                <p className="mt-3 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  Tip: For installing on another phone, share your app&apos;s{' '}
                  <strong>Shared App URL</strong> (<code>ais-pre-...</code>) rather than the developer preview URL.
                </p>
              )}

              <p className="mt-3 text-[11px] text-[#78716C] dark:text-[#A1A1AA]">
                CZ Chat installs directly as a lightweight standalone app from your browser—no separate .apk file needed.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="min-h-[42px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-[#0B0B0E] dark:text-[#FAFAFA] font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/5 cursor-pointer"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-4 h-4 text-[#9A6F07] dark:text-[#E5C158]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareUrl()}
                  className="min-h-[42px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-[#0B0B0E] dark:text-[#FAFAFA] font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-white/5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share Link</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-2 w-full min-h-[44px] rounded-xl bg-neutral-100 dark:bg-[#17171D] text-[#0B0B0E] dark:text-[#FAFAFA] font-semibold text-sm cursor-pointer"
              >
                Close
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
