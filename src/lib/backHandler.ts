import { useEffect, useRef } from 'react';

interface BackEntry {
  id: number;
  handler: () => boolean | void;
}

const backStack: BackEntry[] = [];
let nextBackId = 1;

declare global {
  interface Window {
    __czHandleAndroidBack?: () => boolean;
  }
}

export function dispatchAndroidBack(): boolean {
  for (let i = backStack.length - 1; i >= 0; i -= 1) {
    const entry = backStack[i];
    if (!entry) continue;
    try {
      const result = entry.handler();
      if (result !== false) {
        return true;
      }
    } catch {
      return true;
    }
  }
  return false;
}

if (typeof window !== 'undefined') {
  window.__czHandleAndroidBack = dispatchAndroidBack;
}

export function useBackHandler(active: boolean, onBack: () => boolean | void) {
  const handlerRef = useRef(onBack);
  handlerRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    if (typeof window !== 'undefined') {
      window.__czHandleAndroidBack = dispatchAndroidBack;
    }
    const id = nextBackId++;
    const entry: BackEntry = {
      id,
      handler: () => handlerRef.current(),
    };
    backStack.push(entry);
    return () => {
      const idx = backStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        backStack.splice(idx, 1);
      }
    };
  }, [active]);
}
