import type {
  ThemeAccentColor,
  ThemeBackgroundStyle,
  ThemeButtonStyle,
  ThemeCardStyle,
  ThemeContrastMode,
  ThemeIconPack,
  ThemeIconShape,
  ThemeNavStyle,
  ThemePresetId,
  ThemeSidebarStyle,
  ThemeStudioConfig,
  ThemeTypography,
} from '../types';

export interface ThemeCollectionDefinition {
  id: ThemePresetId;
  name: string;
  tagline: string;
  badge: string;
  previewSwatches: [string, string, string];
  config: Omit<ThemeStudioConfig, 'updatedAtMs'>;
}

export const DEFAULT_THEME_STUDIO: ThemeStudioConfig = {
  presetId: 'default',
  contrastMode: 'light',
  backgroundStyle: 'solid',
  iconPack: 'lucide_crisp',
  iconShape: 'rounded',
  accentColor: 'indigo',
  navStyle: 'glass',
  sidebarStyle: 'classic',
  buttonStyle: 'rounded_gradient',
  cardStyle: 'elevated',
  typography: 'plus_jakarta',
  updatedAtMs: 0,
};

export const THEME_COLLECTIONS: ThemeCollectionDefinition[] = [
  {
    id: 'midnight_aurora',
    name: 'Midnight Aurora',
    tagline: 'Deep navy cosmos with luminous purple & cyan glass panels',
    badge: 'Signature',
    previewSwatches: ['#04091b', '#7c3aed', '#06b6d4'],
    config: {
      presetId: 'midnight_aurora',
      contrastMode: 'dark',
      backgroundStyle: 'aurora_mesh',
      iconPack: 'duotone_glow',
      iconShape: 'squircle',
      accentColor: 'purple',
      navStyle: 'glass',
      sidebarStyle: 'elevated_glass',
      buttonStyle: 'rounded_gradient',
      cardStyle: 'glass',
      typography: 'plus_jakarta',
    },
  },
  {
    id: 'cyber_neon',
    name: 'Cyber Neon',
    tagline: 'Electric cyan glow on deep midnight grid',
    badge: 'Arcade',
    previewSwatches: ['#050816', '#06b6d4', '#a855f7'],
    config: {
      presetId: 'cyber_neon',
      contrastMode: 'dark',
      backgroundStyle: 'grid_subtle',
      iconPack: 'duotone_glow',
      iconShape: 'squircle',
      accentColor: 'cyan',
      navStyle: 'glass',
      sidebarStyle: 'tinted',
      buttonStyle: 'pill',
      cardStyle: 'neon_outline',
      typography: 'outfit',
    },
  },
  {
    id: 'midnight_galaxy',
    name: 'Midnight Galaxy',
    tagline: 'Cosmic aurora mesh with starlight indigo accents',
    badge: 'Cosmic',
    previewSwatches: ['#050a1e', '#6366f1', '#38bdf8'],
    config: {
      presetId: 'midnight_galaxy',
      contrastMode: 'dark',
      backgroundStyle: 'aurora_mesh',
      iconPack: 'duotone_glow',
      iconShape: 'circle',
      accentColor: 'indigo',
      navStyle: 'glass',
      sidebarStyle: 'elevated_glass',
      buttonStyle: 'rounded_gradient',
      cardStyle: 'glass',
      typography: 'plus_jakarta',
    },
  },
  {
    id: 'ocean_blue',
    name: 'Ocean Theme',
    tagline: 'Deep marine azure & glowing cyan-teal surfaces with crisp readability',
    badge: 'Focus',
    previewSwatches: ['#041e3a', '#0ea5e9', '#14b8a6'],
    config: {
      presetId: 'ocean_blue',
      contrastMode: 'dark',
      backgroundStyle: 'gradient',
      iconPack: 'lucide_crisp',
      iconShape: 'rounded',
      accentColor: 'sky',
      navStyle: 'glass',
      sidebarStyle: 'tinted',
      buttonStyle: 'rounded_gradient',
      cardStyle: 'glass',
      typography: 'manrope',
    },
  },
  {
    id: 'royal_purple',
    name: 'Royal Purple',
    tagline: 'Regal violet energy with smooth sculpted cards',
    badge: 'Studio',
    previewSwatches: ['#110a24', '#9333ea', '#ec4899'],
    config: {
      presetId: 'royal_purple',
      contrastMode: 'dark',
      backgroundStyle: 'gradient',
      iconPack: 'bold_fill',
      iconShape: 'squircle',
      accentColor: 'purple',
      navStyle: 'floating',
      sidebarStyle: 'tinted',
      buttonStyle: 'pill',
      cardStyle: 'glass',
      typography: 'outfit',
    },
  },
  {
    id: 'minimal_white',
    name: 'Minimal White',
    tagline: 'Pure daylight editorial clarity with crisp 1px rules',
    badge: 'Clean',
    previewSwatches: ['#ffffff', '#0f172a', '#4f46e5'],
    config: {
      presetId: 'minimal_white',
      contrastMode: 'light',
      backgroundStyle: 'solid',
      iconPack: 'minimal_line',
      iconShape: 'sharp',
      accentColor: 'indigo',
      navStyle: 'minimal_border',
      sidebarStyle: 'classic',
      buttonStyle: 'soft_flat',
      cardStyle: 'flat_bordered',
      typography: 'dm_sans',
    },
  },
  {
    id: 'nature_green',
    name: 'Nature Green',
    tagline: 'Botanical emerald palette tuned for calm study flow',
    badge: 'Calm',
    previewSwatches: ['#f2fbf6', '#059669', '#10b981'],
    config: {
      presetId: 'nature_green',
      contrastMode: 'light',
      backgroundStyle: 'gradient',
      iconPack: 'lucide_crisp',
      iconShape: 'circle',
      accentColor: 'emerald',
      navStyle: 'solid',
      sidebarStyle: 'tinted',
      buttonStyle: 'pill',
      cardStyle: 'elevated',
      typography: 'manrope',
    },
  },
  {
    id: 'sunset_orange',
    name: 'Sunset Orange',
    tagline: 'Warm terracotta coral & golden amber energy',
    badge: 'Warm',
    previewSwatches: ['#180c08', '#f97316', '#f59e0b'],
    config: {
      presetId: 'sunset_orange',
      contrastMode: 'dark',
      backgroundStyle: 'gradient',
      iconPack: 'bold_fill',
      iconShape: 'rounded',
      accentColor: 'orange',
      navStyle: 'floating',
      sidebarStyle: 'tinted',
      buttonStyle: 'rounded_gradient',
      cardStyle: 'elevated',
      typography: 'outfit',
    },
  },
  {
    id: 'amoled_black',
    name: 'AMOLED Black',
    tagline: 'True #000000 OLED canvas for night focus & battery',
    badge: 'OLED',
    previewSwatches: ['#000000', '#38bdf8', '#14b8a6'],
    config: {
      presetId: 'amoled_black',
      contrastMode: 'amoled',
      backgroundStyle: 'amoled_pure',
      iconPack: 'lucide_crisp',
      iconShape: 'squircle',
      accentColor: 'cyan',
      navStyle: 'minimal_border',
      sidebarStyle: 'classic',
      buttonStyle: 'rounded_gradient',
      cardStyle: 'flat_bordered',
      typography: 'plus_jakarta',
    },
  },
];

export const ACCENT_COLOR_TOKENS: Record<
  ThemeAccentColor,
  { label: string; primary: string; secondary: string; soft: string; ring: string; swatch: string }
> = {
  indigo: {
    label: 'Indigo',
    primary: '#4f46e5',
    secondary: '#7c3aed',
    soft: 'rgba(79, 70, 229, 0.14)',
    ring: 'rgba(99, 102, 241, 0.35)',
    swatch: '#4f46e5',
  },
  cyan: {
    label: 'Cyber Cyan',
    primary: '#0891b2',
    secondary: '#2563eb',
    soft: 'rgba(6, 182, 212, 0.15)',
    ring: 'rgba(34, 211, 238, 0.38)',
    swatch: '#06b6d4',
  },
  purple: {
    label: 'Royal Violet',
    primary: '#7c3aed',
    secondary: '#db2777',
    soft: 'rgba(147, 51, 234, 0.15)',
    ring: 'rgba(168, 85, 247, 0.38)',
    swatch: '#9333ea',
  },
  emerald: {
    label: 'Bio Emerald',
    primary: '#059669',
    secondary: '#0d9488',
    soft: 'rgba(16, 185, 129, 0.14)',
    ring: 'rgba(16, 185, 129, 0.35)',
    swatch: '#10b981',
  },
  orange: {
    label: 'Sunset Coral',
    primary: '#ea580c',
    secondary: '#d97706',
    soft: 'rgba(249, 115, 22, 0.15)',
    ring: 'rgba(251, 146, 60, 0.38)',
    swatch: '#f97316',
  },
  rose: {
    label: 'Crimson Rose',
    primary: '#e11d48',
    secondary: '#9333ea',
    soft: 'rgba(244, 63, 94, 0.14)',
    ring: 'rgba(244, 63, 94, 0.36)',
    swatch: '#f43f5e',
  },
  amber: {
    label: 'Solar Gold',
    primary: '#d97706',
    secondary: '#ea580c',
    soft: 'rgba(245, 158, 11, 0.16)',
    ring: 'rgba(245, 158, 11, 0.38)',
    swatch: '#f59e0b',
  },
  sky: {
    label: 'Ocean Sky',
    primary: '#0284c7',
    secondary: '#4f46e5',
    soft: 'rgba(14, 165, 233, 0.15)',
    ring: 'rgba(56, 189, 248, 0.36)',
    swatch: '#0ea5e9',
  },
};

export const FONT_FAMILY_TOKENS: Record<
  ThemeTypography,
  { label: string; stack: string; description: string }
> = {
  plus_jakarta: {
    label: 'Plus Jakarta',
    stack: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    description: 'Balanced modern UI geometry',
  },
  outfit: {
    label: 'Outfit',
    stack: "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif",
    description: 'Sleek futuristic display headers',
  },
  manrope: {
    label: 'Manrope',
    stack: "'Manrope', 'Plus Jakarta Sans', system-ui, sans-serif",
    description: 'Crisp high-density study legibility',
  },
  dm_sans: {
    label: 'DM Sans',
    stack: "'DM Sans', 'Plus Jakarta Sans', system-ui, sans-serif",
    description: 'Editorial minimal clean reading',
  },
};

const VALID_PRESETS = new Set<ThemePresetId>([
  'default',
  'midnight_aurora',
  'cyber_neon',
  'midnight_galaxy',
  'ocean_blue',
  'royal_purple',
  'minimal_white',
  'nature_green',
  'sunset_orange',
  'amoled_black',
  'custom',
]);
const VALID_CONTRAST = new Set<ThemeContrastMode>(['light', 'dark', 'amoled']);
const VALID_BG = new Set<ThemeBackgroundStyle>([
  'solid',
  'gradient',
  'aurora_mesh',
  'grid_subtle',
  'amoled_pure',
]);
const VALID_ICON_PACKS = new Set<ThemeIconPack>([
  'lucide_crisp',
  'duotone_glow',
  'minimal_line',
  'bold_fill',
]);
const VALID_ICON_SHAPES = new Set<ThemeIconShape>(['rounded', 'squircle', 'circle', 'sharp']);
const VALID_ACCENTS = new Set<ThemeAccentColor>([
  'indigo',
  'cyan',
  'purple',
  'emerald',
  'orange',
  'rose',
  'amber',
  'sky',
]);
const VALID_NAVS = new Set<ThemeNavStyle>(['glass', 'solid', 'floating', 'minimal_border']);
const VALID_SIDEBARS = new Set<ThemeSidebarStyle>([
  'classic',
  'compact_rail',
  'tinted',
  'elevated_glass',
]);
const VALID_BUTTONS = new Set<ThemeButtonStyle>([
  'rounded_gradient',
  'pill',
  'soft_flat',
  'sharp_outline',
]);
const VALID_CARDS = new Set<ThemeCardStyle>([
  'elevated',
  'glass',
  'flat_bordered',
  'neon_outline',
]);
const VALID_FONTS = new Set<ThemeTypography>(['plus_jakarta', 'outfit', 'manrope', 'dm_sans']);

export function buildPresetThemeStudio(presetId: ThemePresetId): ThemeStudioConfig {
  if (presetId === 'default') {
    return { ...DEFAULT_THEME_STUDIO, updatedAtMs: Date.now() };
  }
  const found = THEME_COLLECTIONS.find((c) => c.id === presetId);
  if (!found) {
    return { ...DEFAULT_THEME_STUDIO, updatedAtMs: Date.now() };
  }
  return { ...found.config, updatedAtMs: Date.now() };
}

export function sanitizeThemeStudioConfig(
  raw: unknown,
  fallback: ThemeStudioConfig = DEFAULT_THEME_STUDIO
): ThemeStudioConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const presetId = VALID_PRESETS.has(obj.presetId as ThemePresetId)
    ? (obj.presetId as ThemePresetId)
    : fallback.presetId;
  const contrastMode = VALID_CONTRAST.has(obj.contrastMode as ThemeContrastMode)
    ? (obj.contrastMode as ThemeContrastMode)
    : fallback.contrastMode;
  const backgroundStyle = VALID_BG.has(obj.backgroundStyle as ThemeBackgroundStyle)
    ? (obj.backgroundStyle as ThemeBackgroundStyle)
    : fallback.backgroundStyle;
  const iconPack = VALID_ICON_PACKS.has(obj.iconPack as ThemeIconPack)
    ? (obj.iconPack as ThemeIconPack)
    : fallback.iconPack;
  const iconShape = VALID_ICON_SHAPES.has(obj.iconShape as ThemeIconShape)
    ? (obj.iconShape as ThemeIconShape)
    : fallback.iconShape;
  const accentColor = VALID_ACCENTS.has(obj.accentColor as ThemeAccentColor)
    ? (obj.accentColor as ThemeAccentColor)
    : fallback.accentColor;
  const navStyle = VALID_NAVS.has(obj.navStyle as ThemeNavStyle)
    ? (obj.navStyle as ThemeNavStyle)
    : fallback.navStyle;
  const sidebarStyle = VALID_SIDEBARS.has(obj.sidebarStyle as ThemeSidebarStyle)
    ? (obj.sidebarStyle as ThemeSidebarStyle)
    : fallback.sidebarStyle;
  const buttonStyle = VALID_BUTTONS.has(obj.buttonStyle as ThemeButtonStyle)
    ? (obj.buttonStyle as ThemeButtonStyle)
    : fallback.buttonStyle;
  const cardStyle = VALID_CARDS.has(obj.cardStyle as ThemeCardStyle)
    ? (obj.cardStyle as ThemeCardStyle)
    : fallback.cardStyle;
  const typography = VALID_FONTS.has(obj.typography as ThemeTypography)
    ? (obj.typography as ThemeTypography)
    : fallback.typography;
  const updatedAtMs =
    typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs) && obj.updatedAtMs >= 0
      ? Math.round(obj.updatedAtMs)
      : Date.now();

  return {
    presetId,
    contrastMode,
    backgroundStyle,
    iconPack,
    iconShape,
    accentColor,
    navStyle,
    sidebarStyle,
    buttonStyle,
    cardStyle,
    typography,
    updatedAtMs,
  };
}

export function deriveThemeStudioFromPreference(
  pref: 'light' | 'dark' | 'midnight_aurora' | 'ocean' | 'aurora' | string | undefined
): ThemeStudioConfig {
  if (pref === 'ocean') {
    return buildPresetThemeStudio('ocean_blue');
  }
  if (pref === 'midnight_aurora' || pref === 'aurora') {
    return buildPresetThemeStudio('midnight_aurora');
  }
  if (pref === 'dark') {
    return {
      ...DEFAULT_THEME_STUDIO,
      contrastMode: 'dark',
      updatedAtMs: 0,
    };
  }
  return { ...DEFAULT_THEME_STUDIO, updatedAtMs: 0 };
}

export function deriveThemePreferenceFromStudio(
  config: ThemeStudioConfig
): 'light' | 'dark' | 'midnight_aurora' | 'ocean' | 'aurora' {
  if (config.presetId === 'ocean_blue') return 'ocean';
  if (config.contrastMode === 'light') return 'light';
  if (
    config.presetId === 'midnight_aurora' ||
    config.backgroundStyle === 'aurora_mesh' ||
    config.presetId === 'midnight_galaxy'
  ) {
    return 'midnight_aurora';
  }
  return 'dark';
}

/**
 * Per-user storage isolation: every Firebase UID reads and writes strictly its own key.
 * Guest sessions are stored separately under `nexora_theme_studio_guest` and NEVER
 * overwrite or bleed into signed-in student accounts.
 */
export function getThemeStorageKey(uid?: string | null): string {
  const cleanUid = typeof uid === 'string' ? uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
  return cleanUid ? `nexora_theme_studio_${cleanUid}` : 'nexora_theme_studio_guest';
}

export function readCachedThemeStudio(uid?: string | null): ThemeStudioConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getThemeStorageKey(uid));
    if (!raw) return null;
    return sanitizeThemeStudioConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeCachedThemeStudio(uid: string | null | undefined, config: ThemeStudioConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getThemeStorageKey(uid), JSON.stringify(config));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function applyThemeStudioToDocument(config: ThemeStudioConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const safe = sanitizeThemeStudioConfig(config);
  const accent = ACCENT_COLOR_TOKENS[safe.accentColor] || ACCENT_COLOR_TOKENS.indigo;
  const font = FONT_FAMILY_TOKENS[safe.typography] || FONT_FAMILY_TOKENS.plus_jakarta;

  // Sync Tailwind dark/aurora/midnight-aurora/ocean/amoled root classes
  root.classList.remove('dark', 'aurora', 'midnight-aurora', 'ocean', 'amoled', 'academic');
  if (safe.contrastMode === 'amoled') {
    root.classList.add('dark', 'amoled');
  } else if (safe.contrastMode === 'dark') {
    root.classList.add('dark');
    if (safe.presetId === 'ocean_blue') {
      root.classList.add('ocean');
    } else if (
      safe.presetId === 'midnight_aurora' ||
      safe.backgroundStyle === 'aurora_mesh' ||
      safe.presetId === 'midnight_galaxy'
    ) {
      root.classList.add('aurora', 'midnight-aurora');
    }
  }

  // Apply granular Theme Studio attributes for pure CSS theming without touching canvas frames
  root.setAttribute('data-nx-theme', deriveThemePreferenceFromStudio(safe));
  root.setAttribute('data-nx-preset', safe.presetId);
  root.setAttribute('data-nx-contrast', safe.contrastMode);
  root.setAttribute('data-nx-bg', safe.backgroundStyle);
  root.setAttribute('data-nx-icon-pack', safe.iconPack);
  root.setAttribute('data-nx-icon-shape', safe.iconShape);
  root.setAttribute('data-nx-accent', safe.accentColor);
  root.setAttribute('data-nx-nav', safe.navStyle);
  root.setAttribute('data-nx-sidebar', safe.sidebarStyle);
  root.setAttribute('data-nx-button', safe.buttonStyle);
  root.setAttribute('data-nx-card', safe.cardStyle);
  root.setAttribute('data-nx-font', safe.typography);

  // Set CSS custom properties
  root.style.setProperty('--nx-accent', accent.primary);
  root.style.setProperty('--nx-accent-2', accent.secondary);
  root.style.setProperty('--nx-accent-soft', accent.soft);
  root.style.setProperty('--nx-accent-ring', accent.ring);
  root.style.setProperty('--nx-font-sans', font.stack);
}

export function getButtonRadiusPx(buttonStyle: ThemeButtonStyle): string {
  switch (buttonStyle) {
    case 'pill':
      return '9999px';
    case 'sharp_outline':
      return '6px';
    case 'soft_flat':
      return '10px';
    case 'rounded_gradient':
    default:
      return '12px';
  }
}

export function getIconShapeClass(iconShape: ThemeIconShape): string {
  switch (iconShape) {
    case 'circle':
      return 'rounded-full';
    case 'sharp':
      return 'rounded-md';
    case 'squircle':
      return 'rounded-2xl';
    case 'rounded':
    default:
      return 'rounded-xl';
  }
}
