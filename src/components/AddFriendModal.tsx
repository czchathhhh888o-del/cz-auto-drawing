import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Flame,
  MessageCircle,
  QrCode,
  Search,
  Share2,
  ShieldBan,
  UserPlus,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { useBackHandler } from '../lib/backHandler';
import {
  createBurnerCzUid,
  deleteBurnerCzUid,
  lookupUserByCzUid,
  respondFriendRequest,
  sendFriendRequest,
  unblockUser,
  type LookupResult,
} from '../lib/czStore';
import type { BurnerUidItem, FriendRequestItem, PublicUser, SelfUser } from '../types';
import { Avatar } from './Avatar';

interface AddFriendModalProps {
  selfUser: SelfUser;
  incomingRequests: FriendRequestItem[];
  onClose: () => void;
  onChanged: () => void;
  onOpenChat: (peer: PublicUser) => void;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

export const AddFriendModal: React.FC<AddFriendModalProps> = ({
  selfUser,
  incomingRequests,
  onClose,
  onChanged,
  onOpenChat,
}) => {
  const [uidInput, setUidInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [scanningQr, setScanningQr] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [burners, setBurners] = useState<BurnerUidItem[]>(() => {
    try {
      const raw = localStorage.getItem(`cz_burners_${selfUser.authUid}`);
      if (raw) {
        return (JSON.parse(raw) as BurnerUidItem[]).filter(
          (b) => b.expiresAt > Date.now()
        );
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [burnerLabel, setBurnerLabel] = useState('');
  const [burnerBusy, setBurnerBusy] = useState(false);
  const hiddenQrCanvasRef = useRef<HTMLDivElement | null>(null);

  const scanVideoRef = useRef<HTMLVideoElement | null>(null);
  const scanStreamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const stopScanner = () => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (scanStreamRef.current) {
      scanStreamRef.current.getTracks().forEach((t) => t.stop());
      scanStreamRef.current = null;
    }
    setScanningQr(false);
  };

  useEffect(() => {
    return () => stopScanner();
  }, []);

  useBackHandler(true, onClose);
  useBackHandler(showQr, () => setShowQr(false));
  useBackHandler(scanningQr, () => stopScanner());

  const runLookup = async (rawUid: string) => {
    setError('');
    setResult(null);
    const cleaned = rawUid.trim().toUpperCase();
    if (!/^CZ-[A-Z0-9]{4,12}$/.test(cleaned)) {
      setError('Enter a valid CZ UID (example: CZ-7K4M9P)');
      return;
    }
    setLoading(true);
    try {
      const data = await lookupUserByCzUid(selfUser, cleaned);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'User not found.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopySelfUid = async () => {
    try {
      await navigator.clipboard.writeText(selfUser.uid);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleShareSelfUid = async () => {
    const shareText = `Add me on CZ Chat! My UID: ${selfUser.uid}\n${window.location.origin}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'My CZ Chat UID',
          text: shareText,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopySelfUid();
  };

  const handlePasteUid = async () => {
    setError('');
    try {
      const clip = await navigator.clipboard.readText();
      const cleaned = clip.trim().toUpperCase();
      if (cleaned) {
        setUidInput(cleaned);
        if (/^CZ-[A-Z0-9]{4,12}$/.test(cleaned)) {
          await runLookup(cleaned);
        }
      }
    } catch {
      setError('Clipboard paste was blocked by the browser. Type or paste manually.');
    }
  };

  const handleStartQrScan = async () => {
    setError('');
    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
      }
    ).BarcodeDetector;

    if (!DetectorCtor || !navigator.mediaDevices?.getUserMedia) {
      setError('Live QR scanning is supported on Android Chrome / Edge. Please paste or type the CZ UID instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      scanStreamRef.current = stream;
      setScanningQr(true);

      window.setTimeout(() => {
        if (scanVideoRef.current) {
          scanVideoRef.current.srcObject = stream;
          void scanVideoRef.current.play().catch(() => {});
        }
      }, 60);

      const detector = new DetectorCtor({ formats: ['qr_code'] });
      scanTimerRef.current = window.setInterval(async () => {
        if (!scanVideoRef.current || scanVideoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(scanVideoRef.current);
          const match = codes
            .map((c) => (c.rawValue || '').trim().toUpperCase())
            .find((v) => /^CZ-[A-Z0-9]{4,12}$/.test(v));
          if (match) {
            stopScanner();
            setUidInput(match);
            void runLookup(match);
          }
        } catch {
          // ignore frame detection error
        }
      }, 350);
    } catch {
      stopScanner();
      setError('Camera permission is required to scan a friend’s QR code.');
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLookup(uidInput);
  };

  const handleSendRequest = async () => {
    if (!result) return;
    setActionBusy(true);
    setError('');
    try {
      const res = await sendFriendRequest(selfUser, result.user);
      setResult({
        ...result,
        relation: res.status === 'accepted' ? 'friends' : 'outgoing_pending',
        requestId: res.requestId,
      });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRespond = async (
    action: 'accept' | 'decline' | 'cancel',
    overrideRequestId?: string
  ) => {
    const reqId = overrideRequestId ?? result?.requestId;
    if (!reqId) return;
    setActionBusy(true);
    setError('');
    try {
      await respondFriendRequest(reqId, action);
      if (!overrideRequestId && result) {
        setResult({
          ...result,
          relation: action === 'accept' ? 'friends' : 'none',
          requestId: null,
        });
      }
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const saveBurners = (list: BurnerUidItem[]) => {
    setBurners(list);
    try {
      localStorage.setItem(`cz_burners_${selfUser.authUid}`, JSON.stringify(list));
    } catch {
      // ignore
    }
  };

  const handleCreateBurner = async () => {
    if (burnerBusy) return;
    setBurnerBusy(true);
    setError('');
    try {
      const item = await createBurnerCzUid(selfUser, burnerLabel || 'Quick Invite');
      saveBurners([item, ...burners]);
      setBurnerLabel('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create burner UID.');
    } finally {
      setBurnerBusy(false);
    }
  };

  const handleDeleteBurner = async (czUid: string) => {
    await deleteBurnerCzUid(czUid);
    saveBurners(burners.filter((b) => b.czUid !== czUid));
  };

  const handleDownloadQrCard = async () => {
    const srcCanvas = hiddenQrCanvasRef.current?.querySelector('canvas');
    if (!srcCanvas) return;
    const card = document.createElement('canvas');
    card.width = 720;
    card.height = 960;
    const ctx = card.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 720, 960);
    grad.addColorStop(0, '#070709');
    grad.addColorStop(0.55, '#14120C');
    grad.addColorStop(1, '#0A0A0C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 720, 960);

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 8;
    ctx.strokeRect(28, 28, 664, 904);

    ctx.fillStyle = '#F3D578';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CZ CHAT', 360, 120);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '24px sans-serif';
    ctx.fillText('PRIVATE UID INVITE CARD', 360, 162);

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(150, 210, 420, 420, 32);
    ctx.fill();
    ctx.drawImage(srcCanvas, 185, 245, 350, 350);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(selfUser.displayName, 360, 710);

    ctx.fillStyle = '#F3D578';
    ctx.font = 'bold 44px monospace';
    ctx.fillText(selfUser.uid, 360, 775);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '22px sans-serif';
    ctx.fillText('No phone number needed · Add by CZ UID', 360, 845);

    card.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `${selfUser.uid}-invite.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: 'CZ Chat Invite Card',
            text: `Add me on CZ Chat: ${selfUser.uid}`,
          });
          return;
        } catch {
          // fallback to download
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selfUser.uid}-invite.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  };

  const handleUnblock = async () => {
    if (!result) return;
    setActionBusy(true);
    try {
      await unblockUser(selfUser.authUid, result.user.authUid);
      setResult({ ...result, relation: 'none' });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unblock user.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 36, opacity: 0 }}
        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
        className="w-full sm:max-w-md bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-neutral-200 dark:border-[#2A261C] overflow-hidden"
      >
        <div className="px-5 py-4 bg-[#0A0A0C] text-white flex items-center justify-between border-b border-[#D4AF37]/25">
          <h2 className="text-base font-bold">Add Friend by UID</h2>
          <button
            type="button"
            onClick={() => {
              stopScanner();
              onClose();
            }}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto scrollbar-thin">
          {/* Self UID Box */}
          <div className="p-4 rounded-2xl bg-[#0A0A0C] border border-[#D4AF37]/30 text-white shadow-lg shadow-black/20 relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2.5 relative z-10">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-[#F3D578] font-semibold">
                  Your Personal CZ UID
                </p>
                <p className="mt-0.5 text-lg font-bold font-mono-uid text-white tracking-wide truncate">
                  {selfUser.uid}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopySelfUid()}
                  className="min-h-[40px] px-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-[#F3D578]" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareSelfUid()}
                  aria-label="Share UID"
                  title="Share UID"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/12 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowQr((s) => !s)}
                  aria-label="Toggle QR Code"
                  title="Show QR Code"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] flex items-center justify-center cursor-pointer shadow-xs"
                >
                  <QrCode className="w-4 h-4" />
                </button>
              </div>
            </div>

            {showQr && (
              <div className="mt-4 pt-4 border-t border-white/15 flex flex-col items-center gap-3 relative z-10">
                <div className="p-3 bg-white rounded-xl shadow-md">
                  <QRCodeSVG value={selfUser.uid} size={140} />
                </div>
                <div ref={hiddenQrCanvasRef} className="hidden">
                  <QRCodeCanvas value={selfUser.uid} size={350} />
                </div>
                <p className="text-xs text-[#F3D578] text-center">
                  Friends can scan this QR code to add you on CZ Chat
                </p>
                <button
                  type="button"
                  onClick={() => void handleDownloadQrCard()}
                  className="min-h-[38px] px-4 rounded-xl bg-[#D4AF37] text-[#09090B] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Share / Save Invite Card PNG
                </button>
              </div>
            )}
          </div>

          {/* Temporary 24h Burner CZ UID */}
          <div className="p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#17171D] border border-neutral-200 dark:border-[#2A261C] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#D4AF37]" />
                <span className="text-xs font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
                  24h Temporary Burner UID
                </span>
              </div>
              <span className="text-[10px] font-semibold text-[#9A6F07] dark:text-[#E5C158]">
                Auto-expires
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={28}
                placeholder="Label (e.g. OLX Buyer)"
                value={burnerLabel}
                onChange={(e) => setBurnerLabel(e.target.value)}
                className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#101014] border border-neutral-200 dark:border-neutral-800 text-xs text-[#0B0B0E] dark:text-[#FAFAFA]"
              />
              <button
                type="button"
                disabled={burnerBusy}
                onClick={() => void handleCreateBurner()}
                className="min-h-[38px] px-3 rounded-xl bg-[#0A0A0C] dark:bg-[#D4AF37] text-[#F3D578] dark:text-[#09090B] text-xs font-bold cursor-pointer shrink-0"
              >
                {burnerBusy ? '...' : '+ Burner'}
              </button>
            </div>
            {burners.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {burners.map((b) => (
                  <div
                    key={b.czUid}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#101014] border border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold font-mono-uid text-[#9A6F07] dark:text-[#E5C158]">
                        {b.czUid}
                      </p>
                      <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] truncate">
                        {b.label}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void navigator.clipboard.writeText(b.czUid)}
                        className="px-2 py-1 rounded-lg bg-[#F4F2EC] dark:bg-[#17171D] text-[11px] font-semibold cursor-pointer"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBurner(b.czUid)}
                        className="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 text-[11px] font-bold cursor-pointer"
                      >
                        Burn
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Search by UID + Paste + QR Scan */}
          <form onSubmit={handleSearch} className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="search-uid"
                className="block text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]"
              >
                Find a Friend
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handlePasteUid()}
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#F4F2EC] dark:bg-[#17171D] text-xs font-semibold text-[#57534E] dark:text-[#A1A1AA] flex items-center gap-1 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Paste
                </button>
                <button
                  type="button"
                  onClick={() =>
                    scanningQr ? stopScanner() : void handleStartQrScan()
                  }
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#FAF2D6] dark:bg-[#1E1A0F] border border-[#E7D49C] dark:border-[#D4AF37]/30 text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158] flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {scanningQr ? 'Stop' : 'Scan QR'}
                </button>
              </div>
            </div>

            {scanningQr && (
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-video border border-[#D4AF37]/45">
                <video
                  ref={scanVideoRef}
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 pointer-events-none border-2 border-[#D4AF37]/60 rounded-2xl flex items-end justify-center pb-2">
                  <span className="text-[11px] bg-black/70 text-[#F3D578] px-2.5 py-0.5 rounded-full">
                    Point camera at a friend&apos;s CZ QR code
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="search-uid"
                  type="text"
                  placeholder="Enter UID (e.g. CZ-7K4M9P)"
                  value={uidInput}
                  onChange={(e) => setUidInput(e.target.value.toUpperCase())}
                  className="w-full min-h-[46px] pl-10 pr-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#17171D] text-sm font-mono-uid text-[#0B0B0E] dark:text-[#FAFAFA] uppercase focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="min-h-[46px] px-3.5 sm:px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {loading ? 'Finding...' : 'Search'}
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {result && (
            <div className="p-4 rounded-2xl border border-neutral-200 dark:border-[#2A261C] bg-[#FAF8F2] dark:bg-[#17171D] space-y-4">
              <div className="flex items-center gap-3.5">
                <Avatar
                  name={result.user.displayName}
                  color={result.user.avatarColor}
                  avatarUrl={result.user.avatarUrl}
                  size="lg"
                  online={result.user.isOnline}
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                    {result.user.displayName}
                  </h3>
                  <p className="text-xs font-mono-uid text-[#9A6F07] dark:text-[#E5C158]">
                    {result.user.uid}
                  </p>
                  <p className="mt-1 text-xs text-[#57534E] dark:text-[#A1A1AA] line-clamp-2">
                    {result.user.about}
                  </p>
                </div>
              </div>

              {result.relation === 'self' && (
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA]">
                  This is your own CZ Chat account.
                </p>
              )}

              {result.relation === 'none' && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleSendRequest()}
                  className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Send Friend Request
                </button>
              )}

              {result.relation === 'outgoing_pending' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#57534E] dark:text-[#A1A1AA]">
                    Pending — ask {result.user.displayName} to accept in Friends
                  </span>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleRespond('cancel')}
                    className="min-h-[44px] px-4 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] shrink-0 cursor-pointer"
                  >
                    Cancel Request
                  </button>
                </div>
              )}

              {result.relation === 'incoming_pending' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleRespond('accept')}
                    className="min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleRespond('decline')}
                    className="min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              )}

              {result.relation === 'friends' && (
                <button
                  type="button"
                  onClick={() => {
                    stopScanner();
                    onOpenChat(result.user);
                    onClose();
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  Open Chat
                </button>
              )}

              {result.relation === 'blocked' && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleUnblock()}
                  className="w-full min-h-[44px] rounded-xl border border-amber-400 text-amber-700 dark:text-amber-300 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldBan className="w-4 h-4" />
                  Blocked — Tap to Unblock
                </button>
              )}
            </div>
          )}

          {incomingRequests.length > 0 && (
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <p className="text-xs font-semibold text-[#9A6F07] dark:text-[#E5C158]">
                Incoming Requests ({incomingRequests.length})
              </p>
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF8F2] dark:bg-[#17171D]">
                {incomingRequests.map((req) => (
                  <div
                    key={req.requestId}
                    className="p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <Avatar
                        name={req.user.displayName}
                        color={req.user.avatarColor}
                        avatarUrl={req.user.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                          {req.user.displayName}
                        </p>
                        <p className="text-[11px] font-mono-uid text-[#57534E] dark:text-[#A1A1AA]">
                          {req.user.uid}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleRespond('accept', req.requestId)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleRespond('decline', req.requestId)}
                        aria-label="Decline request"
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-[#57534E] dark:text-[#A1A1AA] flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
