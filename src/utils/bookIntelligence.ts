import {
  BookSearchMatch,
  KnowledgeBookChunk,
  KnowledgeBookMetadata,
  KnowledgeChunkType,
  SubjectId,
} from '../types';

export interface ParsedBookPage {
  pageNumber: number | null;
  text: string;
}

export interface BookIngestProgress {
  stage: 'reading' | 'parsing' | 'indexing' | 'saving' | 'done';
  processedPages: number;
  totalPages: number;
  percent: number;
  message: string;
}

export interface BookIngestInputMeta {
  title?: string;
  classLevel?: string;
  subjectId?: SubjectId | 'general';
  board?: 'ICSE' | 'JEE' | 'Reference';
  sourceType?: 'user_local' | 'admin_shared' | 'starter_library';
  uploadedByUid?: string;
}

const STOPWORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'should', 'could', 'can', 'may', 'might',
  'what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'why', 'how',
  'a', 'an', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'up', 'about', 'into', 'through', 'between', 'under',
  'this', 'that', 'these', 'those', 'it', 'its', 'they', 'their', 'we', 'our',
  'you', 'your', 'please', 'explain', 'define', 'tell', 'give', 'write', 'find',
  'solve', 'calculate', 'chapter', 'page', 'book', 'question', 'answer',
]);

export function tokenizeSearchTerms(input: string): string[] {
  return (input || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s+\-*/=^]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function detectChunkType(text: string): KnowledgeChunkType {
  const lower = text.toLowerCase();
  if (/(?:example|illustration|solved\s+problem)\s*\d*[:.]?/i.test(lower)) return 'example';
  if (/(?:exercise|practice\s+questions?|q\.\s*\d+|multiple\s+choice)/i.test(lower)) return 'exercise';
  if (/(?:is defined as|definition\s*:|refers to the process|is called\s+a)/i.test(lower)) return 'definition';
  if (/(?:formula|equation|[a-z]\s*=\s*[a-z0-9+\-*/()²³√]+)/i.test(text) && text.length < 480) return 'formula';
  if (text.length > 80) return 'concept';
  return 'chunk';
}

function detectHeadingOrChapter(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 90) return null;
  if (/^(?:chapter|unit|lesson|topic|section)\s+[0-9ivx]+[:.\s\-]*/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\d+\.\d*\s+[A-Z][A-Za-z0-9\s,\-()]{3,65}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function buildChunksFromPages(
  bookId: string,
  bookTitle: string,
  pages: ParsedBookPage[],
  meta: {
    classLevel: string;
    subjectId: SubjectId | 'general';
    fileName: string;
    sizeBytes: number;
    board?: 'ICSE' | 'JEE' | 'Reference';
    sourceType?: 'user_local' | 'admin_shared' | 'starter_library';
    uploadedByUid?: string;
  }
): { metadata: KnowledgeBookMetadata; chunks: KnowledgeBookChunk[] } {
  const chunks: KnowledgeBookChunk[] = [];
  const chapterSet = new Set<string>();
  let currentChapter = 'General Overview';
  let definitionsCount = 0;
  let formulasCount = 0;
  let chunkSerial = 0;

  for (const page of pages) {
    const cleanPageText = (page.text || '').replace(/\r/g, '\n').trim();
    if (!cleanPageText) continue;

    const lines = cleanPageText.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      const heading = detectHeadingOrChapter(line);
      if (heading) {
        currentChapter = heading;
        chapterSet.add(heading);
      }
    }

    // Break large page text into ~650-char overlapping paragraphs preserving verified pageNumber
    const paragraphs = cleanPageText.split(/\n{2,}/).map((p) => p.trim()).filter((p) => p.length >= 25);
    const segments: string[] = [];
    let buffer = '';
    for (const para of paragraphs.length > 0 ? paragraphs : [cleanPageText]) {
      if ((buffer + '\n' + para).length > 720 && buffer.length >= 120) {
        segments.push(buffer.trim());
        buffer = para;
      } else {
        buffer = buffer ? `${buffer}\n${para}` : para;
      }
    }
    if (buffer.trim()) segments.push(buffer.trim());

    for (const seg of segments) {
      const chunkType = detectChunkType(seg);
      if (chunkType === 'definition') definitionsCount += 1;
      if (chunkType === 'formula') formulasCount += 1;

      const firstLine = seg.split('\n')[0]?.trim().slice(0, 80) || currentChapter;
      const keywords = Array.from(new Set(tokenizeSearchTerms(`${currentChapter} ${seg}`))).slice(0, 32);

      chunkSerial += 1;
      chunks.push({
        id: `${bookId}__c${chunkSerial}`,
        bookId,
        bookTitle,
        classLevel: meta.classLevel,
        subjectId: meta.subjectId,
        pageNumber: page.pageNumber,
        chapter: currentChapter,
        heading: firstLine,
        chunkType,
        text: seg,
        keywords,
      });
    }
  }

  const now = new Date();
  const metadata: KnowledgeBookMetadata = {
    id: bookId,
    title: bookTitle,
    fileName: meta.fileName,
    classLevel: meta.classLevel,
    subjectId: meta.subjectId,
    board: meta.board || 'ICSE',
    totalPages: pages.length,
    chunkCount: chunks.length,
    sizeBytes: meta.sizeBytes,
    chapterTitles: Array.from(chapterSet).slice(0, 40),
    definitionsCount,
    formulasCount,
    sourceType: meta.sourceType || 'user_local',
    uploadedByUid: meta.uploadedByUid,
    indexedAt: now.toISOString(),
    indexedAtMs: now.getTime(),
  };

  return { metadata, chunks };
}

export function searchBookChunks(
  queryText: string,
  chunks: KnowledgeBookChunk[],
  filters?: {
    subjectId?: string;
    classLevel?: string;
    bookId?: string;
    limit?: number;
  }
): BookSearchMatch[] {
  const terms = tokenizeSearchTerms(queryText);
  const cleanPhrase = (queryText || '').trim().toLowerCase();
  if (terms.length === 0 && cleanPhrase.length < 3) return [];

  const matches: BookSearchMatch[] = [];
  for (const chunk of chunks) {
    if (filters?.bookId && chunk.bookId !== filters.bookId) continue;

    const textLower = chunk.text.toLowerCase();
    const headingLower = chunk.heading.toLowerCase();
    const chapterLower = chunk.chapter.toLowerCase();

    let score = 0;
    const matchedTerms: string[] = [];

    if (cleanPhrase.length >= 6 && textLower.includes(cleanPhrase)) {
      score += 12;
    }

    for (const term of terms) {
      let termHits = 0;
      if (headingLower.includes(term) || chapterLower.includes(term)) {
        score += 4.5;
        termHits += 1;
      }
      if (chunk.keywords.includes(term)) {
        score += 2.5;
        termHits += 1;
      }
      if (textLower.includes(term)) {
        score += 2.0;
        termHits += 1;
      }
      if (termHits > 0) {
        matchedTerms.push(term);
      }
    }

    if (matchedTerms.length === 0) continue;

    // Require strong coverage for multi-word queries
    const coverageRatio = terms.length > 0 ? matchedTerms.length / terms.length : 0;
    score *= 0.65 + coverageRatio * 0.7;

    if (filters?.subjectId && filters.subjectId !== 'all' && chunk.subjectId === filters.subjectId) {
      score += 1.5;
    }
    if (filters?.classLevel && filters.classLevel !== 'all' && chunk.classLevel === filters.classLevel) {
      score += 1.0;
    }
    if (chunk.chunkType === 'definition' || chunk.chunkType === 'formula') {
      score += 0.6;
    }

    // Strict relevance floor prevents out-of-corpus hallucinations
    if (score >= 4.2 && (coverageRatio >= 0.45 || matchedTerms.length >= 2 || cleanPhrase.length >= 6 && textLower.includes(cleanPhrase))) {
      matches.push({ chunk, score: Number(score.toFixed(2)), matchedTerms });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, filters?.limit ?? 5);
}

const MAX_LOCAL_DOC_BYTES = 45 * 1024 * 1024;

function yieldToUiThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function ingestDocumentFileInChunks(
  file: File,
  meta: BookIngestInputMeta,
  onProgress?: (p: BookIngestProgress) => void
): Promise<{ metadata: KnowledgeBookMetadata; chunks: KnowledgeBookChunk[] }> {
  if (!file || file.size === 0) {
    throw new Error('The uploaded file is empty (0 bytes). Please choose a valid PDF or text study file.');
  }
  if (file.size > MAX_LOCAL_DOC_BYTES) {
    throw new Error('File size exceeds the 45 MB safe browser indexing limit.');
  }

  const fileName = file.name || 'study-material';
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const bookTitle = (meta.title || fileName.replace(/\.[^.]+$/, '')).trim() || 'Untitled Book';
  const bookId = `book_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  onProgress?.({
    stage: 'reading',
    processedPages: 0,
    totalPages: 1,
    percent: 5,
    message: `Reading ${fileName}...`,
  });

  if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    const pdfjsLib = await import('pdfjs-dist');
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
    } catch {
      // Fallback runs cleanly on pdf.js fake-worker in restricted/test sandboxes
    }

    let pdfDoc: any;
    try {
      pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (/password/i.test(msg)) {
        throw new Error('This PDF is password-protected. Please upload an unlocked copy.');
      }
      throw new Error('Could not parse this PDF file (corrupted or unsupported PDF structure).');
    }

    const totalPages = Math.max(1, Number(pdfDoc.numPages || 0));
    const pages: ParsedBookPage[] = [];
    const BATCH_PAGES = 4;

    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const rawLines = (textContent.items || [])
        .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
        .filter(Boolean);
      const joined = rawLines.join(' ').replace(/\s{2,}/g, ' ').trim();
      pages.push({ pageNumber: pageNum, text: joined });

      if (pageNum % BATCH_PAGES === 0 || pageNum === totalPages) {
        onProgress?.({
          stage: 'parsing',
          processedPages: pageNum,
          totalPages,
          percent: Math.min(88, 10 + Math.round((pageNum / totalPages) * 75)),
          message: `Extracting text & verified page numbers (${pageNum}/${totalPages} pages)...`,
        });
        await yieldToUiThread();
      }
    }

    const totalExtractedChars = pages.reduce((acc, p) => acc + p.text.length, 0);
    if (totalExtractedChars < 30) {
      throw new Error(
        'No selectable text was found in this PDF (it may be an image-only scan). Upload clear pages to NEXORA Image Pro OCR or use a searchable textbook PDF.'
      );
    }

    onProgress?.({
      stage: 'indexing',
      processedPages: totalPages,
      totalPages,
      percent: 92,
      message: 'Building searchable chapter, definition & formula index...',
    });

    const built = buildChunksFromPages(bookId, bookTitle, pages, {
      classLevel: meta.classLevel || '10',
      subjectId: meta.subjectId || 'general',
      fileName,
      sizeBytes: file.size,
      board: meta.board || 'ICSE',
      sourceType: meta.sourceType || 'user_local',
      uploadedByUid: meta.uploadedByUid,
    });

    onProgress?.({
      stage: 'done',
      processedPages: totalPages,
      totalPages,
      percent: 100,
      message: `Indexed ${built.chunks.length} sections across ${totalPages} pages.`,
    });

    return built;
  }

  if (['txt', 'md', 'csv', 'json', 'html'].includes(ext)) {
    const rawText = await file.text();
    const cleaned =
      ext === 'html'
        ? rawText.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, '\n')
        : rawText;
    if (cleaned.trim().length < 20) {
      throw new Error('The uploaded text file contains too little readable text to index.');
    }

    onProgress?.({
      stage: 'indexing',
      processedPages: 1,
      totalPages: 1,
      percent: 80,
      message: 'Indexing chapters, definitions & formulas...',
    });

    const built = buildChunksFromPages(
      bookId,
      bookTitle,
      [{ pageNumber: null, text: cleaned }],
      {
        classLevel: meta.classLevel || '10',
        subjectId: meta.subjectId || 'general',
        fileName,
        sizeBytes: file.size,
        board: meta.board || 'ICSE',
        sourceType: meta.sourceType || 'user_local',
        uploadedByUid: meta.uploadedByUid,
      }
    );

    onProgress?.({
      stage: 'done',
      processedPages: 1,
      totalPages: 1,
      percent: 100,
      message: `Indexed ${built.chunks.length} sections from ${fileName}.`,
    });

    return built;
  }

  throw new Error(
    `Unsupported file format ".${ext || 'unknown'}". Supported formats for Book Intelligence: PDF (.pdf), Text (.txt), Markdown (.md), CSV (.csv).`
  );
}
