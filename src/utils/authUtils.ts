/**
 * Pure utility functions for NEXORA AI authentication and user profile transformation
 */

import { UserProfile, UserRole } from '../types';

export const DEFAULT_NEXORA_AVATAR =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%234f46e5'/%3E%3Cstop offset='100%25' stop-color='%239333ea'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='128' height='128' rx='32' fill='url(%23g)'/%3E%3Cpath d='M38 90V38h13l26 32V38h13v52H77L51 58v32H38z' fill='%23ffffff'/%3E%3C/svg%3E";

export function sanitizeUserProfile(raw: Record<string, any>): UserProfile {
  const role: UserRole = raw.role === 'admin' ? 'admin' : raw.role === 'teacher' ? 'teacher' : 'student';
  const grade = typeof raw.grade === 'string' && raw.grade ? raw.grade : '10';
  // Enforce ICSE curriculum exclusively
  const curriculum: 'ICSE' = 'ICSE';

  const defaultTargetExam = ['8', '9', '10', 'jee_foundation'].includes(grade)
    ? 'JEE Foundation'
    : 'JEE Advanced';

  const sanitizedTargetExam: UserProfile['targetExam'] =
    raw.targetExam === 'Board Exams'
      ? 'ICSE Board'
      : raw.targetExam || defaultTargetExam;

  return {
    id: String(raw.uid || raw.id || 'anonymous'),
    uid: String(raw.uid || raw.id || 'anonymous'),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'NEXORA Scholar',
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    avatar:
      typeof raw.photoURL === 'string' && raw.photoURL
        ? raw.photoURL
        : typeof raw.avatar === 'string' && raw.avatar && !raw.avatar.includes('unsplash.com')
        ? raw.avatar
        : DEFAULT_NEXORA_AVATAR,
    photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : undefined,
    role,
    grade,
    curriculum,
    targetExam: sanitizedTargetExam,
    registrationCompleted:
      typeof raw.registrationCompleted === 'boolean' ? raw.registrationCompleted : true,
    xp: typeof raw.xp === 'number' && raw.xp >= 0 ? raw.xp : 0,
    streakDays: typeof raw.streakDays === 'number' && raw.streakDays >= 0 ? raw.streakDays : 1,
    completedChapters: typeof raw.completedChapters === 'number' && raw.completedChapters >= 0 ? raw.completedChapters : 0,
    quizzesTaken: typeof raw.quizzesTaken === 'number' && raw.quizzesTaken >= 0 ? raw.quizzesTaken : 0,
    accuracy: typeof raw.accuracy === 'number' && raw.accuracy >= 0 && raw.accuracy <= 100 ? raw.accuracy : 100,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
    lastLoginAt: raw.lastLoginAt ? String(raw.lastLoginAt) : undefined,
  };
}

export function formatAuthErrorMessage(codeOrMessage: string): string {
  if (codeOrMessage.includes('popup-closed-by-user')) {
    return 'Sign-in cancelled: The Google authentication pop-up window was closed before completion.';
  }
  if (codeOrMessage.includes('popup-blocked')) {
    return 'Pop-up blocked: Your browser prevented the Google sign-in window from opening. Please enable pop-ups for this site.';
  }
  if (codeOrMessage.includes('network-request-failed')) {
    return 'Network connectivity error: Please verify your internet connection.';
  }
  if (codeOrMessage.includes('unauthorized-domain')) {
    return 'Firebase Domain Authorization: This host domain is waiting for authorization in the Firebase Console.';
  }
  return codeOrMessage || 'Authentication failed. Please try again.';
}

export const SUPER_ADMIN_EMAIL = 'vermasantosh15885@gmail.com';

export function isOwnerEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL);
}

export function isAuthorizedAdmin(
  email?: string | null,
  emailVerified?: boolean | null,
  serverVerifiedAdmin?: boolean
): boolean {
  if (!isOwnerEmail(email)) {
    return false;
  }
  if (emailVerified !== true) {
    return false;
  }
  return serverVerifiedAdmin !== false;
}
