import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  HelpCircle,
  Bell,
  Users,
  Upload,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  Activity,
  AlertCircle,
  Pin,
  Eye,
  EyeOff,
  Pencil,
  Image as ImageIcon,
  X,
  CheckCircle2,
  Calendar,
  RefreshCw,
  Download,
  ExternalLink,
  BookOpen,
  Cpu,
  GraduationCap,
  Plus,
  MessageSquare,
  Trophy,
  ShoppingBag,
  LayoutDashboard,
  Gamepad2,
  Video,
  Plug,
  Sliders,
  Server,
  Database,
  BarChart3,
  AlertTriangle,
} from 'lucide-react';
import { AdminAiToolsPanel } from './AdminAiToolsPanel';
import { AdminChatManagementPanel } from './AdminChatManagementPanel';
import { AdminLeaderboardPanel } from './AdminLeaderboardPanel';
import { AdminXpStorePanel } from './AdminXpStorePanel';
import { AdminApiIntegrationCenter } from './AdminApiIntegrationCenter';
import { useApp } from '../../context/AppContext';
import { isJeeTrack } from '../../utils/classPortalUtils';
import {
  auth,
  db,
  collection,
  getDocs,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  testConnection,
} from '../../firebase';
import { clearAdminAiDiagnostics } from '../../services/googleIntegrationService';
import {
  computeSubsystemHealthSummaries,
  formatAdminAuthError,
  formatUptimeDuration,
  type AdminDiagnosticEntry,
} from '../../utils/systemStatusUtils';
import {
  RacingRoom,
  deleteRacingRoomAdmin,
  subscribeAllRacingRoomsAdmin,
} from '../../services/racingService';
import {
  CarromRoom,
  deleteCarromRoomAdmin,
  subscribeAllCarromRoomsAdmin,
} from '../../services/carromService';
import {
  subscribeGameReportsAdmin,
  updateGameReportStatusAdmin,
} from '../../services/gameReportService';
import type { AiUsageSnapshot } from '../../utils/aiRouter';
import { parseJsonResponseSafe } from '../../utils/safeJsonFetch';
import {
  AcademicTrack,
  AdminImage,
  AdminNote,
  AdminNoteType,
  AdminPdf,
  ChessRoom,
  GameBehaviorReport,
  Notice,
  NoticeCategory,
  Question,
  SubjectId,
  NaroxaImageAdminConfig,
  NaroxaImageProviderCapability,
  NaroxaImageProviderId,
} from '../../types';
import { SUBJECTS, CHAPTERS_DATA } from '../../data/mockData';
import {
  getCanonicalSubjects,
  getChaptersForClassAndSubject,
} from '../../utils/academicUtils';
import { formatAcademicLevelLabel } from '../../utils/chatPromptBuilder';
import { getDateKey, sortNoticesForFeed } from '../../utils/analyticsUtils';
import {
  downloadPdfFile,
  resolveMediaPlayableUrl,
  uploadImageWithFallback,
} from '../../utils/imageUpload';
import {
  formatReadableFileSize,
  validateAdminImageFile,
  validateAdminNoteAttachmentFile,
  validateAdminPdfFile,
} from '../../utils/mediaValidation';
import {
  recordAdminAuditLog,
  subscribeAdminAuditLogs,
  suspendUserAccountAdmin,
  softRemoveUserAccountAdmin,
  restoreUserAccountAdmin,
  permanentlyDeleteUserAccountAdmin,
} from '../../services/adminUserService';
import {
  AccountStatusFilter,
  AdminAccountRow,
  SuspensionDurationPreset,
  filterAdminAccounts,
  formatSuspensionRemaining,
  isOwnerSuperAdminEmail,
  mapAccountStatusLabel,
} from '../../utils/adminUserUtils';
import { Search, Lock, UserX, UserCheck, Clock } from 'lucide-react';

const CLASS_TRACK_OPTIONS: Array<{ value: AcademicTrack; label: string }> = [
  { value: '8', label: 'Class 8 (ICSE)' },
  { value: '9', label: 'Class 9 (ICSE)' },
  { value: '10', label: 'Class 10 (ICSE)' },
  { value: 'jee_foundation', label: 'NAXORA JEE — Foundation' },
  { value: 'jee_prep', label: 'NAXORA JEE — Main & Adv' },
];

const formatTrackBadge = (lvl?: string) => {
  if (!lvl) return 'All Classes';
  if (lvl === 'jee_foundation') return 'NAXORA JEE (Foundation)';
  if (lvl === 'jee_prep') return 'NAXORA JEE (Main & Adv)';
  return `Class ${lvl} ICSE`;
};

export const AdminDashboard: React.FC = () => {
  const {
    user,
    isAdmin,
    setActiveView,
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
    quizzes,
    deleteQuiz,
    bankQuestions,
    addAdminBankQuestion,
    deleteAdminBankQuestion,
    notices,
    addNotice,
    updateNotice,
    deleteNotice,
    aiTools,
    directoryUsers,
    leaderboardEntries,
    adminXpStoreItems,
    isAuthenticated,
  } = useApp();

  type AdminPrimarySection =
    | 'user_management'
    | 'content_management'
    | 'publishing'
    | 'ai_config'
    | 'api_usage'
    | 'security'
    | 'notifications'
    | 'system_status';

  type AdminLegacyTab =
    | 'images'
    | 'pdfs'
    | 'notes'
    | 'syllabus'
    | 'xpstore'
    | 'aitools'
    | 'notices'
    | 'quizzes'
    | 'chat'
    | 'leaderboard'
    | 'gaming'
    | 'integrations'
    | 'users'
    | 'activity'
    | 'ai_config'
    | 'api_usage'
    | 'security'
    | 'system_status';

  const [activeSection, setActiveSection] = useState<AdminPrimarySection>('user_management');
  const [contentSubTab, setContentSubTab] = useState<
    'notes' | 'syllabus' | 'quizzes' | 'xpstore' | 'aitools' | 'chat' | 'leaderboard' | 'gaming'
  >('notes');
  const [publishingSubTab, setPublishingSubTab] = useState<'images' | 'pdfs'>('images');
  const [activeTab, setActiveTab] = useState<AdminLegacyTab>('users');

  const selectPrimarySection = (sec: AdminPrimarySection) => {
    setActiveSection(sec);
    switch (sec) {
      case 'user_management':
        setActiveTab('users');
        break;
      case 'content_management':
        setActiveTab(contentSubTab);
        break;
      case 'publishing':
        setActiveTab(publishingSubTab);
        break;
      case 'ai_config':
        setActiveTab('ai_config');
        break;
      case 'api_usage':
        setActiveTab('api_usage');
        break;
      case 'security':
        setActiveTab('security');
        break;
      case 'notifications':
        setActiveTab('notices');
        break;
      case 'system_status':
        setActiveTab('system_status');
        break;
    }
  };
  const [adminChessRooms, setAdminChessRooms] = useState<ChessRoom[]>([]);
  const [adminRacingRooms, setAdminRacingRooms] = useState<RacingRoom[]>([]);
  const [adminCarromRooms, setAdminCarromRooms] = useState<CarromRoom[]>([]);
  const [gameReports, setGameReports] = useState<GameBehaviorReport[]>([]);
  const [adminClassFilter, setAdminClassFilter] = useState<'all' | 'jee' | AcademicTrack>('all');
  const matchesAdminClassFilter = (classLevel?: string): boolean => {
    if (adminClassFilter === 'all') return true;
    if (adminClassFilter === 'jee') return isJeeTrack(classLevel);
    return classLevel === adminClassFilter;
  };
  const activeStoreItemsCount = adminXpStoreItems.filter((item) => !item.isDeleted).length;
  const [syllabusClass, setSyllabusClass] = useState<'8' | '9' | '10'>('9');
  const [syllabusSubject, setSyllabusSubject] = useState<SubjectId>('physics');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // ---------------- Image Management State ----------------
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgPreviewUrl, setImgPreviewUrl] = useState<string | null>(null);
  const [imgTitle, setImgTitle] = useState('');
  const [imgDesc, setImgDesc] = useState('');
  const [imgSubject, setImgSubject] = useState<SubjectId | ''>('physics');
  const [imgClass, setImgClass] = useState<AcademicTrack | ''>('8');
  const [imgChapter, setImgChapter] = useState('');
  const [imgTopic, setImgTopic] = useState('');
  const [imgIsPublished, setImgIsPublished] = useState(true);
  const [imgUploadPct, setImgUploadPct] = useState<number | null>(null);
  const [editingImage, setEditingImage] = useState<AdminImage | null>(null);
  const [confirmDeleteImageId, setConfirmDeleteImageId] = useState<string | null>(null);
  const imgFileInputRef = useRef<HTMLInputElement>(null);

  // ---------------- PDF Management State ----------------
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfSubject, setPdfSubject] = useState<SubjectId>('physics');
  const [pdfClass, setPdfClass] = useState<AdminPdf['classLevel']>('8');
  const [pdfChapter, setPdfChapter] = useState('');
  const [pdfDesc, setPdfDesc] = useState('');
  const [pdfIsPublished, setPdfIsPublished] = useState(true);
  const [pdfUploadPct, setPdfUploadPct] = useState<number | null>(null);
  const [editingPdf, setEditingPdf] = useState<AdminPdf | null>(null);
  const [confirmDeletePdfId, setConfirmDeletePdfId] = useState<string | null>(null);
  const [replacingPdfTarget, setReplacingPdfTarget] = useState<AdminPdf | null>(null);
  const [replacingPct, setReplacingPct] = useState<number | null>(null);
  const [previewingPdf, setPreviewingPdf] = useState<AdminPdf | null>(null);
  const [resolvedPreviewPdfUrl, setResolvedPreviewPdfUrl] = useState<string>('');
  const [resolvingPreviewPdf, setResolvingPreviewPdf] = useState<boolean>(false);
  const [previewPdfError, setPreviewPdfError] = useState<string | null>(null);
  const pdfFileInputRef = useRef<HTMLInputElement>(null);
  const replacePdfInputRef = useRef<HTMLInputElement>(null);

  // ---------------- Notes & Summaries Management State ----------------
  const [noteTitle, setNoteTitle] = useState('');
  const [noteType, setNoteType] = useState<AdminNoteType>('text_note');
  const [noteSubject, setNoteSubject] = useState<SubjectId>('physics');
  const [noteClass, setNoteClass] = useState<AcademicTrack>('8');
  const [noteChapter, setNoteChapter] = useState('');
  const [noteTopic, setNoteTopic] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteFile, setNoteFile] = useState<File | null>(null);
  const [noteIsPublished, setNoteIsPublished] = useState(true);
  const [noteUploadPct, setNoteUploadPct] = useState<number | null>(null);
  const [editingNote, setEditingNote] = useState<AdminNote | null>(null);
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(null);
  const noteFileInputRef = useRef<HTMLInputElement>(null);

  // ---------------- Notice Management State ----------------
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [notTitle, setNotTitle] = useState('');
  const [notContent, setNotContent] = useState('');
  const [notPriority, setNotPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [notCategory, setNotCategory] = useState<NoticeCategory>('Academic');
  const [notPublishedAt, setNotPublishedAt] = useState<string>(getDateKey(new Date()));
  const [notIsPinned, setNotIsPinned] = useState(false);
  const [notIsPublished, setNotIsPublished] = useState(true);
  const [notImageUrl, setNotImageUrl] = useState<string | undefined>(undefined);
  const [uploadingNoticeImg, setUploadingNoticeImg] = useState(false);
  const [savingNotice, setSavingNotice] = useState(false);
  const noticeFileRef = useRef<HTMLInputElement>(null);

  // ---------------- Quiz Bank Management State ----------------
  const [qClass, setQClass] = useState<AcademicTrack>('9');
  const [qSubject, setQSubject] = useState<SubjectId>('physics');
  const [qChapter, setQChapter] = useState('');
  const [qDifficulty, setQDifficulty] = useState<Question['difficulty']>('Intermediate');
  const [qText, setQText] = useState('');
  const [qOptions, setQOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState<number>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [savingQuestion, setSavingQuestion] = useState(false);

  // Registered Students (Cloud Firestore users)
  const [studentsList, setStudentsList] = useState<AdminAccountRow[]>([
    {
      id: user.id || 'owner',
      name: user.name || 'Owner Admin',
      email: user.email || 'vermasantosh15885@gmail.com',
      grade: user.grade || '10',
      role: 'super_admin',
      accountStatus: 'active',
      status: 'Active',
      testsTaken: user.quizzesTaken || 0,
      xp: user.xp || 0,
    },
  ]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<AccountStatusFilter>('all');
  const [userModerationModal, setUserModerationModal] = useState<{
    action: 'suspend' | 'remove' | 'restore' | 'delete';
    target: AdminAccountRow;
  } | null>(null);
  const [moderationReason, setModerationReason] = useState('');
  const [moderationDuration, setModerationDuration] = useState<SuspensionDurationPreset>('7d');
  const [moderationBusy, setModerationBusy] = useState(false);

  const [sessionLogs, setSessionLogs] = useState<
    Array<{ id: string; action: string; time: string; admin: string; category?: string; reason?: string }>
  >([
    {
      id: 'l1',
      action: 'Verified Owner Super Admin Session',
      time: 'Active session',
      admin: user.email || 'Owner',
      category: 'system',
    },
  ]);
  const [persistedAuditLogs, setPersistedAuditLogs] = useState<
    Array<{ id: string; action: string; time: string; admin: string; category?: string; reason?: string }>
  >([]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return;
    const unsub = subscribeAdminAuditLogs((rows) => {
      setPersistedAuditLogs(
        rows.map((r) => ({
          id: r.id,
          action: r.action,
          time: new Date(r.timestampMs).toLocaleString(),
          admin: r.adminEmail,
          category: r.category,
          reason: r.reason,
        }))
      );
    });
    return () => unsub();
  }, [isAuthenticated, isAdmin]);

  const adminLogs = persistedAuditLogs.length > 0
    ? [...persistedAuditLogs, ...sessionLogs.filter((s) => s.id === 'l1')]
    : sessionLogs;

  const loadRegisteredAccounts = async () => {
    if (!isAuthenticated) return;
    setLoadingAccounts(true);
    try {
      const snap = await getDocs(collection(db, 'users'));
      if (!snap.empty) {
        const rows: AdminAccountRow[] = snap.docs.map((d) => {
          const data = d.data();
          const email = String(data.email || '');
          const accStatus: 'active' | 'suspended' | 'removed' =
            data.accountStatus === 'suspended'
              ? 'suspended'
              : data.accountStatus === 'removed'
              ? 'removed'
              : 'active';
          const createdAtMs =
            typeof data.createdAt === 'string'
              ? Date.parse(data.createdAt)
              : typeof data.lastActiveAtMs === 'number'
              ? data.lastActiveAtMs
              : undefined;
          return {
            id: d.id,
            name: String(data.name || 'Student'),
            email,
            grade: String(data.grade || '10'),
            role: isOwnerSuperAdminEmail(email) ? 'super_admin' : String(data.role || 'student'),
            accountStatus: accStatus,
            status: mapAccountStatusLabel(accStatus),
            suspensionReason: typeof data.suspensionReason === 'string' ? data.suspensionReason : undefined,
            suspendedUntilMs: typeof data.suspendedUntilMs === 'number' ? data.suspendedUntilMs : null,
            createdAtMs: Number.isFinite(createdAtMs) ? createdAtMs : undefined,
            testsTaken: Number(data.quizzesTaken ?? 0),
            xp: Number(data.xp ?? 0),
          };
        });
        rows.sort((a, b) => b.xp - a.xp);
        setStudentsList(rows);
      }
    } catch (err: any) {
      showError(err?.message || 'Unable to load registered accounts from Firestore.');
    } finally {
      setLoadingAccounts(false);
    }
  };

  const [aiUsageStats, setAiUsageStats] = useState<AiUsageSnapshot | null>(null);
  const [loadingAiStats, setLoadingAiStats] = useState(false);

  const [videoDailyLimit, setVideoDailyLimit] = useState<number>(7);
  const [videoQuotaInput, setVideoQuotaInput] = useState<string>('7');
  const [videoQueueSnapshot, setVideoQueueSnapshot] = useState<{
    activeCount: number;
    maxConcurrent: number;
    queuedCount: number;
  }>({ activeCount: 0, maxConcurrent: 2, queuedCount: 0 });
  const [adminVideoJobs, setAdminVideoJobs] = useState<
    Array<{
      id: string;
      userName: string;
      topic: string;
      status: string;
      progress: number;
      queuePosition: number;
      stageMessage: string;
      createdAtMs: number;
    }>
  >([]);
  const [savingVideoQuota, setSavingVideoQuota] = useState(false);

  const loadAiUsageStats = async () => {
    if (!isAuthenticated || !isAdmin || !auth) return;
    setLoadingAiStats(true);
    try {
      await auth.authStateReady();
      if (!auth.currentUser) return;
      let idToken = await auth.currentUser.getIdToken(false);
      let [diagResp, quotaResp] = await Promise.all([
        fetch('/api/admin/ai-diagnostics', {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
        fetch('/api/admin/video-quota', {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      ]);
      if (diagResp.status === 401 || quotaResp.status === 401) {
        idToken = await auth.currentUser.getIdToken(true);
        [diagResp, quotaResp] = await Promise.all([
          fetch('/api/admin/ai-diagnostics', {
            headers: { Authorization: `Bearer ${idToken}` },
          }),
          fetch('/api/admin/video-quota', {
            headers: { Authorization: `Bearer ${idToken}` },
          }),
        ]);
      }
      const parsed = await parseJsonResponseSafe<{
        usageSummary?: AiUsageSnapshot;
        diagnostics?: AdminDiagnosticEntry[];
        totalRecordedErrors?: number;
      }>(diagResp);
      if (parsed.ok && parsed.data) {
        if (parsed.data.usageSummary) setAiUsageStats(parsed.data.usageSummary);
        if (Array.isArray(parsed.data.diagnostics)) {
          setSystemDiagnostics(parsed.data.diagnostics);
        }
      }
      const parsedQuota = await parseJsonResponseSafe<{
        dailyLimit?: number;
        queue?: { activeCount: number; maxConcurrent: number; queuedCount: number };
        recentJobs?: any[];
      }>(quotaResp);
      if (parsedQuota.ok && parsedQuota.data) {
        if (typeof parsedQuota.data.dailyLimit === 'number') {
          setVideoDailyLimit(parsedQuota.data.dailyLimit);
          setVideoQuotaInput(String(parsedQuota.data.dailyLimit));
        }
        if (parsedQuota.data.queue) {
          setVideoQueueSnapshot(parsedQuota.data.queue);
        }
        if (Array.isArray(parsedQuota.data.recentJobs)) {
          setAdminVideoJobs(parsedQuota.data.recentJobs);
        }
      }
    } catch {
      // Handled gracefully alongside system status loader
    } finally {
      setLoadingAiStats(false);
    }
  };

  const handleSaveVideoDailyQuota = async (targetLimit?: number) => {
    if (!isAuthenticated || !isAdmin || !auth.currentUser) return;
    const rawNum = Number(targetLimit ?? videoQuotaInput);
    if (!Number.isFinite(rawNum)) {
      showError('Please enter a valid daily limit between 1 and 30.');
      return;
    }
    const clamped = Math.max(1, Math.min(30, Math.round(rawNum)));
    setSavingVideoQuota(true);
    try {
      const idToken = await auth.currentUser.getIdToken(false);
      const resp = await fetch('/api/admin/video-quota', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ dailyLimit: clamped }),
      });
      const parsed = await parseJsonResponseSafe<{ dailyLimit?: number; message?: string }>(resp);
      if (!parsed.ok) {
        throw new Error(parsed.data?.message || 'Unable to update video daily limit.');
      }
      const applied = parsed.data?.dailyLimit ?? clamped;
      setVideoDailyLimit(applied);
      setVideoQuotaInput(String(applied));
      showToast(`Daily AI video allowance updated to ${applied} videos/user/day.`);
      appendLog(`Updated AI Video daily quota to ${applied}/day`);
    } catch (err: any) {
      showError(err?.message || 'Failed to update AI video quota.');
    } finally {
      setSavingVideoQuota(false);
    }
  };

  const [imageAdminConfig, setImageAdminConfig] = useState<NaroxaImageAdminConfig>({
    activeProviderId: 'huggingface_free',
    activeModel: 'black-forest-labs/FLUX.1-schnell',
    imageGenerationEnabled: true,
    promptEnhancementEnabled: true,
    maxVariationsPerRequest: 4,
    dailyUserLimit: 30,
    updatedAt: '',
  });
  const [imageProviders, setImageProviders] = useState<NaroxaImageProviderCapability[]>([]);
  const [imageEngineStats, setImageEngineStats] = useState<{
    totalGenerated: number;
    totalEdited: number;
    totalFailed: number;
    activeJobs: number;
  }>({ totalGenerated: 0, totalEdited: 0, totalFailed: 0, activeJobs: 0 });
  const [imageErrorHistory, setImageErrorHistory] = useState<
    Array<{ id: string; timestamp: string; providerId: string; code: string; message: string }>
  >([]);
  const [savingImageConfig, setSavingImageConfig] = useState(false);
  const [systemRuntimeStats, setSystemRuntimeStats] = useState<{
    uptimeSec: number;
    nodeVersion: string;
    memoryRssMb: number;
    heapUsedMb: number;
    firebaseConfigured?: boolean;
    firebaseProjectId: string;
    activeChatJobs: number;
    recentDiagnosticsCount: number;
  } | null>(null);
  const [openAiRuntimeStatus, setOpenAiRuntimeStatus] = useState<
    'connected' | 'not_configured' | 'error' | null
  >(null);
  const [openAiRuntimeModel, setOpenAiRuntimeModel] = useState<string>('gemini-4-hydrogen');
  const [multiAiHealthMeta, setMultiAiHealthMeta] = useState<{
    multiAiConfigured?: boolean;
    activeAiProviderLabel?: string;
    geminiConfigured?: boolean;
    huggingFaceConfigured?: boolean;
  }>({});
  const [systemDiagnostics, setSystemDiagnostics] = useState<AdminDiagnosticEntry[]>([]);
  const [loadingSystemStatus, setLoadingSystemStatus] = useState(false);
  const [clearingDiagnostics, setClearingDiagnostics] = useState(false);
  const [systemStatusError, setSystemStatusError] = useState<string | null>(null);
  const [firestoreConnected, setFirestoreConnected] = useState<boolean | null>(null);
  const [systemRefreshTick, setSystemRefreshTick] = useState(0);

  const loadNaroxaAdminConfigAndStatus = async () => {
    if (!isAuthenticated || !isAdmin || !auth) return;
    setLoadingSystemStatus(true);
    setSystemStatusError(null);
    try {
      await auth.authStateReady();
      if (!auth.currentUser) {
        setSystemStatusError(formatAdminAuthError('MISSING_TOKEN', 401));
        return;
      }

      const firestoreProbePromise = testConnection().catch(() => false);
      let idToken = await auth.currentUser.getIdToken(false);

      let [imgResp, statusResp] = await Promise.all([
        fetch('/api/naroxa/image/admin/config', {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
        fetch('/api/admin/naroxa/status', {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      ]);

      if (imgResp.status === 401 || statusResp.status === 401) {
        idToken = await auth.currentUser.getIdToken(true);
        [imgResp, statusResp] = await Promise.all([
          fetch('/api/naroxa/image/admin/config', {
            headers: { Authorization: `Bearer ${idToken}` },
          }),
          fetch('/api/admin/naroxa/status', {
            headers: { Authorization: `Bearer ${idToken}` },
          }),
        ]);
      }

      const [parsedImg, parsedStatus, dbOk] = await Promise.all([
        parseJsonResponseSafe<{
          config?: NaroxaImageAdminConfig;
          providers?: NaroxaImageProviderCapability[];
          stats?: { totalGenerated: number; totalEdited: number; totalFailed: number; activeJobs: number };
          errorHistory?: Array<{ id: string; timestamp: string; providerId: string; code: string; message: string }>;
          error?: string;
          message?: string;
        }>(imgResp),
        parseJsonResponseSafe<{
          ok?: boolean;
          error?: string;
          message?: string;
          openai?: {
            status?: 'connected' | 'not_configured' | 'error';
            activeModel?: string;
            configured?: boolean;
            activeProviderLabel?: string;
            geminiConfigured?: boolean;
            huggingFaceConfigured?: boolean;
          };
          usage?: AiUsageSnapshot;
          videoQueue?: { activeCount: number; maxConcurrent: number; queuedCount: number };
          diagnostics?: AdminDiagnosticEntry[];
          system?: {
            uptimeSec: number;
            nodeVersion: string;
            memoryRssMb: number;
            heapUsedMb: number;
            firebaseConfigured?: boolean;
            firebaseProjectId: string;
            activeChatJobs: number;
            recentDiagnosticsCount: number;
          };
        }>(statusResp),
        firestoreProbePromise,
      ]);

      setFirestoreConnected(dbOk);

      if (parsedImg.ok && parsedImg.data) {
        if (parsedImg.data.config) setImageAdminConfig(parsedImg.data.config);
        if (Array.isArray(parsedImg.data.providers)) setImageProviders(parsedImg.data.providers);
        if (parsedImg.data.stats) setImageEngineStats(parsedImg.data.stats);
        if (Array.isArray(parsedImg.data.errorHistory)) setImageErrorHistory(parsedImg.data.errorHistory);
      }

      if (!parsedStatus.ok) {
        setSystemStatusError(
          formatAdminAuthError(
            parsedStatus.data?.error || parsedStatus.data?.message || parsedStatus.errorMessage,
            parsedStatus.status
          )
        );
      } else if (parsedStatus.data) {
        if (parsedStatus.data.usage) setAiUsageStats(parsedStatus.data.usage);
        if (parsedStatus.data.system) setSystemRuntimeStats(parsedStatus.data.system);
        if (parsedStatus.data.openai?.status) {
          setOpenAiRuntimeStatus(parsedStatus.data.openai.status);
        }
        if (parsedStatus.data.openai?.activeModel) {
          setOpenAiRuntimeModel(parsedStatus.data.openai.activeModel);
        }
        if (parsedStatus.data.openai) {
          setMultiAiHealthMeta({
            multiAiConfigured: parsedStatus.data.openai.configured,
            activeAiProviderLabel: parsedStatus.data.openai.activeProviderLabel,
            geminiConfigured: parsedStatus.data.openai.geminiConfigured,
            huggingFaceConfigured: parsedStatus.data.openai.huggingFaceConfigured,
          });
        }
        if (parsedStatus.data.videoQueue) {
          setVideoQueueSnapshot(parsedStatus.data.videoQueue);
        }
        if (Array.isArray(parsedStatus.data.diagnostics)) {
          setSystemDiagnostics(parsedStatus.data.diagnostics);
        }
      }
    } catch (err: any) {
      setSystemStatusError(formatAdminAuthError(err?.message));
    } finally {
      setLoadingSystemStatus(false);
    }
  };

  const handleRefreshAllSystemHealth = () => {
    setSystemRefreshTick((n) => n + 1);
    void loadNaroxaAdminConfigAndStatus();
    void loadAiUsageStats();
  };

  const handleClearSystemDiagnostics = async () => {
    setClearingDiagnostics(true);
    setSystemStatusError(null);
    try {
      await clearAdminAiDiagnostics();
      setSystemDiagnostics([]);
      setSystemRuntimeStats((prev) =>
        prev ? { ...prev, recentDiagnosticsCount: 0 } : prev
      );
      setSystemRefreshTick((n) => n + 1);
      showToast('System diagnostic logs cleared.');
      void loadNaroxaAdminConfigAndStatus();
    } catch (err: any) {
      const msg = formatAdminAuthError(err?.message);
      setSystemStatusError(msg);
      showError(msg);
    } finally {
      setClearingDiagnostics(false);
    }
  };

  const handleSaveImageAdminConfig = async () => {
    if (!isAuthenticated || !isAdmin || !auth.currentUser) return;
    setSavingImageConfig(true);
    try {
      const idToken = await auth.currentUser.getIdToken(false);
      const resp = await fetch('/api/naroxa/image/admin/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(imageAdminConfig),
      });
      const parsed = await parseJsonResponseSafe<{
        ok?: boolean;
        config?: NaroxaImageAdminConfig;
        providers?: NaroxaImageProviderCapability[];
        message?: string;
      }>(resp);
      if (!parsed.ok || !parsed.data?.config) {
        throw new Error(parsed.data?.message || 'Unable to save Image Studio configuration.');
      }
      setImageAdminConfig(parsed.data.config);
      if (Array.isArray(parsed.data.providers)) setImageProviders(parsed.data.providers);
      showToast('NAROXA Image Studio settings updated.');
      appendLog(
        `Updated Image Studio config (${parsed.data.config.activeProviderId} • ${parsed.data.config.activeModel})`
      );
    } catch (err: any) {
      showError(err?.message || 'Failed to update Image Studio settings.');
    } finally {
      setSavingImageConfig(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'users' && isAuthenticated) {
      loadRegisteredAccounts();
    }
  }, [activeTab, isAuthenticated]);

  useEffect(() => {
    if (
      (activeSection === 'ai_config' ||
        activeSection === 'api_usage' ||
        activeSection === 'system_status') &&
      isAuthenticated &&
      isAdmin
    ) {
      void loadAiUsageStats();
      void loadNaroxaAdminConfigAndStatus();
    }
  }, [activeSection, isAuthenticated, isAdmin]);

  useEffect(() => {
    return () => {
      if (imgPreviewUrl) URL.revokeObjectURL(imgPreviewUrl);
    };
  }, [imgPreviewUrl]);

  useEffect(() => {
    let active = true;
    if (!previewingPdf) {
      setResolvedPreviewPdfUrl('');
      setPreviewPdfError(null);
      setResolvingPreviewPdf(false);
      return;
    }
    setResolvingPreviewPdf(true);
    setPreviewPdfError(null);
    resolveMediaPlayableUrl(previewingPdf.fileUrl, { includeUnpublished: true })
      .then((res) => {
        if (!active) return;
        setResolvedPreviewPdfUrl(res.url);
      })
      .catch((err: any) => {
        if (!active) return;
        setPreviewPdfError(err?.message || 'Unable to load PDF preview.');
      })
      .finally(() => {
        if (active) setResolvingPreviewPdf(false);
      });
    return () => {
      active = false;
    };
  }, [previewingPdf]);

  const showToast = (msg: string) => {
    setErrorMsg(null);
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 4500);
  };

  const showError = (msg: string) => {
    setFeedbackMsg(null);
    setErrorMsg(msg);
  };

  const appendLog = (action: string) => {
    const cleanEmail = user.email || user.name || 'Admin';
    setSessionLogs((prev) => [
      { id: `l-${Date.now()}`, action, time: 'Just now', admin: cleanEmail },
      ...prev,
    ]);
    if (isAuthenticated && isAdmin) {
      void recordAdminAuditLog({
        action,
        category: 'content',
        adminUid: user.uid || user.id || 'admin',
        adminEmail: user.email || 'vermasantosh15885@gmail.com',
      });
    }
  };

  // ---------------- Image Handlers ----------------
  const resetImageForm = () => {
    if (imgPreviewUrl) URL.revokeObjectURL(imgPreviewUrl);
    setImgFile(null);
    setImgPreviewUrl(null);
    setImgTitle('');
    setImgDesc('');
    setImgSubject('physics');
    setImgClass('8');
    setImgChapter('');
    setImgTopic('');
    setImgIsPublished(true);
    setEditingImage(null);
    setImgUploadPct(null);
    if (imgFileInputRef.current) imgFileInputRef.current.value = '';
  };

  const handleImageFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateAdminImageFile(file);
    if (!validation.valid) {
      showError(validation.error || 'Unsupported image file.');
      e.target.value = '';
      return;
    }
    setErrorMsg(null);
    if (imgPreviewUrl) URL.revokeObjectURL(imgPreviewUrl);
    setImgFile(file);
    setImgPreviewUrl(URL.createObjectURL(file));
    if (!imgTitle.trim()) {
      setImgTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleImageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imgTitle.trim()) {
      showError('Please enter an image title.');
      return;
    }

    try {
      setErrorMsg(null);
      if (editingImage) {
        await updateAdminImage(editingImage.id, {
          title: imgTitle.trim(),
          description: imgDesc.trim(),
          subjectId: imgSubject || null,
          classLevel: imgClass || null,
          chapter: imgChapter.trim() || null,
          topic: imgTopic.trim() || null,
          isPublished: imgIsPublished,
        });
        appendLog(`Updated Image Metadata: ${imgTitle.trim()}`);
        showToast('Image details updated & synced in Cloud Firestore.');
        resetImageForm();
        return;
      }

      if (!imgFile) {
        showError('Please choose a JPG, JPEG, PNG, or WEBP image from your device.');
        return;
      }

      setImgUploadPct(1);
      const created = await uploadAndCreateAdminImage({
        file: imgFile,
        title: imgTitle.trim(),
        description: imgDesc.trim(),
        subjectId: imgSubject || undefined,
        classLevel: imgClass || undefined,
        chapter: imgChapter.trim() || undefined,
        topic: imgTopic.trim() || undefined,
        isPublished: imgIsPublished,
        onProgress: (pct) => setImgUploadPct(pct),
      });
      appendLog(
        `${created.isPublished ? 'Published' : 'Saved Draft'} Image: ${created.title} (${created.fileSize})`
      );
      showToast(
        created.isPublished
          ? 'Image uploaded & published to the Gallery!'
          : 'Image uploaded & saved as draft.'
      );
      resetImageForm();
    } catch (err: any) {
      setImgUploadPct(null);
      showError(err?.message || 'Failed to upload image.');
    }
  };

  const startEditImage = (img: AdminImage) => {
    setEditingImage(img);
    setImgTitle(img.title);
    setImgDesc(img.description);
    setImgSubject(img.subjectId || '');
    setImgClass(img.classLevel || '');
    setImgChapter(img.chapter || '');
    setImgTopic(img.topic || '');
    setImgIsPublished(img.isPublished);
    setImgFile(null);
    if (imgPreviewUrl) URL.revokeObjectURL(imgPreviewUrl);
    setImgPreviewUrl(null);
    setErrorMsg(null);
  };

  const handleToggleImagePublish = async (img: AdminImage) => {
    try {
      await updateAdminImage(img.id, { isPublished: !img.isPublished });
      appendLog(`${!img.isPublished ? 'Published' : 'Unpublished'} Image: ${img.title}`);
      showToast(!img.isPublished ? 'Image is now visible to users.' : 'Image unpublished from Gallery.');
    } catch (err: any) {
      showError(err?.message || 'Unable to update image visibility.');
    }
  };

  const handleConfirmDeleteImage = async (img: AdminImage) => {
    try {
      await deleteAdminImageItem(img);
      setConfirmDeleteImageId(null);
      if (editingImage?.id === img.id) resetImageForm();
      appendLog(`Deleted Image: ${img.title}`);
      showToast('Image permanently deleted from Cloud Storage & Gallery.');
    } catch (err: any) {
      showError(err?.message || 'Failed to delete image.');
    }
  };

  // ---------------- PDF Handlers ----------------
  const resetPdfForm = () => {
    setPdfFile(null);
    setPdfTitle('');
    setPdfSubject('physics');
    setPdfClass('8');
    setPdfChapter('');
    setPdfDesc('');
    setPdfIsPublished(true);
    setEditingPdf(null);
    setPdfUploadPct(null);
    if (pdfFileInputRef.current) pdfFileInputRef.current.value = '';
  };

  const handlePdfFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateAdminPdfFile(file);
    if (!validation.valid) {
      showError(validation.error || 'Only valid PDF files under 25 MB are supported.');
      e.target.value = '';
      return;
    }
    setErrorMsg(null);
    setPdfFile(file);
    if (!pdfTitle.trim()) {
      setPdfTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
    }
  };

  const handlePdfSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfTitle.trim()) {
      showError('Please enter a PDF title.');
      return;
    }

    try {
      setErrorMsg(null);
      if (editingPdf) {
        await updateAdminPdf(editingPdf.id, {
          title: pdfTitle.trim(),
          subjectId: pdfSubject,
          classLevel: pdfClass,
          chapter: pdfChapter.trim() || 'General',
          description: pdfDesc.trim(),
          isPublished: pdfIsPublished,
        });
        appendLog(`Updated PDF Info: ${pdfTitle.trim()}`);
        showToast('PDF details updated in Cloud Firestore.');
        resetPdfForm();
        return;
      }

      if (!pdfFile) {
        showError('Please choose a PDF file from your device.');
        return;
      }

      setPdfUploadPct(1);
      const created = await uploadAndCreateAdminPdf({
        file: pdfFile,
        title: pdfTitle.trim(),
        subjectId: pdfSubject,
        classLevel: pdfClass,
        chapter: pdfChapter.trim() || 'General',
        description: pdfDesc.trim(),
        isPublished: pdfIsPublished,
        onProgress: (pct) => setPdfUploadPct(pct),
      });
      appendLog(
        `${created.isPublished ? 'Published' : 'Saved Draft'} PDF: ${created.title} (${created.fileSize})`
      );
      showToast(
        created.isPublished
          ? 'PDF uploaded & published to the Library!'
          : 'PDF uploaded & saved as draft.'
      );
      resetPdfForm();
    } catch (err: any) {
      setPdfUploadPct(null);
      showError(err?.message || 'Failed to upload PDF.');
    }
  };

  const startEditPdf = (pdf: AdminPdf) => {
    setEditingPdf(pdf);
    setPdfTitle(pdf.title);
    setPdfSubject(pdf.subjectId);
    setPdfClass(pdf.classLevel);
    setPdfChapter(pdf.chapter || '');
    setPdfDesc(pdf.description);
    setPdfIsPublished(pdf.isPublished);
    setPdfFile(null);
    setErrorMsg(null);
  };

  const handleTriggerReplacePdf = (pdf: AdminPdf) => {
    setReplacingPdfTarget(pdf);
    setErrorMsg(null);
    replacePdfInputRef.current?.click();
  };

  const handleReplacePdfFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const newFile = e.target.files?.[0];
    const target = replacingPdfTarget;
    e.target.value = '';
    if (!newFile || !target) return;

    const validation = validateAdminPdfFile(newFile);
    if (!validation.valid) {
      showError(validation.error || 'Only valid PDF files are supported for replacement.');
      setReplacingPdfTarget(null);
      return;
    }

    try {
      setReplacingPct(1);
      const updated = await replaceAdminPdfVersion(target, newFile, (pct) => setReplacingPct(pct));
      appendLog(`Replaced PDF File: ${updated.title} -> v${updated.version} (${updated.fileName})`);
      showToast(`Replaced "${updated.title}" with ${updated.fileName} (v${updated.version}).`);
    } catch (err: any) {
      showError(err?.message || 'Failed to replace PDF file.');
    } finally {
      setReplacingPct(null);
      setReplacingPdfTarget(null);
    }
  };

  const handleTogglePdfPublish = async (pdf: AdminPdf) => {
    try {
      await updateAdminPdf(pdf.id, { isPublished: !pdf.isPublished });
      appendLog(`${!pdf.isPublished ? 'Published' : 'Unpublished'} PDF: ${pdf.title}`);
      showToast(!pdf.isPublished ? 'PDF is now visible and downloadable by users.' : 'PDF unpublished.');
    } catch (err: any) {
      showError(err?.message || 'Unable to update PDF status.');
    }
  };

  const handleConfirmDeletePdf = async (pdf: AdminPdf) => {
    try {
      await deleteAdminPdfItem(pdf);
      setConfirmDeletePdfId(null);
      if (editingPdf?.id === pdf.id) resetPdfForm();
      appendLog(`Deleted PDF: ${pdf.title}`);
      showToast('PDF permanently deleted from Cloud Storage & Library.');
    } catch (err: any) {
      showError(err?.message || 'Failed to delete PDF.');
    }
  };

  // ---------------- Notes & Summaries Handlers ----------------
  const resetNoteForm = () => {
    setNoteTitle('');
    setNoteType('text_note');
    setNoteSubject('physics');
    setNoteClass('8');
    setNoteChapter('');
    setNoteTopic('');
    setNoteContent('');
    setNoteFile(null);
    setNoteIsPublished(true);
    setEditingNote(null);
    setNoteUploadPct(null);
    if (noteFileInputRef.current) noteFileInputRef.current.value = '';
  };

  const handleNoteFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateAdminNoteAttachmentFile(file);
    if (!validation.valid) {
      showError(validation.error || 'Handwritten notes accept PDF or JPG/PNG/WEBP images.');
      e.target.value = '';
      return;
    }
    setErrorMsg(null);
    setNoteFile(file);
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) {
      showError('Please enter a title for the study note or chapter summary.');
      return;
    }
    if (!noteChapter.trim()) {
      showError('Please specify the chapter name.');
      return;
    }
    if (noteType !== 'handwritten_note' && !noteContent.trim() && !noteFile && !editingNote) {
      showError('Please enter study note content or upload an attachment.');
      return;
    }
    if (noteType === 'handwritten_note' && !noteFile && !noteContent.trim() && !editingNote) {
      showError('Please upload a handwritten PDF or image scan.');
      return;
    }

    try {
      setErrorMsg(null);
      if (editingNote) {
        await updateAdminNote(editingNote.id, {
          title: noteTitle.trim(),
          noteType,
          subjectId: noteSubject,
          classLevel: noteClass,
          chapter: noteChapter.trim(),
          topic: noteTopic.trim() || 'General',
          content: noteContent.trim(),
          isPublished: noteIsPublished,
        });
        appendLog(`Updated Note: ${noteTitle.trim()}`);
        showToast('Study note updated in Cloud Firestore.');
        resetNoteForm();
        return;
      }

      if (noteFile) setNoteUploadPct(1);
      const created = await uploadAndCreateAdminNote({
        title: noteTitle.trim(),
        noteType,
        subjectId: noteSubject,
        classLevel: noteClass,
        chapter: noteChapter.trim(),
        topic: noteTopic.trim() || 'General',
        content: noteContent.trim(),
        file: noteFile,
        isPublished: noteIsPublished,
        onProgress: (pct) => setNoteUploadPct(pct),
      });
      appendLog(
        `${created.isPublished ? 'Published' : 'Saved Draft'} ${created.noteType}: ${created.title}`
      );
      showToast(
        created.isPublished
          ? 'Note saved & published to Students!'
          : 'Note saved as unpublished draft.'
      );
      resetNoteForm();
    } catch (err: any) {
      setNoteUploadPct(null);
      showError(err?.message || 'Failed to save study note.');
    }
  };

  const startEditNote = (note: AdminNote) => {
    setEditingNote(note);
    setNoteTitle(note.title);
    setNoteType(note.noteType);
    setNoteSubject(note.subjectId);
    setNoteClass(note.classLevel);
    setNoteChapter(note.chapter || '');
    setNoteTopic(note.topic || '');
    setNoteContent(note.content || '');
    setNoteIsPublished(note.isPublished);
    setNoteFile(null);
    setErrorMsg(null);
  };

  const handleToggleNotePublish = async (note: AdminNote) => {
    try {
      await updateAdminNote(note.id, { isPublished: !note.isPublished });
      appendLog(`${!note.isPublished ? 'Published' : 'Unpublished'} Note: ${note.title}`);
      showToast(!note.isPublished ? 'Note is now visible to students.' : 'Note unpublished.');
    } catch (err: any) {
      showError(err?.message || 'Unable to update note status.');
    }
  };

  const handleConfirmDeleteNote = async (note: AdminNote) => {
    try {
      await deleteAdminNoteItem(note);
      setConfirmDeleteNoteId(null);
      if (editingNote?.id === note.id) resetNoteForm();
      appendLog(`Deleted Note: ${note.title}`);
      showToast('Study note permanently deleted.');
    } catch (err: any) {
      showError(err?.message || 'Failed to delete study note.');
    }
  };

  // ---------------- Notice Handlers ----------------
  const resetNoticeForm = () => {
    setEditingNoticeId(null);
    setNotTitle('');
    setNotContent('');
    setNotPriority('normal');
    setNotCategory('Academic');
    setNotPublishedAt(getDateKey(new Date()));
    setNotIsPinned(false);
    setNotIsPublished(true);
    setNotImageUrl(undefined);
  };

  const startEditNotice = (notice: Notice) => {
    setEditingNoticeId(notice.id);
    setNotTitle(notice.title);
    setNotContent(notice.content);
    setNotPriority(notice.priority);
    setNotCategory(notice.category);
    setNotPublishedAt(notice.publishedAt || getDateKey(new Date()));
    setNotIsPinned(Boolean(notice.isPinned));
    setNotIsPublished(notice.isPublished !== false);
    setNotImageUrl(notice.imageUrl);
  };

  const handleNoticeImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingNoticeImg(true);
    try {
      const url = await uploadImageWithFallback(file, `notices/${Date.now()}_${file.name}`);
      setNotImageUrl(url);
    } catch (err: any) {
      showError(err?.message || 'Unable to process selected image.');
    } finally {
      setUploadingNoticeImg(false);
      e.target.value = '';
    }
  };

  const handleSaveNoticeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notTitle.trim() || !notContent.trim() || savingNotice) return;
    setSavingNotice(true);
    try {
      if (editingNoticeId) {
        await updateNotice(editingNoticeId, {
          title: notTitle.trim(),
          content: notContent.trim(),
          priority: notPriority,
          category: notCategory,
          publishedAt: notPublishedAt,
          isPinned: notIsPinned,
          isPublished: notIsPublished,
          imageUrl: notImageUrl,
        });
        appendLog(`Edited Notice: ${notTitle.trim()}`);
        showToast('Notice updated successfully!');
      } else {
        await addNotice({
          title: notTitle.trim(),
          content: notContent.trim(),
          priority: notPriority,
          category: notCategory,
          publishedAt: notPublishedAt,
          isPinned: notIsPinned,
          isPublished: notIsPublished,
          imageUrl: notImageUrl,
        });
        appendLog(`${notIsPublished ? 'Published' : 'Saved Draft'} Notice: ${notTitle.trim()}`);
        showToast(notIsPublished ? 'Notice published to students!' : 'Notice saved as draft.');
      }
      resetNoticeForm();
    } catch (err: any) {
      showError(err?.message || 'Failed to save notice in Cloud Firestore.');
    } finally {
      setSavingNotice(false);
    }
  };

  const handleToggleNoticePin = async (n: Notice) => {
    try {
      await updateNotice(n.id, { isPinned: !n.isPinned });
      showToast(!n.isPinned ? 'Notice pinned to top.' : 'Notice unpinned.');
    } catch (err: any) {
      showError(err?.message || 'Unable to update pinned status.');
    }
  };

  const handleToggleNoticePublish = async (n: Notice) => {
    const nextPublished = !(n.isPublished !== false);
    try {
      await updateNotice(n.id, { isPublished: nextPublished });
      showToast(nextPublished ? 'Notice published immediately to students.' : 'Notice unpublished.');
    } catch (err: any) {
      showError(err?.message || 'Unable to update notice publish status.');
    }
  };

  const handleDeleteNoticeItem = async (id: string) => {
    try {
      await deleteNotice(id);
      if (editingNoticeId === id) resetNoticeForm();
      showToast('Notice deleted permanently.');
    } catch (err: any) {
      showError(err?.message || 'Failed to delete notice.');
    }
  };

  const openUserModerationModal = (
    action: 'suspend' | 'remove' | 'restore' | 'delete',
    target: AdminAccountRow
  ) => {
    if (isOwnerSuperAdminEmail(target.email) && action !== 'restore') {
      showError('Cannot suspend, remove, or delete the Owner Super Admin account.');
      return;
    }
    setModerationReason('');
    setModerationDuration('7d');
    setUserModerationModal({ action, target });
  };

  const handleConfirmUserModeration = async () => {
    if (!userModerationModal) return;
    const { action, target } = userModerationModal;
    if (action !== 'restore' && !moderationReason.trim()) {
      showError('Please enter a short moderation reason for the audit log.');
      return;
    }
    setModerationBusy(true);
    try {
      const adminUid = user.uid || user.id || 'admin';
      const adminEmail = user.email || 'vermasantosh15885@gmail.com';
      if (action === 'suspend') {
        const untilMs = await suspendUserAccountAdmin(target.id, {
          reason: moderationReason.trim(),
          durationPreset: moderationDuration,
          adminUid,
          adminEmail,
          targetName: target.name,
          targetEmail: target.email,
        });
        setStudentsList((prev) =>
          prev.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  accountStatus: 'suspended',
                  status: 'Suspended',
                  suspensionReason: moderationReason.trim(),
                  suspendedUntilMs: untilMs,
                }
              : s
          )
        );
        showToast(`${target.name} suspended (${moderationDuration}).`);
      } else if (action === 'remove') {
        await softRemoveUserAccountAdmin(target.id, {
          reason: moderationReason.trim(),
          adminUid,
          adminEmail,
          targetName: target.name,
          targetEmail: target.email,
        });
        setStudentsList((prev) =>
          prev.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  accountStatus: 'removed',
                  status: 'Removed',
                  suspensionReason: moderationReason.trim(),
                  suspendedUntilMs: null,
                }
              : s
          )
        );
        showToast(`${target.name} marked as removed (access revoked).`);
      } else if (action === 'restore') {
        await restoreUserAccountAdmin(target.id, {
          reason: moderationReason.trim() || 'Restored to active status by administrator',
          adminUid,
          adminEmail,
          targetName: target.name,
          targetEmail: target.email,
        });
        setStudentsList((prev) =>
          prev.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  accountStatus: 'active',
                  status: 'Active',
                  suspensionReason: '',
                  suspendedUntilMs: null,
                }
              : s
          )
        );
        showToast(`${target.name} restored to Active.`);
      } else if (action === 'delete') {
        const result = await permanentlyDeleteUserAccountAdmin(target.id, {
          reason: moderationReason.trim(),
          adminUid,
          adminEmail,
          targetName: target.name,
          targetEmail: target.email,
        });
        setStudentsList((prev) => prev.filter((s) => s.id !== target.id));
        showToast(
          `Permanently deleted ${target.name} & ${result.deletedSubDocs} associated Firestore records.`
        );
      }
      setUserModerationModal(null);
    } catch (err: any) {
      showError(err?.message || 'Unable to complete user moderation action.');
    } finally {
      setModerationBusy(false);
    }
  };

  // ---------------- Question Bank Handler ----------------
  const handleAddBankQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qText.trim() || qText.trim().length < 5) {
      showError('Question text must be at least 5 characters long.');
      return;
    }
    if (qOptions.some((o) => !o.trim())) {
      showError('Please fill in all 4 MCQ answer options.');
      return;
    }

    const matchingChapters = getChaptersForClassAndSubject(CHAPTERS_DATA, qClass, qSubject);
    const chosenChapter = matchingChapters.find((c) => c.title === qChapter);

    setSavingQuestion(true);
    try {
      await addAdminBankQuestion({
        text: qText.trim(),
        type: 'mcq',
        options: qOptions.map((o) => o.trim()),
        correctAnswer: String(qCorrectIdx),
        marks: 4,
        explanation: qExplanation.trim() || 'Reviewed and verified by NEXORA Admin.',
        difficulty: qDifficulty,
        subjectId: qSubject,
        classLevel: qClass,
        chapterId: chosenChapter?.id,
        chapterTitle: qChapter.trim() || 'General',
        examType: qClass.startsWith('jee') ? 'JEE Main' : 'ICSE Board',
        isPublished: true,
      });
      appendLog(`Added Question to Bank: ${formatTrackBadge(qClass)} • ${qSubject} (${qChapter || 'General'})`);
      showToast('Quiz question saved to Cloud Firestore Question Bank!');
      setQText('');
      setQOptions(['', '', '', '']);
      setQExplanation('');
    } catch (err: any) {
      showError(err?.message || 'Failed to add question to Question Bank.');
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDeleteBankQuestionItem = async (questionId: string) => {
    try {
      await deleteAdminBankQuestion(questionId);
      appendLog(`Deleted Custom Question: ${questionId}`);
      showToast('Question removed from Cloud Question Bank.');
    } catch (err: any) {
      showError(err?.message || 'Failed to delete question.');
    }
  };

  const canonicalSubjects = getCanonicalSubjects(SUBJECTS);

  const jumpToUploadForChapter = (
    targetTab: 'images' | 'pdfs' | 'notes',
    cls: AcademicTrack,
    sub: SubjectId,
    chapterTitle: string
  ) => {
    if (targetTab === 'images') {
      setImgClass(cls);
      setImgSubject(sub);
      setImgChapter(chapterTitle);
    } else if (targetTab === 'pdfs') {
      setPdfClass(cls as AdminPdf['classLevel']);
      setPdfSubject(sub);
      setPdfChapter(chapterTitle);
    } else {
      setNoteClass(cls);
      setNoteSubject(sub);
      setNoteChapter(chapterTitle);
    }
    setActiveTab(targetTab);
  };

  // Strict Owner-Only Guard (Zero Password Bypass)
  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-500 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
            Owner Super Admin Access Only
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Administrative controls are restricted strictly to the verified application owner account via server-verified Google Authentication.
          </p>
        </div>
        <button
          onClick={() => setActiveView('dashboard')}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const sortedAdminNotices = sortNoticesForFeed(notices, true);

  useEffect(() => {
    if (!isAdmin || !isAuthenticated) return;
    const chessQuery = query(
      collection(db, 'chessRooms'),
      orderBy('lastMoveAtMs', 'desc'),
      limit(40)
    );
    const unsubChess = onSnapshot(
      chessQuery,
      (snap) => {
        setAdminChessRooms(snap.docs.map((d) => ({ ...(d.data() as ChessRoom), id: d.id })));
      },
      () => setAdminChessRooms([])
    );
    const unsubRacing = subscribeAllRacingRoomsAdmin(setAdminRacingRooms);
    const unsubCarrom = subscribeAllCarromRoomsAdmin(setAdminCarromRooms);
    const unsubReports = subscribeGameReportsAdmin(setGameReports);
    return () => {
      unsubChess();
      unsubRacing();
      unsubCarrom();
      unsubReports();
    };
  }, [isAdmin, isAuthenticated]);

  return (
    <div className="space-y-6 pb-12">
      {/* Hidden input for replacing an existing PDF */}
      <input
        ref={replacePdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={handleReplacePdfFileSelected}
      />

      {/* Header Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-900 text-white shadow-xl">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>Owner Super Admin Verified • {user.email}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            NEXORA Admin Control Centre
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Upload, preview, publish, replace, or remove official Cloud Storage images & PDFs, manage academic notices, and review quizzes.
          </p>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {feedbackMsg}
          </span>
          <button onClick={() => setFeedbackMsg(null)} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            {errorMsg}
          </span>
          <button onClick={() => setErrorMsg(null)} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Admin Navigation Sections (8 Clean Organized Domains, No Overview) */}
      <div
        data-testid="admin-primary-sections"
        className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto"
      >
        {(
          [
            {
              id: 'user_management',
              label: `User Management (${studentsList.length})`,
              icon: Users,
            },
            {
              id: 'content_management',
              label: 'Content Management',
              icon: BookOpen,
            },
            {
              id: 'publishing',
              label: `Image and PDF Publishing (${adminImages.length + adminPdfs.length})`,
              icon: ImageIcon,
            },
            {
              id: 'ai_config',
              label: 'AI Configuration',
              icon: Sliders,
            },
            {
              id: 'api_usage',
              label: 'API Usage',
              icon: BarChart3,
            },
            {
              id: 'security',
              label: 'Security Settings',
              icon: ShieldCheck,
            },
            {
              id: 'notifications',
              label: `Notifications (${notices.length})`,
              icon: Bell,
            },
            {
              id: 'system_status',
              label: 'System Status',
              icon: Server,
            },
          ] as Array<{
            id: AdminPrimarySection;
            label: string;
            icon: React.ComponentType<{ className?: string }>;
          }>
        ).map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              data-testid={`admin-section-${sec.id}`}
              onClick={() => selectPrimarySection(sec.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-indigo-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="tabular-nums">{sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* Sub-navigation for Content Management */}
      {activeSection === 'content_management' && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'notes', label: `Notes & Summaries (${adminNotes.length})`, icon: BookOpen },
              { id: 'syllabus', label: 'ICSE Syllabus & Chapters', icon: GraduationCap },
              { id: 'quizzes', label: `Quiz Management (${bankQuestions.length})`, icon: HelpCircle },
              { id: 'xpstore', label: `XP Store (${activeStoreItemsCount})`, icon: ShoppingBag },
              { id: 'aitools', label: `AI Tools Hub (${aiTools.length})`, icon: Cpu },
              { id: 'chat', label: 'Chat Management', icon: MessageSquare },
              { id: 'leaderboard', label: `Leaderboard (${leaderboardEntries.length})`, icon: Trophy },
              {
                id: 'gaming',
                label: `Gaming Zone (${adminChessRooms.length + adminRacingRooms.length + adminCarromRooms.length})`,
                icon: Gamepad2,
              },
            ] as Array<{
              id: typeof contentSubTab;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((sub) => {
            const SubIcon = sub.icon;
            const active = activeTab === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  setContentSubTab(sub.id);
                  setActiveTab(sub.id);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <SubIcon className="w-3.5 h-3.5" />
                <span>{sub.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Sub-navigation for Image and PDF Publishing */}
      {activeSection === 'publishing' && (
        <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setPublishingSubTab('images');
              setActiveTab('images');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === 'images'
                ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Image Publishing ({adminImages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPublishingSubTab('pdfs');
              setActiveTab('pdfs');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              activeTab === 'pdfs'
                ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF Publishing ({adminPdfs.length})</span>
          </button>
        </div>
      )}

      {/* All-Classes Management Filter (applies cleanly to Images, PDFs, Notes, Quizzes) */}
      {(activeTab === 'images' || activeTab === 'pdfs' || activeTab === 'notes' || activeTab === 'quizzes') && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
          <span className="font-bold text-slate-400 uppercase tracking-wider px-1">
            Filter View by Class:
          </span>
          <button
            type="button"
            onClick={() => setAdminClassFilter('all')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
              adminClassFilter === 'all'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            All Classes
          </button>
          <button
            type="button"
            onClick={() => setAdminClassFilter('jee')}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
              adminClassFilter === 'jee'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            NAXORA JEE (All)
          </button>
          {CLASS_TRACK_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setAdminClassFilter(opt.value)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${
                adminClassFilter === opt.value
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* SECTION: AI CONFIGURATION */}
      {activeTab === 'ai_config' && (
        <div className="space-y-6">
          {/* NAROXA Image Studio Configuration & Error History */}
          <section
            data-testid="admin-image-config-panel"
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-indigo-600" />
                  <span>NAROXA Image Studio Engine Configuration</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage active image generation provider, model selection, bilingual prompt enhancement, and user daily limits.
                </p>
              </div>
              <button
                type="button"
                disabled={savingImageConfig}
                onClick={() => void handleSaveImageAdminConfig()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingImageConfig ? 'Saving...' : 'Save Image Settings'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Active Image Provider
                </label>
                <select
                  value={imageAdminConfig.activeProviderId}
                  onChange={(e) => {
                    const nextId = e.target.value as NaroxaImageProviderId;
                    const cap = imageProviders.find((p) => p.providerId === nextId);
                    setImageAdminConfig((prev) => ({
                      ...prev,
                      activeProviderId: nextId,
                      activeModel: cap?.models?.[0] || prev.activeModel,
                    }));
                  }}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                >
                  <option value="huggingface_free">Hugging Face Free Tier (FLUX.1-schnell)</option>
                  <option value="gemini_image">Gemini Image (gemini-3.1-flash-lite-image • Paid)</option>
                  <option value="openai_image">OpenAI Image API (gpt-image-1 • Paid)</option>
                  <option value="stability_image">Stability AI SD3 / Core (Paid)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  Active Model
                </label>
                <input
                  type="text"
                  value={imageAdminConfig.activeModel}
                  onChange={(e) =>
                    setImageAdminConfig((prev) => ({ ...prev, activeModel: e.target.value }))
                  }
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Daily Limit / User
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={imageAdminConfig.dailyUserLimit}
                    onChange={(e) =>
                      setImageAdminConfig((prev) => ({
                        ...prev,
                        dailyUserLimit: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">
                    Max Variations
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={imageAdminConfig.maxVariationsPerRequest}
                    onChange={(e) =>
                      setImageAdminConfig((prev) => ({
                        ...prev,
                        maxVariationsPerRequest: Math.min(4, Math.max(1, Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1 text-xs font-bold">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={imageAdminConfig.imageGenerationEnabled}
                  onChange={(e) =>
                    setImageAdminConfig((prev) => ({
                      ...prev,
                      imageGenerationEnabled: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Enable Image Generation</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={imageAdminConfig.promptEnhancementEnabled}
                  onChange={(e) =>
                    setImageAdminConfig((prev) => ({
                      ...prev,
                      promptEnhancementEnabled: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>Enable Smart Prompt Enhancement (Hindi &amp; English)</span>
              </label>
            </div>

            {/* Provider Readiness Matrix */}
            {imageProviders.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {imageProviders.map((prov) => (
                  <div
                    key={prov.providerId}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {prov.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          prov.configured
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {prov.configured ? 'Configured' : 'Setup Needed'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{prov.setupHint}</p>
                  </div>
                ))}
              </div>
            )}

            {imageErrorHistory.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-500">
                  Recent Image Engine Errors ({imageErrorHistory.length})
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1.5 text-xs">
                  {imageErrorHistory.map((err) => (
                    <div
                      key={err.id}
                      className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-rose-800 dark:text-rose-200 truncate">
                        [{err.providerId}] {err.code}: {err.message}
                      </span>
                      <span className="text-[10px] text-rose-500 shrink-0">
                        {new Date(err.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* AI Video Generator Concurrency & Daily User Allowance Control */}
          <section
            data-testid="admin-video-quota-panel"
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Video className="w-4 h-4 text-fuchsia-600" />
                  <span>AI Video Generator Queue &amp; Daily Quota</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Max 2 videos generate concurrently across users; remaining requests queue automatically without restricting image generation or AI Tutor.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                  Active: {videoQueueSnapshot.activeCount}/{videoQueueSnapshot.maxConcurrent}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                  Waiting: {videoQueueSnapshot.queuedCount}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="space-y-0.5 mr-auto">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Daily Video Allowance Per User ({videoDailyLimit}/day active)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Recommended 6–8 videos/day per user (configurable 1–30).
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {[6, 7, 8].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={savingVideoQuota}
                    onClick={() => void handleSaveVideoDailyQuota(preset)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      videoDailyLimit === preset
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {preset}/day
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={30}
                  aria-label="Daily video generation allowance per user"
                  data-testid="admin-video-quota-input"
                  value={videoQuotaInput}
                  onChange={(e) => setVideoQuotaInput(e.target.value)}
                  className="w-20 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-center outline-none"
                />
                <button
                  type="button"
                  data-testid="admin-video-quota-save"
                  disabled={savingVideoQuota}
                  onClick={() => void handleSaveVideoDailyQuota()}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingVideoQuota ? 'Saving...' : 'Save Limit'}
                </button>
              </div>
            </div>

            {adminVideoJobs.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Recent Video Queue Jobs ({adminVideoJobs.length})
                </p>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {adminVideoJobs.slice(0, 10).map((job) => (
                    <div key={job.id} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                          {job.topic}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {job.userName} • {job.stageMessage}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0 ${
                          job.status === 'completed'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : job.status === 'failed'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION: API USAGE */}
      {activeTab === 'api_usage' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-indigo-600" />
                  <span>NAROXA AI &amp; Image Engine Usage Monitor</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time request throughput, token volume, server concurrency, estimated API cost, and Image Studio stats.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadAiUsageStats();
                  void loadNaroxaAdminConfigAndStatus();
                }}
                disabled={loadingAiStats}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAiStats ? 'animate-spin' : ''}`} />
                <span>{loadingAiStats ? 'Refreshing...' : 'Refresh Metrics'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
              {[
                { label: 'Questions Solved', value: String(aiUsageStats?.totalQuestionsSolved ?? 0) },
                { label: 'Images Generated', value: String(imageEngineStats.totalGenerated) },
                { label: 'Images Edited', value: String(imageEngineStats.totalEdited) },
                { label: 'Total Tokens', value: (aiUsageStats?.totalTokens ?? 0).toLocaleString() },
                { label: 'Est. API Cost', value: `$${(aiUsageStats?.estimatedCostUsd ?? 0).toFixed(4)}` },
                {
                  label: 'Server Queue',
                  value: `${aiUsageStats?.activeConcurrency ?? 0}/${aiUsageStats?.maxConcurrency ?? 6} (${aiUsageStats?.queuedRequests ?? 0} queued)`,
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {kpi.label}
                  </p>
                  <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white mt-1 truncate">
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            {aiUsageStats && (
              <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                <span className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 tabular-nums">
                  Cache Hits: {aiUsageStats.cacheHits ?? 0} • Avg Latency: {aiUsageStats.avgLatencyMs ?? 0}ms • Failures: {aiUsageStats.totalFailures ?? 0}
                </span>
                {aiUsageStats.perModel.map((m) => (
                  <span
                    key={m.model}
                    className="px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 tabular-nums"
                  >
                    {m.model}: {m.requests} reqs • {m.totalTokens.toLocaleString()} tok • ${m.estimatedCostUsd.toFixed(4)}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION: SECURITY SETTINGS */}
      {activeTab === 'security' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  <span>Security Posture &amp; Role-Based Access Control</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Server-verified Super Admin authorization, API secret isolation, and Cloud Firestore per-user rule enforcement.
                </p>
              </div>
              <span className="px-3 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                RBAC Enforced
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="font-extrabold text-slate-900 dark:text-white">API Key Isolation</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  All Gemini, Hugging Face, OpenAI, and Stability keys are strictly stored server-side and never sent to browsers.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="font-extrabold text-slate-900 dark:text-white">Firestore Rules &amp; Storage</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  User documents, image creations, and chat attachments require matching UID ownership or verified Super Admin token.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <p className="font-extrabold text-slate-900 dark:text-white">
                  Open Fair-Play Reports ({gameReports.filter((r) => r.status === 'open').length})
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Review player behavior reports in Content Management &rarr; Gaming Zone.
                </p>
              </div>
            </div>
          </section>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-500" />
                <span>Persistent Administrative Activity Audit Trail ({adminLogs.length})</span>
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">
                Immutable Cloud Firestore Ledger (`adminLogs`)
              </span>
            </div>

            <div className="space-y-3 font-mono text-xs max-h-96 overflow-y-auto">
              {adminLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800"
                >
                  <div className="space-y-0.5">
                    <span className="text-slate-800 dark:text-slate-200 font-bold">{log.action}</span>
                    {log.reason && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 font-sans">
                        Reason: {log.reason}
                      </p>
                    )}
                    <p className="text-[10px] text-slate-400 font-sans">By {log.admin}</p>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">{log.time}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: SYSTEM STATUS */}
      {activeTab === 'system_status' && (() => {
        const activeImgProvider = imageProviders.find(
          (p) => p.providerId === imageAdminConfig.activeProviderId
        );
        const subsystemCards = computeSubsystemHealthSummaries({
          loading: loadingSystemStatus,
          backendReachable: Boolean(systemRuntimeStats),
          firestoreConnected,
          firebaseConfigured: systemRuntimeStats?.firebaseConfigured ?? true,
          adminAuthenticated: Boolean(isAuthenticated && isAdmin),
          openAiStatus: openAiRuntimeStatus,
          openAiModel: openAiRuntimeModel,
          multiAiConfigured: multiAiHealthMeta.multiAiConfigured,
          activeAiProviderLabel: multiAiHealthMeta.activeAiProviderLabel,
          activeAiModel: openAiRuntimeModel,
          geminiConfigured: multiAiHealthMeta.geminiConfigured,
          huggingFaceConfigured: multiAiHealthMeta.huggingFaceConfigured,
          imageGenerationEnabled: imageAdminConfig.imageGenerationEnabled,
          imageProviderConfigured: activeImgProvider ? activeImgProvider.configured : undefined,
          imageModel: imageAdminConfig.activeModel,
          videoActiveCount: videoQueueSnapshot.activeCount,
          videoMaxConcurrent: videoQueueSnapshot.maxConcurrent,
          videoQueuedCount: videoQueueSnapshot.queuedCount,
          videoDailyLimit,
        });

        return (
          <div data-testid="admin-system-status-panel" className="space-y-6">
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Server className="w-4 h-4 text-indigo-600" />
                    <span>Runtime &amp; Platform Health</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Live backend process health, Node runtime, memory allocation, Firestore probe, and active queues.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="admin-refresh-health-btn"
                  onClick={handleRefreshAllSystemHealth}
                  disabled={loadingSystemStatus}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingSystemStatus ? 'animate-spin' : ''}`} />
                  <span>{loadingSystemStatus ? 'Refreshing...' : 'Refresh Health'}</span>
                </button>
              </div>

              {systemStatusError && (
                <div
                  data-testid="admin-system-status-error"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{systemStatusError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshAllSystemHealth}
                    className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-900/60 hover:bg-rose-200 text-rose-800 dark:text-rose-200 font-bold shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                {[
                  {
                    label: 'Server Uptime',
                    value: loadingSystemStatus && !systemRuntimeStats
                      ? 'Checking...'
                      : systemRuntimeStats
                      ? formatUptimeDuration(systemRuntimeStats.uptimeSec)
                      : 'Unavailable',
                  },
                  {
                    label: 'Memory (RSS / Heap)',
                    value: loadingSystemStatus && !systemRuntimeStats
                      ? 'Checking...'
                      : systemRuntimeStats
                      ? `${systemRuntimeStats.memoryRssMb} / ${systemRuntimeStats.heapUsedMb} MB`
                      : 'Unavailable',
                  },
                  {
                    label: 'Active Chat Jobs',
                    value: systemRuntimeStats ? String(systemRuntimeStats.activeChatJobs) : '0',
                  },
                  {
                    label: 'Diagnostic Events',
                    value: String(
                      Math.max(
                        systemDiagnostics.length,
                        systemRuntimeStats?.recentDiagnosticsCount ?? 0
                      )
                    ),
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {stat.label}
                    </p>
                    <p className="text-base font-black text-slate-900 dark:text-white mt-1 truncate">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                {subsystemCards.map((card) => {
                  const badgeClass =
                    card.tone === 'healthy'
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : card.tone === 'setup_pending'
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                      : card.tone === 'degraded'
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200';
                  return (
                    <div
                      key={card.id}
                      data-testid={`subsystem-card-${card.id}`}
                      className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {card.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {card.detail}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${badgeClass}`}
                      >
                        {card.statusLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Diagnostic Events Log Viewer */}
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-indigo-600" />
                    <span>Diagnostic Events Log</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Recent server-side route errors and upstream diagnostic events (secrets automatically redacted).
                  </p>
                </div>
                {systemDiagnostics.length > 0 && (
                  <button
                    type="button"
                    data-testid="admin-clear-diagnostics-btn"
                    onClick={() => void handleClearSystemDiagnostics()}
                    disabled={clearingDiagnostics}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-xs font-bold text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{clearingDiagnostics ? 'Clearing...' : 'Clear Logs'}</span>
                  </button>
                )}
              </div>

              {systemDiagnostics.length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>No active runtime diagnostic errors recorded.</span>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {systemDiagnostics.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-extrabold text-[10px]">
                            {entry.code} (HTTP {entry.status})
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            {entry.route}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-500 tabular-nums">
                          {new Date(entry.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{entry.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <AdminApiIntegrationCenter
              refreshTrigger={systemRefreshTick}
              onStatusUpdated={() => void loadNaroxaAdminConfigAndStatus()}
            />
          </div>
        );
      })()}

      {/* 1. ADMIN IMAGE MANAGEMENT */}
      {activeTab === 'images' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Upload className="w-4 h-4 text-indigo-600" />
                <span>{editingImage ? 'Edit Image Details' : 'Upload Image to Gallery'}</span>
              </h3>
              {editingImage && (
                <button
                  type="button"
                  onClick={resetImageForm}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              )}
            </div>

            <form onSubmit={handleImageSubmit} className="space-y-3 text-xs">
              {!editingImage && (
                <div>
                  <label className="font-bold text-slate-500 block mb-1">
                    Select Image (JPG, JPEG, PNG, WEBP • max 10 MB)
                  </label>
                  <input
                    ref={imgFileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleImageFileSelect}
                  />
                  <button
                    type="button"
                    onClick={() => imgFileInputRef.current?.click()}
                    className="w-full py-3 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-indigo-500 text-slate-700 dark:text-slate-200 font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-indigo-500" />
                    <span>{imgFile ? 'Choose Another Image' : 'Browse Device Gallery / Computer'}</span>
                  </button>
                </div>
              )}

              {/* Pre-Publish Preview */}
              {(imgPreviewUrl || editingImage) && (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                  <img
                    src={imgPreviewUrl || editingImage?.imageUrl}
                    alt={imgTitle || 'Preview'}
                    className="w-full h-40 object-cover"
                  />
                  <div className="px-3 py-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="truncate pr-2 font-mono">
                      {imgFile ? imgFile.name : editingImage?.fileName}
                    </span>
                    <span className="shrink-0 font-bold">
                      {imgFile ? formatReadableFileSize(imgFile.size) : editingImage?.fileSize}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-500 block mb-1">Image Title</label>
                <input
                  type="text"
                  required
                  value={imgTitle}
                  onChange={(e) => setImgTitle(e.target.value)}
                  placeholder="e.g. Ray Diagram for Concave Mirror"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Class / Track</label>
                  <select
                    value={imgClass}
                    onChange={(e) => setImgClass(e.target.value as AcademicTrack | '')}
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-semibold text-slate-900 dark:text-slate-100"
                  >
                    <option value="">All Classes</option>
                    {CLASS_TRACK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Subject</label>
                  <select
                    value={imgSubject}
                    onChange={(e) => setImgSubject(e.target.value as SubjectId | '')}
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {canonicalSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Chapter (CISCE)</label>
                  <input
                    type="text"
                    list="admin-img-chapters"
                    value={imgChapter}
                    onChange={(e) => setImgChapter(e.target.value)}
                    placeholder="Select or type chapter..."
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100"
                  />
                  <datalist id="admin-img-chapters">
                    {getChaptersForClassAndSubject(
                      CHAPTERS_DATA,
                      imgClass || 'all',
                      (imgSubject || 'all') as SubjectId | 'all'
                    ).map((ch) => (
                      <option key={ch.id} value={ch.title} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Topic (Optional)</label>
                  <input
                    type="text"
                    value={imgTopic}
                    onChange={(e) => setImgTopic(e.target.value)}
                    placeholder="e.g. Refraction"
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-500 block mb-1">Description</label>
                <textarea
                  rows={3}
                  value={imgDesc}
                  onChange={(e) => setImgDesc(e.target.value)}
                  placeholder="Describe what students will learn from this visual or diagram..."
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={imgIsPublished}
                  onChange={(e) => setImgIsPublished(e.target.checked)}
                  className="accent-emerald-600 rounded"
                />
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  Publish immediately to Users&apos; Image Gallery
                </span>
              </label>

              {imgUploadPct !== null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    <span>Uploading &amp; publishing image to Cloud...</span>
                    <span>{imgUploadPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-200"
                      style={{ width: `${imgUploadPct}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={imgUploadPct !== null}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                {editingImage
                  ? 'Save Image Changes'
                  : imgIsPublished
                  ? 'Upload & Publish Image'
                  : 'Upload as Unpublished Draft'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                Uploaded Cloud Images (
                {
                  adminImages.filter((i) => matchesAdminClassFilter(i.classLevel)).length
                }
                )
              </h3>
              <span className="text-[11px] text-slate-400">
                Only published images appear inside their Class + Subject
              </span>
            </div>

            {adminImages.filter((i) => matchesAdminClassFilter(i.classLevel)).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 space-y-1">
                <ImageIcon className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                <p>No images found for this class filter.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[620px] overflow-y-auto pr-1">
                {adminImages
                  .filter((i) => matchesAdminClassFilter(i.classLevel))
                  .map((img) => (
                  <div
                    key={img.id}
                    className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-col justify-between"
                  >
                    <div>
                      <img
                        src={img.imageUrl}
                        alt={img.title}
                        className="w-full h-36 object-cover bg-slate-200 dark:bg-slate-800"
                      />
                      <div className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tabular-nums">
                          <span
                            className={
                              img.isPublished
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {img.isPublished ? 'Published' : 'Draft (Hidden)'}
                          </span>
                          <span className="text-slate-400">
                            {img.uploadedAt} • {img.fileSize}
                          </span>
                        </div>
                        <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100 line-clamp-1">
                          {img.title}
                        </h4>
                        {img.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {img.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-3.5 py-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => handleToggleImagePublish(img)}
                        className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                      >
                        {img.isPublished ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Unpublish</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditImage(img)}
                          title="Edit image details"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteImageId === img.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteImage(img)}
                              className="px-2 py-1 rounded-md bg-rose-600 text-white font-bold text-[10px] cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteImageId(null)}
                              className="px-2 py-1 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[10px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteImageId(img.id)}
                            title="Delete image"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. ADMIN PDF MANAGEMENT */}
      {activeTab === 'pdfs' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Upload className="w-4 h-4 text-rose-500" />
                <span>{editingPdf ? 'Edit PDF Information' : 'Upload PDF Document'}</span>
              </h3>
              {editingPdf && (
                <button
                  type="button"
                  onClick={resetPdfForm}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              )}
            </div>

            <form onSubmit={handlePdfSubmit} className="space-y-3 text-xs">
              {!editingPdf && (
                <div>
                  <label className="font-bold text-slate-500 block mb-1">
                    Select PDF File (.pdf • max 25 MB)
                  </label>
                  <input
                    ref={pdfFileInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={handlePdfFileSelect}
                  />
                  <button
                    type="button"
                    onClick={() => pdfFileInputRef.current?.click()}
                    className="w-full py-3 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-rose-500 text-slate-700 dark:text-slate-200 font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-rose-500" />
                    <span>{pdfFile ? 'Change Selected PDF' : 'Choose PDF from Device'}</span>
                  </button>
                </div>
              )}

              {/* Pre-Publish PDF Info Preview */}
              {(pdfFile || editingPdf) && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[11px] text-rose-600 dark:text-rose-400 uppercase">
                      PDF Ready
                    </span>
                    <span className="font-mono text-[11px] font-bold text-slate-500 tabular-nums">
                      {pdfFile ? formatReadableFileSize(pdfFile.size) : editingPdf?.fileSize}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate">
                    {pdfFile ? pdfFile.name : editingPdf?.fileName}
                  </p>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-500 block mb-1">PDF Title</label>
                <input
                  type="text"
                  required
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  placeholder="e.g. Electrostatics Complete Formula Handbook"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Subject</label>
                  <select
                    value={pdfSubject}
                    onChange={(e) => setPdfSubject(e.target.value as SubjectId)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Class / Track</label>
                  <select
                    value={pdfClass}
                    onChange={(e) => setPdfClass(e.target.value as AdminPdf['classLevel'])}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {CLASS_TRACK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="font-bold text-slate-500 block mb-1">Chapter Name (CISCE)</label>
                  <input
                    type="text"
                    required
                    list="admin-pdf-chapters"
                    value={pdfChapter}
                    onChange={(e) => setPdfChapter(e.target.value)}
                    placeholder="Select or type chapter..."
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100 font-semibold"
                  />
                  <datalist id="admin-pdf-chapters">
                    {getChaptersForClassAndSubject(CHAPTERS_DATA, pdfClass, pdfSubject).map((ch) => (
                      <option key={ch.id} value={ch.title} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Board</label>
                  <div className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-bold text-indigo-600 dark:text-indigo-400 text-center">
                    ICSE
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-500 block mb-1">Description</label>
                <textarea
                  rows={3}
                  value={pdfDesc}
                  onChange={(e) => setPdfDesc(e.target.value)}
                  placeholder="Summary of chapters, derivations, or practice sheets inside this PDF..."
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pdfIsPublished}
                  onChange={(e) => setPdfIsPublished(e.target.checked)}
                  className="accent-emerald-600 rounded"
                />
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  Publish immediately to PDF Library
                </span>
              </label>

              {pdfUploadPct !== null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                    <span>Uploading &amp; publishing PDF to Cloud...</span>
                    <span>{pdfUploadPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-rose-600 transition-all duration-200"
                      style={{ width: `${pdfUploadPct}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={pdfUploadPct !== null}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                {editingPdf
                  ? 'Save PDF Details'
                  : pdfIsPublished
                  ? 'Upload & Publish PDF'
                  : 'Upload as Unpublished Draft'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                Cloud PDF Documents (
                {
                  adminPdfs.filter((p) => matchesAdminClassFilter(p.classLevel)).length
                }
                )
              </h3>
              <span className="text-[11px] text-slate-400">
                Publish, unpublish, replace with updated version, or delete
              </span>
            </div>

            {adminPdfs.filter((p) => matchesAdminClassFilter(p.classLevel)).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 space-y-1">
                <FileText className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                <p>No PDFs found for this class filter.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                {adminPdfs
                  .filter((p) => matchesAdminClassFilter(p.classLevel))
                  .map((pdf) => {
                  const isBeingReplaced = replacingPdfTarget?.id === pdf.id && replacingPct !== null;
                  return (
                    <div
                      key={pdf.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-3 text-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tabular-nums">
                            <span
                              className={
                                pdf.isPublished
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {pdf.isPublished ? 'Published' : 'Draft (Hidden)'}
                            </span>
                            <span className="text-indigo-600 dark:text-indigo-400">
                              {formatTrackBadge(pdf.classLevel)} • {pdf.subjectId.replace('_', ' ')} • {pdf.chapter || 'General'} • ICSE
                            </span>
                            <span className="text-slate-400">
                              v{pdf.version || 1} • {pdf.fileSize} • {pdf.uploadedAt}
                            </span>
                          </div>
                          <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                            {pdf.title}
                          </h4>
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {pdf.fileName}
                          </p>
                          {pdf.description && (
                            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                              {pdf.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {isBeingReplaced && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                            <span>Uploading updated PDF version...</span>
                            <span>{replacingPct}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div
                              className="h-full bg-indigo-600 transition-all duration-200"
                              style={{ width: `${replacingPct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleTogglePdfPublish(pdf)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer whitespace-nowrap"
                          >
                            {pdf.isPublished ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Unpublish</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>Publish</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isBeingReplaced}
                            onClick={() => handleTriggerReplacePdf(pdf)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-indigo-600 dark:text-indigo-400 hover:border-indigo-500 cursor-pointer whitespace-nowrap"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Replace PDF</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPreviewingPdf(pdf)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              downloadPdfFile(pdf.fileUrl, pdf.fileName || pdf.title, {
                                includeUnpublished: true,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditPdf(pdf)}
                            title="Edit PDF metadata"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeletePdfId === pdf.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleConfirmDeletePdf(pdf)}
                                className="px-2 py-1 rounded-md bg-rose-600 text-white font-bold text-[10px] cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePdfId(null)}
                                className="px-2 py-1 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePdfId(pdf.id)}
                              title="Delete PDF"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2B. ADMIN NOTES, HANDWRITTEN NOTES & CHAPTER SUMMARIES */}
      {activeTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-600" />
                <span>{editingNote ? 'Edit Study Note' : 'Publish Note / Summary'}</span>
              </h3>
              {editingNote && (
                <button
                  type="button"
                  onClick={resetNoteForm}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              )}
            </div>

            <form onSubmit={handleNoteSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-500 block mb-1">Content Type</label>
                <select
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as AdminNoteType)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-semibold text-slate-900 dark:text-slate-100"
                >
                  <option value="text_note">Text Study Note</option>
                  <option value="chapter_summary">Chapter Summary</option>
                  <option value="handwritten_note">Handwritten Note (Scan / PDF)</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-500 block mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="e.g. Force & Pressure Revision Summary"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Class / Track</label>
                  <select
                    value={noteClass}
                    onChange={(e) => setNoteClass(e.target.value as AcademicTrack)}
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {CLASS_TRACK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Subject</label>
                  <select
                    value={noteSubject}
                    onChange={(e) => setNoteSubject(e.target.value as SubjectId)}
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Chapter (CISCE)</label>
                  <input
                    type="text"
                    required
                    list="admin-note-chapters"
                    value={noteChapter}
                    onChange={(e) => setNoteChapter(e.target.value)}
                    placeholder="Select or type chapter..."
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100"
                  />
                  <datalist id="admin-note-chapters">
                    {getChaptersForClassAndSubject(CHAPTERS_DATA, noteClass, noteSubject).map((ch) => (
                      <option key={ch.id} value={ch.title} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Topic</label>
                  <input
                    type="text"
                    value={noteTopic}
                    onChange={(e) => setNoteTopic(e.target.value)}
                    placeholder="e.g. Pitch & Loudness"
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {!editingNote && (
                <div>
                  <label className="font-bold text-slate-500 block mb-1">
                    {noteType === 'handwritten_note'
                      ? 'Handwritten File (PDF or JPG/PNG/WEBP)'
                      : 'Optional Attachment (PDF or Image)'}
                  </label>
                  <input
                    ref={noteFileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleNoteFileSelect}
                  />
                  <button
                    type="button"
                    onClick={() => noteFileInputRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-indigo-500 text-slate-700 dark:text-slate-200 font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-indigo-500" />
                    <span className="truncate">
                      {noteFile ? noteFile.name : 'Choose PDF or Handwritten Image'}
                    </span>
                  </button>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-500 block mb-1">
                  Note Content / Summary (Markdown &amp; LaTeX supported)
                </label>
                <textarea
                  rows={5}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write concise study notes, key definitions, or formulas (e.g. $P = F/A$)..."
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noteIsPublished}
                  onChange={(e) => setNoteIsPublished(e.target.checked)}
                  className="accent-emerald-600 rounded"
                />
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  Publish immediately to Students
                </span>
              </label>

              {noteUploadPct !== null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    <span>Uploading &amp; publishing attachment to Cloud...</span>
                    <span>{noteUploadPct}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-200"
                      style={{ width: `${noteUploadPct}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={noteUploadPct !== null}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                {editingNote
                  ? 'Save Note Changes'
                  : noteIsPublished
                  ? 'Publish Study Note'
                  : 'Save Note as Draft'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                Published &amp; Draft Notes (
                {
                  adminNotes.filter((n) => matchesAdminClassFilter(n.classLevel)).length
                }
                )
              </h3>
              <span className="text-[11px] text-slate-400">
                Students see only published ICSE/JEE notes
              </span>
            </div>

            {adminNotes.filter((n) => matchesAdminClassFilter(n.classLevel)).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 space-y-1">
                <BookOpen className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                <p>No notes, handwritten scans, or chapter summaries for this class filter.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                {adminNotes
                  .filter((n) => matchesAdminClassFilter(n.classLevel))
                  .map((note) => (
                  <div
                    key={note.id}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tabular-nums">
                        <span
                          className={
                            note.isPublished
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {note.isPublished ? 'Published' : 'Draft'}
                        </span>
                        <span className="text-indigo-600 dark:text-indigo-400">
                          {note.noteType.replace('_', ' ')} • {formatTrackBadge(note.classLevel)} • {note.subjectId.replace('_', ' ')}
                        </span>
                        <span className="text-slate-400">
                          {note.chapter} {note.topic ? `› ${note.topic}` : ''} • {note.uploadedAt}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleNotePublish(note)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
                        >
                          {note.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{note.isPublished ? 'Unpublish' : 'Publish'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditNote(note)}
                          title="Edit note"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteNoteId === note.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteNote(note)}
                              className="px-2 py-1 rounded-md bg-rose-600 text-white font-bold text-[10px] cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteNoteId(null)}
                              className="px-2 py-1 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[10px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteNoteId(note.id)}
                            title="Delete note"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      {note.title}
                    </h4>
                    {note.content && (
                      <p className="text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                        {note.content}
                      </p>
                    )}
                    {note.attachmentUrl && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              if (
                                note.mimeType === 'application/pdf' ||
                                note.fileName?.toLowerCase().endsWith('.pdf')
                              ) {
                                await downloadPdfFile(
                                  note.attachmentUrl!,
                                  note.fileName || note.title,
                                  { includeUnpublished: true }
                                );
                              } else {
                                const res = await resolveMediaPlayableUrl(note.attachmentUrl!, {
                                  includeUnpublished: true,
                                });
                                if (res.url) {
                                  const link = document.createElement('a');
                                  link.href = res.url;
                                  link.target = '_blank';
                                  link.rel = 'noopener noreferrer';
                                  link.click();
                                }
                              }
                            } catch (err: any) {
                              showError(err?.message || 'Unable to open note attachment.');
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{note.fileName || 'Open Attachment'} ({note.fileSize || 'File'})</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2C. ICSE SYLLABUS & CHAPTER MANAGEMENT OVERVIEW (Classes 8, 9 & 10) */}
      {activeTab === 'syllabus' && (
        <div className="space-y-5">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                  Official CISCE Syllabus &amp; Chapter Matrix (Classes 8, 9 &amp; 10)
                </h3>
                <p className="text-xs text-slate-400">
                  Browse every official ICSE chapter across all 10 subjects and jump directly to uploading PDFs, Images, or Notes.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(['8', '9', '10'] as const).map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => setSyllabusClass(cls)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      syllabusClass === cls
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    Class {cls} ICSE
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {canonicalSubjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSyllabusSubject(sub.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    syllabusSubject === sub.id
                      ? 'bg-slate-900 dark:bg-indigo-500 text-white'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {getChaptersForClassAndSubject(CHAPTERS_DATA, syllabusClass, syllabusSubject).map((ch, idx) => {
              const chKey = ch.title.trim().toLowerCase();
              const imgCount = adminImages.filter(
                (i) => i.classLevel === syllabusClass && i.subjectId === syllabusSubject && (i.chapter || '').toLowerCase() === chKey
              ).length;
              const pdfCount = adminPdfs.filter(
                (p) => p.classLevel === syllabusClass && p.subjectId === syllabusSubject && (p.chapter || '').toLowerCase() === chKey
              ).length;
              const noteCount = adminNotes.filter(
                (n) => n.classLevel === syllabusClass && n.subjectId === syllabusSubject && (n.chapter || '').toLowerCase() === chKey
              ).length;

              return (
                <div
                  key={ch.id}
                  className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">
                        Chapter {idx + 1} • Class {syllabusClass} ICSE
                      </span>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5">
                        {ch.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {ch.description}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 shrink-0">
                      {ch.topics.length} Topics
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                      {pdfCount} PDFs
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold">
                      {noteCount} Notes
                    </span>
                    <span className="px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-bold">
                      {imgCount} Images
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => jumpToUploadForChapter('pdfs', syllabusClass, syllabusSubject, ch.title)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white font-bold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Upload PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToUploadForChapter('notes', syllabusClass, syllabusSubject, ch.title)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white font-bold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Note</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToUploadForChapter('images', syllabusClass, syllabusSubject, ch.title)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white font-bold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Upload Image</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Admin-Only Notice Management */}
      {activeTab === 'notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Bell className="w-4 h-4 text-purple-600" />
                {editingNoticeId ? 'Edit Notice' : 'Create New Notice'}
              </h3>
              {editingNoticeId && (
                <button
                  onClick={resetNoticeForm}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <form onSubmit={handleSaveNoticeSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-500 block mb-1">Notice Title</label>
                <input
                  type="text"
                  required
                  value={notTitle}
                  onChange={(e) => setNotTitle(e.target.value)}
                  placeholder="e.g. Updated Chemistry Practical Schedule"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Category</label>
                  <select
                    value={notCategory}
                    onChange={(e) => setNotCategory(e.target.value as NoticeCategory)}
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
                  >
                    <option value="Academic">Academic</option>
                    <option value="Important">Important</option>
                    <option value="Announcement">Announcement</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Priority</label>
                  <select
                    value={notPriority}
                    onChange={(e) => setNotPriority(e.target.value as any)}
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-500 block mb-1">Publication Date</label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    required
                    value={notPublishedAt}
                    onChange={(e) => setNotPublishedAt(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-500 block mb-1">Notice Description</label>
                <textarea
                  rows={4}
                  required
                  value={notContent}
                  onChange={(e) => setNotContent(e.target.value)}
                  placeholder="Write clear official instructions or academic updates for students..."
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="font-bold text-slate-500 block mb-1">Notice Image (Optional)</label>
                <input
                  ref={noticeFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleNoticeImageUpload}
                />
                {notImageUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    <img src={notImageUrl} alt="Notice attachment" className="w-full h-32 object-cover" />
                    <button
                      type="button"
                      onClick={() => setNotImageUrl(undefined)}
                      className="absolute top-2 right-2 p-1 rounded-full bg-slate-900/70 text-white hover:bg-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={uploadingNoticeImg}
                    onClick={() => noticeFileRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-indigo-400 text-slate-600 dark:text-slate-300 font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <ImageIcon className="w-4 h-4 text-indigo-500" />
                    <span>{uploadingNoticeImg ? 'Processing image...' : 'Upload Notice Image'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notIsPinned}
                    onChange={(e) => setNotIsPinned(e.target.checked)}
                    className="accent-amber-500 rounded"
                  />
                  <span className="font-bold text-slate-700 dark:text-slate-200">Pin Important</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notIsPublished}
                    onChange={(e) => setNotIsPublished(e.target.checked)}
                    className="accent-emerald-600 rounded"
                  />
                  <span className="font-bold text-slate-700 dark:text-slate-200">Published</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingNotice || uploadingNoticeImg}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white font-bold text-xs shadow-md transition-all disabled:opacity-50"
              >
                {savingNotice
                  ? 'Saving Notice...'
                  : editingNoticeId
                  ? 'Save Notice Changes'
                  : notIsPublished
                  ? 'Create & Publish Notice'
                  : 'Save as Unpublished Draft'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                All Notices ({sortedAdminNotices.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Pinned notices appear first on student dashboards
              </span>
            </div>

            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {sortedAdminNotices.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 rounded-2xl border text-xs space-y-2.5 ${
                    n.isPinned
                      ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-300/60 dark:border-amber-800/60'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {n.isPinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-black uppercase">
                          <Pin className="w-3 h-3" />
                          Pinned
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                          n.isPublished !== false
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {n.isPublished !== false ? 'Published' : 'Draft'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-600 text-white uppercase">
                        {n.category}
                      </span>
                      <span className="text-[11px] text-slate-400 font-semibold tabular-nums">
                        {n.publishedAt}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleToggleNoticePin(n)}
                        title={n.isPinned ? 'Unpin notice' : 'Pin important notice'}
                        className={`p-1.5 rounded-lg transition-colors ${
                          n.isPinned
                            ? 'bg-amber-500 text-white'
                            : 'text-slate-400 hover:text-amber-500 hover:bg-slate-200/60 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleToggleNoticePublish(n)}
                        title={n.isPublished !== false ? 'Unpublish notice' : 'Publish notice'}
                        className={`p-1.5 rounded-lg transition-colors ${
                          n.isPublished !== false
                            ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                            : 'text-slate-400 hover:text-emerald-500 hover:bg-slate-200/60 dark:hover:bg-slate-700'
                        }`}
                      >
                        {n.isPublished !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => startEditNotice(n)}
                        title="Edit notice"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteNoticeItem(n.id)}
                        title="Delete notice"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    {n.imageUrl && (
                      <img
                        src={n.imageUrl}
                        alt={n.title}
                        className="w-full sm:w-28 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    )}
                    <div className="flex-1">
                      <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                        {n.title}
                      </h4>
                      <p className="text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {n.content}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Quiz & Question Bank Management */}
      {activeTab === 'quizzes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Add Question to Cloud Firestore Question Bank */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600" />
                <span>Add Question to Cloud Bank</span>
              </h3>

              <form onSubmit={handleAddBankQuestionSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Class / Track</label>
                    <select
                      value={qClass}
                      onChange={(e) => {
                        setQClass(e.target.value as AcademicTrack);
                        setQChapter('');
                      }}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold outline-none"
                    >
                      {CLASS_TRACK_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Subject</label>
                    <select
                      value={qSubject}
                      onChange={(e) => {
                        setQSubject(e.target.value as SubjectId);
                        setQChapter('');
                      }}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold outline-none"
                    >
                      {canonicalSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Chapter</label>
                    <input
                      type="text"
                      list="admin-quiz-chapters"
                      value={qChapter}
                      onChange={(e) => setQChapter(e.target.value)}
                      placeholder="Select or type chapter..."
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
                    />
                    <datalist id="admin-quiz-chapters">
                      {getChaptersForClassAndSubject(CHAPTERS_DATA, qClass, qSubject).map((c) => (
                        <option key={c.id} value={c.title} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Difficulty</label>
                    <select
                      value={qDifficulty}
                      onChange={(e) => setQDifficulty(e.target.value as Question['difficulty'])}
                      className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold outline-none"
                    >
                      <option value="Basic">Basic</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="JEE Advanced">JEE Advanced</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-500 block mb-1">Question Text</label>
                  <textarea
                    rows={3}
                    required
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    placeholder="Enter question statement (LaTeX $...$ supported)..."
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-500 block">Options &amp; Correct Choice</label>
                  {qOptions.map((optVal, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correctOpt"
                        checked={qCorrectIdx === idx}
                        onChange={() => setQCorrectIdx(idx)}
                        aria-label={`Mark option ${idx + 1} as correct`}
                      />
                      <input
                        type="text"
                        required
                        value={optVal}
                        onChange={(e) => {
                          const next: [string, string, string, string] = [...qOptions] as [string, string, string, string];
                          next[idx] = e.target.value;
                          setQOptions(next);
                        }}
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        className="flex-1 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="font-bold text-slate-500 block mb-1">Explanation</label>
                  <textarea
                    rows={2}
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="Step-by-step explanation for students after quiz submission..."
                    className="w-full p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingQuestion}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {savingQuestion ? 'Saving Question...' : 'Save & Publish Question'}
                </button>
              </form>
            </div>

            {/* Question Bank Browser */}
            <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                  Active Question Bank (
                  {
                    bankQuestions.filter((q) => matchesAdminClassFilter(q.classLevel)).length
                  }{' '}
                  Questions)
                </h3>
                <span className="text-[11px] text-slate-400">
                  Used dynamically by subject &amp; chapter Quiz Arena
                </span>
              </div>

              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {bankQuestions
                  .filter((q) => matchesAdminClassFilter(q.classLevel))
                  .slice(0, 60)
                  .map((q) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                          <span>{formatTrackBadge(q.classLevel)}</span>
                          <span>•</span>
                          <span>{q.subjectId.replace('_', ' ')}</span>
                          <span>•</span>
                          <span>{q.chapterTitle}</span>
                          <span className="text-slate-400">({q.difficulty})</span>
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                          {q.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteBankQuestionItem(q.id)}
                        title="Delete question"
                        className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 tabular-nums">
              Configured Quiz Templates ({quizzes.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {quizzes.map((q) => (
                <div
                  key={q.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-slate-100">{q.title}</h4>
                    <p className="text-slate-400 mt-0.5 tabular-nums">
                      Class {q.classLevel} • {q.subjectId} • {q.questions.length} items
                    </p>
                  </div>
                  <button
                    onClick={() => deleteQuiz(q.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. User Accounts Management & Security */}
      {activeTab === 'users' && (() => {
        const filteredUsers = filterAdminAccounts(studentsList, {
          searchQuery: userSearchQuery,
          statusFilter: userStatusFilter,
        });
        const totalActive = studentsList.filter((u) => u.accountStatus === 'active').length;
        const totalSuspended = studentsList.filter((u) => u.accountStatus === 'suspended').length;
        const totalRemoved = studentsList.filter((u) => u.accountStatus === 'removed').length;
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const recent7d = studentsList.filter((u) => (u.createdAtMs || 0) >= sevenDaysAgo).length;

        return (
          <div className="space-y-4">
            {/* User KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-[10px] font-bold uppercase text-slate-400">Total Users</p>
                <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">{studentsList.length}</p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50">
                <p className="text-[10px] font-bold uppercase text-emerald-600">Active</p>
                <p className="text-xl font-black text-emerald-600 mt-0.5">{totalActive}</p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50">
                <p className="text-[10px] font-bold uppercase text-amber-600">Suspended</p>
                <p className="text-xl font-black text-amber-600 mt-0.5">{totalSuspended}</p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50">
                <p className="text-[10px] font-bold uppercase text-rose-600">Removed</p>
                <p className="text-xl font-black text-rose-600 mt-0.5">{totalRemoved}</p>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/50">
                <p className="text-[10px] font-bold uppercase text-indigo-600">Recent (7d)</p>
                <p className="text-xl font-black text-indigo-600 mt-0.5">{recent7d}</p>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">
                    Registered Accounts &amp; Moderation ({filteredUsers.length} of {studentsList.length})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Search, filter, temporarily suspend, remove, restore, or permanently purge user records
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadRegisteredAccounts}
                  disabled={loadingAccounts || !isAuthenticated}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAccounts ? 'animate-spin' : ''}`} />
                  <span>{loadingAccounts ? 'Refreshing...' : 'Refresh Firestore'}</span>
                </button>
              </div>

              {/* Search & Filter Bar */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search accounts by name, email, or UID"
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    placeholder="Search by Name, Email, or UID..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'active', 'suspended', 'removed'] as AccountStatusFilter[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setUserStatusFilter(st)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold capitalize cursor-pointer transition-colors ${
                        userStatusFilter === st
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-wider font-bold">
                    <tr>
                      <th className="pb-3">Candidate / UID</th>
                      <th className="pb-3">Class / Track</th>
                      <th className="pb-3">Role</th>
                      <th className="pb-3">Tests / XP</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3 text-right">Moderation Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-semibold text-slate-700 dark:text-slate-300">
                    {filteredUsers.map((st) => {
                      const isOwnerAcc = isOwnerSuperAdminEmail(st.email) || st.role === 'super_admin';
                      return (
                        <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 pr-2">
                            <p className="font-bold text-slate-900 dark:text-slate-100">{st.name}</p>
                            <p className="text-[10px] text-slate-400">{st.email}</p>
                            <p className="text-[10px] font-mono text-slate-400/80">{st.id}</p>
                          </td>
                          <td className="py-3">{formatAcademicLevelLabel(st.grade)}</td>
                          <td className="py-3 uppercase text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                            {isOwnerAcc ? 'OWNER ADMIN' : st.role}
                          </td>
                          <td className="py-3 font-mono tabular-nums">
                            <span>{st.testsTaken} Tests</span>
                            <span className="block text-[11px] text-purple-600 dark:text-purple-400">
                              {st.xp} XP
                            </span>
                          </td>
                          <td className="py-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                st.accountStatus === 'active'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                  : st.accountStatus === 'suspended'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              }`}
                            >
                              {st.status}
                            </span>
                            {st.accountStatus !== 'active' && st.suspensionReason && (
                              <p className="text-[10px] text-slate-400 max-w-[180px] truncate mt-0.5" title={st.suspensionReason}>
                                {st.suspensionReason}
                              </p>
                            )}
                            {st.accountStatus === 'suspended' && (
                              <p className="text-[10px] text-amber-600 dark:text-amber-400">
                                {formatSuspensionRemaining(st.suspendedUntilMs)}
                              </p>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            {isOwnerAcc ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold border border-indigo-200 dark:border-indigo-800">
                                <Lock className="w-3 h-3" />
                                Protected Owner
                              </span>
                            ) : (
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {st.accountStatus !== 'active' ? (
                                  <button
                                    type="button"
                                    onClick={() => openUserModerationModal('restore', st)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                                  >
                                    <UserCheck className="w-3 h-3" />
                                    Restore
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openUserModerationModal('suspend', st)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 hover:bg-amber-200 font-bold cursor-pointer"
                                    >
                                      <Clock className="w-3 h-3" />
                                      Suspend
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openUserModerationModal('remove', st)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 font-bold cursor-pointer"
                                    >
                                      <UserX className="w-3 h-3" />
                                      Remove
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openUserModerationModal('delete', st)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Delete
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* User Moderation Confirmation Modal */}
            {userModerationModal && (
              <div
                data-testid="admin-user-moderation-modal"
                className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
              >
                <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-extrabold text-base text-slate-900 dark:text-white">
                        {userModerationModal.action === 'suspend'
                          ? 'Suspend Account'
                          : userModerationModal.action === 'remove'
                          ? 'Remove Account (Soft Archive)'
                          : userModerationModal.action === 'restore'
                          ? 'Restore Account Access'
                          : 'Permanently Delete Account'}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Target: <span className="font-bold">{userModerationModal.target.name}</span> ({userModerationModal.target.email})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUserModerationModal(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {userModerationModal.action === 'delete' && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 leading-relaxed">
                      <strong>Irreversible Action:</strong> Permanently erases this user document plus associated Firestore subcollections (study tasks, sessions, quiz attempts, XP ledger, inventory, friends, studio videos, leaderboard &amp; directory entries).
                    </div>
                  )}

                  {userModerationModal.action === 'suspend' && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block">
                        Suspension Duration
                      </label>
                      <select
                        value={moderationDuration}
                        onChange={(e) => setModerationDuration(e.target.value as SuspensionDurationPreset)}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none"
                      >
                        <option value="24h">24 Hours</option>
                        <option value="7d">7 Days</option>
                        <option value="30d">30 Days</option>
                        <option value="permanent">Permanent (Manual Restore Only)</option>
                      </select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block">
                      {userModerationModal.action === 'restore'
                        ? 'Restoration Note (Optional)'
                        : 'Moderation Reason (Required for Audit Log)'}
                    </label>
                    <textarea
                      rows={3}
                      value={moderationReason}
                      onChange={(e) => setModerationReason(e.target.value)}
                      placeholder="Enter clear moderation note..."
                      className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-indigo-500 resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      disabled={moderationBusy}
                      onClick={() => setUserModerationModal(null)}
                      className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={moderationBusy}
                      onClick={handleConfirmUserModeration}
                      className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white cursor-pointer disabled:opacity-50 ${
                        userModerationModal.action === 'restore'
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : userModerationModal.action === 'suspend'
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      {moderationBusy ? 'Applying...' : 'Confirm Action'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 6. Persistent Administrative Audit Log */}
      {activeTab === 'activity' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-500" />
              <span>Persistent Administrative Activity Audit Trail ({adminLogs.length})</span>
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              Immutable Cloud Firestore Ledger (`adminLogs`)
            </span>
          </div>

          <div className="space-y-3 font-mono text-xs">
            {adminLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800"
              >
                <div className="space-y-0.5">
                  <span className="text-slate-800 dark:text-slate-200 font-bold">{log.action}</span>
                  {log.reason && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 font-sans">
                      Reason: {log.reason}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-400 font-sans">By {log.admin}</p>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0">{log.time}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Admin AI Tools Hub Manager */}
      {activeTab === 'aitools' && <AdminAiToolsPanel onLog={appendLog} />}

      {/* 8. Admin Chat Management */}
      {activeTab === 'chat' && (
        <AdminChatManagementPanel
          directoryUsers={directoryUsers}
          isAuthenticated={isAuthenticated}
          onLog={appendLog}
          onToast={showToast}
          onError={showError}
        />
      )}

      {/* 9. Admin Leaderboard Management */}
      {activeTab === 'leaderboard' && (
        <AdminLeaderboardPanel
          leaderboardEntries={leaderboardEntries}
          isAuthenticated={isAuthenticated}
          onError={showError}
        />
      )}

      {/* 10. Admin XP Store Builder & Management */}
      {activeTab === 'xpstore' && <AdminXpStorePanel />}

      {/* 10b. Admin API & Google Integration Connection Center */}
      {activeTab === 'integrations' && <AdminApiIntegrationCenter />}

      {/* 11. Admin Gaming Zone Room Monitor (Chess, Car Racing & Carrom) */}
      {activeTab === 'gaming' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-bold uppercase text-slate-400">Chess Rooms</p>
              <p className="text-2xl font-black text-amber-500 mt-1">{adminChessRooms.length}</p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-bold uppercase text-slate-400">Car Racing Rooms</p>
              <p className="text-2xl font-black text-rose-500 mt-1">{adminRacingRooms.length}</p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-bold uppercase text-slate-400">Carrom Rooms</p>
              <p className="text-2xl font-black text-cyan-500 mt-1">{adminCarromRooms.length}</p>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-indigo-500" />
              <span>Active Multiplayer Game Rooms</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-wider font-bold">
                  <tr>
                    <th className="pb-3">Game</th>
                    <th className="pb-3">Room Code</th>
                    <th className="pb-3">Host &amp; Players</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {adminChessRooms.map((rm) => (
                    <tr key={`chess_${rm.id}`}>
                      <td className="py-2.5 font-bold text-amber-600 dark:text-amber-400">Chess</td>
                      <td className="py-2.5 font-mono">{rm.roomCode}</td>
                      <td className="py-2.5">
                        {rm.hostName}
                        {rm.guestName ? ` vs ${rm.guestName}` : ' (Waiting)'}
                      </td>
                      <td className="py-2.5 capitalize">{rm.status}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'chessRooms', rm.id));
                            appendLog(`Deleted Chess Room ${rm.roomCode}`);
                            showToast(`Removed Chess room ${rm.roomCode}`);
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {adminRacingRooms.map((rm) => (
                    <tr key={`racing_${rm.id}`}>
                      <td className="py-2.5 font-bold text-rose-600 dark:text-rose-400">Car Racing</td>
                      <td className="py-2.5 font-mono">{rm.roomCode}</td>
                      <td className="py-2.5">
                        {rm.players.map((p) => p.name).join(', ')}
                      </td>
                      <td className="py-2.5 capitalize">{rm.status}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteRacingRoomAdmin(rm.id);
                            appendLog(`Deleted Car Racing Room ${rm.roomCode}`);
                            showToast(`Removed Car Racing room ${rm.roomCode}`);
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {adminCarromRooms.map((rm) => (
                    <tr key={`carrom_${rm.id}`}>
                      <td className="py-2.5 font-bold text-cyan-600 dark:text-cyan-400">Carrom</td>
                      <td className="py-2.5 font-mono">{rm.roomCode}</td>
                      <td className="py-2.5">
                        {rm.players.map((p) => p.name).join(', ')}
                      </td>
                      <td className="py-2.5 capitalize">{rm.status}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCarromRoomAdmin(rm.id);
                            appendLog(`Deleted Carrom Room ${rm.roomCode}`);
                            showToast(`Removed Carrom room ${rm.roomCode}`);
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Player Behavior Reports & Fair-Play Moderation */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-500" />
                <span>Player Behavior Reports &amp; Moderation ({gameReports.length})</span>
              </h3>
              <span className="text-[11px] font-bold text-slate-400">
                Open: {gameReports.filter((r) => r.status === 'open').length}
              </span>
            </div>
            {gameReports.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No multiplayer player behavior reports submitted yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-wider font-bold">
                    <tr>
                      <th className="pb-3">Game / Room</th>
                      <th className="pb-3">Reported Player</th>
                      <th className="pb-3">Reporter</th>
                      <th className="pb-3">Reason</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3 text-right">Moderation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {gameReports.map((rep) => (
                      <tr key={rep.id}>
                        <td className="py-2.5">
                          <span className="font-bold uppercase text-indigo-600 dark:text-indigo-400">
                            {rep.gameType}
                          </span>
                          {rep.roomCode && (
                            <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                              #{rep.roomCode}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 font-bold text-slate-900 dark:text-slate-100">
                          {rep.reportedName}
                        </td>
                        <td className="py-2.5 text-slate-500">{rep.reporterName}</td>
                        <td className="py-2.5 max-w-xs truncate">{rep.reason}</td>
                        <td className="py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              rep.status === 'open'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : rep.status === 'resolved'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {rep.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                          {rep.status === 'open' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  await updateGameReportStatusAdmin(rep.id, 'resolved', user.email);
                                  appendLog(`Resolved fair-play report against ${rep.reportedName}`);
                                  showToast('Report marked resolved.');
                                }}
                                className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] cursor-pointer"
                              >
                                Resolve
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await updateGameReportStatusAdmin(rep.id, 'dismissed', user.email);
                                  appendLog(`Dismissed fair-play report against ${rep.reportedName}`);
                                  showToast('Report dismissed.');
                                }}
                                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[11px] cursor-pointer"
                              >
                                Dismiss
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await suspendUserAccountAdmin(rep.reportedUid, {
                                    reason: `Fair-play moderation: ${rep.reason}`,
                                    durationPreset: '7d',
                                    adminUid: user.uid || user.id || 'admin',
                                    adminEmail: user.email || 'vermasantosh15885@gmail.com',
                                    targetName: rep.reportedName,
                                  });
                                  await updateGameReportStatusAdmin(rep.id, 'resolved', user.email);
                                  setStudentsList((prev) =>
                                    prev.map((s) =>
                                      s.id === rep.reportedUid
                                        ? {
                                            ...s,
                                            accountStatus: 'suspended',
                                            status: 'Suspended',
                                            suspensionReason: `Fair-play moderation: ${rep.reason}`,
                                          }
                                        : s
                                    )
                                  );
                                  appendLog(`Suspended ${rep.reportedName} (7d) following report (${rep.reason})`);
                                  showToast(`${rep.reportedName} suspended for 7 days & report resolved.`);
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                              >
                                Suspend User
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin PDF Preview Modal */}
      {previewingPdf && (
        <div
          onClick={() => setPreviewingPdf(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl h-[85vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 gap-3">
              <div className="min-w-0">
                <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                  {previewingPdf.title}
                </h4>
                <p className="text-[11px] text-slate-400 truncate tabular-nums">
                  {previewingPdf.fileName} • {previewingPdf.fileSize} • v{previewingPdf.version || 1}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {resolvedPreviewPdfUrl && (
                  <a
                    href={resolvedPreviewPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Tab</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() =>
                    downloadPdfFile(previewingPdf.fileUrl, previewingPdf.fileName || previewingPdf.title, {
                      includeUnpublished: true,
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  onClick={() => setPreviewingPdf(null)}
                  aria-label="Close PDF preview"
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-slate-950 flex flex-col">
              {resolvingPreviewPdf ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
                  <span>Loading PDF preview...</span>
                </div>
              ) : previewPdfError ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center text-xs text-rose-500">
                  <AlertCircle className="w-6 h-6" />
                  <p>{previewPdfError}</p>
                </div>
              ) : (
                <iframe
                  src={resolvedPreviewPdfUrl}
                  title={previewingPdf.title}
                  className="flex-1 w-full border-0 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
