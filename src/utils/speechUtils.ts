export type SpeechPlaybackState = 'idle' | 'speaking' | 'paused';

export const SPEECH_RATE_OPTIONS = [0.85, 1, 1.25, 1.5] as const;

export function isWebSpeechTtsSupported(
  win: typeof window | undefined = typeof window !== 'undefined' ? window : undefined
): boolean {
  if (!win) return false;
  return (
    'speechSynthesis' in win &&
    typeof win.speechSynthesis !== 'undefined' &&
    typeof (win as any).SpeechSynthesisUtterance === 'function'
  );
}

/**
 * Converts Markdown and common LaTeX study notation into clean, natural spoken text
 * suitable for the Web Speech API without reading raw symbols like asterisks or backslashes.
 */
export function prepareSpeechText(rawContent: string): string {
  if (!rawContent || typeof rawContent !== 'string') return '';

  let text = rawContent;

  // Replace fenced code blocks with readable pause/label
  text = text.replace(/```[\w-]*\n([\s\S]*?)```/g, (_match, code) => {
    const condensed = String(code || '').replace(/\s+/g, ' ').trim();
    return condensed ? `. Code example: ${condensed}. ` : ' ';
  });

  // Inline code backticks -> inner text
  text = text.replace(/`([^`]+)`/g, '$1');

  // Markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]+\)/g, '$1');

  // Convert common LaTeX expressions inside or outside $...$ / $$...$$
  text = text
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1 over $2')
    .replace(/\\sqrt\{([^{}]+)\}/g, 'square root of $1')
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\\xrightarrow\{([^{}]+)\}/g, ' gives ($1) ')
    .replace(/\\rightarrow|\\to/g, ' gives ')
    .replace(/\\leftarrow/g, ' from ')
    .replace(/\\times|\\cdot/g, ' times ')
    .replace(/\\div/g, ' divided by ')
    .replace(/\\pm/g, ' plus or minus ')
    .replace(/\\leq/g, ' less than or equal to ')
    .replace(/\\geq/g, ' greater than or equal to ')
    .replace(/\\neq/g, ' not equal to ')
    .replace(/\\approx/g, ' approximately equal to ')
    .replace(/\\pi/g, ' pi ')
    .replace(/\\theta/g, ' theta ')
    .replace(/\\alpha/g, ' alpha ')
    .replace(/\\beta/g, ' beta ')
    .replace(/\\gamma/g, ' gamma ')
    .replace(/\\Delta|\\delta/g, ' delta ')
    .replace(/\\lambda/g, ' lambda ')
    .replace(/\\omega/g, ' omega ')
    .replace(/\\mu/g, ' mu ')
    .replace(/\\degree|\^\\circ|°/g, ' degrees ')
    .replace(/\^2\b/g, ' squared')
    .replace(/\^3\b/g, ' cubed')
    .replace(/\^\{([^{}]+)\}/g, ' to the power $1')
    .replace(/_\{([^{}]+)\}/g, ' $1');

  // Strip remaining $ / $$ delimiters and stray LaTeX backslashes
  text = text.replace(/\$\$?/g, '');
  text = text.replace(/\\([a-zA-Z]+)/g, '$1 ');

  // Remove markdown headings, blockquotes, bullet markers, horizontal rules, bold/italic markers
  text = text
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*[-*_]{3,}\s*$/gm, '. ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1');

  // Remove common decorative emojis/symbols that TTS reads awkwardly
  text = text.replace(/[📎💡🎯✨⚽🚀🔬🧬]/g, ' ');

  // Normalize line breaks into pauses and collapse whitespace
  text = text
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, '. ')
    .replace(/\s*\.\s*\.+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

/**
 * Splits spoken text into bounded sentence-aware chunks to avoid Chromium's
 * SpeechSynthesis ~15-second single-utterance cut-off bug.
 */
export function splitSpeechChunks(text: string, maxChunkLen = 220): string[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChunkLen) return [clean];

  const sentences = clean.split(/(?<=[.!?।])\s+/);
  const chunks: string[] = [];
  let current = '';

  const pushOversizedSentence = (sentence: string) => {
    const clauses = sentence.split(/(?<=[,;:])\s+/);
    let sub = '';
    for (const clause of clauses) {
      if (clause.length > maxChunkLen) {
        if (sub) {
          chunks.push(sub.trim());
          sub = '';
        }
        const words = clause.split(/\s+/);
        let wordBuf = '';
        for (const word of words) {
          if (!wordBuf) {
            wordBuf = word;
          } else if (wordBuf.length + 1 + word.length <= maxChunkLen) {
            wordBuf += ` ${word}`;
          } else {
            chunks.push(wordBuf);
            wordBuf = word;
          }
        }
        if (wordBuf) chunks.push(wordBuf);
      } else if (!sub) {
        sub = clause;
      } else if (sub.length + 1 + clause.length <= maxChunkLen) {
        sub += ` ${clause}`;
      } else {
        chunks.push(sub.trim());
        sub = clause;
      }
    }
    if (sub) chunks.push(sub.trim());
  };

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length > maxChunkLen) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      pushOversizedSentence(sentence);
    } else if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChunkLen) {
      current += ` ${sentence}`;
    } else {
      chunks.push(current.trim());
      current = sentence;
    }
  }

  if (current) {
    chunks.push(current.trim());
  }

  return chunks;
}

export function resolveSpeechLangTag(
  preferredLang: 'en' | 'hi',
  text?: string
): 'hi-IN' | 'en-US' {
  if (preferredLang === 'hi') return 'hi-IN';
  if (text && /[\u0900-\u097F]/.test(text)) {
    return 'hi-IN';
  }
  return 'en-US';
}

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export function selectPreferredSpeechVoice<T extends SpeechVoiceLike>(
  voices: T[],
  langTag: string
): T | undefined {
  if (!Array.isArray(voices) || voices.length === 0) return undefined;

  const normalized = langTag.toLowerCase();
  const baseLang = normalized.split('-')[0];

  const exactMatches = voices.filter((v) => v.lang.toLowerCase() === normalized);
  if (exactMatches.length > 0) {
    return (
      exactMatches.find((v) => /natural|google|microsoft|neural/i.test(v.name)) ||
      exactMatches.find((v) => v.localService) ||
      exactMatches[0]
    );
  }

  const familyMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(baseLang));
  if (familyMatches.length > 0) {
    if (baseLang === 'en') {
      const enPreferred =
        familyMatches.find((v) => /en-in|en-us|en-gb/i.test(v.lang) && /natural|google|neural/i.test(v.name)) ||
        familyMatches.find((v) => v.default);
      if (enPreferred) return enPreferred;
    }
    return familyMatches[0];
  }

  return voices.find((v) => v.default) || voices[0];
}
