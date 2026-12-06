import { ThinkingLevel, Type } from '@google/genai';
import type { GeminiFlashcardRequest, GeminiFlashcardResponse } from '../src/types/index.ts';
import {
  classifyGeminiError,
  DEFAULT_TUTOR_MODEL,
  getTutorCandidateModels,
  shouldFallbackToNextTutorModel,
} from '../src/utils/geminiAiHelpers.ts';
import { extractGeminiTokenUsage } from '../src/utils/aiCostMonitor.ts';
import { parseGeminiFlashcardPayload } from '../src/utils/flashcardUtils.ts';
import { clampWorkspaceFlashcardCount } from '../src/utils/workspaceHelpers.ts';
import {
  createGeminiClient,
  getGeminiAdminConfig,
  isGeminiServiceEnabled,
  recordGeminiRequestFailure,
  recordGeminiRequestSuccess,
  withGeminiRetry,
} from './geminiClient.ts';
import { GeminiServiceError } from './geminiTutorService.ts';

export async function generateGeminiFlashcardsDeck(
  reqBody: GeminiFlashcardRequest
): Promise<GeminiFlashcardResponse> {
  if (!isGeminiServiceEnabled('tutor')) {
    throw new GeminiServiceError({
      httpStatus: 503,
      errorCode: 'SERVICE_DISABLED',
      message: 'AI Tutor & Flashcard Generator has been disabled by the administrator.',
    });
  }

  const notesText = typeof reqBody?.notesText === 'string' ? reqBody.notesText.trim() : '';
  const chapterTitle = typeof reqBody?.chapterTitle === 'string' ? reqBody.chapterTitle.trim() : '';
  if (notesText.length < 10 && chapterTitle.length < 2) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Select a chapter or provide study notes (at least 10 characters) to generate flashcards.',
    });
  }

  const cardCount = clampWorkspaceFlashcardCount(reqBody?.cardCount);
  const subjectId = typeof reqBody?.subjectId === 'string' ? reqBody.subjectId.trim().slice(0, 48) : 'general';
  const classLevel = typeof reqBody?.classLevel === 'string' ? reqBody.classLevel.trim().slice(0, 24) : '8';
  const board = reqBody?.board === 'CBSE' || reqBody?.board === 'JEE' ? reqBody.board : 'ICSE';
  const difficulty = typeof reqBody?.difficulty === 'string' ? reqBody.difficulty.trim().slice(0, 40) : 'Intermediate';

  const config = getGeminiAdminConfig();
  const primaryModel = config.tutorModel || DEFAULT_TUTOR_MODEL;
  const candidateModels = getTutorCandidateModels(primaryModel);
  const startedAt = Date.now();
  let activeModel = primaryModel;

  const baseSource = notesText.slice(0, 14000) || `Curriculum Chapter: ${chapterTitle} (${subjectId})`;
  const prompt = [
    `Generate EXACTLY ${cardCount} distinct, high-yield active-recall study flashcards for Class ${classLevel} (${board}) — Subject: ${subjectId}${chapterTitle ? `, Chapter: ${chapterTitle}` : ''}, Target Difficulty: ${difficulty}.`,
    'Strict Rules:',
    `- Output cards array MUST contain exactly ${cardCount} items.`,
    '- Each card must have a clear Question or Term on the front ("front") and a concise, accurate Answer or Definition on the back ("back").',
    '- Include an optional brief memory cue or formula hint ("hint").',
    '- Base flashcards strictly on the provided source material below when supplied.',
    '',
    'Source Material:',
    baseSource,
  ].join('\n');

  const flashcardSchema = {
    type: Type.OBJECT,
    properties: {
      deckTitle: { type: Type.STRING },
      cards: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            front: { type: Type.STRING },
            back: { type: Type.STRING },
            hint: { type: Type.STRING },
          },
          required: ['front', 'back'],
        },
      },
    },
    required: ['deckTitle', 'cards'],
  };

  try {
    const ai = createGeminiClient(30000);
    for (let i = 0; i < candidateModels.length; i += 1) {
      const candidateModel = candidateModels[i];
      activeModel = candidateModel;
      try {
        // IMPORTANT: Never pass temperature, topP, topK, candidateCount, or thinkingBudget to Gemini 4 models.
        const cfg: Record<string, unknown> = {
          responseMimeType: 'application/json',
          responseSchema: flashcardSchema,
        };
        if (!candidateModel.startsWith('gemini-4')) {
          cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
        }

        const response = await withGeminiRetry(
          () =>
            ai.models.generateContent({
              model: candidateModel,
              contents: prompt,
              config: cfg as any,
            }),
          { timeoutMs: 30000, model: candidateModel }
        );

        const parsed = parseGeminiFlashcardPayload(response.text || '');
        const collected = [...parsed.cards];

        // Top up once if model returned fewer cards than requested
        if (collected.length < cardCount) {
          const remaining = cardCount - collected.length;
          const existingFronts = collected.map((c) => c.front).slice(0, 15).join(' | ');
          try {
            const topUpResp = await withGeminiRetry(
              () =>
                ai.models.generateContent({
                  model: candidateModel,
                  contents: [
                    `Generate ${remaining} MORE distinct flashcards for ${chapterTitle || subjectId} (Class ${classLevel} ${board}).`,
                    `Do NOT repeat these existing prompts: ${existingFronts}`,
                    `Source Material:\n${baseSource.slice(0, 6000)}`,
                  ].join('\n\n'),
                  config: cfg as any,
                }),
              { timeoutMs: 25000, maxAttempts: 1, model: candidateModel }
            );
            const extra = parseGeminiFlashcardPayload(topUpResp.text || '');
            const seen = new Set(collected.map((c) => c.front.toLowerCase()));
            for (const item of extra.cards) {
              if (!seen.has(item.front.toLowerCase()) && collected.length < cardCount) {
                seen.add(item.front.toLowerCase());
                collected.push(item);
              }
            }
          } catch {
            // Preserve partial valid cards cleanly if top-up fails
          }
        }

        const finalCards = collected.slice(0, cardCount);
        const latencyMs = Date.now() - startedAt;
        recordGeminiRequestSuccess({
          service: 'tutor',
          model: candidateModel,
          latencyMs,
          operation: 'flashcards',
          usage: extractGeminiTokenUsage(response),
        });

        return {
          ok: true,
          deckTitle: parsed.deckTitle || (chapterTitle ? `${chapterTitle} Flashcards` : 'AI Study Flashcards'),
          cards: finalCards.map(({ front, back, hint }) => ({ front, back, ...(hint ? { hint } : {}) })),
          model: candidateModel,
          latencyMs,
          createdAt: new Date().toISOString(),
        };
      } catch (err) {
        const classified = classifyGeminiError(err, candidateModel);
        if (!shouldFallbackToNextTutorModel(classified) || i === candidateModels.length - 1) {
          throw err;
        }
      }
    }
    throw new Error('Unable to generate flashcards with Gemini API.');
  } catch (err) {
    if (err instanceof GeminiServiceError) throw err;
    const classified = classifyGeminiError(err, activeModel);
    recordGeminiRequestFailure('tutor', activeModel, classified);
    throw new GeminiServiceError({
      httpStatus: classified.httpStatus,
      errorCode: classified.errorCode,
      message: classified.userMessage,
      billingRequired: classified.billingRequired,
      quotaExceeded: classified.quotaExceeded,
    });
  }
}
