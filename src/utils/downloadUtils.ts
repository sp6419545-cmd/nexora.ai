import { AdminNote } from '../types';
import { downloadPdfFile, resolveMediaPlayableUrl } from './imageUpload';
import { formatClassTrackLabel, formatSubjectLabel } from './xpEngine';

export { downloadPdfFile };

function sanitizeDownloadBase(raw: string, fallback: string): string {
  const clean = (raw || '').trim().replace(/[\\/:*?"<>|]+/g, '_');
  return clean || fallback;
}

/**
 * Triggers a genuine file download in the browser for Admin-published images.
 * Handles data URIs, same-origin URLs, and CORS-enabled Cloud Storage download URLs.
 */
export async function downloadImageFile(imageUrl: string, titleOrFileName: string): Promise<void> {
  const safeName = sanitizeDownloadBase(titleOrFileName, 'nexora-diagram.png');
  const resolved = await resolveMediaPlayableUrl(imageUrl).catch(() => ({ url: imageUrl }));
  const href = resolved.url || imageUrl;

  if (href.startsWith('data:') || href.startsWith('blob:')) {
    const link = document.createElement('a');
    link.href = href;
    link.download = safeName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  try {
    const response = await fetch(href, { mode: 'cors' });
    if (!response.ok) throw new Error('HTTP download error');
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = safeName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
  } catch {
    const link = document.createElement('a');
    link.href = href;
    link.download = safeName;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

/**
 * Downloads an Admin study note or chapter summary as a clean readable `.txt` study sheet.
 */
export function downloadNoteAsText(note: AdminNote): void {
  const header = [
    `NEXORA AI Study Note`,
    `Title: ${note.title}`,
    `Class: ${formatClassTrackLabel(note.classLevel)}`,
    `Subject: ${formatSubjectLabel(note.subjectId)}`,
    `Chapter: ${note.chapter || 'General'}`,
    note.topic ? `Topic: ${note.topic}` : null,
    `Board: ${note.board || 'ICSE'}`,
    `Published: ${note.uploadedAt}`,
    '====================================================',
    '',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const blob = new Blob([`${header}${note.content || ''}`], {
    type: 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeDownloadBase(note.title, 'nexora-note')}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
