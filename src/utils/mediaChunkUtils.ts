export const FIRESTORE_CHUNKED_PREFIX = 'firestore-chunked://';
export const MAX_INLINE_DATA_URL_CHARS = 720_000;
export const CHUNK_SEGMENT_CHARS = 480_000;
export const MAX_FALLBACK_PDF_BYTES = 12 * 1024 * 1024; // 12 MB via Firestore chunks

export function isChunkedFirestoreUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith(FIRESTORE_CHUNKED_PREFIX));
}

export type ChunkedMediaCollection = 'adminPdfs' | 'adminNotes' | 'chats' | 'xpStoreStudyAssets';

export function buildChunkedFirestoreUrl(
  collectionName: ChunkedMediaCollection,
  docId: string,
  subId?: string
): string {
  return subId
    ? `${FIRESTORE_CHUNKED_PREFIX}${collectionName}/${docId}/${subId}`
    : `${FIRESTORE_CHUNKED_PREFIX}${collectionName}/${docId}`;
}

export function parseChunkedFirestoreUrl(
  url: string
): { collectionName: ChunkedMediaCollection; docId: string; subId?: string } | null {
  if (!isChunkedFirestoreUrl(url)) return null;
  const rest = url.slice(FIRESTORE_CHUNKED_PREFIX.length).trim();
  const [collectionName, docId, subId] = rest.split('/');
  if (
    (collectionName !== 'adminPdfs' &&
      collectionName !== 'adminNotes' &&
      collectionName !== 'chats' &&
      collectionName !== 'xpStoreStudyAssets') ||
    !docId
  ) {
    return null;
  }
  return subId ? { collectionName, docId, subId } : { collectionName, docId };
}

export function splitDataUrlIntoChunks(
  dataUrl: string,
  chunkSize: number = CHUNK_SEGMENT_CHARS
): string[] {
  if (!dataUrl) return [];
  if (chunkSize <= 0) throw new Error('chunkSize must be greater than zero');
  const chunks: string[] = [];
  for (let i = 0; i < dataUrl.length; i += chunkSize) {
    chunks.push(dataUrl.slice(i, i + chunkSize));
  }
  return chunks;
}

export function reassembleChunks(
  chunks: Array<{ index: number; data: string }>
): string {
  return [...chunks]
    .sort((a, b) => a.index - b.index)
    .map((c) => c.data)
    .join('');
}

export function stripUndefinedFields<T extends Record<string, any>>(obj: T): Partial<T> {
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned as Partial<T>;
}

export function dataUrlToUint8Array(dataUrl: string): { mimeType: string; bytes: Uint8Array } {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid data URL format');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/i);
  const mimeType = mimeMatch?.[1] || 'application/octet-stream';

  const binaryString =
    typeof atob === 'function'
      ? atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return { mimeType, bytes };
}
