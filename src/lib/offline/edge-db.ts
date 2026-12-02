// Local-First Edge IndexedDB & FIFO Offline Transaction Queue (Plane 5: TASK-5.3.1 - TASK-5.3.4)

const DB_NAME = 'stackies_edge_v1';
const DB_VERSION = 1;
const STORE_CATALOG = 'catalog_cache';
const STORE_QUEUE = 'offline_tx_queue';

export type OfflineQueuedSale = {
  id: string;
  offlineInvoiceNumber: string;
  organizationId: string;
  branchId: string;
  payload: unknown;
  integrityHash: string;
  status: 'PENDING' | 'SYNCED' | 'CONFLICT';
  createdAt: string;
};

function openEdgeDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CATALOG)) {
        db.createObjectStore(STORE_CATALOG, { keyPath: 'organizationId' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function computeSha256(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const hashBuf = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `fallback-${input.length}-${Date.now()}`;
}

export async function cacheEdgeCatalog(organizationId: string, products: unknown[]): Promise<void> {
  try {
    const db = await openEdgeDb();
    const tx = db.transaction(STORE_CATALOG, 'readwrite');
    tx.objectStore(STORE_CATALOG).put({
      organizationId,
      products,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Non-fatal in private browsing / SSR
  }
}

export async function loadCachedEdgeCatalog<T = unknown>(organizationId: string): Promise<T[]> {
  try {
    const db = await openEdgeDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_CATALOG, 'readonly');
      const req = tx.objectStore(STORE_CATALOG).get(organizationId);
      req.onsuccess = () => resolve((req.result?.products as T[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function enqueueOfflineSale(
  organizationId: string,
  branchId: string,
  payload: unknown
): Promise<OfflineQueuedSale> {
  const db = await openEdgeDb();
  const existing = await listPendingOfflineSales();
  const seq = String(existing.length + 1).padStart(4, '0');
  const yymmdd = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const offlineInvoiceNumber = `OFFLINE-${branchId.slice(0, 4).toUpperCase()}-${yymmdd}-${seq}`;
  const createdAt = new Date().toISOString();
  const integrityHash = await computeSha256(JSON.stringify({ offlineInvoiceNumber, payload, createdAt }));

  const record: OfflineQueuedSale = {
    id: `off-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    offlineInvoiceNumber,
    organizationId,
    branchId,
    payload,
    integrityHash,
    status: 'PENDING',
    createdAt,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return record;
}

export async function listPendingOfflineSales(): Promise<OfflineQueuedSale[]> {
  try {
    const db = await openEdgeDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const all = (req.result as OfflineQueuedSale[]) || [];
        resolve(
          all
            .filter((r) => r.status === 'PENDING')
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        );
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function markOfflineSaleSynced(id: string): Promise<void> {
  try {
    const db = await openEdgeDb();
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).delete(id);
  } catch {
    // ignore
  }
}
