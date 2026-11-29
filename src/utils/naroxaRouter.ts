import { solveMathOrScienceQuery, type MathSolverResult } from './mathSolverEngine.ts';

export type NaroxaRouteKind =
  | 'local_math'
  | 'complex_math'
  | 'homework_class'
  | 'image_request'
  | 'coding'
  | 'general_fast';

export interface NaroxaRouteInput {
  query: string;
  hasAttachment?: boolean;
  academicLevel?: string;
  mode?: 'qa' | 'math' | 'code' | 'homework' | 'study_plan';
}

export interface NaroxaRouteDecision {
  route: NaroxaRouteKind;
  useLocalSolver: boolean;
  localResult?: MathSolverResult;
  modelTier: 'local' | 'fast' | 'reasoning';
  reason: string;
}

export function classifyNaroxaQuery(input: NaroxaRouteInput): NaroxaRouteDecision {
  const q = (input.query || '').trim();
  const lower = q.toLowerCase();

  // Multimodal attachments go to Multi-AI Engine (Gemini Primary / OpenAI Vision)
  if (input.hasAttachment) {
    return {
      route: 'homework_class',
      useLocalSolver: false,
      modelTier: 'reasoning',
      reason: 'Multimodal image or document attachment analyzed via Multi-AI Engine',
    };
  }

  // Explicit image generation / editing requests
  if (
    /^\/(?:imagine|draw|image|generate-image)\b/i.test(q) ||
    /\b(generate image|create image|draw a picture|make a wallpaper|render 3d|anime portrait)\b/i.test(lower)
  ) {
    return {
      route: 'image_request',
      useLocalSolver: false,
      modelTier: 'fast',
      reason: 'Image generation intent routed to NEXORA Image Studio',
    };
  }

  // Try deterministic local solver first when query is a direct math/numerical/balancing expression
  if (input.mode !== 'study_plan' && input.mode !== 'code') {
    const solved = solveMathOrScienceQuery(q);
    if (solved.handled && solved.confidence >= 0.95) {
      return {
        route: 'local_math',
        useLocalSolver: true,
        localResult: solved,
        modelTier: 'local',
        reason: `Verified deterministic calculation (${solved.category}) solved locally at sub-millisecond speed`,
      };
    }
  }

  // Complex math / multi-step proofs / JEE Calculus / Physics numericals
  if (
    input.mode === 'math' ||
    /\b(prove|derivation|derive|integrate|integral|differential equation|eigenvalue|probability|permutation|combination|bayes|theorem|trigonometric identity|quadratic|simultaneous|matrix|determinant|stoichiometry)\b/i.test(
      lower
    )
  ) {
    return {
      route: 'complex_math',
      useLocalSolver: false,
      modelTier: 'reasoning',
      reason: 'Multi-step symbolic proof or STEM derivation routed to Multi-AI Engine',
    };
  }

  // Coding assistance
  if (
    input.mode === 'code' ||
    /\b(python|javascript|typescript|java|c\+\+|react|sql|algorithm|debug|function|code|html|css|regex)\b/i.test(
      lower
    )
  ) {
    return {
      route: 'coding',
      useLocalSolver: false,
      modelTier: 'reasoning',
      reason: 'Programming and algorithmic explanation routed to Multi-AI Engine',
    };
  }

  // Class 8-12 / ICSE / JEE homework
  if (
    input.mode === 'homework' ||
    /\b(class\s*(?:8|9|10|11|12)|icse|jee|neet|chapter|syllabus|selina|board exam|homework|worksheet)\b/i.test(
      lower
    )
  ) {
    return {
      route: 'homework_class',
      useLocalSolver: false,
      modelTier: 'fast',
      reason: 'Curriculum homework / exam question routed via Multi-AI Engine',
    };
  }

  return {
    route: 'general_fast',
    useLocalSolver: false,
    modelTier: 'fast',
    reason: 'General Q&A routed via fast Multi-AI stream (Gemini Primary • Hugging Face Fallback)',
  };
}
