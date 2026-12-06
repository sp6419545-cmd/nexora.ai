export interface PwaIconSpec {
  src: string;
  sizes: string;
  type: string;
  purpose: 'any' | 'maskable';
}

export interface PwaShortcutSpec {
  name: string;
  short_name: string;
  description?: string;
  url: string;
  icons: Array<{
    src: string;
    sizes: string;
    type: string;
  }>;
}

export interface NexoraPwaManifestSpec {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: 'standalone' | 'fullscreen' | 'minimal-ui' | 'browser';
  display_override: Array<'standalone' | 'minimal-ui' | 'window-controls-overlay'>;
  orientation: 'any' | 'natural' | 'portrait' | 'landscape';
  theme_color: string;
  background_color: string;
  categories: string[];
  lang: string;
  dir: 'ltr' | 'rtl' | 'auto';
  prefer_related_applications: boolean;
  icons: PwaIconSpec[];
  shortcuts: PwaShortcutSpec[];
}

export const NEXORA_PWA_THEME_COLOR = '#4F46E5';
export const NEXORA_PWA_BACKGROUND_COLOR = '#0B132B';

export const NEXORA_PWA_MANIFEST: NexoraPwaManifestSpec = {
  id: '/',
  name: 'NEXORA AI — All-in-One Learning Platform',
  short_name: 'NEXORA AI',
  description:
    'Premier EdTech platform for Class 8-12, JEE Foundation, JEE Main and Advanced with AI Tutor, AI Studio, Image Pro, Virtual Labs, and Test Series.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  display_override: ['standalone', 'minimal-ui'],
  orientation: 'any',
  theme_color: NEXORA_PWA_THEME_COLOR,
  background_color: NEXORA_PWA_BACKGROUND_COLOR,
  categories: ['education', 'productivity'],
  lang: 'en',
  dir: 'ltr',
  prefer_related_applications: false,
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
  shortcuts: [
    {
      name: 'NEXORA AI Tutor',
      short_name: 'AI Tutor',
      description: 'Open step-by-step AI academic tutor',
      url: '/?view=chatbot',
      icons: [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
      ],
    },
    {
      name: 'AI Study Workspace',
      short_name: 'Workspace',
      description: 'Generate notes, mind maps, and flashcards',
      url: '/?view=workspace',
      icons: [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
      ],
    },
    {
      name: 'Virtual Labs',
      short_name: 'Labs',
      description: 'Open Physics & Chemistry interactive labs',
      url: '/?view=labs',
      icons: [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
      ],
    },
  ],
};

export interface PwaManifestValidationResult {
  valid: boolean;
  errors: string[];
}

export function validatePwaManifestForPwaBuilder(
  manifest: NexoraPwaManifestSpec
): PwaManifestValidationResult {
  const errors: string[] = [];

  if (!manifest.id?.trim()) errors.push('Missing manifest id.');
  if (!manifest.name?.trim()) errors.push('Missing manifest name.');
  if (!manifest.short_name?.trim()) {
    errors.push('Missing manifest short_name.');
  } else if (manifest.short_name.trim().length > 12) {
    errors.push('short_name exceeds 12 characters.');
  }
  if (!manifest.start_url?.startsWith('/')) {
    errors.push('start_url must be a valid root-relative path.');
  }
  if (!manifest.scope?.startsWith('/')) {
    errors.push('scope must be a valid root-relative path.');
  }
  if (manifest.display !== 'standalone') {
    errors.push('display must be standalone for PWABuilder APK packaging.');
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(manifest.theme_color || '')) {
    errors.push('theme_color must be a valid 6-digit hex color.');
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(manifest.background_color || '')) {
    errors.push('background_color must be a valid 6-digit hex color.');
  }

  const has192Any = manifest.icons.some(
    (icon) => icon.sizes === '192x192' && icon.type === 'image/png' && icon.purpose === 'any'
  );
  const has512Any = manifest.icons.some(
    (icon) => icon.sizes === '512x512' && icon.type === 'image/png' && icon.purpose === 'any'
  );
  const has512Maskable = manifest.icons.some(
    (icon) => icon.sizes === '512x512' && icon.type === 'image/png' && icon.purpose === 'maskable'
  );

  if (!has192Any) errors.push('Missing 192x192 PNG icon with purpose "any".');
  if (!has512Any) errors.push('Missing 512x512 PNG icon with purpose "any".');
  if (!has512Maskable) errors.push('Missing 512x512 PNG icon with purpose "maskable".');

  const combinedPurpose = manifest.icons.some((icon) => String(icon.purpose).includes(' '));
  if (combinedPurpose) {
    errors.push('Icons must separate "any" and "maskable" purposes.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

const ALLOWED_SHORTCUT_VIEWS = new Set([
  'dashboard',
  'chatbot',
  'workspace',
  'labs',
  'biolab',
  'mathlab',
  'studio',
  'imagestudio',
  'googleslides',
  'coding',
  'chess',
]);

export function resolveShortcutViewFromSearch(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const view = (params.get('view') || '').trim().toLowerCase();
    if (view && ALLOWED_SHORTCUT_VIEWS.has(view)) {
      return view;
    }
  } catch {
    // Ignore malformed query string
  }
  return null;
}
