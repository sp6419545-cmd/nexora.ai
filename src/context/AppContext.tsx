import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  UserProfile,
  SubjectId,
  AcademicTrack,
  Quiz,
  QuizAttempt,
  Notice,
  StudyTask,
  StudyTaskStatus,
  StudySession,
  NotificationItem,
  ChatDirectoryUser,
  ChatRoom,
  ChessRoom,
  AdminImage,
  AdminPdf,
  AdminNote,
  AdminNoteType,
  LeaderboardEntry,
  XpActivityType,
  XpEventRecord,
  XpStoreItem,
  UserInventoryItem,
  XpPurchaseRecord,
  XpTransactionRecord,
  AiToolItem,
  Question,
  KnowledgeBookMetadata,
  KnowledgeBookChunk,
  LearningMemoryState,
  NexoraModuleId,
  FlashcardDeck,
  CodingProject,
} from '../types';
import {
  subscribeUserFlashcardDecks,
  saveFlashcardDeckToStore,
  deleteFlashcardDeckFromStore,
  loadLocalFlashcardDecks,
} from '../services/flashcardService';
import {
  subscribeUserCodingProjects,
  saveCodingProjectToStore,
  deleteCodingProjectFromStore,
  loadLocalCodingProjects,
} from '../services/codingProjectService';
import {
  deleteIndexedBook as deleteIndexedBookFromIdb,
  loadAllIndexedBooksAndChunks,
} from '../utils/indexedDbKnowledge';
import {
  EMPTY_LEARNING_MEMORY,
  fetchLearningMemoryFromFirestore,
  fetchPublishedKnowledgeBooks,
  loadLocalLearningMemory,
  persistLearningMemoryToFirestore,
  publishKnowledgeBookAsAdmin,
  deleteKnowledgeBookAsAdmin,
  saveLocalLearningMemory,
} from '../services/learningMemoryService';
import { CURATED_QUESTION_BANK } from '../data/questionBank';
import {
  fetchQuestionsFromFirestore,
  createQuestionInFirestore,
  deleteQuestionInFirestore,
} from '../services/quizService';
import { normalizeSubjectId } from '../utils/academicUtils';
import { isSuspensionExpired } from '../utils/adminUserUtils';
import { DEFAULT_AI_TOOLS } from '../data/aiToolsCatalog';
import {
  deleteAiToolInFirestore,
  saveAiToolInFirestore,
  subscribeAiTools,
  uploadAiToolLogoFile,
} from '../services/aiToolsService';
import {
  recordRecentToolId,
  toggleFavouriteToolId,
} from '../utils/aiToolsUtils';
import {
  QUIZZES_DATA,
  NOTICES_DATA,
  INITIAL_STUDY_TASKS,
  INITIAL_NOTIFICATIONS,
} from '../data/mockData';
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  firebaseSignOut,
  onAuthStateChanged,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  enableNetwork,
  disableNetwork,
  FirebaseUser,
} from '../firebase';
import {
  mapFirebaseAuthErrorMessage,
  validateEmailAddress,
  validateEmailRegistrationInput,
  validatePasswordStrength,
} from '../utils/authValidation';
import {
  subscribePublishedNotices,
  subscribeAllNoticesForAdmin,
  createNoticeInFirestore,
  updateNoticeInFirestore,
  deleteNoticeInFirestore,
} from '../services/noticeService';
import {
  fetchUserStudySessions,
  saveStudySessionInFirestore,
  fetchUserStudyTasks,
  saveStudyTaskInFirestore,
  updateStudyTaskStatusInFirestore,
  deleteStudyTaskInFirestore,
  saveDailyStudyGoalInFirestore,
  fetchUserQuizAttempts,
  updateUserSettingsInFirestore,
  updateUserThemePreferenceInFirestore,
  updateUserThemeStudioInFirestore,
} from '../services/studyService';
import {
  syncUserDirectoryPresence,
  subscribeUserDirectory,
  subscribeMyChatRooms,
  ensureDirectChatRoom,
} from '../services/chatRoomService';
import {
  subscribeUserNotifications,
  markFirestoreNotificationRead,
} from '../services/notificationService';
import { subscribeIncomingChessInvites } from '../services/chessService';
import { RacingRoom, subscribeIncomingRacingInvites } from '../services/racingService';
import { CarromRoom, subscribeIncomingCarromInvites } from '../services/carromService';
import { FootballRoom, subscribeIncomingFootballInvites } from '../services/footballService';
import {
  verifyAdminSessionWithBackend,
  subscribePublishedImages,
  subscribeAllImagesForAdmin,
  createAdminImage,
  updateAdminImageMeta,
  deleteAdminImage,
  subscribePublishedPdfs,
  subscribeAllPdfsForAdmin,
  createAdminPdf,
  updateAdminPdfMeta,
  replaceAdminPdfFile,
  deleteAdminPdf,
  subscribePublishedNotes,
  subscribeAllNotesForAdmin,
  createAdminNote,
  updateAdminNoteMeta,
  deleteAdminNote,
} from '../services/adminMediaService';
import {
  awardXpInFirestore,
  claimServerVerifiedGamingReward,
  fetchUserXpEvents,
  subscribeLeaderboard,
  syncUserToLeaderboard,
} from '../services/xpService';
import {
  computeServerSideGameReward,
  type GameRewardClaimPayload,
} from '../utils/gamingRewards';
import {
  purchaseXpStoreItemAtomic,
  saveXpStoreItemAdmin,
  seedInitialXpStoreItems,
  softDeleteXpStoreItemAdmin,
  subscribeAllXpPurchasesAdmin,
  subscribeAllXpStoreItemsAdmin,
  subscribePublishedXpStoreItems,
  subscribeUserInventory,
  subscribeUserXpTransactions,
  toggleInventoryItemActivation,
  updateXpStoreItemFieldsAdmin,
  type SaveXpStoreItemPayload,
} from '../services/xpStoreService';
import { DEFAULT_NEXORA_AVATAR, isAuthorizedAdmin } from '../utils/authUtils';
import { getDateKey, sortNoticesForFeed } from '../utils/analyticsUtils';
import { buildUsername, buildInviteCode } from '../utils/chessEngine';
import {
  calculateActivityXpPoints,
  evaluateChapterQuizSubmission,
  getDayKey,
  sanitizeEventId,
  type ChapterQuizEvaluationResult,
} from '../utils/xpEngine';
import {
  recommendTargetExamForGrade,
  normalizeThemePreference,
  type ThemePreference,
} from '../utils/settingsUtils';
import {
  computeEquippedRewardsUpdate,
  evaluatePurchaseEligibility,
  INITIAL_XP_STORE_ITEMS,
  INSUFFICIENT_XP_MESSAGE,
} from '../utils/xpStoreUtils';
import {
  isDirectAdminRoute,
  isJeeTrack,
  normalizeStudentSchoolClass,
  resolveEffectiveClassForUser,
} from '../utils/classPortalUtils';
import {
  applyThemeStudioToDocument,
  DEFAULT_THEME_STUDIO,
  deriveThemePreferenceFromStudio,
  deriveThemeStudioFromPreference,
  readCachedThemeStudio,
  sanitizeThemeStudioConfig,
  writeCachedThemeStudio,
} from '../utils/themeStudioUtils';
import type { ThemeStudioConfig } from '../types';
import {
  clearWorkspaceAccessToken,
  syncWorkspaceTokenWithFirebaseUser,
} from '../services/googleSlidesService';
import { resolveShortcutViewFromSearch } from '../utils/pwaManifestConfig';

export interface PendingSlidesDraft {
  title: string;
  sourceText: string;
  subjectId?: string;
}

export type ProfileHubTab = 'overview' | 'achievements' | 'store' | 'purchases' | 'inventory';

export type MainView =
  | 'dashboard'
  | 'classes'
  | 'jee'
  | 'xpstore'
  | 'profile'
  | 'chatbot'
  | 'chatting'
  | 'chess'
  | 'workspace'
  | 'quiz'
  | 'testseries'
  | 'labs'
  | 'biolab'
  | 'mathlab'
  | 'library'
  | 'notes'
  | 'gallery'
  | 'studio'
  | 'imagestudio'
  | 'planner'
  | 'analytics'
  | 'leaderboard'
  | 'aitools'
  | 'coding'
  | 'googleslides'
  | 'settings'
  | 'admin';

export interface ActiveStudyTimer {
  status: 'idle' | 'running' | 'paused';
  subjectId: SubjectId;
  elapsedSeconds: number;
  startedAt: string | null;
}

export interface XpToastNotification {
  id: string;
  points: number;
  description: string;
}

export interface PendingTutorContext {
  id: string;
  prompt: string;
  module?: NexoraModuleId;
  subjectId?: SubjectId;
  chapterTitle?: string;
  classLevel?: string;
  questionText?: string;
  options?: string[];
  selectedAnswer?: string;
  correctAnswer?: string;
  difficulty?: string;
  examType?: string;
  autoSend?: boolean;
}

interface AppContextType {
  user: UserProfile;
  setUser: React.Dispatch<React.SetStateAction<UserProfile>>;
  activeView: MainView;
  setActiveView: (view: MainView) => void;
  activeClass: string;
  setActiveClass: (cls: string) => void;
  activeCurriculum: 'ICSE';
  setActiveCurriculum: (curr: 'ICSE') => void;
  selectedSubjectId: SubjectId | null;
  setSelectedSubjectId: (sub: SubjectId | null) => void;
  pendingTutorContext: PendingTutorContext | null;
  setPendingTutorContext: (ctx: PendingTutorContext | null) => void;
  openAiTutorWithContext: (ctx: Omit<PendingTutorContext, 'id'>) => void;
  pendingSlidesDraft: PendingSlidesDraft | null;
  setPendingSlidesDraft: (draft: PendingSlidesDraft | null) => void;
  indexedBooks: KnowledgeBookMetadata[];
  indexedBookChunks: KnowledgeBookChunk[];
  loadingKnowledgeIndex: boolean;
  refreshKnowledgeIndex: () => Promise<void>;
  deleteUserIndexedBook: (bookId: string) => Promise<void>;
  adminPublishKnowledgeBook: (
    metadata: KnowledgeBookMetadata,
    chunks: KnowledgeBookChunk[]
  ) => Promise<void>;
  adminDeleteKnowledgeBook: (bookId: string) => Promise<void>;
  learningMemory: LearningMemoryState;
  recordTopicVisit: (subjectId: string, chapterTitle?: string) => void;
  toggleBookmarkQuestion: (entry: {
    id: string;
    questionText: string;
    subjectId: string;
    chapterTitle?: string;
    answerSummary?: string;
  }) => void;
  recordBookAccess: (bookId: string, bookTitle: string, lastPage?: number | null) => void;
  recordPracticeHistory: (entry: {
    subjectId: string;
    chapterTitle?: string;
    score: number;
    total: number;
    moduleId: NexoraModuleId;
  }) => void;
  themePreference: ThemePreference;
  themeStudio: ThemeStudioConfig;
  previewThemeStudio: ThemeStudioConfig | null;
  setPreviewThemeStudio: (draft: ThemeStudioConfig | null) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;
  saveThemePreference: (
    theme: ThemePreference
  ) => Promise<{ persistedToFirestore: boolean; error?: string }>;
  saveThemeStudio: (
    config: ThemeStudioConfig
  ) => Promise<{ persistedToFirestore: boolean; error?: string }>;
  resetThemeStudio: () => Promise<{ persistedToFirestore: boolean; error?: string }>;
  claimGamingReward: (
    payload: GameRewardClaimPayload,
    claimNonce: string,
    achievementId?: string
  ) => Promise<{
    claimed: boolean;
    xpEarned: number;
    coinsEarned: number;
    description: string;
    error?: string;
  }>;

  // Search
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;

  // Notifications
  notifications: NotificationItem[];
  markNotificationAsRead: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  handleNotificationClick: (notification: NotificationItem) => void;

  // Chat Rooms, Directory & Chess State
  directoryUsers: ChatDirectoryUser[];
  acceptedFriends: ChatDirectoryUser[];
  pendingChessInvites: ChessRoom[];
  pendingRacingInvites: RacingRoom[];
  pendingCarromInvites: CarromRoom[];
  pendingFootballInvites: FootballRoom[];
  chatRooms: ChatRoom[];
  selectedChatRoomId: string | null;
  setSelectedChatRoomId: (roomId: string | null) => void;
  activeChessRoomId: string | null;
  setActiveChessRoomId: (roomId: string | null) => void;
  activeRacingRoomId: string | null;
  setActiveRacingRoomId: (roomId: string | null) => void;
  activeCarromRoomId: string | null;
  setActiveCarromRoomId: (roomId: string | null) => void;
  activeFootballRoomId: string | null;
  setActiveFootballRoomId: (roomId: string | null) => void;
  openDirectChatWithUser: (peer: {
    uid: string;
    name: string;
    username?: string;
    inviteCode?: string;
    photoURL?: string;
    grade?: string;
  }) => Promise<void>;
  openChessRoom: (roomId: string) => void;

  // Study Tasks & Status
  tasks: StudyTask[];
  addTask: (
    title: string,
    subjectId: SubjectId,
    priority: 'low' | 'medium' | 'high',
    status?: StudyTaskStatus,
    chapter?: string
  ) => void;
  toggleTask: (id: string) => void;
  setTaskStatus: (id: string, status: StudyTaskStatus) => void;
  deleteTask: (id: string) => void;

  // Live Study Time Tracker & Real Sessions
  studySessions: StudySession[];
  dailyStudyGoalMinutes: number;
  updateDailyStudyGoal: (minutes: number) => void;
  studyTimer: ActiveStudyTimer;
  setStudyTimerSubject: (subjectId: SubjectId) => void;
  startStudyTimer: (subjectId?: SubjectId) => void;
  pauseStudyTimer: () => void;
  resumeStudyTimer: () => void;
  stopAndSaveStudyTimer: () => Promise<StudySession | null>;

  // Chat Unread Indicator
  unreadChatCount: number;

  // XP, Badges & Leaderboard
  leaderboardEntries: LeaderboardEntry[];
  recentXpToast: XpToastNotification | null;
  dismissXpToast: () => void;
  completedChapterIds: string[];
  awardXp: (
    activityType: XpActivityType,
    referenceId: string,
    description: string,
    opts?: {
      subjectId?: SubjectId;
      classLevel?: string;
      correctCount?: number;
      percentage?: number;
      pointsOverride?: number;
    }
  ) => Promise<number>;
  markChapterCompleted: (chapterId: string, subjectId: SubjectId, chapterTitle: string) => Promise<void>;
  submitChapterQuizCompletion: (params: {
    chapterId: string;
    subjectId: SubjectId;
    chapterTitle: string;
    classLevel?: string;
    questions: ReadonlyArray<{ id: string; correctIndex?: number; correctAnswer?: string | number }>;
    answers: Record<string, string | number>;
  }) => Promise<ChapterQuizEvaluationResult & { awardedXp: number; alreadyCompleted: boolean }>;
  recordMathPracticeXp: (referenceId: string, description: string, subjectId?: SubjectId) => Promise<void>;

  // Quizzes, Question Bank & Attempts
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
  recordQuizAttempt: (attempt: Omit<QuizAttempt, 'id' | 'date'>) => void;
  addQuiz: (quiz: Omit<Quiz, 'id'>) => void;
  deleteQuiz: (id: string) => void;
  bankQuestions: Question[];
  refreshBankQuestions: () => Promise<void>;
  addAdminBankQuestion: (question: Omit<Question, 'id'>) => Promise<Question>;
  deleteAdminBankQuestion: (questionId: string) => Promise<void>;

  // Notices (Admin-Managed)
  notices: Notice[];
  addNotice: (
    notice: Omit<Notice, 'id' | 'publishedAt' | 'isPinned' | 'isPublished'> & {
      publishedAt?: string;
      isPinned?: boolean;
      isPublished?: boolean;
    }
  ) => Promise<void>;
  updateNotice: (id: string, updates: Partial<Notice>) => Promise<void>;
  deleteNotice: (id: string) => Promise<void>;

  // Admin-Managed Cloud Images, PDFs & Notes
  adminImages: AdminImage[];
  adminPdfs: AdminPdf[];
  adminNotes: AdminNote[];
  uploadAndCreateAdminImage: (params: {
    file: File;
    title: string;
    description: string;
    subjectId?: SubjectId;
    classLevel?: AcademicTrack;
    chapter?: string;
    topic?: string;
    isPublished: boolean;
    onProgress?: (pct: number) => void;
  }) => Promise<AdminImage>;
  updateAdminImage: (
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
  ) => Promise<void>;
  deleteAdminImageItem: (image: AdminImage) => Promise<void>;
  uploadAndCreateAdminPdf: (params: {
    file: File;
    title: string;
    subjectId: SubjectId;
    classLevel: AcademicTrack;
    chapter: string;
    description: string;
    isPublished: boolean;
    onProgress?: (pct: number) => void;
  }) => Promise<AdminPdf>;
  updateAdminPdf: (
    id: string,
    updates: Partial<
      Pick<AdminPdf, 'title' | 'subjectId' | 'classLevel' | 'chapter' | 'description' | 'isPublished'>
    >
  ) => Promise<void>;
  replaceAdminPdfVersion: (
    existingPdf: AdminPdf,
    newFile: File,
    onProgress?: (pct: number) => void
  ) => Promise<AdminPdf>;
  deleteAdminPdfItem: (pdf: AdminPdf) => Promise<void>;
  uploadAndCreateAdminNote: (params: {
    title: string;
    noteType: AdminNoteType;
    subjectId: SubjectId;
    classLevel: AcademicTrack;
    chapter: string;
    topic: string;
    content: string;
    file?: File | null;
    isPublished: boolean;
    onProgress?: (pct: number) => void;
  }) => Promise<AdminNote>;
  updateAdminNote: (
    id: string,
    updates: Partial<
      Pick<
        AdminNote,
        'title' | 'noteType' | 'subjectId' | 'classLevel' | 'chapter' | 'topic' | 'content' | 'isPublished'
      >
    >
  ) => Promise<void>;
  deleteAdminNoteItem: (note: AdminNote) => Promise<void>;

  // AI Tools Hub (Admin-Synced Real-Time Catalog + Favourites + Recents)
  aiTools: AiToolItem[];
  favouriteAiToolIds: string[];
  recentAiToolIds: string[];
  toggleFavouriteAiTool: (toolId: string) => void;
  recordRecentAiTool: (toolId: string) => void;
  clearRecentAiTools: () => void;
  saveAdminAiTool: (
    tool: Omit<AiToolItem, 'updatedAt' | 'updatedAtMs'> & {
      updatedAt?: string;
      updatedAtMs?: number;
    },
    logoFile?: File | null
  ) => Promise<AiToolItem>;
  deleteAdminAiTool: (tool: AiToolItem) => Promise<void>;

  // XP Store, Inventory, Purchases & Profile Hub
  profileHubTab: ProfileHubTab;
  setProfileHubTab: (tab: ProfileHubTab) => void;
  openProfileHub: (tab?: ProfileHubTab) => void;
  adminAccessDeniedNotice: string | null;
  dismissAdminAccessDeniedNotice: () => void;
  xpStoreItems: XpStoreItem[];
  adminXpStoreItems: XpStoreItem[];
  userInventory: UserInventoryItem[];
  xpSpendTransactions: XpTransactionRecord[];
  xpEarnedEvents: XpEventRecord[];
  adminXpPurchases: XpPurchaseRecord[];
  purchaseStoreItem: (item: XpStoreItem) => Promise<{
    success: boolean;
    error?: string;
    newBalance?: number;
  }>;
  toggleInventoryReward: (
    itemId: string,
    activate: boolean
  ) => Promise<{ success: boolean; error?: string }>;
  saveAdminStoreItem: (payload: SaveXpStoreItemPayload) => Promise<XpStoreItem>;
  updateAdminStoreItemFields: (
    itemId: string,
    updates: Partial<
      Pick<
        XpStoreItem,
        | 'status'
        | 'priceXp'
        | 'stockQuantity'
        | 'availability'
        | 'imageUrl'
        | 'imageStoragePath'
        | 'name'
        | 'description'
        | 'category'
        | 'classLevel'
        | 'subjectId'
        | 'chapterTopic'
        | 'studyProductType'
      >
    >
  ) => Promise<void>;
  deleteAdminStoreItem: (itemId: string) => Promise<void>;
  seedDefaultStoreItems: () => Promise<number>;

  // Personal Study Library Flashcard Decks & Coding Studio Projects
  flashcardDecks: FlashcardDeck[];
  saveFlashcardDeck: (deck: FlashcardDeck) => Promise<FlashcardDeck>;
  deleteFlashcardDeck: (deckId: string) => Promise<void>;
  codingProjects: CodingProject[];
  saveCodingProject: (project: CodingProject) => Promise<CodingProject>;
  deleteCodingProject: (projectId: string) => Promise<void>;

  // Authentication & Firebase
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  authError: string | null;
  setAuthError: (err: string | null) => void;
  authSuccessNotice: string | null;
  setAuthSuccessNotice: (msg: string | null) => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
  needsRegistration: boolean;
  completeStudentRegistration: (payload: { name: string; grade: string }) => Promise<void>;
  guestPreview: boolean;
  setGuestPreview: (preview: boolean) => void;
  signInWithGoogle: (
    preferredGrade?: string,
    preferredCurriculum?: 'ICSE'
  ) => Promise<boolean>;
  registerWithEmailPassword: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    grade?: string;
  }) => Promise<boolean>;
  signInWithEmailPassword: (payload: {
    email: string;
    password: string;
  }) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  signOutUser: () => Promise<void>;
  updateProfileSettings: (updates: {
    name: string;
    grade: string;
    curriculum: 'ICSE';
    targetExam: UserProfile['targetExam'];
    dailyStudyGoalMinutes: number;
    themePreference?: ThemePreference;
  }) => Promise<void>;
  clearLocalStudyCache: () => void;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  logout: () => void;
}

const DEFAULT_USER: UserProfile = {
  id: 'guest-student',
  name: 'Guest Scholar',
  email: 'guest@nexora.edu',
  role: 'student',
  avatar: DEFAULT_NEXORA_AVATAR,
  grade: '8',
  curriculum: 'ICSE',
  targetExam: 'ICSE Board',
  xp: 0,
  streakDays: 1,
  completedChapters: 0,
  quizzesTaken: 0,
  accuracy: 0,
  dailyStudyGoalMinutes: 120,
};

function normalizeUserTargetExam(raw: unknown, grade: string): UserProfile['targetExam'] {
  if (raw === 'JEE Advanced' || raw === 'JEE Main' || raw === 'JEE Foundation' || raw === 'Olympiad' || raw === 'ICSE Board') {
    return raw;
  }
  return recommendTargetExamForGrade(grade);
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile>(() => {
    const saved = localStorage.getItem('nexora_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const safeGrade = parsed.grade || '8';
        return {
          ...DEFAULT_USER,
          ...parsed,
          role: 'student',
          curriculum: 'ICSE',
          grade: safeGrade,
          targetExam: normalizeUserTargetExam(parsed.targetExam, safeGrade),
        };
      } catch {}
    }
    return DEFAULT_USER;
  });

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccessNotice, setAuthSuccessNotice] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('nexora_authenticated') === 'true';
  });
  const [needsRegistration, setNeedsRegistration] = useState<boolean>(false);
  const [guestPreview, setGuestPreview] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('autostart') === '1';
    }
    return false;
  });

  const [activeView, setActiveViewRaw] = useState<MainView>(() => {
    if (typeof window !== 'undefined') {
      const shortcutView = resolveShortcutViewFromSearch(window.location.search);
      if (shortcutView) return shortcutView as MainView;
    }
    return 'dashboard';
  });
  const [profileHubTab, setProfileHubTab] = useState<ProfileHubTab>('overview');
  const [adminAccessDeniedNotice, setAdminAccessDeniedNotice] = useState<string | null>(null);
  const [activeClass, setActiveClassRaw] = useState<string>(() => {
    const saved = localStorage.getItem('nexora_active_class');
    if (saved === '11' || saved === '12') return 'jee_prep';
    return saved || '8';
  });
  const [activeCurriculum, setActiveCurriculumState] = useState<'ICSE'>('ICSE');
  const setActiveCurriculum = (_curr: 'ICSE') => setActiveCurriculumState('ICSE');
  const [selectedSubjectId, setSelectedSubjectIdState] = useState<SubjectId | null>(null);
  const setSelectedSubjectId = (sub: SubjectId | null) => {
    setSelectedSubjectIdState(sub ? normalizeSubjectId(sub) : null);
  };
  const [pendingTutorContext, setPendingTutorContext] = useState<PendingTutorContext | null>(null);
  const [pendingSlidesDraft, setPendingSlidesDraft] = useState<PendingSlidesDraft | null>(null);
  const openAiTutorWithContext = (ctx: Omit<PendingTutorContext, 'id'>) => {
    if (ctx.subjectId) {
      setSelectedSubjectIdState(normalizeSubjectId(ctx.subjectId));
    }
    setPendingTutorContext({
      ...ctx,
      id: `tutor_ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    });
    setActiveViewRaw('chatbot');
  };

  // Shared Knowledge Index (IndexedDB user books + Firestore admin-published books)
  const [indexedBooks, setIndexedBooks] = useState<KnowledgeBookMetadata[]>([]);
  const [indexedBookChunks, setIndexedBookChunks] = useState<KnowledgeBookChunk[]>([]);
  const [loadingKnowledgeIndex, setLoadingKnowledgeIndex] = useState<boolean>(false);

  const refreshKnowledgeIndex = async () => {
    setLoadingKnowledgeIndex(true);
    try {
      const [localData, cloudData] = await Promise.all([
        loadAllIndexedBooksAndChunks().catch(() => ({ books: [], chunks: [] })),
        fetchPublishedKnowledgeBooks().catch(() => ({ books: [], chunks: [] })),
      ]);

      const mergedBooksMap = new Map<string, KnowledgeBookMetadata>();
      for (const b of cloudData.books) mergedBooksMap.set(b.id, b);
      for (const b of localData.books) mergedBooksMap.set(b.id, b);

      const mergedChunksMap = new Map<string, KnowledgeBookChunk>();
      for (const c of cloudData.chunks) mergedChunksMap.set(c.id, c);
      for (const c of localData.chunks) mergedChunksMap.set(c.id, c);

      setIndexedBooks(
        Array.from(mergedBooksMap.values()).sort((a, b) => (b.indexedAtMs || 0) - (a.indexedAtMs || 0))
      );
      setIndexedBookChunks(Array.from(mergedChunksMap.values()));
    } finally {
      setLoadingKnowledgeIndex(false);
    }
  };

  const deleteUserIndexedBook = async (bookId: string) => {
    await deleteIndexedBookFromIdb(bookId);
    await refreshKnowledgeIndex();
  };

  const adminPublishKnowledgeBook = async (
    metadata: KnowledgeBookMetadata,
    chunks: KnowledgeBookChunk[]
  ) => {
    const adminUser = assertVerifiedAdmin();
    await publishKnowledgeBookAsAdmin(adminUser.uid, metadata, chunks);
    await refreshKnowledgeIndex();
  };

  const adminDeleteKnowledgeBook = async (bookId: string) => {
    assertVerifiedAdmin();
    await deleteKnowledgeBookAsAdmin(bookId);
    await deleteIndexedBookFromIdb(bookId);
    await refreshKnowledgeIndex();
  };

  // Per-User Learning Memory (recent topics, saved questions, book references, practice history)
  const [learningMemory, setLearningMemory] = useState<LearningMemoryState>(() =>
    loadLocalLearningMemory(null)
  );

  const persistMemoryHelper = (next: LearningMemoryState, preferredModule?: NexoraModuleId) => {
    const uid = auth.currentUser?.uid;
    if (uid) {
      void persistLearningMemoryToFirestore(uid, next, preferredModule).catch(() => {});
    } else {
      saveLocalLearningMemory(next, null);
    }
  };

  const recordTopicVisit = (subjectId: string, chapterTitle?: string) => {
    setLearningMemory((prev) => {
      const nextSubjects = [
        subjectId,
        ...prev.recentSubjects.filter((s) => s !== subjectId),
      ].slice(0, 15);
      const nextChapters = chapterTitle
        ? [
            { subjectId, chapterTitle, visitedAtMs: Date.now() },
            ...prev.recentChapters.filter(
              (c) => !(c.subjectId === subjectId && c.chapterTitle === chapterTitle)
            ),
          ].slice(0, 25)
        : prev.recentChapters;
      const next: LearningMemoryState = {
        ...prev,
        recentSubjects: nextSubjects,
        recentChapters: nextChapters,
        updatedAtMs: Date.now(),
      };
      persistMemoryHelper(next);
      return next;
    });
  };

  const toggleBookmarkQuestion = (entry: {
    id: string;
    questionText: string;
    subjectId: string;
    chapterTitle?: string;
    answerSummary?: string;
  }) => {
    setLearningMemory((prev) => {
      const exists = prev.savedQuestions.some((q) => q.questionId === entry.id);
      const nextSaved = exists
        ? prev.savedQuestions.filter((q) => q.questionId !== entry.id)
        : [
            {
              questionId: entry.id,
              question: entry.questionText,
              subjectId: entry.subjectId as SubjectId,
              chapterTitle: entry.chapterTitle || 'General',
              savedAtMs: Date.now(),
            },
            ...prev.savedQuestions,
          ].slice(0, 80);
      const next: LearningMemoryState = {
        ...prev,
        savedQuestions: nextSaved,
        updatedAtMs: Date.now(),
      };
      persistMemoryHelper(next);
      return next;
    });
  };

  const recordBookAccess = (bookId: string, bookTitle: string, lastPage?: number | null) => {
    setLearningMemory((prev) => {
      const nextRefs = [
        { bookId, bookTitle, lastPage: lastPage ?? null, accessedAtMs: Date.now() },
        ...prev.bookReferences.filter((b) => b.bookId !== bookId),
      ].slice(0, 25);
      const next: LearningMemoryState = {
        ...prev,
        bookReferences: nextRefs,
        updatedAtMs: Date.now(),
      };
      persistMemoryHelper(next);
      return next;
    });
  };

  const recordPracticeHistory = (entry: {
    subjectId: string;
    chapterTitle?: string;
    score: number;
    total: number;
    moduleId: NexoraModuleId;
  }) => {
    setLearningMemory((prev) => {
      const nextHist = [
        {
          id: `prac_${Date.now()}`,
          subjectId: entry.subjectId as SubjectId,
          chapterTitle: entry.chapterTitle || 'Practice Set',
          questionCount: entry.total,
          correctCount: entry.score,
          attemptedAtMs: Date.now(),
        },
        ...prev.practiceHistory,
      ].slice(0, 60);
      const next: LearningMemoryState = {
        ...prev,
        practiceHistory: nextHist,
        updatedAtMs: Date.now(),
      };
      persistMemoryHelper(next, entry.moduleId);
      return next;
    });
  };

  useEffect(() => {
    void refreshKnowledgeIndex();
    if (firebaseUser?.uid) {
      void fetchLearningMemoryFromFirestore(firebaseUser.uid)
        .then((mem) => setLearningMemory(mem))
        .catch(() => setLearningMemory(loadLocalLearningMemory(firebaseUser.uid)));
    } else {
      setLearningMemory(loadLocalLearningMemory(null));
    }
  }, [firebaseUser?.uid]);

  const [themeStudio, setThemeStudioRaw] = useState<ThemeStudioConfig>(() => {
    const cachedGuest = readCachedThemeStudio(null);
    if (cachedGuest) return cachedGuest;
    const savedTheme = localStorage.getItem('nexora_theme');
    if (
      savedTheme === 'light' ||
      savedTheme === 'dark' ||
      savedTheme === 'midnight_aurora' ||
      savedTheme === 'ocean' ||
      savedTheme === 'aurora'
    ) {
      return deriveThemeStudioFromPreference(savedTheme);
    }
    if (localStorage.getItem('nexora_dark') === 'true') {
      return deriveThemeStudioFromPreference('dark');
    }
    return DEFAULT_THEME_STUDIO;
  });
  const [previewThemeStudio, setPreviewThemeStudio] = useState<ThemeStudioConfig | null>(null);
  const [themePreference, setThemePreferenceRaw] = useState<ThemePreference>(() =>
    deriveThemePreferenceFromStudio(readCachedThemeStudio(null) || DEFAULT_THEME_STUDIO)
  );
  const effectiveThemeStudio = previewThemeStudio || themeStudio;
  const darkMode =
    effectiveThemeStudio.contrastMode === 'dark' || effectiveThemeStudio.contrastMode === 'amoled';

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [localNotifications, setLocalNotifications] =
    useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [remoteNotifications, setRemoteNotifications] = useState<NotificationItem[]>([]);

  const [directoryUsers, setDirectoryUsers] = useState<ChatDirectoryUser[]>([]);
  const [pendingChessInvites, setPendingChessInvites] = useState<ChessRoom[]>([]);
  const [pendingRacingInvites, setPendingRacingInvites] = useState<RacingRoom[]>([]);
  const [pendingCarromInvites, setPendingCarromInvites] = useState<CarromRoom[]>([]);
  const [pendingFootballInvites, setPendingFootballInvites] = useState<FootballRoom[]>([]);
  const [chatRooms, setChatRooms] = useState<ChatRoom[]>([]);
  const [selectedChatRoomId, setSelectedChatRoomId] = useState<string | null>(null);
  const [activeChessRoomId, setActiveChessRoomId] = useState<string | null>(null);
  const [activeRacingRoomId, setActiveRacingRoomId] = useState<string | null>(null);
  const [activeCarromRoomId, setActiveCarromRoomId] = useState<string | null>(null);
  const [activeFootballRoomId, setActiveFootballRoomId] = useState<string | null>(null);

  const [tasks, setTasks] = useState<StudyTask[]>(() => {
    const saved = localStorage.getItem('nexora_study_tasks');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_STUDY_TASKS;
  });

  const [studySessions, setStudySessions] = useState<StudySession[]>(() => {
    const saved = localStorage.getItem('nexora_study_sessions');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [dailyStudyGoalMinutes, setDailyStudyGoalMinutes] = useState<number>(() => {
    const saved = localStorage.getItem('nexora_daily_goal');
    const num = saved ? parseInt(saved, 10) : 120;
    return Number.isFinite(num) && num >= 15 ? num : 120;
  });

  const [aiTools, setAiTools] = useState<AiToolItem[]>(DEFAULT_AI_TOOLS);
  const [favouriteAiToolIds, setFavouriteAiToolIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('nexora_ai_tool_favs');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [recentAiToolIds, setRecentAiToolIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('nexora_ai_tool_recents');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [studyTimer, setStudyTimer] = useState<ActiveStudyTimer>({
    status: 'idle',
    subjectId: 'physics',
    elapsedSeconds: 0,
    startedAt: null,
  });

  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);

  const [quizzes, setQuizzes] = useState<Quiz[]>(QUIZZES_DATA);
  const [bankQuestions, setBankQuestions] = useState<Question[]>(CURATED_QUESTION_BANK);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>(() => {
    const saved = localStorage.getItem('nexora_quiz_attempts');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  });

  const [notices, setNotices] = useState<Notice[]>(() => {
    const saved = localStorage.getItem('nexora_notices');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return sortNoticesForFeed(parsed, true);
      } catch {}
    }
    return sortNoticesForFeed(NOTICES_DATA, true);
  });

  const [adminImages, setAdminImages] = useState<AdminImage[]>([]);
  const [adminPdfs, setAdminPdfs] = useState<AdminPdf[]>([]);
  const [adminNotes, setAdminNotes] = useState<AdminNote[]>([]);
  const [flashcardDecks, setFlashcardDecks] = useState<FlashcardDeck[]>(() =>
    loadLocalFlashcardDecks('guest')
  );
  const [codingProjects, setCodingProjects] = useState<CodingProject[]>(() =>
    loadLocalCodingProjects('guest')
  );
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [recentXpToast, setRecentXpToast] = useState<XpToastNotification | null>(null);
  const [completedChapterIds, setCompletedChapterIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('nexora_completed_chapters');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('nexora_completed_chapters', JSON.stringify(completedChapterIds));
    } catch {}
  }, [completedChapterIds]);

  const [xpStoreItems, setXpStoreItems] = useState<XpStoreItem[]>(INITIAL_XP_STORE_ITEMS);
  const [adminXpStoreItems, setAdminXpStoreItems] = useState<XpStoreItem[]>([]);
  const [userInventory, setUserInventory] = useState<UserInventoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('nexora_guest_inventory');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [xpSpendTransactions, setXpSpendTransactions] = useState<XpTransactionRecord[]>(() => {
    try {
      const saved = localStorage.getItem('nexora_guest_xp_transactions');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [xpEarnedEvents, setXpEarnedEvents] = useState<XpEventRecord[]>([]);
  const [adminXpPurchases, setAdminXpPurchases] = useState<XpPurchaseRecord[]>([]);
  const guestPurchaseLockRef = useRef<Set<string>>(new Set());
  const hasAutoSeededStoreRef = useRef<boolean>(false);

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [serverAdminVerified, setServerAdminVerified] = useState(false);
  const [firestoreReady, setFirestoreReady] = useState(false);

  const isAdmin = React.useMemo(
    () =>
      isAuthorizedAdmin(
        firebaseUser?.email,
        firebaseUser?.emailVerified,
        serverAdminVerified
      ),
    [firebaseUser?.email, firebaseUser?.emailVerified, serverAdminVerified]
  );

  // Strict guarded view switcher (non-admins can never open Admin Dashboard)
  const setActiveView = (view: MainView) => {
    if (view === 'admin' && !isAdmin) {
      setAdminAccessDeniedNotice(
        'Access Denied: Only the verified NAXORA Administrator can access the Admin Dashboard.'
      );
      setActiveViewRaw('dashboard');
      return;
    }
    if (view === 'xpstore') {
      setProfileHubTab('store');
      setActiveViewRaw('profile');
      return;
    }
    setActiveViewRaw(view);
  };

  const openProfileHub = (tab: ProfileHubTab = 'overview') => {
    setProfileHubTab(tab);
    setActiveViewRaw('profile');
  };

  const dismissAdminAccessDeniedNotice = () => setAdminAccessDeniedNotice(null);

  // Strict Class-Wise Portal switcher:
  // Normal students can ONLY view their own school class (8, 9, or 10) OR NAXORA JEE.
  const setActiveClass = (cls: string) => {
    const resolved = resolveEffectiveClassForUser(cls, {
      isAdmin,
      userGrade: user.grade,
    });
    setActiveClassRaw(resolved);
  };

  // Enforce strict class alignment whenever student grade changes
  useEffect(() => {
    if (isAdmin) return;
    if (isJeeTrack(activeClass)) return;
    const lockedClass = normalizeStudentSchoolClass(user.grade, '8');
    if (activeClass !== lockedClass) {
      setActiveClassRaw(lockedClass);
    }
  }, [isAdmin, user.grade, activeClass]);

  // Direct URL /admin route security guard (pathname, ?view=admin, #admin)
  useEffect(() => {
    if (authLoading || typeof window === 'undefined') return;
    const enforceAdminUrlGuard = () => {
      const requestedAdmin = isDirectAdminRoute(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      if (!requestedAdmin) return;
      if (isAdmin) {
        setActiveViewRaw('admin');
      } else {
        setAdminAccessDeniedNotice(
          'Access Denied: Direct access to /admin is restricted to verified NAXORA Administrators.'
        );
        setActiveViewRaw('dashboard');
        if (!isAuthenticated) {
          setGuestPreview(true);
        }
        try {
          const cleanSearch = window.location.search.includes('autostart=1') ? '?autostart=1' : '';
          window.history.replaceState({}, '', `/${cleanSearch}`);
        } catch {}
      }
    };
    enforceAdminUrlGuard();
    window.addEventListener('popstate', enforceAdminUrlGuard);
    return () => window.removeEventListener('popstate', enforceAdminUrlGuard);
  }, [authLoading, isAdmin, isAuthenticated]);

  // Persist guest XP store inventory & spend transactions locally when not signed in
  useEffect(() => {
    if (firebaseUser) return;
    try {
      localStorage.setItem('nexora_guest_inventory', JSON.stringify(userInventory));
    } catch {}
  }, [userInventory, firebaseUser]);

  useEffect(() => {
    if (firebaseUser) return;
    try {
      localStorage.setItem('nexora_guest_xp_transactions', JSON.stringify(xpSpendTransactions));
    } catch {}
  }, [xpSpendTransactions, firebaseUser]);

  const timerIntervalRef = useRef<number | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const showXpToast = (points: number, description: string) => {
    if (points <= 0) return;
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    setRecentXpToast({
      id: `toast_${Date.now()}`,
      points,
      description,
    });
    toastTimeoutRef.current = window.setTimeout(() => {
      setRecentXpToast(null);
      toastTimeoutRef.current = null;
    }, 4000);
  };

  const dismissXpToast = () => {
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    setRecentXpToast(null);
  };

  // Ticking stopwatch interval
  useEffect(() => {
    if (studyTimer.status === 'running') {
      timerIntervalRef.current = window.setInterval(() => {
        setStudyTimer((prev) =>
          prev.status === 'running' ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 } : prev
        );
      }, 1000);
    }
    return () => {
      if (timerIntervalRef.current !== null) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [studyTimer.status]);

  // Synchronize Theme Studio tokens, variables, and light / dark / aurora / amoled classes on <html>
  useEffect(() => {
    applyThemeStudioToDocument(effectiveThemeStudio);
  }, [effectiveThemeStudio]);

  useEffect(() => {
    try {
      localStorage.setItem('nexora_theme', themePreference);
      localStorage.setItem(
        'nexora_dark',
        themePreference === 'dark' ||
          themePreference === 'midnight_aurora' ||
          themePreference === 'ocean' ||
          themePreference === 'aurora'
          ? 'true'
          : 'false'
      );
    } catch {}
  }, [themePreference]);

  useEffect(() => {
    localStorage.setItem('nexora_user', JSON.stringify(user));
  }, [user]);

  useEffect(() => {
    localStorage.setItem('nexora_active_class', activeClass);
  }, [activeClass]);

  useEffect(() => {
    localStorage.setItem('nexora_completed_chapters', JSON.stringify(completedChapterIds));
  }, [completedChapterIds]);

  useEffect(() => {
    localStorage.setItem('nexora_authenticated', isAuthenticated ? 'true' : 'false');
  }, [isAuthenticated]);

  useEffect(() => {
    localStorage.setItem('nexora_study_tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('nexora_study_sessions', JSON.stringify(studySessions));
  }, [studySessions]);

  useEffect(() => {
    localStorage.setItem('nexora_daily_goal', String(dailyStudyGoalMinutes));
  }, [dailyStudyGoalMinutes]);

  useEffect(() => {
    localStorage.setItem('nexora_quiz_attempts', JSON.stringify(quizAttempts));
  }, [quizAttempts]);

  useEffect(() => {
    localStorage.setItem('nexora_notices', JSON.stringify(notices));
  }, [notices]);

  useEffect(() => {
    try {
      localStorage.setItem('nexora_ai_tool_favs', JSON.stringify(favouriteAiToolIds));
    } catch {}
  }, [favouriteAiToolIds]);

  useEffect(() => {
    try {
      localStorage.setItem('nexora_ai_tool_recents', JSON.stringify(recentAiToolIds));
    } catch {}
  }, [recentAiToolIds]);

  // Subscribe to Firestore notices & admin-managed cloud media (images, PDFs, notes) + Leaderboard
  useEffect(() => {
    if (authLoading) return;

    const canSubscribeAuthResources = Boolean(firebaseUser && firestoreReady);

    const unsubNotices =
      isAdmin && canSubscribeAuthResources
        ? subscribeAllNoticesForAdmin((remoteNotices) => {
            if (remoteNotices.length > 0) {
              setNotices(remoteNotices);
            }
          })
        : !firebaseUser || firestoreReady
        ? subscribePublishedNotices((remoteNotices) => {
            if (remoteNotices.length > 0) {
              setNotices(remoteNotices);
            }
          })
        : () => {};

    let unsubImages: () => void = () => {};
    let unsubPdfs: () => void = () => {};
    let unsubNotes: () => void = () => {};
    let unsubLeaderboard: () => void = () => {};
    let unsubXpStore: () => void = () => {};
    let unsubAdminXpStore: () => void = () => {};
    let unsubAdminXpPurchases: () => void = () => {};

    const unsubAiTools =
      !firebaseUser || firestoreReady
        ? subscribeAiTools((tools) => {
            setAiTools(tools);
          })
        : () => {};

    if (!firebaseUser || firestoreReady) {
      unsubLeaderboard = subscribeLeaderboard(setLeaderboardEntries);
      unsubXpStore = subscribePublishedXpStoreItems(setXpStoreItems);
    }

    if (canSubscribeAuthResources) {
      unsubImages = isAdmin
        ? subscribeAllImagesForAdmin(setAdminImages)
        : subscribePublishedImages(setAdminImages);
      unsubPdfs = isAdmin
        ? subscribeAllPdfsForAdmin(setAdminPdfs)
        : subscribePublishedPdfs(setAdminPdfs);
      unsubNotes = isAdmin
        ? subscribeAllNotesForAdmin(setAdminNotes)
        : subscribePublishedNotes(setAdminNotes);
      if (isAdmin) {
        unsubAdminXpStore = subscribeAllXpStoreItemsAdmin((items) => {
          setAdminXpStoreItems(items);
          if (items.length === 0 && !hasAutoSeededStoreRef.current && firebaseUser?.uid) {
            hasAutoSeededStoreRef.current = true;
            void seedInitialXpStoreItems(firebaseUser.uid).catch(() => {});
          }
        });
        unsubAdminXpPurchases = subscribeAllXpPurchasesAdmin(setAdminXpPurchases);
      } else {
        setAdminXpStoreItems([]);
        setAdminXpPurchases([]);
      }
    } else if (!firebaseUser) {
      setAdminImages([]);
      setAdminPdfs([]);
      setAdminNotes([]);
      setAdminXpStoreItems([]);
      setAdminXpPurchases([]);
    }

    return () => {
      unsubNotices();
      unsubAiTools();
      unsubImages();
      unsubPdfs();
      unsubNotes();
      unsubLeaderboard();
      unsubXpStore();
      unsubAdminXpStore();
      unsubAdminXpPurchases();
    };
  }, [firebaseUser, isAdmin, firestoreReady, authLoading]);

  // Subscribe to per-user Flashcard Decks & Coding Studio Projects (Firestore when signed in, localStorage for guest)
  useEffect(() => {
    if (authLoading) return;
    const activeUid = firebaseUser && firestoreReady ? firebaseUser.uid : 'guest';
    const unsubDecks = subscribeUserFlashcardDecks(activeUid, setFlashcardDecks);
    const unsubProjects = subscribeUserCodingProjects(activeUid, setCodingProjects);
    return () => {
      unsubDecks();
      unsubProjects();
    };
  }, [authLoading, firebaseUser, firestoreReady]);

  const refreshBankQuestions = async () => {
    const res = await fetchQuestionsFromFirestore();
    setBankQuestions(res.questions);
  };

  useEffect(() => {
    if (authLoading) return;
    if (firebaseUser && !firestoreReady) return;
    void refreshBankQuestions();
  }, [authLoading, firebaseUser?.uid, firestoreReady]);

  // Core idempotent XP award helper
  const awardXp = async (
    activityType: XpActivityType,
    referenceId: string,
    description: string,
    opts?: {
      subjectId?: SubjectId;
      classLevel?: string;
      correctCount?: number;
      percentage?: number;
      pointsOverride?: number;
    }
  ): Promise<number> => {
    const eventKey = sanitizeEventId(`${activityType}__${referenceId}`);
    const fbUser = auth.currentUser;

    if (fbUser) {
      const result = await awardXpInFirestore({
        uid: fbUser.uid,
        user,
        activityType,
        referenceId,
        description,
        subjectId: opts?.subjectId,
        classLevel: opts?.classLevel || activeClass,
        correctCount: opts?.correctCount,
        percentage: opts?.percentage,
        pointsOverride: opts?.pointsOverride,
      });
      if (result.awarded && result.points > 0) {
        setUser((prev) => ({
          ...prev,
          xp: result.nextTotalXp,
          ...(typeof result.totalCorrectAnswers === 'number'
            ? { totalCorrectAnswers: result.totalCorrectAnswers }
            : {}),
          ...(typeof result.totalActivitiesCompleted === 'number'
            ? { totalActivitiesCompleted: result.totalActivitiesCompleted }
            : {}),
          ...(typeof result.xpAchievedAtMs === 'number'
            ? { xpAchievedAtMs: result.xpAchievedAtMs }
            : {}),
          lastActiveAt: new Date().toISOString(),
          lastActiveAtMs: Date.now(),
        }));
        setXpEarnedEvents((prev) => [
          {
            id: eventKey,
            userId: fbUser.uid,
            activityType,
            points: result.points,
            referenceId,
            description,
            createdAt: new Date().toISOString(),
            createdAtMs: Date.now(),
          },
          ...prev,
        ]);
        showXpToast(result.points, description);
        return result.points;
      }
      return 0;
    }

    // Guest session local deduplication
    let awardedSet: string[] = [];
    try {
      const raw = localStorage.getItem('nexora_guest_xp_events');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) awardedSet = parsed;
      }
    } catch {}

    if (awardedSet.includes(eventKey)) {
      return 0;
    }

    const points =
      typeof opts?.pointsOverride === 'number'
        ? Math.max(1, Math.min(200, Math.round(opts.pointsOverride)))
        : calculateActivityXpPoints(activityType, {
            correctCount: opts?.correctCount,
            percentage: opts?.percentage,
            streakDays: user.streakDays,
          });

    awardedSet.push(eventKey);
    try {
      localStorage.setItem('nexora_guest_xp_events', JSON.stringify(awardedSet.slice(-200)));
    } catch {}

    setUser((prev) => ({
      ...prev,
      xp: prev.xp + points,
    }));
    setXpEarnedEvents((prev) => [
      {
        id: eventKey,
        userId: user.id,
        activityType,
        points,
        referenceId,
        description,
        createdAt: new Date().toISOString(),
        createdAtMs: Date.now(),
      },
      ...prev,
    ]);
    showXpToast(points, description);
    return points;
  };

  const claimGamingReward: AppContextType['claimGamingReward'] = async (
    payload,
    claimNonce,
    achievementId
  ) => {
    const fbUser = auth.currentUser;
    if (fbUser) {
      const res = await claimServerVerifiedGamingReward({
        uid: fbUser.uid,
        user,
        getIdToken: () => fbUser.getIdToken(false).catch(() => null),
        payload,
        claimNonce,
        achievementId,
      });
      if (res.claimed) {
        setUser((prev) => ({
          ...prev,
          xp: res.nextTotalXp,
          coins: res.nextCoins,
          gamingStats: {
            ...(prev.gamingStats || {}),
            racingWins:
              payload.game === 'racing' && payload.rank === 1
                ? (prev.gamingStats?.racingWins || 0) + 1
                : prev.gamingStats?.racingWins || 0,
            carromWins:
              payload.game === 'carrom' && payload.won
                ? (prev.gamingStats?.carromWins || 0) + 1
                : prev.gamingStats?.carromWins || 0,
            runnerBestScore:
              payload.game === 'runner'
                ? Math.max(prev.gamingStats?.runnerBestScore || 0, Math.round(payload.score || 0))
                : prev.gamingStats?.runnerBestScore || 0,
            runnerBestDistance:
              payload.game === 'runner'
                ? Math.max(prev.gamingStats?.runnerBestDistance || 0, Math.round(payload.distanceMeters || 0))
                : prev.gamingStats?.runnerBestDistance || 0,
            footballWins:
              payload.game === 'football' && payload.won
                ? (prev.gamingStats?.footballWins || 0) + 1
                : prev.gamingStats?.footballWins || 0,
            footballGoals:
              payload.game === 'football'
                ? (prev.gamingStats?.footballGoals || 0) + Math.max(0, Math.round(payload.goalsScored || 0))
                : prev.gamingStats?.footballGoals || 0,
            footballMatches:
              payload.game === 'football'
                ? (prev.gamingStats?.footballMatches || 0) + 1
                : prev.gamingStats?.footballMatches || 0,
            footballTournamentsWon:
              payload.game === 'football' && payload.tournamentWon
                ? (prev.gamingStats?.footballTournamentsWon || 0) + 1
                : prev.gamingStats?.footballTournamentsWon || 0,
            unlockedAchievements: Array.from(
              new Set([
                ...(prev.gamingStats?.unlockedAchievements || []),
                ...(achievementId ? [achievementId] : []),
              ])
            ),
          },
        }));
        showXpToast(
          res.xpEarned,
          `${res.description} (+${res.coinsEarned} Coins)`
        );
      }
      return res;
    }

    // Guest preview mode fallback (never writes to Firestore)
    const computed = computeServerSideGameReward(payload);
    setUser((prev) => ({
      ...prev,
      xp: prev.xp + computed.xpEarned,
      coins: Math.max(0, (prev.coins || 0) + computed.coinsEarned),
      gamingStats: {
        ...(prev.gamingStats || {}),
        racingWins:
          payload.game === 'racing' && payload.rank === 1
            ? (prev.gamingStats?.racingWins || 0) + 1
            : prev.gamingStats?.racingWins || 0,
        carromWins:
          payload.game === 'carrom' && payload.won
            ? (prev.gamingStats?.carromWins || 0) + 1
            : prev.gamingStats?.carromWins || 0,
        runnerBestScore:
          payload.game === 'runner'
            ? Math.max(prev.gamingStats?.runnerBestScore || 0, Math.round(payload.score || 0))
            : prev.gamingStats?.runnerBestScore || 0,
        runnerBestDistance:
          payload.game === 'runner'
            ? Math.max(prev.gamingStats?.runnerBestDistance || 0, Math.round(payload.distanceMeters || 0))
            : prev.gamingStats?.runnerBestDistance || 0,
        footballWins:
          payload.game === 'football' && payload.won
            ? (prev.gamingStats?.footballWins || 0) + 1
            : prev.gamingStats?.footballWins || 0,
        footballGoals:
          payload.game === 'football'
            ? (prev.gamingStats?.footballGoals || 0) + Math.max(0, Math.round(payload.goalsScored || 0))
            : prev.gamingStats?.footballGoals || 0,
        footballMatches:
          payload.game === 'football'
            ? (prev.gamingStats?.footballMatches || 0) + 1
            : prev.gamingStats?.footballMatches || 0,
        footballTournamentsWon:
          payload.game === 'football' && payload.tournamentWon
            ? (prev.gamingStats?.footballTournamentsWon || 0) + 1
            : prev.gamingStats?.footballTournamentsWon || 0,
        unlockedAchievements: Array.from(
          new Set([
            ...(prev.gamingStats?.unlockedAchievements || []),
            ...(achievementId ? [achievementId] : []),
          ])
        ),
      },
    }));
    showXpToast(
      computed.xpEarned,
      `${computed.description} (+${computed.coinsEarned} Coins)`
    );
    return {
      claimed: true,
      xpEarned: computed.xpEarned,
      coinsEarned: computed.coinsEarned,
      description: computed.description,
    };
  };

  const markChapterCompleted = async (
    chapterId: string,
    subjectId: SubjectId,
    chapterTitle: string
  ) => {
    if (completedChapterIds.includes(chapterId)) return;
    setCompletedChapterIds((prev) => (prev.includes(chapterId) ? prev : [...prev, chapterId]));
    setUser((prev) => ({
      ...prev,
      completedChapters: (prev.completedChapters || 0) + 1,
    }));
    await awardXp('chapter_completed', `chapter_${chapterId}`, `Completed chapter: ${chapterTitle}`, {
      subjectId,
      classLevel: activeClass,
    });
  };

  const submitChapterQuizCompletion: AppContextType['submitChapterQuizCompletion'] = async ({
    chapterId,
    subjectId,
    chapterTitle,
    classLevel,
    questions,
    answers,
  }) => {
    const alreadyCompleted = completedChapterIds.includes(chapterId);
    let evaluation: ChapterQuizEvaluationResult = evaluateChapterQuizSubmission(questions, answers, 60);

    try {
      const resp = await fetch('/api/xp/validate-chapter-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapterId, questions, answers, passThresholdPct: 60 }),
      });
      if (resp.ok) {
        const serverEval = await resp.json();
        if (serverEval?.valid) {
          evaluation = {
            totalCount: Number(serverEval.totalCount ?? evaluation.totalCount),
            correctCount: Number(serverEval.correctCount ?? evaluation.correctCount),
            percentage: Number(serverEval.percentage ?? evaluation.percentage),
            passed: Boolean(serverEval.passed),
            passThresholdPct: Number(serverEval.passThresholdPct ?? evaluation.passThresholdPct),
            earnedXp: Number(serverEval.earnedXp ?? evaluation.earnedXp),
          };
        }
      }
    } catch {
      // Offline / network fallback uses deterministic local evaluator
    }

    if (!evaluation.passed) {
      return { ...evaluation, awardedXp: 0, alreadyCompleted };
    }

    const awardedPoints = alreadyCompleted
      ? 0
      : await awardXp(
          'chapter_test_completed',
          `chapter_${chapterId}`,
          `Passed chapter quiz: ${chapterTitle} (${evaluation.percentage}%)`,
          {
            subjectId,
            classLevel: classLevel || activeClass,
            correctCount: evaluation.correctCount,
            percentage: evaluation.percentage,
          }
        );

    setCompletedChapterIds((prev) => (prev.includes(chapterId) ? prev : [...prev, chapterId]));
    if (!alreadyCompleted) {
      setUser((prev) => ({
        ...prev,
        completedChapters: (prev.completedChapters || 0) + 1,
      }));
    }

    return {
      ...evaluation,
      awardedXp: awardedPoints,
      alreadyCompleted,
    };
  };

  const recordMathPracticeXp = async (
    referenceId: string,
    description: string,
    subjectId: SubjectId = 'mathematics'
  ) => {
    await awardXp('math_practice', referenceId, description, {
      subjectId,
      classLevel: activeClass,
    });
  };

  const signInSyncPromiseRef = React.useRef<Promise<void> | null>(null);

  // Firebase Auth State Observer + Real-Time Chat Rooms + Directory + Chess + Notifications + Leaderboard Sync
  useEffect(() => {
    let unsubChatRooms: (() => void) | null = null;
    let unsubDirectory: (() => void) | null = null;
    let unsubNotifs: (() => void) | null = null;
    let unsubChessInvites: (() => void) | null = null;
    let unsubRacingInvites: (() => void) | null = null;
    let unsubCarromInvites: (() => void) | null = null;
    let unsubFootballInvites: (() => void) | null = null;
    let unsubInventory: (() => void) | null = null;
    let unsubXpTxs: (() => void) | null = null;

    const cleanupSocialSubs = () => {
      if (unsubChatRooms) {
        unsubChatRooms();
        unsubChatRooms = null;
      }
      if (unsubDirectory) {
        unsubDirectory();
        unsubDirectory = null;
      }
      if (unsubNotifs) {
        unsubNotifs();
        unsubNotifs = null;
      }
      if (unsubChessInvites) {
        unsubChessInvites();
        unsubChessInvites = null;
      }
      if (unsubRacingInvites) {
        unsubRacingInvites();
        unsubRacingInvites = null;
      }
      if (unsubCarromInvites) {
        unsubCarromInvites();
        unsubCarromInvites = null;
      }
      if (unsubFootballInvites) {
        unsubFootballInvites();
        unsubFootballInvites = null;
      }
      if (unsubInventory) {
        unsubInventory();
        unsubInventory = null;
      }
      if (unsubXpTxs) {
        unsubXpTxs();
        unsubXpTxs = null;
      }
    };

    let retryOnlineHandler: (() => void) | null = null;
    let retryTimerId: number | null = null;
    let isDisposed = false;

    const clearTokenRetry = () => {
      if (retryOnlineHandler) {
        window.removeEventListener('online', retryOnlineHandler);
        retryOnlineHandler = null;
      }
      if (retryTimerId !== null) {
        window.clearTimeout(retryTimerId);
        retryTimerId = null;
      }
    };

    const acquireTokenWithRetries = async (fbUser: FirebaseUser): Promise<boolean> => {
      const delays = [0, 1200, 3000];
      for (let i = 0; i < delays.length; i++) {
        if (isDisposed) return false;
        if (delays[i] > 0) {
          await new Promise((r) => setTimeout(r, delays[i]));
        }
        try {
          await fbUser.getIdToken(false);
          return true;
        } catch (tokenErr: any) {
          if (i === delays.length - 1) {
            console.warn(
              'Firebase auth token retry exhausted, scheduling background recovery:',
              tokenErr?.code || tokenErr?.message
            );
          }
        }
      }
      return false;
    };

    const hydrateAuthenticatedUser = async (fbUser: FirebaseUser) => {
      if (isDisposed) return;
      if (signInSyncPromiseRef.current) {
        try {
          await signInSyncPromiseRef.current;
        } catch {}
        if (isDisposed) return;
      }
      cleanupSocialSubs();
      setFirestoreReady(true);

      const adminVerify = await verifyAdminSessionWithBackend(fbUser);
      if (isDisposed) return;
      setServerAdminVerified(adminVerify.isAdmin && adminVerify.isSuperAdmin);
      const resolvedRole = adminVerify.isAdmin ? 'admin' : 'student';

      let loadedProfile: UserProfile | null = null;
      try {
        const userDocRef = doc(db, 'users', fbUser.uid);
        const snap = await getDoc(userDocRef);
        if (snap.exists()) {
          const data = snap.data();
          const resolvedName = data.name || fbUser.displayName || 'Student';
          const resolvedUsername = data.username || buildUsername(resolvedName, fbUser.uid);
          const resolvedInviteCode = data.inviteCode || buildInviteCode(fbUser.uid);
          const resolvedGrade = data.grade || '8';
          const resolvedThemePreference: ThemePreference | undefined =
            data.themePreference === 'midnight_aurora' ||
            data.themePreference === 'ocean' ||
            data.themePreference === 'aurora' ||
            data.themePreference === 'dark' ||
            data.themePreference === 'light'
              ? normalizeThemePreference(data.themePreference)
              : undefined;
          const resolvedThemeStudio: ThemeStudioConfig = data.themeStudio
            ? sanitizeThemeStudioConfig(data.themeStudio)
            : readCachedThemeStudio(fbUser.uid) ||
              deriveThemeStudioFromPreference(resolvedThemePreference);

          loadedProfile = {
            id: fbUser.uid,
            uid: fbUser.uid,
            name: resolvedName,
            username: resolvedUsername,
            inviteCode: resolvedInviteCode,
            email: data.email || fbUser.email || '',
            avatar:
              data.photoURL ||
              fbUser.photoURL ||
              DEFAULT_NEXORA_AVATAR,
            photoURL: data.photoURL || fbUser.photoURL || '',
            role: resolvedRole,
            grade: resolvedGrade,
            curriculum: 'ICSE',
            targetExam: normalizeUserTargetExam(data.targetExam, resolvedGrade),
            registrationCompleted:
              resolvedRole === 'admin' || data.registrationCompleted !== false,
            xp: typeof data.xp === 'number' ? data.xp : 150,
            lifetimeXp: typeof data.lifetimeXp === 'number' ? data.lifetimeXp : undefined,
            lastPurchaseId: typeof data.lastPurchaseId === 'string' ? data.lastPurchaseId : undefined,
            equippedRewards:
              data.equippedRewards && typeof data.equippedRewards === 'object'
                ? data.equippedRewards
                : undefined,
            accountStatus: (() => {
              const rawStatus =
                data.accountStatus === 'suspended'
                  ? 'suspended'
                  : data.accountStatus === 'removed'
                  ? 'removed'
                  : 'active';
              if (
                rawStatus === 'suspended' &&
                isSuspensionExpired(rawStatus, data.suspendedUntilMs)
              ) {
                return 'active';
              }
              return rawStatus;
            })(),
            suspensionReason:
              typeof data.suspensionReason === 'string' ? data.suspensionReason : undefined,
            suspendedUntilMs:
              typeof data.suspendedUntilMs === 'number' ? data.suspendedUntilMs : null,
            suspendedAt: data.suspendedAt ? String(data.suspendedAt) : undefined,
            removedAt: data.removedAt ? String(data.removedAt) : undefined,
            removedAtMs: typeof data.removedAtMs === 'number' ? data.removedAtMs : undefined,
            restoredAt: data.restoredAt ? String(data.restoredAt) : undefined,
            streakDays: typeof data.streakDays === 'number' ? data.streakDays : 1,
            completedChapters:
              typeof data.completedChapters === 'number' ? data.completedChapters : 0,
            quizzesTaken: typeof data.quizzesTaken === 'number' ? data.quizzesTaken : 0,
            totalCorrectAnswers:
              typeof data.totalCorrectAnswers === 'number' ? data.totalCorrectAnswers : 0,
            totalActivitiesCompleted:
              typeof data.totalActivitiesCompleted === 'number' ? data.totalActivitiesCompleted : 0,
            xpAchievedAtMs:
              typeof data.xpAchievedAtMs === 'number' ? data.xpAchievedAtMs : undefined,
            accuracy: typeof data.accuracy === 'number' ? data.accuracy : 0,
            dailyStudyGoalMinutes:
              typeof data.dailyStudyGoalMinutes === 'number' ? data.dailyStudyGoalMinutes : 120,
            themePreference: deriveThemePreferenceFromStudio(resolvedThemeStudio),
            themeStudio: resolvedThemeStudio,
            coins: typeof data.coins === 'number' ? Math.max(0, Math.round(data.coins)) : 0,
            gamingStats:
              data.gamingStats && typeof data.gamingStats === 'object' ? data.gamingStats : undefined,
            createdAt: data.createdAt ? String(data.createdAt) : undefined,
            lastLoginAt: data.lastLoginAt ? String(data.lastLoginAt) : undefined,
            lastActiveAt: data.lastActiveAt ? String(data.lastActiveAt) : undefined,
            lastActiveAtMs:
              typeof data.lastActiveAtMs === 'number' ? data.lastActiveAtMs : undefined,
          };

          const shouldAutoRestore =
            data.accountStatus === 'suspended' &&
            isSuspensionExpired(data.accountStatus, data.suspendedUntilMs);

          if (
            shouldAutoRestore ||
            !data.username ||
            !data.inviteCode ||
            data.curriculum !== 'ICSE' ||
            (resolvedRole === 'admin' && data.role !== 'admin')
          ) {
            updateDoc(userDocRef, {
              username: resolvedUsername,
              inviteCode: resolvedInviteCode,
              curriculum: 'ICSE',
              ...(shouldAutoRestore
                ? {
                    accountStatus: 'active',
                    suspensionReason: '',
                    suspendedUntilMs: null,
                    restoredAt: new Date().toISOString(),
                  }
                : {}),
              ...(resolvedRole === 'admin' ? { role: 'admin', registrationCompleted: true } : {}),
            }).catch(() => {});
          }

          setNeedsRegistration(resolvedRole !== 'admin' && data.registrationCompleted === false);
          setUser(loadedProfile);
          if (resolvedGrade) setActiveClass(resolvedGrade === '11' || resolvedGrade === '12' ? 'jee_prep' : resolvedGrade);
          setActiveCurriculumState('ICSE');
          if (typeof data.dailyStudyGoalMinutes === 'number') {
            setDailyStudyGoalMinutes(data.dailyStudyGoalMinutes);
          }
          setPreviewThemeStudio(null);
          setThemeStudioRaw(resolvedThemeStudio);
          writeCachedThemeStudio(fbUser.uid, resolvedThemeStudio);
          setThemePreferenceRaw(deriveThemePreferenceFromStudio(resolvedThemeStudio));
        } else {
          // Brand-new account or profile missing theme doc: isolate from any prior local user
          const cleanStudio = readCachedThemeStudio(fbUser.uid) || DEFAULT_THEME_STUDIO;
          setPreviewThemeStudio(null);
          setThemeStudioRaw(cleanStudio);
          setThemePreferenceRaw(deriveThemePreferenceFromStudio(cleanStudio));
        }
      } catch (err) {
        console.warn('Error retrieving user document from Firestore:', err);
      }

      if (isDisposed) return;

      if (!loadedProfile && resolvedRole === 'admin') {
        loadedProfile = {
          ...DEFAULT_USER,
          id: fbUser.uid,
          uid: fbUser.uid,
          name: fbUser.displayName || 'Super Admin',
          email: fbUser.email || '',
          avatar: fbUser.photoURL || DEFAULT_USER.avatar,
          photoURL: fbUser.photoURL || '',
          role: 'admin',
          registrationCompleted: true,
          xp: 150,
        };
        setNeedsRegistration(false);
        setUser(loadedProfile);
      } else if (!loadedProfile && resolvedRole !== 'admin') {
        setNeedsRegistration(true);
      }

      const effectiveProfile = loadedProfile || {
        ...DEFAULT_USER,
        id: fbUser.uid,
        uid: fbUser.uid,
        name: fbUser.displayName || 'NEXORA Scholar',
        email: fbUser.email || '',
        avatar: fbUser.photoURL || DEFAULT_USER.avatar,
        photoURL: fbUser.photoURL || '',
        role: resolvedRole,
      };

      const resolvedName = effectiveProfile.name;
      const resolvedUsername =
        effectiveProfile.username || buildUsername(resolvedName, fbUser.uid);
      const resolvedInviteCode =
        effectiveProfile.inviteCode || buildInviteCode(fbUser.uid);

      syncUserDirectoryPresence(
        {
          uid: fbUser.uid,
          name: resolvedName,
          username: resolvedUsername,
          inviteCode: resolvedInviteCode,
          photoURL: effectiveProfile.avatar || '',
          avatarKey: effectiveProfile.equippedRewards?.avatarKey,
          grade: effectiveProfile.grade || activeClass,
        },
        true
      );

      syncUserToLeaderboard(effectiveProfile, fbUser.uid);

      // Award daily streak check-in XP idempotently once per calendar day
      awardXpInFirestore({
        uid: fbUser.uid,
        user: effectiveProfile,
        activityType: 'daily_streak',
        referenceId: getDayKey(new Date()),
        description: 'Daily learning streak check-in',
        classLevel: effectiveProfile.grade,
      }).then((res) => {
        if (res.awarded && !isDisposed) {
          setUser((prev) => ({ ...prev, xp: res.nextTotalXp }));
        }
      });

      unsubDirectory = subscribeUserDirectory(fbUser.uid, setDirectoryUsers);

      unsubChatRooms = subscribeMyChatRooms(fbUser.uid, (rooms) => {
        setChatRooms(rooms);
        const totalUnread = rooms.reduce(
          (acc, rm) => acc + Math.max(0, rm.unreadCounts?.[fbUser.uid] || 0),
          0
        );
        setUnreadChatCount(totalUnread);
      });

      unsubNotifs = subscribeUserNotifications(fbUser.uid, setRemoteNotifications);

      unsubChessInvites = subscribeIncomingChessInvites(fbUser.uid, setPendingChessInvites);
      unsubRacingInvites = subscribeIncomingRacingInvites(fbUser.uid, setPendingRacingInvites);
      unsubCarromInvites = subscribeIncomingCarromInvites(fbUser.uid, setPendingCarromInvites);
      unsubFootballInvites = subscribeIncomingFootballInvites(fbUser.uid, setPendingFootballInvites);
      unsubInventory = subscribeUserInventory(fbUser.uid, setUserInventory);
      unsubXpTxs = subscribeUserXpTransactions(fbUser.uid, setXpSpendTransactions);

      Promise.all([
        fetchUserStudySessions(fbUser.uid),
        fetchUserStudyTasks(fbUser.uid),
        fetchUserQuizAttempts(fbUser.uid),
        fetchUserXpEvents(fbUser.uid),
      ]).then(([remoteSessions, remoteTasks, remoteAttempts, remoteXpEvents]) => {
        if (isDisposed) return;
        if (remoteSessions.length > 0) setStudySessions(remoteSessions);
        if (remoteTasks.length > 0) setTasks(remoteTasks);
        if (remoteAttempts.length > 0) setQuizAttempts(remoteAttempts);
        setXpEarnedEvents(remoteXpEvents);
        const derivedChapters = remoteXpEvents
          .filter(
            (ev) =>
              (ev.activityType === 'chapter_completed' || ev.activityType === 'chapter_test_completed') &&
              typeof ev.referenceId === 'string' &&
              ev.referenceId.startsWith('chapter_')
          )
          .map((ev) => ev.referenceId.slice('chapter_'.length));
        if (derivedChapters.length > 0) {
          setCompletedChapterIds((prev) => Array.from(new Set([...prev, ...derivedChapters])));
        }
      });
    };

    const scheduleTokenRecovery = (fbUser: FirebaseUser) => {
      clearTokenRetry();
      void disableNetwork(db).catch(() => {});
      const attemptRecover = async () => {
        if (isDisposed || !auth.currentUser || auth.currentUser.uid !== fbUser.uid) {
          clearTokenRetry();
          return;
        }
        try {
          await fbUser.getIdToken(false);
          clearTokenRetry();
          await enableNetwork(db).catch(() => {});
          await hydrateAuthenticatedUser(fbUser);
        } catch {
          if (!isDisposed) {
            retryTimerId = window.setTimeout(() => {
              void attemptRecover();
            }, 5000);
          }
        }
      };

      retryOnlineHandler = () => {
        void attemptRecover();
      };
      window.addEventListener('online', retryOnlineHandler);
      retryTimerId = window.setTimeout(() => {
        void attemptRecover();
      }, 5000);
    };

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      cleanupSocialSubs();
      clearTokenRetry();
      if (isDisposed) return;

      setFirebaseUser(fbUser);
      syncWorkspaceTokenWithFirebaseUser(fbUser?.uid || null);

      if (fbUser) {
        setIsAuthenticated(true);
        setUser((prev) => ({
          ...prev,
          id: fbUser.uid,
          uid: fbUser.uid,
          name: fbUser.displayName || prev.name || 'Student',
          email: fbUser.email || prev.email,
          avatar: fbUser.photoURL || prev.avatar,
          photoURL: fbUser.photoURL || prev.photoURL || '',
        }));

        const tokenOk = await acquireTokenWithRetries(fbUser);
        if (isDisposed) return;

        if (tokenOk) {
          await enableNetwork(db).catch(() => {});
          await hydrateAuthenticatedUser(fbUser);
        } else {
          scheduleTokenRecovery(fbUser);
        }
      } else {
        setIsAuthenticated(false);
        setNeedsRegistration(false);
        setFirestoreReady(false);
        setServerAdminVerified(false);
        if (typeof navigator === 'undefined' || navigator.onLine !== false) {
          void enableNetwork(db).catch(() => {});
        }
        setUnreadChatCount(0);
        setDirectoryUsers([]);
        setPendingChessInvites([]);
        setPendingRacingInvites([]);
        setPendingCarromInvites([]);
        setChatRooms([]);
        setSelectedChatRoomId(null);
        setRemoteNotifications([]);
        setAdminImages([]);
        setAdminPdfs([]);
        setAdminNotes([]);
        // Revert to isolated guest theme so signed-out user's custom theme never leaks
        const guestTheme = readCachedThemeStudio(null) || DEFAULT_THEME_STUDIO;
        setPreviewThemeStudio(null);
        setThemeStudioRaw(guestTheme);
        setThemePreferenceRaw(deriveThemePreferenceFromStudio(guestTheme));
      }

      if (!isDisposed) {
        setAuthLoading(false);
      }
    });

    return () => {
      isDisposed = true;
      unsubscribe();
      cleanupSocialSubs();
      clearTokenRetry();
    };
  }, []);

  const saveThemeStudio = async (
    nextConfig: ThemeStudioConfig
  ): Promise<{ persistedToFirestore: boolean; error?: string }> => {
    const safeConfig = sanitizeThemeStudioConfig({
      ...nextConfig,
      updatedAtMs: Date.now(),
    });
    const nextPref = deriveThemePreferenceFromStudio(safeConfig);
    const activeUid = firebaseUser?.uid || auth.currentUser?.uid || null;

    setPreviewThemeStudio(null);
    setThemeStudioRaw(safeConfig);
    setThemePreferenceRaw(nextPref);
    applyThemeStudioToDocument(safeConfig);
    writeCachedThemeStudio(activeUid, safeConfig);

    setUser((prev) => ({
      ...prev,
      themePreference: nextPref,
      themeStudio: safeConfig,
    }));

    if (!activeUid) {
      return { persistedToFirestore: false };
    }

    try {
      await updateUserThemeStudioInFirestore(activeUid, safeConfig, nextPref);
      return { persistedToFirestore: true };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to save Theme Studio profile to Cloud Firestore.';
      console.warn('Firestore themeStudio update failed:', err);
      return { persistedToFirestore: false, error: message };
    }
  };

  const resetThemeStudio = async (): Promise<{
    persistedToFirestore: boolean;
    error?: string;
  }> => {
    return saveThemeStudio({
      ...DEFAULT_THEME_STUDIO,
      updatedAtMs: Date.now(),
    });
  };

  const saveThemePreference = async (
    theme: ThemePreference
  ): Promise<{ persistedToFirestore: boolean; error?: string }> => {
    const normalized = normalizeThemePreference(theme);
    const isMidnightAurora = normalized === 'midnight_aurora' || normalized === 'aurora';
    const isOcean = normalized === 'ocean';
    const syncedStudio: ThemeStudioConfig = sanitizeThemeStudioConfig({
      ...themeStudio,
      contrastMode: normalized === 'light' ? 'light' : 'dark',
      backgroundStyle: isMidnightAurora
        ? 'aurora_mesh'
        : isOcean
        ? 'gradient'
        : themeStudio.backgroundStyle === 'aurora_mesh' || themeStudio.backgroundStyle === 'amoled_pure'
        ? 'solid'
        : themeStudio.backgroundStyle,
      cardStyle: isMidnightAurora || isOcean ? 'glass' : themeStudio.cardStyle,
      accentColor: isMidnightAurora
        ? 'purple'
        : isOcean
        ? 'sky'
        : themeStudio.accentColor,
      presetId: isMidnightAurora
        ? 'midnight_aurora'
        : isOcean
        ? 'ocean_blue'
        : themeStudio.presetId === 'midnight_aurora' || themeStudio.presetId === 'ocean_blue'
        ? 'default'
        : themeStudio.presetId,
      updatedAtMs: Date.now(),
    });
    const activeUid = firebaseUser?.uid || auth.currentUser?.uid || null;

    setPreviewThemeStudio(null);
    setThemePreferenceRaw(normalized);
    setThemeStudioRaw(syncedStudio);
    applyThemeStudioToDocument(syncedStudio);
    writeCachedThemeStudio(activeUid, syncedStudio);

    try {
      localStorage.setItem('nexora_theme', normalized);
      localStorage.setItem(
        'nexora_dark',
        normalized === 'dark' || isMidnightAurora || isOcean ? 'true' : 'false'
      );
    } catch {}
    setUser((prev) => ({
      ...prev,
      themePreference: normalized,
      themeStudio: syncedStudio,
    }));

    if (!activeUid) {
      return { persistedToFirestore: false };
    }

    try {
      await updateUserThemeStudioInFirestore(activeUid, syncedStudio, normalized);
      return { persistedToFirestore: true };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to save theme preference to Cloud Firestore.';
      console.warn('Firestore themePreference update failed:', err);
      return { persistedToFirestore: false, error: message };
    }
  };

  const setDarkMode = (dark: boolean) => {
    void saveThemePreference(dark ? 'dark' : 'light');
  };

  const toggleDarkMode = () => {
    const next: ThemePreference =
      themePreference === 'light'
        ? 'dark'
        : themePreference === 'dark'
        ? 'midnight_aurora'
        : themePreference === 'midnight_aurora' || themePreference === 'aurora'
        ? 'ocean'
        : 'light';
    void saveThemePreference(next);
  };

  const syncAuthenticatedProfileAfterSignIn = async (
    fbUser: FirebaseUser,
    preferredGrade?: string,
    options?: {
      forceRegistrationGate?: boolean;
      explicitName?: string;
    }
  ): Promise<void> => {
    try {
      await fbUser.getIdToken(false);
    } catch {}
    setFirestoreReady(true);

    const adminVerify = await verifyAdminSessionWithBackend(fbUser);
    setServerAdminVerified(adminVerify.isAdmin && adminVerify.isSuperAdmin);
    const resolvedRole = adminVerify.isAdmin ? 'admin' : 'student';

    const userDocRef = doc(db, 'users', fbUser.uid);
    let userSnap;
    try {
      userSnap = await getDoc(userDocRef);
    } catch (err) {
      console.warn('Initial getDoc caught notice:', err);
    }

    let isNewRegistrationRequired = false;
    let profileData: UserProfile;

    if (userSnap && userSnap.exists()) {
      const data = userSnap.data();
      const resolvedName =
        data.name || options?.explicitName || fbUser.displayName || 'Student';
      const resolvedUsername = data.username || buildUsername(resolvedName, fbUser.uid);
      const resolvedInviteCode = data.inviteCode || buildInviteCode(fbUser.uid);
      const resolvedGrade = data.grade || preferredGrade || activeClass || '8';
      const resolvedThemePreference: ThemePreference | undefined =
        data.themePreference === 'midnight_aurora' ||
        data.themePreference === 'ocean' ||
        data.themePreference === 'aurora' ||
        data.themePreference === 'dark' ||
        data.themePreference === 'light'
          ? normalizeThemePreference(data.themePreference)
          : undefined;
      const resolvedThemeStudio: ThemeStudioConfig = data.themeStudio
        ? sanitizeThemeStudioConfig(data.themeStudio)
        : readCachedThemeStudio(fbUser.uid) ||
          deriveThemeStudioFromPreference(resolvedThemePreference);
      isNewRegistrationRequired =
        resolvedRole !== 'admin' && data.registrationCompleted === false;

      profileData = {
        id: fbUser.uid,
        uid: fbUser.uid,
        name: resolvedName,
        username: resolvedUsername,
        inviteCode: resolvedInviteCode,
        email: data.email || fbUser.email || '',
        avatar: data.photoURL || fbUser.photoURL || DEFAULT_NEXORA_AVATAR,
        photoURL: data.photoURL || fbUser.photoURL || '',
        role: resolvedRole,
        grade: resolvedGrade,
        curriculum: 'ICSE',
        targetExam: normalizeUserTargetExam(data.targetExam, resolvedGrade),
        registrationCompleted: !isNewRegistrationRequired,
        xp: typeof data.xp === 'number' ? data.xp : 150,
        lifetimeXp: typeof data.lifetimeXp === 'number' ? data.lifetimeXp : undefined,
        lastPurchaseId: typeof data.lastPurchaseId === 'string' ? data.lastPurchaseId : undefined,
        equippedRewards:
          data.equippedRewards && typeof data.equippedRewards === 'object'
            ? data.equippedRewards
            : undefined,
        accountStatus: (() => {
          const rawStatus =
            data.accountStatus === 'suspended'
              ? 'suspended'
              : data.accountStatus === 'removed'
              ? 'removed'
              : 'active';
          if (
            rawStatus === 'suspended' &&
            isSuspensionExpired(rawStatus, data.suspendedUntilMs)
          ) {
            return 'active';
          }
          return rawStatus;
        })(),
        suspensionReason:
          typeof data.suspensionReason === 'string' ? data.suspensionReason : undefined,
        suspendedUntilMs:
          typeof data.suspendedUntilMs === 'number' ? data.suspendedUntilMs : null,
        suspendedAt: data.suspendedAt ? String(data.suspendedAt) : undefined,
        removedAt: data.removedAt ? String(data.removedAt) : undefined,
        removedAtMs: typeof data.removedAtMs === 'number' ? data.removedAtMs : undefined,
        restoredAt: data.restoredAt ? String(data.restoredAt) : undefined,
        streakDays: typeof data.streakDays === 'number' ? data.streakDays : 1,
        completedChapters:
          typeof data.completedChapters === 'number' ? data.completedChapters : 0,
        quizzesTaken: typeof data.quizzesTaken === 'number' ? data.quizzesTaken : 0,
        totalCorrectAnswers:
          typeof data.totalCorrectAnswers === 'number' ? data.totalCorrectAnswers : 0,
        totalActivitiesCompleted:
          typeof data.totalActivitiesCompleted === 'number' ? data.totalActivitiesCompleted : 0,
        xpAchievedAtMs:
          typeof data.xpAchievedAtMs === 'number' ? data.xpAchievedAtMs : undefined,
        accuracy: typeof data.accuracy === 'number' ? data.accuracy : 0,
        dailyStudyGoalMinutes:
          typeof data.dailyStudyGoalMinutes === 'number' ? data.dailyStudyGoalMinutes : 120,
        themePreference: deriveThemePreferenceFromStudio(resolvedThemeStudio),
        themeStudio: resolvedThemeStudio,
        coins: typeof data.coins === 'number' ? Math.max(0, Math.round(data.coins)) : 0,
        gamingStats:
          data.gamingStats && typeof data.gamingStats === 'object' ? data.gamingStats : undefined,
        createdAt: data.createdAt ? String(data.createdAt) : undefined,
        lastLoginAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
        lastActiveAtMs: Date.now(),
      };

      setPreviewThemeStudio(null);
      setThemeStudioRaw(resolvedThemeStudio);
      writeCachedThemeStudio(fbUser.uid, resolvedThemeStudio);
      setThemePreferenceRaw(deriveThemePreferenceFromStudio(resolvedThemeStudio));

      const shouldAutoRestore =
        data.accountStatus === 'suspended' &&
        isSuspensionExpired(data.accountStatus, data.suspendedUntilMs);

      try {
        await updateDoc(userDocRef, {
          lastLoginAt: serverTimestamp(),
          username: resolvedUsername,
          inviteCode: resolvedInviteCode,
          curriculum: 'ICSE',
          ...(shouldAutoRestore
            ? {
                accountStatus: 'active',
                suspensionReason: '',
                suspendedUntilMs: null,
                restoredAt: new Date().toISOString(),
              }
            : {}),
          ...(resolvedRole === 'admin' ? { role: 'admin', registrationCompleted: true } : {}),
        });
      } catch (e) {
        console.warn('Update login timestamp skipped:', e);
      }
    } else {
      const gradeToSet = preferredGrade || activeClass || '8';
      const targetExamToSet = recommendTargetExamForGrade(gradeToSet);
      const resolvedName =
        (options?.explicitName || fbUser.displayName || 'NEXORA Scholar').trim().slice(0, 100) ||
        'NEXORA Scholar';
      const resolvedUsername = buildUsername(resolvedName, fbUser.uid);
      const resolvedInviteCode = buildInviteCode(fbUser.uid);
      // Brand-new users always start cleanly with DEFAULT_THEME_STUDIO (no cross-account bleed)
      const initialThemeStudio: ThemeStudioConfig = {
        ...DEFAULT_THEME_STUDIO,
        updatedAtMs: Date.now(),
      };
      const initialThemePreference: ThemePreference =
        deriveThemePreferenceFromStudio(initialThemeStudio);
      const regCompleted = resolvedRole === 'admin' && !options?.forceRegistrationGate;
      isNewRegistrationRequired = !regCompleted;

      setPreviewThemeStudio(null);
      setThemeStudioRaw(initialThemeStudio);
      writeCachedThemeStudio(fbUser.uid, initialThemeStudio);
      setThemePreferenceRaw(initialThemePreference);

      profileData = {
        id: fbUser.uid,
        uid: fbUser.uid,
        name: resolvedName,
        username: resolvedUsername,
        inviteCode: resolvedInviteCode,
        email: fbUser.email || '',
        avatar: fbUser.photoURL || DEFAULT_NEXORA_AVATAR,
        photoURL: fbUser.photoURL || DEFAULT_NEXORA_AVATAR,
        role: resolvedRole,
        grade: gradeToSet,
        curriculum: 'ICSE',
        targetExam: targetExamToSet,
        registrationCompleted: regCompleted,
        xp: 150,
        streakDays: 1,
        completedChapters: 0,
        quizzesTaken: 0,
        totalCorrectAnswers: 0,
        totalActivitiesCompleted: 0,
        xpAchievedAtMs: Date.now(),
        accuracy: 0,
        dailyStudyGoalMinutes: 120,
        themePreference: initialThemePreference,
        themeStudio: initialThemeStudio,
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
        lastActiveAtMs: Date.now(),
      };

      try {
        await setDoc(userDocRef, {
          uid: fbUser.uid,
          name: profileData.name,
          username: resolvedUsername,
          inviteCode: resolvedInviteCode,
          email: profileData.email,
          photoURL: profileData.avatar,
          role: resolvedRole,
          grade: profileData.grade,
          curriculum: 'ICSE',
          targetExam: profileData.targetExam,
          registrationCompleted: regCompleted,
          xp: 150,
          streakDays: 1,
          completedChapters: 0,
          quizzesTaken: 0,
          totalCorrectAnswers: 0,
          totalActivitiesCompleted: 0,
          xpAchievedAtMs: Date.now(),
          accuracy: 0,
          dailyStudyGoalMinutes: 120,
          themePreference: initialThemePreference,
          themeStudio: initialThemeStudio,
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
          lastActiveAt: new Date().toISOString(),
          lastActiveAtMs: Date.now(),
        });
      } catch (err) {
        console.error('Failed to create user record in Firestore:', err);
      }
    }

    await syncUserDirectoryPresence(
      {
        uid: fbUser.uid,
        name: profileData.name,
        username: profileData.username,
        inviteCode: profileData.inviteCode,
        photoURL: profileData.avatar,
        avatarKey: profileData.equippedRewards?.avatarKey,
        grade: profileData.grade,
      },
      true
    );
    await syncUserToLeaderboard(profileData, fbUser.uid);

    setNeedsRegistration(isNewRegistrationRequired);
    setUser(profileData);
    setActiveClass(
      profileData.grade === '11' || profileData.grade === '12' ? 'jee_prep' : profileData.grade
    );
    setActiveCurriculumState('ICSE');
    if (profileData.dailyStudyGoalMinutes) {
      setDailyStudyGoalMinutes(profileData.dailyStudyGoalMinutes);
    }
    setIsAuthenticated(true);
    setGuestPreview(false);
    setIsAuthModalOpen(false);
    setActiveView('dashboard');
  };

  // Handle Google redirect completion when returning from native Android / mobile fallback redirect
  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then(async (result) => {
        if (!active || !result?.user) return;
        await syncAuthenticatedProfileAfterSignIn(result.user);
      })
      .catch((err) => {
        if (!active) return;
        const msg = mapFirebaseAuthErrorMessage(err);
        if (msg) setAuthError(msg);
      });
    return () => {
      active = false;
    };
  }, []);

  // Google Sign-In and Automatic Registration in Firestore
  const signInWithGoogle = async (
    preferredGrade?: string,
    _preferredCurriculum?: 'ICSE'
  ): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccessNotice(null);
    let resolveSyncLock: () => void = () => {};
    signInSyncPromiseRef.current = new Promise<void>((resolve) => {
      resolveSyncLock = resolve;
    });
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await syncAuthenticatedProfileAfterSignIn(result.user, preferredGrade);
      return true;
    } catch (error: any) {
      const isCapacitorNative =
        typeof window !== 'undefined' &&
        typeof (window as any).Capacitor?.isNativePlatform === 'function' &&
        Boolean((window as any).Capacitor.isNativePlatform());

      if (
        isCapacitorNative &&
        (error?.code === 'auth/popup-blocked' ||
          error?.code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return true;
        } catch (redirectErr) {
          setAuthError(mapFirebaseAuthErrorMessage(redirectErr, 'Google Sign-In failed.'));
          return false;
        }
      }

      console.error('Google Sign-In caught error:', error);
      setAuthError(mapFirebaseAuthErrorMessage(error, 'Google Sign-In failed. Please try again.'));
      return false;
    } finally {
      resolveSyncLock();
      signInSyncPromiseRef.current = null;
      setAuthLoading(false);
    }
  };

  // Email & Password Registration (always routes new student through registration completion gate)
  const registerWithEmailPassword = async (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    grade?: string;
  }): Promise<boolean> => {
    const validated = validateEmailRegistrationInput(payload);
    if (!validated.valid) {
      setAuthError(validated.error || 'Please check your registration details.');
      return false;
    }

    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccessNotice(null);
    let resolveSyncLock: () => void = () => {};
    signInSyncPromiseRef.current = new Promise<void>((resolve) => {
      resolveSyncLock = resolve;
    });

    try {
      const cred = await createUserWithEmailAndPassword(auth, validated.email, validated.password);
      try {
        await updateProfile(cred.user, { displayName: validated.name });
      } catch {
        // Non-fatal if displayName update fails; Firestore stores profile name directly
      }
      await syncAuthenticatedProfileAfterSignIn(cred.user, payload.grade || activeClass || '8', {
        forceRegistrationGate: true,
        explicitName: validated.name,
      });
      return true;
    } catch (error: any) {
      console.error('Email/Password Registration error:', error);
      setAuthError(
        mapFirebaseAuthErrorMessage(error, 'Unable to create account. Please check your details.')
      );
      return false;
    } finally {
      resolveSyncLock();
      signInSyncPromiseRef.current = null;
      setAuthLoading(false);
    }
  };

  // Email & Password Login
  const signInWithEmailPassword = async (payload: {
    email: string;
    password: string;
  }): Promise<boolean> => {
    const emailCheck = validateEmailAddress(payload.email);
    if (!emailCheck.valid) {
      setAuthError(emailCheck.error || 'Please enter a valid email address.');
      return false;
    }
    const pwdCheck = validatePasswordStrength(payload.password);
    if (!pwdCheck.valid) {
      setAuthError(pwdCheck.error || 'Please enter your password.');
      return false;
    }

    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccessNotice(null);
    let resolveSyncLock: () => void = () => {};
    signInSyncPromiseRef.current = new Promise<void>((resolve) => {
      resolveSyncLock = resolve;
    });

    try {
      const cred = await signInWithEmailAndPassword(auth, emailCheck.email, payload.password);
      await syncAuthenticatedProfileAfterSignIn(cred.user);
      return true;
    } catch (error: any) {
      console.error('Email/Password Sign-In error:', error);
      setAuthError(
        mapFirebaseAuthErrorMessage(error, 'Sign-in failed. Check your email and password.')
      );
      return false;
    } finally {
      resolveSyncLock();
      signInSyncPromiseRef.current = null;
      setAuthLoading(false);
    }
  };

  // Forgot Password Reset Email
  const sendPasswordReset = async (
    rawEmail: string
  ): Promise<{ ok: boolean; message: string }> => {
    const emailCheck = validateEmailAddress(rawEmail);
    if (!emailCheck.valid) {
      const msg = emailCheck.error || 'Please enter a valid email address.';
      setAuthError(msg);
      return { ok: false, message: msg };
    }

    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccessNotice(null);
    try {
      await sendPasswordResetEmail(auth, emailCheck.email);
      const message = `Password reset link sent to ${emailCheck.email}. Check your inbox and spam folder.`;
      setAuthSuccessNotice(message);
      return { ok: true, message };
    } catch (error: any) {
      const msg = mapFirebaseAuthErrorMessage(
        error,
        'Unable to send password reset email. Please verify your email address.'
      );
      setAuthError(msg);
      return { ok: false, message: msg };
    } finally {
      setAuthLoading(false);
    }
  };

  // Sign out user cleanly
  const signOutUser = async () => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccessNotice(null);
    try {
      if (auth.currentUser) {
        await syncUserDirectoryPresence(
          {
            uid: auth.currentUser.uid,
            name: user.name,
            username: user.username,
            inviteCode: user.inviteCode,
            photoURL: user.avatar,
            grade: user.grade,
          },
          false
        );
      }
      await firebaseSignOut(auth);
    } catch (err) {
      console.warn('Firebase signout note:', err);
    } finally {
      clearWorkspaceAccessToken();
      localStorage.removeItem('nexora_authenticated');
      setIsAuthenticated(false);
      setNeedsRegistration(false);
      setGuestPreview(false);
      setServerAdminVerified(false);
      setSelectedChatRoomId(null);
      setActiveChessRoomId(null);
      setActiveRacingRoomId(null);
      setActiveCarromRoomId(null);
      setActiveFootballRoomId(null);
      setPendingFootballInvites([]);
      setSelectedSubjectId(null);
      setIsSearchOpen(false);
      setUser(DEFAULT_USER);
      const guestTheme = readCachedThemeStudio(null) || DEFAULT_THEME_STUDIO;
      setPreviewThemeStudio(null);
      setThemeStudioRaw(guestTheme);
      setThemePreferenceRaw(deriveThemePreferenceFromStudio(guestTheme));
      setAuthLoading(false);
      setActiveView('dashboard');
    }
  };

  const logout = () => {
    void signOutUser();
  };

  const myUid = firebaseUser?.uid || '';

  const acceptedFriends: ChatDirectoryUser[] = React.useMemo(() => {
    if (!myUid) return [];
    return [...directoryUsers]
      .filter((u) => u.uid && u.uid !== myUid)
      .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  }, [directoryUsers, myUid]);

  const notifications = React.useMemo(() => {
    return [...remoteNotifications, ...localNotifications];
  }, [remoteNotifications, localNotifications]);

  const markNotificationAsRead = (id: string) => {
    setLocalNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (remoteNotifications.some((n) => n.id === id)) {
      setRemoteNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      markFirestoreNotificationRead(id).catch(() => {});
    }
  };

  const markAllNotificationsAsRead = () => {
    setLocalNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    remoteNotifications.forEach((n) => {
      if (!n.read) {
        markFirestoreNotificationRead(n.id).catch(() => {});
      }
    });
    setRemoteNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const openDirectChatWithUser = async (peer: {
    uid: string;
    name: string;
    username?: string;
    inviteCode?: string;
    photoURL?: string;
    grade?: string;
  }) => {
    if (!firebaseUser) return;
    try {
      const room = await ensureDirectChatRoom(
        {
          uid: firebaseUser.uid,
          name: user.name,
          username: user.username,
          photoURL: user.avatar,
          grade: user.grade,
        },
        peer
      );
      setSelectedChatRoomId(room.id);
      setActiveView('chatting');
    } catch (err) {
      console.warn('Unable to open direct chat:', err);
    }
  };

  const openChessRoom = (roomId: string) => {
    setActiveChessRoomId(roomId);
    setActiveView('chess');
  };

  const handleNotificationClick = (n: NotificationItem) => {
    markNotificationAsRead(n.id);
    if (n.type === 'chess_invite' || n.type === 'chess_result') {
      if (n.referenceId) setActiveChessRoomId(n.referenceId);
      setActiveView('chess');
    } else if (n.type === 'racing_invite' || n.type === 'racing_result') {
      if (n.referenceId) setActiveRacingRoomId(n.referenceId);
      setActiveView('chess');
    } else if (n.type === 'carrom_invite' || n.type === 'carrom_result') {
      if (n.referenceId) setActiveCarromRoomId(n.referenceId);
      setActiveView('chess');
    } else if (n.type === 'football_invite' || n.type === 'football_result') {
      if (n.referenceId) setActiveFootballRoomId(n.referenceId);
      setActiveView('chess');
    } else if (n.type === 'chat_message') {
      if (n.referenceId) setSelectedChatRoomId(n.referenceId);
      setActiveView('chatting');
    } else if (n.type === 'friend_request' || n.type === 'friend_accepted') {
      setActiveView('chatting');
    }
  };

  // Study Tasks & Statuses
  const addTask = (
    title: string,
    subjectId: SubjectId,
    priority: 'low' | 'medium' | 'high',
    status: StudyTaskStatus = 'not_started',
    chapter?: string
  ) => {
    const uniqueSuffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    const newTask: StudyTask = {
      id: `task_${Date.now()}_${uniqueSuffix}`,
      userId: firebaseUser?.uid || user.id,
      title: title.trim(),
      subjectId,
      chapter: chapter?.trim() || undefined,
      dueDate: 'Today',
      priority,
      completed: status === 'completed',
      status,
      updatedAt: new Date().toISOString(),
    };
    setTasks((prev) => [newTask, ...prev]);
    if (firebaseUser) {
      saveStudyTaskInFirestore(firebaseUser.uid, newTask).catch((err) =>
        console.warn('Firestore saveTask warning:', err)
      );
    }
  };

  const setTaskStatus = (id: string, status: StudyTaskStatus) => {
    const existing = tasks.find((t) => t.id === id);
    const wasCompleted = existing?.completed || existing?.status === 'completed';

    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status, completed: status === 'completed', updatedAt: new Date().toISOString() }
          : t
      )
    );
    if (firebaseUser) {
      updateStudyTaskStatusInFirestore(firebaseUser.uid, id, status).catch((err) =>
        console.warn('Firestore updateTaskStatus warning:', err)
      );
    }
    if (!wasCompleted && status === 'completed' && existing) {
      void awardXp(
        'daily_task_completed',
        id,
        `Completed task: ${existing.title}`,
        { subjectId: existing.subjectId }
      );
    }
  };

  const toggleTask = (id: string) => {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;
    const nextStatus: StudyTaskStatus = target.completed ? 'not_started' : 'completed';
    setTaskStatus(id, nextStatus);
  };

  const deleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (firebaseUser) {
      deleteStudyTaskInFirestore(firebaseUser.uid, id).catch((err) =>
        console.warn('Firestore deleteTask warning:', err)
      );
    }
  };

  // Live Study Timer Actions
  const setStudyTimerSubject = (subjectId: SubjectId) => {
    setStudyTimer((prev) => ({ ...prev, subjectId }));
  };

  const startStudyTimer = (subjectId?: SubjectId) => {
    setStudyTimer((prev) => ({
      status: 'running',
      subjectId: subjectId || prev.subjectId,
      elapsedSeconds: 0,
      startedAt: new Date().toISOString(),
    }));
  };

  const pauseStudyTimer = () => {
    setStudyTimer((prev) =>
      prev.status === 'running' ? { ...prev, status: 'paused' } : prev
    );
  };

  const resumeStudyTimer = () => {
    setStudyTimer((prev) =>
      prev.status === 'paused' ? { ...prev, status: 'running' } : prev
    );
  };

  const stopAndSaveStudyTimer = async (): Promise<StudySession | null> => {
    const current = studyTimer;
    if (current.status === 'idle') return null;

    const now = new Date();
    const durationSeconds = Math.max(1, current.elapsedSeconds);
    const session: StudySession = {
      id: `sess_${Date.now()}`,
      userId: firebaseUser?.uid || user.id,
      subjectId: current.subjectId,
      durationSeconds,
      startedAt: current.startedAt || now.toISOString(),
      endedAt: now.toISOString(),
      dateKey: getDateKey(now),
    };

    setStudyTimer((prev) => ({
      status: 'idle',
      subjectId: prev.subjectId,
      elapsedSeconds: 0,
      startedAt: null,
    }));

    setStudySessions((prev) => [session, ...prev]);

    if (firebaseUser) {
      try {
        await saveStudySessionInFirestore(firebaseUser.uid, session);
      } catch (err) {
        console.warn('Failed to persist study session to Firestore:', err);
      }
    }

    if (durationSeconds >= 60) {
      await awardXp(
        'study_session_completed',
        session.id,
        `Study session (${Math.round(durationSeconds / 60)} min)`,
        { subjectId: current.subjectId }
      );
    }

    return session;
  };

  const updateDailyStudyGoal = (minutes: number) => {
    const clamped = Math.max(15, Math.min(720, Math.round(minutes)));
    setDailyStudyGoalMinutes(clamped);
    setUser((prev) => ({ ...prev, dailyStudyGoalMinutes: clamped }));
    if (firebaseUser) {
      saveDailyStudyGoalInFirestore(firebaseUser.uid, clamped).catch((err) =>
        console.warn('Firestore saveDailyStudyGoal warning:', err)
      );
    }
  };

  const updateProfileSettings = async (updates: {
    name: string;
    grade: string;
    curriculum: 'ICSE';
    targetExam: UserProfile['targetExam'];
    dailyStudyGoalMinutes: number;
    themePreference?: ThemePreference;
  }) => {
    const clampedGoal = Math.max(15, Math.min(720, Math.round(updates.dailyStudyGoalMinutes)));
    const sanitizedName = updates.name.trim().slice(0, 100);
    const resolvedThemePreference = updates.themePreference
      ? normalizeThemePreference(updates.themePreference)
      : undefined;

    if (firebaseUser) {
      await updateUserSettingsInFirestore(firebaseUser.uid, {
        name: sanitizedName,
        grade: updates.grade,
        curriculum: 'ICSE',
        targetExam: updates.targetExam,
        dailyStudyGoalMinutes: clampedGoal,
        ...(resolvedThemePreference ? { themePreference: resolvedThemePreference } : {}),
      });
      await syncUserDirectoryPresence(
        {
          uid: firebaseUser.uid,
          name: sanitizedName,
          username: user.username,
          inviteCode: user.inviteCode,
          photoURL: user.avatar,
          avatarKey: user.equippedRewards?.avatarKey,
          grade: updates.grade,
        },
        true
      );
      await syncUserToLeaderboard(
        {
          ...user,
          name: sanitizedName,
          grade: updates.grade,
          curriculum: 'ICSE',
          targetExam: updates.targetExam,
        },
        firebaseUser.uid
      );
    }

    setActiveClassRaw(
      isAdmin ? updates.grade : normalizeStudentSchoolClass(updates.grade, '8')
    );
    setActiveCurriculumState('ICSE');
    setDailyStudyGoalMinutes(clampedGoal);
    if (resolvedThemePreference) {
      setThemePreferenceRaw(resolvedThemePreference);
    }
    setUser((prev) => ({
      ...prev,
      name: sanitizedName,
      grade: updates.grade,
      curriculum: 'ICSE',
      targetExam: updates.targetExam,
      dailyStudyGoalMinutes: clampedGoal,
      ...(resolvedThemePreference ? { themePreference: resolvedThemePreference } : {}),
    }));
  };

  const completeStudentRegistration = async (payload: { name: string; grade: string }) => {
    const sanitizedName = payload.name.trim().slice(0, 100);
    const nextGrade = payload.grade || '10';
    const nextExam = recommendTargetExamForGrade(nextGrade);
    const nextUsername = user.username || buildUsername(sanitizedName, firebaseUser?.uid || user.id);
    const nextInviteCode = user.inviteCode || buildInviteCode(firebaseUser?.uid || user.id);

    const preservedTheme: ThemePreference =
      user.themePreference || themePreference;

    if (firebaseUser) {
      const userDocRef = doc(db, 'users', firebaseUser.uid);
      await setDoc(
        userDocRef,
        {
          uid: firebaseUser.uid,
          name: sanitizedName,
          username: nextUsername,
          inviteCode: nextInviteCode,
          email: user.email || firebaseUser.email || '',
          photoURL: user.avatar || firebaseUser.photoURL || DEFAULT_NEXORA_AVATAR,
          role: user.role === 'admin' ? 'admin' : 'student',
          grade: nextGrade,
          curriculum: 'ICSE',
          targetExam: nextExam,
          themePreference: preservedTheme,
          registrationCompleted: true,
          lastLoginAt: serverTimestamp(),
          lastActiveAt: new Date().toISOString(),
          lastActiveAtMs: Date.now(),
        },
        { merge: true }
      );
      await syncUserDirectoryPresence(
        {
          uid: firebaseUser.uid,
          name: sanitizedName,
          username: nextUsername,
          inviteCode: user.inviteCode,
          photoURL: user.avatar,
          avatarKey: user.equippedRewards?.avatarKey,
          grade: nextGrade,
        },
        true
      );
      await syncUserToLeaderboard(
        {
          ...user,
          name: sanitizedName,
          grade: nextGrade,
          curriculum: 'ICSE',
          targetExam: nextExam,
        },
        firebaseUser.uid
      );
    }

    setUser((prev) => ({
      ...prev,
      name: sanitizedName,
      username: nextUsername,
      grade: nextGrade,
      curriculum: 'ICSE',
      targetExam: nextExam,
      themePreference: preservedTheme,
      registrationCompleted: true,
    }));
    setActiveClassRaw(
      isAdmin ? nextGrade : normalizeStudentSchoolClass(nextGrade, '8')
    );
    setActiveCurriculumState('ICSE');
    setNeedsRegistration(false);
    setActiveView('dashboard');
  };

  const clearLocalStudyCache = () => {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach((key) => {
        if (
          key.startsWith('nexora_used_questions') ||
          key === 'nexora_study_tasks' ||
          key === 'nexora_study_sessions' ||
          key === 'nexora_quiz_attempts' ||
          key === 'nexora_guest_xp_events'
        ) {
          localStorage.removeItem(key);
        }
      });
    } catch {}
  };

  // Quizzes + Automatic XP Reward
  const recordQuizAttempt = (attempt: Omit<QuizAttempt, 'id' | 'date'>) => {
    const attemptId = `att-${Date.now()}`;
    const newAttempt: QuizAttempt = {
      ...attempt,
      id: attemptId,
      date: getDateKey(new Date()),
    };
    setQuizAttempts((prev) => [newAttempt, ...prev]);

    const correctAnswers = attempt.correctCount ?? Math.max(0, Math.round(attempt.score / 4));
    setUser((prev) => ({
      ...prev,
      quizzesTaken: prev.quizzesTaken + 1,
      totalCorrectAnswers: (prev.totalCorrectAnswers || 0) + correctAnswers,
      totalActivitiesCompleted: (prev.totalActivitiesCompleted || 0) + 1,
      accuracy: Math.round(
        (prev.accuracy * prev.quizzesTaken + attempt.accuracy) / (prev.quizzesTaken + 1)
      ),
      lastActiveAt: new Date().toISOString(),
      lastActiveAtMs: Date.now(),
    }));

    const isChapterTest = attempt.quizId.includes('chapter');
    void awardXp(
      isChapterTest ? 'chapter_test_completed' : 'quiz_completed',
      attemptId,
      `Completed ${attempt.quizTitle}`,
      {
        correctCount: correctAnswers,
        percentage: attempt.percentage ?? attempt.accuracy,
        classLevel: activeClass,
      }
    );
  };

  const addQuiz = (quiz: Omit<Quiz, 'id'>) => {
    const newQuiz: Quiz = {
      ...quiz,
      id: `quiz-${Date.now()}`,
    };
    setQuizzes((prev) => [newQuiz, ...prev]);
  };

  const deleteQuiz = (id: string) => {
    setQuizzes((prev) => prev.filter((q) => q.id !== id));
  };

  const addAdminBankQuestion = async (questionInput: Omit<Question, 'id'>): Promise<Question> => {
    assertVerifiedAdmin();
    const newQuestion: Question = {
      ...questionInput,
      id: `q_admin_${Date.now()}`,
      isPublished: questionInput.isPublished !== false,
    };
    await createQuestionInFirestore(newQuestion);
    setBankQuestions((prev) => [newQuestion, ...prev]);
    return newQuestion;
  };

  const deleteAdminBankQuestion = async (questionId: string): Promise<void> => {
    assertVerifiedAdmin();
    await deleteQuestionInFirestore(questionId);
    setBankQuestions((prev) => prev.filter((q) => q.id !== questionId));
  };

  // Admin-Managed Notices
  const addNotice = async (
    notice: Omit<Notice, 'id' | 'publishedAt' | 'isPinned' | 'isPublished'> & {
      publishedAt?: string;
      isPinned?: boolean;
      isPublished?: boolean;
    }
  ) => {
    const newNotice: Notice = {
      id: `notice_${Date.now()}`,
      title: notice.title.trim(),
      content: notice.content.trim(),
      priority: notice.priority || 'normal',
      category: notice.category || 'Academic',
      publishedAt: notice.publishedAt || getDateKey(new Date()),
      ...(notice.imageUrl ? { imageUrl: notice.imageUrl } : {}),
      isPinned: Boolean(notice.isPinned),
      isPublished: notice.isPublished !== false,
      createdBy: firebaseUser?.uid || auth.currentUser?.uid || user.id,
      updatedAt: new Date().toISOString(),
    };
    const prevNotices = notices;
    setNotices((prev) => sortNoticesForFeed([newNotice, ...prev], true));
    if (firebaseUser || auth.currentUser) {
      try {
        await createNoticeInFirestore(newNotice);
      } catch (err) {
        setNotices(prevNotices);
        throw err;
      }
    }
  };

  const updateNotice = async (id: string, updates: Partial<Notice>) => {
    const target = notices.find((n) => n.id === id);
    const prevNotices = notices;
    setNotices((prev) =>
      sortNoticesForFeed(
        prev.map((n) => (n.id === id ? { ...n, ...updates, updatedAt: new Date().toISOString() } : n)),
        true
      )
    );
    if (firebaseUser || auth.currentUser) {
      try {
        await updateNoticeInFirestore(id, updates, target);
      } catch (err) {
        setNotices(prevNotices);
        throw err;
      }
    }
  };

  const deleteNotice = async (id: string) => {
    const prevNotices = notices;
    setNotices((prev) => prev.filter((n) => n.id !== id));
    if (firebaseUser || auth.currentUser) {
      try {
        await deleteNoticeInFirestore(id);
      } catch (err) {
        setNotices(prevNotices);
        throw err;
      }
    }
  };

  // Admin-Only Cloud Images, PDFs & Notes
  const assertVerifiedAdmin = () => {
    const activeFbUser = firebaseUser || auth.currentUser;
    if (!activeFbUser || !isAdmin) {
      throw new Error('Restricted: Only the verified owner Super Admin can manage platform study content.');
    }
    return activeFbUser;
  };

  const uploadAndCreateAdminImage = async (params: {
    file: File;
    title: string;
    description: string;
    subjectId?: SubjectId;
    classLevel?: AcademicTrack;
    chapter?: string;
    topic?: string;
    isPublished: boolean;
    onProgress?: (pct: number) => void;
  }) => {
    const fbUser = assertVerifiedAdmin();
    return await createAdminImage({
      ...params,
      uploadedByUid: fbUser.uid,
      uploadedByEmail: fbUser.email || undefined,
    });
  };

  const updateAdminImage = async (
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
  ) => {
    assertVerifiedAdmin();
    await updateAdminImageMeta(id, updates);
  };

  const deleteAdminImageItem = async (image: AdminImage) => {
    assertVerifiedAdmin();
    await deleteAdminImage(image);
  };

  const uploadAndCreateAdminPdf = async (params: {
    file: File;
    title: string;
    subjectId: SubjectId;
    classLevel: AcademicTrack;
    chapter: string;
    description: string;
    isPublished: boolean;
    onProgress?: (pct: number) => void;
  }) => {
    const fbUser = assertVerifiedAdmin();
    return await createAdminPdf({
      ...params,
      uploadedByUid: fbUser.uid,
      uploadedByEmail: fbUser.email || undefined,
    });
  };

  const updateAdminPdf = async (
    id: string,
    updates: Partial<
      Pick<AdminPdf, 'title' | 'subjectId' | 'classLevel' | 'chapter' | 'description' | 'isPublished'>
    >
  ) => {
    assertVerifiedAdmin();
    await updateAdminPdfMeta(id, updates);
  };

  const replaceAdminPdfVersion = async (
    existingPdf: AdminPdf,
    newFile: File,
    onProgress?: (pct: number) => void
  ) => {
    assertVerifiedAdmin();
    return await replaceAdminPdfFile(existingPdf, newFile, onProgress);
  };

  const deleteAdminPdfItem = async (pdf: AdminPdf) => {
    assertVerifiedAdmin();
    await deleteAdminPdf(pdf);
  };

  const uploadAndCreateAdminNote = async (params: {
    title: string;
    noteType: AdminNoteType;
    subjectId: SubjectId;
    classLevel: AcademicTrack;
    chapter: string;
    topic: string;
    content: string;
    file?: File | null;
    isPublished: boolean;
    onProgress?: (pct: number) => void;
  }) => {
    const fbUser = assertVerifiedAdmin();
    return await createAdminNote({
      ...params,
      uploadedByUid: fbUser.uid,
      uploadedByEmail: fbUser.email || undefined,
    });
  };

  const updateAdminNote = async (
    id: string,
    updates: Partial<
      Pick<
        AdminNote,
        'title' | 'noteType' | 'subjectId' | 'classLevel' | 'chapter' | 'topic' | 'content' | 'isPublished'
      >
    >
  ) => {
    assertVerifiedAdmin();
    await updateAdminNoteMeta(id, updates);
  };

  const deleteAdminNoteItem = async (note: AdminNote) => {
    assertVerifiedAdmin();
    await deleteAdminNote(note);
  };

  // AI Tools Hub Actions
  const toggleFavouriteAiTool = (toolId: string) => {
    setFavouriteAiToolIds((prev) => toggleFavouriteToolId(prev, toolId));
  };

  const recordRecentAiTool = (toolId: string) => {
    setRecentAiToolIds((prev) => recordRecentToolId(prev, toolId, 8));
  };

  const clearRecentAiTools = () => {
    setRecentAiToolIds([]);
  };

  const saveAdminAiTool = async (
    tool: Omit<AiToolItem, 'updatedAt' | 'updatedAtMs'> & {
      updatedAt?: string;
      updatedAtMs?: number;
    },
    logoFile?: File | null
  ) => {
    const fbUser = assertVerifiedAdmin();
    let finalLogoUrl = tool.logoUrl;
    if (logoFile) {
      finalLogoUrl = await uploadAiToolLogoFile(logoFile, tool.id);
    }
    return await saveAiToolInFirestore(
      {
        ...tool,
        logoUrl: finalLogoUrl,
      },
      fbUser.uid
    );
  };

  const deleteAdminAiTool = async (tool: AiToolItem) => {
    const fbUser = assertVerifiedAdmin();
    await deleteAiToolInFirestore(tool, fbUser.uid);
  };

  // XP Store Purchase, Inventory Activation & Admin Builder Actions
  const purchaseStoreItem = async (
    item: XpStoreItem
  ): Promise<{ success: boolean; error?: string; newBalance?: number }> => {
    const studentGrade = normalizeStudentSchoolClass(user.grade, '8');

    if (firebaseUser) {
      const result = await purchaseXpStoreItemAtomic({
        uid: firebaseUser.uid,
        userName: user.name,
        userEmail: user.email,
        item,
        currentKnownBalance: user.xp,
        userGrade: studentGrade,
        isAdmin,
      });
      if (result.success && typeof result.newBalance === 'number') {
        setUser((prev) => ({
          ...prev,
          xp: result.newBalance!,
          lastPurchaseId: result.purchase?.id || prev.lastPurchaseId,
        }));
      }
      return {
        success: result.success,
        error: result.error,
        newBalance: result.newBalance,
      };
    }

    // Guest preview mode: exact same eligibility, class-isolation, double-click lock, and balance deduction rules locally
    const lockKey = `guest__${item.id}`;
    if (guestPurchaseLockRef.current.has(lockKey)) {
      return { success: false, error: 'Purchase is already processing. Please wait.' };
    }
    guestPurchaseLockRef.current.add(lockKey);

    try {
      const check = evaluatePurchaseEligibility({
        userXp: user.xp,
        item,
        ownedItemIds: userInventory.map((i) => i.itemId),
        userGrade: studentGrade,
        isAdmin,
      });
      if (!check.allowed) {
        return { success: false, error: check.error || INSUFFICIENT_XP_MESSAGE };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const nowMs = now.getTime();
      const purchaseId = `guest_buy_${nowMs}`;
      const previousBalance = Math.max(0, Math.floor(user.xp));
      const newBalance = check.remainingBalance;
      const isStudy =
        item.category === 'Premium Study Materials' || item.category === 'Study Rewards';

      const invItem: UserInventoryItem = {
        itemId: item.id,
        userId: user.id,
        purchaseId,
        itemName: item.name,
        itemDescription: item.description,
        itemImage: item.imageUrl,
        category: item.category,
        effectSlot: item.effectSlot,
        effectKey: item.effectKey,
        xpSpent: item.priceXp,
        purchasedAt: nowIso,
        purchasedAtMs: nowMs,
        isActive: false,
        ...(isStudy
          ? {
              studyProductType: item.studyProductType || 'Premium Digital Notes',
              classLevel: item.classLevel || 'common',
              subjectId: item.subjectId || 'general',
              ...(item.chapterTopic ? { chapterTopic: item.chapterTopic } : {}),
              hasStudyFile: true,
              ...(item.studyFileName ? { studyFileName: item.studyFileName } : {}),
              ...(item.studyFileMimeType ? { studyFileMimeType: item.studyFileMimeType } : {}),
              ...(item.studyFileSize ? { studyFileSize: item.studyFileSize } : {}),
            }
          : {}),
      };

      const txRecord: XpTransactionRecord = {
        id: purchaseId,
        userId: user.id,
        type: 'spend',
        xpAmount: item.priceXp,
        previousBalance,
        newBalance,
        itemId: item.id,
        itemName: item.name,
        category: item.category,
        createdAt: nowIso,
        createdAtMs: nowMs,
      };

      setUser((prev) => ({ ...prev, xp: newBalance, lastPurchaseId: purchaseId }));
      setUserInventory((prev) => [invItem, ...prev]);
      setXpSpendTransactions((prev) => [txRecord, ...prev]);
      return { success: true, newBalance };
    } finally {
      guestPurchaseLockRef.current.delete(lockKey);
    }
  };

  const toggleInventoryReward = async (
    itemId: string,
    activate: boolean
  ): Promise<{ success: boolean; error?: string }> => {
    if (firebaseUser) {
      const res = await toggleInventoryItemActivation({
        uid: firebaseUser.uid,
        currentEquipped: user.equippedRewards,
        inventory: userInventory,
        itemId,
        activate,
      });
      if (res.success && res.nextEquipped) {
        setUser((prev) => ({ ...prev, equippedRewards: res.nextEquipped }));
      }
      return { success: res.success, error: res.error };
    }

    const computed = computeEquippedRewardsUpdate(
      user.equippedRewards,
      userInventory,
      itemId,
      activate
    );
    if (!computed.valid) {
      return { success: false, error: computed.error };
    }

    const deactivatedSet = new Set(computed.deactivatedItemIds);
    setUserInventory((prev) =>
      prev.map((inv) => {
        if (inv.itemId === itemId) {
          return {
            ...inv,
            isActive: activate,
            ...(activate ? { activatedAt: new Date().toISOString(), activatedAtMs: Date.now() } : {}),
          };
        }
        if (deactivatedSet.has(inv.itemId)) {
          return { ...inv, isActive: false };
        }
        return inv;
      })
    );
    setUser((prev) => ({ ...prev, equippedRewards: computed.nextEquipped }));
    return { success: true };
  };

  const saveAdminStoreItem = async (payload: SaveXpStoreItemPayload) => {
    const fbUser = assertVerifiedAdmin();
    return await saveXpStoreItemAdmin(payload, fbUser.uid);
  };

  const updateAdminStoreItemFields = async (
    itemId: string,
    updates: Partial<
      Pick<
        XpStoreItem,
        | 'status'
        | 'priceXp'
        | 'stockQuantity'
        | 'availability'
        | 'imageUrl'
        | 'imageStoragePath'
        | 'name'
        | 'description'
        | 'category'
        | 'classLevel'
        | 'subjectId'
        | 'chapterTopic'
        | 'studyProductType'
      >
    >
  ) => {
    assertVerifiedAdmin();
    await updateXpStoreItemFieldsAdmin(itemId, updates);
  };

  const deleteAdminStoreItem = async (itemId: string) => {
    assertVerifiedAdmin();
    await softDeleteXpStoreItemAdmin(itemId);
  };

  const seedDefaultStoreItems = async () => {
    const fbUser = assertVerifiedAdmin();
    return await seedInitialXpStoreItems(fbUser.uid);
  };

  const saveFlashcardDeck = async (deck: FlashcardDeck): Promise<FlashcardDeck> => {
    const isSignedIn = Boolean(firebaseUser && firestoreReady);
    const uid = isSignedIn && firebaseUser ? firebaseUser.uid : 'guest';
    const saved = await saveFlashcardDeckToStore(uid, deck, isSignedIn);
    setFlashcardDecks((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
    return saved;
  };

  const deleteFlashcardDeck = async (deckId: string): Promise<void> => {
    const isSignedIn = Boolean(firebaseUser && firestoreReady);
    const uid = isSignedIn && firebaseUser ? firebaseUser.uid : 'guest';
    await deleteFlashcardDeckFromStore(uid, deckId, isSignedIn);
    setFlashcardDecks((prev) => prev.filter((d) => d.id !== deckId));
  };

  const saveCodingProject = async (project: CodingProject): Promise<CodingProject> => {
    const isSignedIn = Boolean(firebaseUser && firestoreReady);
    const uid = isSignedIn && firebaseUser ? firebaseUser.uid : 'guest';
    const saved = await saveCodingProjectToStore(uid, project, isSignedIn);
    setCodingProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
    return saved;
  };

  const deleteCodingProject = async (projectId: string): Promise<void> => {
    const isSignedIn = Boolean(firebaseUser && firestoreReady);
    const uid = isSignedIn && firebaseUser ? firebaseUser.uid : 'guest';
    await deleteCodingProjectFromStore(uid, projectId, isSignedIn);
    setCodingProjects((prev) => prev.filter((p) => p.id !== projectId));
  };

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        activeView,
        setActiveView,
        activeClass,
        setActiveClass,
        activeCurriculum,
        setActiveCurriculum,
        selectedSubjectId,
        setSelectedSubjectId,
        pendingTutorContext,
        setPendingTutorContext,
        openAiTutorWithContext,
        pendingSlidesDraft,
        setPendingSlidesDraft,
        indexedBooks,
        indexedBookChunks,
        loadingKnowledgeIndex,
        refreshKnowledgeIndex,
        deleteUserIndexedBook,
        adminPublishKnowledgeBook,
        adminDeleteKnowledgeBook,
        learningMemory,
        recordTopicVisit,
        toggleBookmarkQuestion,
        recordBookAccess,
        recordPracticeHistory,
        themePreference,
        themeStudio,
        previewThemeStudio,
        setPreviewThemeStudio,
        darkMode,
        setDarkMode,
        toggleDarkMode,
        saveThemePreference,
        saveThemeStudio,
        resetThemeStudio,
        claimGamingReward,
        isSearchOpen,
        setIsSearchOpen,
        notifications,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        handleNotificationClick,
        directoryUsers,
        acceptedFriends,
        pendingChessInvites,
        pendingRacingInvites,
        pendingCarromInvites,
        pendingFootballInvites,
        chatRooms,
        selectedChatRoomId,
        setSelectedChatRoomId,
        activeChessRoomId,
        setActiveChessRoomId,
        activeRacingRoomId,
        setActiveRacingRoomId,
        activeCarromRoomId,
        setActiveCarromRoomId,
        activeFootballRoomId,
        setActiveFootballRoomId,
        openDirectChatWithUser,
        openChessRoom,
        tasks,
        addTask,
        toggleTask,
        setTaskStatus,
        deleteTask,
        studySessions,
        dailyStudyGoalMinutes,
        updateDailyStudyGoal,
        studyTimer,
        setStudyTimerSubject,
        startStudyTimer,
        pauseStudyTimer,
        resumeStudyTimer,
        stopAndSaveStudyTimer,
        unreadChatCount,
        leaderboardEntries,
        recentXpToast,
        dismissXpToast,
        completedChapterIds,
        awardXp,
        markChapterCompleted,
        submitChapterQuizCompletion,
        recordMathPracticeXp,
        quizzes,
        quizAttempts,
        recordQuizAttempt,
        addQuiz,
        deleteQuiz,
        bankQuestions,
        refreshBankQuestions,
        addAdminBankQuestion,
        deleteAdminBankQuestion,
        notices,
        addNotice,
        updateNotice,
        deleteNotice,
        adminImages,
        adminPdfs,
        adminNotes,
        uploadAndCreateAdminImage,
        updateAdminImage,
        deleteAdminImageItem,
        uploadAndCreateAdminPdf,
        updateAdminPdf,
        replaceAdminPdfVersion,
        deleteAdminPdfItem,
        uploadAndCreateAdminNote,
        updateAdminNote,
        deleteAdminNoteItem,
        aiTools,
        favouriteAiToolIds,
        recentAiToolIds,
        toggleFavouriteAiTool,
        recordRecentAiTool,
        clearRecentAiTools,
        saveAdminAiTool,
        deleteAdminAiTool,
        profileHubTab,
        setProfileHubTab,
        openProfileHub,
        adminAccessDeniedNotice,
        dismissAdminAccessDeniedNotice,
        xpStoreItems,
        adminXpStoreItems,
        userInventory,
        xpSpendTransactions,
        xpEarnedEvents,
        adminXpPurchases,
        purchaseStoreItem,
        toggleInventoryReward,
        saveAdminStoreItem,
        updateAdminStoreItemFields,
        deleteAdminStoreItem,
        seedDefaultStoreItems,
        flashcardDecks,
        saveFlashcardDeck,
        deleteFlashcardDeck,
        codingProjects,
        saveCodingProject,
        deleteCodingProject,
        firebaseUser,
        authLoading,
        authError,
        setAuthError,
        authSuccessNotice,
        setAuthSuccessNotice,
        isAuthenticated,
        isAdmin,
        needsRegistration,
        completeStudentRegistration,
        guestPreview,
        setGuestPreview,
        signInWithGoogle,
        registerWithEmailPassword,
        signInWithEmailPassword,
        sendPasswordReset,
        signOutUser,
        updateProfileSettings,
        clearLocalStudyCache,
        isAuthModalOpen,
        setIsAuthModalOpen,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
