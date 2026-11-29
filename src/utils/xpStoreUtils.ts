import type {
  EquippedRewards,
  StoreClassScope,
  StoreSubjectScope,
  StudyMaterialProductType,
  UserInventoryItem,
  XpEventRecord,
  XpRewardEffectSlot,
  XpStoreAvailability,
  XpStoreCategory,
  XpStoreItem,
  XpStoreItemStatus,
  XpTransactionRecord,
} from '../types/index.ts';
import { normalizeStudentSchoolClass } from './classPortalUtils.ts';

export const INSUFFICIENT_XP_MESSAGE =
  'Not Enough XP! Complete more activities to unlock this reward.';

export const XP_STORE_CATEGORIES: XpStoreCategory[] = [
  'Premium Study Materials',
  'Profile Customization',
  'Exclusive Badges',
  'App Themes',
  'Chat Customization',
  'Special Rewards',
];

export const ALL_VALID_XP_STORE_CATEGORIES: XpStoreCategory[] = [
  ...XP_STORE_CATEGORIES,
  'Study Rewards',
];

export const PREMIUM_STUDY_MATERIAL_TYPES: StudyMaterialProductType[] = [
  'Premium Digital Notes',
  'Revision Planner',
  'SSL Mind Maps',
  'Premium Study Planner',
  'Chapter-wise Revision Notes',
  'Subject-wise Mind Maps',
  'Important Questions Collection',
  'Exam Preparation Planner',
  'Formula Sheets',
  'Quick Revision Guides',
  'Other Educational Document',
];

export const STUDY_CLASS_SCOPE_OPTIONS: Array<{ value: StoreClassScope; label: string }> = [
  { value: 'common', label: 'Common / All Classes' },
  { value: '8', label: 'Class 8 (ICSE)' },
  { value: '9', label: 'Class 9 (ICSE)' },
  { value: '10', label: 'Class 10 (ICSE)' },
];

export const STUDY_SUBJECT_OPTIONS: Array<{ value: StoreSubjectScope; label: string }> = [
  { value: 'general', label: 'All Subjects / General Study' },
  { value: 'physics', label: 'Physics' },
  { value: 'chemistry', label: 'Chemistry' },
  { value: 'mathematics', label: 'Mathematics' },
  { value: 'biology', label: 'Biology' },
  { value: 'english_language', label: 'English Language' },
  { value: 'english_literature', label: 'English Literature' },
  { value: 'hindi', label: 'Hindi' },
  { value: 'computer_science', label: 'Computer Science' },
  { value: 'history_civics', label: 'History & Civics' },
  { value: 'geography', label: 'Geography' },
];

export const STORE_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_STORE_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export const STUDY_MATERIAL_MAX_BYTES = 25 * 1024 * 1024; // 25 MB (12 MB chunked Firestore fallback)
export const ALLOWED_STUDY_MATERIAL_MIME_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export const STORE_PRODUCT_IMAGES = {
  premiumNotes: '/store-images/store_premium_notes_1794981256785.jpg',
  revisionPlanner: '/store-images/store_revision_planner_1794981257899.jpg',
  sslMindMap: '/store-images/store_ssl_mindmap_1794981258697.jpg',
  studyPlanner: '/store-images/store_study_planner_1794981259561.jpg',
  chapterNotes: '/store-images/store_chapter_notes_1794981260850.jpg',
  subjectMindMap: '/store-images/store_subject_mindmap_1794981260442.jpg',
  importantQuestions: '/store-images/store_important_questions_1794981261316.jpg',
  examPrepPlanner: '/store-images/store_exam_prep_planner_1794981261466.jpg',
  formulaSheet: '/store-images/store_formula_sheet_1794981262664.jpg',
  quickRevision: '/store-images/store_quick_revision_1794981263247.jpg',
  profileFrame: '/store-images/store_profile_frame_1794981263663.jpg',
  scholarAvatar: '/store-images/store_scholar_avatar_1794981264033.jpg',
  profileTheme: '/store-images/store_profile_theme_1794981265171.jpg',
  chatTheme: '/store-images/store_chat_theme_1794981265220.jpg',
  academicBadge: '/store-images/store_academic_badge_1794981265688.jpg',
  royalCrown: '/store-images/store_royal_crown_1794981266316.jpg',
} as const;

export function isStudyMaterialCategory(category?: string): boolean {
  return category === 'Premium Study Materials' || category === 'Study Rewards';
}

export function normalizeDisplayStoreCategory(category: XpStoreCategory): XpStoreCategory {
  return category === 'Study Rewards' ? 'Premium Study Materials' : category;
}

export function formatStudyClassScopeLabel(classLevel?: StoreClassScope | string): string {
  if (!classLevel || classLevel === 'common') return 'All Classes';
  if (classLevel === '8' || classLevel === '9' || classLevel === '10') {
    return `Class ${classLevel}`;
  }
  return `Class ${classLevel}`;
}

export function formatStudySubjectLabel(subjectId?: StoreSubjectScope | string): string {
  if (!subjectId || subjectId === 'general') return 'All Subjects';
  const match = STUDY_SUBJECT_OPTIONS.find((opt) => opt.value === subjectId);
  if (match) return match.label;
  return subjectId.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Resolves a real, high-craft studio product image for any XP Store item.
 * Always prefers valid admin-uploaded permanent images (HTTPS, /store-images/, raster data URLs),
 * while automatically upgrading any empty or legacy geometric SVG placeholder URLs to real imagery.
 */
export function resolveStoreItemImageUrl(
  item: Pick<
    XpStoreItem,
    'id' | 'imageUrl' | 'category' | 'effectSlot' | 'effectKey' | 'studyProductType'
  >
): string {
  const raw = (item.imageUrl || '').trim();
  const isLegacySvg = /^data:image\/svg\+xml/i.test(raw);
  const isUnsafeLocal = /^(blob:|file:)/i.test(raw);

  if (raw && !isLegacySvg && !isUnsafeLocal) {
    return raw;
  }

  // Fallback / upgrade map by study product type or effect key
  const typeMap: Partial<Record<StudyMaterialProductType, string>> = {
    'Premium Digital Notes': STORE_PRODUCT_IMAGES.premiumNotes,
    'Revision Planner': STORE_PRODUCT_IMAGES.revisionPlanner,
    'SSL Mind Maps': STORE_PRODUCT_IMAGES.sslMindMap,
    'Premium Study Planner': STORE_PRODUCT_IMAGES.studyPlanner,
    'Chapter-wise Revision Notes': STORE_PRODUCT_IMAGES.chapterNotes,
    'Subject-wise Mind Maps': STORE_PRODUCT_IMAGES.subjectMindMap,
    'Important Questions Collection': STORE_PRODUCT_IMAGES.importantQuestions,
    'Exam Preparation Planner': STORE_PRODUCT_IMAGES.examPrepPlanner,
    'Formula Sheets': STORE_PRODUCT_IMAGES.formulaSheet,
    'Quick Revision Guides': STORE_PRODUCT_IMAGES.quickRevision,
    'Other Educational Document': STORE_PRODUCT_IMAGES.premiumNotes,
  };
  if (item.studyProductType && typeMap[item.studyProductType]) {
    return typeMap[item.studyProductType]!;
  }

  const key = (item.effectKey || '').toLowerCase();
  if (key.includes('revision_planner')) return STORE_PRODUCT_IMAGES.revisionPlanner;
  if (key.includes('exam_prep') || key.includes('printable_planner')) return STORE_PRODUCT_IMAGES.examPrepPlanner;
  if (key.includes('study_planner') || key.includes('digital_planner')) return STORE_PRODUCT_IMAGES.studyPlanner;
  if (key.includes('ssl_mind')) return STORE_PRODUCT_IMAGES.sslMindMap;
  if (key.includes('subject_mind') || key.includes('mind_map')) return STORE_PRODUCT_IMAGES.subjectMindMap;
  if (key.includes('chapter_revision') || key.includes('chapter_notes')) return STORE_PRODUCT_IMAGES.chapterNotes;
  if (key.includes('important_question')) return STORE_PRODUCT_IMAGES.importantQuestions;
  if (key.includes('formula')) return STORE_PRODUCT_IMAGES.formulaSheet;
  if (key.includes('quick_revision')) return STORE_PRODUCT_IMAGES.quickRevision;
  if (key.includes('premium_digital_notes') || key.includes('premium_notes')) return STORE_PRODUCT_IMAGES.premiumNotes;

  if (item.effectSlot === 'avatar') return STORE_PRODUCT_IMAGES.scholarAvatar;
  if (item.effectSlot === 'profileFrame' || item.effectSlot === 'leaderboardFrame' || item.effectSlot === 'usernameEffect') {
    return STORE_PRODUCT_IMAGES.profileFrame;
  }
  if (item.effectSlot === 'chatTheme' || item.effectSlot === 'chatBackground') {
    return STORE_PRODUCT_IMAGES.chatTheme;
  }
  if (item.effectSlot === 'appTheme' || item.effectSlot === 'profileBackground') {
    return STORE_PRODUCT_IMAGES.profileTheme;
  }
  if (item.effectSlot === 'crown' || item.effectSlot === 'vipTag') {
    return STORE_PRODUCT_IMAGES.royalCrown;
  }
  if (item.effectSlot === 'badge') {
    return STORE_PRODUCT_IMAGES.academicBadge;
  }
  if (isStudyMaterialCategory(item.category)) {
    return STORE_PRODUCT_IMAGES.premiumNotes;
  }
  return STORE_PRODUCT_IMAGES.academicBadge;
}

const SEED_TIMESTAMP_ISO = '2025-01-01T00:00:00.000Z';
const SEED_TIMESTAMP_MS = 1735689600000;

export const INITIAL_XP_STORE_ITEMS: XpStoreItem[] = [
  // =========================================================================
  // 1. PREMIUM STUDY MATERIALS (10 Core Product Types + Class 8/9/10 Packs)
  // =========================================================================
  {
    id: 'reward_premium_digital_notes',
    name: 'Premium Digital Notes',
    description:
      'High-clarity structured digital study notes with diagrams, SI units, exam writing tips, and active recall checkpoints.',
    imageUrl: STORE_PRODUCT_IMAGES.premiumNotes,
    priceXp: 500,
    category: 'Premium Study Materials',
    studyProductType: 'Premium Digital Notes',
    classLevel: 'common',
    subjectId: 'physics',
    chapterTopic: 'Mechanics, Optics & Current Electricity Pack',
    hasStudyFile: true,
    studyFileName: 'naxora_premium_digital_notes.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '1.8 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'premium_digital_notes',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_revision_planner',
    name: 'Revision Planner',
    description:
      'Structured weekly revision timetable with spaced-repetition intervals (1-3-7-21) and daily chapter checklists.',
    imageUrl: STORE_PRODUCT_IMAGES.revisionPlanner,
    priceXp: 350,
    category: 'Premium Study Materials',
    studyProductType: 'Revision Planner',
    classLevel: 'common',
    subjectId: 'general',
    chapterTopic: 'Weekly Spaced-Repetition Timetable',
    hasStudyFile: true,
    studyFileName: 'naxora_revision_planner.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '1.2 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'revision_planner',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_ssl_mind_maps',
    name: 'SSL Mind Maps',
    description:
      'Visual concept-linking SSL mind maps connecting core Science and Math pillars through structured central nodes and branches.',
    imageUrl: STORE_PRODUCT_IMAGES.sslMindMap,
    priceXp: 450,
    category: 'Premium Study Materials',
    studyProductType: 'SSL Mind Maps',
    classLevel: 'common',
    subjectId: 'physics',
    chapterTopic: 'Core Science & Math Concept Link Map',
    hasStudyFile: true,
    studyFileName: 'naxora_ssl_mind_maps.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '2.1 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'ssl_mind_maps',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_premium_study_planner',
    name: 'Premium Study Planner',
    description:
      'Complete academic study planner featuring monthly mastery matrices, Pomodoro 50/10 logs, and daily milestone sheets.',
    imageUrl: STORE_PRODUCT_IMAGES.studyPlanner,
    priceXp: 400,
    category: 'Premium Study Materials',
    studyProductType: 'Premium Study Planner',
    classLevel: 'common',
    subjectId: 'general',
    chapterTopic: 'Monthly Syllabus Mastery & Habit Tracker',
    hasStudyFile: true,
    studyFileName: 'naxora_premium_study_planner.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '1.5 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'premium_study_planner',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_chapter_revision_notes',
    name: 'Chapter-wise Revision Notes',
    description:
      'Exam-ready chapter-by-chapter revision binders summarizing definitions, derivations, and key observations per chapter.',
    imageUrl: STORE_PRODUCT_IMAGES.chapterNotes,
    priceXp: 450,
    category: 'Premium Study Materials',
    studyProductType: 'Chapter-wise Revision Notes',
    classLevel: 'common',
    subjectId: 'chemistry',
    chapterTopic: 'Atomic Structure, Bonding & Reactions Summary',
    hasStudyFile: true,
    studyFileName: 'naxora_chapter_revision_notes.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '2.0 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'chapter_revision_notes',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_subject_mind_maps',
    name: 'Subject-wise Mind Maps',
    description:
      'Visual subject maps linking Physics Optics, Chemistry Molecules, and Geometry Triangles into rapid recall sheets.',
    imageUrl: STORE_PRODUCT_IMAGES.subjectMindMap,
    priceXp: 500,
    category: 'Premium Study Materials',
    studyProductType: 'Subject-wise Mind Maps',
    classLevel: 'common',
    subjectId: 'mathematics',
    chapterTopic: 'Physics, Chemistry & Geometry Visual Sheets',
    hasStudyFile: true,
    studyFileName: 'naxora_subject_mind_maps.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '2.4 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'subject_mind_maps',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_important_questions',
    name: 'Important Questions Collection',
    description:
      'Curated high-frequency exam questions workbook with step-by-step solving hints and final answer checks.',
    imageUrl: STORE_PRODUCT_IMAGES.importantQuestions,
    priceXp: 550,
    category: 'Premium Study Materials',
    studyProductType: 'Important Questions Collection',
    classLevel: 'common',
    subjectId: 'mathematics',
    chapterTopic: 'High-Yield Exam Numericals & Proofs Workbook',
    hasStudyFile: true,
    studyFileName: 'naxora_important_questions_collection.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '1.9 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'important_questions',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_exam_prep_planner',
    name: 'Exam Preparation Planner',
    description:
      '30-day exam preparation countdown schedule dividing syllabus closure, full mock tests, and rapid final-week revision.',
    imageUrl: STORE_PRODUCT_IMAGES.examPrepPlanner,
    priceXp: 400,
    category: 'Premium Study Materials',
    studyProductType: 'Exam Preparation Planner',
    classLevel: 'common',
    subjectId: 'general',
    chapterTopic: '30-Day Board & School Exam Countdown',
    hasStudyFile: true,
    studyFileName: 'naxora_exam_preparation_planner.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '1.3 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'exam_prep_planner',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_formula_sheets',
    name: 'Formula Sheets',
    description:
      'Crisp laminated-style Mathematics, Physics, and Chemistry master formula sheets for fast equation lookup before exams.',
    imageUrl: STORE_PRODUCT_IMAGES.formulaSheet,
    priceXp: 450,
    category: 'Premium Study Materials',
    studyProductType: 'Formula Sheets',
    classLevel: 'common',
    subjectId: 'physics',
    chapterTopic: 'All-in-One Physics & Mathematics Equations',
    hasStudyFile: true,
    studyFileName: 'naxora_formula_sheets.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '1.6 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'formula_sheets',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_quick_revision_guides',
    name: 'Quick Revision Guides',
    description:
      'Compact pocket revision guide with SI units, constants, high-yield flashcards, and exam-hall checklist rules.',
    imageUrl: STORE_PRODUCT_IMAGES.quickRevision,
    priceXp: 350,
    category: 'Premium Study Materials',
    studyProductType: 'Quick Revision Guides',
    classLevel: 'common',
    subjectId: 'biology',
    chapterTopic: '10-Minute Rapid Recall & Definitions Deck',
    hasStudyFile: true,
    studyFileName: 'naxora_quick_revision_guide.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '1.4 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'quick_revision_guides',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },

  // Class-Isolated Study Materials (Class 8, Class 9, Class 10)
  {
    id: 'reward_class8_science_notes',
    name: 'Class 8 Force, Pressure & Light Notes',
    description:
      'ICSE Class 8 exclusive chapter-wise revision notes covering Matter, Force & Pressure, Energy, and Light Refraction.',
    imageUrl: STORE_PRODUCT_IMAGES.chapterNotes,
    priceXp: 350,
    category: 'Premium Study Materials',
    studyProductType: 'Chapter-wise Revision Notes',
    classLevel: '8',
    subjectId: 'physics',
    chapterTopic: 'Class 8 ICSE Physics Ch 1-5 Complete Pack',
    hasStudyFile: true,
    studyFileName: 'class8_icse_physics_revision_notes.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '1.7 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'chapter_revision_notes',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_class9_chem_mindmaps',
    name: 'Class 9 Mole Concept & Bonding Mind Maps',
    description:
      'ICSE Class 9 exclusive Chemistry visual mind maps for Atomic Structure, Periodic Table, and Gas Laws.',
    imageUrl: STORE_PRODUCT_IMAGES.subjectMindMap,
    priceXp: 400,
    category: 'Premium Study Materials',
    studyProductType: 'Subject-wise Mind Maps',
    classLevel: '9',
    subjectId: 'chemistry',
    chapterTopic: 'Class 9 ICSE Chemistry Atomic & Periodic Maps',
    hasStudyFile: true,
    studyFileName: 'class9_icse_chemistry_mind_maps.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '2.0 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'subject_mind_maps',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_class10_board_questions',
    name: 'Class 10 ICSE Board Important Questions Bank',
    description:
      'ICSE Class 10 board-focused important questions & formula digest for Trigonometry, Mensuration, and Electricity.',
    imageUrl: STORE_PRODUCT_IMAGES.importantQuestions,
    priceXp: 500,
    category: 'Premium Study Materials',
    studyProductType: 'Important Questions Collection',
    classLevel: '10',
    subjectId: 'mathematics',
    chapterTopic: 'Class 10 ICSE Board High-Weightage Question Set',
    hasStudyFile: true,
    studyFileName: 'class10_icse_board_important_questions.pdf',
    studyFileMimeType: 'application/pdf',
    studyFileSize: '2.3 MB',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'studyReward',
    effectKey: 'important_questions',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },

  // =========================================================================
  // 2. PROFILE CUSTOMIZATION
  // =========================================================================
  {
    id: 'reward_premium_profile_frame',
    name: 'Premium Profile Frame',
    description:
      'Illuminate your student avatar across NAXORA with a brushed gold and sapphire aurora ring border.',
    imageUrl: STORE_PRODUCT_IMAGES.profileFrame,
    priceXp: 750,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'profileFrame',
    effectKey: 'aurora_ring',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'avatar_basic',
    name: 'Basic Avatar',
    description: 'Standard default student avatar with clean circular styling.',
    imageUrl: STORE_PRODUCT_IMAGES.scholarAvatar,
    priceXp: 0,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'avatar',
    effectKey: 'basic_avatar',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'avatar_premium',
    name: 'Premium Avatar',
    description: 'Exclusive polished scholar portrait with refined styling and contrast.',
    imageUrl: STORE_PRODUCT_IMAGES.scholarAvatar,
    priceXp: 500,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'avatar',
    effectKey: 'premium_avatar',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'avatar_gaming',
    name: 'Gaming Avatar',
    description: 'Custom gaming-themed profile shape with controller-inspired details and vibrant energy.',
    imageUrl: STORE_PRODUCT_IMAGES.scholarAvatar,
    priceXp: 1000,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'avatar',
    effectKey: 'gaming_avatar',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'avatar_developer',
    name: 'Developer Avatar',
    description: 'Futuristic technical profile frame with coding-inspired elements and cyan highlights.',
    imageUrl: STORE_PRODUCT_IMAGES.scholarAvatar,
    priceXp: 2000,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'avatar',
    effectKey: 'developer_avatar',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'avatar_cyber_tech',
    name: 'Cyber Tech Avatar',
    description: 'Unique futuristic profile shape with circuit patterns, subtle neon details, and technological design.',
    imageUrl: STORE_PRODUCT_IMAGES.scholarAvatar,
    priceXp: 3000,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'avatar',
    effectKey: 'cyber_tech_avatar',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'avatar_legendary',
    name: 'Legendary Avatar',
    description: 'Special premium shape with animated visual effects and supreme royal grading.',
    imageUrl: STORE_PRODUCT_IMAGES.scholarAvatar,
    priceXp: 5000,
    category: 'Profile Customization',
    availability: 'limited',
    stockQuantity: 25,
    status: 'published',
    effectSlot: 'avatar',
    effectKey: 'legendary_avatar',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_special_avatar',
    name: 'Special Scholar Avatar',
    description:
      'Equip an illustrated 3D NAXORA Scholar portrait avatar in your profile header, chat rooms, and leaderboard.',
    imageUrl: STORE_PRODUCT_IMAGES.scholarAvatar,
    priceXp: 600,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'avatar',
    effectKey: 'scholar_nova',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_animated_profile_badge',
    name: 'Animated Profile Badge',
    description:
      'Display a refined gold-and-cobalt enamel Scholar Crest badge directly beside your name.',
    imageUrl: STORE_PRODUCT_IMAGES.academicBadge,
    priceXp: 900,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'badge',
    effectKey: 'animated_pulse',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_custom_profile_background',
    name: 'Custom Profile Background',
    description:
      'Transform your Profile Hub banner with a deep obsidian and sapphire atmospheric workspace theme.',
    imageUrl: STORE_PRODUCT_IMAGES.profileTheme,
    priceXp: 850,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'profileBackground',
    effectKey: 'nebula_indigo',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },

  // =========================================================================
  // 3. EXCLUSIVE BADGES
  // =========================================================================
  {
    id: 'reward_genius_badge',
    name: 'Genius Badge',
    description:
      'Unlock the prestigious Genius Academic Crest badge to showcase high-accuracy problem solving.',
    imageUrl: STORE_PRODUCT_IMAGES.academicBadge,
    priceXp: 500,
    category: 'Exclusive Badges',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'badge',
    effectKey: 'genius',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_top_learner_badge',
    name: 'Top Learner Badge',
    description:
      'Earn the Top Learner distinction medal displayed next to your name on your profile and leaderboard.',
    imageUrl: STORE_PRODUCT_IMAGES.royalCrown,
    priceXp: 800,
    category: 'Exclusive Badges',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'badge',
    effectKey: 'top_learner',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_quiz_master_badge',
    name: 'Quiz Master Badge',
    description:
      'For relentless Quiz Lab champions. Equips a metallic Quiz Master honor badge on your account.',
    imageUrl: STORE_PRODUCT_IMAGES.academicBadge,
    priceXp: 1100,
    category: 'Exclusive Badges',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'badge',
    effectKey: 'quiz_master',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_legendary_learner_badge',
    name: 'Legendary Learner Badge',
    description:
      'The highest academic honor crest in NAXORA. Reserved for dedicated scholars mastering ICSE & JEE.',
    imageUrl: STORE_PRODUCT_IMAGES.royalCrown,
    priceXp: 2000,
    category: 'Exclusive Badges',
    availability: 'limited',
    stockQuantity: 100,
    status: 'published',
    effectSlot: 'badge',
    effectKey: 'legendary_learner',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },

  // =========================================================================
  // 4. APP THEMES
  // =========================================================================
  {
    id: 'reward_premium_app_theme',
    name: 'Premium Obsidian App Theme',
    description:
      'Unlock the signature NAXORA Royal Midnight & Sapphire interface accent palette across your workspace.',
    imageUrl: STORE_PRODUCT_IMAGES.profileTheme,
    priceXp: 1200,
    category: 'App Themes',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'appTheme',
    effectKey: 'royal_obsidian',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },

  // =========================================================================
  // 5. CHAT CUSTOMIZATION
  // =========================================================================
  {
    id: 'reward_special_chat_theme',
    name: 'Special Chat Theme',
    description:
      'Style your NAXORA Private Chat message bubbles and headers with a refined emerald and indigo finish.',
    imageUrl: STORE_PRODUCT_IMAGES.chatTheme,
    priceXp: 650,
    category: 'Chat Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'chatTheme',
    effectKey: 'emerald_indigo',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_custom_chat_background',
    name: 'Custom Chat Background',
    description:
      'Apply a crisp dark geometric slate wallpaper inside all your NAXORA Chat study rooms.',
    imageUrl: STORE_PRODUCT_IMAGES.chatTheme,
    priceXp: 550,
    category: 'Chat Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'chatBackground',
    effectKey: 'constellation',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_username_color_effect',
    name: 'Username Color Effect',
    description:
      'Give your display name a crisp sapphire-to-cyan gradient highlight on your profile and rankings.',
    imageUrl: STORE_PRODUCT_IMAGES.profileFrame,
    priceXp: 700,
    category: 'Chat Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'usernameEffect',
    effectKey: 'cyan_aurora',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },

  // =========================================================================
  // 6. SPECIAL REWARDS
  // =========================================================================
  {
    id: 'reward_golden_crown',
    name: 'Golden Crown',
    description:
      'Place a sculpted Royal Golden Crown emblem above your avatar on your profile and the NAXORA Leaderboard.',
    imageUrl: STORE_PRODUCT_IMAGES.royalCrown,
    priceXp: 2500,
    category: 'Special Rewards',
    availability: 'limited',
    stockQuantity: 50,
    status: 'published',
    effectSlot: 'crown',
    effectKey: 'royal_gold',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_vip_profile_tag',
    name: 'VIP Profile Tag',
    description:
      'Display an official gold VIP Honor tag next to your name on your profile, navbar, and leaderboard.',
    imageUrl: STORE_PRODUCT_IMAGES.royalCrown,
    priceXp: 1800,
    category: 'Special Rewards',
    availability: 'limited',
    stockQuantity: 100,
    status: 'published',
    effectSlot: 'vipTag',
    effectKey: 'vip_gold',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_special_username_effect',
    name: 'Special Username Effect',
    description:
      'Upgrade your display name to a prestigious metallic champagne-gold finish across NAXORA.',
    imageUrl: STORE_PRODUCT_IMAGES.profileFrame,
    priceXp: 1500,
    category: 'Special Rewards',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'usernameEffect',
    effectKey: 'golden_shimmer',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_exclusive_leaderboard_frame',
    name: 'Exclusive Leaderboard Frame',
    description:
      'Stand out on the NAXORA XP Leaderboard with a brushed gold champion highlight frame around your rank row.',
    imageUrl: STORE_PRODUCT_IMAGES.profileFrame,
    priceXp: 2200,
    category: 'Special Rewards',
    availability: 'limited',
    stockQuantity: 75,
    status: 'published',
    effectSlot: 'leaderboardFrame',
    effectKey: 'champion_gold',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_football_kit_aurora',
    name: 'Aurora Legends Football Kit',
    description:
      'Equip the exclusive gradient Aurora Legends 3D jersey, shorts & socks in NEXORA 3D Mini Football.',
    imageUrl: STORE_PRODUCT_IMAGES.profileTheme,
    priceXp: 450,
    category: 'Special Rewards',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'custom',
    effectKey: 'football_kit_aurora',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_football_boots_nitro',
    name: 'Nitro Gold Football Cleats',
    description:
      'Step onto the 3D stadium pitch wearing metallic Nitro Gold cleats for your customized player.',
    imageUrl: STORE_PRODUCT_IMAGES.academicBadge,
    priceXp: 350,
    category: 'Special Rewards',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'custom',
    effectKey: 'football_boots_nitro',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_football_ball_goldcup',
    name: 'Golden Cup Match Ball',
    description:
      'Unlock the shimmering Golden Cup 3D Championship Football design for stadium matches.',
    imageUrl: STORE_PRODUCT_IMAGES.royalCrown,
    priceXp: 550,
    category: 'Special Rewards',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'custom',
    effectKey: 'football_ball_goldcup',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
  {
    id: 'reward_football_hair_flame',
    name: 'Flame Mohawk Football Style',
    description:
      'Stand out in goal replays with the signature 3D Flame Mohawk striker hairstyle.',
    imageUrl: STORE_PRODUCT_IMAGES.scholarAvatar,
    priceXp: 300,
    category: 'Special Rewards',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'custom',
    effectKey: 'football_hair_flame',
    purchaseCount: 0,
    isBuiltIn: true,
    isDeleted: false,
    createdAt: SEED_TIMESTAMP_ISO,
    createdAtMs: SEED_TIMESTAMP_MS,
    updatedAt: SEED_TIMESTAMP_ISO,
    updatedAtMs: SEED_TIMESTAMP_MS,
  },
];

export interface StoreImageValidationResult {
  valid: boolean;
  error?: string;
}

export function validateStoreImageFile(file: {
  name: string;
  type: string;
  size: number;
}): StoreImageValidationResult {
  const mime = (file.type || '').toLowerCase();
  const extOk = /\.(png|jpe?g|webp)$/i.test(file.name || '');

  if (!ALLOWED_STORE_IMAGE_MIME_TYPES.has(mime) && !extOk) {
    return {
      valid: false,
      error: 'Unsupported image format. Please upload a PNG, JPG, JPEG, or WEBP image.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }
  if (file.size > STORE_IMAGE_MAX_BYTES) {
    return {
      valid: false,
      error: 'Image size exceeds the 5 MB limit. Please choose a smaller image.',
    };
  }
  return { valid: true };
}

export function validateStudyMaterialFile(file: {
  name: string;
  type: string;
  size: number;
}): StoreImageValidationResult {
  const mime = (file.type || '').toLowerCase();
  const extOk = /\.(pdf|docx?|txt|png|jpe?g|webp)$/i.test(file.name || '');

  if (!ALLOWED_STUDY_MATERIAL_MIME_TYPES.has(mime) && !extOk) {
    return {
      valid: false,
      error:
        'Unsupported study material format. Please upload a PDF, DOC, DOCX, TXT, PNG, JPG, or WEBP document.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'Selected study material file is empty.' };
  }
  if (file.size > STUDY_MATERIAL_MAX_BYTES) {
    return {
      valid: false,
      error: 'Study material file exceeds the 25 MB limit. Please upload a smaller file.',
    };
  }
  return { valid: true };
}

export interface StoreItemInputValidation {
  valid: boolean;
  error?: string;
}

export function validateStoreItemInput(input: {
  name: string;
  description: string;
  priceXp: number;
  category: XpStoreCategory;
  availability: XpStoreAvailability;
  stockQuantity: number | null;
  status: XpStoreItemStatus;
  imageUrl: string;
  classLevel?: StoreClassScope;
  subjectId?: StoreSubjectScope;
  studyProductType?: StudyMaterialProductType;
}): StoreItemInputValidation {
  const name = (input.name || '').trim();
  const desc = (input.description || '').trim();
  const img = (input.imageUrl || '').trim();

  if (name.length < 2 || name.length > 100) {
    return { valid: false, error: 'Item Name must be between 2 and 100 characters.' };
  }
  if (desc.length < 4 || desc.length > 600) {
    return { valid: false, error: 'Item Description must be between 4 and 600 characters.' };
  }
  if (!Number.isFinite(input.priceXp) || input.priceXp < 0 || input.priceXp > 1_000_000) {
    return { valid: false, error: 'XP Price must be a valid number (0 – 1,000,000 XP).' };
  }
  if (!ALL_VALID_XP_STORE_CATEGORIES.includes(input.category)) {
    return { valid: false, error: 'Please choose a valid Product Category.' };
  }
  if (input.availability !== 'unlimited' && input.availability !== 'limited') {
    return { valid: false, error: 'Availability must be Unlimited or Limited.' };
  }
  if (input.availability === 'limited') {
    if (
      input.stockQuantity === null ||
      !Number.isFinite(input.stockQuantity) ||
      input.stockQuantity < 0
    ) {
      return {
        valid: false,
        error: 'Limited availability items require a valid Stock Quantity (0 or more).',
      };
    }
  }
  if (!['published', 'draft', 'disabled'].includes(input.status)) {
    return { valid: false, error: 'Invalid product status.' };
  }
  if (!img) {
    return { valid: false, error: 'Please upload a Product Cover Image before saving.' };
  }
  if (img.startsWith('blob:') || img.startsWith('file:')) {
    return {
      valid: false,
      error: 'Temporary local preview URLs cannot be saved. Please wait for upload to finish.',
    };
  }
  if (
    input.classLevel &&
    !['8', '9', '10', 'common'].includes(input.classLevel)
  ) {
    return { valid: false, error: 'Class selection must be Class 8, Class 9, Class 10, or Common.' };
  }

  return { valid: true };
}

export function isStoreItemOutOfStock(item: XpStoreItem): boolean {
  return (
    item.availability === 'limited' &&
    typeof item.stockQuantity === 'number' &&
    item.stockQuantity <= 0
  );
}

/**
 * Class-wise isolation check for XP Store study materials:
 * - Admins see all classes.
 * - Non-study rewards (Profile Customization, Badges, Themes, Chat, Special Rewards) are visible to all classes.
 * - Study materials with classLevel === 'common' or undefined are visible to all classes.
 * - Study materials assigned to Class 8, Class 9, or Class 10 are visible ONLY to students in that class (or admins).
 */
export function isStoreItemVisibleToClass(
  item: Pick<XpStoreItem, 'category' | 'classLevel'>,
  options?: { userGrade?: string; isAdmin?: boolean }
): boolean {
  if (options?.isAdmin) return true;
  if (!isStudyMaterialCategory(item.category)) return true;
  if (!item.classLevel || item.classLevel === 'common') return true;
  if (!options?.userGrade) return true;

  const studentClass = normalizeStudentSchoolClass(options.userGrade, '8');
  return item.classLevel === studentClass;
}

export interface PurchaseEligibilityResult {
  allowed: boolean;
  code:
    | 'OK'
    | 'NOT_PUBLISHED'
    | 'CLASS_RESTRICTED'
    | 'ALREADY_OWNED'
    | 'OUT_OF_STOCK'
    | 'INSUFFICIENT_XP'
    | 'INVALID_PRICE';
  error?: string;
  remainingBalance: number;
}

export function evaluatePurchaseEligibility(params: {
  userXp: number;
  item: XpStoreItem;
  ownedItemIds: Iterable<string>;
  userGrade?: string;
  isAdmin?: boolean;
}): PurchaseEligibilityResult {
  const safeXp = Number.isFinite(params.userXp) ? Math.max(0, Math.floor(params.userXp)) : 0;
  const price = Number.isFinite(params.item.priceXp) ? Math.floor(params.item.priceXp) : 0;

  if (!Number.isFinite(params.item.priceXp) || price < 0) {
    return {
      allowed: false,
      code: 'INVALID_PRICE',
      error: 'Invalid item price.',
      remainingBalance: safeXp,
    };
  }
  if (params.item.status !== 'published' || params.item.isDeleted) {
    return {
      allowed: false,
      code: 'NOT_PUBLISHED',
      error: 'This reward is currently unavailable for purchase.',
      remainingBalance: safeXp,
    };
  }
  if (
    !isStoreItemVisibleToClass(params.item, {
      userGrade: params.userGrade,
      isAdmin: params.isAdmin,
    })
  ) {
    return {
      allowed: false,
      code: 'CLASS_RESTRICTED',
      error: `This study material is assigned exclusively to Class ${params.item.classLevel}.`,
      remainingBalance: safeXp,
    };
  }

  const ownedSet =
    params.ownedItemIds instanceof Set
      ? params.ownedItemIds
      : new Set(Array.from(params.ownedItemIds));

  if (ownedSet.has(params.item.id)) {
    return {
      allowed: false,
      code: 'ALREADY_OWNED',
      error: 'You already own this reward. Open My Inventory to access or activate it.',
      remainingBalance: safeXp,
    };
  }

  if (isStoreItemOutOfStock(params.item)) {
    return {
      allowed: false,
      code: 'OUT_OF_STOCK',
      error: 'This limited-edition reward is currently out of stock.',
      remainingBalance: safeXp,
    };
  }

  if (safeXp < price) {
    return {
      allowed: false,
      code: 'INSUFFICIENT_XP',
      error: INSUFFICIENT_XP_MESSAGE,
      remainingBalance: safeXp,
    };
  }

  return {
    allowed: true,
    code: 'OK',
    remainingBalance: safeXp - price,
  };
}

export function filterStoreItemsForUser(
  items: XpStoreItem[],
  options?: {
    category?: XpStoreCategory | 'All';
    subjectId?: StoreSubjectScope | 'all';
    classScope?: StoreClassScope | 'all';
    searchQuery?: string;
    userGrade?: string;
    isAdmin?: boolean;
  }
): XpStoreItem[] {
  const query = (options?.searchQuery || '').trim().toLowerCase();
  const category = options?.category || 'All';
  const subjectId = options?.subjectId || 'all';
  const classScope = options?.classScope || 'all';

  return items
    .map((item) => ({
      ...item,
      category: normalizeDisplayStoreCategory(item.category),
      imageUrl: resolveStoreItemImageUrl(item),
    }))
    .filter((item) => {
      if (item.isDeleted) return false;
      if (item.status !== 'published') return false;
      if (
        !isStoreItemVisibleToClass(item, {
          userGrade: options?.userGrade,
          isAdmin: options?.isAdmin,
        })
      ) {
        return false;
      }
      if (category !== 'All') {
        const normalizedTarget = normalizeDisplayStoreCategory(category);
        if (normalizeDisplayStoreCategory(item.category) !== normalizedTarget) {
          return false;
        }
      }
      if (subjectId !== 'all' && isStudyMaterialCategory(item.category)) {
        const itemSubj = item.subjectId || 'general';
        if (itemSubj !== subjectId) {
          return false;
        }
      }
      if (classScope !== 'all' && isStudyMaterialCategory(item.category)) {
        const itemClass = item.classLevel || 'common';
        if (itemClass !== classScope) {
          return false;
        }
      }
      if (query) {
        const hay = `${item.name} ${item.description} ${item.category} ${item.studyProductType || ''} ${item.subjectId || ''} ${item.chapterTopic || ''} ${item.classLevel ? `class ${item.classLevel}` : ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aStudy = isStudyMaterialCategory(a.category) ? 0 : 1;
      const bStudy = isStudyMaterialCategory(b.category) ? 0 : 1;
      if (aStudy !== bStudy) return aStudy - bStudy;
      return a.priceXp - b.priceXp || b.createdAtMs - a.createdAtMs;
    });
}

export interface AdminStoreBuckets {
  published: XpStoreItem[];
  drafts: XpStoreItem[];
  outOfStock: XpStoreItem[];
  disabled: XpStoreItem[];
  studyMaterials: XpStoreItem[];
}

export function categorizeStoreItemsForAdmin(items: XpStoreItem[]): AdminStoreBuckets {
  const active = items
    .filter((i) => !i.isDeleted)
    .map((item) => ({
      ...item,
      category: normalizeDisplayStoreCategory(item.category),
      imageUrl: resolveStoreItemImageUrl(item),
    }))
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  const published: XpStoreItem[] = [];
  const drafts: XpStoreItem[] = [];
  const outOfStock: XpStoreItem[] = [];
  const disabled: XpStoreItem[] = [];
  const studyMaterials: XpStoreItem[] = [];

  for (const item of active) {
    if (isStudyMaterialCategory(item.category)) {
      studyMaterials.push(item);
    }
    if (item.status === 'draft') {
      drafts.push(item);
    } else if (item.status === 'disabled') {
      disabled.push(item);
    } else if (isStoreItemOutOfStock(item)) {
      outOfStock.push(item);
    } else {
      published.push(item);
    }
  }

  return { published, drafts, outOfStock, disabled, studyMaterials };
}

export function computeEquippedRewardsUpdate(
  currentEquipped: EquippedRewards | undefined,
  inventory: UserInventoryItem[],
  itemId: string,
  activate: boolean
): {
  valid: boolean;
  error?: string;
  nextEquipped: EquippedRewards;
  deactivatedItemIds: string[];
} {
  const base: EquippedRewards = { ...(currentEquipped || {}) };
  const target = inventory.find((i) => i.itemId === itemId);
  if (!target) {
    return {
      valid: false,
      error: 'Item not found in your inventory.',
      nextEquipped: base,
      deactivatedItemIds: [],
    };
  }

  const slot = target.effectSlot;
  const deactivatedItemIds: string[] = [];

  if (activate) {
    const prevEquippedIdForSlot =
      slot === 'profileFrame'
        ? base.profileFrameId
        : slot === 'avatar'
        ? base.avatarId
        : slot === 'badge'
        ? base.badgeId
        : slot === 'profileBackground'
        ? base.profileBackgroundId
        : slot === 'appTheme'
        ? base.appThemeId
        : slot === 'chatTheme'
        ? base.chatThemeId
        : slot === 'chatBackground'
        ? base.chatBackgroundId
        : slot === 'usernameEffect'
        ? base.usernameEffectId
        : slot === 'crown'
        ? base.crownId
        : slot === 'vipTag'
        ? base.vipTagId
        : slot === 'leaderboardFrame'
        ? base.leaderboardFrameId
        : undefined;

    for (const inv of inventory) {
      if (
        inv.itemId !== itemId &&
        inv.effectSlot === slot &&
        (inv.isActive || inv.itemId === prevEquippedIdForSlot)
      ) {
        deactivatedItemIds.push(inv.itemId);
      }
    }
  }

  switch (slot) {
    case 'profileFrame':
      if (activate) {
        base.profileFrameId = target.itemId;
        base.profileFrameKey = target.effectKey;
      } else if (base.profileFrameId === target.itemId) {
        delete base.profileFrameId;
        delete base.profileFrameKey;
      }
      break;
    case 'avatar':
      if (activate) {
        base.avatarId = target.itemId;
        base.avatarKey = target.effectKey;
        base.avatarImageUrl = resolveStoreItemImageUrl({
          id: target.itemId,
          imageUrl: target.itemImage,
          category: target.category,
          effectSlot: target.effectSlot,
          effectKey: target.effectKey,
          studyProductType: target.studyProductType,
        });
      } else if (base.avatarId === target.itemId) {
        delete base.avatarId;
        delete base.avatarKey;
        delete base.avatarImageUrl;
      }
      break;
    case 'badge':
      if (activate) {
        base.badgeId = target.itemId;
        base.badgeKey = target.effectKey;
        base.badgeLabel = target.itemName;
      } else if (base.badgeId === target.itemId) {
        delete base.badgeId;
        delete base.badgeKey;
        delete base.badgeLabel;
      }
      break;
    case 'profileBackground':
      if (activate) {
        base.profileBackgroundId = target.itemId;
        base.profileBackgroundKey = target.effectKey;
      } else if (base.profileBackgroundId === target.itemId) {
        delete base.profileBackgroundId;
        delete base.profileBackgroundKey;
      }
      break;
    case 'appTheme':
      if (activate) {
        base.appThemeId = target.itemId;
        base.appThemeKey = target.effectKey;
      } else if (base.appThemeId === target.itemId) {
        delete base.appThemeId;
        delete base.appThemeKey;
      }
      break;
    case 'chatTheme':
      if (activate) {
        base.chatThemeId = target.itemId;
        base.chatThemeKey = target.effectKey;
      } else if (base.chatThemeId === target.itemId) {
        delete base.chatThemeId;
        delete base.chatThemeKey;
      }
      break;
    case 'chatBackground':
      if (activate) {
        base.chatBackgroundId = target.itemId;
        base.chatBackgroundKey = target.effectKey;
      } else if (base.chatBackgroundId === target.itemId) {
        delete base.chatBackgroundId;
        delete base.chatBackgroundKey;
      }
      break;
    case 'usernameEffect':
      if (activate) {
        base.usernameEffectId = target.itemId;
        base.usernameEffectKey = target.effectKey;
      } else if (base.usernameEffectId === target.itemId) {
        delete base.usernameEffectId;
        delete base.usernameEffectKey;
      }
      break;
    case 'crown':
      if (activate) {
        base.crownId = target.itemId;
        base.crownKey = target.effectKey;
      } else if (base.crownId === target.itemId) {
        delete base.crownId;
        delete base.crownKey;
      }
      break;
    case 'vipTag':
      if (activate) {
        base.vipTagId = target.itemId;
        base.vipTagKey = target.effectKey;
      } else if (base.vipTagId === target.itemId) {
        delete base.vipTagId;
        delete base.vipTagKey;
      }
      break;
    case 'leaderboardFrame':
      if (activate) {
        base.leaderboardFrameId = target.itemId;
        base.leaderboardFrameKey = target.effectKey;
      } else if (base.leaderboardFrameId === target.itemId) {
        delete base.leaderboardFrameId;
        delete base.leaderboardFrameKey;
      }
      break;
    default:
      break;
  }

  return {
    valid: true,
    nextEquipped: base,
    deactivatedItemIds,
  };
}

export function inferDefaultEffectSlotForCategory(
  category: XpStoreCategory
): XpRewardEffectSlot {
  switch (category) {
    case 'Premium Study Materials':
    case 'Study Rewards':
      return 'studyReward';
    case 'Profile Customization':
      return 'profileFrame';
    case 'Exclusive Badges':
      return 'badge';
    case 'App Themes':
      return 'appTheme';
    case 'Chat Customization':
      return 'chatTheme';
    case 'Special Rewards':
      return 'crown';
    default:
      return 'custom';
  }
}

export function inferEffectKeyForStudyType(studyProductType?: StudyMaterialProductType): string {
  switch (studyProductType) {
    case 'Premium Digital Notes':
      return 'premium_digital_notes';
    case 'Revision Planner':
      return 'revision_planner';
    case 'SSL Mind Maps':
      return 'ssl_mind_maps';
    case 'Premium Study Planner':
      return 'premium_study_planner';
    case 'Chapter-wise Revision Notes':
      return 'chapter_revision_notes';
    case 'Subject-wise Mind Maps':
      return 'subject_mind_maps';
    case 'Important Questions Collection':
      return 'important_questions';
    case 'Exam Preparation Planner':
      return 'exam_prep_planner';
    case 'Formula Sheets':
      return 'formula_sheets';
    case 'Quick Revision Guides':
      return 'quick_revision_guides';
    default:
      return 'premium_digital_notes';
  }
}

export interface RewardVisualStyles {
  avatarFrameClass: string;
  usernameClass: string;
  profileBannerClass: string;
  leaderboardRowClass: string;
  appThemeAccentClass: string;
  hasCrown: boolean;
  hasVipTag: boolean;
  badgeLabel?: string;
}

export type AvatarDesignKey =
  | 'basic_avatar'
  | 'premium_avatar'
  | 'gaming_avatar'
  | 'developer_avatar'
  | 'cyber_tech_avatar'
  | 'legendary_avatar'
  | 'scholar_nova';

export interface AvatarVisualProfile {
  key: AvatarDesignKey;
  label: string;
  shapeName: 'circle' | 'octagon' | 'controller_hud' | 'hex_terminal' | 'cyber_chamfer' | 'legendary_prism' | 'orbital_crest';
  clipPath: string;
  accentHex: string;
  secondaryHex: string;
  surfaceBg: string;
  animated: boolean;
}

const AVATAR_ALIAS_MAP: Record<string, AvatarDesignKey> = {
  basic: 'basic_avatar',
  avatar_basic: 'basic_avatar',
  basic_avatar: 'basic_avatar',
  premium: 'premium_avatar',
  avatar_premium: 'premium_avatar',
  premium_avatar: 'premium_avatar',
  gaming: 'gaming_avatar',
  avatar_gaming: 'gaming_avatar',
  gaming_avatar: 'gaming_avatar',
  developer: 'developer_avatar',
  avatar_developer: 'developer_avatar',
  developer_avatar: 'developer_avatar',
  cyber_tech: 'cyber_tech_avatar',
  avatar_cyber_tech: 'cyber_tech_avatar',
  cyber_tech_avatar: 'cyber_tech_avatar',
  legendary: 'legendary_avatar',
  avatar_legendary: 'legendary_avatar',
  legendary_avatar: 'legendary_avatar',
  reward_special_avatar: 'scholar_nova',
  scholar_nova: 'scholar_nova',
};

export function resolveAvatarVisualProfile(
  equippedOrKey?: EquippedRewards | string | null
): AvatarVisualProfile {
  const rawKey =
    typeof equippedOrKey === 'string'
      ? equippedOrKey
      : equippedOrKey?.avatarKey || equippedOrKey?.avatarId || 'basic_avatar';
  const normalized = AVATAR_ALIAS_MAP[String(rawKey || '').trim()] || 'basic_avatar';

  switch (normalized) {
    case 'premium_avatar':
      return {
        key: 'premium_avatar',
        label: 'Premium Scholar Crest',
        shapeName: 'octagon',
        clipPath: 'polygon(24% 4%, 76% 4%, 96% 24%, 96% 76%, 76% 96%, 24% 96%, 4% 76%, 4% 24%)',
        accentHex: '#f59e0b',
        secondaryHex: '#6366f1',
        surfaceBg: 'linear-gradient(135deg, #312e81, #b45309)',
        animated: false,
      };
    case 'gaming_avatar':
      return {
        key: 'gaming_avatar',
        label: 'Gaming Controller HUD',
        shapeName: 'controller_hud',
        clipPath: 'polygon(14% 6%, 36% 6%, 43% 14%, 57% 14%, 64% 6%, 86% 6%, 96% 24%, 96% 76%, 82% 94%, 64% 94%, 56% 86%, 44% 86%, 36% 94%, 18% 94%, 4% 76%, 4% 24%)',
        accentHex: '#10b981',
        secondaryHex: '#8b5cf6',
        surfaceBg: 'linear-gradient(135deg, #064e3b, #4c1d95)',
        animated: false,
      };
    case 'developer_avatar':
      return {
        key: 'developer_avatar',
        label: 'Developer Hex Terminal',
        shapeName: 'hex_terminal',
        clipPath: 'polygon(50% 2%, 94% 25%, 94% 75%, 50% 98%, 6% 75%, 6% 25%)',
        accentHex: '#06b6d4',
        secondaryHex: '#3b82f6',
        surfaceBg: 'linear-gradient(135deg, #0f172a, #0e7490)',
        animated: false,
      };
    case 'cyber_tech_avatar':
      return {
        key: 'cyber_tech_avatar',
        label: 'Cyber Tech Visor Frame',
        shapeName: 'cyber_chamfer',
        clipPath: 'polygon(18% 2%, 82% 2%, 98% 22%, 98% 66%, 80% 96%, 20% 96%, 2% 66%, 2% 22%)',
        accentHex: '#22d3ee',
        secondaryHex: '#d946ef',
        surfaceBg: 'linear-gradient(135deg, #082f49, #701a75)',
        animated: true,
      };
    case 'legendary_avatar':
      return {
        key: 'legendary_avatar',
        label: 'Legendary Sovereign Prism',
        shapeName: 'legendary_prism',
        clipPath: 'polygon(50% 1%, 67% 12%, 88% 12%, 95% 32%, 99% 50%, 91% 71%, 79% 90%, 50% 99%, 21% 90%, 9% 71%, 1% 50%, 5% 32%, 12% 12%, 33% 12%)',
        accentHex: '#fbbf24',
        secondaryHex: '#f43f5e',
        surfaceBg: 'linear-gradient(135deg, #78350f, #9f1239, #4338ca)',
        animated: true,
      };
    case 'scholar_nova':
      return {
        key: 'scholar_nova',
        label: 'NAXORA Scholar Crest',
        shapeName: 'orbital_crest',
        clipPath: 'polygon(28% 3%, 72% 3%, 97% 28%, 97% 72%, 72% 97%, 28% 97%, 3% 72%, 3% 28%)',
        accentHex: '#818cf8',
        secondaryHex: '#38bdf8',
        surfaceBg: 'linear-gradient(135deg, #1e1b4b, #0369a1)',
        animated: false,
      };
    case 'basic_avatar':
    default:
      return {
        key: 'basic_avatar',
        label: 'Basic Avatar',
        shapeName: 'circle',
        clipPath: 'circle(48% at 50% 50%)',
        accentHex: '#6366f1',
        secondaryHex: '#64748b',
        surfaceBg: 'linear-gradient(135deg, #1e293b, #334155)',
        animated: false,
      };
  }
}

export function getRewardVisualStyles(equipped?: EquippedRewards): RewardVisualStyles {
  const frameKey = equipped?.profileFrameKey;
  const userEffect = equipped?.usernameEffectKey;
  const bgKey = equipped?.profileBackgroundKey;
  const lbKey = equipped?.leaderboardFrameKey;
  const themeKey = equipped?.appThemeKey;

  const avatarFrameClass =
    frameKey === 'aurora_ring'
      ? 'ring-[3px] ring-indigo-500 ring-offset-2 ring-offset-slate-900 shadow-lg shadow-indigo-500/40'
      : frameKey
      ? 'ring-[3px] ring-amber-400 ring-offset-2 ring-offset-slate-900 shadow-md shadow-amber-400/30'
      : 'ring-2 ring-indigo-200 dark:ring-indigo-800';

  const usernameClass =
    userEffect === 'golden_shimmer'
      ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400 bg-clip-text text-transparent font-extrabold'
      : userEffect === 'cyan_aurora'
      ? 'bg-gradient-to-r from-cyan-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent font-extrabold'
      : userEffect
      ? 'text-indigo-500 dark:text-indigo-300 font-extrabold'
      : '';

  const profileBannerClass =
    bgKey === 'nebula_indigo'
      ? 'bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#312E81] border-indigo-500/40'
      : bgKey
      ? 'bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 border-purple-500/40'
      : 'bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border-slate-800';

  const leaderboardRowClass =
    lbKey === 'champion_gold'
      ? 'ring-2 ring-amber-400/80 bg-amber-50/70 dark:bg-amber-950/25'
      : lbKey
      ? 'ring-2 ring-indigo-400/70 bg-indigo-50/60 dark:bg-indigo-950/25'
      : '';

  const appThemeAccentClass = themeKey === 'royal_obsidian' ? 'naxora-royal-theme' : '';

  return {
    avatarFrameClass,
    usernameClass,
    profileBannerClass,
    leaderboardRowClass,
    appThemeAccentClass,
    hasCrown: Boolean(equipped?.crownKey),
    hasVipTag: Boolean(equipped?.vipTagKey),
    badgeLabel: equipped?.badgeLabel,
  };
}

export interface UnifiedXpHistoryRow {
  id: string;
  type: 'earn' | 'spend';
  title: string;
  subtitle: string;
  xpDelta: number;
  previousBalance?: number;
  newBalance?: number;
  createdAt: string;
  createdAtMs: number;
}

export function mergeXpTransactionHistory(
  earnedEvents: XpEventRecord[],
  spendTransactions: XpTransactionRecord[]
): UnifiedXpHistoryRow[] {
  const rows: UnifiedXpHistoryRow[] = [];

  for (const ev of earnedEvents) {
    rows.push({
      id: `earn_${ev.id}`,
      type: 'earn',
      title: ev.description || 'Learning Activity Completed',
      subtitle: ev.activityType.replace(/_/g, ' '),
      xpDelta: Math.abs(ev.points),
      createdAt: ev.createdAt,
      createdAtMs: ev.createdAtMs,
    });
  }

  for (const tx of spendTransactions) {
    rows.push({
      id: `spend_${tx.id}`,
      type: tx.type,
      title: tx.itemName,
      subtitle: tx.category ? `XP Store • ${tx.category}` : 'XP Store Redemption',
      xpDelta: tx.type === 'spend' ? -Math.abs(tx.xpAmount) : Math.abs(tx.xpAmount),
      previousBalance: tx.previousBalance,
      newBalance: tx.newBalance,
      createdAt: tx.createdAt,
      createdAtMs: tx.createdAtMs,
    });
  }

  return rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
}
