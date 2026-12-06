import type { GeminiCodingRequest, GeminiCodingResponse } from '../src/types/index.ts';
import {
  classifyGeminiError,
  DEFAULT_TUTOR_MODEL,
  getTutorCandidateModels,
  shouldFallbackToNextTutorModel,
} from '../src/utils/geminiAiHelpers.ts';
import { extractGeminiTokenUsage } from '../src/utils/aiCostMonitor.ts';
import {
  createGeminiClient,
  getGeminiAdminConfig,
  isGeminiServiceEnabled,
  recordGeminiRequestFailure,
  recordGeminiRequestSuccess,
  withGeminiRetry,
} from './geminiClient.ts';
import { GeminiServiceError } from './geminiTutorService.ts';

const ALLOWED_LANGUAGES = new Set(['html', 'css', 'javascript', 'python', 'c', 'cpp', 'java', 'sql']);
const ALLOWED_ACTIONS = new Set(['explain', 'debug', 'improve', 'generate', 'convert', 'exercise']);

export async function runGeminiCodingAssistant(
  reqBody: GeminiCodingRequest
): Promise<GeminiCodingResponse> {
  if (!isGeminiServiceEnabled('tutor')) {
    throw new GeminiServiceError({
      httpStatus: 503,
      errorCode: 'SERVICE_DISABLED',
      message: 'AI Coding Assistant has been disabled by the administrator.',
    });
  }

  const language = String(reqBody?.language || 'javascript').toLowerCase();
  const action = String(reqBody?.action || 'explain').toLowerCase();
  if (!ALLOWED_LANGUAGES.has(language) || !ALLOWED_ACTIONS.has(action)) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Unsupported language or coding assistant action.',
    });
  }

  const code = typeof reqBody?.code === 'string' ? reqBody.code.slice(0, 14000) : '';
  const userPrompt = typeof reqBody?.prompt === 'string' ? reqBody.prompt.trim().slice(0, 2000) : '';
  const errorOutput = typeof reqBody?.errorOutput === 'string' ? reqBody.errorOutput.trim().slice(0, 2000) : '';

  if (!code.trim() && !userPrompt) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Provide source code or a coding prompt for the AI Coding Assistant.',
    });
  }

  const config = getGeminiAdminConfig();
  const primaryModel = config.tutorModel || DEFAULT_TUTOR_MODEL;
  const candidateModels = getTutorCandidateModels(primaryModel);
  const startedAt = Date.now();
  let activeModel = primaryModel;

  const targetLang =
    typeof reqBody?.targetLanguage === 'string' && ALLOWED_LANGUAGES.has(reqBody.targetLanguage.toLowerCase())
      ? reqBody.targetLanguage.toLowerCase()
      : 'python';

  const actionInstructions: Record<string, string> = {
    explain: `Explain this ${language.toUpperCase()} code line-by-line clearly for a student, including time complexity and key concepts.`,
    debug: `Find all syntax bugs, logic errors, or edge-case issues in this ${language.toUpperCase()} code, explain why they happen, and provide the corrected code block.`,
    improve: `Suggest cleaner, safer, and more idiomatic improvements for this ${language.toUpperCase()} code and provide the refactored code block.`,
    generate: `Write clean, well-commented ${language.toUpperCase()} sample code satisfying the student prompt.`,
    convert: `Convert the provided ${language.toUpperCase()} code accurately to ${targetLang.toUpperCase()}, explaining any language differences.`,
    exercise: `Create a graded ${language.toUpperCase()} coding practice exercise with problem statement, sample input/output, and starter template.`,
  };

  const fullPrompt = [
    `Action: ${actionInstructions[action]}`,
    userPrompt ? `Student Request: ${userPrompt}` : '',
    errorOutput ? `Observed Error / Output:\n${errorOutput}` : '',
    code.trim() ? `Current ${language.toUpperCase()} Code:\n\`\`\`${language}\n${code}\n\`\`\`` : '',
    'If you include runnable code, wrap the complete updated code inside a single fenced code block.',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const ai = createGeminiClient();
    for (let i = 0; i < candidateModels.length; i += 1) {
      const candidateModel = candidateModels[i];
      activeModel = candidateModel;
      try {
        // IMPORTANT: Never pass temperature, topP, topK, candidateCount, or thinkingBudget to Gemini 4 models.
        const response = await withGeminiRetry(
          () =>
            ai.models.generateContent({
              model: candidateModel,
              contents: fullPrompt,
              config: {
                systemInstruction:
                  'You are NEXORA Coding Mentor. Teach students cleanly across HTML, CSS, JavaScript, Python, C, C++, Java, and SQL. Never invent compiler output.',
              },
            }),
          { model: candidateModel }
        );

        const answer = (response.text || '').trim();
        if (!answer) {
          throw new Error('Empty response received from Gemini Coding Assistant.');
        }

        const codeFence = answer.match(/```[a-zA-Z0-9+#]*\r?\n([\s\S]*?)```/);
        const latencyMs = Date.now() - startedAt;
        recordGeminiRequestSuccess({
          service: 'tutor',
          model: candidateModel,
          latencyMs,
          operation: 'coding',
          usage: extractGeminiTokenUsage(response),
        });

        return {
          ok: true,
          action: action as GeminiCodingResponse['action'],
          language: language as GeminiCodingResponse['language'],
          answer,
          ...(codeFence?.[1] ? { suggestedCode: codeFence[1].trim() } : {}),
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
    throw new Error('Unable to complete coding assistant request.');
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
