import type { ChatMessage } from '../types';

export interface PdfDocumentSection {
  heading: string;
  subheading?: string;
  lines: Array<{
    text: string;
    isBullet?: boolean;
    isHighlight?: boolean;
  }>;
  accentType?: 'user' | 'assistant' | 'topic';
}

export interface MultiPageStudyPdfParams {
  title: string;
  subtitle?: string;
  badge?: string;
  metaLine?: string;
  sections: PdfDocumentSection[];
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
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }

    if (!inCodeBlock && /^#{1,3}\s+/.test(trimmed)) {
      if (currentSection.lines.length > 0 || hasExplicitHeading) {
        sections.push(currentSection);
      }
      const headingText = stripInlineMarkdown(trimmed.replace(/^#{1,3}\s+/, ''));
      currentSection = {
        heading: headingText || defaultHeading,
        lines: [],
        accentType: 'topic',
      };
      hasExplicitHeading = true;
      continue;
    }

    if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
      continue;
    }

    if (!inCodeBlock && /^[-*+]\s+/.test(trimmed)) {
      const bulletText = stripInlineMarkdown(trimmed.replace(/^[-*+]\s+/, ''));
      if (bulletText) {
        currentSection.lines.push({ text: bulletText, isBullet: true });
      }
      continue;
    }

    if (!inCodeBlock && /^\d+\.\s+/.test(trimmed)) {
      const cleaned = stripInlineMarkdown(trimmed);
      if (cleaned) {
        currentSection.lines.push({ text: cleaned, isBullet: true });
      }
      continue;
    }

    const cleaned = inCodeBlock ? trimmed : stripInlineMarkdown(trimmed.replace(/^>\s?/, ''));
    if (cleaned) {
      currentSection.lines.push({
        text: cleaned,
        isHighlight: /^(formula|equation|note|tip|key takeaway)/i.test(cleaned),
      });
    }
  }

  if (currentSection.lines.length > 0 || hasExplicitHeading || sections.length === 0) {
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

    if (section.lines.length > 0) {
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

      y -= 9;
    } else {
      y -= 4;
    }
  }

  pagesOps.push(ops);

  const totalPages = pagesOps.length;
  const encoder = new TextEncoder();

  // Object numbering:
  // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
  // Then for each page p (0..totalPages-1):
  //   pageObjId = 5 + p * 2
  //   contentObjId = 6 + p * 2
  const pageObjIds: number[] = [];
  const objects: string[] = [];

  for (let p = 0; p < totalPages; p++) {
    const pageId = 5 + p * 2;
    const contentId = 6 + p * 2;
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
    const streamByteLen = encoder.encode(streamStr).length;

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamStr}endstream\nendobj\n`
    );
  }

  const orderedObjects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>\nendobj\n`,
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    ...objects,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of orderedObjects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }

  const xrefOffset = encoder.encode(pdf).length;
  pdf += `xref\n0 ${orderedObjects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= orderedObjects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${orderedObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encoder.encode(pdf);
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
