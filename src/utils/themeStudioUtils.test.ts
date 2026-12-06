import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPresetThemeStudio,
  DEFAULT_THEME_STUDIO,
  deriveThemePreferenceFromStudio,
  deriveThemeStudioFromPreference,
  getThemeStorageKey,
  sanitizeThemeStudioConfig,
  THEME_COLLECTIONS,
} from './themeStudioUtils';

test('THEME_COLLECTIONS exposes Midnight Aurora and all curated collections with distinct valid configs', () => {
  const expectedIds = [
    'midnight_aurora',
    'cyber_neon',
    'midnight_galaxy',
    'ocean_blue',
    'royal_purple',
    'minimal_white',
    'nature_green',
    'sunset_orange',
    'amoled_black',
  ];
  assert.equal(THEME_COLLECTIONS.length, expectedIds.length);
  const actualIds = THEME_COLLECTIONS.map((c) => c.id);
  assert.deepEqual(actualIds, expectedIds);

  for (const col of THEME_COLLECTIONS) {
    const built = buildPresetThemeStudio(col.id);
    assert.equal(built.presetId, col.id);
    const sanitized = sanitizeThemeStudioConfig(built);
    assert.equal(sanitized.presetId, col.id);
    assert.equal(sanitized.accentColor, col.config.accentColor);
    assert.equal(sanitized.contrastMode, col.config.contrastMode);
  }
});

test('sanitizeThemeStudioConfig safely falls back on corrupted or removed theme fields', () => {
  const sanitized = sanitizeThemeStudioConfig({
    presetId: 'hacked_preset',
    contrastMode: 'academic',
    backgroundStyle: 'unknown',
    iconPack: 'weird',
    iconShape: 'triangle',
    accentColor: 'neon_pink_invalid',
    navStyle: 'bar',
    sidebarStyle: 'wide',
    buttonStyle: 'oval',
    cardStyle: 'brick',
    typography: 'comic_sans',
    updatedAtMs: -999,
  });

  assert.equal(sanitized.presetId, DEFAULT_THEME_STUDIO.presetId);
  assert.equal(sanitized.contrastMode, DEFAULT_THEME_STUDIO.contrastMode);
  assert.equal(sanitized.accentColor, DEFAULT_THEME_STUDIO.accentColor);
  assert.equal(sanitized.typography, DEFAULT_THEME_STUDIO.typography);
  assert.ok((sanitized.updatedAtMs ?? -1) >= 0);
});

test('per-user theme storage keys strictly isolate users from guest and other accounts', () => {
  const guestKey = getThemeStorageKey(null);
  const userAKey = getThemeStorageKey('uid_student_alpha_123');
  const userBKey = getThemeStorageKey('uid_student_beta_456');

  assert.equal(guestKey, 'nexora_theme_studio_guest');
  assert.notEqual(userAKey, guestKey);
  assert.notEqual(userBKey, guestKey);
  assert.notEqual(userAKey, userBKey);
  assert.equal(userAKey, 'nexora_theme_studio_uid_student_alpha_123');
});

test('themePreference and themeStudio stay bi-directionally consistent across Light, Dark, Midnight Aurora, and AMOLED', () => {
  const amoled = buildPresetThemeStudio('amoled_black');
  assert.equal(amoled.contrastMode, 'amoled');
  assert.equal(deriveThemePreferenceFromStudio(amoled), 'dark');

  const minimal = buildPresetThemeStudio('minimal_white');
  assert.equal(deriveThemePreferenceFromStudio(minimal), 'light');

  const midnightAurora = buildPresetThemeStudio('midnight_aurora');
  assert.equal(midnightAurora.contrastMode, 'dark');
  assert.equal(midnightAurora.backgroundStyle, 'aurora_mesh');
  assert.equal(midnightAurora.accentColor, 'purple');
  assert.equal(deriveThemePreferenceFromStudio(midnightAurora), 'midnight_aurora');

  const fromDarkPref = deriveThemeStudioFromPreference('dark');
  assert.equal(fromDarkPref.contrastMode, 'dark');
  const fromAuroraPref = deriveThemeStudioFromPreference('midnight_aurora');
  assert.equal(fromAuroraPref.presetId, 'midnight_aurora');

  const legacyAcademic = deriveThemeStudioFromPreference('academic');
  assert.equal(legacyAcademic.contrastMode, 'light');
  assert.equal(deriveThemePreferenceFromStudio(legacyAcademic), 'light');
});
