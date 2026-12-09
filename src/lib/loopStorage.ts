// Saved loops live in the browser's IndexedDB (no backend): one small record
// per loop for the list, and the audio of its layers in a second store, so
// listing stays cheap no matter how long the loops are.

export type SavedLayer = { id: string; name: string; muted: boolean; samples: Float32Array };

export type SavedLoopInfo = {
  id: string;
  name: string;
  createdAt: number;
  sampleRate: number;
  length: number;
  bpm: number;
  beats: number;
  beatsPerBar: number;
  layerCount: number;
};

export type SavedLoop = SavedLoopInfo & { layers: SavedLayer[] };

const DB_NAME = 'musik-loopstation';
const DB_VERSION = 1;
const META = 'loops';
const AUDIO = 'audio';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Speichern ist in diesem Browser nicht verfügbar.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(AUDIO)) db.createObjectStore(AUDIO, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB nicht verfügbar'));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Speichern fehlgeschlagen'));
    tx.onabort = () => reject(tx.error ?? new Error('Speichern abgebrochen'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB-Fehler'));
  });
}

/** All saved loops, newest first (without audio). */
export async function listLoops(): Promise<SavedLoopInfo[]> {
  const db = await openDb();
  try {
    const all = await request(db.transaction(META, 'readonly').objectStore(META).getAll());
    return (all as SavedLoopInfo[]).sort((a, b) => b.createdAt - a.createdAt);
  } finally {
    db.close();
  }
}

export async function saveLoop(loop: SavedLoop): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction([META, AUDIO], 'readwrite');
    const { layers, ...info } = loop;
    tx.objectStore(META).put({ ...info, layerCount: layers.length });
    tx.objectStore(AUDIO).put({ id: loop.id, layers });
    await done(tx);
  } finally {
    db.close();
  }
}

export async function loadLoop(id: string): Promise<SavedLoop | null> {
  const db = await openDb();
  try {
    const tx = db.transaction([META, AUDIO], 'readonly');
    const info = (await request(tx.objectStore(META).get(id))) as SavedLoopInfo | undefined;
    const audio = (await request(tx.objectStore(AUDIO).get(id))) as
      | { id: string; layers: SavedLayer[] }
      | undefined;
    if (!info || !audio) return null;
    return { ...info, layers: audio.layers };
  } finally {
    db.close();
  }
}

export async function deleteLoop(id: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction([META, AUDIO], 'readwrite');
    tx.objectStore(META).delete(id);
    tx.objectStore(AUDIO).delete(id);
    await done(tx);
  } finally {
    db.close();
  }
}
