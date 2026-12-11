import { DocumentError, type BusinessDocument } from './model';

export interface DocumentStorageProvider {
  read(versionId: string): Promise<Blob | undefined>;
  // Metadata and original bytes share a transaction in the browser implementation.
  commit(
    change: (rows: readonly BusinessDocument[]) => BusinessDocument,
    original?: {
      id: string;
      bytes: Blob;
    },
    signal?: AbortSignal,
  ): Promise<BusinessDocument>;
}
export interface DocumentRepository extends DocumentStorageProvider {
  list(): Promise<BusinessDocument[]>;
}

let connection: Promise<IDBDatabase> | undefined;
function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('business-os-documents', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('documents', { keyPath: 'id' });
      request.result.createObjectStore('originals');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(new DocumentError('storage'));
    request.onblocked = () => reject(new DocumentError('storage'));
  }).catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

function readRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new DocumentError('storage'));
  });
}

export const browserDocumentRepository: DocumentRepository = {
  async list() {
    const db = await database();
    return readRequest<BusinessDocument[]>(
      db.transaction('documents').objectStore('documents').getAll(),
    );
  },
  async read(id) {
    const db = await database();
    const result: unknown = await readRequest(
      db.transaction('originals').objectStore('originals').get(id),
    );
    if (result instanceof Blob) return result;
    if (
      result &&
      typeof result === 'object' &&
      'bytes' in result &&
      result.bytes instanceof ArrayBuffer &&
      'mediaType' in result &&
      typeof result.mediaType === 'string'
    )
      return new Blob([result.bytes], { type: result.mediaType });
  },
  async commit(change, original, signal) {
    const db = await database();
    // Store cloneable bytes without relying on IndexedDB's Blob serialization.
    const storedOriginal = original && {
      bytes: await original.bytes.arrayBuffer(),
      mediaType: original.bytes.type,
    };
    if (signal?.aborted) throw new DocumentError('cancelled');

    return new Promise((resolve, reject) => {
      const tx = db.transaction(['documents', 'originals'], 'readwrite');
      const documents = tx.objectStore('documents');
      const request: IDBRequest<BusinessDocument[]> = documents.getAll();
      let saved: BusinessDocument | undefined;
      let failure: unknown;
      const abort = () => {
        failure = new DocumentError('cancelled');
        try {
          tx.abort();
        } catch {
          /* The write already completed. */
        }
      };
      signal?.addEventListener('abort', abort, { once: true });
      request.onsuccess = () => {
        try {
          saved = change(request.result);
          documents.put(saved);
          if (original) tx.objectStore('originals').add(storedOriginal, original.id);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.oncomplete = () => {
        signal?.removeEventListener('abort', abort);
        if (saved) resolve(saved);
        else reject(new DocumentError('storage'));
      };
      tx.onabort = () => {
        signal?.removeEventListener('abort', abort);
        reject(failure ?? new DocumentError('storage'));
      };
    });
  },
};

export function withDocumentLock<T>(id: string, operation: () => Promise<T>) {
  return navigator.locks
    ? navigator.locks.request('business-os-document:' + id, operation)
    : operation();
}
