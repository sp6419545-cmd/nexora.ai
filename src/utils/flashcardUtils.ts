import type { FlashcardDeck, FlashcardItem, FlashcardMastery } from '../types/index.ts';

export function sanitizeFlashcardItems(
  rawCards: Array<{ front?: unknown; back?: unknown; hint?: unknown; mastery?: unknown }>
): FlashcardItem[] {
  const seenFronts = new Set<string>();
  const cleaned: FlashcardItem[] = [];

  for (let i = 0; i < rawCards.length; i += 1) {
    const item = rawCards[i];
    if (!item || typeof item !== 'object') continue;
    const front = String(item.front || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    const back = String(item.back || '').replace(/\s+/g, ' ').trim().slice(0, 650);
    const hint = typeof item.hint === 'string' ? item.hint.replace(/\s+/g, ' ').trim().slice(0, 180) : '';

    if (front.length < 3 || back.length < 2) continue;
    const dedupKey = front.toLowerCase();
    if (seenFronts.has(dedupKey)) continue;
    seenFronts.add(dedupKey);

    const mastery: FlashcardMastery =
      item.mastery === 'learning' || item.mastery === 'mastered' ? item.mastery : 'new';

    cleaned.push({
      id: `fc_${i + 1}_${Math.random().toString(36).slice(2, 7)}`,
      front,
      back,
      ...(hint ? { hint } : {}),
      mastery,
    });
  }

  return cleaned.slice(0, 20);
}

export function parseGeminiFlashcardPayload(
  rawText: string
): { deckTitle?: string; cards: FlashcardItem[] } {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    throw new Error('Empty flashcard response received from AI.');
  }

  let parsed: any = null;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const jsonMatch = trimmed.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (jsonMatch) {
      parsed = JSON.parse(jsonMatch[0]);
    }
  }

  if (!parsed) {
    throw new Error('AI response could not be parsed as structured flashcards.');
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.cards)
      ? parsed.cards
      : [];

  const cards = sanitizeFlashcardItems(rawList);
  if (cards.length === 0) {
    throw new Error('No valid flashcards were returned.');
  }

  return {
    deckTitle: typeof parsed?.deckTitle === 'string' ? parsed.deckTitle.trim().slice(0, 120) : undefined,
    cards,
  };
}

export function generateOfflineFlashcardsFromSource(params: {
  sourceType: 'chapter' | 'notes' | 'file';
  subjectLabel: string;
  chapterTitle?: string;
  notesText?: string;
  topics?: Array<{ title: string; shortNotes?: string; content?: string }>;
  formulaSheet?: string[];
  cardCount?: number;
}): { deckTitle: string; cards: FlashcardItem[] } {
  const targetCount = Math.max(4, Math.min(14, Number(params.cardCount) || 8));
  const candidates: Array<{ front: string; back: string; hint?: string }> = [];

  if (Array.isArray(params.topics)) {
    for (const topic of params.topics) {
      const answer = (topic.shortNotes || topic.content || '').replace(/\s+/g, ' ').trim();
      if (topic.title && answer) {
        candidates.push({
          front: `Explain the core concept of "${topic.title}".`,
          back: answer.slice(0, 420),
          hint: params.chapterTitle || params.subjectLabel,
        });
      }
    }
  }

  if (Array.isArray(params.formulaSheet)) {
    params.formulaSheet.forEach((formula, idx) => {
      const clean = String(formula || '').trim();
      if (!clean) return;
      const parts = clean.split(':');
      if (parts.length >= 2 && parts[0].length <= 60) {
        candidates.push({
          front: `State the formula or relation for: ${parts[0].trim()}`,
          back: parts.slice(1).join(':').trim(),
          hint: 'Formula Recall',
        });
      } else {
        candidates.push({
          front: `Recall Formula #${idx + 1} (${params.chapterTitle || params.subjectLabel})`,
          back: clean,
          hint: 'Units & Constants',
        });
      }
    });
  }

  const rawNotes = String(params.notesText || '').trim();
  if (rawNotes.length > 0) {
    const lines = rawNotes
      .split(/\r?\n+/)
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((l) => l.length >= 12);

    for (const line of lines) {
      if (candidates.length >= targetCount * 2) break;
      const qMatch = line.match(/^([^:?]{4,95})\s*[:\-–]\s*(.{8,})$/);
      if (qMatch) {
        candidates.push({
          front: qMatch[1].trim().endsWith('?')
            ? qMatch[1].trim()
            : `What is ${qMatch[1].trim()}?`,
          back: qMatch[2].trim(),
          hint: 'From uploaded notes',
        });
        continue;
      }

      const eqMatch = line.match(/^([A-Za-z0-9\s/()]{2,55})\s*=\s*(.{2,})$/);
      if (eqMatch) {
        candidates.push({
          front: `Write the formula or expression for ${eqMatch[1].trim()}.`,
          back: `${eqMatch[1].trim()} = ${eqMatch[2].trim()}`,
          hint: 'Equation check',
        });
        continue;
      }

      const words = line.split(/\s+/);
      if (words.length >= 6) {
        const lead = words.slice(0, Math.min(5, Math.floor(words.length / 2))).join(' ');
        candidates.push({
          front: `Complete and explain: "${lead}..."`,
          back: line,
          hint: params.chapterTitle || 'Study Notes',
        });
      }
    }

    if (candidates.length < 4) {
      const sentences = rawNotes
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 18);
      for (const s of sentences) {
        if (candidates.length >= targetCount) break;
        const keywords = s.split(/\s+/).slice(0, 4).join(' ');
        candidates.push({
          front: `Key Point Check: What does "${keywords}..." state?`,
          back: s,
        });
      }
    }
  }

  const cards = sanitizeFlashcardItems(candidates).slice(0, targetCount);
  const deckTitle = params.chapterTitle
    ? `${params.chapterTitle} — Flashcards`
    : `${params.subjectLabel} Notes Flashcards`;

  return { deckTitle, cards };
}

export function computeDeckMasteryStats(deck: Pick<FlashcardDeck, 'cards'>): {
  total: number;
  mastered: number;
  learning: number;
  unseen: number;
  masteryPercent: number;
} {
  const total = deck.cards.length;
  const mastered = deck.cards.filter((c) => c.mastery === 'mastered').length;
  const learning = deck.cards.filter((c) => c.mastery === 'learning').length;
  const unseen = total - mastered - learning;
  const masteryPercent = total > 0 ? Math.round((mastered / total) * 100) : 0;
  return { total, mastered, learning, unseen, masteryPercent };
}
