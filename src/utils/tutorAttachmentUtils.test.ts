import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeminiTutorAttachmentsPayload,
  extractBase64FromDataUrl,
  formatTutorAttachmentSize,
  MAX_TUTOR_ATTACHMENT_BYTES,
  MAX_TUTOR_ATTACHMENTS,
  TutorComposerAttachment,
  validateTutorAttachmentFile,
} from './tutorAttachmentUtils.ts';

describe('tutorAttachmentUtils', () => {
  it('validates supported images, PDFs, and text documents and rejects unsupported or oversized files', () => {
    assert.deepEqual(
      validateTutorAttachmentFile({ name: 'question.png', type: 'image/png', size: 1024 }),
      { ok: true, kind: 'image', mimeType: 'image/png' }
    );
    assert.deepEqual(
      validateTutorAttachmentFile({ name: 'chapter8.pdf', type: '', size: 2048 }),
      { ok: true, kind: 'pdf', mimeType: 'application/pdf' }
    );
    assert.deepEqual(
      validateTutorAttachmentFile({ name: 'notes.md', type: '', size: 512 }),
      { ok: true, kind: 'text', mimeType: 'text/plain' }
    );

    const badType = validateTutorAttachmentFile({ name: 'app.exe', type: 'application/octet-stream', size: 100 });
    assert.equal(badType.ok, false);
    assert.ok(badType.error?.includes('Unsupported'));

    const tooBig = validateTutorAttachmentFile({
      name: 'huge.pdf',
      type: 'application/pdf',
      size: MAX_TUTOR_ATTACHMENT_BYTES + 1,
    });
    assert.equal(tooBig.ok, false);
    assert.ok(tooBig.error?.includes('15 MB'));
  });

  it('normalizes multiple attachments into clean Gemini API payloads with max cap', () => {
    const items: TutorComposerAttachment[] = Array.from({ length: 6 }, (_, i) => ({
      id: `att-${i}`,
      name: `page-${i}.png`,
      kind: 'image',
      mimeType: 'image/png',
      sizeBytes: 2000,
      sizeLabel: formatTutorAttachmentSize(2000),
      dataUrl: `data:image/png;base64,QUJDREVGRw==`,
      dataBase64: '',
      status: 'ready',
    }));
    items[1] = {
      ...items[1],
      name: 'broken.png',
      status: 'error',
    };

    const payload = buildGeminiTutorAttachmentsPayload(items);
    assert.equal(payload.length, MAX_TUTOR_ATTACHMENTS);
    assert.equal(payload[0].dataBase64, 'QUJDREVGRw==');
    assert.equal(extractBase64FromDataUrl('data:application/pdf;base64,JVBERi0x'), 'JVBERi0x');

    // Also verifies >5 ready items are capped at MAX_TUTOR_ATTACHMENTS
    const sevenReady = items.map((item) => ({ ...item, status: 'ready' as const }));
    sevenReady.push({ ...items[0], id: 'att-6', name: 'page-6.png', status: 'ready' });
    assert.equal(buildGeminiTutorAttachmentsPayload(sevenReady).length, MAX_TUTOR_ATTACHMENTS);
  });
});
