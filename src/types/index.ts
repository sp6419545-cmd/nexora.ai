export type UserRole = 'student' | 'teacher' | 'admin';

export type AcademicTrack = '8' | '9' | '10' | '11' | '12' | 'jee_foundation' | 'jee_prep';

export interface UserProfile {
  id: string;
  uid?: string;
  name: string;
  username?: string;
  inviteCode?: string;
  email: string;
  role: UserRole;
  avatar: string;
  photoURL?: string;
  grade: string; // '8' | '9' | '10' | '11' | '12' | 'jee_foundation' | 'jee_prep'
  curriculum: 'ICSE';
  targetExam: 'JEE Advanced' | 'JEE Main' | 'JEE Foundation' | 'ICSE Board' | 'Olympiad';
  registrationCompleted?: boolean;
  xp: number;
  streakDays: number;
  completedChapters: number;
  quizzesTaken: number;
  totalCorrectAnswers?: number;
  totalActivitiesCompleted?: number;
  xpAchievedAtMs?: number;
  accuracy: number;
  dailyStudyGoalMinutes?: number;
  themePreference?: 'light' | 'dark' | 'midnight_aurora' | 'ocean' | 'aurora';
  themeStudio?: ThemeStudioConfig;
  coins?: number;
  gamingStats?: {
    racingWins?: number;
    carromWins?: number;
    runnerBestScore?: number;
    runnerBestDistance?: number;
    footballWins?: number;
    footballGoals?: number;
    footballMatches?: number;
    footballTournamentsWon?: number;
    footballCareerPoints?: number;
    footballCustomization?: Record<string, any>;
    unlockedAchievements?: string[];
    dailyMissionProgress?: Record<string, number>;
    dailyMissionClaimed?: string[];
  };
  createdAt?: string;
  lastLoginAt?: string;
  lastActiveAt?: string;
  lastActiveAtMs?: number;
  lifetimeXp?: number;
  lastPurchaseId?: string;
  equippedRewards?: EquippedRewards;
  accountStatus?: 'active' | 'suspended' | 'removed';
  suspensionReason?: string;
  suspendedUntilMs?: number | null;
  suspendedAt?: string;
  removedAt?: string;
  removedAtMs?: number;
  restoredAt?: string;
}

export type SubjectId =
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'mathematics'
  | 'english_language'
  | 'english_literature'
  | 'hindi'
  | 'computer_science'
  | 'history_civics'
  | 'geography'
  // Backward-compatible legacy subject aliases normalized in UI & queries
  | 'english'
  | 'computer_applications';

export interface SubjectInfo {
  id: SubjectId;
  name: string;
  icon: string;
  color: string;
  totalChapters: number;
  description: string;
}

export interface Topic {
  id: string;
  title: string;
  durationMinutes: number;
  isCompleted?: boolean;
  content: string;
  shortNotes?: string;
  keyFormulas?: string[];
  keyDefinitions?: string[];
}

export interface Chapter {
  id: string;
  classLevel: string; // '8' | '9' | '10' | 'jee_foundation' | 'jee_prep'
  subjectId: SubjectId;
  board?: 'ICSE' | 'JEE';
  title: string;
  description: string;
  topics: Topic[];
  formulaSheet?: string[];
  solvedExamples?: Array<{
    problem: string;
    solution: string;
    difficulty: 'Basic' | 'Intermediate' | 'Advanced';
  }>;
  revisionNotes?: string;
  summary?: string;
  practiceQuestions?: Array<{
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

export interface Question {
  id: string;
  text: string;
  imageUrl?: string;
  options?: string[]; // For MCQs
  correctAnswer: string | number; // Option index or numeric string
  type: 'mcq' | 'numerical' | 'integer';
  marks: number;
  explanation: string;
  difficulty: 'Basic' | 'Intermediate' | 'Advanced' | 'JEE Advanced';
  subjectId: SubjectId;
  classLevel?: string; // '8' | '9' | '10' | '11' | '12'
  chapterId?: string;
  chapterTitle: string;
  tags?: string[];
  year?: number; // e.g., 2023 for PYQ
  examType?: 'JEE Main' | 'JEE Advanced' | 'JEE Foundation' | 'ICSE Board';
  formula?: string;
  sourceRef?: string;
  isPublished?: boolean;
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  subjectId: SubjectId;
  classLevel: string;
  category: 'chapter' | 'subject' | 'daily_challenge' | 'jee_foundation' | 'jee_main' | 'jee_advanced';
  timeLimitMinutes: number;
  totalMarks: number;
  questions: Question[];
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  score: number;
  totalMarks: number;
  accuracy: number;
  percentage?: number;
  correctCount?: number;
  incorrectCount?: number;
  totalQuestions?: number;
  timeTakenSeconds: number;
  date: string;
  answers: Record<string, string | number>;
}

export interface StudyMaterial {
  id: string;
  title: string;
  description: string;
  classLevel: string;
  subjectId: SubjectId;
  chapterTitle: string;
  category: 'Notes' | 'Formula Sheet' | 'PYQ Paper' | 'Mind Map' | 'Worksheet';
  fileType: 'pdf' | 'image' | 'text';
  fileUrl: string;
  pages?: number;
  fileSize: string;
  uploadedAt: string;
  isPublished: boolean;
  downloadsCount: number;
  bookmarked?: boolean;
}

export interface AdminImage {
  id: string;
  title: string;
  description: string;
  subjectId?: SubjectId;
  classLevel?: AcademicTrack;
  chapter?: string;
  topic?: string;
  imageUrl: string;
  storagePath: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/jpg' | 'image/png' | 'image/webp';
  fileSize: string;
  fileSizeBytes: number;
  isPublished: boolean;
  uploadedByUid: string;
  uploadedByEmail?: string;
  uploadedAt: string; // YYYY-MM-DD
  uploadedAtMs: number;
  updatedAt: string;
}

export interface AdminPdf {
  id: string;
  title: string;
  subjectId: SubjectId;
  classLevel: AcademicTrack;
  board: 'ICSE';
  chapter: string;
  description: string;
  fileUrl: string;
  storagePath: string;
  fileName: string;
  fileSize: string;
  fileSizeBytes: number;
  isPublished: boolean;
  version: number;
  uploadedByUid: string;
  uploadedByEmail?: string;
  uploadedAt: string; // YYYY-MM-DD
  uploadedAtMs: number;
  updatedAt: string;
}

export type AdminNoteType = 'text_note' | 'chapter_summary' | 'handwritten_note';

export interface AdminNote {
  id: string;
  title: string;
  noteType: AdminNoteType;
  subjectId: SubjectId;
  classLevel: AcademicTrack;
  board: 'ICSE';
  chapter: string;
  topic: string;
  content: string;
  attachmentUrl?: string;
  storagePath?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: string;
  fileSizeBytes?: number;
  isPublished: boolean;
  uploadedByUid: string;
  uploadedByEmail?: string;
  uploadedAt: string; // YYYY-MM-DD
  uploadedAtMs: number;
  updatedAt: string;
}

export type XpActivityType =
  | 'correct_answer'
  | 'quiz_completed'
  | 'daily_task_completed'
  | 'chapter_test_completed'
  | 'math_practice'
  | 'chapter_completed'
  | 'study_session_completed'
  | 'daily_streak'
  | 'gaming_reward';

export interface XpEventRecord {
  id: string;
  userId: string;
  activityType: XpActivityType;
  points: number;
  referenceId: string;
  subjectId?: SubjectId;
  classLevel?: string;
  correctCount?: number;
  description: string;
  createdAt: string;
  createdAtMs: number;
}

export interface LeaderboardEntry {
  uid: string;
  name: string;
  username?: string;
  photoURL?: string;
  grade: string;
  role?: UserRole;
  totalXp: number;
  weeklyXp: number;
  monthlyXp: number;
  weekKey: string;
  monthKey: string;
  streakDays: number;
  quizzesCompleted: number;
  totalCorrectAnswers?: number;
  totalActivitiesCompleted?: number;
  chaptersCompleted?: number;
  xpAchievedAtMs?: number;
  lastActiveAt?: string;
  lastActiveAtMs?: number;
  unlockedBadges: string[];
  leaderboardFrameKey?: string;
  crownKey?: string;
  vipTagKey?: string;
  badgeLabel?: string;
  usernameEffectKey?: string;
  avatarKey?: string;
  updatedAt: string;
  updatedAtMs: number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  thresholdLabel: string;
  colorClass: string;
}

export type NoticeCategory = 'Academic' | 'Important' | 'Announcement' | 'General';

export interface Notice {
  id: string;
  title: string;
  content: string;
  priority: 'high' | 'normal' | 'urgent';
  category: NoticeCategory;
  publishedAt: string; // YYYY-MM-DD
  imageUrl?: string;
  isPinned: boolean;
  isPublished: boolean;
  createdBy?: string;
  updatedAt?: string;
}

export type StudyTaskStatus = 'not_started' | 'in_progress' | 'completed';

export interface StudyTask {
  id: string;
  userId?: string;
  title: string;
  subjectId: SubjectId;
  chapter?: string;
  dueDate: string;
  completed: boolean;
  status?: StudyTaskStatus;
  priority: 'low' | 'medium' | 'high';
  notes?: string;
  updatedAt?: string;
}

export interface StudySession {
  id: string;
  userId: string;
  subjectId: SubjectId;
  durationSeconds: number;
  startedAt: string;
  endedAt: string;
  dateKey: string; // YYYY-MM-DD
  note?: string;
}

export interface ChatDirectoryUser {
  uid: string;
  name: string;
  username: string;
  inviteCode: string;
  photoURL: string;
  avatarKey?: string;
  grade: string;
  online: boolean;
  lastSeen: string;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface FriendRequestRecord {
  id: string;
  participants: string[];
  fromUid: string;
  toUid: string;
  status: FriendRequestStatus;
  participantInfo: Record<
    string,
    {
      name: string;
      username: string;
      inviteCode: string;
      photoURL: string;
      grade?: string;
    }
  >;
  createdAt: string;
  updatedAt: string;
}

export type ChatMessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export type ChatRoomType = 'room' | 'direct';

export interface ChatParticipantMeta {
  name: string;
  username?: string;
  photoURL: string;
  avatarKey?: string;
  grade?: string;
  joinedAtMs?: number;
}

export interface ChatRoom {
  id: string;
  roomCode: string;
  roomType: ChatRoomType;
  name: string;
  hostUid: string;
  hostName: string;
  participantUids: string[];
  participantInfo: Record<string, ChatParticipantMeta>;
  isActive: boolean;
  lastMessage: string;
  lastMessageSenderId: string;
  lastMessageSenderName?: string;
  lastMessageAt: string;
  lastMessageAtMs: number;
  unreadCounts: Record<string, number>;
  typing?: Record<string, number>;
  createdAt: string;
  createdAtMs: number;
  updatedAt: string;
}

export interface ChatRoomCodeLookup {
  roomCode: string;
  roomId: string;
  roomName: string;
  hostUid: string;
  isActive: boolean;
  createdAtMs: number;
}

export type DirectChatMessageType = 'text' | 'image' | 'file' | 'chess_invite' | 'chess_result' | 'system';

export interface DirectChatReplyPreview {
  id: string;
  senderName: string;
  text: string;
}

export interface ChatRoomMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  messageType?: DirectChatMessageType;
  imageUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  replyTo?: DirectChatReplyPreview;
  chessRoomId?: string;
  chessRoomCode?: string;
  status: ChatMessageStatus;
  deleted?: boolean;
  timestamp: string;
  timestampMs: number;
  deliveredTo: string[];
  readBy: string[];
}

export interface PublicChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderAvatarKey?: string;
  senderGrade?: string;
  senderRole?: 'student' | 'teacher' | 'admin';
  text: string;
  imageUrl?: string;
  storagePath?: string;
  isAnnouncement: boolean;
  deleted?: boolean;
  timestamp: string;
  timestampMs: number;
}

export interface DirectChat {
  id: string;
  participants: string[];
  participantInfo: Record<
    string,
    { name: string; username?: string; photoURL: string; grade?: string }
  >;
  lastMessage: string;
  lastMessageSenderId: string;
  lastMessageAt: string;
  unreadCounts: Record<string, number>;
  typing?: Record<string, number>;
}

export interface DirectChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  messageType?: DirectChatMessageType;
  imageUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  replyTo?: DirectChatReplyPreview;
  chessRoomId?: string;
  chessRoomCode?: string;
  deleted?: boolean;
  createdAt: string;
  createdAtMs: number;
  deliveredTo: string[];
  readBy: string[];
}

export type ChessRoomStatus =
  | 'waiting'
  | 'active'
  | 'checkmate'
  | 'stalemate'
  | 'draw'
  | 'resigned'
  | 'timeout'
  | 'rejected';

export interface ChessMoveSummary {
  from: string;
  to: string;
  san: string;
  color: 'w' | 'b';
  captured?: string;
}

export interface ChessRoom {
  id: string;
  roomCode: string;
  hostUid: string;
  hostName: string;
  hostAvatar: string;
  guestUid: string;
  guestName: string;
  guestAvatar: string;
  invitedUid?: string;
  participants: string[];
  whiteUid: string;
  blackUid: string;
  fen: string;
  pgn: string;
  turn: 'w' | 'b';
  moveCount: number;
  lastMove?: ChessMoveSummary;
  status: ChessRoomStatus;
  winnerUid?: string;
  winnerColor?: 'w' | 'b' | 'draw' | '';
  resultReason?: string;
  drawOfferBy?: string;
  rematchRoomId?: string;
  sourceChatId?: string;
  timeControlSeconds: number;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastMoveAtMs: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChessMoveRecord {
  id: string;
  moveNumber: number;
  color: 'w' | 'b';
  from: string;
  to: string;
  san: string;
  fenAfter: string;
  promotion?: string;
  playedByUid: string;
  createdAtMs: number;
}

export interface ChessMatchRecord {
  id: string;
  roomId?: string;
  mode: 'multiplayer' | 'computer';
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  players: string[];
  whiteUid?: string;
  whiteName: string;
  blackUid?: string;
  blackName: string;
  winnerColor: 'w' | 'b' | 'draw';
  winnerName: string;
  status: string;
  reason: string;
  moveCount: number;
  finalFen: string;
  playedAt: string;
  playedAtMs: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type:
    | 'announcement'
    | 'quiz'
    | 'material'
    | 'achievement'
    | 'friend_request'
    | 'friend_accepted'
    | 'chat_message'
    | 'chess_invite'
    | 'chess_result'
    | 'racing_invite'
    | 'racing_result'
    | 'carrom_invite'
    | 'carrom_result'
    | 'football_invite'
    | 'football_result';
  read: boolean;
  actionUrl?: string;
  referenceId?: string;
  roomCode?: string;
  senderUid?: string;
  senderName?: string;
  senderAvatar?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  timestamp: string;
  imageUrl?: string;
  attachedImages?: string[];
  attachedFileNames?: string[];
  latexFormulas?: string[];
  suggestedFollowUps?: string[];
  isError?: boolean;
  moduleId?: NexoraModuleId;
  engineBadge?: string;
  svgDiagram?: string;
  diagramTitle?: string;
  citations?: Array<{
    sourceLabel: string;
    bookTitle?: string;
    chapter?: string;
    pageNumber?: number | null;
  }>;
  practiceQuestions?: Question[];
  honestDisclosure?: string;
}

export interface TestSession {
  testId: string;
  testTitle: string;
  durationMinutes: number;
  timeRemainingSeconds: number;
  sections: {
    subjectId: SubjectId;
    name: string;
    questions: Question[];
  }[];
  answers: Record<string, string | number>; // questionId -> answer
  reviewStatus: Record<string, 'answered' | 'not_answered' | 'marked_for_review' | 'answered_marked_for_review' | 'not_visited'>;
}

export type AiToolCategory =
  | 'AI Chatbots'
  | 'AI Image Generators'
  | 'AI Coding Tools'
  | 'AI Study Tools'
  | 'AI Video Generators'
  | 'AI Productivity Tools';

export type AiToolCardTheme =
  | 'emerald'
  | 'aurora_dark'
  | 'light_white'
  | 'amber'
  | 'slate_cyan'
  | 'cobalt'
  | 'indigo'
  | 'magenta'
  | 'crimson'
  | 'aurora_sky'
  | 'obsidian'
  | 'navy'
  | 'gold'
  | 'matrix_dark'
  | 'violet'
  | 'graphite';

export interface AiToolItem {
  id: string;
  name: string;
  description: string;
  officialUrl: string;
  category: AiToolCategory;
  secondaryCategories?: AiToolCategory[];
  logoUrl?: string;
  logoKey?: string;
  theme: AiToolCardTheme;
  badgeText?: string;
  featuredOrder: number;
  isBuiltIn?: boolean;
  isDeleted?: boolean;
  updatedByUid?: string;
  updatedAt: string;
  updatedAtMs: number;
}

export interface BlockedUserRecord {
  uid: string;
  name: string;
  photoURL?: string;
  blockedAt: string;
  blockedAtMs: number;
}

export interface ChatReportRecord {
  id: string;
  reporterUid: string;
  reportedUid: string;
  chatId: string;
  messageId?: string;
  roomCode?: string;
  reason: string;
  status?: 'open' | 'resolved';
  createdAt: string;
  createdAtMs: number;
}

export interface AiDiagramResult {
  id?: string;
  title: string;
  summary: string;
  svgCode?: string;
  imageUrl?: string;
  caption: string;
  prompt?: string;
  styleMode?:
    | 'diagram'
    | 'mind_map'
    | 'poster'
    | 'illustration'
    | 'project_design'
    | 'chart'
    | 'concept_3d'
    | 'creative';
  aspectRatio?: '16:9' | '4:3' | '1:1' | '3:4' | '9:16';
  resolution?: '1K' | '2K';
  isEdited?: boolean;
  timestamp?: string;
}

export type AiStudioLanguage = 'en' | 'hi' | 'hinglish';
export type AiStudioLength = 'short' | 'standard' | 'detailed';
export type AiStudioVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type AiStudioQuality = '480p' | '720p' | '1080p';

export type AiStudioDiagramType =
  | 'rocket_thrust'
  | 'force_vectors'
  | 'wave_optics'
  | 'circuit_flow'
  | 'molecular_cycle'
  | 'geometry_proof'
  | 'timeline_concept';

export interface AiStudioScene {
  sceneNumber: number;
  heading: string;
  narration: string;
  subtitle: string;
  durationSec: number;
  diagramType: AiStudioDiagramType;
  palette: 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';
  primaryLabel: string;
  formula?: string;
  callouts: string[];
}

export interface AiStudioScriptPlan {
  title: string;
  summary: string;
  language: AiStudioLanguage;
  length: AiStudioLength;
  voice: AiStudioVoice;
  scenes: AiStudioScene[];
}

export interface AiStudioVideoRecord {
  id: string;
  userId: string;
  topic: string;
  title: string;
  summary: string;
  language: AiStudioLanguage;
  length: AiStudioLength;
  voice: AiStudioVoice;
  quality?: AiStudioQuality;
  aspectRatio?: AiVideoAspectRatio;
  durationSec: number;
  sceneCount: number;
  scenes: AiStudioScene[];
  thumbnailDataUrl?: string;
  createdAt: string;
  createdAtMs: number;
}

export type XpStoreCategory =
  | 'Premium Study Materials'
  | 'Profile Customization'
  | 'Exclusive Badges'
  | 'Study Rewards'
  | 'App Themes'
  | 'Chat Customization'
  | 'Special Rewards';

export type StudyMaterialProductType =
  | 'Premium Digital Notes'
  | 'Revision Planner'
  | 'SSL Mind Maps'
  | 'Premium Study Planner'
  | 'Chapter-wise Revision Notes'
  | 'Subject-wise Mind Maps'
  | 'Important Questions Collection'
  | 'Exam Preparation Planner'
  | 'Formula Sheets'
  | 'Quick Revision Guides'
  | 'Other Educational Document';

export type StoreClassScope = '8' | '9' | '10' | 'common';
export type StoreSubjectScope = SubjectId | 'general';

export type XpStoreItemStatus = 'published' | 'draft' | 'disabled';

export type XpStoreAvailability = 'unlimited' | 'limited';

export type XpRewardEffectSlot =
  | 'profileFrame'
  | 'avatar'
  | 'badge'
  | 'profileBackground'
  | 'studyReward'
  | 'appTheme'
  | 'chatTheme'
  | 'chatBackground'
  | 'usernameEffect'
  | 'crown'
  | 'vipTag'
  | 'leaderboardFrame'
  | 'custom';

export interface EquippedRewards {
  profileFrameId?: string;
  profileFrameKey?: string;
  avatarId?: string;
  avatarKey?: string;
  avatarImageUrl?: string;
  badgeId?: string;
  badgeKey?: string;
  badgeLabel?: string;
  profileBackgroundId?: string;
  profileBackgroundKey?: string;
  appThemeId?: string;
  appThemeKey?: string;
  chatThemeId?: string;
  chatThemeKey?: string;
  chatBackgroundId?: string;
  chatBackgroundKey?: string;
  usernameEffectId?: string;
  usernameEffectKey?: string;
  crownId?: string;
  crownKey?: string;
  vipTagId?: string;
  vipTagKey?: string;
  leaderboardFrameId?: string;
  leaderboardFrameKey?: string;
}

export interface XpStoreItem {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  storagePath?: string;
  imageStoragePath?: string;
  priceXp: number;
  category: XpStoreCategory;
  availability: XpStoreAvailability;
  stockQuantity: number | null;
  status: XpStoreItemStatus;
  effectSlot: XpRewardEffectSlot;
  effectKey: string;
  purchaseCount: number;
  // Study material metadata (private file payload lives strictly in protected xpStoreStudyAssets/{itemId})
  studyProductType?: StudyMaterialProductType;
  classLevel?: StoreClassScope;
  subjectId?: StoreSubjectScope;
  chapterTopic?: string;
  hasStudyFile?: boolean;
  studyFileName?: string;
  studyFileMimeType?: string;
  studyFileSize?: string;
  studyFileSizeBytes?: number;
  isBuiltIn?: boolean;
  isDeleted?: boolean;
  createdByUid?: string;
  createdAt: string;
  createdAtMs: number;
  updatedAt: string;
  updatedAtMs: number;
}

export interface ProtectedStudyAssetRecord {
  itemId: string;
  fileUrl: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: string;
  fileSizeBytes: number;
  updatedByUid: string;
  updatedAt: string;
  updatedAtMs: number;
}

export interface UserInventoryItem {
  userId?: string;
  itemId: string;
  itemName: string;
  itemDescription: string;
  itemImage: string;
  category: XpStoreCategory;
  effectSlot: XpRewardEffectSlot;
  effectKey: string;
  xpSpent: number;
  purchaseId: string;
  purchasedAt: string;
  purchasedAtMs: number;
  isActive: boolean;
  activatedAt?: string;
  activatedAtMs?: number;
  updatedAt?: string;
  // Preserved study material metadata so purchased materials stay accessible even if later unpublished/edited
  studyProductType?: StudyMaterialProductType;
  classLevel?: StoreClassScope;
  subjectId?: StoreSubjectScope;
  chapterTopic?: string;
  hasStudyFile?: boolean;
  studyFileName?: string;
  studyFileMimeType?: string;
  studyFileSize?: string;
}

export interface XpPurchaseRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  itemId: string;
  itemName: string;
  itemImage: string;
  category: XpStoreCategory;
  xpSpent: number;
  previousBalance: number;
  newBalance: number;
  status?: 'completed' | 'refunded' | 'cancelled';
  purchasedAt: string;
  purchasedAtMs: number;
}

export interface XpTransactionRecord {
  id: string;
  userId: string;
  type: 'spend' | 'earn';
  itemId?: string;
  itemName: string;
  category?: string;
  xpAmount: number;
  previousBalance: number;
  newBalance: number;
  createdAt: string;
  createdAtMs: number;
}

export interface GameBehaviorReport {
  id: string;
  gameType: 'chess' | 'racing' | 'carrom' | 'football';
  roomId: string;
  roomCode?: string;
  reporterUid: string;
  reporterName: string;
  reportedUid: string;
  reportedName: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
  createdAtMs: number;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface AdminAuditLogRecord {
  id: string;
  action: string;
  category: 'users' | 'content' | 'store' | 'gaming' | 'chat' | 'system';
  targetUid?: string;
  targetName?: string;
  targetEmail?: string;
  reason?: string;
  adminUid: string;
  adminEmail: string;
  timestamp: string;
  timestampMs: number;
}

export type GoogleServiceId = 'gemini' | 'gemini_tutor' | 'gemini_image' | 'gemini_video' | 'openai';

export interface GlobalIntegrationSetting {
  serviceId: GoogleServiceId;
  enabled: boolean;
  updatedBy?: string;
  updatedByUid?: string;
  updatedAt: string;
  updatedAtMs?: number;
}

export interface UserGoogleIntegrationRecord {
  serviceId: GoogleServiceId;
  status: 'connected' | 'disconnected' | 'needs_consent' | 'error';
  accountEmail?: string;
  accountName?: string;
  lastCheckedAt?: string;
  lastError?: string;
  updatedAt: string;
}

export type ThemePresetId =
  | 'default'
  | 'midnight_aurora'
  | 'cyber_neon'
  | 'midnight_galaxy'
  | 'ocean_blue'
  | 'royal_purple'
  | 'minimal_white'
  | 'nature_green'
  | 'sunset_orange'
  | 'amoled_black'
  | 'custom';

export type ThemeContrastMode = 'light' | 'dark' | 'amoled';
export type ThemeBackgroundStyle = 'solid' | 'gradient' | 'aurora_mesh' | 'grid_subtle' | 'amoled_pure';
export type ThemeIconPack = 'lucide_crisp' | 'duotone_glow' | 'minimal_line' | 'bold_fill';
export type ThemeIconShape = 'rounded' | 'squircle' | 'circle' | 'sharp';
export type ThemeAccentColor = 'indigo' | 'cyan' | 'purple' | 'emerald' | 'orange' | 'rose' | 'amber' | 'sky';
export type ThemeNavStyle = 'glass' | 'solid' | 'floating' | 'minimal_border';
export type ThemeSidebarStyle = 'classic' | 'compact_rail' | 'tinted' | 'elevated_glass';
export type ThemeButtonStyle = 'rounded_gradient' | 'pill' | 'soft_flat' | 'sharp_outline';
export type ThemeCardStyle = 'elevated' | 'glass' | 'flat_bordered' | 'neon_outline';
export type ThemeTypography = 'plus_jakarta' | 'outfit' | 'manrope' | 'dm_sans';

export interface ThemeStudioConfig {
  presetId: ThemePresetId;
  contrastMode: ThemeContrastMode;
  backgroundStyle: ThemeBackgroundStyle;
  iconPack: ThemeIconPack;
  iconShape: ThemeIconShape;
  accentColor: ThemeAccentColor;
  navStyle: ThemeNavStyle;
  sidebarStyle: ThemeSidebarStyle;
  buttonStyle: ThemeButtonStyle;
  cardStyle: ThemeCardStyle;
  typography: ThemeTypography;
  updatedAtMs?: number;
}

export type NaroxaImageProviderId =
  | 'huggingface_free'
  | 'gemini_image'
  | 'openai_image'
  | 'stability_image';

export type ImageStudioStyleId =
  | 'realistic'
  | 'cinematic'
  | '3d_render'
  | '3d'
  | 'educational'
  | 'artistic'
  | 'cartoon'
  | 'anime'
  | 'digital_art'
  | 'watercolor'
  | 'minimalist'
  | 'fantasy'
  | 'cyberpunk'
  | 'professional_photo'
  | 'illustration'
  | 'custom';

export type ImageStudioAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:2' | 'custom';

export type ImageStudioQualityOption = 'standard' | 'high' | 'ultra';

export type ImageStudioJobStage =
  | 'preparing_prompt'
  | 'sending_request'
  | 'generating_image'
  | 'processing_result'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ImageCreationRecord {
  id: string;
  userId: string;
  prompt: string;
  enhancedPrompt: string;
  style: ImageStudioStyleId;
  aspectRatio: ImageStudioAspectRatio;
  quality?: string;
  mode: 'generate' | 'edit';
  providerId: NaroxaImageProviderId;
  model: string;
  imageUrl: string;
  storagePath?: string;
  createdAt: string;
  createdAtMs: number;
}

export interface NaroxaImageProviderCapability {
  providerId: NaroxaImageProviderId;
  label: string;
  tier?: 'free' | 'paid';
  configured: boolean;
  enabled: boolean;
  models: string[];
  supportedAspectRatios: ImageStudioAspectRatio[];
  supportsCustomAspectRatio: boolean;
  supportedQualities: Array<{ id: string; label: string }>;
  supportedVariations: number[];
  supportsImageEditing: boolean;
  setupHint: string;
}

export interface NaroxaImageAdminConfig {
  activeProviderId: NaroxaImageProviderId;
  activeModel: string;
  imageGenerationEnabled: boolean;
  promptEnhancementEnabled: boolean;
  maxVariationsPerRequest: number;
  dailyUserLimit: number;
  updatedAt: string;
  updatedBy?: string;
}

// =============================================================================
// NEXORA INTELLIGENCE ENGINE (10 Unified Modules, Book Intelligence, Memory)
// =============================================================================

export type NexoraModuleId =
  | 'ai_tutor'
  | 'ai_pro'
  | 'jee_tutor'
  | 'image_pro'
  | 'book_intelligence'
  | 'question_solver'
  | 'revision_assistant'
  | 'practice_generator'
  | 'doubt_solver'
  | 'knowledge_library';

export type QuestionTypeDetected =
  | 'mcq'
  | 'numerical'
  | 'assertion_reason'
  | 'true_false'
  | 'fill_blank'
  | 'short'
  | 'long'
  | 'diagram'
  | 'formula'
  | 'exercise'
  | 'pyq';

export interface PendingTutorContextPayload {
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
  imageUrl?: string;
  autoSend?: boolean;
}

export type KnowledgeChunkType =
  | 'concept'
  | 'definition'
  | 'formula'
  | 'example'
  | 'exercise'
  | 'chunk';

export interface KnowledgeBookMetadata {
  id: string;
  title: string;
  fileName: string;
  classLevel: string;
  subjectId: SubjectId | 'general';
  board?: 'ICSE' | 'JEE' | 'Reference';
  totalPages: number;
  chunkCount: number;
  sizeBytes: number;
  chapterTitles: string[];
  definitionsCount: number;
  formulasCount: number;
  sourceType: 'user_local' | 'admin_shared' | 'starter_library';
  uploadedByUid?: string;
  indexedAt: string;
  indexedAtMs: number;
  errorStatus?: string;
}

export interface KnowledgeBookChunk {
  id: string;
  bookId: string;
  bookTitle: string;
  classLevel: string;
  subjectId: SubjectId | 'general';
  pageNumber: number | null; // null if source file had no reliable pagination (e.g. .txt)
  chapter: string;
  heading: string;
  chunkType: KnowledgeChunkType;
  text: string;
  keywords: string[];
}

export interface BookSearchMatch {
  chunk: KnowledgeBookChunk;
  score: number;
  matchedTerms: string[];
}

export interface SavedQuestionBookmark {
  questionId: string;
  question: string;
  subjectId: SubjectId;
  chapterTitle: string;
  classLevel?: string;
  savedAtMs: number;
}

export interface RevisionProgressEntry {
  topicKey: string;
  subjectId: SubjectId;
  chapterTitle: string;
  masteryLevel: 'learning' | 'revised' | 'mastered';
  lastRevisedAtMs: number;
  notes?: string;
}

export interface PracticeHistoryEntry {
  id: string;
  subjectId: SubjectId;
  chapterTitle: string;
  questionCount: number;
  correctCount: number;
  attemptedAtMs: number;
}

export interface LearningMemoryState {
  recentSubjects: string[];
  recentChapters: Array<{ subjectId: string; chapterTitle: string; visitedAtMs: number }>;
  savedQuestions: SavedQuestionBookmark[];
  bookReferences: Array<{ bookId: string; bookTitle: string; lastPage?: number | null; accessedAtMs: number }>;
  practiceHistory: PracticeHistoryEntry[];
  revisionProgress: RevisionProgressEntry[];
  updatedAtMs: number;
}

export interface TutorConversationMessageRecord {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  moduleId?: NexoraModuleId;
  sourceBadge?: string;
  questionType?: QuestionTypeDetected;
  timestampMs: number;
  svgDiagram?: string;
  citations?: Array<{
    sourceLabel: string;
    bookTitle?: string;
    chapter?: string;
    pageNumber?: number | null;
  }>;
}

export interface TutorConversationRecord {
  id: string;
  title: string;
  moduleId: NexoraModuleId;
  subjectId?: string;
  chapterTitle?: string;
  classLevel?: string;
  messages: TutorConversationMessageRecord[];
  updatedAtMs: number;
}

// =============================================================================
// OFFICIAL GOOGLE GEMINI API INTEGRATION TYPES (Tutor, Image Pro, Video Studio)
// =============================================================================

export type GeminiServiceKey = 'tutor' | 'image' | 'video';

export type GeminiAiErrorCode =
  | 'MISSING_GEMINI_API_KEY'
  | 'API_KEY_INVALID'
  | 'PERMISSION_DENIED'
  | 'QUOTA_EXCEEDED'
  | 'MODEL_UNAVAILABLE'
  | 'SERVICE_DISABLED'
  | 'CONCURRENCY_LIMIT'
  | 'RATE_LIMITED'
  | 'INVALID_INPUT'
  | 'SAFETY_BLOCKED'
  | 'CONNECTIVITY_ERROR'
  | 'INTERNAL_ERROR';

export interface GeminiServiceHealthItem {
  service: GeminiServiceKey;
  label: string;
  model: string;
  enabled: boolean;
  configured: boolean;
  verified?: boolean;
  requiresPaidTier?: boolean;
  tierBlocked?: boolean;
  connectionLabel?: 'Connected' | 'Temporarily unavailable' | 'Offline' | 'Paid Tier Required';
  status: 'ready' | 'unconfigured' | 'disabled' | 'error';
  tierNote: string;
  lastCheckedAt?: string;
  lastError?: string | null;
}

export interface GeminiAiAdminConfig {
  aiTutorEnabled: boolean;
  imageProEnabled: boolean;
  videoStudioEnabled: boolean;
  tutorModel: string;
  imageModel: string;
  videoModel: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface GeminiAiDiagnosticEntry {
  id: string;
  service: GeminiServiceKey;
  model: string;
  errorCode: GeminiAiErrorCode;
  message: string;
  httpStatus: number;
  billingRequired?: boolean;
  quotaExceeded?: boolean;
  timestamp: string;
}

export interface GeminiAiPerModelUsage {
  model: string;
  tier: 'free' | 'paid';
  requests: number;
  successCount: number;
  failures: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface GeminiAiStatusResponse {
  ok: boolean;
  keyConfigured: boolean;
  provider: 'Google Gemini API';
  config: GeminiAiAdminConfig;
  services: Record<GeminiServiceKey, GeminiServiceHealthItem>;
  videoQueue: {
    activeCount: number;
    queuedCount: number;
    processingCount: number;
    maxConcurrentPerUser: number;
  };
  usage: {
    startedAt?: string;
    totalRequests: number;
    tutorRequests: number;
    imageRequests: number;
    videoRequests: number;
    totalQuestionsSolved: number;
    totalVisualsGenerated: number;
    totalVisualsEdited: number;
    totalStudioRuns: number;
    successCount: number;
    errorCount: number;
    promptTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
    freeTierRequests: number;
    paidTierRequests: number;
    avgLatencyMs: number;
    errorBreakdown: Record<string, number>;
    perModel: GeminiAiPerModelUsage[];
  };
  diagnostics: GeminiAiDiagnosticEntry[];
}

export type GeminiTutorMode = 'tutor' | 'notes' | 'summary' | 'revision' | 'practice';
export type GeminiTutorAnswerMode = 'fast' | 'deep';
export type GeminiTutorBoard = 'ICSE' | 'CBSE' | 'Other' | 'JEE';
export type GeminiTutorLanguage = 'en' | 'hi';

export interface GeminiTutorAttachment {
  mimeType: string;
  dataBase64: string;
  fileName?: string;
  extractedText?: string;
}

export interface GeminiTutorRequest {
  prompt: string;
  classLevel?: string;
  board?: GeminiTutorBoard;
  examPrep?: string;
  subjectId?: string;
  chapterTitle?: string;
  mode?: GeminiTutorMode;
  answerMode?: GeminiTutorAnswerMode;
  language?: GeminiTutorLanguage;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  attachment?: GeminiTutorAttachment;
  attachments?: GeminiTutorAttachment[];
}

export interface GeminiTutorResponse {
  ok: boolean;
  answer: string;
  model: string;
  mode: GeminiTutorMode;
  answerMode?: GeminiTutorAnswerMode;
  board: GeminiTutorBoard;
  examPrep?: string;
  classLevel: string;
  latencyMs: number;
  createdAt: string;
}

export interface GeminiImageRequest {
  prompt: string;
  style?: ImageStudioStyleId;
  aspectRatio?: '1:1' | '16:9' | '9:16' | '4:3';
  quality?: ImageStudioQualityOption;
  mode?: 'generate' | 'edit';
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
}

export interface GeminiImageResponse {
  ok: boolean;
  imageDataUrl: string;
  mimeType: string;
  model: string;
  enhancedPrompt: string;
  style: ImageStudioStyleId;
  aspectRatio: '1:1' | '16:9' | '9:16' | '4:3';
  quality: ImageStudioQualityOption;
  sourceType?: 'cloud_gemini_image' | 'gemini_svg' | 'local_canvas';
  svgMarkup?: string;
  latencyMs: number;
  createdAt: string;
}

export type AiVideoAspectRatio = '16:9' | '9:16';
export type AiVideoDurationOption = '5s' | '8s' | '10s' | '15s';
export type AiVideoStyleOption = 'cinematic' | 'educational' | '3d_animation' | 'realistic' | 'anime';
export type AiVideoJobStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface AiVideoJobRecord {
  id: string;
  userId?: string;
  prompt: string;
  aspectRatio: AiVideoAspectRatio;
  duration: AiVideoDurationOption;
  style: AiVideoStyleOption;
  mode: 'text_to_video' | 'image_to_video';
  model: string;
  status: AiVideoJobStatus;
  progress: number;
  statusMessage?: string;
  videoUrl?: string;
  downloadUrl?: string;
  mimeType?: string;
  errorCode?: GeminiAiErrorCode;
  errorMessage?: string;
  billingRequired?: boolean;
  quotaExceeded?: boolean;
  createdAt: string;
  createdAtMs: number;
  updatedAt: string;
  updatedAtMs: number;
}

// =============================================================================
// AI DIGITAL FLASHCARDS & PERSONAL STUDY LIBRARY TYPES
// =============================================================================

export type FlashcardMastery = 'new' | 'learning' | 'mastered';

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  hint?: string;
  mastery: FlashcardMastery;
}

export interface FlashcardDeck {
  id: string;
  userId: string;
  title: string;
  sourceType: 'chapter' | 'notes' | 'file';
  sourceLabel: string;
  subjectId: string;
  classLevel: string;
  chapterTitle?: string;
  generatorMode: 'gemini' | 'offline';
  cards: FlashcardItem[];
  createdAt: string;
  createdAtMs: number;
  updatedAt: string;
  updatedAtMs: number;
}

export interface GeminiFlashcardRequest {
  sourceType: 'chapter' | 'notes' | 'file';
  subjectId?: string;
  classLevel?: string;
  board?: GeminiTutorBoard;
  chapterTitle?: string;
  notesText: string;
  cardCount?: number;
  difficulty?: string;
}

export interface GeminiFlashcardResponse {
  ok: boolean;
  deckTitle: string;
  cards: Array<{ front: string; back: string; hint?: string }>;
  model: string;
  latencyMs: number;
  createdAt: string;
}

// =============================================================================
// CODING STUDIO & AI CODING ASSISTANT TYPES
// =============================================================================

export type CodingLanguageId =
  | 'html'
  | 'css'
  | 'javascript'
  | 'python'
  | 'c'
  | 'cpp'
  | 'java'
  | 'sql';

export interface CodingFile {
  id: string;
  name: string;
  language: CodingLanguageId;
  content: string;
}

export interface CodingProject {
  id: string;
  userId: string;
  title: string;
  language: CodingLanguageId;
  description?: string;
  files: CodingFile[];
  lastOutput?: string;
  completedChallenges?: string[];
  createdAt: string;
  createdAtMs: number;
  updatedAt: string;
  updatedAtMs: number;
}

export type CodingAiAction =
  | 'explain'
  | 'debug'
  | 'improve'
  | 'generate'
  | 'convert'
  | 'exercise';

export interface GeminiCodingRequest {
  action: CodingAiAction;
  language: CodingLanguageId;
  targetLanguage?: CodingLanguageId;
  code: string;
  prompt?: string;
  errorOutput?: string;
}

export interface GeminiCodingResponse {
  ok: boolean;
  action: CodingAiAction;
  language: CodingLanguageId;
  answer: string;
  suggestedCode?: string;
  model: string;
  latencyMs: number;
  createdAt: string;
}

// =============================================================================
// AI STUDY WORKSPACE UNIFIED GEMINI SERVICE TYPES
// =============================================================================

export type GeminiWorkspaceToolId =
  | 'notes_generator'
  | 'summarizer'
  | 'doubt_solver'
  | 'formula_explainer'
  | 'mind_map'
  | 'revision_planner'
  | 'question_generator'
  | 'answer_evaluator'
  | 'homework_assistant'
  | 'concept_explainer'
  | 'timetable'
  | 'pdf_creator';

export interface MindMapNode {
  id: string;
  label: string;
  summary?: string;
  children?: MindMapNode[];
}

export interface WorkspaceQuestionItem {
  number: number;
  type: 'mcq' | 'short' | 'long' | 'numerical' | 'application';
  question: string;
  options?: string[];
  answer: string;
  explanation?: string;
}

export interface WorkspaceTimetableSlot {
  time: string;
  activity: string;
  focus: string;
  blockType: 'study' | 'break' | 'revision' | 'practice';
}

export interface WorkspaceTimetableDay {
  day: string;
  goal: string;
  slots: WorkspaceTimetableSlot[];
}

export interface WorkspacePdfSectionBlock {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: { headers: string[]; rows: string[][] };
}

export interface WorkspacePdfDocumentData {
  title: string;
  subtitle: string;
  sections: WorkspacePdfSectionBlock[];
}

export interface GeminiWorkspaceRequest {
  toolId: GeminiWorkspaceToolId;
  subjectId?: string;
  chapterTitle?: string;
  classLevel?: string;
  board?: GeminiTutorBoard;
  difficulty?: 'Basic' | 'Intermediate' | 'Advanced' | 'JEE Advanced' | 'Easy' | 'Medium' | 'Hard';
  prompt?: string;
  sourceText?: string;
  summaryLength?: 'short' | 'medium' | 'detailed';
  questionCount?: 5 | 10 | 15 | 20;
  questionTypes?: Array<'mcq' | 'short' | 'long' | 'numerical' | 'application'>;
  explainerLevel?: 'beginner' | 'intermediate' | 'advanced';
  attachment?: GeminiTutorAttachment;
}

export interface GeminiWorkspaceResponse {
  ok: boolean;
  toolId: GeminiWorkspaceToolId;
  title: string;
  markdown: string;
  model: string;
  latencyMs: number;
  createdAt: string;
  mindMap?: MindMapNode;
  questions?: WorkspaceQuestionItem[];
  answerKey?: Array<{ number: number; answer: string; explanation?: string }>;
  timetable?: WorkspaceTimetableDay[];
  pdfDocument?: WorkspacePdfDocumentData;
}


