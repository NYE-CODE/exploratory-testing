/**
 * Database utilities for file system access
 */

let rootDirectoryHandle = null;

// IndexedDB helpers for persisting FileSystemDirectoryHandle
const DB_NAME = 'ext-fs';
const STORE_NAME = 'handles';
const KEY_ROOT = 'rootHandle';

function openDb() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
}

async function idbSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Get root directory handle
 * @returns {FileSystemDirectoryHandle|null}
 */
export function getRootDirectoryHandle() {
  return rootDirectoryHandle;
}

/**
 * Set root directory handle
 * @param {FileSystemDirectoryHandle} handle - Directory handle
 */
export function setRootDirectoryHandle(handle) {
  rootDirectoryHandle = handle;
}

/**
 * Persist root directory handle to IndexedDB
 */
export async function persistRootDirectoryHandle(handle) {
  try {
    await idbSet(KEY_ROOT, handle);
  } catch (e) {
    console.warn('persistRootDirectoryHandle failed:', e?.message);
  }
}

/**
 * Restore root directory handle from IndexedDB (if available)
 * @returns {Promise<FileSystemDirectoryHandle|null>}
 */
export async function restoreRootDirectoryHandle() {
  try {
    const handle = await idbGet(KEY_ROOT);
    if (handle) {
      rootDirectoryHandle = handle;
      return handle;
    }
    return null;
  } catch (e) {
    console.warn('restoreRootDirectoryHandle failed:', e?.message);
    return null;
  }
}

/**
 * Ensure permission for directory access
 * @param {FileSystemDirectoryHandle} handle - Directory handle
 * @returns {Promise<boolean>} Permission granted
 */
export async function ensurePermission(handle) {
  try {
    // Try query first to avoid prompts
    if (handle.queryPermission) {
      const q = await handle.queryPermission({ mode: 'readwrite' });
      if (q === 'granted') return true;
    }
    const permission = await handle.requestPermission({ mode: 'readwrite' });
    return permission === 'granted';
  } catch (error) {
    console.error('Error requesting permission:', error);
    return false;
  }
}
