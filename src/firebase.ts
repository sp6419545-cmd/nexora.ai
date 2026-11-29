import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  Firestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  runTransaction,
  serverTimestamp,
  getDocFromServer,
  enableNetwork,
  arrayUnion,
  increment,
  deleteField,
} from 'firebase/firestore';
import {
  getStorage,
  ref,
  uploadBytes,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const viteEnv: Record<string, string | undefined> =
  typeof import.meta !== 'undefined' && (import.meta as any).env
    ? ((import.meta as any).env as Record<string, string | undefined>)
    : {};

export const resolvedFirebaseConfig = {
  ...firebaseConfig,
  ...(viteEnv.VITE_FIREBASE_API_KEY ? { apiKey: viteEnv.VITE_FIREBASE_API_KEY } : {}),
  ...(viteEnv.VITE_FIREBASE_AUTH_DOMAIN ? { authDomain: viteEnv.VITE_FIREBASE_AUTH_DOMAIN } : {}),
  ...(viteEnv.VITE_FIREBASE_PROJECT_ID ? { projectId: viteEnv.VITE_FIREBASE_PROJECT_ID } : {}),
  ...(viteEnv.VITE_FIREBASE_STORAGE_BUCKET ? { storageBucket: viteEnv.VITE_FIREBASE_STORAGE_BUCKET } : {}),
  ...(viteEnv.VITE_FIREBASE_MESSAGING_SENDER_ID
    ? { messagingSenderId: viteEnv.VITE_FIREBASE_MESSAGING_SENDER_ID }
    : {}),
  ...(viteEnv.VITE_FIREBASE_APP_ID ? { appId: viteEnv.VITE_FIREBASE_APP_ID } : {}),
  ...(viteEnv.VITE_FIREBASE_DATABASE_ID
    ? { firestoreDatabaseId: viteEnv.VITE_FIREBASE_DATABASE_ID }
    : {}),
};

// Initialize or reuse Firebase App
export const app = getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);

// CRITICAL: The app will break without specifying the firestoreDatabaseId.
// Use memoryLocalCache + experimentalForceLongPolling to avoid WebChannel streaming hangs/timeouts
// across Cloud Run gateways, preview iframes, mobile proxies, and corrupted IndexedDB write queues.
let db: Firestore;
try {
  db = initializeFirestore(
    app,
    {
      experimentalForceLongPolling: true,
      localCache: memoryLocalCache(),
    },
    resolvedFirebaseConfig.firestoreDatabaseId
  );
} catch {
  db = resolvedFirebaseConfig.firestoreDatabaseId
    ? getFirestore(app, resolvedFirebaseConfig.firestoreDatabaseId)
    : getFirestore(app);
}
export { db };
export const auth = getAuth(app);

const normalizedBucketUrl = resolvedFirebaseConfig.storageBucket
  ? `gs://${resolvedFirebaseConfig.storageBucket.replace(/^gs:\/\//, '')}`
  : undefined;
export const storage = normalizedBucketUrl ? getStorage(app, normalizedBucketUrl) : getStorage(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionProbeRetryBound = false;

// Validate Firestore connectivity once Auth state is initialized
export async function testConnection(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (typeof window !== 'undefined' && !connectionProbeRetryBound) {
        connectionProbeRetryBound = true;
        window.addEventListener(
          'online',
          () => {
            connectionProbeRetryBound = false;
            void enableNetwork(db)
              .catch(() => {})
              .finally(() => {
                void testConnection();
              });
          },
          { once: true }
        );
      }
      return false;
    }

    await auth.authStateReady();
    if (auth.currentUser) {
      try {
        await auth.currentUser.getIdToken(false);
      } catch {
        // Retry once after short delay to avoid transient cold-start token races on 4G
        await new Promise((r) => setTimeout(r, 800));
        try {
          await auth.currentUser.getIdToken(false);
        } catch {
          return false;
        }
      }
    }
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('the client is offline') || msg.includes('unavailable')) {
      console.warn('Firebase client is offline or network connectivity is degraded.');
    }
    return false;
  }
}

// Execute connection test once Auth initializes in browser runtime
if (typeof window !== 'undefined') {
  testConnection().catch((err) => {
    console.warn('Initial connection probe completed with notice:', err);
  });
}

export {
  GoogleAuthProvider,
  signInWithPopup,
  firebaseSignOut,
  onAuthStateChanged,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  runTransaction,
  serverTimestamp,
  arrayUnion,
  increment,
  deleteField,
  ref,
  uploadBytes,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
};
export type { FirebaseUser };
