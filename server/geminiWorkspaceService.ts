import { ThinkingLevel, Type } from '@google/genai';
import type {
  GeminiWorkspaceRequest,
  GeminiWorkspaceResponse,
  GeminiWorkspaceToolId,
  WorkspaceQuestionItem,
} from '../src/types/index.ts';
import {
  classifyGeminiError,
  DEFAULT_TUTOR_MODEL,
  getTutorCandidateModels,
  normalizeTutorBoard,
  normalizeTutorClassLevel,
  shouldFallbackToNextTutorModel,
} from '../src/utils/geminiAiHelpers.ts';
import { extractGeminiTokenUsage } from '../src/utils/aiCostMonitor.ts';
import {
  extractJsonFromModelText,
  mindMapToMarkdown,
  normalizeMindMapTree,
  normalizePdfDocumentData,
  normalizeTimetableDays,
  normalizeWorkspaceQuestionCount,
  normalizeWorkspaceQuestions,
  pdfDocumentToMarkdown,
  questionsToMarkdownAndKey,
  timetableToMarkdown,
} from '../src/utils/workspaceHelpers.ts';
import {
  createGeminiClient,
  getGeminiAdminConfig,
  isGeminiServiceEnabled,
  promoteWorkingTutorModel,
  recordGeminiRequestFailure,
  recordGeminiRequestSuccess,
  withGeminiRetry,
} from './geminiClient.ts';
import { GeminiServiceError } from './geminiTutorService.ts';

const VALID_WORKSPACE_TOOLS = new Set<GeminiWorkspaceToolId>([
  'notes_generator',
  'summarizer',
  'doubt_solver',
  'formula_explainer',
  'mind_map',
  'revision_planner',
  'question_generator',
  'answer_evaluator',
  'homework_assistant',
  'concept_explainer',
  'timetable',
  'pdf_creator',
]);

function buildModelConfig(model: string, extra?: Record<string, unknown>): Record<string, unknown> {
  const cfg: Record<string, unknown> = { ...(extra || {}) };
  if (!model.startsWith('gemini-4')) {
    cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
  }
  return cfg;
}

function buildAttachmentParts(reqBody: GeminiWorkspaceRequest): Array<Record<string, unknown>> {
  const parts: Array<Record<string, unknown>> = [];
  const att = reqBody?.attachment;
  if (att && typeof att.mimeType === 'string') {
    const rawB64 = typeof att.dataBase64 === 'string' ? att.dataBase64.trim() : '';
    const cleanB64 = rawB64.includes(',') ? rawB64.split(',')[1] || '' : rawB64;
    if (cleanB64 && (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf')) {
      parts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: cleanB64,
        },
      });
    }
    if (typeof att.extractedText === 'string' && att.extractedText.trim()) {
      parts.push({
        text: `[Uploaded Study Document (${att.fileName || 'Document'})]:\n${att.extractedText.trim().slice(0, 14000)}`,
      });
    }
  }
  return parts;
}

export async function runGeminiWorkspaceTool(
  reqBody: GeminiWorkspaceRequest
): Promise<GeminiWorkspaceResponse> {
  if (!isGeminiServiceEnabled('tutor')) {
    throw new GeminiServiceError({
      httpStatus: 503,
      errorCode: 'SERVICE_DISABLED',
      message: 'AI Study Workspace has been disabled by the administrator.',
    });
  }

  const toolId = reqBody?.toolId;
  if (!toolId || !VALID_WORKSPACE_TOOLS.has(toolId)) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Unsupported AI Workspace tool selected.',
    });
  }

  const subjectId = typeof reqBody.subjectId === 'string' && reqBody.subjectId.trim() ? reqBody.subjectId.trim() : 'science';
  const chapterTitle = typeof reqBody.chapterTitle === 'string' ? reqBody.chapterTitle.trim().slice(0, 200) : '';
  const classLevel = normalizeTutorClassLevel(reqBody.classLevel);
  const board = normalizeTutorBoard(reqBody.board);
  const difficulty = typeof reqBody.difficulty === 'string' ? reqBody.difficulty.trim().slice(0, 40) : 'Intermediate';
  const customPrompt = typeof reqBody.prompt === 'string' ? reqBody.prompt.trim().slice(0, 6000) : '';
  const sourceText = typeof reqBody.sourceText === 'string' ? reqBody.sourceText.trim().slice(0, 14000) : '';
  const topicLabel = chapterTitle || customPrompt.slice(0, 80) || subjectId;

  if (!customPrompt && !chapterTitle && !sourceText && !reqBody.attachment) {
    throw new GeminiServiceError({
      httpStatus: 400,
      errorCode: 'INVALID_INPUT',
      message: 'Please provide a topic, chapter, study text, or upload a file.',
    });
  }

  const config = getGeminiAdminConfig();
  const primaryModel = config.tutorModel || DEFAULT_TUTOR_MODEL;
  const candidateModels = getTutorCandidateModels(primaryModel);
  const attachmentParts = buildAttachmentParts(reqBody);
  const startedAt = Date.now();
  let activeModel = primaryModel;

  try {
    const ai = createGeminiClient(45000);

    for (let i = 0; i < candidateModels.length; i += 1) {
      const candidateModel = candidateModels[i];
      activeModel = candidateModel;
      try {
        // 1. MIND MAP (Structured Tree JSON)
        if (toolId === 'mind_map') {
          const prompt = [
            `Build a comprehensive, non-redundant hierarchical Mind Map for Class ${classLevel} (${board}) — Subject: ${subjectId}, Topic: "${topicLabel}", Difficulty: ${difficulty}.`,
            customPrompt ? `Student focus: ${customPrompt}` : '',
            sourceText ? `Source Material:\n${sourceText}` : '',
            'Return strict JSON with structure: { "label": "<Central Topic>", "summary": "<1 concise sentence>", "children": [ { "label": "<Main Branch>", "summary": "<short phrase>", "children": [ { "label": "<Subtopic>", "summary": "<formula or fact>" } ] } ] }.',
            'Provide 4 to 6 distinct Main Branches, each having 2 to 4 clear Subtopics with concise labels (under 5 words per label).',
          ]
            .filter(Boolean)
            .join('\n\n');

          const resp = await withGeminiRetry(
            () =>
              ai.models.generateContent({
                model: candidateModel,
                contents: [{ role: 'user', parts: [...attachmentParts, { text: prompt }] }] as any,
                config: buildModelConfig(candidateModel, {
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      summary: { type: Type.STRING },
                      children: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            label: { type: Type.STRING },
                            summary: { type: Type.STRING },
                            children: {
                              type: Type.ARRAY,
                              items: {
                                type: Type.OBJECT,
                                properties: {
                                  label: { type: Type.STRING },
                                  summary: { type: Type.STRING },
                                },
                                required: ['label'],
                              },
                            },
                          },
                          required: ['label', 'children'],
                        },
                      },
                    },
                    required: ['label', 'children'],
                  },
                }) as any,
              }),
            { timeoutMs: 35000, model: candidateModel }
          );

          const rawJson = extractJsonFromModelText(resp.text || '');
          const mindMap = normalizeMindMapTree(rawJson, topicLabel);
          if (!mindMap.children || mindMap.children.length === 0) {
            throw new Error('Generated Mind Map did not contain branch nodes.');
          }
          const markdown = mindMapToMarkdown(mindMap);
          const latencyMs = Date.now() - startedAt;
          promoteWorkingTutorModel(candidateModel);
          recordGeminiRequestSuccess({
            service: 'tutor',
            model: candidateModel,
            latencyMs,
            operation: 'workspace_mind_map',
            usage: extractGeminiTokenUsage(resp),
          });
          return {
            ok: true,
            toolId,
            title: `${mindMap.label} — Mind Map`,
            markdown,
            mindMap,
            model: candidateModel,
            latencyMs,
            createdAt: new Date().toISOString(),
          };
        }

        // 2. QUESTION GENERATOR (Strict Requested Count 5/10/15/20 + Separate Answer Key)
        if (toolId === 'question_generator') {
          const requestedCount = normalizeWorkspaceQuestionCount(reqBody.questionCount);
          const requestedTypes =
            Array.isArray(reqBody.questionTypes) && reqBody.questionTypes.length > 0
              ? reqBody.questionTypes.join(', ')
              : 'mcq, short, numerical';

          const qSchema = {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    answer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['type', 'question', 'answer'],
                },
              },
            },
            required: ['title', 'questions'],
          };

          const buildQuestionPrompt = (countNeeded: number, excludeQuestions: string[]) =>
            [
              `Generate EXACTLY ${countNeeded} distinct ${difficulty}-level academic practice questions for Class ${classLevel} (${board}) — Subject: ${subjectId}, Chapter/Topic: "${topicLabel}".`,
              `Allowed question types: ${requestedTypes}. (For "mcq" type include 4 options ["A) ...", "B) ...", "C) ...", "D) ..."]; for other types omit options).`,
              customPrompt ? `Extra focus: ${customPrompt}` : '',
              sourceText ? `Reference Notes:\n${sourceText.slice(0, 8000)}` : '',
              excludeQuestions.length
                ? `Do NOT repeat these existing questions:\n- ${excludeQuestions.join('\n- ')}`
                : '',
              `CRITICAL: The "questions" array MUST contain EXACTLY ${countNeeded} items.`,
            ]
              .filter(Boolean)
              .join('\n\n');

          const firstResp = await withGeminiRetry(
            () =>
              ai.models.generateContent({
                model: candidateModel,
                contents: [{ role: 'user', parts: [...attachmentParts, { text: buildQuestionPrompt(requestedCount, []) }] }] as any,
                config: buildModelConfig(candidateModel, {
                  responseMimeType: 'application/json',
                  responseSchema: qSchema,
                }) as any,
              }),
            { timeoutMs: 40000, model: candidateModel }
          );

          const firstParsed = extractJsonFromModelText(firstResp.text || '');
          let collected: WorkspaceQuestionItem[] = normalizeWorkspaceQuestions(
            firstParsed?.questions || (Array.isArray(firstParsed) ? firstParsed : [])
          );

          // Automatic top-up if Gemini returned fewer questions than requested
          if (collected.length < requestedCount) {
            const needed = requestedCount - collected.length;
            try {
              const topUpResp = await withGeminiRetry(
                () =>
                  ai.models.generateContent({
                    model: candidateModel,
                    contents: buildQuestionPrompt(
                      needed,
                      collected.map((q) => q.question.slice(0, 100))
                    ),
                    config: buildModelConfig(candidateModel, {
                      responseMimeType: 'application/json',
                      responseSchema: qSchema,
                    }) as any,
                  }),
                { timeoutMs: 30000, maxAttempts: 1, model: candidateModel }
              );
              const topParsed = extractJsonFromModelText(topUpResp.text || '');
              const extra = normalizeWorkspaceQuestions(topParsed?.questions || []);
              collected = normalizeWorkspaceQuestions([...collected, ...extra]);
            } catch {
              // Keep collected valid items cleanly
            }
          }

          const finalQuestions = collected.slice(0, requestedCount).map((q, idx) => ({
            ...q,
            number: idx + 1,
          }));

          if (finalQuestions.length === 0) {
            throw new Error('Could not generate structured practice questions.');
          }

          const title =
            (typeof firstParsed?.title === 'string' && firstParsed.title.trim()) ||
            `${topicLabel} Practice Question Set (${finalQuestions.length} Questions)`;
          const { markdown, answerKey } = questionsToMarkdownAndKey(title, finalQuestions);
          const latencyMs = Date.now() - startedAt;
          promoteWorkingTutorModel(candidateModel);
          recordGeminiRequestSuccess({
            service: 'tutor',
            model: candidateModel,
            latencyMs,
            operation: 'workspace_questions',
            usage: extractGeminiTokenUsage(firstResp),
          });
          return {
            ok: true,
            toolId,
            title,
            markdown,
            questions: finalQuestions,
            answerKey,
            model: candidateModel,
            latencyMs,
            createdAt: new Date().toISOString(),
          };
        }

        // 3. TIMETABLE GENERATOR (Structured Daily Schedule)
        if (toolId === 'timetable') {
          const prompt = [
            `Build a practical study timetable for Class ${classLevel} (${board}) focusing on "${topicLabel}" (${subjectId}, Target: ${difficulty}).`,
            customPrompt ? `Student availability & preferences: ${customPrompt}` : 'Create an optimized daily study schedule with focused study blocks, short breaks, active revision, and practice drills.',
            'Return strict JSON: { "title": "...", "days": [ { "day": "Day 1 (or Morning/Evening Block)", "goal": "...", "slots": [ { "time": "04:00 PM - 04:45 PM", "activity": "...", "focus": "...", "blockType": "study|break|revision|practice" } ] } ] }.',
          ].join('\n\n');

          const resp = await withGeminiRetry(
            () =>
              ai.models.generateContent({
                model: candidateModel,
                contents: prompt,
                config: buildModelConfig(candidateModel, {
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      days: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            day: { type: Type.STRING },
                            goal: { type: Type.STRING },
                            slots: {
                              type: Type.ARRAY,
                              items: {
                                type: Type.OBJECT,
                                properties: {
                                  time: { type: Type.STRING },
                                  activity: { type: Type.STRING },
                                  focus: { type: Type.STRING },
                                  blockType: { type: Type.STRING },
                                },
                                required: ['time', 'activity', 'focus', 'blockType'],
                              },
                            },
                          },
                          required: ['day', 'goal', 'slots'],
                        },
                      },
                    },
                    required: ['title', 'days'],
                  },
                }) as any,
              }),
            { timeoutMs: 30000, model: candidateModel }
          );

          const parsed = extractJsonFromModelText(resp.text || '');
          const days = normalizeTimetableDays(parsed);
          const title = (typeof parsed?.title === 'string' && parsed.title.trim()) || `Study Timetable — ${topicLabel}`;
          const markdown = timetableToMarkdown(title, days);
          const latencyMs = Date.now() - startedAt;
          promoteWorkingTutorModel(candidateModel);
          recordGeminiRequestSuccess({
            service: 'tutor',
            model: candidateModel,
            latencyMs,
            operation: 'workspace_timetable',
            usage: extractGeminiTokenUsage(resp),
          });
          return {
            ok: true,
            toolId,
            title,
            markdown,
            timetable: days,
            model: candidateModel,
            latencyMs,
            createdAt: new Date().toISOString(),
          };
        }

        // 4. AI PDF CREATOR (Structured Document + Comparison Table)
        if (toolId === 'pdf_creator') {
          const prompt = [
            `Create a publication-grade educational PDF study document on "${topicLabel}" for Class ${classLevel} (${board}), Subject: ${subjectId}, Target: ${difficulty}.`,
            customPrompt ? `Student instructions: ${customPrompt}` : '',
            sourceText ? `Include material from:\n${sourceText.slice(0, 10000)}` : '',
            'Return strict JSON with { "title", "subtitle", "sections": [ { "heading", "paragraphs": [...], "bullets": [...], "table": { "headers": [...], "rows": [[...]] } } ] }.',
            'Include at least 4 rich sections (Concept Overview, Core Mechanisms/Laws, Key Formulas or Comparison Table with "table", and Solved Exam Example + Practice Summary).',
          ]
            .filter(Boolean)
            .join('\n\n');

          const resp = await withGeminiRetry(
            () =>
              ai.models.generateContent({
                model: candidateModel,
                contents: [{ role: 'user', parts: [...attachmentParts, { text: prompt }] }] as any,
                config: buildModelConfig(candidateModel, {
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      subtitle: { type: Type.STRING },
                      sections: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            heading: { type: Type.STRING },
                            paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
                            bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                            table: {
                              type: Type.OBJECT,
                              properties: {
                                headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                                rows: {
                                  type: Type.ARRAY,
                                  items: { type: Type.ARRAY, items: { type: Type.STRING } },
                                },
                              },
                            },
                          },
                          required: ['heading'],
                        },
                      },
                    },
                    required: ['title', 'subtitle', 'sections'],
                  },
                }) as any,
              }),
            { timeoutMs: 35000, model: candidateModel }
          );

          const parsed = extractJsonFromModelText(resp.text || '');
          const pdfDocument = normalizePdfDocumentData(parsed, topicLabel);
          const markdown = pdfDocumentToMarkdown(pdfDocument);
          const latencyMs = Date.now() - startedAt;
          promoteWorkingTutorModel(candidateModel);
          recordGeminiRequestSuccess({
            service: 'tutor',
            model: candidateModel,
            latencyMs,
            operation: 'workspace_pdf_creator',
            usage: extractGeminiTokenUsage(resp),
          });
          return {
            ok: true,
            toolId,
            title: pdfDocument.title,
            markdown,
            pdfDocument,
            model: candidateModel,
            latencyMs,
            createdAt: new Date().toISOString(),
          };
        }

        // 5. ALL OTHER TEXT / MULTIMODAL WORKSPACE TOOLS
        const summaryLength =
          reqBody.summaryLength === 'short' || reqBody.summaryLength === 'detailed'
            ? reqBody.summaryLength
            : 'medium';
        const explainerLevel =
          reqBody.explainerLevel === 'beginner' || reqBody.explainerLevel === 'advanced'
            ? reqBody.explainerLevel
            : 'intermediate';

        const toolDirectives: Record<string, string> = {
          notes_generator:
            'Generate structured study notes with clear Markdown headings, key definitions, laws/formulas in LaTeX/monospace, solved numerical or concept example, and common exam mistakes to avoid.',
          summarizer:
            summaryLength === 'short'
              ? 'Generate a crisp SHORT summary (5–7 high-yield bullet points + 3 key definitions/formulas).'
              : summaryLength === 'detailed'
              ? 'Generate a comprehensive DETAILED summary covering every major section, key definitions, formulas, diagrams/mechanisms explained in text, and exam takeaways.'
              : 'Generate a balanced MEDIUM summary with Executive Overview, Key Concepts, Essential Definitions & Formulas, and Quick Revision Bullets.',
          doubt_solver:
            'Act as an expert academic tutor. Carefully inspect any uploaded image or question text, state the Given Data / Concept, show Formula Used, solve step-by-step clearly, verify units, and highlight the Final Answer.',
          formula_explainer:
            'Break down the formula completely: Statement, Every Symbol & SI Unit, Dimensional Analysis, Conditions/Limits, Real-World Intuition, and 2 solved numerical examples.',
          concept_explainer: `Explain this topic clearly at a **${explainerLevel.toUpperCase()}** comprehension level: start with an everyday intuition/analogy, explain the underlying principle rigorously, give 1 concrete example, and end with 2 self-check takeaways.`,
          revision_planner:
            'Design a realistic multi-day Revision Plan balancing theory consolidation, active recall, mistake review, and timed question drills.',
          answer_evaluator:
            'Grade the student answer out of 10 using ICSE / competitive exam marking rubrics. Provide: Score (/10), Strengths, Missing Keywords/Steps, Corrected Model Answer, and Actionable Improvement Tips.',
          homework_assistant:
            'Guide the student step-by-step through the homework problem: first explain the intuition & hint, then walk through each mathematical/logical step clearly so the student learns how to solve similar problems.',
        };

        const instruction = toolDirectives[toolId] || toolDirectives.notes_generator;
        const combinedPrompt = [
          `Academic Context: Class ${classLevel} (${board}), Subject: ${subjectId}, Chapter/Topic: "${topicLabel}", Target Level: ${difficulty}.`,
          `Task: ${instruction}`,
          customPrompt ? `Student Request / Input:\n${customPrompt}` : '',
          sourceText ? `Uploaded / Provided Notes Content:\n${sourceText}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const resp = await withGeminiRetry(
          () =>
            ai.models.generateContent({
              model: candidateModel,
              contents: [{ role: 'user', parts: [...attachmentParts, { text: combinedPrompt }] }] as any,
              config: buildModelConfig(candidateModel) as any,
            }),
          { timeoutMs: 40000, model: candidateModel }
        );

        const markdown = (resp.text || '').trim();
        if (!markdown) {
          throw new Error('Empty response received from Gemini AI Workspace.');
        }

        const latencyMs = Date.now() - startedAt;
        promoteWorkingTutorModel(candidateModel);
        recordGeminiRequestSuccess({
          service: 'tutor',
          model: candidateModel,
          latencyMs,
          operation: `workspace_${toolId}`,
          usage: extractGeminiTokenUsage(resp),
        });

        return {
          ok: true,
          toolId,
          title: `${topicLabel}`,
          markdown,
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

    throw new Error('AI Workspace failed to generate response.');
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
