export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/presentations.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
] as const;

export interface SlideDraftItem {
  id: string;
  title: string;
  bullets: string[];
  speakerNotes?: string;
}

export interface ParsedGoogleSlide {
  objectId: string;
  index: number;
  title: string;
  bodyLines: string[];
  speakerNotes: string;
  layoutName: string;
}

export interface ParsedGooglePresentation {
  presentationId: string;
  title: string;
  slideCount: number;
  webUrl: string;
  locale?: string;
  slides: ParsedGoogleSlide[];
}

export interface DrivePresentationSummary {
  id: string;
  name: string;
  modifiedTime: string;
  webViewLink: string;
  thumbnailLink?: string;
  ownerName?: string;
}

export interface NormalizedWorkspaceApiError {
  status: number;
  message: string;
  needsAuth: boolean;
  isQuotaOrRateLimit: boolean;
}

export function buildGoogleSlidesEditUrl(presentationId: string): string {
  const safeId = encodeURIComponent(presentationId.trim());
  return `https://docs.google.com/presentation/d/${safeId}/edit`;
}

export function buildDrivePresentationSearchQuery(searchText?: string): string {
  const base = "mimeType='application/vnd.google-apps.presentation' and trashed=false";
  const trimmed = (searchText || '').trim();
  if (!trimmed) return base;
  const escaped = trimmed.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return `${base} and name contains '${escaped}'`;
}

function readTextElements(textObj: any): string {
  if (!textObj || !Array.isArray(textObj.textElements)) return '';
  return textObj.textElements
    .map((el: any) => (el?.textRun?.content ? String(el.textRun.content) : ''))
    .join('')
    .replace(/\r/g, '');
}

function extractLinesFromPageElements(pageElements: any[] | undefined): Array<{
  role: 'title' | 'subtitle' | 'body' | 'other';
  lines: string[];
}> {
  if (!Array.isArray(pageElements)) return [];
  const results: Array<{
    role: 'title' | 'subtitle' | 'body' | 'other';
    lines: string[];
  }> = [];

  for (const el of pageElements) {
    const rawText = readTextElements(el?.shape?.text);
    const lines = rawText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const placeholderType = String(el?.shape?.placeholder?.type || '').toUpperCase();
    let role: 'title' | 'subtitle' | 'body' | 'other' = 'other';
    if (placeholderType === 'TITLE' || placeholderType === 'CENTERED_TITLE') {
      role = 'title';
    } else if (placeholderType === 'SUBTITLE') {
      role = 'subtitle';
    } else if (placeholderType === 'BODY' || placeholderType === 'OBJECT') {
      role = 'body';
    }

    results.push({ role, lines });
  }

  return results;
}

export function extractSlideTextAndNotes(
  slide: any,
  index: number
): ParsedGoogleSlide {
  const objectId = String(slide?.objectId || `slide_${index + 1}`);
  const layoutName = String(
    slide?.slideProperties?.layoutObjectId || slide?.pageType || 'SLIDE'
  );

  const elementBlocks = extractLinesFromPageElements(slide?.pageElements);
  let title = '';
  const bodyLines: string[] = [];

  for (const block of elementBlocks) {
    if (block.role === 'title' && !title) {
      title = block.lines.join(' ');
    } else {
      bodyLines.push(...block.lines);
    }
  }

  if (!title && bodyLines.length > 0) {
    title = bodyLines.shift() || `Slide ${index + 1}`;
  }
  if (!title) {
    title = `Slide ${index + 1}`;
  }

  const notesElements = slide?.slideProperties?.notesPage?.pageElements;
  const notesBlocks = extractLinesFromPageElements(notesElements);
  const speakerNotes = notesBlocks
    .flatMap((b) => b.lines)
    .filter((line) => !/^\d+$/.test(line))
    .join('\n');

  return {
    objectId,
    index,
    title,
    bodyLines,
    speakerNotes,
    layoutName,
  };
}

export function parseSlidesPresentationToSummary(
  rawPresentation: any
): ParsedGooglePresentation {
  const presentationId = String(rawPresentation?.presentationId || '');
  const title = String(rawPresentation?.title || 'Untitled Presentation');
  const rawSlides = Array.isArray(rawPresentation?.slides) ? rawPresentation.slides : [];
  const slides = rawSlides.map((slide: any, idx: number) =>
    extractSlideTextAndNotes(slide, idx)
  );

  return {
    presentationId,
    title,
    slideCount: slides.length,
    webUrl: buildGoogleSlidesEditUrl(presentationId),
    locale: rawPresentation?.locale ? String(rawPresentation.locale) : undefined,
    slides,
  };
}

function sanitizeSlideObjectId(prefix: string, index: number): string {
  return `nx_${prefix}_${index}_${Date.now().toString(36)}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

/**
 * Builds Google Slides API v1 batchUpdate requests for populating a newly created presentation.
 * Uses returned placeholder objectIds on slide 0 when available, and creates TITLE_AND_BODY
 * slides with placeholderIdMappings for subsequent slides.
 */
export function buildCreateDeckBatchRequests(params: {
  initialPresentation: any;
  deckTitle: string;
  subtitle?: string;
  slides: SlideDraftItem[];
}): Record<string, any>[] {
  const requests: Record<string, any>[] = [];
  const rawSlides = Array.isArray(params.initialPresentation?.slides)
    ? params.initialPresentation.slides
    : [];

  const firstRawSlide = rawSlides[0];
  if (firstRawSlide && Array.isArray(firstRawSlide.pageElements)) {
    const titlePlaceholder = firstRawSlide.pageElements.find((el: any) => {
      const t = String(el?.shape?.placeholder?.type || '').toUpperCase();
      return t === 'TITLE' || t === 'CENTERED_TITLE';
    });
    const subtitlePlaceholder = firstRawSlide.pageElements.find((el: any) => {
      const t = String(el?.shape?.placeholder?.type || '').toUpperCase();
      return t === 'SUBTITLE' || t === 'BODY';
    });

    if (titlePlaceholder?.objectId) {
      requests.push({
        insertText: {
          objectId: String(titlePlaceholder.objectId),
          insertionIndex: 0,
          text: params.deckTitle.trim() || 'NEXORA Study Deck',
        },
      });
    }
    if (subtitlePlaceholder?.objectId) {
      const subText =
        (params.subtitle || '').trim() ||
        'Created with NEXORA AI · Study Presentation';
      requests.push({
        insertText: {
          objectId: String(subtitlePlaceholder.objectId),
          insertionIndex: 0,
          text: subText,
        },
      });
    }
  }

  params.slides.forEach((slide, idx) => {
    const slideId = sanitizeSlideObjectId('slide', idx + 1);
    const titleBoxId = sanitizeSlideObjectId('title', idx + 1);
    const bodyBoxId = sanitizeSlideObjectId('body', idx + 1);

    requests.push({
      createSlide: {
        objectId: slideId,
        insertionIndex: idx + 1,
        slideLayoutReference: {
          predefinedLayout: 'TITLE_AND_BODY',
        },
        placeholderIdMappings: [
          {
            layoutPlaceholder: { type: 'TITLE', index: 0 },
            objectId: titleBoxId,
          },
          {
            layoutPlaceholder: { type: 'BODY', index: 0 },
            objectId: bodyBoxId,
          },
        ],
      },
    });

    const heading = slide.title.trim() || `Topic ${idx + 1}`;
    requests.push({
      insertText: {
        objectId: titleBoxId,
        insertionIndex: 0,
        text: heading,
      },
    });

    const bodyText = slide.bullets
      .map((b) => b.trim())
      .filter(Boolean)
      .map((b) => `• ${b}`)
      .join('\n');

    if (bodyText) {
      requests.push({
        insertText: {
          objectId: bodyBoxId,
          insertionIndex: 0,
          text: bodyText,
        },
      });
    }
  });

  return requests;
}

/**
 * Builds Slides API v1 batchUpdate requests to append an explicit-layout slide using
 * BLANK + positioned TEXT_BOX shapes, which works reliably on any existing user deck
 * regardless of custom master layouts.
 */
export function buildAppendSlideBatchRequests(params: {
  slide: SlideDraftItem;
  insertionIndex?: number;
}): { slideObjectId: string; requests: Record<string, any>[] } {
  const slideObjectId = sanitizeSlideObjectId('append', Math.floor(Math.random() * 10000));
  const titleShapeId = `${slideObjectId}_title`;
  const bodyShapeId = `${slideObjectId}_body`;

  // Standard 16:9 widescreen slide = 720pt x 405pt (1pt = 12700 EMU)
  const PT = 12700;
  const requests: Record<string, any>[] = [
    {
      createSlide: {
        objectId: slideObjectId,
        ...(typeof params.insertionIndex === 'number'
          ? { insertionIndex: Math.max(0, params.insertionIndex) }
          : {}),
        slideLayoutReference: {
          predefinedLayout: 'BLANK',
        },
      },
    },
    {
      createShape: {
        objectId: titleShapeId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slideObjectId,
          size: {
            width: { magnitude: 640 * PT, unit: 'EMU' },
            height: { magnitude: 56 * PT, unit: 'EMU' },
          },
          transform: {
            scaleX: 1,
            scaleY: 1,
            translateX: 40 * PT,
            translateY: 32 * PT,
            unit: 'EMU',
          },
        },
      },
    },
    {
      insertText: {
        objectId: titleShapeId,
        insertionIndex: 0,
        text: params.slide.title.trim() || 'New Study Slide',
      },
    },
    {
      updateTextStyle: {
        objectId: titleShapeId,
        style: {
          bold: true,
          fontSize: { magnitude: 24, unit: 'PT' },
        },
        fields: 'bold,fontSize',
      },
    },
    {
      createShape: {
        objectId: bodyShapeId,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slideObjectId,
          size: {
            width: { magnitude: 640 * PT, unit: 'EMU' },
            height: { magnitude: 270 * PT, unit: 'EMU' },
          },
          transform: {
            scaleX: 1,
            scaleY: 1,
            translateX: 40 * PT,
            translateY: 102 * PT,
            unit: 'EMU',
          },
        },
      },
    },
  ];

  const bodyText = params.slide.bullets
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => `• ${b}`)
    .join('\n');

  if (bodyText) {
    requests.push(
      {
        insertText: {
          objectId: bodyShapeId,
          insertionIndex: 0,
          text: bodyText,
        },
      },
      {
        updateTextStyle: {
          objectId: bodyShapeId,
          style: {
            fontSize: { magnitude: 15, unit: 'PT' },
          },
          fields: 'fontSize',
        },
      }
    );
  }

  return { slideObjectId, requests };
}

export function buildReplaceAllTextRequest(
  findText: string,
  replaceText: string,
  matchCase = false
): Record<string, any> {
  return {
    replaceAllText: {
      containsText: {
        text: findText,
        matchCase,
      },
      replaceText,
    },
  };
}

export function parseSlideOutlineFromMarkdown(
  topic: string,
  markdown: string
): SlideDraftItem[] {
  const cleanTopic = topic.trim() || 'Study Presentation';
  const lines = markdown.replace(/\r/g, '').split('\n');
  const slides: SlideDraftItem[] = [];

  let currentTitle = '';
  let currentBullets: string[] = [];

  const pushCurrent = () => {
    if (!currentTitle && currentBullets.length === 0) return;
    slides.push({
      id: `draft_${slides.length + 1}`,
      title: currentTitle || `Key Concepts ${slides.length + 1}`,
      bullets:
        currentBullets.length > 0
          ? currentBullets.slice(0, 6)
          : [`Overview of ${currentTitle || cleanTopic}`],
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const headingMatch = line.match(/^#{1,3}\s+(?:Slide\s*\d+\s*[:.-]?\s*)?(.+)$/i);
    if (headingMatch) {
      pushCurrent();
      currentTitle = headingMatch[1].replace(/\*\*/g, '').trim();
      currentBullets = [];
      continue;
    }

    const slideLabelMatch = line.match(/^\*\*Slide\s*\d+\s*[:.-]?\s*(.+?)\*\*$/i);
    if (slideLabelMatch) {
      pushCurrent();
      currentTitle = slideLabelMatch[1].trim();
      currentBullets = [];
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (bulletMatch) {
      currentBullets.push(bulletMatch[1].replace(/\*\*/g, '').trim());
    } else if (currentTitle && currentBullets.length < 5 && line.length <= 180) {
      currentBullets.push(line.replace(/\*\*/g, '').trim());
    }
  }

  pushCurrent();

  if (slides.length === 0) {
    const sentences = markdown
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 10)
      .slice(0, 6);

    return [
      {
        id: 'draft_1',
        title: `${cleanTopic}: Core Concepts`,
        bullets:
          sentences.length > 0
            ? sentences.slice(0, 3)
            : [
                `Fundamental principles of ${cleanTopic}`,
                'Important definitions and units',
                'Key exam takeaways',
              ],
      },
      {
        id: 'draft_2',
        title: `${cleanTopic}: Examples & Revision`,
        bullets:
          sentences.length > 3
            ? sentences.slice(3, 6)
            : [
                'Worked numerical or conceptual application',
                'Common mistakes to avoid in exams',
                'Quick formula checklist',
              ],
      },
    ];
  }

  return slides;
}

export function normalizeGoogleWorkspaceError(
  status: number,
  rawBody: any
): NormalizedWorkspaceApiError {
  const apiMessage =
    rawBody?.error?.message ||
    rawBody?.message ||
    `Google Workspace API returned HTTP ${status}.`;
  const msgLower = String(apiMessage).toLowerCase();

  if (status === 401) {
    return {
      status,
      message: 'Your Google Workspace session expired. Please reconnect with Google to continue.',
      needsAuth: true,
      isQuotaOrRateLimit: false,
    };
  }

  if (status === 403) {
    const isScopeOrAuth =
      msgLower.includes('insufficient') ||
      msgLower.includes('scope') ||
      msgLower.includes('permission') ||
      msgLower.includes('oauth');
    return {
      status,
      message: isScopeOrAuth
        ? `Google permission required: ${apiMessage}. Reconnect Google Slides and grant Drive/Presentations access.`
        : String(apiMessage),
      needsAuth: isScopeOrAuth,
      isQuotaOrRateLimit: msgLower.includes('rate') || msgLower.includes('quota'),
    };
  }

  if (status === 429) {
    return {
      status,
      message: 'Google Slides API rate limit reached. Please wait a few seconds and retry.',
      needsAuth: false,
      isQuotaOrRateLimit: true,
    };
  }

  return {
    status,
    message: String(apiMessage),
    needsAuth: false,
    isQuotaOrRateLimit: false,
  };
}
