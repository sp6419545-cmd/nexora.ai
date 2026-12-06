import { KnowledgeBookChunk, KnowledgeBookMetadata } from '../types';

const DB_NAME = 'nexora_knowledge_db_v1';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';
const STORE_CHUNKS = 'chunks';

// Graceful in-memory fallback for non-browser / restricted private contexts
const memoryBooks = new Map<string, KnowledgeBookMetadata>();
const memoryChunks = new Map<string, KnowledgeBookChunk[]>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openKnowledgeDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('INDEXEDDB_UNAVAILABLE'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
        const chunkStore = db.createObjectStore(STORE_CHUNKS, { keyPath: 'id' });
        chunkStore.createIndex('by_bookId', 'bookId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open knowledge IndexedDB'));
  });
}

export async function saveIndexedBook(
  book: KnowledgeBookMetadata,
  chunks: KnowledgeBookChunk[]
): Promise<void> {
  memoryBooks.set(book.id, book);
  memoryChunks.set(book.id, chunks);

  if (!hasIndexedDb()) return;

  try {
    const db = await openKnowledgeDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_BOOKS, STORE_CHUNKS], 'readwrite');
      const bookStore = tx.objectStore(STORE_BOOKS);
      const chunkStore = tx.objectStore(STORE_CHUNKS);
      bookStore.put(book);
      for (const ch of chunks) {
        chunkStore.put(ch);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('IndexedDB write failed'));
      };
    });
  } catch (err) {
    console.warn('IndexedDB save fallback (kept in session memory):', err);
  }
}

export async function listIndexedBooks(): Promise<KnowledgeBookMetadata[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryBooks.values()).sort((a, b) => b.indexedAtMs - a.indexedAtMs);
  }
  try {
    const db = await openKnowledgeDb();
    return await new Promise<KnowledgeBookMetadata[]>((resolve, reject) => {
      const tx = db.transaction(STORE_BOOKS, 'readonly');
      const req = tx.objectStore(STORE_BOOKS).getAll();
      req.onsuccess = () => {
        db.close();
        const rows = (req.result || []) as KnowledgeBookMetadata[];
        rows.forEach((b) => memoryBooks.set(b.id, b));
        resolve(rows.sort((a, b) => b.indexedAtMs - a.indexedAtMs));
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return Array.from(memoryBooks.values()).sort((a, b) => b.indexedAtMs - a.indexedAtMs);
  }
}

export async function getAllIndexedChunks(): Promise<KnowledgeBookChunk[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryChunks.values()).flat();
  }
  try {
    const db = await openKnowledgeDb();
    return await new Promise<KnowledgeBookChunk[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CHUNKS, 'readonly');
      const req = tx.objectStore(STORE_CHUNKS).getAll();
      req.onsuccess = () => {
        db.close();
        const rows = (req.result || []) as KnowledgeBookChunk[];
        resolve(rows);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return Array.from(memoryChunks.values()).flat();
  }
}

export async function loadAllIndexedBooksAndChunks(): Promise<{
  books: KnowledgeBookMetadata[];
  chunks: KnowledgeBookChunk[];
}> {
  const [books, chunks] = await Promise.all([listIndexedBooks(), getAllIndexedChunks()]);
  return { books, chunks };
}

export async function getBookChunks(bookId: string): Promise<KnowledgeBookChunk[]> {
  if (!hasIndexedDb()) {
    return memoryChunks.get(bookId) || [];
  }
  try {
    const db = await openKnowledgeDb();
    return await new Promise<KnowledgeBookChunk[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CHUNKS, 'readonly');
      const idx = tx.objectStore(STORE_CHUNKS).index('by_bookId');
      const req = idx.getAll(IDBKeyRange.only(bookId));
      req.onsuccess = () => {
        db.close();
        resolve((req.result || []) as KnowledgeBookChunk[]);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return memoryChunks.get(bookId) || [];
  }
}

export async function deleteIndexedBook(bookId: string): Promise<void> {
  memoryBooks.delete(bookId);
  memoryChunks.delete(bookId);
  if (!hasIndexedDb()) return;

  try {
    const db = await openKnowledgeDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_BOOKS, STORE_CHUNKS], 'readwrite');
      tx.objectStore(STORE_BOOKS).delete(bookId);
      const chunkStore = tx.objectStore(STORE_CHUNKS);
      const idx = chunkStore.index('by_bookId');
      const cursorReq = idx.openKeyCursor(IDBKeyRange.only(bookId));
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          chunkStore.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch (err) {
    console.warn('IndexedDB delete warning:', err);
  }
}

export async function clearAllIndexedBooks(): Promise<void> {
  memoryBooks.clear();
  memoryChunks.clear();
  if (!hasIndexedDb()) return;
  try {
    const db = await openKnowledgeDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_BOOKS, STORE_CHUNKS], 'readwrite');
      tx.objectStore(STORE_BOOKS).clear();
      tx.objectStore(STORE_CHUNKS).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {}
}
