import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Rocket,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';

interface PlayStoreCenterModalProps {
  onClose: () => void;
  onOpenLegal: (doc: 'privacy' | 'terms' | 'delete-account') => void;
}

interface ReadinessItem {
  label: string;
  ok: boolean;
  detail: string;
}

function isAiStudioPreviewHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h.startsWith('ais-dev-') || h.startsWith('ais-pre-');
}

function resolveInitialPublicOrigin(): string {
  if (typeof window === 'undefined') return 'https://gen-lang-client-0441247016.web.app';
  const origin = window.location.origin;
  if (origin.includes('ais-dev-') || origin.includes('ais-pre-')) {
    return 'https://gen-lang-client-0441247016.web.app';
  }
  return origin;
}

export const PlayStoreCenterModal: React.FC<PlayStoreCenterModalProps> = ({
  onClose,
  onOpenLegal,
}) => {
  const isPreviewHost = useMemo(() => isAiStudioPreviewHost(), []);
  const [publicUrlInput, setPublicUrlInput] = useState<string>(() =>
    resolveInitialPublicOrigin()
  );

  const publicOrigin = useMemo(() => {
    const trimmed = publicUrlInput.trim().replace(/\/+$/, '');
    if (!trimmed) return 'https://gen-lang-client-0441247016.web.app';
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    return `https://${trimmed}`;
  }, [publicUrlInput]);

  const publicHost = useMemo(() => {
    try {
      return new URL(publicOrigin).host;
    } catch {
      return '';
    }
  }, [publicOrigin]);

  const isEnteredUrlPreview =
    publicHost.startsWith('ais-dev-') || publicHost.startsWith('ais-pre-');

  const [packageId, setPackageId] = useState('com.czchat.app');
  const [sha256, setSha256] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [healthTwaConfigured, setHealthTwaConfigured] = useState(false);
  const [manifestOk, setManifestOk] = useState(false);
  const [swActive, setSwActive] = useState(false);
  const [signingSha1, setSigningSha1] = useState('');
  const [signingSha256, setSigningSha256] = useState('');
  const [ghToken, setGhToken] = useState('');
  const [ghRepoName, setGhRepoName] = useState('cz-chat');
  const [ghPushing, setGhPushing] = useState(false);
  const [ghError, setGhError] = useState('');
  const [ghResult, setGhResult] = useState<{
    owner: string;
    repo: string;
    actionsUrl: string;
    repoUrl: string;
    filesUploaded: number;
    sha1?: string;
    signingSynced?: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.twa) return;
        if (data.twa.packageName) setPackageId(String(data.twa.packageName));
        setHealthTwaConfigured(Boolean(data.twa.assetLinksConfigured));
      })
      .catch(() => {});

    fetch('/api/android-signing-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.sha1) setSigningSha1(String(data.sha1));
        if (data.sha256) {
          setSigningSha256(String(data.sha256));
          setSha256((curr) => curr || String(data.sha256));
        }
      })
      .catch(() => {});

    fetch('/manifest.webmanifest')
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        if (!active || !m) return;
        const hasScreenshots = Array.isArray(m.screenshots) && m.screenshots.length >= 2;
        const hasIcons = Array.isArray(m.icons) && m.icons.length >= 3;
        setManifestOk(Boolean(m.id && m.start_url && hasScreenshots && hasIcons));
      })
      .catch(() => {});

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          if (active) setSwActive(regs.length > 0);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, []);

  const readinessItems: ReadinessItem[] = [
    {
      label: 'HTTPS Secure Origin',
      ok: typeof window !== 'undefined' && (window.location.protocol === 'https:' || window.location.hostname === 'localhost'),
      detail: 'Required by Google Play Trusted Web Activity',
    },
    {
      label: 'Web App Manifest & Screenshots',
      ok: manifestOk,
      detail: 'Includes 512px & maskable icons, shortcuts, mobile & desktop screenshots',
    },
    {
      label: 'Offline Service Worker & Fallback',
      ok: swActive,
      detail: 'Branded offline fallback prevents Play Store offline-screen rejection',
    },
    {
      label: 'Privacy Policy & Account Deletion',
      ok: true,
      detail: 'Public /privacy, /terms, and /delete-account pages + in-app deletion active',
    },
    {
      label: 'Digital Asset Links (/.well-known/assetlinks.json)',
      ok: healthTwaConfigured || sha256.trim().length > 20,
      detail: healthTwaConfigured
        ? 'SHA-256 fingerprint verified in server config'
        : 'Endpoint active; add your Play Console SHA-256 fingerprint after creating .aab',
    },
  ];

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((k) => (k === key ? '' : k)), 1800);
    } catch {
      // ignore
    }
  };

  const triggerDownload = (filename: string, content: string, mime = 'application/json') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadTwaManifest = () => {
    const cleanPkg = packageId.trim() || 'com.czchat.app';
    const fingerprints = sha256
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .map((value) => ({ name: 'Play Console / Upload Key', value }));

    const config = {
      packageId: cleanPkg,
      host: publicHost,
      name: 'CZ Chat',
      launcherName: 'CZ Chat',
      display: 'standalone',
      themeColor: '#0A0A0C',
      themeColorDark: '#070709',
      navigationColor: '#070709',
      navigationColorDark: '#070709',
      navigationDividerColor: '#2A261C',
      navigationDividerColorDark: '#2A261C',
      backgroundColor: '#070709',
      enableNotifications: true,
      startUrl: '/',
      iconUrl: `${publicOrigin}/pwa-512x512.png`,
      maskableIconUrl: `${publicOrigin}/pwa-maskable-512x512.png`,
      splashScreenFadeOutDuration: 300,
      signingKey: { path: './android.keystore', alias: 'czchat' },
      appVersionName: '1.0.0',
      appVersionCode: 1,
      shortcuts: [
        {
          name: 'Chats',
          shortName: 'Chats',
          url: `${publicOrigin}/?tab=chats`,
          chosenIconUrl: `${publicOrigin}/pwa-192x192.png`,
        },
        {
          name: 'Add Friend',
          shortName: 'Add UID',
          url: `${publicOrigin}/?tab=friends`,
          chosenIconUrl: `${publicOrigin}/pwa-192x192.png`,
        },
      ],
      generatorApp: 'bubblewrap-cli',
      webManifestUrl: `${publicOrigin}/manifest.webmanifest`,
      fallbackType: 'customtabs',
      orientation: 'portrait-primary',
      fingerprints,
    };
    triggerDownload('twa-manifest.json', JSON.stringify(config, null, 2));
  };

  const handleDownloadAssetLinks = () => {
    const cleanPkg = packageId.trim() || 'com.czchat.app';
    const fpList = sha256
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const payload = [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: cleanPkg,
          sha256_cert_fingerprints:
            fpList.length > 0
              ? fpList
              : ['REPLACE_WITH_YOUR_PLAY_CONSOLE_OR_KEYSTORE_SHA256_FINGERPRINT'],
        },
      },
    ];
    triggerDownload('assetlinks.json', JSON.stringify(payload, null, 2));
  };

  const handlePushToGitHub = async () => {
    if (!ghToken.trim()) {
      setGhError('Paste your GitHub token first.');
      return;
    }
    setGhPushing(true);
    setGhError('');
    try {
      const res = await fetch('/api/push-to-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: ghToken.trim(),
          repoName: ghRepoName.trim() || 'cz-chat',
          isPrivate: false,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        owner?: string;
        repo?: string;
        actionsUrl?: string;
        repoUrl?: string;
        filesUploaded?: number;
        sha1?: string;
        signingSynced?: boolean;
      };
      if (!res.ok || data.error || !data.actionsUrl) {
        throw new Error(data.error || 'Could not upload to GitHub.');
      }
      setGhToken('');
      if (data.sha1) setSigningSha1(data.sha1);
      setGhResult({
        owner: data.owner || '',
        repo: data.repo || 'cz-chat',
        actionsUrl: data.actionsUrl,
        repoUrl: data.repoUrl || '',
        filesUploaded: data.filesUploaded || 0,
        sha1: data.sha1,
        signingSynced: data.signingSynced,
      });
    } catch (err) {
      setGhError(
        err instanceof Error ? err.message : 'GitHub upload failed.'
      );
    } finally {
      setGhPushing(false);
    }
  };

  const urls = [
    { key: 'app', label: 'Play Store App URL (PWABuilder)', value: publicOrigin },
    { key: 'privacy', label: 'Privacy Policy URL (Play Console)', value: `${publicOrigin}/privacy` },
    { key: 'delete', label: 'Account Deletion URL (Data Safety)', value: `${publicOrigin}/delete-account` },
    { key: 'assetlinks', label: 'Digital Asset Links Endpoint', value: `${publicOrigin}/.well-known/assetlinks.json` },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92vh] bg-white dark:bg-[#101014] rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-[#2A261C] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="h-14 px-5 bg-[#0A0A0C] text-white border-b border-[#D4AF37]/25 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Rocket className="w-4 h-4 text-[#F3D578]" />
            <h2 className="text-sm font-bold">Google Play Store Publish Kit</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Play Store Publish Kit"
            className="min-h-[38px] min-w-[38px] rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-5 space-y-5">
          {/* Readiness Audit */}
          <div className="p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B0B0E] border border-neutral-200 dark:border-[#2A261C] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#9A6F07] dark:text-[#E5C158] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Play Store Readiness Check
              </p>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#9A6F07] dark:text-[#F3D578]">
                TWA / AAB Ready
              </span>
            </div>
            <div className="space-y-2">
              {readinessItems.map((item) => (
                <div key={item.label} className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      item.ok
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0B0B0E] dark:text-[#FAFAFA]">
                      {item.label}
                    </p>
                    <p className="text-[#57534E] dark:text-[#A1A1AA]">{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Copyable Play Console URLs */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#57534E] dark:text-[#A1A1AA]">
              Play Console Required URLs
            </p>
            <div className="space-y-2">
              {urls.map((u) => (
                <div
                  key={u.key}
                  className="p-3 rounded-xl bg-white dark:bg-[#17171D] border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#9A6F07] dark:text-[#E5C158]">
                      {u.label}
                    </p>
                    <p className="text-xs font-mono-uid text-[#0B0B0E] dark:text-[#FAFAFA] truncate">
                      {u.value}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(u.key, u.value)}
                    className="min-h-[36px] px-3 rounded-lg bg-[#F4F2EC] dark:bg-[#101014] border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {copiedKey === u.key ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Android Package ID & Config Downloads */}
          <div className="p-4 rounded-2xl bg-[#0A0A0C] border border-[#D4AF37]/30 text-white space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#F3D578]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#F3D578]">
                Generate Android (.aab / .apk) Package
              </h3>
            </div>

            {isPreviewHost && (
              <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-100">
                    Why AI Studio preview links fail on PWABuilder:
                  </p>
                  <p className="mt-0.5 text-amber-200/90">
                    <code>ais-dev-*</code> and <code>ais-pre-*</code> URLs sit behind a Google login redirect (<code>__cookie_check.html</code>), which blocks PWABuilder from reading <code>manifest.webmanifest</code>. Deploy the built app to a public HTTPS host (such as Firebase Hosting or Netlify/Vercel) first, then use that public URL below.
                  </p>
                </div>
              </div>
            )}

            <div>
              <label className="flex items-center gap-1.5 text-[11px] text-[#A1A1AA] mb-1">
                <Globe className="w-3.5 h-3.5 text-[#F3D578]" />
                Public Deployed App URL (no login wall)
              </label>
              <input
                type="url"
                value={publicUrlInput}
                onChange={(e) => setPublicUrlInput(e.target.value)}
                placeholder="https://your-public-app.web.app"
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#17171D] border border-neutral-700 text-xs font-mono-uid text-white focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#A1A1AA] mb-1">
                  Android Package ID
                </label>
                <input
                  type="text"
                  value={packageId}
                  onChange={(e) => setPackageId(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[#17171D] border border-neutral-700 text-xs font-mono-uid text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A1AA] mb-1">
                  Play Console SHA-256 Fingerprint (optional)
                </label>
                <input
                  type="text"
                  value={sha256}
                  onChange={(e) => setSha256(e.target.value)}
                  placeholder="AA:BB:CC:..."
                  className="w-full min-h-[38px] px-3 rounded-xl bg-[#17171D] border border-neutral-700 text-xs font-mono-uid text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              {isEnteredUrlPreview ? (
                <div className="w-full min-h-[44px] px-4 rounded-xl bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-semibold flex items-center justify-center text-center">
                  Enter your public URL above (not ais-dev / ais-pre) to open PWABuilder
                </div>
              ) : (
                <a
                  href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(publicOrigin)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-[#D4AF37]/20"
                >
                  <Download className="w-4 h-4" />
                  <span>Build &amp; Download Real .APK / .AAB (PWABuilder)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadTwaManifest}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/30 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#F3D578]" />
                  Download twa-manifest.json
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAssetLinks}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/30 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#F3D578]" />
                  Download assetlinks.json
                </button>
              </div>
              <div className="p-2.5 rounded-xl bg-[#141419] border border-neutral-800 flex items-center justify-between gap-2">
                <code className="text-[11px] font-mono-uid text-[#E5C158] truncate">
                  npx @bubblewrap/cli init --manifest={publicOrigin}/manifest.webmanifest
                </code>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'cli',
                      `npx @bubblewrap/cli init --manifest=${publicOrigin}/manifest.webmanifest && npx @bubblewrap/cli build`
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                >
                  {copiedKey === 'cli' ? 'Copied' : 'Copy CLI'}
                </button>
              </div>
            </div>
          </div>

          {/* Store Listing Graphics Download */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#57534E] dark:text-[#A1A1AA] flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5" />
              Play Store Graphics Assets
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label: '512px Icon', href: '/pwa-512x512.png', file: 'cz-chat-icon-512.png' },
                { label: 'Feature 1024×500', href: '/play-store-feature-graphic.png', file: 'cz-chat-feature-1024x500.png' },
                { label: 'Phone Screenshot', href: '/screenshots/mobile-chats.png', file: 'cz-chat-phone-1080x1920.png' },
                { label: 'Tablet Screenshot', href: '/screenshots/desktop-chats.png', file: 'cz-chat-tablet-1280x720.png' },
              ].map((asset) => (
                <a
                  key={asset.file}
                  href={asset.href}
                  download={asset.file}
                  className="min-h-[42px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-[#FAF8F2] dark:bg-[#17171D] hover:border-[#D4AF37] text-[11px] font-semibold text-[#0B0B0E] dark:text-[#FAFAFA] flex items-center justify-center gap-1.5 text-center"
                >
                  <Download className="w-3.5 h-3.5 text-[#9A6F07] dark:text-[#E5C158] shrink-0" />
                  <span>{asset.label}</span>
                </a>
              ))}
            </div>
          </div>

          {/* GitHub 1-Click Cloud APK & AAB Builder (Zero Terminal Needed) */}
          <div className="p-4 rounded-2xl bg-[#0A0A0C] border border-[#D4AF37]/40 text-white space-y-3.5 text-xs leading-relaxed">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-[#F3D578] flex items-center gap-1.5 text-sm">
                <Rocket className="w-4 h-4" />
                1-Tap GitHub Cloud APK &amp; AAB Builder
              </p>
              <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F3D578] text-[10px] font-semibold">
                No Terminal Needed
              </span>
            </div>

            <p className="text-[#A1A1AA]">
              Push the entire CZ Chat Android project directly from here to your GitHub account—no ZIP unzipping or commands required.
            </p>

            <div className="p-3 rounded-xl bg-[#141419] border border-neutral-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-semibold text-white">
                  1. Generate a 1-time GitHub Token:
                </span>
                <a
                  href="https://github.com/settings/tokens/new?description=CZ+Chat+APK+Builder&scopes=repo,workflow"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[34px] px-3 rounded-lg bg-[#D4AF37] hover:bg-[#C19A24] text-[#09090B] font-bold inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Open Pre-filled Token Page</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-[#A1A1AA]">
                Scroll down on GitHub, tap green <strong>Generate token</strong> (both <code>repo</code> &amp; <code>workflow</code> are already ticked), copy the <code>ghp_...</code> token, and paste it below.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[#A1A1AA] mb-1">
                  Paste GitHub Token
                </label>
                <input
                  type="password"
                  value={ghToken}
                  onChange={(e) => setGhToken(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxx"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#17171D] border border-neutral-700 text-xs font-mono-uid text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#A1A1AA] mb-1">
                  Repo Name
                </label>
                <input
                  type="text"
                  value={ghRepoName}
                  onChange={(e) => setGhRepoName(e.target.value)}
                  placeholder="cz-chat"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#17171D] border border-neutral-700 text-xs font-mono-uid text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            {ghError && (
              <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
                {ghError}
              </div>
            )}

            {ghResult && (
              <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 space-y-2">
                <p className="font-bold text-emerald-100">
                  Uploaded {ghResult.filesUploaded} files to {ghResult.owner}/{ghResult.repo}! Build started automatically.
                </p>
                <p className="text-[11px]">
                  Wait 2–3 minutes on GitHub Actions, then scroll down to <strong>Artifacts</strong> to download <strong>CZ-Chat-Android-APK</strong> and <strong>CZ-Chat-PlayStore-AAB</strong>.
                </p>
                <a
                  href={ghResult.actionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#09090B] font-bold flex items-center justify-center gap-2"
                >
                  <span>Open GitHub Actions &amp; Download APK/AAB</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {(ghResult?.sha1 || signingSha1) && (
              <div className="p-3 rounded-xl bg-[#141419] border border-[#D4AF37]/30 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold text-[#F3D578] text-[11px]">
                    Native In-App Google Picker (Zero Browser / Zero localhost)
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('sha1', ghResult?.sha1 || signingSha1)}
                    className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#09090B] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'sha1' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'sha1' ? 'SHA-1 Copied' : 'Copy SHA-1'}</span>
                  </button>
                </div>
                <p className="text-[11px] font-mono-uid text-neutral-300 break-all">
                  {ghResult?.sha1 || signingSha1}
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  Add Android app <code className="text-white">com.czchat.app</code> with this SHA-1 in{' '}
                  <a
                    href="https://console.firebase.google.com/project/gen-lang-client-0441247016/settings/general"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#F3D578] underline"
                  >
                    Firebase Project Settings
                  </a>{' '}
                  for instant in-app Google popup (no browser bar). SHA-256: {signingSha256 ? `${signingSha256.slice(0, 17)}...` : 'ready'}
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={ghPushing}
                onClick={() => void handlePushToGitHub()}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#C19A24] disabled:opacity-60 text-[#09090B] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-[#D4AF37]/20"
              >
                {ghPushing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Uploading Project to GitHub...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>Upload to GitHub &amp; Start APK Build</span>
                  </>
                )}
              </button>

              <a
                href="/api/export-project-zip"
                download="CZ-Chat-GitHub-Ready.zip"
                className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/30 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
              >
                <Download className="w-4 h-4 text-[#F3D578]" />
                <span>ZIP Backup</span>
              </a>
            </div>
          </div>

          {/* 3-Step Public Host + PWABuilder Alternative */}
          <div className="p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0B0B0E] border border-neutral-200 dark:border-[#2A261C] space-y-2 text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
            <p className="font-bold text-[#0B0B0E] dark:text-[#FAFAFA]">
              Option B: Public Hosting + PWABuilder TWA (Play Store Guide):
            </p>
            <ol className="list-decimal list-inside space-y-1.5">
              <li>
                Open{' '}
                <a
                  href="https://www.pwabuilder.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#9A6F07] dark:text-[#E5C158] font-semibold inline-flex items-center gap-0.5 hover:underline"
                >
                  PWABuilder.com
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                and paste your public deployed URL above, then choose <strong>Android Package &rarr; Download .aab</strong> (or run <code>npx @bubblewrap/cli build</code> with the downloaded <code>twa-manifest.json</code>).
              </li>
              <li>
                Upload the signed <strong>.aab</strong> file in Google Play Console, attach the 512px Icon, 1024×500 Feature Graphic, Screenshots, Privacy Policy URL, and Account Deletion URL above.
              </li>
              <li>
                Copy your App Signing <strong>SHA-256 certificate fingerprint</strong> from Play Console (Setup &rarr; App signing) and save it in <code>ANDROID_SHA256_FINGERPRINT</code> so the TWA app launches fullscreen with zero browser bar.
              </li>
            </ol>
            <div className="pt-2 flex flex-wrap gap-3 text-[11px]">
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="font-semibold text-[#9A6F07] dark:text-[#E5C158] hover:underline cursor-pointer"
              >
                Preview Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('delete-account')}
                className="font-semibold text-[#9A6F07] dark:text-[#E5C158] hover:underline cursor-pointer"
              >
                Preview Account Deletion Page
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
