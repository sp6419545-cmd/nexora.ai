import {
  auth,
  db,
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  writeBatch,
  serverTimestamp,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { Question, QuizAttempt } from '../types';
import { CURATED_QUESTION_BANK } from '../data/questionBank';

export interface QuestionBankFetchResult {
  questions: Question[];
  source: 'firestore' | 'firestore-seeded' | 'curated-fallback';
  firestoreCount: number;
}

/**
 * Fetches published quiz questions from Cloud Firestore `/questions`.
 * Merges Firestore custom/admin questions cleanly with the curated ICSE bank
 * so all 10 ICSE subjects across Classes 8, 9 & 10 remain available alongside custom items.
 */
export async function fetchQuestionsFromFirestore(): Promise<QuestionBankFetchResult> {
  const questionsPath = 'questions';
  try {
    const q = query(collection(db, questionsPath), where('isPublished', '==', true));
    const snapshot = await getDocs(q);

    if (!snapshot.empty) {
      const loaded: Question[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          text: String(data.text || ''),
          options: Array.isArray(data.options) ? data.options.map(String) : undefined,
          correctAnswer: String(data.correctAnswer ?? '0'),
          type: (data.type as Question['type']) || 'mcq',
          marks: typeof data.marks === 'number' ? data.marks : 4,
          explanation: String(data.explanation || ''),
          difficulty: (data.difficulty as Question['difficulty']) || 'Intermediate',
          subjectId: data.subjectId || 'physics',
          classLevel: data.classLevel ? String(data.classLevel) : undefined,
          chapterId: data.chapterId ? String(data.chapterId) : undefined,
          chapterTitle: String(data.chapterTitle || 'General'),
          examType: data.examType,
          year: typeof data.year === 'number' ? data.year : undefined,
          isPublished: Boolean(data.isPublished),
        };
      });

      const loadedIds = new Set(loaded.map((lq) => lq.id));
      const merged = [
        ...loaded,
        ...CURATED_QUESTION_BANK.filter((cq) => !loadedIds.has(cq.id)),
      ];

      return {
        questions: merged,
        source: 'firestore',
        firestoreCount: loaded.length,
      };
    }

    // Collection is empty: if current user is verified admin, seed Firestore automatically
    const currentUser = auth.currentUser;
    const isVerifiedAdmin =
      currentUser?.email?.toLowerCase() === 'vermasantosh15885@gmail.com' &&
      currentUser?.emailVerified === true;

    if (isVerifiedAdmin) {
      await seedQuestionBankToFirestore();
      return {
        questions: CURATED_QUESTION_BANK,
        source: 'firestore-seeded',
        firestoreCount: CURATED_QUESTION_BANK.length,
      };
    }

    return {
      questions: CURATED_QUESTION_BANK,
      source: 'curated-fallback',
      firestoreCount: 0,
    };
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      handleFirestoreError(error, OperationType.LIST, questionsPath);
    }
    console.warn('Firestore questions fetch fallback activated:', msg);
    return {
      questions: CURATED_QUESTION_BANK,
      source: 'curated-fallback',
      firestoreCount: 0,
    };
  }
}

/**
 * Creates a single Admin-authored quiz question in Cloud Firestore `/questions/{id}`.
 */
export async function createQuestionInFirestore(question: Question): Promise<Question> {
  const path = `questions/${question.id}`;
  try {
    await setDoc(doc(db, 'questions', question.id), {
      id: question.id,
      text: question.text.trim(),
      type: question.type,
      options: question.options || [],
      correctAnswer: String(question.correctAnswer),
      marks: question.marks || 4,
      explanation: question.explanation.trim(),
      difficulty: question.difficulty,
      subjectId: question.subjectId,
      classLevel: question.classLevel || '10',
      ...(question.chapterId ? { chapterId: question.chapterId } : {}),
      chapterTitle: question.chapterTitle || 'General',
      isPublished: question.isPublished !== false,
    });
    return question;
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

/**
 * Deletes an Admin-authored question from Cloud Firestore `/questions/{id}`.
 */
export async function deleteQuestionInFirestore(questionId: string): Promise<void> {
  const path = `questions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'questions', questionId));
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

/**
 * Seeds the curated question bank into Firestore `/questions` (admin-only).
 */
export async function seedQuestionBankToFirestore(): Promise<number> {
  const questionsPath = 'questions';
  try {
    const batch = writeBatch(db);
    for (const q of CURATED_QUESTION_BANK) {
      const ref = doc(db, questionsPath, q.id);
      batch.set(ref, {
        id: q.id,
        text: q.text,
        type: q.type,
        options: q.options || [],
        correctAnswer: String(q.correctAnswer),
        marks: q.marks,
        explanation: q.explanation,
        difficulty: q.difficulty,
        subjectId: q.subjectId,
        classLevel: q.classLevel || '10',
        ...(q.chapterId ? { chapterId: q.chapterId } : {}),
        chapterTitle: q.chapterTitle,
        examType: q.examType || 'ICSE Board',
        isPublished: true,
      });
    }
    await batch.commit();
    return CURATED_QUESTION_BANK.length;
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      handleFirestoreError(error, OperationType.WRITE, questionsPath);
    }
    throw error;
  }
}

/**
 * Persists a completed quiz attempt under `users/{uid}/quizAttempts/{attemptId}`.
 */
export async function saveQuizAttemptToFirestore(
  uid: string,
  attempt: QuizAttempt,
  updatedStats?: { xp?: number; quizzesTaken: number; accuracy: number }
): Promise<void> {
  const attemptPath = `users/${uid}/quizAttempts/${attempt.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'quizAttempts', attempt.id), {
      userId: uid,
      quizId: attempt.quizId,
      quizTitle: attempt.quizTitle,
      score: attempt.score,
      totalMarks: attempt.totalMarks,
      totalQuestions: attempt.totalQuestions ?? 8,
      correctCount: attempt.correctCount ?? 0,
      incorrectCount: attempt.incorrectCount ?? 0,
      accuracy: attempt.accuracy,
      percentage: attempt.percentage ?? attempt.accuracy,
      timeTakenSeconds: attempt.timeTakenSeconds,
      completedAtMs: Date.now(),
      completedAt: serverTimestamp(),
    });

    if (updatedStats) {
      const userPath = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          ...(typeof updatedStats.xp === 'number' ? { xp: updatedStats.xp } : {}),
          quizzesTaken: updatedStats.quizzesTaken,
          accuracy: updatedStats.accuracy,
        });
      } catch (err: any) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
          handleFirestoreError(err, OperationType.UPDATE, userPath);
        }
      }
    }
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      handleFirestoreError(error, OperationType.CREATE, attemptPath);
    }
    console.warn('Could not persist quiz attempt to Firestore:', msg);
  }
}

/**
 * Fetches recent quiz attempts for the signed-in user from Firestore.
 */
export async function fetchUserQuizAttemptsFromFirestore(uid: string): Promise<QuizAttempt[]> {
  const path = `users/${uid}/quizAttempts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'quizAttempts'),
      where('userId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data();
      const ms = typeof data.completedAtMs === 'number' ? data.completedAtMs : Date.now();
      return {
        id: d.id,
        quizId: String(data.quizId || 'dynamic-quiz'),
        quizTitle: String(data.quizTitle || 'Dynamic 8-Question Quiz'),
        score: Number(data.score ?? 0),
        totalMarks: Number(data.totalMarks ?? 32),
        accuracy: Number(data.accuracy ?? 0),
        percentage: typeof data.percentage === 'number' ? data.percentage : Number(data.accuracy ?? 0),
        correctCount: typeof data.correctCount === 'number' ? data.correctCount : undefined,
        incorrectCount: typeof data.incorrectCount === 'number' ? data.incorrectCount : undefined,
        totalQuestions: typeof data.totalQuestions === 'number' ? data.totalQuestions : 8,
        timeTakenSeconds: Number(data.timeTakenSeconds ?? 0),
        date: new Date(ms).toLocaleDateString(),
        answers: {},
        _sortMs: ms,
      };
    });

    items.sort((a, b) => b._sortMs - a._sortMs);
    return items.map(({ _sortMs, ...rest }) => rest);
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    console.warn('Failed to fetch Firestore quiz attempts:', msg);
    return [];
  }
}
