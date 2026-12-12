export interface AudioTrack {
  id: string;
  title: string;
  artist: string;
  duration: number; // seconds
  source: 'builtin' | 'local';
  mimeType: string;
  sizeBytes?: number;
  addedAt: number;
  /** Object URL created for playback */
  objectUrl: string;
}

export interface AudioOutputDeviceInfo {
  deviceId: string;
  label: string;
  groupId: string;
  isDefault: boolean;
  isLikelyBluetooth: boolean;
}

export interface BleScannedDevice {
  id: string;
  name: string;
  connected: boolean;
  batteryPercent: number | null;
  lastSeenAt: number;
}

export interface EqBandConfig {
  id: string;
  frequency: number;
  label: string;
  type: BiquadFilterType;
  gainDb: number; // -12 to +12
}

export interface EqPreset {
  id: string;
  name: string;
  gains: [number, number, number, number, number];
}

export interface RoomDevice {
  clientId: string;
  name: string;
  role: 'host' | 'guest';
  joinedAt: number;
}

export interface RoomSharedTrackMeta {
  id: string;
  title: string;
  artist: string;
  duration: number;
  mimeType: string;
  uploadedBy: string;
  url: string;
  addedAt: number;
}

export interface RoomPlaybackState {
  trackId: string | null;
  title: string;
  artist: string;
  isPlaying: boolean;
  positionSec: number;
  volume: number;
  updatedAt: number;
}

