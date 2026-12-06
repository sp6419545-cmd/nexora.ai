import {
  collection,
  db,
  deleteDoc,
  deleteField,
  doc,
  FirebaseUser,
  handleFirestoreError,
  onSnapshot,
  OperationType,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from '../firebase';
import {
  AcademicTrack,
  AdminImage,
  AdminNote,
  AdminNoteType,
  AdminPdf,
  SubjectId,
} from '../types';
import { isOwnerEmail } from '../utils/authUtils';
import { parseJsonResponseSafe } from '../utils/safeJsonFetch';
import { stripUndefinedFields } from '../utils/mediaChunkUtils';
import {
  deleteFirestoreMediaChunks,
  deleteStorageFile,
  invalidateResolvedMediaCache,
  syncFirestoreChunksPublishState,
  uploadAdminImageToStorage,
  uploadAdminNoteFileToStorage,
  uploadAdminPdfToStorage,
} from '../utils/imageUpload';

export interface BackendAdminVerifyResult {
  isAdmin: boolean;
  isSuperAdmin: boolean;
  uid: string | null;
  email: string | null;
  emailVerified: boolean;
}

async function verifyAdminViaFirestoreAdminRecord(
  fbUser: FirebaseUser
): Promise<BackendAdminVerifyResult> {
  try {
    await setDoc(
      doc(db, 'admins', fbUser.uid),
      {
        uid: fbUser.uid,
        email: (fbUser.email || '').toLowerCase(),
        role: 'admin',
        isSuperAdmin: true,
        verifiedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return {
      isAdmin: true,
      isSuperAdmin: true,
      uid: fbUser.uid,
      email: fbUser.email,
      emailVerified: Boolean(fbUser.emailVerified),
    };
  } catch {
    return {
      isAdmin: false,
      isSuperAdmin: false,
      uid: fbUser.uid,
      email: fbUser.email,
      emailVerified: Boolean(fbUser.emailVerified),
    };
  }
}

export async function verifyAdminSessionWithBackend(
  fbUser: FirebaseUser | null
): Promise<BackendAdminVerifyResult> {
  if (!fbUser || !isOwnerEmail(fbUser.email) || !fbUser.emailVerified) {
    return {
      isAdmin: false,
      isSuperAdmin: false,
      uid: fbUser?.uid || null,
      email: fbUser?.email || null,
      emailVerified: Boolean(fbUser?.emailVerified),
    };
  }

  let idToken = '';
  try {
    idToken = await fbUser.getIdToken(false);
  } catch (tokenErr) {
    console.warn('Admin verification deferred until Firebase auth token is reachable:', tokenErr);
    return {
      isAdmin: false,
      isSuperAdmin: false,
      uid: fbUser.uid,
      email: fbUser.email,
      emailVerified: Boolean(fbUser.emailVerified),
    };
  }

  try {
    const res = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });

    const parsed = await parseJsonResponseSafe<Partial<BackendAdminVerifyResult>>(res);
    if (!parsed.ok || !parsed.data) {
      return await verifyAdminViaFirestoreAdminRecord(fbUser);
    }

    const data = parsed.data;
    const verified = Boolean(data.isAdmin && data.isSuperAdmin && data.emailVerified);

    if (verified) {
      try {
        await setDoc(
          doc(db, 'admins', fbUser.uid),
          {
            uid: fbUser.uid,
            email: (fbUser.email || '').toLowerCase(),
            role: 'admin',
            isSuperAdmin: true,
            verifiedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (err) {
        console.warn('Could not sync /admins record:', err);
      }
    }

    return {
      isAdmin: verified,
      isSuperAdmin: verified,
      uid: fbUser.uid,
      email: fbUser.email,
      emailVerified: fbUser.emailVerified,
    };
  } catch (err) {
    console.warn('Backend admin verification fell back to Firestore security check:', err);
    return await verifyAdminViaFirestoreAdminRecord(fbUser);
  }
}

export function subscribePublishedImages(
  onData: (images: AdminImage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'adminImages'), where('isPublished', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items: AdminImage[] = snap.docs
        .map((d) => ({
          ...(d.data() as AdminImage),
          id: d.id,
        }))
        .sort((a, b) => (b.uploadedAtMs || 0) - (a.uploadedAtMs || 0));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Published images listener error:', err);
    }
  );
}

export function subscribeAllImagesForAdmin(
  onData: (images: AdminImage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'adminImages'), orderBy('uploadedAtMs', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: AdminImage[] = snap.docs.map((d) => ({
        ...(d.data() as AdminImage),
        id: d.id,
      }));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Admin images listener error:', err);
    }
  );
}

export async function createAdminImage(params: {
  file: File;
  title: string;
  description: string;
  subjectId?: SubjectId;
  classLevel?: AcademicTrack;
  chapter?: string;
  topic?: string;
  isPublished: boolean;
  uploadedByUid: string;
  uploadedByEmail?: string;
  onProgress?: (pct: number) => void;
}): Promise<AdminImage> {
  const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const uploaded = await uploadAdminImageToStorage(params.file, id, params.onProgress);
  const nowIso = new Date().toISOString();
  const payload: AdminImage = {
    id,
    title: params.title.trim(),
    description: params.description.trim(),
    ...(params.subjectId ? { subjectId: params.subjectId } : {}),
    ...(params.classLevel ? { classLevel: params.classLevel } : {}),
    ...(params.chapter?.trim() ? { chapter: params.chapter.trim().slice(0, 160) } : {}),
    ...(params.topic?.trim() ? { topic: params.topic.trim().slice(0, 160) } : {}),
    imageUrl: uploaded.url,
    storagePath: uploaded.storagePath,
    fileName: uploaded.fileName,
    mimeType: uploaded.mimeType as AdminImage['mimeType'],
    fileSize: uploaded.fileSize,
    fileSizeBytes: uploaded.fileSizeBytes,
    isPublished: params.isPublished,
    uploadedByUid: params.uploadedByUid,
    ...(params.uploadedByEmail ? { uploadedByEmail: params.uploadedByEmail } : {}),
    uploadedAt: nowIso.slice(0, 10),
    uploadedAtMs: Date.now(),
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'adminImages', id), payload);
    params.onProgress?.(100);
    return payload;
  } catch (err) {
    await deleteStorageFile(uploaded.storagePath);
    handleFirestoreError(err, OperationType.CREATE, `adminImages/${id}`);
  }
}

export async function updateAdminImageMeta(
  id: string,
  updates: Partial<{
    title: string;
    description: string;
    subjectId: SubjectId | null;
    classLevel: AcademicTrack | null;
    chapter: string | null;
    topic: string | null;
    isPublished: boolean;
  }>
): Promise<void> {
  const payload: Record<string, any> = stripUndefinedFields(updates);
  if (updates.subjectId === null) payload.subjectId = deleteField();
  if (updates.classLevel === null) payload.classLevel = deleteField();
  if (updates.chapter === null) payload.chapter = deleteField();
  if (updates.topic === null) payload.topic = deleteField();
  payload.updatedAt = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'adminImages', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adminImages/${id}`);
  }
}

export async function deleteAdminImage(image: Pick<AdminImage, 'id' | 'storagePath'>): Promise<void> {
  try {
    await deleteDoc(doc(db, 'adminImages', image.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminImages/${image.id}`);
  }
  await deleteStorageFile(image.storagePath);
}

export function subscribePublishedPdfs(
  onData: (pdfs: AdminPdf[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'adminPdfs'), where('isPublished', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items: AdminPdf[] = snap.docs
        .map((d) => {
          const data = d.data() as AdminPdf;
          return {
            ...data,
            id: d.id,
            board: 'ICSE' as const,
            chapter: data.chapter || 'General',
          };
        })
        .sort((a, b) => (b.uploadedAtMs || 0) - (a.uploadedAtMs || 0));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Published PDFs listener error:', err);
    }
  );
}

export function subscribeAllPdfsForAdmin(
  onData: (pdfs: AdminPdf[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'adminPdfs'), orderBy('uploadedAtMs', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: AdminPdf[] = snap.docs.map((d) => {
        const data = d.data() as AdminPdf;
        return {
          ...data,
          id: d.id,
          board: 'ICSE',
          chapter: data.chapter || 'General',
        };
      });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Admin PDFs listener error:', err);
    }
  );
}

export async function createAdminPdf(params: {
  file: File;
  title: string;
  subjectId: SubjectId;
  classLevel: AcademicTrack;
  chapter: string;
  description: string;
  isPublished: boolean;
  uploadedByUid: string;
  uploadedByEmail?: string;
  onProgress?: (pct: number) => void;
}): Promise<AdminPdf> {
  const id = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const uploaded = await uploadAdminPdfToStorage(
    params.file,
    id,
    params.onProgress,
    params.isPublished
  );
  const nowIso = new Date().toISOString();
  const payload: AdminPdf = {
    id,
    title: params.title.trim(),
    subjectId: params.subjectId,
    classLevel: params.classLevel,
    board: 'ICSE',
    chapter: params.chapter.trim().slice(0, 160) || 'General',
    description: params.description.trim(),
    fileUrl: uploaded.url,
    storagePath: uploaded.storagePath,
    fileName: uploaded.fileName,
    fileSize: uploaded.fileSize,
    fileSizeBytes: uploaded.fileSizeBytes,
    isPublished: params.isPublished,
    version: 1,
    uploadedByUid: params.uploadedByUid,
    ...(params.uploadedByEmail ? { uploadedByEmail: params.uploadedByEmail } : {}),
    uploadedAt: nowIso.slice(0, 10),
    uploadedAtMs: Date.now(),
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'adminPdfs', id), payload);
    params.onProgress?.(100);
    return payload;
  } catch (err) {
    await deleteStorageFile(uploaded.storagePath);
    await deleteFirestoreMediaChunks('adminPdfs', id);
    handleFirestoreError(err, OperationType.CREATE, `adminPdfs/${id}`);
  }
}

export async function updateAdminPdfMeta(
  id: string,
  updates: Partial<
    Pick<AdminPdf, 'title' | 'subjectId' | 'classLevel' | 'chapter' | 'description' | 'isPublished'>
  >
): Promise<void> {
  const cleaned = stripUndefinedFields(updates);
  try {
    await updateDoc(doc(db, 'adminPdfs', id), {
      ...cleaned,
      board: 'ICSE',
      updatedAt: new Date().toISOString(),
    });
    if (typeof updates.isPublished === 'boolean') {
      await syncFirestoreChunksPublishState('adminPdfs', id, updates.isPublished);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adminPdfs/${id}`);
  }
}

export async function replaceAdminPdfFile(
  existingPdf: AdminPdf,
  newFile: File,
  onProgress?: (percent: number) => void
): Promise<AdminPdf> {
  const uploaded = await uploadAdminPdfToStorage(
    newFile,
    existingPdf.id,
    onProgress,
    existingPdf.isPublished
  );
  const nowIso = new Date().toISOString();
  const nextVersion = (existingPdf.version || 1) + 1;
  const updatedFields = {
    fileUrl: uploaded.url,
    storagePath: uploaded.storagePath,
    fileName: uploaded.fileName,
    fileSize: uploaded.fileSize,
    fileSizeBytes: uploaded.fileSizeBytes,
    version: nextVersion,
    updatedAt: nowIso,
  };

  try {
    await updateDoc(doc(db, 'adminPdfs', existingPdf.id), updatedFields);
    if (!uploaded.storagePath.startsWith('firestore-chunked/')) {
      await deleteFirestoreMediaChunks('adminPdfs', existingPdf.id);
    }
    invalidateResolvedMediaCache(existingPdf.fileUrl);
    await deleteStorageFile(existingPdf.storagePath);
    onProgress?.(100);
    return {
      ...existingPdf,
      ...updatedFields,
    };
  } catch (err) {
    await deleteStorageFile(uploaded.storagePath);
    handleFirestoreError(err, OperationType.UPDATE, `adminPdfs/${existingPdf.id}`);
  }
}

export async function deleteAdminPdf(
  pdf: Pick<AdminPdf, 'id' | 'storagePath'> & { fileUrl?: string }
): Promise<void> {
  try {
    await deleteFirestoreMediaChunks('adminPdfs', pdf.id);
    await deleteDoc(doc(db, 'adminPdfs', pdf.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminPdfs/${pdf.id}`);
  }
  invalidateResolvedMediaCache(pdf.fileUrl);
  await deleteStorageFile(pdf.storagePath);
}

// ---------- ADMIN NOTES (Text Notes, Chapter Summaries, Handwritten Notes) ----------

export function subscribePublishedNotes(
  onData: (notes: AdminNote[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'adminNotes'), where('isPublished', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items: AdminNote[] = snap.docs
        .map((d) => ({
          ...(d.data() as AdminNote),
          id: d.id,
          board: 'ICSE' as const,
        }))
        .sort((a, b) => (b.uploadedAtMs || 0) - (a.uploadedAtMs || 0));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Published notes listener error:', err);
    }
  );
}

export function subscribeAllNotesForAdmin(
  onData: (notes: AdminNote[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'adminNotes'), orderBy('uploadedAtMs', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: AdminNote[] = snap.docs.map((d) => ({
        ...(d.data() as AdminNote),
        id: d.id,
        board: 'ICSE',
      }));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Admin notes listener error:', err);
    }
  );
}

export async function createAdminNote(params: {
  title: string;
  noteType: AdminNoteType;
  subjectId: SubjectId;
  classLevel: AcademicTrack;
  chapter: string;
  topic: string;
  content: string;
  file?: File | null;
  isPublished: boolean;
  uploadedByUid: string;
  uploadedByEmail?: string;
  onProgress?: (pct: number) => void;
}): Promise<AdminNote> {
  const id = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  let uploaded: Awaited<ReturnType<typeof uploadAdminNoteFileToStorage>> | null = null;
  if (params.file) {
    uploaded = await uploadAdminNoteFileToStorage(
      params.file,
      id,
      params.onProgress,
      params.isPublished
    );
  }

  const nowIso = new Date().toISOString();
  const payload: AdminNote = {
    id,
    title: params.title.trim().slice(0, 180),
    noteType: params.noteType,
    subjectId: params.subjectId,
    classLevel: params.classLevel,
    board: 'ICSE',
    chapter: params.chapter.trim().slice(0, 160) || 'General',
    topic: params.topic.trim().slice(0, 160),
    content: params.content.trim().slice(0, 30000),
    ...(uploaded
      ? {
          attachmentUrl: uploaded.url,
          storagePath: uploaded.storagePath,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.fileSize,
          fileSizeBytes: uploaded.fileSizeBytes,
        }
      : {}),
    isPublished: params.isPublished,
    uploadedByUid: params.uploadedByUid,
    ...(params.uploadedByEmail ? { uploadedByEmail: params.uploadedByEmail } : {}),
    uploadedAt: nowIso.slice(0, 10),
    uploadedAtMs: Date.now(),
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'adminNotes', id), payload);
    params.onProgress?.(100);
    return payload;
  } catch (err) {
    if (uploaded?.storagePath) {
      await deleteStorageFile(uploaded.storagePath);
    }
    await deleteFirestoreMediaChunks('adminNotes', id);
    handleFirestoreError(err, OperationType.CREATE, `adminNotes/${id}`);
  }
}

export async function updateAdminNoteMeta(
  id: string,
  updates: Partial<
    Pick<
      AdminNote,
      'title' | 'noteType' | 'subjectId' | 'classLevel' | 'chapter' | 'topic' | 'content' | 'isPublished'
    >
  >
): Promise<void> {
  const cleaned = stripUndefinedFields(updates);
  try {
    await updateDoc(doc(db, 'adminNotes', id), {
      ...cleaned,
      board: 'ICSE',
      updatedAt: new Date().toISOString(),
    });
    if (typeof updates.isPublished === 'boolean') {
      await syncFirestoreChunksPublishState('adminNotes', id, updates.isPublished);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adminNotes/${id}`);
  }
}

export async function deleteAdminNote(
  note: Pick<AdminNote, 'id' | 'storagePath'> & { attachmentUrl?: string }
): Promise<void> {
  try {
    await deleteFirestoreMediaChunks('adminNotes', note.id);
    await deleteDoc(doc(db, 'adminNotes', note.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adminNotes/${note.id}`);
  }
  invalidateResolvedMediaCache(note.attachmentUrl);
  await deleteStorageFile(note.storagePath);
}
