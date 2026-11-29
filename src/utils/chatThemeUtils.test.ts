import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_THEMES,
  CHAT_THEME_STORAGE_KEY,
  ChatThemeId,
  getChatThemeById,
  loadSavedChatTheme,
  normalizeChatThemeId,
  saveChatTheme,
  StorageLike,
} from './chatThemeUtils.ts';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('chatThemeUtils', () => {
  it('defines light, academic, midnight, forest, and aurora themes with complete tokens', () => {
    const ids = CHAT_THEMES.map((t) => t.id);
    assert.deepEqual(ids, ['light', 'academic', 'midnight', 'forest', 'aurora']);

    for (const theme of CHAT_THEMES) {
      assert.ok(theme.name.length > 0);
      assert.ok(theme.subtitle.length > 0);
      assert.ok(theme.swatchSurfaceClass.startsWith('bg-'));
      assert.ok(theme.swatchAccentClass.startsWith('bg-'));

      for (const [tokenKey, tokenValue] of Object.entries(theme.tokens)) {
        assert.equal(typeof tokenValue, 'string', `${theme.id}.${tokenKey} must be a string`);
        assert.ok(
          tokenValue.trim().length > 0,
          `${theme.id}.${tokenKey} must be non-empty`
        );
      }
    }
  });

  it('marks dark vs light surface flags accurately for high-contrast child rendering', () => {
    assert.equal(getChatThemeById('light').isDarkSurface, false);
    assert.equal(getChatThemeById('academic').isDarkSurface, false);
    assert.equal(getChatThemeById('aurora').isDarkSurface, false);
    assert.equal(getChatThemeById('midnight').isDarkSurface, true);
    assert.equal(getChatThemeById('forest').isDarkSurface, true);
  });

  it('normalizes exact IDs, XP-store aliases, and unknown fallbacks cleanly', () => {
    assert.equal(normalizeChatThemeId('academic'), 'academic');
    assert.equal(normalizeChatThemeId('MIDNIGHT'), 'midnight');
    assert.equal(normalizeChatThemeId('theme_academic_parchment'), 'academic');
    assert.equal(normalizeChatThemeId('reward_midnight_obsidian'), 'midnight');
    assert.equal(normalizeChatThemeId('forest_emerald'), 'forest');
    assert.equal(normalizeChatThemeId('aurora_violet'), 'aurora');
    assert.equal(normalizeChatThemeId(''), 'light');
    assert.equal(normalizeChatThemeId(null), 'light');
    assert.equal(normalizeChatThemeId('unrecognized_theme'), 'light');
  });

  it('persists and loads saved themes via storage with equipped fallback', () => {
    const store = createMemoryStorage();
    assert.equal(loadSavedChatTheme(null, store), 'light');
    assert.equal(loadSavedChatTheme('midnight_pro', store), 'midnight');

    const saved = saveChatTheme('academic', store);
    assert.equal(saved, 'academic');
    assert.equal(store.getItem(CHAT_THEME_STORAGE_KEY), 'academic');

    // Saved explicit preference takes priority over equipped fallback
    assert.equal(loadSavedChatTheme('midnight', store), 'academic');
  });

  it('handles storage read/write failures safely without throwing', () => {
    const throwingStorage: StorageLike = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    };

    assert.equal(loadSavedChatTheme('forest', throwingStorage), 'forest');
    assert.equal(loadSavedChatTheme(undefined, throwingStorage), 'light');
    const result: ChatThemeId = saveChatTheme('midnight', throwingStorage);
    assert.equal(result, 'midnight');
  });
});
