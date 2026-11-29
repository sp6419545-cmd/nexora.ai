import { AcademicTrack, SubjectId } from '../types';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
export const MAX_ADMIN_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_PDF_MIME_TYPES = ['application/pdf'] as const;
export const MAX_ADMIN_PDF_BYTES = 25 * 1024 * 1024; // 25 MB

export const VALID_SUBJECT_IDS: readonly SubjectId[] = [
  'physics',
  'chemistry',
  'biology',
  'mathematics',
  'english_language',
  'english_literature',
  'hindi',
  'computer_science',
  'history_civics',
  'geography',
  'english',
  'computer_applications',
] as const;

export const VALID_CLASS_LEVELS: readonly AcademicTrack[] = [
  '8',
  '9',
  '10',
  '11',
  '12',
  'jee_foundation',
  'jee_prep',
] as const;

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  normalizedMimeType?: 'image/jpeg' | 'image/jpg' | 'image/png' | 'image/webp' | 'application/pdf';
}

export function formatReadableFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace(/\.00$/, '')} MB`;
}

export function sanitizeStorageFileName(name: string): string {
  const cleaned = name.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || `file_${Date.now()}`;
}

export function ensurePdfDownloadFileName(titleOrFileName: string): string {
  const base = titleOrFileName.trim().replace(/[\\/:*?"<>|]/g, '_');
  if (!base) return 'nexora-study-material.pdf';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

export function validateAdminImageFile(file: {
  name: string;
  type: string;
  size: number;
}): FileValidationResult {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const mimeLower = (file.type || '').toLowerCase();
  const isAllowedMime = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeLower);

  if (!isAllowedMime && !hasValidExt) {
    return {
      valid: false,
      error: 'Only JPG, JPEG, PNG, and WEBP image files are supported.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected image file appears to be empty.',
    };
  }

  if (file.size > MAX_ADMIN_IMAGE_BYTES) {
    return {
      valid: false,
      error: `Image size (${formatReadableFileSize(file.size)}) exceeds the 10 MB upload limit.`,
    };
  }

  let normalized: 'image/jpeg' | 'image/jpg' | 'image/png' | 'image/webp' = 'image/jpeg';
  if (mimeLower === 'image/png' || lowerName.endsWith('.png')) normalized = 'image/png';
  else if (mimeLower === 'image/webp' || lowerName.endsWith('.webp')) normalized = 'image/webp';
  else if (mimeLower === 'image/jpg') normalized = 'image/jpg';

  return {
    valid: true,
    normalizedMimeType: normalized,
  };
}

export function validateAdminPdfFile(file: {
  name: string;
  type: string;
  size: number;
}): FileValidationResult {
  const lowerName = file.name.toLowerCase();
  const mimeLower = (file.type || '').toLowerCase();
  const isPdfMime = mimeLower === 'application/pdf';
  const isPdfExt = lowerName.endsWith('.pdf');

  if (!isPdfMime && !isPdfExt) {
    return {
      valid: false,
      error: 'Only PDF (.pdf) documents are allowed.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected PDF file appears to be empty.',
    };
  }

  if (file.size > MAX_ADMIN_PDF_BYTES) {
    return {
      valid: false,
      error: `PDF size (${formatReadableFileSize(file.size)}) exceeds the 25 MB upload limit.`,
    };
  }

  return {
    valid: true,
    normalizedMimeType: 'application/pdf',
  };
}

export function validateAdminNoteAttachmentFile(file: {
  name: string;
  type: string;
  size: number;
}): FileValidationResult {
  const lowerName = file.name.toLowerCase();
  const mimeLower = (file.type || '').toLowerCase();
  if (mimeLower === 'application/pdf' || lowerName.endsWith('.pdf')) {
    return validateAdminPdfFile(file);
  }
  const imgResult = validateAdminImageFile(file);
  if (!imgResult.valid) {
    return {
      valid: false,
      error: 'Handwritten notes must be a PDF or JPG/JPEG/PNG/WEBP image.',
    };
  }
  return imgResult;
}

export function isValidSubjectId(value: string): value is SubjectId {
  return (VALID_SUBJECT_IDS as readonly string[]).includes(value);
}
