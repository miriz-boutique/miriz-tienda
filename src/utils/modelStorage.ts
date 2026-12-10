// IndexedDB helper for local persistent storage of the user's 3D avatar (.glb)
// Keeps binary data off Firestore while persisting the model across refreshes

const DB_NAME = 'miriz_3d_db';
const DB_VERSION = 1;
const STORE_NAME = 'models';
export const ACTIVE_AVATAR_KEY = 'active_avatar';

export interface StoredModelRecord {
  id: string;
  name: string;
  sizeBytes: number;
  data: ArrayBuffer;
  updatedAt: string;
}

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB no está disponible en este navegador.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const saveModelToIndexedDB = async (
  file: File | { name: string },
  arrayBuffer: ArrayBuffer,
  customKey: string = ACTIVE_AVATAR_KEY
): Promise<StoredModelRecord> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    const record: StoredModelRecord = {
      id: customKey,
      name: file.name || 'model.glb',
      sizeBytes: arrayBuffer.byteLength,
      data: arrayBuffer,
      updatedAt: new Date().toISOString()
    };

    const request = store.put(record);

    request.onsuccess = () => {
      // If saving a specific avatar model, also update active if needed
      resolve(record);
    };
    request.onerror = () => reject(request.error);
  });
};

export const loadModelFromIndexedDB = async (
  key: string = ACTIVE_AVATAR_KEY
): Promise<StoredModelRecord | null> => {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);

      request.onsuccess = () => {
        resolve(request.result || null);
      };
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('No se pudo acceder a IndexedDB:', err);
    return null;
  }
};

export const clearModelFromIndexedDB = async (
  key: string = ACTIVE_AVATAR_KEY
): Promise<void> => {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(key);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } catch (err) {
    console.warn('Error al borrar modelo de IndexedDB:', err);
  }
};

// Store model linked to a specific avatar ID
export const saveAvatarModel = async (
  avatarId: string,
  fileName: string,
  arrayBuffer: ArrayBuffer
): Promise<StoredModelRecord> => {
  const record = await saveModelToIndexedDB({ name: fileName }, arrayBuffer, `avatar_${avatarId}`);
  // Also keep ACTIVE_AVATAR_KEY updated
  await saveModelToIndexedDB({ name: fileName }, arrayBuffer, ACTIVE_AVATAR_KEY);
  return record;
};

// Load model for specific avatar ID (falling back to ACTIVE_AVATAR_KEY)
export const loadAvatarModel = async (
  avatarId?: string
): Promise<StoredModelRecord | null> => {
  if (avatarId) {
    const specific = await loadModelFromIndexedDB(`avatar_${avatarId}`);
    if (specific && specific.data && specific.data.byteLength > 0) {
      return specific;
    }
  }
  return await loadModelFromIndexedDB(ACTIVE_AVATAR_KEY);
};

// Delete model for specific avatar
export const deleteAvatarModel = async (avatarId: string): Promise<void> => {
  await clearModelFromIndexedDB(`avatar_${avatarId}`);
};

// ===== MIRIZ v2: avatar por defecto, cargado desde internet =====
// Google AI Studio no admite archivos binarios (.glb) dentro del proyecto.
// Por eso el avatar se aloja fuera (GitHub + jsDelivr) y la web lo descarga
// por URL. Pegar aquí el enlace del modelo, por ejemplo:
//   https://cdn.jsdelivr.net/gh/USUARIO/miriz-assets@v1/model.glb
export const MIRIZ_AVATAR_URL = 'https://raw.githubusercontent.com/mcabanillasc6-crypto/miriz-assets/main/model.glb';

// Respaldo opcional si algún día el proyecto se publica fuera de AI Studio
export const BUNDLED_MODEL_PATH = 'models/model.glb';
const REMOTE_CACHE_KEY = 'remote_avatar_cache';

const isGlb = (data: ArrayBuffer) =>
  data.byteLength >= 12 && new DataView(data).getUint32(0, true) === 0x46546c67; // "glTF"

export const loadBundledDefaultModel = async (): Promise<StoredModelRecord | null> => {
  // 1) Copia ya descargada en este navegador (evita bajar varios MB en cada visita)
  if (MIRIZ_AVATAR_URL) {
    const cached = await loadModelFromIndexedDB(REMOTE_CACHE_KEY);
    if (cached && cached.name === MIRIZ_AVATAR_URL && cached.data && isGlb(cached.data)) {
      return { ...cached, name: 'model.glb' };
    }
  }

  // 2) Descarga desde la URL pública y 3) respaldo local
  const base = (import.meta as any).env?.BASE_URL || '/';
  const candidates = [MIRIZ_AVATAR_URL, `${base}${BUNDLED_MODEL_PATH}`].filter(Boolean);
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.arrayBuffer();
      if (!isGlb(data)) continue; // descarta páginas HTML de error
      if (url === MIRIZ_AVATAR_URL) {
        // Se guarda con la URL como nombre: si cambian la URL (@v2), se vuelve a descargar
        saveModelToIndexedDB({ name: url }, data, REMOTE_CACHE_KEY).catch(() => undefined);
      }
      return {
        id: 'bundled_default',
        name: 'model.glb',
        sizeBytes: data.byteLength,
        data,
        updatedAt: new Date().toISOString()
      };
    } catch (err) {
      console.warn(`MIRIZ: no se pudo descargar el avatar desde ${url}`, err);
    }
  }
  return null;
};

// MIRIZ v3: detecta copias del avatar predeterminado guardadas por error como
// "modelo personalizado" (versiones anteriores del personalizador las copiaban).
export const isSameAsDefaultModel = async (data?: ArrayBuffer | null): Promise<boolean> => {
  if (!data || !data.byteLength) return false;
  const ref = await loadModelFromIndexedDB(REMOTE_CACHE_KEY);
  if (!ref?.data || ref.data.byteLength !== data.byteLength) return false;
  const a = new Uint8Array(data);
  const b = new Uint8Array(ref.data);
  const step = Math.max(1, Math.floor(a.length / 4096));
  for (let i = 0; i < a.length; i += step) if (a[i] !== b[i]) return false;
  return true;
};
