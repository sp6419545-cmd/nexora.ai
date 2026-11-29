export type SchoolClassLevel = '8' | '9' | '10';

export const SCHOOL_CLASS_LEVELS: readonly SchoolClassLevel[] = ['8', '9', '10'] as const;

export const NAXORA_JEE_SECTIONS = [
  'JEE Foundation',
  'JEE Preparation',
  'JEE Main',
  'JEE Advanced',
  'Physics',
  'Chemistry',
  'Mathematics',
  'Practice Questions',
  'Mock Tests',
  'Study Materials',
  'Performance Tracking',
] as const;

export type NaxoraJeeSection = (typeof NAXORA_JEE_SECTIONS)[number];

export function normalizeStudentSchoolClass(
  rawGrade?: string | null,
  fallback: SchoolClassLevel = '10'
): SchoolClassLevel {
  if (rawGrade === '8' || rawGrade === '9' || rawGrade === '10') {
    return rawGrade;
  }
  return fallback;
}

export function isSchoolClassTrack(track?: string | null): track is SchoolClassLevel {
  return track === '8' || track === '9' || track === '10';
}

export function isJeeTrack(track?: string | null): boolean {
  return track === 'jee' || track === 'jee_foundation' || track === 'jee_prep';
}

export interface ClassAccessContext {
  isAdmin: boolean;
  userGrade?: string | null;
}

export function getVisibleTracksForUser(ctx: ClassAccessContext): Array<'8' | '9' | '10' | 'jee'> {
  if (ctx.isAdmin) {
    return ['8', '9', '10', 'jee'];
  }
  const lockedClass = normalizeStudentSchoolClass(ctx.userGrade, '8');
  return [lockedClass, 'jee'];
}

export function canAccessClassTrack(requestedTrack: string, ctx: ClassAccessContext): boolean {
  if (ctx.isAdmin) return true;
  if (isJeeTrack(requestedTrack)) return true;
  if (isSchoolClassTrack(requestedTrack)) {
    return requestedTrack === normalizeStudentSchoolClass(ctx.userGrade, '8');
  }
  return false;
}

export function resolveEffectiveClassForUser(
  requestedTrack: string,
  ctx: ClassAccessContext
): string {
  if (ctx.isAdmin) {
    if (isSchoolClassTrack(requestedTrack) || isJeeTrack(requestedTrack)) {
      return requestedTrack;
    }
    return normalizeStudentSchoolClass(ctx.userGrade, '8');
  }
  if (isJeeTrack(requestedTrack)) {
    return requestedTrack === 'jee' ? 'jee_prep' : requestedTrack;
  }
  return normalizeStudentSchoolClass(ctx.userGrade, '8');
}

export interface ClassScopedResource {
  classLevel?: string | null;
  isPublished?: boolean;
}

export function filterResourcesByClassAccess<T extends ClassScopedResource>(
  items: T[],
  ctx: ClassAccessContext & {
    selectedClassFilter?: string;
    includeUnpublished?: boolean;
  }
): T[] {
  const studentClass = normalizeStudentSchoolClass(ctx.userGrade, '8');
  const filter = ctx.selectedClassFilter || (ctx.isAdmin ? 'all' : studentClass);

  return items.filter((item) => {
    if (!ctx.includeUnpublished && item.isPublished === false) {
      return false;
    }

    const level = item.classLevel || '';

    if (ctx.isAdmin) {
      if (filter === 'all') return true;
      if (filter === 'jee') return isJeeTrack(level);
      return level === filter;
    }

    // Normal student strict isolation:
    // NEVER leak school class materials from a different class (8 vs 9 vs 10).
    if (isSchoolClassTrack(level) && level !== studentClass) {
      return false;
    }

    if (filter === 'jee' || filter === 'jee_foundation' || filter === 'jee_prep') {
      return isJeeTrack(level);
    }
    if (filter === 'all') {
      return level === studentClass || isJeeTrack(level);
    }
    return level === studentClass;
  });
}

export function isDirectAdminRoute(pathname: string, search: string, hash: string = ''): boolean {
  const cleanPath = (pathname || '').trim().toLowerCase();
  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    return true;
  }
  try {
    const params = new URLSearchParams(search || '');
    const viewParam = (params.get('view') || '').trim().toLowerCase();
    if (viewParam === 'admin') return true;
  } catch {}
  const cleanHash = (hash || '').trim().toLowerCase();
  if (cleanHash === '#admin' || cleanHash.startsWith('#/admin')) {
    return true;
  }
  return false;
}

export function formatPortalTrackDisplayName(track: string): string {
  if (track === '8') return 'Class 8 Portal';
  if (track === '9') return 'Class 9 Portal';
  if (track === '10') return 'Class 10 Portal';
  if (isJeeTrack(track)) return 'NAXORA JEE';
  return `Class ${track}`;
}
