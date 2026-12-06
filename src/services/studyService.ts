import {
  auth,
  db,
  collection,
  doc,
  getDoc,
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
import type { SmartStudyPlanState, SmartTimetableSession } from '../utils/studyPlannerEngine';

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
    themePreference?: 'light' | 'dark' | 'midnight_aurora' | 'ocean' | 'aurora';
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
  themePreference: 'light' | 'dark' | 'midnight_aurora' | 'ocean' | 'aurora'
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
  themePreference: 'light' | 'dark' | 'midnight_aurora' | 'ocean' | 'aurora'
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

const ACTIVE_SMART_PLAN_DOC_ID = 'active_plan';

export async function fetchSmartStudyPlanFromFirestore(
  uid: string
): Promise<SmartStudyPlanState | null> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return null;
  const path = `users/${uid}/smartStudyPlans/${ACTIVE_SMART_PLAN_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'smartStudyPlans', ACTIVE_SMART_PLAN_DOC_ID));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, any>;
    let parsedSessions: SmartTimetableSession[] = [];
    try {
      const rawArr = JSON.parse(String(data.sessionsJson || '[]'));
      if (Array.isArray(rawArr)) parsedSessions = rawArr;
    } catch {
      parsedSessions = [];
    }
    return {
      id: String(data.id || ACTIVE_SMART_PLAN_DOC_ID),
      config: {
        examGoal: data.examGoal || 'JEE Main',
        examDate: String(data.examDate || '').slice(0, 10),
        preferredSlot: data.preferredSlot || 'Evening',
        dailyHours: Array.isArray(data.dailyHours) && data.dailyHours.length === 7
          ? data.dailyHours.map((h: any) => Number(h) || 0)
          : [2.5, 2.5, 2.5, 2.5, 2.5, 4, 4],
        focusSubjects: Array.isArray(data.focusSubjects) && data.focusSubjects.length > 0
          ? data.focusSubjects
          : ['physics', 'chemistry', 'mathematics'],
        customNote: typeof data.customNote === 'string' ? data.customNote : undefined,
      },
      sessions: parsedSessions,
      daysUntilExam: Number(data.daysUntilExam || 60),
      examPhase: data.examPhase || 'Consolidation (30-90d)',
      generatedAt: String(data.generatedAt || data.updatedAt || new Date().toISOString()),
      lastRebalancedAt: typeof data.lastRebalancedAt === 'string' ? data.lastRebalancedAt : undefined,
      rebalanceCount: Number(data.rebalanceCount || 0),
      rebalanceSummary: typeof data.rebalanceSummary === 'string' ? data.rebalanceSummary : undefined,
      deferredTopics: Array.isArray(data.deferredTopics) ? data.deferredTopics : [],
    };
  } catch (error) {
    console.warn('Smart study plan load warning:', path, error);
    return null;
  }
}

export async function saveSmartStudyPlanInFirestore(
  uid: string,
  plan: SmartStudyPlanState
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `users/${uid}/smartStudyPlans/${ACTIVE_SMART_PLAN_DOC_ID}`;
  const serializedSessions = JSON.stringify(plan.sessions.slice(0, 60)).slice(0, 39500);
  const nowIso = new Date().toISOString();

  const payload: Record<string, any> = {
    id: ACTIVE_SMART_PLAN_DOC_ID,
    userId: uid,
    examGoal: plan.config.examGoal,
    examDate: String(plan.config.examDate || '').slice(0, 10),
    preferredSlot: plan.config.preferredSlot,
    dailyHours: plan.config.dailyHours.slice(0, 7).map((h) => Math.max(0, Math.min(10, Number(h) || 0))),
    focusSubjects: plan.config.focusSubjects.slice(0, 12),
    sessionsJson: serializedSessions,
    daysUntilExam: Math.max(0, Math.min(1095, Math.round(plan.daysUntilExam || 60))),
    examPhase: String(plan.examPhase || 'Consolidation (30-90d)').slice(0, 40),
    rebalanceCount: Math.max(0, Math.min(10000, Math.round(plan.rebalanceCount || 0))),
    deferredTopics: (plan.deferredTopics || []).slice(0, 12).map((t) => String(t).slice(0, 120)),
    generatedAt: String(plan.generatedAt || nowIso).slice(0, 40),
    updatedAt: nowIso.slice(0, 40),
  };

  if (plan.config.customNote?.trim()) {
    payload.customNote = plan.config.customNote.trim().slice(0, 200);
  }
  if (plan.rebalanceSummary?.trim()) {
    payload.rebalanceSummary = plan.rebalanceSummary.trim().slice(0, 300);
  }
  if (plan.lastRebalancedAt) {
    payload.lastRebalancedAt = String(plan.lastRebalancedAt).slice(0, 40);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'smartStudyPlans', ACTIVE_SMART_PLAN_DOC_ID), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

