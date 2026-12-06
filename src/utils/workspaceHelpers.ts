import type {
  MindMapNode,
  WorkspacePdfDocumentData,
  WorkspaceQuestionItem,
  WorkspaceTimetableDay,
} from '../types/index.ts';

export const WORKSPACE_FLASHCARD_COUNTS = [5, 10, 15, 20] as const;
export const WORKSPACE_QUESTION_COUNTS = [5, 10, 15, 20] as const;

export function clampWorkspaceFlashcardCount(raw: unknown): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return 10;
  return Math.max(5, Math.min(20, n));
}

export function normalizeWorkspaceQuestionCount(raw: unknown): 5 | 10 | 15 | 20 {
  const n = Math.round(Number(raw));
  if (n === 10 || n === 15 || n === 20) return n;
  if (Number.isFinite(n)) {
    if (n >= 18) return 20;
    if (n >= 13) return 15;
    if (n >= 8) return 10;
  }
  return 5;
}

function cleanString(value: unknown, maxLen = 400): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, maxLen) : '';
}

export function extractJsonFromModelText(rawText: string): any {
  const text = (rawText || '').trim();
  if (!text) return null;

  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      } catch {}
    }
    const firstBracket = candidate.indexOf('[');
    const lastBracket = candidate.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      try {
        return JSON.parse(candidate.slice(firstBracket, lastBracket + 1));
      } catch {}
    }
  }
  return null;
}

function normalizeMindMapNodeRecursive(raw: any, pathId: string, depth: number): MindMapNode | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const label = cleanString(raw, 90);
    return label ? { id: pathId, label } : null;
  }
  const label = cleanString(raw.label || raw.title || raw.name || raw.topic, 90);
  if (!label) return null;
  const summary = cleanString(raw.summary || raw.note || raw.description, 180) || undefined;

  let children: MindMapNode[] | undefined;
  const rawChildren = Array.isArray(raw.children)
    ? raw.children
    : Array.isArray(raw.subtopics)
    ? raw.subtopics
    : Array.isArray(raw.branches)
    ? raw.branches
    : Array.isArray(raw.items)
    ? raw.items
    : [];

  if (depth < 3 && rawChildren.length > 0) {
    const normalizedChildren = rawChildren
      .slice(0, depth === 0 ? 7 : 6)
      .map((child: any, idx: number) => normalizeMindMapNodeRecursive(child, `${pathId}-${idx + 1}`, depth + 1))
      .filter((c: MindMapNode | null): c is MindMapNode => Boolean(c));
    if (normalizedChildren.length > 0) {
      children = normalizedChildren;
    }
  }

  return {
    id: pathId,
    label,
    ...(summary ? { summary } : {}),
    ...(children ? { children } : {}),
  };
}

export function normalizeMindMapTree(raw: any, fallbackTitle: string): MindMapNode {
  const source = raw?.root && typeof raw.root === 'object' ? raw.root : raw;
  const rootLabel =
    cleanString(source?.label || source?.title || source?.topic || source?.centralTopic, 90) ||
    cleanString(fallbackTitle, 90) ||
    'Concept Mind Map';

  const rawBranches = Array.isArray(source?.children)
    ? source.children
    : Array.isArray(source?.branches)
    ? source.branches
    : Array.isArray(raw?.branches)
    ? raw.branches
    : [];

  const children = rawBranches
    .slice(0, 7)
    .map((branch: any, idx: number) => normalizeMindMapNodeRecursive(branch, `b-${idx + 1}`, 1))
    .filter((b: MindMapNode | null): b is MindMapNode => Boolean(b));

  return {
    id: 'root',
    label: rootLabel,
    ...(cleanString(source?.summary, 180) ? { summary: cleanString(source.summary, 180) } : {}),
    children,
  };
}

export function mindMapToMarkdown(root: MindMapNode): string {
  const lines: string[] = [`# ${root.label}`];
  if (root.summary) lines.push(`> ${root.summary}`);
  lines.push('');

  for (const branch of root.children || []) {
    lines.push(`## ${branch.label}`);
    if (branch.summary) lines.push(`- ${branch.summary}`);
    for (const child of branch.children || []) {
      lines.push(`- **${child.label}**${child.summary ? `: ${child.summary}` : ''}`);
      for (const leaf of child.children || []) {
        lines.push(`  - ${leaf.label}${leaf.summary ? ` (${leaf.summary})` : ''}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

export interface MindMapLayoutNode {
  id: string;
  label: string;
  summary?: string;
  depth: number;
  x: number;
  y: number;
  w: number;
  h: number;
  branchIndex: number;
}

export interface MindMapLayoutEdge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  branchIndex: number;
}

export interface MindMapLayoutResult {
  width: number;
  height: number;
  nodes: MindMapLayoutNode[];
  edges: MindMapLayoutEdge[];
}

export function layoutMindMapTree(root: MindMapNode): MindMapLayoutResult {
  const colX = [32, 290, 560, 820];
  const nodeWidths = [200, 210, 200, 185];
  const rowUnitHeight = 68;
  const verticalGap = 14;
  const topPadding = 36;
  const bottomPadding = 36;

  function countLeaves(node: MindMapNode): number {
    if (!node.children || node.children.length === 0) return 1;
    return node.children.reduce((sum, ch) => sum + countLeaves(ch), 0);
  }

  const totalLeaves = Math.max(1, countLeaves(root));
  const totalHeight = Math.max(380, topPadding + bottomPadding + totalLeaves * (rowUnitHeight + verticalGap));
  const nodes: MindMapLayoutNode[] = [];
  const edges: MindMapLayoutEdge[] = [];

  // Track left edge cleanly for edges
  function placeNodeExact(
    node: MindMapNode,
    depth: number,
    yStart: number,
    branchIndex: number
  ): { leftX: number; centerY: number; spanHeight: number } {
    const leaves = countLeaves(node);
    const spanHeight = leaves * (rowUnitHeight + verticalGap);
    const boxW = nodeWidths[Math.min(depth, nodeWidths.length - 1)];
    const boxH = node.summary && depth > 0 ? 58 : 48;
    const x = colX[Math.min(depth, colX.length - 1)];

    let centerY: number;
    if (!node.children || node.children.length === 0) {
      centerY = yStart + spanHeight / 2;
    } else {
      let cursorY = yStart;
      const childLinks: Array<{ leftX: number; centerY: number; branchIdx: number }> = [];
      node.children.forEach((child, idx) => {
        const nextBranchIdx = depth === 0 ? idx : branchIndex;
        const placed = placeNodeExact(child, depth + 1, cursorY, nextBranchIdx);
        cursorY += placed.spanHeight;
        childLinks.push({ leftX: placed.leftX, centerY: placed.centerY, branchIdx: nextBranchIdx });
      });
      centerY = (childLinks[0].centerY + childLinks[childLinks.length - 1].centerY) / 2;
      for (const ch of childLinks) {
        edges.push({
          fromX: x + boxW,
          fromY: centerY,
          toX: ch.leftX,
          toY: ch.centerY,
          branchIndex: ch.branchIdx,
        });
      }
    }

    nodes.push({
      id: node.id,
      label: node.label,
      ...(node.summary ? { summary: node.summary } : {}),
      depth,
      x,
      y: centerY - boxH / 2,
      w: boxW,
      h: boxH,
      branchIndex,
    });

    return { leftX: x, centerY, spanHeight };
  }

  placeNodeExact(root, 0, topPadding, -1);

  const maxDepth = nodes.reduce((m, n) => Math.max(m, n.depth), 0);
  const width = colX[Math.min(maxDepth, colX.length - 1)] + nodeWidths[Math.min(maxDepth, nodeWidths.length - 1)] + 40;

  return {
    width,
    height: totalHeight,
    nodes,
    edges,
  };
}

export function normalizeWorkspaceQuestions(rawItems: any[]): WorkspaceQuestionItem[] {
  if (!Array.isArray(rawItems)) return [];
  const seen = new Set<string>();
  const normalized: WorkspaceQuestionItem[] = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const questionText = cleanString(item.question || item.prompt || item.text, 600);
    if (!questionText) continue;
    const dedupeKey = questionText.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const rawType = String(item.type || '').toLowerCase();
    const type: WorkspaceQuestionItem['type'] =
      rawType === 'mcq' ||
      rawType === 'short' ||
      rawType === 'long' ||
      rawType === 'numerical' ||
      rawType === 'application'
        ? (rawType as WorkspaceQuestionItem['type'])
        : Array.isArray(item.options) && item.options.length >= 2
        ? 'mcq'
        : 'short';

    const options = Array.isArray(item.options)
      ? item.options.map((o: unknown) => cleanString(o, 180)).filter(Boolean).slice(0, 6)
      : undefined;

    const answer = cleanString(item.answer || item.correctAnswer, 400) || 'See explanation';
    const explanation = cleanString(item.explanation || item.solution, 700) || undefined;

    normalized.push({
      number: normalized.length + 1,
      type,
      question: questionText,
      ...(options && options.length >= 2 ? { options } : {}),
      answer,
      ...(explanation ? { explanation } : {}),
    });
  }

  return normalized;
}

export function questionsToMarkdownAndKey(
  title: string,
  items: WorkspaceQuestionItem[]
): {
  markdown: string;
  answerKey: Array<{ number: number; answer: string; explanation?: string }>;
} {
  const lines: string[] = [`# ${title}`, ''];
  const answerKey: Array<{ number: number; answer: string; explanation?: string }> = [];

  for (const q of items) {
    lines.push(`**Q${q.number}. [${q.type.toUpperCase()}]** ${q.question}`);
    if (q.options && q.options.length > 0) {
      q.options.forEach((opt, idx) => {
        const prefix = String.fromCharCode(65 + idx);
        lines.push(`- **${prefix})** ${opt.replace(/^[A-Da-d][).]\s*/, '')}`);
      });
    }
    lines.push('');
    answerKey.push({
      number: q.number,
      answer: q.answer,
      ...(q.explanation ? { explanation: q.explanation } : {}),
    });
  }

  lines.push('---');
  lines.push('## Answer Key');
  lines.push('');
  for (const ans of answerKey) {
    lines.push(
      `- **Q${ans.number}:** ${ans.answer}${ans.explanation ? ` — _${ans.explanation}_` : ''}`
    );
  }

  return {
    markdown: lines.join('\n').trim(),
    answerKey,
  };
}

export function normalizeTimetableDays(raw: any): WorkspaceTimetableDay[] {
  const arr = Array.isArray(raw?.days) ? raw.days : Array.isArray(raw) ? raw : [];
  const days: WorkspaceTimetableDay[] = [];
  for (const dayObj of arr.slice(0, 7)) {
    if (!dayObj || typeof dayObj !== 'object') continue;
    const dayName = cleanString(dayObj.day || dayObj.title || dayObj.name, 60) || `Day ${days.length + 1}`;
    const goal = cleanString(dayObj.goal || dayObj.focus, 140) || 'Focused concept + practice block';
    const rawSlots = Array.isArray(dayObj.slots) ? dayObj.slots : Array.isArray(dayObj.blocks) ? dayObj.blocks : [];
    const slots = rawSlots
      .slice(0, 10)
      .map((s: any) => {
        const rawType = String(s?.blockType || s?.type || '').toLowerCase();
        const blockType: 'study' | 'break' | 'revision' | 'practice' =
          rawType === 'break' || rawType === 'revision' || rawType === 'practice' ? rawType : 'study';
        return {
          time: cleanString(s?.time || s?.slot, 40) || '45 min',
          activity: cleanString(s?.activity || s?.task, 160) || 'Study block',
          focus: cleanString(s?.focus || s?.topic, 120) || 'Core concepts',
          blockType,
        };
      });
    if (slots.length > 0) {
      days.push({ day: dayName, goal, slots });
    }
  }
  return days;
}

export function timetableToMarkdown(title: string, days: WorkspaceTimetableDay[]): string {
  const lines: string[] = [`# ${title}`, ''];
  for (const day of days) {
    lines.push(`## ${day.day} — ${day.goal}`);
    for (const slot of day.slots) {
      lines.push(`- **${slot.time}** [${slot.blockType.toUpperCase()}]: ${slot.activity} _(${slot.focus})_`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

export function normalizePdfDocumentData(raw: any, fallbackTitle: string): WorkspacePdfDocumentData {
  const title = cleanString(raw?.title, 120) || cleanString(fallbackTitle, 120) || 'NEXORA Study Guide';
  const subtitle = cleanString(raw?.subtitle, 160) || 'Structured Study Reference & Revision Notes';
  const rawSections = Array.isArray(raw?.sections) ? raw.sections : [];
  const sections = rawSections
    .slice(0, 12)
    .map((sec: any, idx: number) => {
      const heading = cleanString(sec?.heading || sec?.title, 110) || `Section ${idx + 1}`;
      const paragraphs = Array.isArray(sec?.paragraphs)
        ? sec.paragraphs.map((p: unknown) => cleanString(p, 700)).filter(Boolean)
        : [];
      const bullets = Array.isArray(sec?.bullets)
        ? sec.bullets.map((b: unknown) => cleanString(b, 350)).filter(Boolean)
        : [];
      let table: { headers: string[]; rows: string[][] } | undefined;
      if (
        sec?.table &&
        Array.isArray(sec.table.headers) &&
        Array.isArray(sec.table.rows) &&
        sec.table.headers.length >= 2
      ) {
        const headers = sec.table.headers.slice(0, 5).map((h: unknown) => cleanString(h, 60));
        const rows = sec.table.rows
          .slice(0, 12)
          .map((row: unknown) =>
            Array.isArray(row) ? row.slice(0, headers.length).map((cell) => cleanString(cell, 120)) : []
          )
          .filter((r: string[]) => r.length > 0);
        if (headers.length >= 2 && rows.length > 0) {
          table = { headers, rows };
        }
      }
      return {
        heading,
        ...(paragraphs.length ? { paragraphs } : {}),
        ...(bullets.length ? { bullets } : {}),
        ...(table ? { table } : {}),
      };
    });

  return { title, subtitle, sections };
}

export function pdfDocumentToMarkdown(doc: WorkspacePdfDocumentData): string {
  const lines: string[] = [`# ${doc.title}`, `_${doc.subtitle}_`, ''];
  for (const sec of doc.sections) {
    lines.push(`## ${sec.heading}`);
    for (const p of sec.paragraphs || []) {
      lines.push(p);
      lines.push('');
    }
    for (const b of sec.bullets || []) {
      lines.push(`- ${b}`);
    }
    if (sec.table) {
      lines.push('');
      lines.push(`| ${sec.table.headers.join(' | ')} |`);
      lines.push(`| ${sec.table.headers.map(() => '---').join(' | ')} |`);
      for (const row of sec.table.rows) {
        lines.push(`| ${row.join(' | ')} |`);
      }
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}
