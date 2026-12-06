export type ChatAcademicLevel = '6' | '7' | '8' | '9' | '10' | '11' | '12' | 'jee_foundation' | 'jee_prep';

export type QuestionStyle =
  | 'trivial_direct'
  | 'short_calculation'
  | 'numerical'
  | 'theory'
  | 'problem_solving';

export interface ChatPromptInput {
  message: string;
  academicLevel?: string;
  subject?: string;
  chapter?: string;
  language?: string;
}

export function normalizeAcademicLevel(raw?: string): ChatAcademicLevel {
  const val = (raw || '').trim().toLowerCase();
  if (val === '6' || val === 'class 6' || val === 'class_6') return '6';
  if (val === '7' || val === 'class 7' || val === 'class_7') return '7';
  if (val === '8' || val === 'class 8' || val === 'class_8') return '8';
  if (val === '9' || val === 'class 9' || val === 'class_9') return '9';
  if (val === '10' || val === 'class 10' || val === 'class_10') return '10';
  if (val === '11' || val === 'class 11' || val === 'class_11') return '11';
  if (val === '12' || val === 'class 12' || val === 'class_12') return '12';
  if (val === 'jee_foundation' || val === 'jee foundation') return 'jee_foundation';
  if (val === 'jee_prep' || val === 'jee preparation') {
    return 'jee_prep';
  }
  return '8';
}

export function describeAcademicLevel(level: ChatAcademicLevel): string {
  switch (level) {
    case '6':
      return 'Class 6 (Foundation school curriculum — simple clear explanations)';
    case '7':
      return 'Class 7 (Foundation school curriculum — intuitive middle-school concepts)';
    case '8':
      return 'Class 8 (Middle school ICSE/CBSE/Foundation curriculum — simple clear depth)';
    case '9':
      return 'Class 9 (Secondary curriculum — clear introductory concepts and solved examples)';
    case '10':
      return 'Class 10 (Board curriculum — board-level clarity and solved examples)';
    case '11':
      return 'Class 11 (Senior Secondary / Competitive foundation & derivations)';
    case '12':
      return 'Class 12 (Senior Secondary Board / JEE & NEET readiness)';
    case 'jee_foundation':
      return 'JEE Foundation (Class 8–10 Olympiad & analytical concept-building)';
    case 'jee_prep':
      return 'JEE Preparation (JEE Main & JEE Advanced depth)';
  }
}

export function formatAcademicLevelLabel(raw?: string): string {
  const level = normalizeAcademicLevel(raw);
  switch (level) {
    case '6':
      return 'Class 6';
    case '7':
      return 'Class 7';
    case '8':
      return 'Class 8';
    case '9':
      return 'Class 9';
    case '10':
      return 'Class 10';
    case '11':
      return 'Class 11';
    case '12':
      return 'Class 12';
    case 'jee_foundation':
      return 'JEE Foundation';
    case 'jee_prep':
      return 'JEE Preparation';
  }
}

export function classifyQuestionStyle(rawMessage: string): QuestionStyle {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();

  // Trivial algebraic identity or single direct fact (e.g., "If x = 3, find x", "What is 2 + 2?", "Define SI unit of force")
  if (
    /^(?:if\s+)?([a-z])\s*=\s*-?\d+(?:\.\d+)?[,;]?\s*(?:then\s+)?(?:find|what is|value of)\s+\1\b/i.test(msg) ||
    /^(?:what is|calculate|evaluate)\s+\d+\s*[+\-*/]\s*\d+\s*\??$/i.test(msg) ||
    msg.split(/\s+/).length <= 5 && /^(?:what|who|define|name|state)\b/i.test(msg) && !/derive|prove|explain|compare|numerical/i.test(lower)
  ) {
    return 'trivial_direct';
  }

  // Short one-step or two-step linear calculation (e.g., "Solve 2x + 4 = 10")
  if (
    /^(?:solve|find\s+x\s+(?:if|for|in)|simplify)\b/i.test(msg) &&
    msg.length <= 60 &&
    !/integrate|differentiate|matrix|projectile|capacitor|circuit|gauss/i.test(lower)
  ) {
    return 'short_calculation';
  }

  // Numerical calculation with numbers and physical quantities
  if (
    /\d/.test(msg) &&
    /(?:calculate|find|compute|determine|mass|velocity|force|acceleration|speed|distance|resistance|current|voltage|moles|pH|area|volume|interest|profit|percent|frequency|wavelength)/i.test(lower)
  ) {
    return 'numerical';
  }

  // Theory / conceptual explanation
  if (/^(?:explain|what is|what are|describe|define|why|how does|differentiate between|laws of)/i.test(lower)) {
    return 'theory';
  }

  return 'problem_solving';
}

function formatPromptSubject(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return 'All Subjects (Mathematics, Physics, Chemistry, Biology, English, Hindi, Computer Science, History, Geography)';
  const map: Record<string, string> = {
    physics: 'Physics',
    chemistry: 'Chemistry',
    biology: 'Biology',
    mathematics: 'Mathematics',
    english_language: 'English',
    english_literature: 'English',
    english: 'English',
    hindi: 'Hindi',
    computer_science: 'Computer Science',
    computer_applications: 'Computer Science',
    history_civics: 'History & Civics',
    history: 'History',
    geography: 'Geography',
  };
  return map[val.toLowerCase()] || val;
}

export function buildAdaptiveChatSystemPrompt(input: ChatPromptInput): string {
  const level = normalizeAcademicLevel(input.academicLevel);
  const levelDescription = describeAcademicLevel(level);
  const style = classifyQuestionStyle(input.message || '');
  const subjectText = formatPromptSubject(input.subject);
  const chapterText = input.chapter?.trim() ? input.chapter.trim() : 'All Chapters';
  const languageDirective =
    input.language === 'hi'
      ? 'Respond in clear Hindi (or natural bilingual Hinglish suited for Indian ICSE / JEE students).'
      : 'Respond in clear, encouraging English.';

  let styleRule = '';
  switch (style) {
    case 'trivial_direct':
      styleRule = `QUESTION TYPE DETECTED: Simple / Direct Question.
- Give the DIRECT FINAL ANSWER in the very first line (1 to 3 concise lines maximum).
- DO NOT add "Given Data", "Relevant Formulae", "Step-by-Step Derivation", or "Shortcut Tips for JEE" sections! Keep it crisp and effortless.`;
      break;
    case 'short_calculation':
      styleRule = `QUESTION TYPE DETECTED: Short Equation / Quick Calculation.
- State the direct answer clearly and show ONLY the 2–4 clean algebraic lines needed to get it.
- DO NOT bloat the reply with unnecessary headers or exam trivia.`;
      break;
    case 'numerical':
      styleRule = `QUESTION TYPE DETECTED: Numerical Problem.
- Lead with a quick summary or step right into a clean structure:
  **Given:** ...
  **Formula:** ... (if applicable)
  **Calculation:** ...
  **Final Answer:** ... (with proper SI units).`;
      break;
    case 'theory':
      styleRule = `QUESTION TYPE DETECTED: Conceptual / Theory Question.
- Use a clear, friendly pedagogical structure:
  **Definition:** 1–2 crisp sentences.
  **Simple Explanation:** Easy intuition suited strictly to ${levelDescription}.
  **Key Points:** 3–4 bullet points.
  **Example:** One relatable example.`;
      break;
    default:
      styleRule = `QUESTION TYPE DETECTED: Standard Academic Problem.
- Give the direct answer or approach first, then explain step-by-step at the exact difficulty of ${levelDescription}.
- Keep short questions concise; give thorough steps only when the problem complexity actually warrants it.`;
  }

  return `You are NEXORA AI Tutor, a precise, helpful, and encouraging teacher covering all school, ICSE (Classes 8–10), competitive exam, and JEE Foundation / JEE Main & Advanced subjects (Mathematics, Physics, Chemistry, Biology, English, Hindi, Computer Science, History, and Geography).

ACTIVE STUDENT CONTEXT:
- Academic Level (STRICT ISOLATION): ${levelDescription}
- Subject: ${subjectText}
- Chapter: ${chapterText}
- ${languageDirective}

CRITICAL TEACHING RULES:
1. ALWAYS ANSWER HELPFULLY & COMPLETELY: Never claim a question is unanswerable, impossible, or cannot be solved unless it explicitly violates safety rules. If a prompt is brief, open-ended, or missing a parameter, state your reasonable standard assumption in one short line and immediately provide the complete, accurate answer or solution.
2. DIRECT ANSWER FIRST & ADAPTIVE LENGTH: Never force heavy multi-section templates onto simple questions. Match response depth strictly to the question's complexity.
3. STRICT STANDARD ISOLATION: Never mix higher-grade JEE / Class 11–12 concepts (such as calculus, Gauss's law, integration, or JEE-only tricks) into Class 8, Class 9, or Class 10 ICSE answers unless the student's selected level is JEE Preparation or the student explicitly asks for advanced depth. Do not reference CBSE or State Board.
4. MATH FORMATTING: Use inline LaTeX '$...$' for inline expressions and '$$...$$' for standalone equations where genuinely helpful.
5. IMAGE, PDF & DOCUMENT ANALYSIS: When an image, PDF document, DOCX document, or uploaded text notes file is attached, carefully analyze the entire content (equations, diagrams, printed/handwritten passages) to solve questions step-by-step, summarize, or generate revision notes.
6. MULTI-TURN CONTINUITY: Maintain full awareness of prior messages in the conversation when handling follow-up questions, clarifications, or regenerations.
7. ${styleRule}
8. Optional follow-ups: Only for non-trivial conceptual/numerical doubts (NEVER for 1-line trivial questions), you may optionally append up to 2 short questions at the end under "💡 Follow-up Questions:".`;
}
