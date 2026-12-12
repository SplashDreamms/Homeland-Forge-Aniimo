import type {
  AuditOverlayState,
  EventRecord,
  FacilityRecord,
  ItemRecord,
  RecipeRecord,
} from './types';

const DB_NAME = 'homeland_forge_mirror_v1';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const LATEST_KEY = 'latest';

export interface BrowserMirrorSnapshot {
  schemaVersion: 1;
  datasetVersion?: string;
  updatedAt: string;
  baseCatalogSignature: string;
  mirrorCatalogSignature: string;
  mirrorAuditSignature: string;
  items: ItemRecord[];
  recipes: RecipeRecord[];
  facilities: FacilityRecord[];
  events: EventRecord[];
  auditStore: AuditOverlayState;
}

function hashString64(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}_${input.length}`;
}

export function computeCatalogSignature(bundle: {
  items: ItemRecord[];
  recipes: RecipeRecord[];
  facilities: FacilityRecord[];
  events: EventRecord[];
}): string {
  return hashString64(
    JSON.stringify({
      items: bundle.items,
      recipes: bundle.recipes,
      facilities: bundle.facilities,
      events: bundle.events,
    }),
  );
}

export function computeAuditSignature(auditStore: Pick<AuditOverlayState, 'auditMeta' | 'history'>): string {
  return hashString64(
    JSON.stringify({
      auditMeta: auditStore.auditMeta,
      history: auditStore.history,
    }),
  );
}

function openMirrorDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function readBrowserMirror(): Promise<BrowserMirrorSnapshot | null> {
  const db = await openMirrorDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(LATEST_KEY);
      req.onsuccess = () => {
        const val = req.result as Partial<BrowserMirrorSnapshot> | undefined;
        if (
          val &&
          val.schemaVersion === 1 &&
          Array.isArray(val.items) &&
          Array.isArray(val.recipes) &&
          Array.isArray(val.facilities) &&
          Array.isArray(val.events) &&
          val.auditStore
        ) {
          resolve(val as BrowserMirrorSnapshot);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function writeBrowserMirror(snapshot: BrowserMirrorSnapshot): Promise<boolean> {
  const db = await openMirrorDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot, LATEST_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function clearBrowserMirror(): Promise<void> {
  const db = await openMirrorDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(LATEST_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
