import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  FileText,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { CZLogo } from './CZLogo';

export type LegalDocType = 'privacy' | 'terms' | 'delete-account';

interface LegalViewProps {
  docType: LegalDocType;
  standalone?: boolean;
  isSignedIn?: boolean;
  userEmail?: string;
  userUid?: string;
  onDeleteAccount?: () => Promise<void>;
  onClose: () => void;
  onSwitchDoc?: (doc: LegalDocType) => void;
}

export const LegalView: React.FC<LegalViewProps> = ({
  docType,
  standalone = false,
  isSignedIn = false,
  userEmail,
  userUid,
  onDeleteAccount,
  onClose,
  onSwitchDoc,
}) => {
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deletedDone, setDeletedDone] = useState(false);

  const handleConfirmDelete = async () => {
    if (!onDeleteAccount || confirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeleting(true);
    setDeleteError('');
    try {
      await onDeleteAccount();
      setDeletedDone(true);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete account right now.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const title =
    docType === 'privacy'
      ? 'Privacy Policy'
      : docType === 'terms'
        ? 'Terms of Service'
        : 'Account & Data Deletion';

  const Icon =
    docType === 'privacy'
      ? ShieldCheck
      : docType === 'terms'
        ? FileText
        : Trash2;

  const content = (
    <div className="space-y-5 text-sm text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'privacy', label: 'Privacy Policy' },
            { id: 'terms', label: 'Terms of Service' },
            { id: 'delete-account', label: 'Delete Account' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSwitchDoc?.(tab.id)}
            className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              docType === tab.id
                ? 'bg-[#D4AF37] text-[#09090B]'
                : 'bg-[#F4F2EC] dark:bg-[#17171D] text-[#57534E] dark:text-[#A1A1AA] hover:text-[#0B0B0E] dark:hover:text-[#FAFAFA]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {docType === 'privacy' && (
        <div className="space-y-4">
          <p className="text-xs text-[#78716C] dark:text-[#A1A1AA]">
            Effective Date: December 2026 · App Name: CZ Chat
          </p>
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
              1. Information We Collect
            </h3>
            <p>
              CZ Chat uses Google Sign-In solely to verify your identity and map one Gmail address to one permanent CZ UID (e.g., CZ-XXXXXX) without requiring or exposing any phone number. We store your display name, profile photo, about bio, friend connections, messages, 24-hour status updates, and call signaling logs in Google Cloud Firestore.
            </p>
          </section>
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
              2. Camera, Microphone &amp; Notifications
            </h3>
            <p>
              CZ Chat requests microphone and camera access only when you record voice notes, attach photos, or place/answer peer-to-peer WebRTC voice or video calls. Audio and video streams travel directly between call participants via WebRTC.
            </p>
          </section>
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
              3. Data Sharing &amp; Isolation
            </h3>
            <p>
              We never sell your personal data or share your Gmail address with other users. Other CZ Chat users only see your public CZ UID, display name, bio, avatar, and online status once connected.
            </p>
          </section>
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
              4. Data Retention &amp; Deletion
            </h3>
            <p>
              You can delete individual messages, clear chats, delete 24-hour status updates, or permanently delete your entire CZ Chat account and associated profile records at any time from Settings or at the Account Deletion page.
            </p>
          </section>
        </div>
      )}

      {docType === 'terms' && (
        <div className="space-y-4">
          <p className="text-xs text-[#78716C] dark:text-[#A1A1AA]">
            Effective Date: December 2026 · App Name: CZ Chat
          </p>
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
              1. Acceptable Use
            </h3>
            <p>
              You agree to use CZ Chat respectfully and lawfully. Harassment, spam, impersonation, automated scraping, or sharing illegal content is strictly prohibited and may result in account removal.
            </p>
          </section>
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
              2. Accounts &amp; CZ UIDs
            </h3>
            <p>
              Each verified Google account is linked to a single permanent CZ UID. You are responsible for keeping your Google account secure and may block any unwanted contact at any time.
            </p>
          </section>
          <section className="space-y-1.5">
            <h3 className="text-sm font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
              3. Service Availability
            </h3>
            <p>
              CZ Chat is provided on an as-is basis with offline-capable caching where supported by your device and browser.
            </p>
          </section>
        </div>
      )}

      {docType === 'delete-account' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs text-red-800 dark:text-red-200">
              <p className="font-bold">Permanent Account &amp; Data Deletion</p>
              <p>
                Deleting your CZ Chat account permanently removes your CZ UID profile, email-to-UID mapping, account record, active 24-hour statuses, chat preferences, and authentication session. This action cannot be undone.
              </p>
            </div>
          </div>

          {isSignedIn && onDeleteAccount ? (
            <div className="space-y-3 p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B0B0E] border border-neutral-200 dark:border-[#2A261C]">
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                  Signed in as: {userEmail}
                </p>
                {userUid && (
                  <p className="font-mono-uid text-[#9A6F07] dark:text-[#E5C158]">
                    CZ UID: {userUid}
                  </p>
                )}
              </div>

              {deletedDone ? (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Your CZ Chat account has been permanently deleted.
                </p>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] mb-1">
                      Type <span className="font-mono-uid">DELETE</span> to confirm
                    </label>
                    <input
                      type="text"
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      placeholder="DELETE"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#17171D] text-sm text-[#0B0B0E] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-red-500/50"
                    />
                  </div>
                  {deleteError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{deleteError}</p>
                  )}
                  <button
                    type="button"
                    disabled={
                      deleting || confirmText.trim().toUpperCase() !== 'DELETE'
                    }
                    onClick={() => void handleConfirmDelete()}
                    className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    {deleting ? 'Deleting Account...' : 'Permanently Delete My Account'}
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2 p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B0B0E] border border-neutral-200 dark:border-[#2A261C] text-xs">
              <p className="font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                How to delete your CZ Chat account:
              </p>
              <ol className="list-decimal list-inside space-y-1">
                <li>Open CZ Chat and sign in with your linked Google / Gmail account.</li>
                <li>Open Profile &amp; Settings from the top header.</li>
                <li>Tap &ldquo;Delete Account &amp; Data&rdquo; and type DELETE to confirm.</li>
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (standalone) {
    return (
      <div className="min-h-screen w-full bg-[#FAFAFA] dark:bg-[#070709] text-[#0B0B0E] dark:text-[#FAFAFA] flex flex-col">
        <header className="h-16 px-4 sm:px-8 bg-[#0A0A0C] text-white border-b border-[#D4AF37]/25 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CZLogo size={36} className="rounded-xl shrink-0" />
            <div>
              <span className="text-base font-bold block leading-none">CZ Chat</span>
              <span className="text-[11px] text-[#F3D578] block mt-0.5">{title}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to App
          </button>
        </header>
        <main className="flex-1 px-4 py-8 flex justify-center">
          <div className="w-full max-w-2xl bg-white dark:bg-[#101014] rounded-3xl border border-neutral-200 dark:border-[#2A261C] p-6 sm:p-8 shadow-xl h-fit">
            <div className="flex items-center gap-2.5 mb-5 pb-4 border-b border-neutral-200 dark:border-neutral-800">
              <div className="w-9 h-9 rounded-xl bg-[#FAF2D6] dark:bg-[#1E1A0F] border border-[#E7D49C] dark:border-[#D4AF37]/30 text-[#9A6F07] dark:text-[#E5C158] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                {title}
              </h1>
            </div>
            {content}
          </div>
        </main>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90vh] bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-[#2A261C] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="h-14 px-5 bg-[#0A0A0C] text-white border-b border-[#D4AF37]/25 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Icon className="w-4 h-4 text-[#F3D578]" />
            <h2 className="text-sm font-bold">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[38px] min-w-[38px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto scrollbar-thin p-5">{content}</div>
      </motion.div>
    </motion.div>
  );
};
