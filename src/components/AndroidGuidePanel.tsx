import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Rocket,
  ShieldAlert,
  Smartphone,
  Speaker,
  UploadCloud,
} from 'lucide-react';

const ANDROID_MANIFEST_SNIPPET = `<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
<uses-permission android:name="android.permission.BLUETOOTH_SCAN"
    android:usesPermissionFlags="neverForLocation" />
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />`;

const ANDROID_KOTLIN_SNIPPET = `val bluetoothManager = context.getSystemService(BluetoothManager::class.java)
val adapter = bluetoothManager?.adapter

// 1. Get paired Bluetooth speakers (requires BLUETOOTH_CONNECT permission)
val bondedSpeakers = adapter?.bondedDevices?.filter { device ->
    device.bluetoothClass?.majorDeviceClass == BluetoothClass.Device.Major.AUDIO_VIDEO
} ?: emptyList()

// 2. Connect A2DP audio profile to selected speaker
adapter?.getProfileProxy(context, object : BluetoothProfile.ServiceListener {
    override fun onServiceConnected(profile: Int, proxy: BluetoothProfile) {
        if (profile == BluetoothProfile.A2DP) {
            val a2dp = proxy as BluetoothA2dp
            // System / MediaRouter routes audio once A2DP sink connects
        }
    }
    override fun onServiceDisconnected(profile: Int) {}
}, BluetoothProfile.A2DP)`;

export const AndroidGuidePanel: React.FC = () => {
  const [copiedKey, setCopiedKey] = useState<'manifest' | 'kotlin' | null>(null);

  // GitHub Token & APK Cloud Builder state
  const [ghToken, setGhToken] = useState('');
  const [repoName, setRepoName] = useState('soundbridge-speaker-app');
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

  const handleCopy = (key: 'manifest' | 'kotlin', text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  const handlePushGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuildError(null);
    setBuildResult(null);

    if (!ghToken.trim()) {
      setBuildError('Pehle apna GitHub Personal Access Token (ghp_...) paste karein.');
      return;
    }

    setBuildPending(true);
    try {
      const res = await fetch('/api/push-to-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: ghToken.trim(),
          repoName: repoName.trim() || 'soundbridge-speaker-app',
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
    <div className="space-y-6">
      {/* 1-Click GitHub Token & APK Cloud Builder */}
      <form
        onSubmit={(e) => void handlePushGitHub(e)}
        className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <Rocket className="w-5 h-5 text-[#2563EB]" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                GitHub Token &amp; Android APK Builder
              </h2>
              <p className="text-xs text-slate-500">
                Push full source code to your GitHub repository and compile an installable Android APK automatically.
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500">GitHub Actions Build</span>
        </div>

        {/* Step 1: 1-Click GitHub Token Generator */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">
              Step 1: Generate GitHub Token (repo + workflow permissions)
            </span>
            <a
              href="https://github.com/settings/tokens/new?description=SoundBridge+APK+Builder&scopes=repo,workflow"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Create GitHub Token</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Click &ldquo;Create GitHub Token&rdquo; — GitHub will pre-select both{' '}
            <code className="font-mono-tabular">repo</code> and{' '}
            <code className="font-mono-tabular">workflow</code> checkboxes. Scroll down, click{' '}
            <strong>Generate token</strong>, copy the <code className="font-mono-tabular">ghp_...</code>{' '}
            token, and paste it below.
          </p>
        </div>

        {/* Step 2: Token + Repo Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="sm:col-span-2 flex flex-col gap-1.5 text-xs font-medium text-slate-700">
            <span>GitHub Personal Access Token (ghp_...)</span>
            <input
              type="password"
              value={ghToken}
              onChange={(e) => setGhToken(e.target.value)}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
              className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:border-[#2563EB]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700">
            <span>Repository Name</span>
            <input
              type="text"
              value={repoName}
              onChange={(e) => setRepoName(e.target.value)}
              placeholder="soundbridge-speaker-app"
              className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:border-[#2563EB]"
            />
          </label>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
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
              download="SoundBridge-Android.zip"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Project ZIP</span>
            </a>

            <button
              type="submit"
              disabled={buildPending}
              className="min-h-[40px] inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              {buildPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Pushing &amp; Starting Build...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="w-4 h-4" />
                  <span>Push to GitHub &amp; Build APK</span>
                </>
              )}
            </button>
          </div>
        </div>

        {buildError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {buildError}
          </div>
        )}

        {buildResult && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950 space-y-2.5">
            <p className="font-semibold">
              Uploaded {buildResult.filesUploaded} files to {buildResult.owner}/{buildResult.repo}.
              Android APK compilation is now running on GitHub Actions.
            </p>
            <p className="text-emerald-800">
              Wait 2–3 minutes on GitHub Actions, scroll down to <strong>Artifacts</strong>, and download{' '}
              <strong>SoundBridge-Android-APK</strong>.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildResult.actionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white"
              >
                <span>Open GitHub Actions &amp; Download APK</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {buildResult.repoUrl && (
                <a
                  href={buildResult.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100/40 text-xs font-semibold text-emerald-900"
                >
                  <span>Open Repository</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </form>

      {/* Technical Feasibility Overview */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          Kya Ye Application Ban Sakti Hai? — Architecture Summary
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 max-w-3xl">
          Bluetooth speaker connection aur 2-device audio control 3 layers par kaam karta hai:
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Speaker className="h-4 w-4 text-[#2563EB]" />
              <span>1. Web &amp; Dual-Device Sync</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Device Bluetooth settings se speaker pair karne ke baad, SoundBridge directly us speaker par audio route (<code className="font-mono-tabular">setSinkId</code>) aur 2 devices ko ek hi room mein connect karta hai.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Smartphone className="h-4 w-4 text-emerald-600" />
              <span>2. Native Android APK</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Upar diye GitHub builder se APK compile karke aap Android par install kar sakte hain; native Kotlin code mein <code className="font-mono-tabular">BluetoothAdapter</code> aur <code className="font-mono-tabular">BluetoothA2dp</code> hooks use hote hain.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              <span>3. Hardware Security Rule</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Agar speaker kisi aur ke phone se connected hai, toh bina speaker ke pairing button ya purane device ke disconnect kiye koi app zabardasti hijack nahi kar sakti.
            </p>
          </div>
        </div>
      </section>

      {/* Native Android Blueprint */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h3 className="text-base font-semibold text-slate-900">
            Native Android A2DP Integration Reference
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            AndroidManifest.xml already includes Bluetooth permissions; add this Kotlin profile listener if extending native A2DP controls.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">AndroidManifest.xml Permissions</span>
              <button
                type="button"
                onClick={() => handleCopy('manifest', ANDROID_MANIFEST_SNIPPET)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
              >
                {copiedKey === 'manifest' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === 'manifest' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-slate-200 font-mono-tabular">
              <code>{ANDROID_MANIFEST_SNIPPET}</code>
            </pre>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">Kotlin A2DP Speaker Discovery</span>
              <button
                type="button"
                onClick={() => handleCopy('kotlin', ANDROID_KOTLIN_SNIPPET)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
              >
                {copiedKey === 'kotlin' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey === 'kotlin' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-slate-200 font-mono-tabular">
              <code>{ANDROID_KOTLIN_SNIPPET}</code>
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
};
