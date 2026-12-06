import {
  db,
  storage,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type { ImageCreationRecord } from '../types';

function dataUrlToBlob(dataUrl: string): Blob {
  if (typeof dataUrl !== 'string' || !dataUrl.includes(',')) {
    throw new Error('Invalid image data format.');
  }
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/data:([^;]+);base64/i);
  const mimeType = mimeMatch?.[1] || 'image/png';
  const base64 = parts[1] || '';
  const binStr = atob(base64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function subscribeImageCreations(
  uid: string,
  onUpdate: (creations: ImageCreationRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'imageCreations'),
    orderBy('createdAtMs', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: ImageCreationRecord[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as ImageCreationRecord;
        if (typeof data?.imageUrl === 'string' && data.imageUrl.trim().length > 0) {
          items.push({ ...data, id: docSnap.id });
        }
      });
      onUpdate(items);
    },
    (err) => {
      console.warn('Image creations listener error:', err);
      onError?.(err);
    }
  );
}

export async function saveImageCreation(
  uid: string,
  record: ImageCreationRecord
): Promise<ImageCreationRecord> {
  const cleanId = (record.id || `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  let resolvedUrl = typeof record?.imageUrl === 'string' ? record.imageUrl.trim() : '';
  if (!resolvedUrl) {
    throw new Error('Cannot save an empty image creation.');
  }
  let storagePath = record.storagePath;

  if (resolvedUrl.startsWith('data:image/') && storage) {
    try {
      const blob = dataUrlToBlob(resolvedUrl);
      const ext = blob.type.includes('webp') ? 'webp' : blob.type.includes('jpeg') ? 'jpg' : 'png';
      const targetPath = `user_creations/${uid}/${cleanId}.${ext}`;
      const storageRef = ref(storage, targetPath);
      await uploadBytes(storageRef, blob, { contentType: blob.type || 'image/png' });
      resolvedUrl = await getDownloadURL(storageRef);
      storagePath = targetPath;
    } catch (uploadErr) {
      if (resolvedUrl.length > 750_000) {
        throw new Error(
          uploadErr instanceof Error
            ? `Failed to upload high-res creation to Firebase Storage: ${uploadErr.message}`
            : 'Failed to upload high-res creation to Firebase Storage.'
        );
      }
    }
  }

  const sanitized: ImageCreationRecord = {
    id: cleanId,
    userId: uid,
    prompt: String(record.prompt || '').slice(0, 1200),
    enhancedPrompt: String(record.enhancedPrompt || record.prompt || '').slice(0, 2400),
    style: record.style,
    aspectRatio: record.aspectRatio,
    ...(record.quality ? { quality: String(record.quality).slice(0, 40) } : {}),
    mode: record.mode === 'edit' ? 'edit' : 'generate',
    providerId: record.providerId,
    model: String(record.model || 'unknown').slice(0, 120),
    imageUrl: String(resolvedUrl).slice(0, 800_000),
    ...(storagePath ? { storagePath: String(storagePath).slice(0, 500) } : {}),
    createdAt: record.createdAt || new Date().toISOString(),
    createdAtMs: Number.isFinite(record.createdAtMs) ? record.createdAtMs : Date.now(),
  };

  const docPath = `users/${uid}/imageCreations/${cleanId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'imageCreations', cleanId), sanitized);
    return sanitized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function deleteImageCreation(
  uid: string,
  record: Pick<ImageCreationRecord, 'id' | 'storagePath'>
): Promise<void> {
  if (record.storagePath && storage) {
    try {
      await deleteObject(ref(storage, record.storagePath));
    } catch (err) {
      console.warn('Could not delete Storage asset for image creation:', err);
    }
  }
  const docPath = `users/${uid}/imageCreations/${record.id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'imageCreations', record.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
