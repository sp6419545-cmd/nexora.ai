import { UserProfile } from '../types';

export const ALLOWED_GRADES = ['8', '9', '10', 'jee_foundation', 'jee_prep'] as const;
export const ALLOWED_CURRICULA: UserProfile['curriculum'][] = ['ICSE'];
export const ALLOWED_TARGET_EXAMS: UserProfile['targetExam'][] = [
  'ICSE Board',
  'JEE Foundation',
  'JEE Main',
  'JEE Advanced',
  'Olympiad',
];

export const MIN_DAILY_STUDY_GOAL_MINUTES = 15;
export const MAX_DAILY_STUDY_GOAL_MINUTES = 720;

export interface ProfileSettingsInput {
  name: string;
  grade: string;
  curriculum: UserProfile['curriculum'];
  targetExam: UserProfile['targetExam'];
  dailyStudyGoalMinutes: number;
}

export function validateDisplayName(name: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return { valid: false, trimmed: '', error: 'Display name is required.' };
  }
  if (trimmed.length > 100) {
    return {
      valid: false,
      trimmed,
      error: 'Display name must be 100 characters or fewer.',
    };
  }
  return { valid: true, trimmed };
}

export function clampDailyStudyGoal(minutes: number): number {
  if (!Number.isFinite(minutes)) return 120;
  return Math.max(
    MIN_DAILY_STUDY_GOAL_MINUTES,
    Math.min(MAX_DAILY_STUDY_GOAL_MINUTES, Math.round(minutes))
  );
}

export function recommendTargetExamForGrade(grade: string): UserProfile['targetExam'] {
  if (grade === '8' || grade === '9' || grade === '10') {
    return 'ICSE Board';
  }
  if (grade === 'jee_foundation') {
    return 'JEE Foundation';
  }
  return 'JEE Advanced';
}

export function normalizeUserSettingsPayload(
  input: ProfileSettingsInput
): ProfileSettingsInput {
  const nameResult = validateDisplayName(input.name);
  if (!nameResult.valid) {
    throw new Error(nameResult.error || 'Invalid display name.');
  }

  const normalizedGrade =
    input.grade === '11' || input.grade === '12'
      ? 'jee_prep'
      : (ALLOWED_GRADES as readonly string[]).includes(input.grade)
      ? input.grade
      : '10';
  const curriculum: UserProfile['curriculum'] = 'ICSE';
  const targetExam = ALLOWED_TARGET_EXAMS.includes(input.targetExam)
    ? input.targetExam
    : recommendTargetExamForGrade(normalizedGrade);
  const dailyStudyGoalMinutes = clampDailyStudyGoal(input.dailyStudyGoalMinutes);

  return {
    name: nameResult.trimmed,
    grade: normalizedGrade,
    curriculum,
    targetExam,
    dailyStudyGoalMinutes,
  };
}

export type ThemePreference = 'light' | 'dark' | 'midnight_aurora' | 'ocean' | 'aurora';

export function normalizeThemePreference(
  raw: unknown,
  fallback: ThemePreference = 'light'
): ThemePreference {
  if (raw === 'dark' || raw === 'light' || raw === 'midnight_aurora' || raw === 'ocean') {
    return raw;
  }
  if (raw === 'aurora') return 'midnight_aurora';
  return fallback;
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'NX';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
