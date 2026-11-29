import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAdminImageFile,
  validateAdminPdfFile,
  validateAdminNoteAttachmentFile,
  formatReadableFileSize,
  ensurePdfDownloadFileName,
  isValidSubjectId,
  MAX_ADMIN_IMAGE_BYTES,
  MAX_ADMIN_PDF_BYTES,
} from './mediaValidation.ts';

test('validateAdminImageFile accepts JPG, JPEG, PNG, and WEBP under 10 MB', () => {
  assert.equal(validateAdminImageFile({ name: 'diagram.jpg', type: 'image/jpeg', size: 102400 }).valid, true);
  assert.equal(validateAdminImageFile({ name: 'notes.PNG', type: 'image/png', size: 204800 }).normalizedMimeType, 'image/png');
  assert.equal(validateAdminImageFile({ name: 'chart.webp', type: 'image/webp', size: 512000 }).normalizedMimeType, 'image/webp');
});

test('validateAdminImageFile rejects non-images, empty files, and oversized images', () => {
  assert.equal(validateAdminImageFile({ name: 'script.svg', type: 'image/svg+xml', size: 1024 }).valid, false);
  assert.equal(validateAdminImageFile({ name: 'doc.pdf', type: 'application/pdf', size: 1024 }).valid, false);
  assert.equal(validateAdminImageFile({ name: 'empty.png', type: 'image/png', size: 0 }).valid, false);
  assert.equal(
    validateAdminImageFile({ name: 'huge.jpg', type: 'image/jpeg', size: MAX_ADMIN_IMAGE_BYTES + 1 }).valid,
    false
  );
});

test('validateAdminPdfFile accepts PDFs under 25 MB and rejects other types', () => {
  const ok = validateAdminPdfFile({ name: 'Electrostatics_Notes.pdf', type: 'application/pdf', size: 4_500_000 });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedMimeType, 'application/pdf');

  assert.equal(validateAdminPdfFile({ name: 'notes.docx', type: 'application/msword', size: 2048 }).valid, false);
  assert.equal(validateAdminPdfFile({ name: 'empty.pdf', type: 'application/pdf', size: 0 }).valid, false);
  assert.equal(
    validateAdminPdfFile({ name: 'huge.pdf', type: 'application/pdf', size: MAX_ADMIN_PDF_BYTES + 1 }).valid,
    false
  );
});

test('validateAdminNoteAttachmentFile accepts images and PDFs for handwritten notes', () => {
  assert.equal(
    validateAdminNoteAttachmentFile({ name: 'handwritten_page1.jpg', type: 'image/jpeg', size: 250000 }).valid,
    true
  );
  assert.equal(
    validateAdminNoteAttachmentFile({ name: 'handwritten_notes.pdf', type: 'application/pdf', size: 250000 }).valid,
    true
  );
  assert.equal(
    validateAdminNoteAttachmentFile({ name: 'archive.zip', type: 'application/zip', size: 1000 }).valid,
    false
  );
});

test('formatReadableFileSize and ensurePdfDownloadFileName format cleanly', () => {
  assert.equal(formatReadableFileSize(500), '500 B');
  assert.equal(formatReadableFileSize(1536), '1.5 KB');
  assert.equal(formatReadableFileSize(2 * 1024 * 1024), '2 MB');
  assert.equal(ensurePdfDownloadFileName('Kinematics Notes'), 'Kinematics Notes.pdf');
  assert.equal(ensurePdfDownloadFileName('Organic_Chem.PDF'), 'Organic_Chem.PDF');
});

test('isValidSubjectId supports full 10-subject ICSE and JEE catalog plus legacy aliases', () => {
  assert.equal(isValidSubjectId('physics'), true);
  assert.equal(isValidSubjectId('chemistry'), true);
  assert.equal(isValidSubjectId('mathematics'), true);
  assert.equal(isValidSubjectId('biology'), true);
  assert.equal(isValidSubjectId('english_language'), true);
  assert.equal(isValidSubjectId('english_literature'), true);
  assert.equal(isValidSubjectId('hindi'), true);
  assert.equal(isValidSubjectId('computer_science'), true);
  assert.equal(isValidSubjectId('history_civics'), true);
  assert.equal(isValidSubjectId('geography'), true);
  assert.equal(isValidSubjectId('english'), true);
  assert.equal(isValidSubjectId('computer_applications'), true);
  assert.equal(isValidSubjectId('unknown_subject'), false);
});
