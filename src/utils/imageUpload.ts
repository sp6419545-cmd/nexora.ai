import {
  storage,
  resolvedFirebaseConfig,
  ref,
  uploadBytes,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
  db,
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
  setDoc,
  deleteDoc,
} from '../firebase';
import {
  ensurePdfDownloadFileName,
  formatReadableFileSize,
  sanitizeStorageFileName,
  validateAdminImageFile,
  validateAdminNoteAttachmentFile,
  validateAdminPdfFile,
} from './mediaValidation';
import {
  buildChunkedFirestoreUrl,
  CHUNK_SEGMENT_CHARS,
  dataUrlToUint8Array,
  isChunkedFirestoreUrl,
  MAX_FALLBACK_PDF_BYTES,
  MAX_INLINE_DATA_URL_CHARS,
  parseChunkedFirestoreUrl,
  reassembleChunks,
  splitDataUrlIntoChunks,
} from './mediaChunkUtils';

const MAX_DATA_URL_CHARS = 220_000;
const MAX_ADMIN_IMAGE_DATA_URL_CHARS = 650_000;

let cachedStorageBucketReachable: { checkedAt: number; ok: boolean } | null = null;
const STORAGE_PROBE_TTL_MS = 60_000;

async function isFirebaseStorageBucketReachable(): Promise<boolean> {
  const bucket = resolvedFirebaseConfig.storageBucket;
  if (!bucket) return false;
  const now = Date.now();
  if (cachedStorageBucketReachable && now - cachedStorageBucketReachable.checkedAt < STORAGE_PROBE_TTL_MS) {
    return cachedStorageBucketReachable.ok;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`,
      { method: 'GET', signal: controller.signal }
    );
    // 200 or 401/403 means bucket exists and storage service is provisioned (rules may require auth);
    // 404 means Storage bucket has not been enabled/provisioned in Firebase Console.
    const reachable = res.status !== 404;
    cachedStorageBucketReachable = { checkedAt: now, ok: reachable };
    return reachable;
  } catch {
    cachedStorageBucketReachable = { checkedAt: now, ok: false };
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function compressImageFileToDataUrl(
  file: File,
  maxWidth: number = 900,
  initialQuality: number = 0.72,
  maxChars: number = MAX_DATA_URL_CHARS
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        let width = Math.max(1, Math.round(img.width * scale));
        let height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        const render = (w: number, h: number, q: number) => {
          canvas.width = w;
          canvas.height = h;
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', q);
        };

        let quality = initialQuality;
        let dataUrl = render(width, height, quality);
        while (dataUrl.length > maxChars && quality > 0.32) {
          quality -= 0.1;
          dataUrl = render(width, height, quality);
        }
        while (dataUrl.length > maxChars && width > 480) {
          width = Math.round(width * 0.78);
          height = Math.round(height * 0.78);
          dataUrl = render(width, height, 0.55);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadImageWithFallback(
  file: File,
  storagePath: string
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WEBP).');
  }

  const compressedDataUrl = await compressImageFileToDataUrl(file);
  const bucketReady = await isFirebaseStorageBucketReachable();
  if (!bucketReady) {
    return compressedDataUrl;
  }

  try {
    const storageRef = ref(storage, storagePath);
    const uploadPromise = (async () => {
      const res = await fetch(compressedDataUrl);
      const blob = await res.blob();
      await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
      return await getDownloadURL(storageRef);
    })();

    const timeoutPromise = new Promise<string>((_, reject) =>
      setTimeout(() => reject(new Error('Storage upload timed out')), 5000)
    );

    return await Promise.race([uploadPromise, timeoutPromise]);
  } catch {
    return compressedDataUrl;
  }
}

export interface UploadedChatAttachment {
  url: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  kind: 'image' | 'file';
}

export function formatFileSize(bytes: number): string {
  return formatReadableFileSize(bytes);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

export async function uploadPublicChatImage(
  file: File,
  userId: string
): Promise<{ url: string; storagePath: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (PNG, JPG, WEBP) are allowed in Public Chat.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB.');
  }
  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `public_chat/${userId}/${Date.now()}_${safeName}`;
  const url = await uploadImageWithFallback(file, storagePath);
  return {
    url,
    storagePath: url.startsWith('data:') ? `firestore-inline/${storagePath}` : storagePath,
  };
}

export async function uploadPrivateChatImage(
  file: File,
  chatId: string,
  userId: string
): Promise<{ url: string; storagePath: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WEBP).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB.');
  }
  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `private_chats/${chatId}/${userId}/${Date.now()}_${safeName}`;
  const url = await uploadImageWithFallback(file, storagePath);
  return {
    url,
    storagePath: url.startsWith('data:') ? `firestore-inline/${storagePath}` : storagePath,
  };
}

export async function uploadChatAttachmentWithFallback(
  file: File,
  chatId: string,
  senderUid?: string
): Promise<UploadedChatAttachment> {
  if (file.type.startsWith('image/')) {
    const safeName = sanitizeStorageFileName(file.name);
    const storagePath = senderUid
      ? `private_chats/${chatId}/${senderUid}/${Date.now()}_${safeName}`
      : `chats/${chatId}/${Date.now()}_${safeName}`;
    const url = await uploadImageWithFallback(file, storagePath);
    return {
      url,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      kind: 'image',
    };
  }

  const allowedTypes = [
    'application/pdf',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  const lower = file.name.toLowerCase();
  const isAllowedExt = /\.(pdf|txt|doc|docx)$/i.test(lower);
  if (!allowedTypes.includes(file.type) && !isAllowedExt) {
    throw new Error('Supported files: Images (PNG, JPG, WEBP), PDF, TXT, DOC, DOCX.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Document must be smaller than 10 MB.');
  }

  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `chats/${chatId}/${Date.now()}_${safeName}`;
  const bucketReady = await isFirebaseStorageBucketReachable();

  if (bucketReady) {
    try {
      const storageRef = ref(storage, storagePath);
      const uploadPromise = (async () => {
        await uploadBytes(storageRef, file, {
          contentType: file.type || 'application/octet-stream',
        });
        return await getDownloadURL(storageRef);
      })();
      const timeoutPromise = new Promise<string>((_, reject) =>
        setTimeout(() => reject(new Error('Storage upload timed out')), 6000)
      );
      const url = await Promise.race([uploadPromise, timeoutPromise]);
      return {
        url,
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        fileSize: file.size,
        kind: 'file',
      };
    } catch {
      cachedStorageBucketReachable = { checkedAt: Date.now(), ok: false };
    }
  }

  const dataUrl = await readFileAsDataUrl(file);
  if (!dataUrl || !dataUrl.startsWith('data:')) {
    throw new Error('Failed to read selected document.');
  }

  if (dataUrl.length <= MAX_DATA_URL_CHARS) {
    return {
      url: dataUrl,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      fileSize: file.size,
      kind: 'file',
    };
  }

  const attachmentId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const parts = splitDataUrlIntoChunks(dataUrl, CHUNK_SEGMENT_CHARS);
  for (let i = 0; i < parts.length; i++) {
    const chunkId = `${attachmentId}_${String(i).padStart(4, '0')}`;
    await setDoc(doc(db, 'chats', chatId, 'chunks', chunkId), {
      attachmentId,
      index: i,
      data: parts[i],
    });
  }

  return {
    url: buildChunkedFirestoreUrl('chats', chatId, attachmentId),
    fileName: file.name,
    fileType: file.type || 'application/octet-stream',
    fileSize: file.size,
    kind: 'file',
  };
}

export interface CloudStorageUploadResult {
  url: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: string;
  fileSizeBytes: number;
}

function uploadResumableToStorage(
  file: File,
  storagePath: string,
  contentType: string,
  onProgress?: (percent: number) => void,
  stallTimeoutMs: number = 6000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, file, { contentType });

    let settled = false;
    let lastBytes = -1;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;
    let hardTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (hardTimer) clearTimeout(hardTimer);
    };

    const failAndCancel = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        task.cancel();
      } catch {}
      reject(new Error(message));
    };

    const resetStallWatchdog = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        failAndCancel('Firebase Cloud Storage upload stalled.');
      }, stallTimeoutMs);
    };

    resetStallWatchdog();
    hardTimer = setTimeout(() => {
      failAndCancel('Firebase Cloud Storage upload timed out.');
    }, 20000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (settled) return;
        if (snapshot.bytesTransferred > lastBytes) {
          lastBytes = snapshot.bytesTransferred;
          resetStallWatchdog();
        }
        if (snapshot.totalBytes > 0 && onProgress) {
          const pct = Math.min(99, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          onProgress(pct);
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Cloud Storage upload failed.';
        reject(new Error(message));
      },
      async () => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve(downloadUrl);
        } catch (err) {
          reject(
            new Error(err instanceof Error ? err.message : 'Failed to obtain uploaded file URL.')
          );
        }
      }
    );
  });
}

async function uploadPdfAsFirestoreChunks(
  file: File,
  collectionName: 'adminPdfs' | 'adminNotes' | 'xpStoreStudyAssets',
  docId: string,
  isPublished: boolean,
  onProgress?: (percent: number) => void,
  mimeTypeOverride?: string
): Promise<CloudStorageUploadResult> {
  if (file.size > MAX_FALLBACK_PDF_BYTES) {
    throw new Error(
      `File (${formatReadableFileSize(file.size)}) exceeds the 12 MB Firestore fallback limit while Firebase Storage bucket is unprovisioned.`
    );
  }

  const effectiveMime = mimeTypeOverride || file.type || 'application/pdf';
  onProgress?.(12);
  const dataUrl = await readFileAsDataUrl(file);
  if (!dataUrl || !dataUrl.startsWith('data:')) {
    throw new Error('Failed to encode study document for cloud storage.');
  }

  if (dataUrl.length <= MAX_INLINE_DATA_URL_CHARS) {
    onProgress?.(92);
    return {
      url: dataUrl,
      storagePath: `firestore-inline/${collectionName}/${docId}`,
      fileName: file.name,
      mimeType: effectiveMime,
      fileSize: formatReadableFileSize(file.size),
      fileSizeBytes: file.size,
    };
  }

  const chunkedUrl = buildChunkedFirestoreUrl(collectionName, docId);
  invalidateResolvedMediaCache(chunkedUrl);
  await deleteFirestoreMediaChunks(collectionName, docId);

  const parts = splitDataUrlIntoChunks(dataUrl, CHUNK_SEGMENT_CHARS);
  const total = parts.length;
  for (let i = 0; i < total; i++) {
    const chunkId = `chunk_${String(i).padStart(4, '0')}`;
    await setDoc(doc(db, collectionName, docId, 'chunks', chunkId), {
      index: i,
      data: parts[i],
      isPublished,
    });
    const pct = Math.min(95, 15 + Math.round(((i + 1) / total) * 80));
    onProgress?.(pct);
  }

  return {
    url: buildChunkedFirestoreUrl(collectionName, docId),
    storagePath: `firestore-chunked/${collectionName}/${docId}`,
    fileName: file.name,
    mimeType: effectiveMime,
    fileSize: formatReadableFileSize(file.size),
    fileSizeBytes: file.size,
  };
}

export async function syncFirestoreChunksPublishState(
  collectionName: 'adminPdfs' | 'adminNotes',
  docId: string,
  isPublished: boolean
): Promise<void> {
  try {
    const chunksSnap = await getDocs(collection(db, collectionName, docId, 'chunks'));
    if (chunksSnap.empty) return;
    const batch = writeBatch(db);
    chunksSnap.docs.forEach((d) => {
      batch.update(d.ref, { isPublished });
    });
    await batch.commit();
  } catch (err) {
    console.warn('Chunk publish state sync notice:', err);
  }
}

export async function deleteFirestoreMediaChunks(
  collectionName: 'adminPdfs' | 'adminNotes' | 'xpStoreStudyAssets',
  docId: string
): Promise<void> {
  try {
    const chunksSnap = await getDocs(collection(db, collectionName, docId, 'chunks'));
    if (chunksSnap.empty) return;
    for (const d of chunksSnap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (err) {
    console.warn('Chunk cleanup notice:', err);
  }
}

export async function uploadAdminImageToStorage(
  file: File,
  imageId: string,
  onProgress?: (percent: number) => void
): Promise<CloudStorageUploadResult> {
  const validation = validateAdminImageFile(file);
  if (!validation.valid || !validation.normalizedMimeType) {
    throw new Error(validation.error || 'Invalid image file.');
  }

  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `adminImages/${imageId}/${Date.now()}_${safeName}`;
  onProgress?.(10);

  if (await isFirebaseStorageBucketReachable()) {
    try {
      const url = await uploadResumableToStorage(
        file,
        storagePath,
        validation.normalizedMimeType,
        onProgress
      );
      return {
        url,
        storagePath,
        fileName: file.name,
        mimeType: validation.normalizedMimeType,
        fileSize: formatReadableFileSize(file.size),
        fileSizeBytes: file.size,
      };
    } catch {
      cachedStorageBucketReachable = { checkedAt: Date.now(), ok: false };
    }
  }

  onProgress?.(45);
  const compressedDataUrl = await compressImageFileToDataUrl(
    file,
    1400,
    0.82,
    MAX_ADMIN_IMAGE_DATA_URL_CHARS
  );
  onProgress?.(95);

  return {
    url: compressedDataUrl,
    storagePath: `firestore-inline/adminImages/${imageId}`,
    fileName: file.name,
    mimeType: 'image/jpeg',
    fileSize: formatReadableFileSize(file.size),
    fileSizeBytes: file.size,
  };
}

export async function uploadAdminPdfToStorage(
  file: File,
  pdfId: string,
  onProgress?: (percent: number) => void,
  isPublished: boolean = true
): Promise<CloudStorageUploadResult> {
  const validation = validateAdminPdfFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid PDF file.');
  }

  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `adminPdfs/${pdfId}/${Date.now()}_${safeName}`;
  onProgress?.(8);

  if (await isFirebaseStorageBucketReachable()) {
    try {
      const url = await uploadResumableToStorage(file, storagePath, 'application/pdf', onProgress);
      return {
        url,
        storagePath,
        fileName: file.name,
        mimeType: 'application/pdf',
        fileSize: formatReadableFileSize(file.size),
        fileSizeBytes: file.size,
      };
    } catch {
      cachedStorageBucketReachable = { checkedAt: Date.now(), ok: false };
    }
  }

  return await uploadPdfAsFirestoreChunks(file, 'adminPdfs', pdfId, isPublished, onProgress);
}

export async function uploadAdminNoteFileToStorage(
  file: File,
  noteId: string,
  onProgress?: (percent: number) => void,
  isPublished: boolean = true
): Promise<CloudStorageUploadResult> {
  const validation = validateAdminNoteAttachmentFile(file);
  if (!validation.valid || !validation.normalizedMimeType) {
    throw new Error(validation.error || 'Invalid note attachment file.');
  }

  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `adminNotes/${noteId}/${Date.now()}_${safeName}`;
  onProgress?.(8);

  if (await isFirebaseStorageBucketReachable()) {
    try {
      const url = await uploadResumableToStorage(
        file,
        storagePath,
        validation.normalizedMimeType,
        onProgress
      );
      return {
        url,
        storagePath,
        fileName: file.name,
        mimeType: validation.normalizedMimeType,
        fileSize: formatReadableFileSize(file.size),
        fileSizeBytes: file.size,
      };
    } catch {
      cachedStorageBucketReachable = { checkedAt: Date.now(), ok: false };
    }
  }

  if (validation.normalizedMimeType === 'application/pdf') {
    return await uploadPdfAsFirestoreChunks(file, 'adminNotes', noteId, isPublished, onProgress);
  }

  onProgress?.(45);
  const compressedDataUrl = await compressImageFileToDataUrl(
    file,
    1400,
    0.82,
    MAX_ADMIN_IMAGE_DATA_URL_CHARS
  );
  onProgress?.(95);

  return {
    url: compressedDataUrl,
    storagePath: `firestore-inline/adminNotes/${noteId}`,
    fileName: file.name,
    mimeType: 'image/jpeg',
    fileSize: formatReadableFileSize(file.size),
    fileSizeBytes: file.size,
  };
}

export async function uploadProtectedStudyMaterialFile(
  file: File,
  itemId: string,
  onProgress?: (percent: number) => void
): Promise<CloudStorageUploadResult> {
  const lowerName = (file.name || '').toLowerCase();
  const normalizedMime =
    file.type ||
    (lowerName.endsWith('.pdf')
      ? 'application/pdf'
      : lowerName.endsWith('.docx')
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : lowerName.endsWith('.doc')
      ? 'application/msword'
      : lowerName.endsWith('.txt')
      ? 'text/plain'
      : lowerName.endsWith('.png')
      ? 'image/png'
      : lowerName.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg');

  const safeName = sanitizeStorageFileName(file.name);
  const storagePath = `xpStoreStudyAssets/${itemId}/${Date.now()}_${safeName}`;
  onProgress?.(8);

  if (await isFirebaseStorageBucketReachable()) {
    try {
      const url = await uploadResumableToStorage(file, storagePath, normalizedMime, onProgress);
      return {
        url,
        storagePath,
        fileName: file.name,
        mimeType: normalizedMime,
        fileSize: formatReadableFileSize(file.size),
        fileSizeBytes: file.size,
      };
    } catch {
      cachedStorageBucketReachable = { checkedAt: Date.now(), ok: false };
    }
  }

  return await uploadPdfAsFirestoreChunks(
    file,
    'xpStoreStudyAssets',
    itemId,
    true,
    onProgress,
    normalizedMime
  );
}

export async function deleteStorageFile(storagePath?: string): Promise<void> {
  if (!storagePath || storagePath.startsWith('firestore-')) return;
  try {
    const fileRef = ref(storage, storagePath);
    await deleteObject(fileRef);
  } catch (err) {
    console.warn('Non-fatal storage object cleanup warning:', err);
  }
}

const resolvedBlobUrlCache = new Map<string, string>();

export function invalidateResolvedMediaCache(fileUrl?: string): void {
  if (!fileUrl) return;
  const cached = resolvedBlobUrlCache.get(fileUrl);
  if (cached) {
    try {
      URL.revokeObjectURL(cached);
    } catch {}
    resolvedBlobUrlCache.delete(fileUrl);
  }
}

export async function resolveMediaPlayableUrl(
  fileUrl: string,
  options?: { includeUnpublished?: boolean }
): Promise<{ url: string; isObjectUrl: boolean }> {
  if (!fileUrl) {
    return { url: '', isObjectUrl: false };
  }

  if (isChunkedFirestoreUrl(fileUrl)) {
    const cached = resolvedBlobUrlCache.get(fileUrl);
    if (cached) {
      return { url: cached, isObjectUrl: true };
    }
    const parsed = parseChunkedFirestoreUrl(fileUrl);
    if (!parsed) {
      throw new Error('Invalid chunked document reference.');
    }
    const chunksCollectionRef = collection(db, parsed.collectionName, parsed.docId, 'chunks');
    const chunksQuery =
      parsed.collectionName === 'chats' && parsed.subId
        ? query(chunksCollectionRef, where('attachmentId', '==', parsed.subId))
        : parsed.collectionName === 'xpStoreStudyAssets' || options?.includeUnpublished
        ? chunksCollectionRef
        : query(chunksCollectionRef, where('isPublished', '==', true));
    const snap = await getDocs(chunksQuery);
    if (snap.empty) {
      throw new Error('Stored document chunks could not be found.');
    }
    const chunks = snap.docs.map((d) => {
      const data = d.data() as { index: number; data: string };
      return { index: Number(data.index || 0), data: String(data.data || '') };
    });
    const fullDataUrl = reassembleChunks(chunks);
    const { mimeType, bytes } = dataUrlToUint8Array(fullDataUrl);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType || 'application/pdf' });
    const blobUrl = URL.createObjectURL(blob);
    resolvedBlobUrlCache.set(fileUrl, blobUrl);
    return { url: blobUrl, isObjectUrl: true };
  }

  if (fileUrl.startsWith('data:')) {
    const cached = resolvedBlobUrlCache.get(fileUrl);
    if (cached) {
      return { url: cached, isObjectUrl: true };
    }
    const { mimeType, bytes } = dataUrlToUint8Array(fileUrl);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType || 'application/pdf' });
    const blobUrl = URL.createObjectURL(blob);
    resolvedBlobUrlCache.set(fileUrl, blobUrl);
    return { url: blobUrl, isObjectUrl: true };
  }

  return { url: fileUrl, isObjectUrl: false };
}

export async function downloadPdfFile(
  fileUrl: string,
  preferredFileName: string,
  options?: { includeUnpublished?: boolean; preserveExtension?: boolean }
): Promise<void> {
  const downloadName = options?.preserveExtension
    ? (preferredFileName || 'document').trim()
    : ensurePdfDownloadFileName(preferredFileName);
  try {
    if (isChunkedFirestoreUrl(fileUrl) || fileUrl.startsWith('data:')) {
      const resolved = await resolveMediaPlayableUrl(fileUrl, options);
      const link = document.createElement('a');
      link.href = resolved.url;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    const res = await fetch(fileUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
  } catch {
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = downloadName;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
