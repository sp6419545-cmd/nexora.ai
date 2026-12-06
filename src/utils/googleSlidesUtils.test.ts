import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAppendSlideBatchRequests,
  buildCreateDeckBatchRequests,
  buildDrivePresentationSearchQuery,
  buildGoogleSlidesEditUrl,
  buildReplaceAllTextRequest,
  extractSlideTextAndNotes,
  GOOGLE_WORKSPACE_SCOPES,
  normalizeGoogleWorkspaceError,
  parseSlideOutlineFromMarkdown,
  parseSlidesPresentationToSummary,
} from './googleSlidesUtils';

test('GOOGLE_WORKSPACE_SCOPES includes all required Drive, Slides, and Sheets scopes', () => {
  const expected = [
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/presentations',
    'https://www.googleapis.com/auth/presentations.readonly',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/spreadsheets.readonly',
  ];
  assert.deepEqual([...GOOGLE_WORKSPACE_SCOPES], expected);
});

test('buildDrivePresentationSearchQuery builds escaped Google Drive presentation filter', () => {
  assert.equal(
    buildDrivePresentationSearchQuery(),
    "mimeType='application/vnd.google-apps.presentation' and trashed=false"
  );
  assert.equal(
    buildDrivePresentationSearchQuery("Newton's Laws"),
    "mimeType='application/vnd.google-apps.presentation' and trashed=false and name contains 'Newton\\'s Laws'"
  );
});

test('extractSlideTextAndNotes & parseSlidesPresentationToSummary parse Slides API v1 response cleanly', () => {
  const rawPresentation = {
    presentationId: 'pres_123',
    title: 'ICSE Physics Optics',
    locale: 'en',
    slides: [
      {
        objectId: 's1',
        pageElements: [
          {
            shape: {
              placeholder: { type: 'TITLE' },
              text: { textElements: [{ textRun: { content: 'Refraction of Light\n' } }] },
            },
          },
          {
            shape: {
              placeholder: { type: 'BODY' },
              text: {
                textElements: [
                  { textRun: { content: 'Snell law: n1 sin i = n2 sin r\nSpeed changes across media\n' } },
                ],
              },
            },
          },
        ],
        slideProperties: {
          layoutObjectId: 'TITLE_AND_BODY',
          notesPage: {
            pageElements: [
              {
                shape: {
                  placeholder: { type: 'BODY' },
                  text: { textElements: [{ textRun: { content: 'Emphasize normal ray behavior\n' } }] },
                },
              },
            ],
          },
        },
      },
    ],
  };

  const summary = parseSlidesPresentationToSummary(rawPresentation);
  assert.equal(summary.presentationId, 'pres_123');
  assert.equal(summary.title, 'ICSE Physics Optics');
  assert.equal(summary.slideCount, 1);
  assert.equal(summary.webUrl, buildGoogleSlidesEditUrl('pres_123'));
  assert.equal(summary.slides[0].title, 'Refraction of Light');
  assert.deepEqual(summary.slides[0].bodyLines, [
    'Snell law: n1 sin i = n2 sin r',
    'Speed changes across media',
  ]);
  assert.equal(summary.slides[0].speakerNotes, 'Emphasize normal ray behavior');
});

test('extractSlideTextAndNotes falls back to first line when placeholder metadata is absent', () => {
  const slide = extractSlideTextAndNotes(
    {
      objectId: 's_custom',
      pageElements: [
        {
          shape: {
            text: { textElements: [{ textRun: { content: 'Custom Header\nBullet A\nBullet B' } }] },
          },
        },
      ],
    },
    2
  );
  assert.equal(slide.title, 'Custom Header');
  assert.deepEqual(slide.bodyLines, ['Bullet A', 'Bullet B']);
});

test('buildCreateDeckBatchRequests populates cover placeholders and adds TITLE_AND_BODY slides', () => {
  const initialPresentation = {
    presentationId: 'new_pres',
    slides: [
      {
        objectId: 'p',
        pageElements: [
          { objectId: 'title_ph', shape: { placeholder: { type: 'CENTERED_TITLE' } } },
          { objectId: 'sub_ph', shape: { placeholder: { type: 'SUBTITLE' } } },
        ],
      },
    ],
  };

  const requests = buildCreateDeckBatchRequests({
    initialPresentation,
    deckTitle: 'Electrostatics Revision',
    subtitle: 'Class 12 JEE',
    slides: [
      {
        id: 'd1',
        title: "Coulomb's Law",
        bullets: ['Inverse square force law', 'Vector form'],
      },
    ],
  });

  assert.equal(requests[0].insertText.objectId, 'title_ph');
  assert.equal(requests[0].insertText.text, 'Electrostatics Revision');
  assert.equal(requests[1].insertText.objectId, 'sub_ph');
  assert.equal(requests[1].insertText.text, 'Class 12 JEE');

  const createReq = requests.find((r) => r.createSlide);
  assert.ok(createReq);
  assert.equal(createReq.createSlide.slideLayoutReference.predefinedLayout, 'TITLE_AND_BODY');
  assert.equal(createReq.createSlide.placeholderIdMappings.length, 2);

  const bodyInsert = requests.find(
    (r) => r.insertText && typeof r.insertText.text === 'string' && r.insertText.text.includes('• Inverse square force law')
  );
  assert.ok(bodyInsert);
});

test('buildAppendSlideBatchRequests constructs BLANK slide with explicit EMU text boxes', () => {
  const { slideObjectId, requests } = buildAppendSlideBatchRequests({
    slide: {
      id: 'app1',
      title: 'Formula Sheet',
      bullets: ['F = ma', 'p = mv'],
    },
    insertionIndex: 3,
  });

  assert.ok(slideObjectId.startsWith('nx_append_'));
  assert.equal(requests[0].createSlide.insertionIndex, 3);
  assert.equal(requests[0].createSlide.slideLayoutReference.predefinedLayout, 'BLANK');
  const shapeCount = requests.filter((r) => r.createShape).length;
  assert.equal(shapeCount, 2);
});

test('buildReplaceAllTextRequest creates valid replaceAllText payload', () => {
  const req = buildReplaceAllTextRequest('Class 8', 'ICSE Class 8', true);
  assert.deepEqual(req, {
    replaceAllText: {
      containsText: { text: 'Class 8', matchCase: true },
      replaceText: 'ICSE Class 8',
    },
  });
});

test('parseSlideOutlineFromMarkdown parses structured slide headings and bullets', () => {
  const md = [
    '## Slide 1: Force & Pressure',
    '- Force changes state of motion',
    '- SI unit is Newton (N)',
    '## Slide 2: Atmospheric Pressure',
    '- Measured with a barometer',
    '- Decreases with altitude',
  ].join('\n');

  const slides = parseSlideOutlineFromMarkdown('Force & Pressure', md);
  assert.equal(slides.length, 2);
  assert.equal(slides[0].title, 'Force & Pressure');
  assert.deepEqual(slides[0].bullets, [
    'Force changes state of motion',
    'SI unit is Newton (N)',
  ]);
  assert.equal(slides[1].title, 'Atmospheric Pressure');
});

test('normalizeGoogleWorkspaceError marks 401 and insufficient-scope 403 as needsAuth', () => {
  const err401 = normalizeGoogleWorkspaceError(401, { error: { message: 'Invalid Credentials' } });
  assert.equal(err401.needsAuth, true);

  const err403 = normalizeGoogleWorkspaceError(403, {
    error: { message: 'Request had insufficient authentication scopes.' },
  });
  assert.equal(err403.needsAuth, true);

  const err429 = normalizeGoogleWorkspaceError(429, { error: { message: 'Rate limit exceeded' } });
  assert.equal(err429.isQuotaOrRateLimit, true);
  assert.equal(err429.needsAuth, false);
});
