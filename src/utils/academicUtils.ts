import { Chapter, SubjectId, SubjectInfo } from '../types';

export const CANONICAL_SUBJECT_IDS: readonly SubjectId[] = [
  'physics',
  'chemistry',
  'biology',
  'mathematics',
  'english',
  'hindi',
  'computer_science',
  'history_civics',
  'geography',
] as const;

/**
 * Normalizes legacy Firestore/local aliases ('english_language', 'english_literature',
 * 'computer_applications') to the unified 9-subject ICSE catalog without cross-mixing subjects.
 */
export function normalizeSubjectId(raw?: string | null): SubjectId {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'english' || val === 'english_language' || val === 'english_literature') {
    return 'english';
  }
  if (val === 'computer_applications') return 'computer_science';
  if ((CANONICAL_SUBJECT_IDS as readonly string[]).includes(val)) {
    return val as SubjectId;
  }
  return 'physics';
}

/**
 * Checks whether an item's subjectId strictly matches a selected filter.
 */
export function matchesSubjectFilter(
  itemSubjectId: string | undefined | null,
  selectedSubject: SubjectId | 'all' | string
): boolean {
  if (!selectedSubject || selectedSubject === 'all') return true;
  if (!itemSubjectId) return false;
  return normalizeSubjectId(itemSubjectId) === normalizeSubjectId(selectedSubject);
}

/**
 * Returns the canonical list of 9 subjects for display across ICSE portals.
 */
export function getCanonicalSubjects(subjects: readonly SubjectInfo[]): SubjectInfo[] {
  return subjects.filter((s) => (CANONICAL_SUBJECT_IDS as readonly string[]).includes(s.id));
}

/**
 * Returns chapters strictly belonging to the selected classLevel & subjectId.
 */
export function getChaptersForClassAndSubject(
  chapters: readonly Chapter[],
  classLevel: string,
  subjectId: SubjectId | 'all'
): Chapter[] {
  return chapters.filter((ch) => {
    const classOk = !classLevel || classLevel === 'all' || ch.classLevel === classLevel;
    const subOk = subjectId === 'all' || matchesSubjectFilter(ch.subjectId, subjectId);
    return classOk && subOk;
  });
}

export interface MaterialFilterCriteria {
  classLevel: string; // '8' | '9' | '10' | 'jee_foundation' | 'jee_prep' | 'all'
  subjectId: SubjectId | 'all' | string;
  chapter?: string; // 'all' or chapter title substring/exact
  searchQuery?: string;
}

/**
 * Strictly isolates published Admin study materials (Images, PDFs, Notes)
 * by classLevel, subjectId, optional chapter, and search query.
 * NEVER treats untagged items (!item.classLevel or !item.subjectId) as wildcards
 * when a specific classLevel or subjectId filter is selected.
 */
export function filterAdminResourcesByClassAndSubject<
  T extends {
    isPublished?: boolean;
    classLevel?: string;
    subjectId?: string;
    chapter?: string;
    topic?: string;
    title?: string;
    description?: string;
    fileName?: string;
    content?: string;
  }
>(items: readonly T[], criteria: MaterialFilterCriteria, includeUnpublished = false): T[] {
  const q = (criteria.searchQuery || '').trim().toLowerCase();
  const chapterFilter = (criteria.chapter || '').trim().toLowerCase();

  return items.filter((item) => {
    if (!includeUnpublished && item.isPublished !== true) return false;

    if (criteria.classLevel && criteria.classLevel !== 'all') {
      if (item.classLevel !== criteria.classLevel) return false;
    }

    if (criteria.subjectId && criteria.subjectId !== 'all') {
      if (!matchesSubjectFilter(item.subjectId, criteria.subjectId)) return false;
    }

    if (chapterFilter && chapterFilter !== 'all') {
      const itemChap = (item.chapter || '').trim().toLowerCase();
      if (!itemChap || (!itemChap.includes(chapterFilter) && !chapterFilter.includes(itemChap))) {
        return false;
      }
    }

    if (q) {
      const haystacks = [
        item.title,
        item.description,
        item.chapter,
        item.topic,
        item.fileName,
        item.content,
      ];
      return haystacks.some((h) => (h || '').toLowerCase().includes(q));
    }

    return true;
  });
}

export interface RegistrationValidationResult {
  valid: boolean;
  name: string;
  grade: '8' | '9' | '10' | 'jee_foundation' | 'jee_prep';
  curriculum: 'ICSE';
  error?: string;
}

export function validateRegistrationForm(input: {
  name: string;
  grade: string;
}): RegistrationValidationResult {
  const trimmedName = (input.name || '').trim().replace(/\s+/g, ' ');
  const allowedGrades = new Set(['8', '9', '10', 'jee_foundation', 'jee_prep']);
  const grade = (allowedGrades.has(input.grade) ? input.grade : '10') as
    | '8'
    | '9'
    | '10'
    | 'jee_foundation'
    | 'jee_prep';

  if (trimmedName.length < 2) {
    return {
      valid: false,
      name: trimmedName,
      grade,
      curriculum: 'ICSE',
      error: 'Please enter your full name (at least 2 characters).',
    };
  }
  if (trimmedName.length > 100) {
    return {
      valid: false,
      name: trimmedName,
      grade,
      curriculum: 'ICSE',
      error: 'Name must be 100 characters or fewer.',
    };
  }

  return {
    valid: true,
    name: trimmedName,
    grade,
    curriculum: 'ICSE',
  };
}
