import { SubjectId } from '../types';

export interface StudyScheduleBlock {
  id: string;
  timeSlot: string;
  title: string;
  subjectId: SubjectId;
  durationMinutes: number;
  priority: 'high' | 'medium' | 'low';
  focusType: 'Concept Study' | 'Numerical Practice' | 'Active Recall' | 'Revision';
}

export interface StudyScheduleRequest {
  examTarget: 'ICSE Board' | 'JEE Foundation' | 'JEE Main & Adv';
  dailyHours: number;
  focusSubjects: SubjectId[];
  customNote?: string;
}

const VALID_SUBJECTS: SubjectId[] = [
  'physics',
  'chemistry',
  'mathematics',
  'biology',
  'computer_science',
  'computer_applications',
  'english',
  'english_language',
  'english_literature',
  'hindi',
  'history_civics',
  'geography',
];

export function normalizeSubjectId(raw: string | undefined | null): SubjectId {
  const lower = String(raw || '').toLowerCase().trim();
  if (lower.includes('phys')) return 'physics';
  if (lower.includes('chem')) return 'chemistry';
  if (lower.includes('math')) return 'mathematics';
  if (lower.includes('bio')) return 'biology';
  if (lower.includes('comp') || lower.includes('java') || lower.includes('code')) {
    return 'computer_science';
  }
  if (lower.includes('hindi')) return 'hindi';
  if (lower.includes('hist') || lower.includes('civic')) return 'history_civics';
  if (lower.includes('geo')) return 'geography';
  if (lower.includes('eng') || lower.includes('lit')) return 'english';
  return VALID_SUBJECTS.includes(lower as SubjectId) ? (lower as SubjectId) : 'physics';
}

export function buildAiSchedulePrompt(req: StudyScheduleRequest): string {
  const subjectsLabel =
    req.focusSubjects.length > 0 ? req.focusSubjects.join(', ') : 'physics, chemistry, mathematics';
  const clampedHours = Math.max(1, Math.min(12, Math.round(req.dailyHours || 4)));
  const noteLine = req.customNote?.trim() ? `Student custom focus: ${req.customNote.trim()}. ` : '';

  return (
    `Create a realistic daily study schedule for an Indian student targeting "${req.examTarget}" ` +
    `with ${clampedHours} study hours today across these subjects: ${subjectsLabel}. ` +
    `${noteLine}` +
    `Return ONLY a JSON array of 4 to 6 study blocks (no markdown fences needed, or a clean JSON array), where each object has keys: ` +
    `"timeSlot" (e.g. "06:00 AM - 07:15 AM"), "title" (specific actionable study task), ` +
    `"subjectId" (one of physics, chemistry, mathematics, biology, computer_science, english), ` +
    `"durationMinutes" (number), "priority" ("high" | "medium" | "low"), ` +
    `"focusType" ("Concept Study" | "Numerical Practice" | "Active Recall" | "Revision").`
  );
}

function formatHourSlot(startHourDecimal: number, durationMinutes: number): string {
  const fmt = (decimalHrs: number) => {
    const totalMins = Math.round(decimalHrs * 60);
    const hrs24 = Math.floor(totalMins / 60) % 24;
    const mins = totalMins % 60;
    const period = hrs24 >= 12 ? 'PM' : 'AM';
    const hrs12 = hrs24 % 12 === 0 ? 12 : hrs24 % 12;
    return `${String(hrs12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
  };
  return `${fmt(startHourDecimal)} - ${fmt(startHourDecimal + durationMinutes / 60)}`;
}

export function buildFallbackStudySchedule(req: StudyScheduleRequest): StudyScheduleBlock[] {
  const subjects: SubjectId[] =
    req.focusSubjects.length > 0 ? req.focusSubjects : ['physics', 'chemistry', 'mathematics'];
  const totalMinutes = Math.max(90, Math.min(600, Math.round((req.dailyHours || 4) * 60)));
  const blockCount = Math.min(6, Math.max(3, Math.round(totalMinutes / 60)));
  const blockDuration = Math.max(40, Math.round(totalMinutes / blockCount / 5) * 5);

  const topicBank: Partial<Record<SubjectId, { title: string; focusType: StudyScheduleBlock['focusType'] }[]>> = {
    physics: [
      { title: 'Solve 15 conceptual numericals & FBD problems', focusType: 'Numerical Practice' },
      { title: 'Revise core derivations, formulas & SI units', focusType: 'Concept Study' },
    ],
    chemistry: [
      { title: 'Practice balanced equations, mole concept & reactions', focusType: 'Numerical Practice' },
      { title: 'Active recall on IUPAC naming & periodic trends', focusType: 'Active Recall' },
    ],
    mathematics: [
      { title: 'Timed problem drill on algebra & calculus/trigonometry', focusType: 'Numerical Practice' },
      { title: 'Review solved theorems & error log corrections', focusType: 'Revision' },
    ],
    biology: [
      { title: 'Diagram labeling & NCERT/ICSE key definitions recall', focusType: 'Active Recall' },
      { title: 'Physiology processes & structured long-answer review', focusType: 'Concept Study' },
    ],
    computer_science: [
      { title: 'Trace Java/OOP outputs & dry-run array algorithms', focusType: 'Concept Study' },
      { title: 'Practice past-paper programming logic questions', focusType: 'Numerical Practice' },
    ],
    computer_applications: [
      { title: 'Trace Java/OOP outputs & dry-run array algorithms', focusType: 'Concept Study' },
      { title: 'Practice past-paper programming logic questions', focusType: 'Numerical Practice' },
    ],
    english: [
      { title: 'Literature extract comprehension & essay structure drill', focusType: 'Revision' },
      { title: 'Grammar transformation & formal letter practice', focusType: 'Active Recall' },
    ],
    english_language: [
      { title: 'Grammar transformation, precis & composition drill', focusType: 'Active Recall' },
    ],
    english_literature: [
      { title: 'Literature extract analysis & character quote recall', focusType: 'Revision' },
    ],
    hindi: [
      { title: 'Vyakaran practice & Sahitya chapter revision', focusType: 'Revision' },
    ],
    history_civics: [
      { title: 'Timeline dates, constitutional articles & structured answers', focusType: 'Active Recall' },
    ],
    geography: [
      { title: 'Toposheet symbols, map marking & climate graphs', focusType: 'Revision' },
    ],
  };

  const blocks: StudyScheduleBlock[] = [];
  let cursorHour = 16; // Default after-school 4:00 PM start

  for (let i = 0; i < blockCount; i++) {
    const subj = subjects[i % subjects.length];
    const bank = topicBank[subj] || topicBank.physics!;
    const picked = bank[Math.floor(i / subjects.length) % bank.length];
    const customSuffix =
      i === 0 && req.customNote?.trim() ? ` (${req.customNote.trim().slice(0, 40)})` : '';

    blocks.push({
      id: `sched-${i + 1}`,
      timeSlot: formatHourSlot(cursorHour, blockDuration),
      title: `[${req.examTarget}] ${picked.title}${customSuffix}`,
      subjectId: subj,
      durationMinutes: blockDuration,
      priority: i < 2 ? 'high' : i < blockCount - 1 ? 'medium' : 'low',
      focusType: picked.focusType,
    });
    cursorHour += blockDuration / 60 + 0.25; // 15-min break between blocks
  }

  return blocks;
}

export function parseAiStudySchedule(
  rawText: string,
  req: StudyScheduleRequest
): { blocks: StudyScheduleBlock[]; usedStructuredParse: boolean } {
  const text = String(rawText || '').trim();
  if (!text) {
    return { blocks: buildFallbackStudySchedule(req), usedStructuredParse: false };
  }

  // 1. Try JSON array extraction (handles fenced ```json or plain array inside text)
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const cleaned: StudyScheduleBlock[] = parsed
          .slice(0, 8)
          .map((item: any, idx: number) => {
            const title = String(item?.title || item?.task || '').trim();
            if (!title) return null;
            const rawFocus = String(item?.focusType || '');
            const focusType: StudyScheduleBlock['focusType'] =
              rawFocus === 'Numerical Practice' ||
              rawFocus === 'Active Recall' ||
              rawFocus === 'Revision'
                ? rawFocus
                : 'Concept Study';
            const rawPriority = String(item?.priority || '').toLowerCase();
            const priority: 'high' | 'medium' | 'low' =
              rawPriority === 'low' ? 'low' : rawPriority === 'medium' ? 'medium' : 'high';
            const dur = Number(item?.durationMinutes);
            return {
              id: `ai-sched-${idx + 1}`,
              timeSlot: String(item?.timeSlot || formatHourSlot(16 + idx * 1.25, 60)).trim(),
              title: title.slice(0, 140),
              subjectId: normalizeSubjectId(item?.subjectId || item?.subject || title),
              durationMinutes: Number.isFinite(dur) && dur >= 15 && dur <= 240 ? Math.round(dur) : 60,
              priority,
              focusType,
            };
          })
          .filter((b): b is StudyScheduleBlock => Boolean(b));

        if (cleaned.length > 0) {
          return { blocks: cleaned, usedStructuredParse: true };
        }
      }
    } catch {
      // Fall through to line-based parser
    }
  }

  // 2. Line-based fallback parser for bulleted/numbered schedules
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 12 && !l.startsWith('```'));

  const bulletBlocks: StudyScheduleBlock[] = [];
  for (let i = 0; i < lines.length && bulletBlocks.length < 6; i++) {
    const line = lines[i].replace(/\*\*/g, '');
    const timeMatch = line.match(
      /(\d{1,2}:\d{2}\s*(?:AM|PM)?\s*[-–]\s*\d{1,2}:\d{2}\s*(?:AM|PM)?)/i
    );
    const title = (timeMatch ? line.replace(timeMatch[0], '').replace(/^[:\s-]+/, '') : line).trim();
    if (!title) continue;
    bulletBlocks.push({
      id: `ai-line-${i + 1}`,
      timeSlot: timeMatch ? timeMatch[1].trim() : formatHourSlot(16 + bulletBlocks.length * 1.25, 60),
      title: title.slice(0, 140),
      subjectId: normalizeSubjectId(line),
      durationMinutes: 60,
      priority: bulletBlocks.length < 2 ? 'high' : 'medium',
      focusType: 'Concept Study',
    });
  }

  if (bulletBlocks.length >= 2) {
    return { blocks: bulletBlocks, usedStructuredParse: true };
  }

  return { blocks: buildFallbackStudySchedule(req), usedStructuredParse: false };
}
