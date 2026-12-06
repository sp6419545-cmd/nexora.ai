import type { ChatMessage } from '../types';

export interface PdfDocumentSection {
  heading: string;
  subheading?: string;
  lines: Array<{
    text: string;
    isBullet?: boolean;
    isHighlight?: boolean;
  }>;
  table?: {
    headers: string[];
    rows: string[][];
  };
  accentType?: 'user' | 'assistant' | 'topic';
}

export interface EmbeddedPdfJpegImage {
  dataUrlOrBase64: string;
  width: number;
  height: number;
  caption?: string;
}

export interface MultiPageStudyPdfParams {
  title: string;
  subtitle?: string;
  badge?: string;
  metaLine?: string;
  sections: PdfDocumentSection[];
  embeddedImage?: EmbeddedPdfJpegImage;
  footerText?: string;
}

export interface ConversationExportParams {
  title: string;
  messages: ChatMessage[];
  academicLevelLabel?: string;
  subjectLabel?: string;
  chapter?: string;
  language?: 'en' | 'hi';
  studentName?: string;
  exportedAt?: Date;
}

export function buildExportFileName(
  title: string,
  ext: 'md' | 'pdf',
  suffix = 'study-notes'
): string {
  const cleaned = (title || '')
    .toLowerCase()
    .replace(/\.(md|pdf|txt)$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  const base = cleaned || 'nexora-chat';
  const tail = suffix ? `-${suffix}` : '';
  return `${base}${tail}.${ext}`;
}

export function buildConversationMarkdownExport(
  params: ConversationExportParams
): string {
  const {
    title,
    messages,
    academicLevelLabel = 'All Levels',
    subjectLabel = 'All Subjects',
    chapter,
    language = 'en',
    studentName = 'NEXORA Scholar',
    exportedAt = new Date(),
  } = params;

  const validMessages = (messages || []).filter((m) => m && !m.isError);
  const lines: string[] = [
    `# ${title || 'NEXORA AI Study Notes'}`,
    '',
    `> **Source:** NEXORA AI Tutor Study Notes Export`,
    `> **Student:** ${studentName}`,
    `> **Track / Class:** ${academicLevelLabel}`,
    `> **Subject:** ${subjectLabel}${chapter ? ` • **Chapter:** ${chapter}` : ''}`,
    `> **Language:** ${language === 'hi' ? 'Hindi (हिंदी)' : 'English'}`,
    `> **Exported:** ${exportedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    '',
    '---',
    '',
  ];

  if (validMessages.length === 0) {
    lines.push('_No conversation messages available to export yet._');
    return lines.join('\n');
  }

  for (const msg of validMessages) {
    const speaker = msg.sender === 'user' ? 'Student Question' : 'NEXORA AI Tutor';
    const timeSuffix = msg.timestamp ? ` (${msg.timestamp})` : '';
    lines.push(`## ${speaker}${timeSuffix}`);
    lines.push('');
    if (msg.imageUrl) {
      lines.push('_[Image attached with this message]_');
      lines.push('');
    }
    lines.push((msg.content || '').trim());
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

function sanitizePdfAscii(input: string): string {
  return (input || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2192|\\rightarrow|\\to/g, '->')
    .replace(/\u2190|\\leftarrow/g, '<-')
    .replace(/\u00B2|\^2/g, '^2')
    .replace(/\u00B3|\^3/g, '^3')
    .replace(/\u00D7|\\times|\\cdot/g, ' x ')
    .replace(/\u00F7|\\div/g, ' / ')
    .replace(/\u00B1|\\pm/g, '+/-')
    .replace(/\u2264|\\leq/g, '<=')
    .replace(/\u2265|\\geq/g, '>=')
    .replace(/\u2260|\\neq/g, '!=')
    .replace(/\u2248|\\approx/g, '~=')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, 'sqrt($1)')
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\\xrightarrow\{([^{}]+)\}/g, '-[$1]->')
    .replace(/\u0394|\\Delta/g, 'Delta')
    .replace(/\u03C0|\\pi/g, 'pi')
    .replace(/\u03B8|\\theta/g, 'theta')
    .replace(/\u03B1|\\alpha/g, 'alpha')
    .replace(/\u03B2|\\beta/g, 'beta')
    .replace(/\u03B3|\\gamma/g, 'gamma')
    .replace(/\u03BB|\\lambda/g, 'lambda')
    .replace(/\u03C9|\\omega/g, 'omega')
    .replace(/\u03BC|\\mu/g, 'mu')
    .replace(/\u03A9|\\Omega/g, 'Ohm')
    .replace(/\u00B0|\\degree/g, ' deg')
    .replace(/\$\$?/g, '')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapePdfText(input: string): string {
  return sanitizePdfAscii(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function stripInlineMarkdown(line: string): string {
  return (line || '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .trim();
}

function wrapPdfLines(text: string, maxChars: number): string[] {
  const clean = sanitizePdfAscii(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const out: string[] = [];
  let current = '';
  for (const word of words) {
    if (!word) continue;
    if (word.length > maxChars) {
      if (current) {
        out.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        out.push(word.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) out.push(current);
      current = word;
    }
  }
  if (current) out.push(current);
  return out;
}

export function parseMarkdownIntoPdfSections(
  markdown: string,
  defaultHeading = 'Study Notes'
): PdfDocumentSection[] {
  const rawLines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const sections: PdfDocumentSection[] = [];
  let currentSection: PdfDocumentSection = {
    heading: defaultHeading,
    lines: [],
    accentType: 'topic',
  };

  let inCodeBlock = false;
  let hasExplicitHeading = false;
  let iLine = 0;
  while (iLine < rawLines.length) {
    const rawLine = rawLines[iLine];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      iLine += 1;
      continue;
    }

    if (!inCodeBlock && /^#{1,3}\s+/.test(trimmed)) {
      if (currentSection.lines.length > 0 || currentSection.table || hasExplicitHeading) {
        sections.push(currentSection);
      }
      const headingText = stripInlineMarkdown(trimmed.replace(/^#{1,3}\s+/, ''));
      currentSection = {
        heading: headingText || defaultHeading,
        lines: [],
        accentType: 'topic',
      };
      hasExplicitHeading = true;
      iLine += 1;
      continue;
    }

    // Parse Markdown table (| H1 | H2 | followed by | --- | --- |)
    if (
      !inCodeBlock &&
      trimmed.startsWith('|') &&
      iLine + 1 < rawLines.length &&
      /^\|[\s:|-]+\|?$/.test(rawLines[iLine + 1].trim())
    ) {
      const splitCells = (rowStr: string) =>
        rowStr
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => stripInlineMarkdown(c.trim()));
      const headers = splitCells(trimmed).filter((c, idx, arr) => idx < arr.length || Boolean(c));
      iLine += 2;
      const rows: string[][] = [];
      while (iLine < rawLines.length && rawLines[iLine].trim().startsWith('|')) {
        const rowCells = splitCells(rawLines[iLine].trim());
        if (rowCells.some(Boolean)) {
          rows.push(headers.map((_, colIdx) => rowCells[colIdx] || ''));
        }
        iLine += 1;
      }
      if (headers.length >= 2 && rows.length > 0) {
        if (currentSection.table) {
          sections.push(currentSection);
          currentSection = { heading: currentSection.heading, lines: [], accentType: 'topic' };
        }
        currentSection.table = { headers, rows };
      }
      continue;
    }

    if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
      iLine += 1;
      continue;
    }

    if (!inCodeBlock && /^[-*+]\s+/.test(trimmed)) {
      const bulletText = stripInlineMarkdown(trimmed.replace(/^[-*+]\s+/, ''));
      if (bulletText) {
        currentSection.lines.push({ text: bulletText, isBullet: true });
      }
      iLine += 1;
      continue;
    }

    if (!inCodeBlock && /^\d+\.\s+/.test(trimmed)) {
      const cleaned = stripInlineMarkdown(trimmed);
      if (cleaned) {
        currentSection.lines.push({ text: cleaned, isBullet: true });
      }
      iLine += 1;
      continue;
    }

    const cleaned = inCodeBlock ? trimmed : stripInlineMarkdown(trimmed.replace(/^>\s?/, ''));
    if (cleaned) {
      currentSection.lines.push({
        text: cleaned,
        isHighlight: /^(formula|equation|note|tip|key takeaway)/i.test(cleaned),
      });
    }
    iLine += 1;
  }

  if (currentSection.lines.length > 0 || currentSection.table || hasExplicitHeading || sections.length === 0) {
    sections.push(currentSection);
  }

  return sections;
}

export function conversationToPdfSections(
  messages: ChatMessage[]
): PdfDocumentSection[] {
  const valid = (messages || []).filter((m) => m && !m.isError);
  if (valid.length === 0) {
    return [
      {
        heading: 'Conversation Study Notes',
        lines: [{ text: 'No conversation messages recorded yet.' }],
        accentType: 'assistant',
      },
    ];
  }

  return valid.map((msg, idx) => {
    const isUser = msg.sender === 'user';
    const speaker = isUser ? `Student Question ${Math.ceil((idx + 1) / 2)}` : 'NEXORA AI Explanation';
    const subheading = msg.timestamp ? `Time: ${msg.timestamp}` : undefined;
    const parsedSubsections = parseMarkdownIntoPdfSections(msg.content || '', speaker);
    const mergedLines: PdfDocumentSection['lines'] = [];

    if (msg.imageUrl) {
      mergedLines.push({ text: '[Image attached by student]', isHighlight: true });
    }

    for (const sub of parsedSubsections) {
      if (sub.heading && sub.heading !== speaker) {
        mergedLines.push({ text: sub.heading, isHighlight: true });
      }
      mergedLines.push(...sub.lines);
    }

    return {
      heading: speaker,
      subheading,
      lines: mergedLines.length > 0 ? mergedLines : [{ text: '(Empty message)' }],
      accentType: isUser ? 'user' : 'assistant',
    };
  });
}

function decodeBase64ToBytes(rawInput: string): Uint8Array | null {
  try {
    const b64 = rawInput.includes(',') ? rawInput.split(',')[1] || '' : rawInput;
    const cleaned = b64.replace(/\s+/g, '');
    if (!cleaned) return null;
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(cleaned, 'base64'));
    }
    const bin = atob(cleaned);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export function buildMultiPageStudyPdfBytes(
  params: MultiPageStudyPdfParams
): Uint8Array {
  const badge = params.badge || 'NEXORA AI STUDY NOTES';
  const title = params.title || 'NEXORA Study Document';
  const subtitle = params.subtitle || 'Structured AI Study Notes & Reference Sheet';
  const metaLine = params.metaLine || `Generated: ${new Date().toISOString().slice(0, 10)}`;
  const footerText =
    params.footerText || 'NEXORA AI Learning Platform  |  Personal Study Notes';

  const pagesOps: string[][] = [];
  let ops: string[] = [];
  let y = 800;
  const minY = 58;

  const jpegBytes =
    params.embeddedImage && params.embeddedImage.width > 0 && params.embeddedImage.height > 0
      ? decodeBase64ToBytes(params.embeddedImage.dataUrlOrBase64)
      : null;

  const pushFirstPageHeader = () => {
    ops.push('0.09 0.13 0.27 rg');
    ops.push('36 720 523 92 re f');
    ops.push('0.31 0.27 0.90 rg');
    ops.push('36 720 6 92 re f');

    ops.push('0.98 0.78 0.24 rg');
    ops.push(`BT /F2 9 Tf 54 792 Td (${escapePdfText(`NEXORA AI  |  ${badge}`)}) Tj ET`);

    ops.push('1 1 1 rg');
    const titleLines = wrapPdfLines(title, 48).slice(0, 2);
    let headerY = 770;
    for (const tLine of titleLines) {
      ops.push(`BT /F2 16 Tf 54 ${headerY} Td (${escapePdfText(tLine)}) Tj ET`);
      headerY -= 19;
    }

    ops.push('0.80 0.85 0.96 rg');
    const subShort = wrapPdfLines(subtitle, 78)[0] || '';
    ops.push(`BT /F1 9.5 Tf 54 730 Td (${escapePdfText(subShort)}) Tj ET`);

    ops.push('0.95 0.96 0.98 rg');
    ops.push('36 692 523 21 re f');
    ops.push('0.22 0.27 0.36 rg');
    ops.push(`BT /F1 8.5 Tf 46 699 Td (${escapePdfText(metaLine)}) Tj ET`);
    y = 668;
  };

  const startContinuationPage = () => {
    pagesOps.push(ops);
    ops = [];
    ops.push('0.95 0.96 0.98 rg');
    ops.push('36 792 523 22 re f');
    ops.push('0.22 0.27 0.36 rg');
    const shortTitle = wrapPdfLines(title, 65)[0] || 'NEXORA Study Notes';
    ops.push(`BT /F2 9 Tf 46 800 Td (${escapePdfText(`${shortTitle} (cont.)`)}) Tj ET`);
    y = 768;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < minY) {
      startContinuationPage();
    }
  };

  pushFirstPageHeader();

  // Embed visual diagram on Page 1 if supplied (e.g. Mind Map snapshot)
  if (jpegBytes && jpegBytes.length > 32 && params.embeddedImage) {
    const maxW = 515;
    const maxH = 260;
    const scale = Math.min(maxW / params.embeddedImage.width, maxH / params.embeddedImage.height);
    const drawW = Math.max(120, Math.round(params.embeddedImage.width * scale));
    const drawH = Math.max(80, Math.round(params.embeddedImage.height * scale));
    ensureSpace(drawH + 34);
    const drawX = Math.round(40 + (maxW - drawW) / 2);
    const drawY = Math.round(y - drawH);

    ops.push('0.97 0.98 1.00 rg 0.82 0.86 0.94 RG 0.8 w');
    ops.push(`${drawX - 4} ${drawY - 4} ${drawW + 8} ${drawH + 8} re B`);
    ops.push(`q ${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm /Im1 Do Q`);
    y = drawY - 14;
    if (params.embeddedImage.caption) {
      ops.push('0.40 0.45 0.56 rg');
      ops.push(`BT /F1 8.5 Tf 42 ${y} Td (${escapePdfText(params.embeddedImage.caption)}) Tj ET`);
      y -= 16;
    }
  }

  for (const section of params.sections) {
    ensureSpace(46);

    const headingColor =
      section.accentType === 'user'
        ? '0.31 0.22 0.72 rg'
        : section.accentType === 'assistant'
        ? '0.07 0.38 0.48 rg'
        : '0.16 0.22 0.54 rg';

    ops.push(headingColor);
    const headingLines = wrapPdfLines(section.heading, 72);
    for (const hLine of headingLines) {
      ensureSpace(16);
      ops.push(`BT /F2 11.5 Tf 40 ${y} Td (${escapePdfText(hLine)}) Tj ET`);
      y -= 15;
    }

    if (section.subheading) {
      ops.push('0.45 0.50 0.58 rg');
      ops.push(`BT /F1 8.5 Tf 40 ${y} Td (${escapePdfText(section.subheading)}) Tj ET`);
      y -= 11;
    }

    if (section.lines.length > 0 || section.table) {
      ops.push('0.84 0.87 0.93 RG 0.7 w');
      ops.push(`40 ${y + 3} m 555 ${y + 3} l S`);
      y -= 10;

      for (const lineItem of section.lines) {
        const maxWidth = lineItem.isBullet ? 84 : 88;
        const wrapped = wrapPdfLines(lineItem.text, maxWidth);
        for (let i = 0; i < wrapped.length; i++) {
          ensureSpace(15);
          if (lineItem.isHighlight) {
            ops.push('0.14 0.24 0.54 rg');
            ops.push(`BT /F2 9.8 Tf 44 ${y} Td (${escapePdfText(wrapped[i])}) Tj ET`);
          } else if (lineItem.isBullet) {
            ops.push('0.14 0.17 0.24 rg');
            const prefix = i === 0 ? '-  ' : '   ';
            ops.push(
              `BT /F1 9.8 Tf 48 ${y} Td (${escapePdfText(`${prefix}${wrapped[i]}`)}) Tj ET`
            );
          } else {
            ops.push('0.14 0.17 0.24 rg');
            ops.push(`BT /F1 9.8 Tf 44 ${y} Td (${escapePdfText(wrapped[i])}) Tj ET`);
          }
          y -= 13.5;
        }
        y -= 3;
      }

      // Structured Table Rendering
      if (section.table && section.table.headers.length >= 2) {
        const cols = section.table.headers.slice(0, 5);
        const colW = Math.floor(512 / cols.length);
        const maxCellChars = Math.max(12, Math.floor((colW - 10) / 5.2));
        const tableRows = [cols, ...section.table.rows.slice(0, 18)];

        for (let rIdx = 0; rIdx < tableRows.length; rIdx += 1) {
          const isHeader = rIdx === 0;
          const rowCells = cols.map((_, cIdx) =>
            wrapPdfLines(String(tableRows[rIdx][cIdx] || ''), maxCellChars).slice(0, 3)
          );
          const maxLines = Math.max(1, ...rowCells.map((c) => c.length));
          const rowH = maxLines * 12 + 8;
          ensureSpace(rowH + 4);

          const topY = y + 6;
          const botY = topY - rowH;
          if (isHeader) {
            ops.push(`0.16 0.24 0.56 rg 40 ${botY} ${colW * cols.length} ${rowH} re f`);
          } else if (rIdx % 2 === 0) {
            ops.push(`0.96 0.97 0.99 rg 40 ${botY} ${colW * cols.length} ${rowH} re f`);
          }
          ops.push(`0.78 0.82 0.90 RG 0.5 w 40 ${botY} ${colW * cols.length} ${rowH} re S`);

          for (let cIdx = 0; cIdx < cols.length; cIdx += 1) {
            const cellX = 40 + cIdx * colW;
            if (cIdx > 0) {
              ops.push(`0.78 0.82 0.90 RG 0.5 w ${cellX} ${botY} m ${cellX} ${topY} l S`);
            }
            const lines = rowCells[cIdx];
            ops.push(isHeader ? '1 1 1 rg' : '0.14 0.17 0.24 rg');
            lines.forEach((txt, lIdx) => {
              const textY = topY - 12 - lIdx * 12;
              ops.push(
                `BT ${isHeader ? '/F2' : '/F1'} 8.8 Tf ${cellX + 5} ${textY} Td (${escapePdfText(txt)}) Tj ET`
              );
            });
          }
          y = botY - 4;
        }
        y -= 6;
      }

      y -= 9;
    } else {
      y -= 4;
    }
  }

  pagesOps.push(ops);

  const totalPages = pagesOps.length;
  const encoder = new TextEncoder();

  const concatBytes = (parts: Uint8Array[]): Uint8Array => {
    const total = parts.reduce((acc, p) => acc + p.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  };

  // Object IDs:
  // 1: Catalog, 2: Pages, 3: F1, 4: F2
  // Optional 5: Image XObject /Im1 (when embeddedImage provided)
  const hasImage = Boolean(jpegBytes && jpegBytes.length > 32 && params.embeddedImage);
  const firstPageId = hasImage ? 6 : 5;
  const pageObjIds: number[] = [];
  const dynamicObjectBytes: Uint8Array[] = [];

  if (hasImage && jpegBytes && params.embeddedImage) {
    const imgHeader = encoder.encode(
      `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${Math.round(params.embeddedImage.width)} /Height ${Math.round(params.embeddedImage.height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    const imgFooter = encoder.encode(`\nendstream\nendobj\n`);
    dynamicObjectBytes.push(concatBytes([imgHeader, jpegBytes, imgFooter]));
  }

  for (let p = 0; p < totalPages; p++) {
    const pageId = firstPageId + p * 2;
    const contentId = firstPageId + p * 2 + 1;
    pageObjIds.push(pageId);

    const pageOps = [...pagesOps[p]];
    pageOps.push('0.84 0.87 0.93 RG 0.5 w');
    pageOps.push('36 44 m 559 44 l S');
    pageOps.push('0.45 0.50 0.58 rg');
    pageOps.push(`BT /F1 8.5 Tf 36 30 Td (${escapePdfText(footerText)}) Tj ET`);
    pageOps.push(
      `BT /F1 8.5 Tf 492 30 Td (${escapePdfText(`Page ${p + 1} of ${totalPages}`)}) Tj ET`
    );

    const streamStr = pageOps.join('\n') + '\n';
    const streamBytes = encoder.encode(streamStr);
    const xObjectDict = hasImage ? ' /XObject << /Im1 5 0 R >>' : '';

    dynamicObjectBytes.push(
      encoder.encode(
        `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xObjectDict} >> /Contents ${contentId} 0 R >>\nendobj\n`
      )
    );
    dynamicObjectBytes.push(
      concatBytes([
        encoder.encode(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`),
        streamBytes,
        encoder.encode(`endstream\nendobj\n`),
      ])
    );
  }

  const staticObjects: Uint8Array[] = [
    encoder.encode('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'),
    encoder.encode(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>\nendobj\n`
    ),
    encoder.encode('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'),
    encoder.encode('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'),
  ];

  const allObjects = [...staticObjects, ...dynamicObjectBytes];
  const chunks: Uint8Array[] = [encoder.encode('%PDF-1.4\n')];
  let currentOffset = chunks[0].length;
  const offsets: number[] = [0];

  for (const objBytes of allObjects) {
    offsets.push(currentOffset);
    chunks.push(objBytes);
    currentOffset += objBytes.length;
  }

  const xrefOffset = currentOffset;
  let xrefStr = `xref\n0 ${allObjects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= allObjects.length; i++) {
    xrefStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xrefStr += `trailer\n<< /Size ${allObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xrefStr));

  return concatBytes(chunks);
}

export function buildMultiPageStudyPdfBlob(params: MultiPageStudyPdfParams): Blob {
  const bytes = buildMultiPageStudyPdfBytes(params);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'application/pdf' });
}

export function buildTopicStudyPdfPrompt(params: {
  topic: string;
  academicLevelLabel: string;
  subjectLabel?: string;
  language?: 'en' | 'hi';
}): string {
  const langRule =
    params.language === 'hi'
      ? 'Write clearly in Hindi (Devanagari) with standard English scientific symbols.'
      : 'Write clearly in English.';
  const subjectPart =
    params.subjectLabel && params.subjectLabel !== 'All Subjects'
      ? `Subject context: ${params.subjectLabel}.`
      : '';
  return `Create comprehensive, well-structured Study Notes for a downloadable PDF on the topic: "${params.topic}".
Target Level: ${params.academicLevelLabel}. ${subjectPart}
${langRule}

Format strictly with clean Markdown sections:
# ${params.topic}
## 1. Concept Overview
(Clear crisp explanation + why it matters)
## 2. Core Principles & Detailed Breakdown
- Bullet points covering mechanisms, definitions, laws, or historical/technical stages
## 3. Key Formulas, Equations, Dates & Facts
- Essential equations, units, reactions, or key facts
## 4. Worked Example / Real-World Application
(Concrete example or step-by-step solved numerical)
## 5. Quick Revision Questions (with Brief Answers)
- 3 exam-ready practice questions and answers`;
}
