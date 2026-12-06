import { ThinkingLevel } from '@google/genai';
import type { GeminiTutorRequest, GeminiTutorResponse } from '../src/types/index.ts';
import {
  buildTutorSystemInstruction,
  classifyGeminiError,
  DEFAULT_TUTOR_MODEL,
  getTutorCandidateModels,
  normalizeExamPrepForClass,
  normalizeTutorAnswerMode,
  normalizeTutorBoard,
  normalizeTutorClassLevel,
  normalizeTutorLanguage,
  normalizeTutorMode,
  shouldFallbackToNextTutorModel,
} from '../src/utils/geminiAiHelpers.ts';
import { extractGeminiTokenUsage } from '../src/utils/aiCostMonitor.ts';
import {
  createGeminiClient,
  getGeminiAdminConfig,
  isGeminiServiceEnabled,
  promoteWorkingTutorModel,
  recordGeminiRequestFailure,
  recordGeminiRequestSuccess,
  withGeminiRetry,
} from './geminiClient.ts';

export class GeminiServiceError extends Error {
  httpStatus: number;
  errorCode: string;
  billingRequired: boolean;
  quotaExceeded: boolean;

  constructor(params: {
    httpStatus: number;
    errorCode: string;
    message: string;
    billingRequired?: boolean;
    quotaExceeded?: boolean;
  }) {
    super(params.message);
    this.name = 'GeminiServiceError';
    this.httpStatus = params.httpStatus;
    this.errorCode = params.errorCode;
    this.billingRequired = Boolean(params.billingRequired);
    this.quotaExceeded = Boolean(params.quotaExceeded);
  }
}

const inFlightTutorRequests = new Map<string, Promise<GeminiTutorResponse>>();

function buildTutorConfigForModel(
  candidateModel: string,
  systemInstruction: string,
  answerMode: 'fast' | 'deep'
): Record<string, unknown> {
  // IMPORTANT: Never pass temperature, topP, topK, candidateCount, or thinkingBudget to Gemini 4 models.
  const cfg: Record<string, unknown> = { systemInstruction };
  if (!candidateModel.startsWith('gemini-4')) {
    cfg.thinkingConfig = {
      thinkingLevel: answerMode === 'fast' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
    };
  }
  return cfg;
}

function buildTutorContents(
  reqBody: GeminiTutorRequest,
  prompt: string,
  normalizedAttachments: NonNullable<GeminiTutorRequest['attachments']>
): Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> {
  const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];

  if (Array.isArray(reqBody?.history)) {
    for (const turn of reqBody.history.slice(-10)) {
      if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
      contents.push({
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: turn.text.trim().slice(0, 3000) }],
      });
    }
  }

  const userParts: Array<Record<string, unknown>> = [];
  for (const attachment of normalizedAttachments) {
    if (!attachment || typeof attachment.mimeType !== 'string') continue;
    const rawB64 = typeof attachment.dataBase64 === 'string' ? attachment.dataBase64.trim() : '';
    const cleanB64 = rawB64.includes(',') ? rawB64.split(',')[1] || '' : rawB64;
    if (cleanB64 && (attachment.mimeType.startsWith('image/') || attachment.mimeType === 'application/pdf')) {
      userParts.push({
        inlineData: {
          mimeType: attachment.mimeType,
          data: cleanB64,
        },
      });
    }
    if (typeof attachment.extractedText === 'string' && attachment.extractedText.trim()) {
      userParts.push({
        text: `[Attached Document Content (${attachment.fileName || 'Document'})]:\n${attachment.extractedText.trim().slice(0, 12000)}`,
      });
    }
  }

  userParts.push({ text: prompt });
  contents.push({ role: 'user', parts: userParts });
  return contents;
}

export async function runGeminiTutorQuery(reqBody: GeminiTutorRequest): Promise<GeminiTutorResponse> {
  if (!isGeminiServiceEnabled('tutor')) {
    throw new GeminiServiceError({
      httpStatus: 503,
      errorCode: 'SERVICE_DISABLED',
      message: 'AI Tutor has been disabled by the administrator in the Admin Control Center.',
    });
  }

  const prompt = typeof reqBody?.prompt === 'string' ? reqBody.prompt.trim() : '';
  if (!prompt || prompt.length > 8000) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Please provide an academic question or prompt (1–8000 characters).',
    });
  }

  const config = getGeminiAdminConfig();
  const primaryModel = config.tutorModel || DEFAULT_TUTOR_MODEL;
  const candidateModels = getTutorCandidateModels(primaryModel);
  const classLevel = normalizeTutorClassLevel(reqBody?.classLevel);
  const board = normalizeTutorBoard(reqBody?.board);
  const examPrep = normalizeExamPrepForClass(classLevel, reqBody?.examPrep);
  const mode = normalizeTutorMode(reqBody?.mode);
  const answerMode = normalizeTutorAnswerMode(reqBody?.answerMode);
  const language = normalizeTutorLanguage(reqBody?.language);
  const subjectId = typeof reqBody?.subjectId === 'string' && reqBody.subjectId.trim() ? reqBody.subjectId.trim() : 'all';

  const normalizedAttachments = [
    ...(Array.isArray(reqBody?.attachments) ? reqBody.attachments : []),
    ...(reqBody?.attachment ? [reqBody.attachment] : []),
  ].slice(0, 5);

  const attachmentHash = normalizedAttachments
    .map((att) => `${att?.fileName || 'file'}:${(att?.dataBase64 || '').slice(0, 24)}:${(att?.extractedText || '').slice(0, 24)}`)
    .join('|');
  const dedupeKey = JSON.stringify([prompt, classLevel, board, examPrep, subjectId, mode, answerMode, language, attachmentHash]);

  const existingInFlight = inFlightTutorRequests.get(dedupeKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const executePromise = (async (): Promise<GeminiTutorResponse> => {
    const systemInstruction = buildTutorSystemInstruction({
      classLevel,
      board,
      examPrep,
      subjectId,
      chapterTitle: typeof reqBody?.chapterTitle === 'string' ? reqBody.chapterTitle : '',
      mode,
      answerMode,
      language,
    });

    const startedAt = Date.now();
    let activeModel = primaryModel;
    try {
      const ai = createGeminiClient(45000);
      const contents = buildTutorContents(reqBody, prompt, normalizedAttachments);

      let lastErr: unknown = null;
      for (let i = 0; i < candidateModels.length; i += 1) {
        const candidateModel = candidateModels[i];
        activeModel = candidateModel;
        try {
          const response = await withGeminiRetry(
            () =>
              ai.models.generateContent({
                model: candidateModel,
                contents: contents as any,
                config: buildTutorConfigForModel(candidateModel, systemInstruction, answerMode) as any,
              }),
            { timeoutMs: 45000, maxAttempts: 2, model: candidateModel }
          );

          const answer = (response.text || '').trim();
          if (!answer) {
            throw new Error('Empty response received from Gemini AI Tutor.');
          }

          const latencyMs = Date.now() - startedAt;
          promoteWorkingTutorModel(candidateModel);
          recordGeminiRequestSuccess({
            service: 'tutor',
            model: candidateModel,
            latencyMs,
            operation: 'tutor',
            usage: extractGeminiTokenUsage(response),
          });

          return {
            ok: true,
            answer,
            model: candidateModel,
            mode,
            answerMode,
            board,
            examPrep,
            classLevel,
            latencyMs,
            createdAt: new Date().toISOString(),
          };
        } catch (err) {
          lastErr = err;
          const classified = classifyGeminiError(err, candidateModel);
          if (!shouldFallbackToNextTutorModel(classified) || i === candidateModels.length - 1) {
            throw err;
          }
        }
      }
      throw lastErr || new Error('Gemini AI Tutor failed to generate a response.');
    } catch (err) {
      const classified = classifyGeminiError(err, activeModel);
      recordGeminiRequestFailure('tutor', activeModel, classified);
      throw new GeminiServiceError({
        httpStatus: classified.httpStatus,
        errorCode: classified.errorCode,
        message: classified.userMessage,
        billingRequired: classified.billingRequired,
        quotaExceeded: classified.quotaExceeded,
      });
    } finally {
      inFlightTutorRequests.delete(dedupeKey);
    }
  })();

  inFlightTutorRequests.set(dedupeKey, executePromise);
  return executePromise;
}

export async function streamGeminiTutorQuery(
  reqBody: GeminiTutorRequest,
  handlers: {
    onMeta?: (meta: {
      model: string;
      answerMode: 'fast' | 'deep';
      mode: string;
      classLevel: string;
      board: string;
      examPrep: string;
    }) => void;
    onChunk: (delta: string) => void;
    signal?: AbortSignal;
  }
): Promise<GeminiTutorResponse> {
  if (!isGeminiServiceEnabled('tutor')) {
    throw new GeminiServiceError({
      httpStatus: 503,
      errorCode: 'SERVICE_DISABLED',
      message: 'AI Tutor has been disabled by the administrator in the Admin Control Center.',
    });
  }

  const prompt = typeof reqBody?.prompt === 'string' ? reqBody.prompt.trim() : '';
  if (!prompt || prompt.length > 8000) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Please provide an academic question or prompt (1–8000 characters).',
    });
  }

  const config = getGeminiAdminConfig();
  const primaryModel = config.tutorModel || DEFAULT_TUTOR_MODEL;
  const candidateModels = getTutorCandidateModels(primaryModel);
  const classLevel = normalizeTutorClassLevel(reqBody?.classLevel);
  const board = normalizeTutorBoard(reqBody?.board);
  const examPrep = normalizeExamPrepForClass(classLevel, reqBody?.examPrep);
  const mode = normalizeTutorMode(reqBody?.mode);
  const answerMode = normalizeTutorAnswerMode(reqBody?.answerMode);
  const language = normalizeTutorLanguage(reqBody?.language);
  const subjectId = typeof reqBody?.subjectId === 'string' && reqBody.subjectId.trim() ? reqBody.subjectId.trim() : 'all';

  const normalizedAttachments = [
    ...(Array.isArray(reqBody?.attachments) ? reqBody.attachments : []),
    ...(reqBody?.attachment ? [reqBody.attachment] : []),
  ].slice(0, 5);

  const systemInstruction = buildTutorSystemInstruction({
    classLevel,
    board,
    examPrep,
    subjectId,
    chapterTitle: typeof reqBody?.chapterTitle === 'string' ? reqBody.chapterTitle : '',
    mode,
    answerMode,
    language,
  });

  const startedAt = Date.now();
  let activeModel = primaryModel;
  try {
    const ai = createGeminiClient(48000);
    const contents = buildTutorContents(reqBody, prompt, normalizedAttachments);
    let lastErr: unknown = null;

    for (let i = 0; i < candidateModels.length; i += 1) {
      const candidateModel = candidateModels[i];
      activeModel = candidateModel;
      let streamedAnyText = false;
      let fullAnswer = '';
      let latestUsage: any = undefined;

      try {
        handlers.onMeta?.({
          model: candidateModel,
          answerMode,
          mode,
          classLevel,
          board,
          examPrep,
        });

        const stream = await ai.models.generateContentStream({
          model: candidateModel,
          contents: contents as any,
          config: buildTutorConfigForModel(candidateModel, systemInstruction, answerMode) as any,
        });

        for await (const chunk of stream) {
          if (handlers.signal?.aborted) {
            break;
          }
          if (chunk?.usageMetadata) {
            latestUsage = chunk.usageMetadata;
          }
          const delta = typeof chunk?.text === 'string' ? chunk.text : '';
          if (delta) {
            streamedAnyText = true;
            fullAnswer += delta;
            handlers.onChunk(delta);
          }
        }

        const finalAnswer = fullAnswer.trim();
        if (!finalAnswer && !handlers.signal?.aborted) {
          throw new Error('Empty response received from Gemini AI Tutor stream.');
        }

        const latencyMs = Date.now() - startedAt;
        promoteWorkingTutorModel(candidateModel);
        recordGeminiRequestSuccess({
          service: 'tutor',
          model: candidateModel,
          latencyMs,
          operation: 'tutor',
          usage: extractGeminiTokenUsage({ usageMetadata: latestUsage }),
        });

        return {
          ok: true,
          answer: finalAnswer,
          model: candidateModel,
          mode,
          answerMode,
          board,
          examPrep,
          classLevel,
          latencyMs,
          createdAt: new Date().toISOString(),
        };
      } catch (err) {
        lastErr = err;
        const classified = classifyGeminiError(err, candidateModel);
        if (
          streamedAnyText ||
          !shouldFallbackToNextTutorModel(classified) ||
          i === candidateModels.length - 1
        ) {
          throw err;
        }
      }
    }

    throw lastErr || new Error('Gemini AI Tutor stream failed.');
  } catch (err) {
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

export async function testGeminiTutorConnection(): Promise<{
  ok: boolean;
  service: 'tutor';
  model: string;
  latencyMs: number;
  message: string;
  errorCode?: string;
  billingRequired?: boolean;
}> {
  const startedAt = Date.now();
  const config = getGeminiAdminConfig();
  const primaryModel = config.tutorModel || DEFAULT_TUTOR_MODEL;
  const candidateModels = getTutorCandidateModels(primaryModel);
  let activeModel = primaryModel;
  let lastErr: unknown = null;

  try {
    const ai = createGeminiClient(15000);
    for (let i = 0; i < candidateModels.length; i += 1) {
      const candidateModel = candidateModels[i];
      activeModel = candidateModel;
      try {
        const response = await ai.models.generateContent({
          model: candidateModel,
          contents: 'Reply with OK and nothing else.',
        });
        const text = (response.text || '').trim();
        const latencyMs = Date.now() - startedAt;
        promoteWorkingTutorModel(candidateModel);
        recordGeminiRequestSuccess({
          service: 'tutor',
          model: candidateModel,
          latencyMs,
          operation: 'health_probe',
          usage: extractGeminiTokenUsage(response),
          isHealthProbe: true,
        });
        return {
          ok: Boolean(text),
          service: 'tutor',
          model: candidateModel,
          latencyMs,
          message: `Connected to ${candidateModel} (${latencyMs}ms).`,
        };
      } catch (err) {
        lastErr = err;
        const classified = classifyGeminiError(err, candidateModel);
        if (!shouldFallbackToNextTutorModel(classified) || i === candidateModels.length - 1) {
          throw err;
        }
      }
    }
    throw lastErr || new Error('Unable to connect to Gemini AI Tutor.');
  } catch (err) {
    const classified = classifyGeminiError(err, activeModel);
    recordGeminiRequestFailure('tutor', activeModel, classified);
    return {
      ok: false,
      service: 'tutor',
      model: activeModel,
      latencyMs: Date.now() - startedAt,
      message: classified.userMessage,
      errorCode: classified.errorCode,
      billingRequired: classified.billingRequired,
    };
  }
}
