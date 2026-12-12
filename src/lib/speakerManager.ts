import type { AudioOutputDeviceInfo, BleScannedDevice } from '../types/audio';

const BLUETOOTH_KEYWORDS = [
  'bluetooth',
  'a2dp',
  'stereo',
  'hands-free',
  'jbl',
  'boat',
  'sony',
  'bose',
  'marshall',
  'anker',
  'soundcore',
  'airpods',
  'buds',
  'earbuds',
  'headphone',
  'headset',
  'wireless',
  'speaker',
  'b&o',
  'harman',
  'sennheiser',
  'skullcandy',
  'tribit',
  'mi ',
  'realme',
  'oneplus',
];

function isLikelyBluetoothLabel(label: string): boolean {
  const lower = label.toLowerCase();
  return BLUETOOTH_KEYWORDS.some((kw) => lower.includes(kw));
}

export interface BrowserCapabilities {
  canEnumerateOutputs: boolean;
  canSelectAudioOutput: boolean;
  canSetSinkId: boolean;
  canWebBluetooth: boolean;
  isSecureContext: boolean;
}

export function getBrowserCapabilities(): BrowserCapabilities {
  const hasMediaDevices = typeof navigator !== 'undefined' && !!navigator.mediaDevices;
  const canSelectAudioOutput =
    hasMediaDevices &&
    typeof (navigator.mediaDevices as MediaDevices & { selectAudioOutput?: unknown })
      .selectAudioOutput === 'function';
  const canSetSinkId =
    typeof HTMLMediaElement !== 'undefined' &&
    ('setSinkId' in HTMLMediaElement.prototype ||
      (typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype));
  const canWebBluetooth =
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    typeof (navigator as Navigator & { bluetooth?: { requestDevice?: unknown } }).bluetooth
      ?.requestDevice === 'function';

  return {
    canEnumerateOutputs: hasMediaDevices && typeof navigator.mediaDevices.enumerateDevices === 'function',
    canSelectAudioOutput,
    canSetSinkId,
    canWebBluetooth,
    isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
  };
}

export async function enumerateAudioOutputSpeakers(): Promise<{
  devices: AudioOutputDeviceInfo[];
  hasNamedLabels: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return { devices: [], hasNamedLabels: false };
  }

  const all = await navigator.mediaDevices.enumerateDevices();
  const outputs = all.filter((d) => d.kind === 'audiooutput');
  const hasNamedLabels = outputs.some((d) => d.label.trim().length > 0);

  const devices: AudioOutputDeviceInfo[] = outputs.map((d, index) => {
    const rawLabel = d.label.trim();
    const label = rawLabel || (d.deviceId === 'default' ? 'System Default Audio Output' : `Audio Output ${index + 1}`);
    return {
      deviceId: d.deviceId,
      label,
      groupId: d.groupId,
      isDefault: d.deviceId === 'default',
      isLikelyBluetooth: rawLabel ? isLikelyBluetoothLabel(rawLabel) : false,
    };
  });

  return { devices, hasNamedLabels };
}

export async function promptAndUnlockAudioOutputs(): Promise<{
  selectedDeviceId?: string;
  error?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
    return { error: 'MediaDevices API is not available in this browser.' };
  }

  const mediaDevicesAny = navigator.mediaDevices as MediaDevices & {
    selectAudioOutput?: (opts?: { deviceId?: string }) => Promise<MediaDeviceInfo>;
  };

  // First try the dedicated Speaker Picker API (Chrome/Edge)
  if (typeof mediaDevicesAny.selectAudioOutput === 'function') {
    try {
      const picked = await mediaDevicesAny.selectAudioOutput();
      return { selectedDeviceId: picked.deviceId };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        return { error: 'Speaker selection was cancelled or blocked by browser permissions.' };
      }
      // Fall through to getUserMedia unlock if selectAudioOutput is blocked by iframe policy
    }
  }

  // Fallback: briefly request audio permission so enumerateDevices exposes real Bluetooth speaker names
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return {};
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      return {
        error:
          'Audio permission was denied. Allow audio permission or select your Bluetooth speaker directly from your phone/PC Sound settings.',
      };
    }
    return {
      error:
        err instanceof Error
          ? err.message
          : 'Unable to access audio device list in this browser environment.',
    };
  }
}

interface NavigatorBluetoothDevice {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (service: string) => Promise<{
        getCharacteristic: (char: string) => Promise<{
          readValue: () => Promise<DataView>;
        }>;
      }>;
    }>;
  };
}

export async function scanSingleBleDevice(): Promise<{
  device?: BleScannedDevice;
  error?: string;
}> {
  const navWithBt = navigator as Navigator & {
    bluetooth?: {
      requestDevice: (options: {
        acceptAllDevices: boolean;
        optionalServices?: string[];
      }) => Promise<NavigatorBluetoothDevice>;
    };
  };

  if (!navWithBt.bluetooth?.requestDevice) {
    return {
      error:
        'Web Bluetooth is not supported in this browser (use Chrome or Edge on Desktop/Android over HTTPS).',
    };
  }

  try {
    const btDevice = await navWithBt.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['battery_service', 'device_information', 'generic_access'],
    });

    let connected = false;
    let batteryPercent: number | null = null;

    if (btDevice.gatt) {
      try {
        const server = await btDevice.gatt.connect();
        connected = btDevice.gatt.connected;
        try {
          const batterySvc = await server.getPrimaryService('battery_service');
          const batteryChar = await batterySvc.getCharacteristic('battery_level');
          const value = await batteryChar.readValue();
          batteryPercent = value.getUint8(0);
        } catch {
          // Many devices do not expose GATT battery_service
        }
      } catch {
        // Device selected, GATT connection optional or refused by peripheral
      }
    }

    return {
      device: {
        id: btDevice.id,
        name: btDevice.name?.trim() || 'Unnamed BLE Peripheral',
        connected,
        batteryPercent,
        lastSeenAt: Date.now(),
      },
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') {
      return { error: 'No BLE device selected from the scan prompt.' };
    }
    if (err instanceof DOMException && err.name === 'SecurityError') {
      return {
        error:
          'Web Bluetooth is blocked by permissions policy in this frame. Open the app in a standalone Chrome/Edge tab.',
      };
    }
    return {
      error: err instanceof Error ? err.message : 'Bluetooth scan failed.',
    };
  }
}
