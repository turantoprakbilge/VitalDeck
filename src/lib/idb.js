/**
 * Local IndexedDB persistence for large physiological datasets (25k+ HR samples),
 * eliminating localStorage's ~5 MB silent-drop quota bug on Android WebView/Chromium.
 */
const DB_NAME = 'vitaldeck_db';
const DB_VERSION = 1;
const STORE = 'kv';
const DATA_KEY = 'dataset_v1';
const LEGACY_LS_KEY = 'vitaldeck:dataset:v1';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function hasRecords(ds) {
  if (!ds || typeof ds !== 'object') return false;
  return Boolean(
    ds.dailyMetrics?.length ||
    ds.sleepSessions?.length ||
    ds.workouts?.length ||
    ds.hrvSamples?.length ||
    ds.skinTempDeltas?.length ||
    ds.heartRateSamples?.length ||
    ds.journal?.length ||
    ds.meals?.length
  );
}

export async function idbLoadDataset() {
  let idbVal = null;
  try {
    const db = await openDb();
    idbVal = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(DATA_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (hasRecords(idbVal)) return idbVal;
  } catch {
    // Fall back to legacy localStorage
  }
  try {
    const legacy = localStorage.getItem(LEGACY_LS_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (hasRecords(parsed)) {
        idbSaveDataset(parsed).catch(() => {});
        return parsed;
      }
    }
  } catch {}
  return idbVal;
}

export async function idbSaveDataset(dataset) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(dataset, DATA_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // Keep localStorage clean so quota isn't exhausted
    try { localStorage.removeItem(LEGACY_LS_KEY); } catch {}
    return true;
  } catch {
    try {
      // Emergency compact fallback without giant HR sample array
      const compact = { ...dataset, heartRateSamples: (dataset.heartRateSamples || []).slice(-1000) };
      localStorage.setItem(LEGACY_LS_KEY, JSON.stringify(compact));
      return true;
    } catch {
      return false;
    }
  }
}

export async function idbClearDataset() {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(DATA_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
  try { localStorage.removeItem(LEGACY_LS_KEY); } catch {}
}
