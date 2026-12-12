import React from 'react';
import {
  Bluetooth,
  Check,
  ExternalLink,
  Headphones,
  Plus,
  RefreshCw,
  Search,
  Speaker,
  Volume2,
  X,
} from 'lucide-react';
import type { AudioOutputDeviceInfo, BleScannedDevice } from '../types/audio';
import type { BrowserCapabilities } from '../lib/speakerManager';

interface SpeakerPanelProps {
  outputs: AudioOutputDeviceInfo[];
  selectedSinkId: string;
  secondarySinkId: string | null;
  hasNamedLabels: boolean;
  isRefreshing: boolean;
  isScanningBle: boolean;
  bleDevices: BleScannedDevice[];
  capabilities: BrowserCapabilities;
  speakerMessage: { type: 'info' | 'error' | 'success'; text: string } | null;
  onRefreshSpeakers: () => void;
  onUnlockSpeakers: () => void;
  onSelectSpeaker: (deviceId: string) => void;
  onSelectSecondarySpeaker: (deviceId: string | null) => void;
  onScanBle: () => void;
  onOpenAndroidGuide: () => void;
}

export const SpeakerPanel: React.FC<SpeakerPanelProps> = ({
  outputs,
  selectedSinkId,
  secondarySinkId,
  hasNamedLabels,
  isRefreshing,
  isScanningBle,
  bleDevices,
  capabilities,
  speakerMessage,
  onRefreshSpeakers,
  onUnlockSpeakers,
  onSelectSpeaker,
  onSelectSecondarySpeaker,
  onScanBle,
  onOpenAndroidGuide,
}) => {
  const activeDevice = outputs.find((d) => d.deviceId === selectedSinkId) ?? outputs[0];
  const secondaryDevice = secondarySinkId
    ? outputs.find((d) => d.deviceId === secondarySinkId) ?? null
    : null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Speaker Output Routing</h2>
          <p className="mt-1 text-sm text-slate-600">
            Route music to one speaker or enable Dual Output to play through two paired speakers at once.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefreshSpeakers}
            disabled={isRefreshing}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={onUnlockSpeakers}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            <Speaker className="h-3.5 w-3.5" />
            <span>{capabilities.canSelectAudioOutput ? 'Pick Speaker' : 'Detect Speakers'}</span>
          </button>
        </div>
      </div>

      {/* Active Route Summary */}
      <div className="mt-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 border border-slate-200/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/10 text-[#2563EB]">
              {activeDevice?.isLikelyBluetooth ? (
                <Bluetooth className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs text-slate-500">
                Speaker 1 (Primary) · {capabilities.canSetSinkId ? 'Hardware Routing Ready' : 'System Default Only'}
              </div>
              <div className="truncate text-sm font-semibold text-slate-900">
                {activeDevice ? activeDevice.label : 'System Default Audio Output'}
              </div>
            </div>
          </div>

          {!hasNamedLabels && outputs.length > 0 && (
            <button
              type="button"
              onClick={onUnlockSpeakers}
              className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
            >
              Show Speaker Names
            </button>
          )}
        </div>

        {secondaryDevice && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50/60 px-4 py-2.5 border border-emerald-200/80">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-700">
                <Bluetooth className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-emerald-800">Speaker 2 (Dual Output Active)</div>
                <div className="truncate text-xs font-semibold text-slate-900">
                  {secondaryDevice.label}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectSecondarySpeaker(null)}
              aria-label="Remove second speaker"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-red-600 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {speakerMessage && (
        <div
          role="status"
          className={`mt-4 rounded-xl border px-4 py-3 text-xs leading-relaxed ${
            speakerMessage.type === 'error'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : speakerMessage.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-50 text-slate-700'
          }`}
        >
          {speakerMessage.text}
        </div>
      )}

      {/* Enumerated Audio Output Devices */}
      <div className="mt-5">
        <div className="flex items-center justify-between text-xs font-medium text-slate-500 pb-2">
          <span>Detected Audio Outputs ({outputs.length})</span>
          <span>Set Primary or +2nd Speaker</span>
        </div>

        {outputs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
            <p className="text-sm font-medium text-slate-800">No external audio outputs exposed yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Click “Detect Speakers” above to grant audio device access, or pair your Bluetooth speaker in system Bluetooth settings first.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {outputs.map((device) => {
              const isPrimary = device.deviceId === selectedSinkId;
              const isSecondary = device.deviceId === secondarySinkId;
              return (
                <div
                  key={device.deviceId}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                    isPrimary
                      ? 'bg-[#2563EB]/5'
                      : isSecondary
                        ? 'bg-emerald-50/50'
                        : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSpeaker(device.deviceId)}
                    className="flex flex-1 items-center gap-3 min-w-0 text-left min-h-[40px]"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        isPrimary
                          ? 'bg-[#2563EB] text-white'
                          : isSecondary
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {device.isLikelyBluetooth ? (
                        <Bluetooth className="h-4 w-4" />
                      ) : (
                        <Headphones className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">
                        {device.label}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span>{device.isLikelyBluetooth ? 'Bluetooth Audio' : 'System Audio Device'}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {isPrimary
                            ? 'Primary Active'
                            : isSecondary
                              ? '2nd Speaker Active'
                              : device.isDefault
                                ? 'OS Default'
                                : 'Direct Sink'}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="shrink-0 flex items-center gap-2">
                    {isPrimary ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB]">
                        <Check className="h-4 w-4" />
                        <span>Primary</span>
                      </span>
                    ) : isSecondary ? (
                      <button
                        type="button"
                        onClick={() => onSelectSecondarySpeaker(null)}
                        className="min-h-[32px] rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors"
                      >
                        Remove 2nd
                      </button>
                    ) : (
                      outputs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onSelectSecondarySpeaker(device.deviceId)}
                          className="min-h-[32px] inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add 2nd</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Nearby BLE GATT Scanner */}
      <div className="mt-6 pt-5 border-t border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Nearby BLE Device Scanner</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Hardware multi-phone Bluetooth pairing requires a Multipoint speaker; use the 2-Device Shared Speaker Link to share any speaker across 2 phones.
            </p>
          </div>
          <button
            type="button"
            onClick={onScanBle}
            disabled={isScanningBle}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Search className="h-3.5 w-3.5" />
            <span>{isScanningBle ? 'Scanning...' : 'Scan BLE'}</span>
          </button>
        </div>

        {bleDevices.length > 0 && (
          <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {bleDevices.map((dev) => (
              <div
                key={dev.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-900">{dev.name}</div>
                  <div className="text-slate-500 font-mono-tabular truncate">
                    {dev.connected ? 'GATT Connected' : 'Discovered'}
                    {dev.batteryPercent !== null ? ` · Battery ${dev.batteryPercent}%` : ''}
                  </div>
                </div>
                <span className="text-slate-500 shrink-0">BLE</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>Want native Android A2DP multi-speaker integration?</span>
          <button
            type="button"
            onClick={onOpenAndroidGuide}
            className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
          >
            <span>See Android Guide</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </div>
    </section>
  );
};
