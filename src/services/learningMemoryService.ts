import {
  db,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  deleteDoc,
  query,
  orderBy,
  limit,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  KnowledgeBookChunk,
  KnowledgeBookMetadata,
  LearningMemoryState,
  NexoraModuleId,
  TutorConversationRecord,
} from '../types';

const GUEST_MEMORY_KEY = 'nexora_learning_memory_guest_v1';
const USER_MEMORY_KEY_PREFIX = 'nexora_learning_memory_uid_';

export const EMPTY_LEARNING_MEMORY: LearningMemoryState = {
  recentSubjects: [],
  recentChapters: [],
  savedQuestions: [],
  bookReferences: [],
  practiceHistory: [],
  revisionProgress: [],
  updatedAtMs: 0,
};

function sanitizeMemoryState(raw: Partial<LearningMemoryState> | null | undefined): LearningMemoryState {
  if (!raw) return { ...EMPTY_LEARNING_MEMORY };
  return {
    recentSubjects: Array.isArray(raw.recentSubjects) ? raw.recentSubjects.slice(0, 20) : [],
    recentChapters: Array.isArray(raw.recentChapters) ? raw.recentChapters.slice(0, 30) : [],
    savedQuestions: Array.isArray(raw.savedQuestions) ? raw.savedQuestions.slice(0, 80) : [],
    bookReferences: Array.isArray(raw.bookReferences) ? raw.bookReferences.slice(0, 30) : [],
    practiceHistory: Array.isArray(raw.practiceHistory) ? raw.practiceHistory.slice(0, 60) : [],
    revisionProgress: Array.isArray(raw.revisionProgress) ? raw.revisionProgress.slice(0, 50) : [],
    updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : Date.now(),
  };
}

export function loadLocalLearningMemory(uid?: string | null): LearningMemoryState {
  try {
    const key = uid ? `${USER_MEMORY_KEY_PREFIX}${uid}` : GUEST_MEMORY_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return { ...EMPTY_LEARNING_MEMORY };
    return sanitizeMemoryState(JSON.parse(raw));
  } catch {
    return { ...EMPTY_LEARNING_MEMORY };
  }
}

export function saveLocalLearningMemory(memory: LearningMemoryState, uid?: string | null): void {
  try {
    const key = uid ? `${USER_MEMORY_KEY_PREFIX}${uid}` : GUEST_MEMORY_KEY;
    localStorage.setItem(key, JSON.stringify(sanitizeMemoryState(memory)));
  } catch {
    // Ignore storage quota issues
  }
}

function serializeChapterRef(c: { subjectId: string; chapterTitle: string; visitedAtMs: number }): string {
  return `${c.subjectId.slice(0, 40)}||${c.chapterTitle.slice(0, 120)}||${c.visitedAtMs}`;
}

function parseChapterRef(s: string): { subjectId: string; chapterTitle: string; visitedAtMs: number } | null {
  const parts = String(s || '').split('||');
  if (parts.length < 2) return null;
  return {
    subjectId: parts[0],
    chapterTitle: parts[1],
    visitedAtMs: Number(parts[2]) || Date.now(),
  };
}

function serializeBookRef(b: { bookId: string; bookTitle: string; lastPage?: number | null; accessedAtMs: number }): string {
  return `${b.bookId.slice(0, 80)}||${b.bookTitle.slice(0, 140)}||${b.lastPage ?? ''}||${b.accessedAtMs}`;
}

function parseBookRef(s: string): { bookId: string; bookTitle: string; lastPage?: number | null; accessedAtMs: number } | null {
  const parts = String(s || '').split('||');
  if (parts.length < 2) return null;
  const pageRaw = parts[2];
  return {
    bookId: parts[0],
    bookTitle: parts[1],
    lastPage: pageRaw !== '' && !Number.isNaN(Number(pageRaw)) ? Number(pageRaw) : null,
    accessedAtMs: Number(parts[3]) || Date.now(),
  };
}

export async function fetchLearningMemoryFromFirestore(uid: string): Promise<LearningMemoryState> {
  const path = `users/${uid}/learningMemory/profile`;
  try {
    const ref = doc(db, 'users', uid, 'learningMemory', 'profile');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return loadLocalLearningMemory(uid);
    }
    const data = snap.data() || {};
    const memory: LearningMemoryState = {
      recentSubjects: Array.isArray(data.recentSubjects) ? data.recentSubjects.map(String) : [],
      recentChapters: Array.isArray(data.recentChapters)
        ? data.recentChapters.map((s: any) => parseChapterRef(String(s))).filter(Boolean) as LearningMemoryState['recentChapters']
        : [],
      savedQuestions: Array.isArray(data.savedQuestions) ? data.savedQuestions : [],
      bookReferences: Array.isArray(data.referencedBooks)
        ? data.referencedBooks.map((s: any) => parseBookRef(String(s))).filter(Boolean) as LearningMemoryState['bookReferences']
        : [],
      practiceHistory: Array.isArray(data.practiceHistory) ? data.practiceHistory : [],
      revisionProgress: Array.isArray(data.revisionProgress) ? data.revisionProgress : [],
      updatedAtMs: Number(data.updatedAtMs) || Date.now(),
    };
    saveLocalLearningMemory(memory, uid);
    return memory;
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    if (msg.includes('permission') || msg.includes('insufficient')) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    return loadLocalLearningMemory(uid);
  }
}

export async function persistLearningMemoryToFirestore(
  uid: string,
  memory: LearningMemoryState,
  preferredModule?: NexoraModuleId
): Promise<void> {
  const clean = sanitizeMemoryState(memory);
  saveLocalLearningMemory(clean, uid);
  const path = `users/${uid}/learningMemory/profile`;
  const now = new Date();

  const payload = {
    userId: uid,
    recentSubjects: clean.recentSubjects.slice(0, 30).map((s) => String(s).slice(0, 64)),
    recentChapters: clean.recentChapters.slice(0, 40).map(serializeChapterRef),
    savedQuestions: clean.savedQuestions.slice(0, 100),
    referencedBooks: clean.bookReferences.slice(0, 40).map(serializeBookRef),
    revisionProgress: clean.revisionProgress.slice(0, 60),
    practiceHistory: clean.practiceHistory.slice(0, 80),
    ...(preferredModule ? { preferredModule } : {}),
    updatedAt: now.toISOString(),
    updatedAtMs: clean.updatedAtMs || now.getTime(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'learningMemory', 'profile'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchTutorConversationsFromFirestore(uid: string): Promise<TutorConversationRecord[]> {
  const path = `users/${uid}/tutorConversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'tutorConversations'),
      orderBy('updatedAtMs', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TutorConversationRecord);
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    if (msg.includes('permission') || msg.includes('insufficient')) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
    return [];
  }
}

export async function saveTutorConversationToFirestore(
  uid: string,
  conv: TutorConversationRecord
): Promise<void> {
  const safeId = conv.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || `conv_${Date.now()}`;
  const path = `users/${uid}/tutorConversations/${safeId}`;
  const now = new Date();
  const payload = {
    id: safeId,
    userId: uid,
    title: String(conv.title || 'NEXORA Tutor Thread').slice(0, 150),
    moduleId: String(conv.moduleId || 'ai_tutor').slice(0, 64),
    ...(conv.subjectId ? { subjectId: String(conv.subjectId).slice(0, 64) } : {}),
    ...(conv.classLevel ? { classLevel: String(conv.classLevel).slice(0, 32) } : {}),
    ...(conv.chapterTitle ? { chapterTitle: String(conv.chapterTitle).slice(0, 150) } : {}),
    messages: (conv.messages || []).slice(-60).map((m) => ({
      id: String(m.id).slice(0, 80),
      sender: m.sender,
      text: String(m.text || '').slice(0, 8000),
      ...(m.moduleId ? { moduleId: m.moduleId } : {}),
      ...(m.sourceBadge ? { sourceBadge: String(m.sourceBadge).slice(0, 100) } : {}),
      timestampMs: Number(m.timestampMs) || now.getTime(),
    })),
    updatedAt: now.toISOString(),
    updatedAtMs: conv.updatedAtMs || now.getTime(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'tutorConversations', safeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteTutorConversationFromFirestore(uid: string, convId: string): Promise<void> {
  const safeId = convId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!safeId) return;
  const path = `users/${uid}/tutorConversations/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tutorConversations', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================================
// Admin Shared Knowledge Books in Firestore (Published textbooks for all users)
// ============================================================================
export async function fetchPublishedKnowledgeBooks(): Promise<{
  books: KnowledgeBookMetadata[];
  chunks: KnowledgeBookChunk[];
}> {
  try {
    const booksQ = query(
      collection(db, 'knowledgeBooks'),
      orderBy('indexedAtMs', 'desc'),
      limit(30)
    );
    const snap = await getDocs(booksQ);
    const books = snap.docs
      .map((d) => d.data() as KnowledgeBookMetadata & { isPublished?: boolean })
      .filter((b) => b.isPublished !== false);

    const allChunks: KnowledgeBookChunk[] = [];
    for (const b of books.slice(0, 12)) {
      try {
        const chSnap = await getDocs(query(collection(db, 'knowledgeBooks', b.id, 'chunks'), limit(120)));
        chSnap.docs.forEach((cd) => {
          allChunks.push(cd.data() as KnowledgeBookChunk);
        });
      } catch {
        // Ignore single-book chunk fetch error cleanly
      }
    }
    return { books, chunks: allChunks };
  } catch {
    return { books: [], chunks: [] };
  }
}

export async function publishKnowledgeBookAsAdmin(
  adminUid: string,
  metadata: KnowledgeBookMetadata,
  chunks: KnowledgeBookChunk[]
): Promise<void> {
  const safeBookId = metadata.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const bookPath = `knowledgeBooks/${safeBookId}`;
  try {
    await setDoc(doc(db, 'knowledgeBooks', safeBookId), {
      id: safeBookId,
      title: String(metadata.title || 'Untitled Book').slice(0, 180),
      fileName: String(metadata.fileName || 'book.txt').slice(0, 240),
      classLevel: String(metadata.classLevel || 'general').slice(0, 32),
      subjectId: String(metadata.subjectId || 'general').slice(0, 64),
      board: metadata.board || 'ICSE',
      totalPages: Number(metadata.totalPages) || 0,
      chunkCount: Number(metadata.chunkCount) || 0,
      sizeBytes: Number(metadata.sizeBytes) || 0,
      chapterTitles: (metadata.chapterTitles || []).slice(0, 60),
      definitionsCount: Number(metadata.definitionsCount) || 0,
      formulasCount: Number(metadata.formulasCount) || 0,
      sourceType: 'admin_shared',
      uploadedByUid: adminUid,
      isPublished: true,
      indexedAt: metadata.indexedAt || new Date().toISOString(),
      indexedAtMs: Number(metadata.indexedAtMs) || Date.now(),
    });
    const bounded = chunks.slice(0, 150);
    for (const ch of bounded) {
      const safeChunkId = ch.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 140);
      await setDoc(doc(db, 'knowledgeBooks', safeBookId, 'chunks', safeChunkId), {
        id: safeChunkId,
        bookId: safeBookId,
        bookTitle: metadata.title.slice(0, 180),
        classLevel: String(ch.classLevel || metadata.classLevel).slice(0, 32),
        subjectId: String(ch.subjectId || metadata.subjectId).slice(0, 64),
        pageNumber: ch.pageNumber ?? null,
        chapter: String(ch.chapter || 'General Overview').slice(0, 160),
        heading: String(ch.heading || ch.chapter).slice(0, 160),
        chunkType: ch.chunkType || 'chunk',
        text: String(ch.text || '').slice(0, 7800),
        keywords: (ch.keywords || []).slice(0, 35),
        isPublished: true,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, bookPath);
  }
}

export async function deleteKnowledgeBookAsAdmin(bookId: string): Promise<void> {
  const safeBookId = bookId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!safeBookId) return;
  try {
    await deleteDoc(doc(db, 'knowledgeBooks', safeBookId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `knowledgeBooks/${safeBookId}`);
  }
}
