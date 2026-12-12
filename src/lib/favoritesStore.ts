import type { Stroke } from './strokeVectorizer';

export interface SavedArtwork {
  id: string;
  name: string;
  createdAt: number;
  strokes: Stroke[];
  colors?: string[];
  strokeCount: number;
}

const SAVED_KEY = 'cz_autodraw_saved_artworks_v1';
const FAV_IDS_KEY = 'cz_autodraw_favorite_ids_v1';

function compactStrokes(strokes: Stroke[]): Stroke[] {
  return strokes.map((s) =>
    s.map((pt) => [Math.round(pt[0] * 10000) / 10000, Math.round(pt[1] * 10000) / 10000])
  );
}

export function loadSavedArtworks(): SavedArtwork[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedArtwork[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomArtwork(
  name: string,
  strokes: Stroke[],
  colors?: string[]
): SavedArtwork[] {
  const existing = loadSavedArtworks();
  const cleanName = name.trim() || `Custom Sketch ${existing.length + 1}`;
  const entry: SavedArtwork = {
    id: `saved-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    createdAt: Date.now(),
    strokes: compactStrokes(strokes),
    colors: colors && colors.length === strokes.length ? colors.slice() : undefined,
    strokeCount: strokes.length,
  };
  const next = [entry, ...existing].slice(0, 30);
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota overflow gracefully
  }
  return next;
}

export function deleteSavedArtwork(id: string): SavedArtwork[] {
  const next = loadSavedArtworks().filter((item) => item.id !== id);
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function loadFavoriteIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FAV_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteId(id: string): string[] {
  const current = loadFavoriteIds();
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [id, ...current];
  try {
    window.localStorage.setItem(FAV_IDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
