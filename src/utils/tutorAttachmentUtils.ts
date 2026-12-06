import type { GeminiTutorAttachment } from '../types/index.ts';

export const MAX_TUTOR_ATTACHMENTS = 5;
export const MAX_TUTOR_ATTACHMENT_BYTES = 15 * 1024 * 1024;
export const MAX_PDF_INLINE_BYTES = 5 * 1024 * 1024;

export interface TutorComposerAttachment {
  id: string;
  name: string;
  kind: 'image' | 'pdf' | 'text';
  mimeType: string;
  sizeBytes: number;
  sizeLabel: string;
  dataUrl?: string;
  dataBase64: string;
  extractedText?: string;
  status: 'processing' | 'ready' | 'error';
  statusDetail?: string;
}

export function formatTutorAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateTutorAttachmentFile(file: {
  name: string;
  type: string;
  size: number;
}): {
  ok: boolean;
  kind?: 'image' | 'pdf' | 'text';
  mimeType?: string;
  error?: string;
} {
  const name = (file.name || '').trim();
  const type = (file.type || '').trim().toLowerCase();
  const lowerName = name.toLowerCase();

  const isImage =
    type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lowerName);
  const isPdf = type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isText =
    type.startsWith('text/') || /\.(txt|md|csv|html|htm)$/i.test(lowerName);

  if (!isImage && !isPdf && !isText) {
    return {
      ok: false,
      error: `Unsupported file "${name || 'file'}". Please choose PNG/JPG/WEBP images or PDF/TXT/MD/CSV documents.`,
    };
  }

  if (file.size > MAX_TUTOR_ATTACHMENT_BYTES) {
    return {
      ok: false,
      error: `"${name || 'File'}" exceeds the 15 MB limit (${formatTutorAttachmentSize(file.size)}).`,
    };
  }

  if (isImage) {
    return {
      ok: true,
      kind: 'image',
      mimeType: type.startsWith('image/') ? type : 'image/png',
    };
  }
  if (isPdf) {
    return {
      ok: true,
      kind: 'pdf',
      mimeType: 'application/pdf',
    };
  }
  return {
    ok: true,
    kind: 'text',
    mimeType: 'text/plain',
  };
}

export function extractBase64FromDataUrl(dataUrl: string): string {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1).trim() : dataUrl.trim();
}

export function buildGeminiTutorAttachmentsPayload(
  items: TutorComposerAttachment[]
): GeminiTutorAttachment[] {
  return items
    .filter((item) => item.status !== 'error')
    .slice(0, MAX_TUTOR_ATTACHMENTS)
    .map((item) => ({
      mimeType: item.mimeType || (item.kind === 'image' ? 'image/png' : 'application/pdf'),
      dataBase64:
        item.kind === 'image' || item.sizeBytes <= MAX_PDF_INLINE_BYTES
          ? item.dataBase64 || extractBase64FromDataUrl(item.dataUrl || '')
          : '',
      fileName: item.name,
      ...(item.extractedText ? { extractedText: item.extractedText } : {}),
    }))
    .filter((att) => Boolean(att.dataBase64 || att.extractedText));
}
