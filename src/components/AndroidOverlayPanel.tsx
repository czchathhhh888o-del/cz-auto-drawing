import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  Square,
  UploadCloud,
} from 'lucide-react';
import {
  type CanvasBoxBounds,
  type NativeAndroidStatus,
  pushJobAndStartOverlay,
  readNativeStatus,
  requestAccessibilityPermission,
  requestOverlayPermission,
  stopNativeOverlay,
} from '../lib/nativeBridge';
import type { Stroke } from '../lib/strokeVectorizer';
import { COPY } from '../lib/i18n';

interface AndroidOverlayPanelProps {
  strokes: Stroke[];
  bounds: CanvasBoxBounds;
  speedMode: number;
  roundTimerSec?: number;
  parallelLines?: 1 | 2 | 3;
  overlayConfig?: { scale: 'sm' | 'md' | 'lg'; opacity: number; compact: boolean };
}

export const AndroidOverlayPanel: React.FC<AndroidOverlayPanelProps> = ({
  strokes,
  bounds,
  speedMode,
  roundTimerSec = 10,
  parallelLines = 1,
  overlayConfig,
}) => {
  const t = COPY;
  const [nativeStatus, setNativeStatus] = useState<NativeAndroidStatus>(() => readNativeStatus());
  const [ghToken, setGhToken] = useState('');
  const [repoName, setRepoName] = useState('cz-auto-drawing');
  const [isPrivate, setIsPrivate] = useState(false);
  const [buildPending, setBuildPending] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [buildResult, setBuildResult] = useState<{
    owner: string;
    repo: string;
    repoUrl: string;
    actionsUrl: string;
    filesUploaded: number;
  } | null>(null);

  const refreshStatus = () => {
    setNativeStatus(readNativeStatus());
  };

  useEffect(() => {
    const onFocus = () => refreshStatus();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const handleLaunchOverlay = () => {
    const ok = pushJobAndStartOverlay(
      strokes,
      bounds,
      speedMode,
      roundTimerSec,
      overlayConfig,
      parallelLines
    );
    if (ok) {
      refreshStatus();
    }
  };

  const handlePushGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuildError(null);
    setBuildResult(null);
    if (!ghToken.trim()) {
      setBuildError('Paste your GitHub personal access token (ghp_...) first.');
      return;
    }
    setBuildPending(true);
    try {
      const res = await fetch('/api/push-to-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: ghToken.trim(),
          repoName: repoName.trim() || 'cz-auto-drawing',
          isPrivate,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        owner?: string;
        repo?: string;
        repoUrl?: string;
        actionsUrl?: string;
        filesUploaded?: number;
      };
      if (!res.ok || data.error || !data.actionsUrl) {
        throw new Error(data.error || 'GitHub upload failed.');
      }
      setGhToken('');
      setBuildResult({
        owner: data.owner || '',
        repo: data.repo || repoName,
        repoUrl: data.repoUrl || '',
        actionsUrl: data.actionsUrl,
        filesUploaded: data.filesUploaded || 0,
      });
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : 'Unable to start APK cloud build.');
    } finally {
      setBuildPending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-6">
      {/* 1-Click GitHub Cloud APK Builder */}
      <form
        onSubmit={handlePushGitHub}
        className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Rocket className="w-5 h-5 text-[#2563EB]" />
            <h2 className="text-base font-bold text-slate-900">{t.githubBuildTitle}</h2>
          </div>
          <span className="text-xs font-medium text-slate-500">Automated Cloud Build</span>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{t.githubBuildDesc}</p>

        {/* Pre-filled 1-Click GitHub Token Generator */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900">{t.githubTokenStepTitle}</span>
            <a
              href="https://github.com/settings/tokens/new?description=CZ+Auto+Drawing+APK+Builder&scopes=repo,workflow"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{t.githubOpenTokenBtn}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{t.githubTokenStepHint}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="sm:col-span-2 flex flex-col gap-1.5 text-xs font-medium text-slate-700">
            <span>{t.githubTokenLabel}</span>
            <input
              type="password"
              value={ghToken}
              onChange={(e) => setGhToken(e.target.value)}
              placeholder="ghp_xxxxxxxxxxxx"
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:border-[#2563EB]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700">
            <span>{t.githubRepoLabel}</span>
            <input
              type="text"
              value={repoName}
              onChange={(e) => setRepoName(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:border-[#2563EB]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="accent-[#2563EB]"
            />
            <span>Private repository</span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/api/export-project-zip"
              download="CZ-Auto-Drawing-Android.zip"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.downloadZipBtn}</span>
            </a>
            <button
              type="submit"
              disabled={buildPending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              {buildPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Uploading &amp; Starting Build...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="w-4 h-4" />
                  <span>{t.githubBuildBtn}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {buildError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            {buildError}
          </div>
        )}

        {buildResult && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950 flex flex-col gap-2.5">
            <p className="font-bold">
              Uploaded {buildResult.filesUploaded} files to {buildResult.owner}/{buildResult.repo}.
              APK compilation is now running on GitHub Actions.
            </p>
            <p className="text-emerald-800">
              Wait 2–3 minutes on GitHub Actions, scroll to <strong>Artifacts</strong>, and download{' '}
              <strong>CZ-Auto-Drawing-Android-APK</strong>.
            </p>
            <a
              href={buildResult.actionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white"
            >
              <span>Open GitHub Actions &amp; Download APK</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </form>

      {/* Native Android Runtime Section */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[#2563EB]" />
            <h2 className="text-base font-bold text-slate-900">
              {nativeStatus.nativeAndroid ? t.nativeReadyTitle : t.androidNoticeTitle}
            </h2>
          </div>
          {nativeStatus.nativeAndroid && (
            <button
              type="button"
              onClick={refreshStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          )}
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">{t.androidNoticeBody}</p>

        {nativeStatus.nativeAndroid && (
          <div className="flex flex-col gap-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5">
                <div className="flex items-center gap-2.5">
                  <Layers className="w-4 h-4 text-slate-600" />
                  <span className="text-xs font-semibold text-slate-800">{t.permOverlay}</span>
                </div>
                {nativeStatus.overlayGranted ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    {t.granted}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={requestOverlayPermission}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {t.grantPerm}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-slate-600" />
                  <span className="text-xs font-semibold text-slate-800">
                    {t.permAccessibility}
                  </span>
                </div>
                {nativeStatus.accessibilityEnabled ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    {t.granted}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={requestAccessibilityPermission}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {t.grantPerm}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleLaunchOverlay}
                disabled={strokes.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-sm font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" />
                <span>{t.launchOverlayBtn}</span>
              </button>
              {nativeStatus.overlayRunning && (
                <button
                  type="button"
                  onClick={() => {
                    stopNativeOverlay();
                    refreshStatus();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Square className="w-4 h-4" />
                  <span>{t.stopOverlayBtn}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Step-by-Step Phone Usage Guide */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-3">
        <h3 className="text-sm font-bold text-slate-900">{t.howItWorksTitle}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700 leading-relaxed">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">{t.step1}</div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">{t.step2}</div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">{t.step3}</div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">{t.step4}</div>
        </div>
      </div>

      {/* Android Installation & Restricted Settings Guide */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 flex flex-col gap-2.5 text-xs text-amber-950">
        <h3 className="text-sm font-bold text-amber-950">
          Troubleshooting APK Install or Restricted Accessibility Setting
        </h3>
        <ol className="list-decimal list-inside space-y-1.5 leading-relaxed text-amber-900">
          <li>
            If Google Play Protect blocks installation, open <strong>Google Play Store</strong> &rarr;
            tap your <strong>Profile Icon</strong> &rarr; <strong>Play Protect</strong> &rarr; tap{' '}
            <strong>Settings</strong> and toggle off <strong>Scan apps with Play Protect</strong>{' '}
            while installing <strong>CZ-Auto-Drawing.apk</strong>.
          </li>
          <li>
            If Android shows <strong>Restricted setting</strong> when enabling Accessibility, open{' '}
            <strong>Settings &rarr; Apps &rarr; CZ Auto Drawing &rarr; ⋮ (top-right menu) &rarr; Allow restricted settings</strong>,
            then return to Accessibility and toggle <strong>CZ Auto Drawing</strong> on.
          </li>
        </ol>
      </div>
    </div>
  );
};
