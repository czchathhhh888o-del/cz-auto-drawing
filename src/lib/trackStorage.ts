import type { AudioTrack } from '../types/audio';

const DB_NAME = 'soundbridge_library_v1';
const STORE_NAME = 'local_tracks';
const DB_VERSION = 1;

interface StoredTrackRecord {
  id: string;
  title: string;
  artist: string;
  duration: number;
  mimeType: string;
  sizeBytes: number;
  addedAt: number;
  blob: Blob;
}

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open local song library.'));
  });
}

export function parseTrackMetadataFromFileName(fileName: string): {
  title: string;
  artist: string;
} {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '').trim();
  const cleaned = withoutExt.replace(/_/g, ' ').replace(/\s+/g, ' ');
  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 0) {
    return {
      artist: cleaned.slice(0, dashIdx).trim() || 'Local Device Song',
      title: cleaned.slice(dashIdx + 3).trim() || cleaned,
    };
  }
  return {
    title: cleaned || 'Untitled Song',
    artist: 'Local Device Song',
  };
}

export function probeAudioDuration(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    const cleanup = () => {
      audio.src = '';
    };
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = objectUrl;
  });
}

export async function loadSavedLocalTracks(): Promise<AudioTrack[]> {
  try {
    const db = await openLibraryDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredTrackRecord[]) || [];
        records.sort((a, b) => b.addedAt - a.addedAt);
        const tracks: AudioTrack[] = records.map((rec) => ({
          id: rec.id,
          title: rec.title,
          artist: rec.artist,
          duration: rec.duration,
          source: 'local',
          mimeType: rec.mimeType,
          sizeBytes: rec.sizeBytes,
          addedAt: rec.addedAt,
          objectUrl: URL.createObjectURL(rec.blob),
        }));
        resolve(tracks);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveLocalAudioFile(file: File): Promise<AudioTrack> {
  const objectUrl = URL.createObjectURL(file);
  const duration = await probeAudioDuration(objectUrl);
  const { title, artist } = parseTrackMetadataFromFileName(file.name);
  const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const addedAt = Date.now();
  const mimeType = file.type || 'audio/mpeg';

  try {
    const db = await openLibraryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredTrackRecord = {
        id,
        title,
        artist,
        duration,
        mimeType,
        sizeBytes: file.size,
        addedAt,
        blob: file,
      };
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Still playable for current session even if storage quota is exceeded
  }

  return {
    id,
    title,
    artist,
    duration,
    source: 'local',
    mimeType,
    sizeBytes: file.size,
    addedAt,
    objectUrl,
  };
}

export async function deleteSavedLocalTrack(id: string): Promise<void> {
  try {
    const db = await openLibraryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore
  }
}
