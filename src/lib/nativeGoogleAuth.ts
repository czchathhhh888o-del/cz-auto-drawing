import {
  GoogleAuthProvider,
  reauthenticateWithCredential,
  signInWithCredential,
  type Auth,
  type User,
} from 'firebase/auth';

interface NativeAuthBridgeApi {
  isAvailable?: () => boolean;
  startGoogleSignIn?: (firebaseConfigJson: string) => void;
  signOutGoogle?: (firebaseConfigJson: string) => void;
  setSecureScreen?: (enabled: boolean) => void;
  requestNotificationPermission?: () => void;
  showNotification?: (title: string, body: string) => void;
}

interface NativeGoogleAuthPayload {
  idToken?: string;
  accessToken?: string;
  cancelled?: boolean;
  error?: string;
}

declare global {
  interface Window {
    CZNativeAuth?: NativeAuthBridgeApi;
    __onCZNativeGoogleAuth?: (rawJson: string) => void;
  }
}

export function isNativeAndroidAuthAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.CZNativeAuth?.isAvailable?.());
  } catch {
    return false;
  }
}

function requestNativeGoogleTokens(
  firebaseConfig: Record<string, unknown>
): Promise<{ idToken?: string; accessToken?: string }> {
  return new Promise((resolve, reject) => {
    const start = window.CZNativeAuth?.startGoogleSignIn;
    if (!start) {
      reject(new Error('Native Android Google Sign-In bridge is unavailable.'));
      return;
    }

    const timer = window.setTimeout(() => {
      window.__onCZNativeGoogleAuth = undefined;
      reject(new Error('Google Sign-In timed out. Please try again.'));
    }, 180_000);

    window.__onCZNativeGoogleAuth = (rawJson: string) => {
      window.clearTimeout(timer);
      window.__onCZNativeGoogleAuth = undefined;
      try {
        const parsed = JSON.parse(rawJson) as NativeGoogleAuthPayload;
        if (parsed.cancelled) {
          const err = new Error('Sign-in cancelled.') as Error & { code?: string };
          err.code = 'auth/popup-closed-by-user';
          reject(err);
          return;
        }
        if (parsed.error) {
          reject(new Error(parsed.error));
          return;
        }
        if (!parsed.idToken && !parsed.accessToken) {
          reject(new Error('No Google authentication token returned.'));
          return;
        }
        resolve({
          idToken: parsed.idToken,
          accessToken: parsed.accessToken,
        });
      } catch {
        reject(new Error('Invalid response from Google Sign-In.'));
      }
    };

    try {
      start.call(window.CZNativeAuth, JSON.stringify(firebaseConfig));
    } catch (err) {
      window.clearTimeout(timer);
      window.__onCZNativeGoogleAuth = undefined;
      reject(err instanceof Error ? err : new Error('Unable to launch Google Sign-In.'));
    }
  });
}

export async function signInWithNativeGoogle(
  auth: Auth,
  firebaseConfig: Record<string, unknown>
) {
  const { idToken, accessToken } = await requestNativeGoogleTokens(firebaseConfig);
  const credential = GoogleAuthProvider.credential(
    idToken || null,
    accessToken || null
  );
  return signInWithCredential(auth, credential);
}

export async function reauthenticateWithNativeGoogle(
  user: User,
  firebaseConfig: Record<string, unknown>
) {
  const { idToken, accessToken } = await requestNativeGoogleTokens(firebaseConfig);
  const credential = GoogleAuthProvider.credential(
    idToken || null,
    accessToken || null
  );
  return reauthenticateWithCredential(user, credential);
}

export function signOutNativeGoogle(firebaseConfig: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  try {
    window.CZNativeAuth?.signOutGoogle?.(JSON.stringify(firebaseConfig));
  } catch {
    // ignore
  }
}

export function setNativeSecureScreen(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.CZNativeAuth?.setSecureScreen?.(enabled);
  } catch {
    // ignore
  }
}

export function requestNativeNotificationPermission(): void {
  if (typeof window === 'undefined') return;
  try {
    window.CZNativeAuth?.requestNotificationPermission?.();
  } catch {
    // ignore
  }
}

export function showNativeNotification(title: string, body: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.CZNativeAuth?.showNotification) {
      window.CZNativeAuth.showNotification(title, body);
      return;
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body, icon: '/icon-192.png' });
    }
  } catch {
    // ignore
  }
}

