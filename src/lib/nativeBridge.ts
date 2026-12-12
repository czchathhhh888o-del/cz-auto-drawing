import type { Stroke } from './strokeVectorizer';

export interface CanvasBoxBounds {
  left: number; // 0..1 of phone screen width
  top: number; // 0..1 of phone screen height
  width: number; // 0..1 of phone screen width
  height: number; // 0..1 of phone screen height
}

// Calibrated to match WePlay's white drawing widget rectangle in the user's screenshot
export const WEPLAY_DEFAULT_BOUNDS: CanvasBoxBounds = {
  left: 0.032,
  top: 0.192,
  width: 0.936,
  height: 0.358,
};

export interface NativeAndroidStatus {
  nativeAndroid: boolean;
  overlayGranted: boolean;
  accessibilityEnabled: boolean;
  overlayRunning: boolean;
  bounds: CanvasBoxBounds;
  speedMode: number;
  roundTimerSec?: number;
  parallelLines?: number;
  floatingOpacity?: number;
}

interface AndroidBridgeApi {
  isNativeAndroid?: () => boolean;
  hasOverlayPermission?: () => boolean;
  requestOverlayPermission?: () => void;
  isAccessibilityEnabled?: () => boolean;
  requestAccessibilityPermission?: () => void;
  getStatusJson?: () => string;
  saveBounds?: (left: number, top: number, width: number, height: number) => void;
  saveDrawingJob?: (
    strokesJson: string,
    speedMode: number,
    roundTimerSec?: number,
    parallelLines?: number
  ) => void;
  saveOverlayConfig?: (sizeIndex: number, opacityPct: number, compact: boolean) => void;
  startOverlay?: () => boolean;
  stopOverlay?: () => void;
}

function getBridge(): AndroidBridgeApi | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { WePlayAutoDraw?: AndroidBridgeApi };
  if (w.WePlayAutoDraw && typeof w.WePlayAutoDraw.isNativeAndroid === 'function') {
    return w.WePlayAutoDraw;
  }
  return null;
}

export function isRunningInsideAndroidApk(): boolean {
  return getBridge() !== null;
}

export function readNativeStatus(): NativeAndroidStatus {
  const bridge = getBridge();
  if (!bridge) {
    return {
      nativeAndroid: false,
      overlayGranted: false,
      accessibilityEnabled: false,
      overlayRunning: false,
      bounds: WEPLAY_DEFAULT_BOUNDS,
      speedMode: 2,
      roundTimerSec: 10,
      parallelLines: 1,
      floatingOpacity: 95,
    };
  }
  try {
    const raw = bridge.getStatusJson?.() || '{}';
    const parsed = JSON.parse(raw) as Partial<NativeAndroidStatus>;
    return {
      nativeAndroid: true,
      overlayGranted: Boolean(parsed.overlayGranted),
      accessibilityEnabled: Boolean(parsed.accessibilityEnabled),
      overlayRunning: Boolean(parsed.overlayRunning),
      bounds: parsed.bounds?.width ? parsed.bounds : WEPLAY_DEFAULT_BOUNDS,
      speedMode: typeof parsed.speedMode === 'number' ? parsed.speedMode : 2,
      roundTimerSec: typeof parsed.roundTimerSec === 'number' ? parsed.roundTimerSec : 10,
      parallelLines: typeof parsed.parallelLines === 'number' ? parsed.parallelLines : 1,
      floatingOpacity: typeof parsed.floatingOpacity === 'number' ? parsed.floatingOpacity : 95,
    };
  } catch {
    return {
      nativeAndroid: true,
      overlayGranted: false,
      accessibilityEnabled: false,
      overlayRunning: false,
      bounds: WEPLAY_DEFAULT_BOUNDS,
      speedMode: 2,
      roundTimerSec: 10,
      parallelLines: 1,
      floatingOpacity: 95,
    };
  }
}

export function requestOverlayPermission(): void {
  getBridge()?.requestOverlayPermission?.();
}

export function requestAccessibilityPermission(): void {
  getBridge()?.requestAccessibilityPermission?.();
}

export function pushBoundsToAndroid(bounds: CanvasBoxBounds): void {
  getBridge()?.saveBounds?.(bounds.left, bounds.top, bounds.width, bounds.height);
}

export function pushOverlayConfigToAndroid(
  scale: 'sm' | 'md' | 'lg',
  opacityPct: number,
  compact: boolean
): void {
  const sizeIdx = scale === 'lg' ? 2 : scale === 'sm' ? 0 : 1;
  getBridge()?.saveOverlayConfig?.(sizeIdx, opacityPct, compact);
}

export function pushJobAndStartOverlay(
  strokes: Stroke[],
  bounds: CanvasBoxBounds,
  speedMode: number,
  roundTimerSec = 10,
  overlayConfig?: { scale: 'sm' | 'md' | 'lg'; opacity: number; compact: boolean },
  parallelLines = 1
): boolean {
  const bridge = getBridge();
  if (!bridge) return false;
  const compact = strokes.map((s) =>
    s.map((pt) => [Math.round(pt[0] * 10000) / 10000, Math.round(pt[1] * 10000) / 10000])
  );
  bridge.saveBounds?.(bounds.left, bounds.top, bounds.width, bounds.height);
  if (overlayConfig) {
    const sizeIdx = overlayConfig.scale === 'lg' ? 2 : overlayConfig.scale === 'sm' ? 0 : 1;
    bridge.saveOverlayConfig?.(sizeIdx, overlayConfig.opacity, overlayConfig.compact);
  }
  bridge.saveDrawingJob?.(JSON.stringify(compact), speedMode, roundTimerSec, parallelLines);
  return Boolean(bridge.startOverlay?.());
}

export function stopNativeOverlay(): void {
  getBridge()?.stopOverlay?.();
}

export function subscribeNativeStatus(cb: (status: NativeAndroidStatus) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const w = window as unknown as { __onNativeAutoDrawStatus?: () => void };
  const handler = () => cb(readNativeStatus());
  w.__onNativeAutoDrawStatus = handler;
  window.addEventListener('focus', handler);
  return () => {
    window.removeEventListener('focus', handler);
    if (w.__onNativeAutoDrawStatus === handler) {
      delete w.__onNativeAutoDrawStatus;
    }
  };
}
