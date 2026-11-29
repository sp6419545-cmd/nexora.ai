import {
  db,
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import { QuizAttempt, StudySession, StudyTask, StudyTaskStatus, ThemeStudioConfig } from '../types';

export async function fetchUserStudySessions(uid: string): Promise<StudySession[]> {
  const path = `users/${uid}/studySessions`;
  try {
    const q = query(collection(db, 'users', uid, 'studySessions'), orderBy('endedAt', 'desc'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as any;
      return {
        id: d.id,
        userId: data.userId || uid,
        subjectId: data.subjectId || 'physics',
        durationSeconds: Number(data.durationSeconds || 0),
        startedAt: data.startedAt || '',
        endedAt: data.endedAt || '',
        dateKey: data.dateKey || (data.startedAt ? String(data.startedAt).slice(0, 10) : ''),
        note: data.note,
      };
    });
  } catch (error) {
    console.warn('Study sessions load warning:', path, error);
    return [];
  }
}

export async function saveStudySessionInFirestore(
  uid: string,
  session: StudySession
): Promise<void> {
  const path = `users/${uid}/studySessions/${session.id}`;
  const payload: Record<string, any> = {
    id: session.id,
    userId: uid,
    subjectId: session.subjectId,
    durationSeconds: Math.max(0, Math.min(86400, Math.round(session.durationSeconds))),
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    dateKey: session.dateKey,
  };
  if (session.note) {
    payload.note = session.note.slice(0, 200);
  }
  try {
    await setDoc(doc(db, 'users', uid, 'studySessions', session.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserStudyTasks(uid: string): Promise<StudyTask[]> {
  const path = `users/${uid}/studyTasks`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'studyTasks'));
    return snap.docs.map((d) => {
      const data = d.data() as any;
      const status: StudyTaskStatus = data.status || (data.completed ? 'completed' : 'not_started');
      return {
        id: d.id,
        userId: data.userId || uid,
        title: data.title || '',
        subjectId: data.subjectId || 'physics',
        chapter: data.chapter || undefined,
        dueDate: data.dueDate || 'Today',
        completed: status === 'completed',
        status,
        priority: data.priority || 'medium',
        notes: data.notes,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    console.warn('Study tasks load warning:', path, error);
    return [];
  }
}

export async function saveStudyTaskInFirestore(uid: string, task: StudyTask): Promise<void> {
  const path = `users/${uid}/studyTasks/${task.id}`;
  const status: StudyTaskStatus = task.status || (task.completed ? 'completed' : 'not_started');
  const payload: Record<string, any> = {
    id: task.id,
    userId: uid,
    title: task.title.slice(0, 250),
    subjectId: task.subjectId,
    dueDate: task.dueDate || 'Today',
    completed: status === 'completed',
    status,
    priority: task.priority || 'medium',
    updatedAt: new Date().toISOString(),
  };
  if (task.chapter) payload.chapter = task.chapter;
  if (task.notes) payload.notes = task.notes;

  try {
    await setDoc(doc(db, 'users', uid, 'studyTasks', task.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudyTaskStatusInFirestore(
  uid: string,
  taskId: string,
  status: StudyTaskStatus
): Promise<void> {
  const path = `users/${uid}/studyTasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'studyTasks', taskId), {
      status,
      completed: status === 'completed',
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudyTaskInFirestore(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/studyTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveDailyStudyGoalInFirestore(uid: string, minutes: number): Promise<void> {
  const path = `users/${uid}`;
  const clamped = Math.max(15, Math.min(720, Math.round(minutes)));
  try {
    await updateDoc(doc(db, 'users', uid), {
      dailyStudyGoalMinutes: clamped,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserQuizAttempts(uid: string): Promise<QuizAttempt[]> {
  try {
    const q = query(collection(db, 'users', uid, 'quizAttempts'), orderBy('completedAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as any;
      return {
        id: d.id,
        quizId: data.quizId || d.id,
        quizTitle: data.quizTitle || 'Dynamic Quiz',
        score: Number(data.score || 0),
        totalMarks: Number(data.totalMarks || 32),
        accuracy: Number(data.accuracy || 0),
        percentage: typeof data.percentage === 'number' ? data.percentage : Number(data.accuracy || 0),
        correctCount: data.correctCount,
        incorrectCount: data.incorrectCount,
        totalQuestions: data.totalQuestions,
        timeTakenSeconds: Number(data.timeTakenSeconds || 0),
        date: data.completedAt ? String(data.completedAt).slice(0, 10) : 'Recent',
        answers: {},
      };
    });
  } catch (error) {
    console.warn('Quiz attempts fetch warning:', error);
    return [];
  }
}

export async function updateUserSettingsInFirestore(
  uid: string,
  settings: {
    name: string;
    grade: string;
    curriculum: 'ICSE';
    targetExam: 'JEE Advanced' | 'JEE Main' | 'JEE Foundation' | 'ICSE Board' | 'Olympiad';
    dailyStudyGoalMinutes: number;
    themePreference?: 'light' | 'dark' | 'aurora';
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: settings.name,
      grade: settings.grade,
      curriculum: 'ICSE',
      targetExam: settings.targetExam,
      dailyStudyGoalMinutes: settings.dailyStudyGoalMinutes,
      ...(settings.themePreference ? { themePreference: settings.themePreference } : {}),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserThemePreferenceInFirestore(
  uid: string,
  themePreference: 'light' | 'dark' | 'aurora'
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      themePreference,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserThemeStudioInFirestore(
  uid: string,
  themeStudio: ThemeStudioConfig,
  themePreference: 'light' | 'dark' | 'aurora'
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      themeStudio: {
        presetId: themeStudio.presetId,
        contrastMode: themeStudio.contrastMode,
        backgroundStyle: themeStudio.backgroundStyle,
        iconPack: themeStudio.iconPack,
        iconShape: themeStudio.iconShape,
        accentColor: themeStudio.accentColor,
        navStyle: themeStudio.navStyle,
        sidebarStyle: themeStudio.sidebarStyle,
        buttonStyle: themeStudio.buttonStyle,
        cardStyle: themeStudio.cardStyle,
        typography: themeStudio.typography,
        updatedAtMs: Math.round(themeStudio.updatedAtMs || Date.now()),
      },
      themePreference,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
