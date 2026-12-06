import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getDocs,
  handleFirestoreError,
  isPermissionFirestoreError,
  limit,
  onSnapshot,
  OperationType,
  orderBy,
  query,
  setDoc,
} from '../firebase';
import type { FlashcardDeck } from '../types';

const LOCAL_DECKS_KEY_PREFIX = 'nexora_flashcard_decks_v1_';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || `deck_${Date.now()}`;
}

function normalizeDeckForPersistence(userId: string, deck: FlashcardDeck): FlashcardDeck {
  const now = new Date().toISOString();
  const nowMs = Date.now();
  const safeCards = (deck.cards || []).slice(0, 60).map((card, idx) => ({
    id: sanitizeId(card.id || `card_${idx + 1}`),
    front: String(card.front || '').trim().slice(0, 500) || `Term ${idx + 1}`,
    back: String(card.back || '').trim().slice(0, 1200) || 'Definition',
    ...(card.hint ? { hint: String(card.hint).trim().slice(0, 240) } : {}),
    mastery: card.mastery === 'learning' || card.mastery === 'mastered' ? card.mastery : ('new' as const),
  }));

  const normalized: FlashcardDeck = {
    id: sanitizeId(deck.id || `deck_${nowMs}`),
    userId,
    title: String(deck.title || 'Study Flashcards').trim().slice(0, 160),
    sourceType: deck.sourceType === 'notes' || deck.sourceType === 'file' ? deck.sourceType : 'chapter',
    sourceLabel: String(deck.sourceLabel || deck.title || 'Chapter').trim().slice(0, 180),
    subjectId: String(deck.subjectId || 'physics').trim().slice(0, 64),
    classLevel: String(deck.classLevel || '8').trim().slice(0, 32),
    ...(deck.chapterTitle ? { chapterTitle: String(deck.chapterTitle).trim().slice(0, 160) } : {}),
    generatorMode: deck.generatorMode === 'offline' ? 'offline' : 'gemini',
    cards: safeCards,
    createdAt: deck.createdAt || now,
    createdAtMs: typeof deck.createdAtMs === 'number' && deck.createdAtMs >= 0 ? deck.createdAtMs : nowMs,
    updatedAt: now,
    updatedAtMs: nowMs,
  };
  return normalized;
}

export function loadLocalFlashcardDecks(userId: string): FlashcardDeck[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_DECKS_KEY_PREFIX}${userId || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FlashcardDeck[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalFlashcardDecks(userId: string, decks: FlashcardDeck[]): void {
  try {
    localStorage.setItem(`${LOCAL_DECKS_KEY_PREFIX}${userId || 'guest'}`, JSON.stringify(decks.slice(0, 60)));
  } catch {
    // ignore storage quota
  }
}

export function subscribeUserFlashcardDecks(
  userId: string,
  onUpdate: (decks: FlashcardDeck[]) => void
): () => void {
  if (!userId || userId === 'guest' || userId.startsWith('guest-') || !auth.currentUser) {
    onUpdate(loadLocalFlashcardDecks(userId || 'guest'));
    return () => {};
  }

  const colPath = `users/${userId}/flashcardDecks`;
  const q = query(collection(db, 'users', userId, 'flashcardDecks'), orderBy('updatedAtMs', 'desc'), limit(60));
  let isDisposed = false;
  const unsubscribe = onSnapshot(
    q,
    (snap) => {
      if (isDisposed) return;
      const decks = snap.docs.map((d) => d.data() as FlashcardDeck);
      saveLocalFlashcardDecks(userId, decks);
      onUpdate(decks);
    },
    (error) => {
      if (isPermissionFirestoreError(error)) {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
      console.warn(`Flashcard listener notice (${colPath}), falling back to one-time sync:`, error);
      void getDocs(q)
        .then((snap) => {
          if (isDisposed) return;
          const decks = snap.docs.map((d) => d.data() as FlashcardDeck);
          saveLocalFlashcardDecks(userId, decks);
          onUpdate(decks);
        })
        .catch((fallbackErr) => {
          if (isPermissionFirestoreError(fallbackErr)) {
            handleFirestoreError(fallbackErr, OperationType.LIST, colPath);
          }
          if (!isDisposed) {
            onUpdate(loadLocalFlashcardDecks(userId));
          }
        });
    }
  );
  return () => {
    isDisposed = true;
    unsubscribe();
  };
}

export async function saveFlashcardDeckToStore(
  userId: string,
  deck: FlashcardDeck,
  isAuthenticatedFirebaseUser: boolean
): Promise<FlashcardDeck> {
  const safeDeck = normalizeDeckForPersistence(userId, deck);
  const existingLocal = loadLocalFlashcardDecks(userId);
  const nextLocal = [safeDeck, ...existingLocal.filter((d) => d.id !== safeDeck.id)];
  saveLocalFlashcardDecks(userId, nextLocal);

  if (isAuthenticatedFirebaseUser && auth.currentUser && userId && userId !== 'guest' && !userId.startsWith('guest-')) {
    const docPath = `users/${userId}/flashcardDecks/${safeDeck.id}`;
    try {
      await setDoc(doc(db, 'users', userId, 'flashcardDecks', safeDeck.id), safeDeck);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }
  return safeDeck;
}

export async function deleteFlashcardDeckFromStore(
  userId: string,
  deckId: string,
  isAuthenticatedFirebaseUser: boolean
): Promise<void> {
  const safeId = sanitizeId(deckId);
  const existingLocal = loadLocalFlashcardDecks(userId);
  saveLocalFlashcardDecks(
    userId,
    existingLocal.filter((d) => d.id !== safeId && d.id !== deckId)
  );

  if (isAuthenticatedFirebaseUser && auth.currentUser && userId && userId !== 'guest' && !userId.startsWith('guest-')) {
    const docPath = `users/${userId}/flashcardDecks/${safeId}`;
    try {
      await deleteDoc(doc(db, 'users', userId, 'flashcardDecks', safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  }
}
