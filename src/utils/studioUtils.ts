import {
  AiStudioDiagramType,
  AiStudioLanguage,
  AiStudioLength,
  AiStudioQuality,
  AiStudioScene,
  AiStudioVideoRecord,
  AiStudioVoice,
} from '../types';

export const STUDIO_LANGUAGE_OPTIONS: Array<{ id: AiStudioLanguage; label: string }> = [
  { id: 'en', label: 'English (Global STEM)' },
  { id: 'hi', label: 'Hindi (हिंदी)' },
  { id: 'hinglish', label: 'Hinglish (Hindi + English Mix)' },
];

export const STUDIO_QUALITY_PRESETS: Record<
  AiStudioQuality,
  { width: number; height: number; bitrate: number; label: string }
> = {
  '480p': { width: 360, height: 640, bitrate: 1_100_000, label: '480p Fast Export' },
  '720p': { width: 540, height: 960, bitrate: 1_900_000, label: '720p HD (Recommended)' },
  '1080p': { width: 720, height: 1280, bitrate: 3_200_000, label: '1080p Full HD' },
};

export function resolveStudioCanvasDimensions(
  quality: AiStudioQuality = '720p',
  aspectRatio: '16:9' | '9:16' = '9:16'
): { width: number; height: number; bitrate: number; label: string } {
  const preset = STUDIO_QUALITY_PRESETS[quality] || STUDIO_QUALITY_PRESETS['720p'];
  if (aspectRatio === '16:9') {
    return {
      width: preset.height,
      height: preset.width,
      bitrate: preset.bitrate,
      label: preset.label,
    };
  }
  return preset;
}

export const STUDIO_LENGTH_PRESETS: Record<
  AiStudioLength,
  { label: string; sceneCount: number; targetSeconds: number; description: string }
> = {
  short: {
    label: 'Short (~25s)',
    sceneCount: 3,
    targetSeconds: 24,
    description: 'Quick 3-scene visual hook & core principle',
  },
  standard: {
    label: 'Standard (~45s)',
    sceneCount: 4,
    targetSeconds: 44,
    description: 'Balanced 4-scene explanation with formula & example',
  },
  detailed: {
    label: 'Detailed (~65s)',
    sceneCount: 5,
    targetSeconds: 65,
    description: 'Deep 5-scene walkthrough with derivation & takeaway',
  },
};

export const STUDIO_VOICES: Array<{ id: AiStudioVoice; label: string; tone: string }> = [
  { id: 'Kore', label: 'Kore', tone: 'Clear, warm academic narrator' },
  { id: 'Puck', label: 'Puck', tone: 'Upbeat, energetic explainer' },
  { id: 'Charon', label: 'Charon', tone: 'Calm, authoritative physics tutor' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Bold, dramatic storyteller' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'Smooth, conversational guide' },
];

export const STUDIO_TOPIC_PRESETS: string[] = [
  'Why does a rocket fly in a particular direction?',
  "Newton's Third Law of Motion & Conservation of Momentum",
  'Photosynthesis Light & Dark Reactions Explained',
  'Pythagoras Theorem Visual Geometric Proof',
  "Ohm's Law & How Current Flows in a Circuit",
];

const VALID_DIAGRAMS = new Set<AiStudioDiagramType>([
  'rocket_thrust',
  'force_vectors',
  'wave_optics',
  'circuit_flow',
  'molecular_cycle',
  'geometry_proof',
  'timeline_concept',
]);

const VALID_PALETTES = new Set<AiStudioScene['palette']>([
  'indigo',
  'emerald',
  'amber',
  'rose',
  'cyan',
]);

export function sanitizeGeneratedSvg(svgRaw: string): string {
  if (typeof svgRaw !== 'string') return '';
  let cleaned = svgRaw.trim();
  // Remove markdown code fences if present
  cleaned = cleaned
    .replace(/^```(?:svg|xml|html)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const startIdx = cleaned.search(/<svg\b/i);
  const endIdx = cleaned.lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return '';
  }
  cleaned = cleaned.slice(startIdx, endIdx + 6);

  // Strip dangerous script/foreignObject/event-handler attributes & javascript: URIs
  cleaned = cleaned
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');

  // Ensure a clean viewBox exists for crisp responsive rendering & PNG export
  if (!/viewBox\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b/i, '<svg viewBox="0 0 800 500"');
  }
  return cleaned;
}

export function wrapSubtitleLines(text: string, maxCharsPerLine: number = 34): string[] {
  const normalized = (text || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  if (lines.length <= 3) return lines;
  return [lines[0], lines[1], `${lines.slice(2).join(' ').slice(0, maxCharsPerLine - 1)}…`];
}

export function computeTotalSceneDuration(scenes: AiStudioScene[]): number {
  return Math.round(
    scenes.reduce((sum, s) => sum + Math.max(4, Math.min(20, Number(s.durationSec) || 8)), 0)
  );
}

export function inferDiagramTypeFromText(text: string): AiStudioDiagramType {
  const lower = text.toLowerCase();
  if (/rocket|thrust|exhaust|propulsion|jet|launch/.test(lower)) return 'rocket_thrust';
  if (/force|newton|momentum|velocity|gravity|motion|friction/.test(lower)) return 'force_vectors';
  if (/wave|light|refraction|lens|sound|optics|frequency|prism/.test(lower)) return 'wave_optics';
  if (/circuit|ohm|current|voltage|resistor|battery|electric/.test(lower)) return 'circuit_flow';
  if (/atom|molecule|cell|photosynthesis|reaction|carbon|oxygen|biology|chemistry/.test(lower))
    return 'molecular_cycle';
  if (/triangle|pythagoras|circle|angle|geometry|theorem|area|proof/.test(lower))
    return 'geometry_proof';
  return 'timeline_concept';
}

export function normalizeStudioScenes(
  rawScenes: any[],
  topic: string,
  language: AiStudioLanguage = 'en'
): AiStudioScene[] {
  if (!Array.isArray(rawScenes) || rawScenes.length === 0) {
    const inferred = inferDiagramTypeFromText(topic);
    return [
      {
        sceneNumber: 1,
        heading:
          language === 'hi'
            ? 'मुख्य अवधारणा'
            : language === 'hinglish'
            ? 'Core Concept (Hinglish)'
            : 'Core Concept',
        narration:
          language === 'hi'
            ? `${topic} को सरल वैज्ञानिक सिद्धांत और दृश्य आरेख के माध्यम से समझते हैं।`
            : language === 'hinglish'
            ? `Chaliye ${topic} ko simple scientific rules aur visual diagram ke saath step-by-step samajhte hain.`
            : `Let us understand ${topic} step by step using clear visual mechanics.`,
        subtitle: topic.slice(0, 90),
        durationSec: 8,
        diagramType: inferred,
        palette: 'indigo',
        primaryLabel: topic.slice(0, 32),
        callouts: ['Key Principle', 'Visual Intuition'],
      },
    ];
  }

  return rawScenes.map((raw, index) => {
    const heading =
      typeof raw?.heading === 'string' && raw.heading.trim()
        ? raw.heading.trim().slice(0, 70)
        : `Scene ${index + 1}`;
    const narration =
      typeof raw?.narration === 'string' && raw.narration.trim()
        ? raw.narration.trim()
        : heading;
    const subtitle =
      typeof raw?.subtitle === 'string' && raw.subtitle.trim()
        ? raw.subtitle.trim().slice(0, 120)
        : narration.slice(0, 100);
    const diagramType: AiStudioDiagramType = VALID_DIAGRAMS.has(raw?.diagramType)
      ? raw.diagramType
      : inferDiagramTypeFromText(`${topic} ${heading} ${narration}`);
    const palette: AiStudioScene['palette'] = VALID_PALETTES.has(raw?.palette)
      ? raw.palette
      : (['indigo', 'cyan', 'emerald', 'amber', 'rose'] as const)[index % 5];
    const callouts = Array.isArray(raw?.callouts)
      ? raw.callouts
          .filter((c: unknown) => typeof c === 'string' && c.trim().length > 0)
          .map((c: string) => c.trim().slice(0, 42))
          .slice(0, 3)
      : [];

    const formula =
      typeof raw?.formula === 'string' && raw.formula.trim()
        ? raw.formula.trim().slice(0, 60)
        : '';

    const scene: AiStudioScene = {
      sceneNumber: index + 1,
      heading,
      narration,
      subtitle,
      durationSec: Math.max(5, Math.min(18, Number(raw?.durationSec) || 8)),
      diagramType,
      palette,
      primaryLabel:
        typeof raw?.primaryLabel === 'string' && raw.primaryLabel.trim()
          ? raw.primaryLabel.trim().slice(0, 40)
          : heading.slice(0, 40),
      callouts: callouts.length > 0 ? callouts : [heading.slice(0, 30)],
    };
    if (formula) {
      scene.formula = formula;
    }
    return scene;
  });
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export function sanitizeStudioVideoForFirestore(
  uid: string,
  record: AiStudioVideoRecord
): AiStudioVideoRecord {
  const safeLanguage: AiStudioLanguage =
    record.language === 'hi' || record.language === 'hinglish' ? record.language : 'en';
  const safeLength: AiStudioLength =
    record.length === 'short' || record.length === 'detailed' ? record.length : 'standard';
  const safeVoice: AiStudioVoice = (
    ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const
  ).includes(record.voice)
    ? record.voice
    : 'Kore';
  const safeTopic = (record.topic || 'STEM Concept').trim().slice(0, 600) || 'STEM Concept';
  const safeTitle = (record.title || safeTopic).trim().slice(0, 160) || safeTopic.slice(0, 160);
  const safeSummary = (record.summary || '').trim().slice(0, 1000);
  const normalizedScenes = normalizeStudioScenes(
    Array.isArray(record.scenes) ? record.scenes.slice(0, 8) : [],
    safeTopic,
    safeLanguage
  ).slice(0, 8);
  const numericDuration = Number(record.durationSec);
  const safeDurationSec =
    Number.isFinite(numericDuration) && numericDuration > 0
      ? Math.min(600, Math.round(numericDuration))
      : computeTotalSceneDuration(normalizedScenes);

  const sanitized: AiStudioVideoRecord = {
    id: (record.id || `vid_${Date.now()}`).slice(0, 128),
    userId: uid,
    topic: safeTopic,
    title: safeTitle,
    summary: safeSummary,
    language: safeLanguage,
    length: safeLength,
    voice: safeVoice,
    durationSec: Math.max(1, safeDurationSec),
    sceneCount: normalizedScenes.length,
    scenes: normalizedScenes,
    createdAt: (record.createdAt || new Date().toISOString()).slice(0, 40),
    createdAtMs: Number.isFinite(Number(record.createdAtMs)) ? Number(record.createdAtMs) : Date.now(),
  };

  if (record.quality === '480p' || record.quality === '720p' || record.quality === '1080p') {
    sanitized.quality = record.quality;
  }
  if (record.aspectRatio === '16:9' || record.aspectRatio === '9:16') {
    sanitized.aspectRatio = record.aspectRatio;
  }
  if (
    typeof record.thumbnailDataUrl === 'string' &&
    record.thumbnailDataUrl.length > 0 &&
    record.thumbnailDataUrl.length <= 350000
  ) {
    sanitized.thumbnailDataUrl = record.thumbnailDataUrl;
  }

  return stripUndefinedDeep(sanitized);
}

export interface VideoRecordingProfile {
  includeAudio: boolean;
  mimeType: string;
  videoBitsPerSecond?: number;
}

export function buildVideoRecordingProfiles(params: {
  hasAudio: boolean;
  presetBitrate: number;
  isTypeSupported?: (mime: string) => boolean;
}): VideoRecordingProfile[] {
  const { hasAudio, presetBitrate, isTypeSupported } = params;
  const supports = (mime: string): boolean => {
    if (!mime) return true;
    if (typeof isTypeSupported !== 'function') return true;
    try {
      return Boolean(isTypeSupported(mime));
    } catch {
      return false;
    }
  };

  const bitrate = Number.isFinite(presetBitrate) && presetBitrate > 0 ? presetBitrate : 1_900_000;
  const profiles: VideoRecordingProfile[] = [];
  const seen = new Set<string>();

  const pushProfile = (includeAudio: boolean, mimeType: string, withBitrate: boolean = true) => {
    if (mimeType && !supports(mimeType)) return;
    const key = `${includeAudio ? 'av' : 'v'}|${mimeType}|${withBitrate ? bitrate : 0}`;
    if (seen.has(key)) return;
    seen.add(key);
    profiles.push({
      includeAudio,
      mimeType,
      ...(withBitrate ? { videoBitsPerSecond: bitrate } : {}),
    });
  };

  if (hasAudio) {
    // Prefer VP8+Opus first for broadest MediaRecorder muxer stability across Chromium/Linux/macOS
    pushProfile(true, 'video/webm;codecs=vp8,opus', true);
    pushProfile(true, 'video/webm;codecs=vp9,opus', true);
    pushProfile(true, 'video/webm', true);
    pushProfile(true, 'video/mp4', true);
    pushProfile(true, '', false);
  }

  // Always include video-only profiles (primary when hasAudio=false, automatic recovery if audio muxing fails)
  pushProfile(false, 'video/webm;codecs=vp8', true);
  pushProfile(false, 'video/webm;codecs=vp9', true);
  pushProfile(false, 'video/webm', true);
  pushProfile(false, 'video/mp4', true);
  pushProfile(false, '', false);

  return profiles;
}

export function clampVideoRenderProgress(elapsedSec: number, totalSec: number): number {
  const safeTotal = Math.max(0.1, Number(totalSec) || 1);
  const safeElapsed = Math.max(0, Number(elapsedSec) || 0);
  return Math.min(99, Math.max(0, Math.round((safeElapsed / safeTotal) * 100)));
}

export function findActiveVideoSegmentIndex(
  segments: ReadonlyArray<{ startSec: number; durationSec: number }>,
  elapsedSec: number
): number {
  if (!segments.length) return 0;
  const t = Math.max(0, Number(elapsedSec) || 0);
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (t >= seg.startSec && t < seg.startSec + seg.durationSec) {
      return i;
    }
  }
  return segments.length - 1;
}

