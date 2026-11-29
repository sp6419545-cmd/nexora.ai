import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_AI_TOOLS } from '../data/aiToolsCatalog';
import {
  filterAiTools,
  formatOfficialHostLabel,
  isValidOfficialHttpsUrl,
  mergeCatalogWithFirestoreTools,
  normalizeOfficialUrl,
  recordRecentToolId,
  toggleFavouriteToolId,
} from './aiToolsUtils';

test('DEFAULT_AI_TOOLS includes all 16 required official tools with valid https URLs', () => {
  assert.equal(DEFAULT_AI_TOOLS.length, 16);
  const expectedNames = [
    'ChatGPT',
    'Google Gemini',
    'Microsoft Copilot',
    'Claude',
    'Perplexity AI',
    'DeepSeek',
    'Google NotebookLM',
    'Canva AI',
    'Adobe Firefly',
    'DALL·E',
    'Grok',
    'Frase AI',
    'Hugging Face',
    'GitHub Copilot',
    'Gamma AI',
    'ElevenLabs',
  ];
  const actualNames = DEFAULT_AI_TOOLS.map((t) => t.name);
  for (const name of expectedNames) {
    assert.ok(actualNames.includes(name), `Missing required tool: ${name}`);
  }
  for (const tool of DEFAULT_AI_TOOLS) {
    assert.ok(
      isValidOfficialHttpsUrl(tool.officialUrl),
      `Invalid official URL for ${tool.name}: ${tool.officialUrl}`
    );
  }
});

test('isValidOfficialHttpsUrl enforces safe https domains and rejects scripts/broken links', () => {
  assert.equal(isValidOfficialHttpsUrl('https://chatgpt.com'), true);
  assert.equal(isValidOfficialHttpsUrl('https://www.perplexity.ai'), true);
  assert.equal(isValidOfficialHttpsUrl('http://chatgpt.com'), false);
  assert.equal(isValidOfficialHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isValidOfficialHttpsUrl('data:text/html,hi'), false);
  assert.equal(isValidOfficialHttpsUrl('https://localhost'), false);
  assert.equal(isValidOfficialHttpsUrl('not a url'), false);
  assert.equal(normalizeOfficialUrl('gemini.google.com'), 'https://gemini.google.com');
  assert.equal(formatOfficialHostLabel('https://www.frase.io/docs'), 'frase.io');
});

test('mergeCatalogWithFirestoreTools applies admin edits, deletions, and custom additions', () => {
  const editedChatGpt = {
    ...DEFAULT_AI_TOOLS.find((t) => t.id === 'chatgpt')!,
    description: 'Updated description by Admin',
  };
  const deletedGrok = {
    ...DEFAULT_AI_TOOLS.find((t) => t.id === 'grok')!,
    isDeleted: true,
  };
  const customTool = {
    id: 'tool_custom_runway',
    name: 'Runway ML',
    description: 'AI video generation suite',
    officialUrl: 'https://runwayml.com',
    category: 'AI Video Generators' as const,
    theme: 'violet' as const,
    featuredOrder: 20,
    updatedAt: '2026-11-15T10:00:00.000Z',
    updatedAtMs: 1794736800000,
  };

  const merged = mergeCatalogWithFirestoreTools(DEFAULT_AI_TOOLS, [
    editedChatGpt,
    deletedGrok,
    customTool,
  ]);

  assert.equal(merged.length, 16); // 16 - 1 deleted + 1 custom
  assert.equal(merged.find((t) => t.id === 'chatgpt')?.description, 'Updated description by Admin');
  assert.equal(merged.find((t) => t.id === 'grok'), undefined);
  assert.equal(merged.find((t) => t.id === 'tool_custom_runway')?.name, 'Runway ML');
});

test('filterAiTools filters by query, category (primary or secondary), and favourites', () => {
  const byQuery = filterAiTools(DEFAULT_AI_TOOLS, {
    query: 'notebook',
    category: 'All',
    favouriteIds: [],
  });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, 'notebooklm');

  const videoTools = filterAiTools(DEFAULT_AI_TOOLS, {
    query: '',
    category: 'AI Video Generators',
    favouriteIds: [],
  });
  assert.ok(videoTools.length >= 3);

  const favs = filterAiTools(DEFAULT_AI_TOOLS, {
    query: '',
    category: 'Favourites',
    favouriteIds: ['gemini', 'claude'],
  });
  assert.deepEqual(
    favs.map((t) => t.id).sort(),
    ['claude', 'gemini']
  );
});

test('toggleFavouriteToolId and recordRecentToolId maintain clean deduplicated lists', () => {
  const added = toggleFavouriteToolId(['chatgpt'], 'gemini');
  assert.deepEqual(added, ['chatgpt', 'gemini']);
  const removed = toggleFavouriteToolId(added, 'chatgpt');
  assert.deepEqual(removed, ['gemini']);

  let recent: string[] = [];
  for (const id of ['a', 'b', 'c', 'a', 'd', 'e', 'f', 'g', 'h', 'i']) {
    recent = recordRecentToolId(recent, id, 8);
  }
  assert.equal(recent.length, 8);
  assert.equal(recent[0], 'i');
  assert.equal(recent.includes('a'), true);
});
