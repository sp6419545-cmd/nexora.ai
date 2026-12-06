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
import type { CodingProject } from '../types';

const LOCAL_PROJECTS_KEY_PREFIX = 'nexora_coding_projects_v1_';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || `proj_${Date.now()}`;
}

function normalizeProjectForPersistence(userId: string, project: CodingProject): CodingProject {
  const now = new Date().toISOString();
  const nowMs = Date.now();
  const safeFiles = (project.files || []).slice(0, 30).map((f, idx) => ({
    id: sanitizeId(f.id || `file_${idx + 1}`),
    name: String(f.name || `main_${idx + 1}.txt`).trim().slice(0, 80),
    language: f.language,
    content: String(f.content ?? '').slice(0, 50000),
  }));

  return {
    id: sanitizeId(project.id || `proj_${nowMs}`),
    userId,
    title: String(project.title || 'Untitled Project').trim().slice(0, 160),
    language: project.language,
    ...(project.description ? { description: String(project.description).trim().slice(0, 500) } : {}),
    files: safeFiles.length > 0 ? safeFiles : [{ id: 'main', name: 'main.js', language: project.language, content: '' }],
    ...(project.lastOutput ? { lastOutput: String(project.lastOutput).slice(0, 4000) } : {}),
    ...(Array.isArray(project.completedChallenges)
      ? { completedChallenges: project.completedChallenges.slice(0, 100).map((c) => String(c).slice(0, 80)) }
      : {}),
    createdAt: project.createdAt || now,
    createdAtMs: typeof project.createdAtMs === 'number' && project.createdAtMs >= 0 ? project.createdAtMs : nowMs,
    updatedAt: now,
    updatedAtMs: nowMs,
  };
}

export function loadLocalCodingProjects(userId: string): CodingProject[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_PROJECTS_KEY_PREFIX}${userId || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CodingProject[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalCodingProjects(userId: string, projects: CodingProject[]): void {
  try {
    localStorage.setItem(`${LOCAL_PROJECTS_KEY_PREFIX}${userId || 'guest'}`, JSON.stringify(projects.slice(0, 40)));
  } catch {
    // ignore storage quota
  }
}

export function subscribeUserCodingProjects(
  userId: string,
  onUpdate: (projects: CodingProject[]) => void
): () => void {
  if (!userId || userId === 'guest' || userId.startsWith('guest-') || !auth.currentUser) {
    onUpdate(loadLocalCodingProjects(userId || 'guest'));
    return () => {};
  }

  const colPath = `users/${userId}/codingProjects`;
  const q = query(collection(db, 'users', userId, 'codingProjects'), orderBy('updatedAtMs', 'desc'), limit(40));
  let isDisposed = false;
  const unsubscribe = onSnapshot(
    q,
    (snap) => {
      if (isDisposed) return;
      const list = snap.docs.map((d) => d.data() as CodingProject);
      saveLocalCodingProjects(userId, list);
      onUpdate(list);
    },
    (error) => {
      if (isPermissionFirestoreError(error)) {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
      console.warn(`Coding projects listener notice (${colPath}), falling back to one-time sync:`, error);
      void getDocs(q)
        .then((snap) => {
          if (isDisposed) return;
          const list = snap.docs.map((d) => d.data() as CodingProject);
          saveLocalCodingProjects(userId, list);
          onUpdate(list);
        })
        .catch((fallbackErr) => {
          if (isPermissionFirestoreError(fallbackErr)) {
            handleFirestoreError(fallbackErr, OperationType.LIST, colPath);
          }
          if (!isDisposed) {
            onUpdate(loadLocalCodingProjects(userId));
          }
        });
    }
  );
  return () => {
    isDisposed = true;
    unsubscribe();
  };
}

export async function saveCodingProjectToStore(
  userId: string,
  project: CodingProject,
  isAuthenticatedFirebaseUser: boolean
): Promise<CodingProject> {
  const safeProject = normalizeProjectForPersistence(userId, project);
  const existing = loadLocalCodingProjects(userId);
  saveLocalCodingProjects(userId, [safeProject, ...existing.filter((p) => p.id !== safeProject.id)]);

  if (isAuthenticatedFirebaseUser && auth.currentUser && userId && userId !== 'guest' && !userId.startsWith('guest-')) {
    const docPath = `users/${userId}/codingProjects/${safeProject.id}`;
    try {
      await setDoc(doc(db, 'users', userId, 'codingProjects', safeProject.id), safeProject);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }
  return safeProject;
}

export async function deleteCodingProjectFromStore(
  userId: string,
  projectId: string,
  isAuthenticatedFirebaseUser: boolean
): Promise<void> {
  const safeId = sanitizeId(projectId);
  const existing = loadLocalCodingProjects(userId);
  saveLocalCodingProjects(
    userId,
    existing.filter((p) => p.id !== safeId && p.id !== projectId)
  );

  if (isAuthenticatedFirebaseUser && auth.currentUser && userId && userId !== 'guest' && !userId.startsWith('guest-')) {
    const docPath = `users/${userId}/codingProjects/${safeId}`;
    try {
      await deleteDoc(doc(db, 'users', userId, 'codingProjects', safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  }
}
