import React, { useEffect, useMemo, useState } from 'react';
import {
  Palette,
  Smartphone,
  Sparkles,
  Check,
  RotateCcw,
  Eye,
  Sun,
  Moon,
  Contrast,
  Bot,
  Dna,
  Trophy,
  BookOpen,
  AlertCircle,
  Loader2,
  Sliders,
  Layers,
  Type,
  Layout,
  Square,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type {
  ThemeAccentColor,
  ThemeBackgroundStyle,
  ThemeButtonStyle,
  ThemeCardStyle,
  ThemeContrastMode,
  ThemeIconPack,
  ThemeIconShape,
  ThemeNavStyle,
  ThemeSidebarStyle,
  ThemeStudioConfig,
  ThemeTypography,
} from '../../types';
import {
  ACCENT_COLOR_TOKENS,
  DEFAULT_THEME_STUDIO,
  FONT_FAMILY_TOKENS,
  THEME_COLLECTIONS,
  buildPresetThemeStudio,
  getButtonRadiusPx,
  getIconShapeClass,
} from '../../utils/themeStudioUtils';

function stripTimestamp(cfg: ThemeStudioConfig): Omit<ThemeStudioConfig, 'updatedAtMs'> {
  const { updatedAtMs: _ignored, ...rest } = cfg;
  return rest;
}

function isSameThemeConfig(a: ThemeStudioConfig, b: ThemeStudioConfig): boolean {
  return JSON.stringify(stripTimestamp(a)) === JSON.stringify(stripTimestamp(b));
}

const CONTRAST_OPTIONS: Array<{
  id: ThemeContrastMode;
  label: string;
  desc: string;
  icon: React.ElementType;
}> = [
  { id: 'light', label: 'Light', desc: 'Bright daylight UI', icon: Sun },
  { id: 'dark', label: 'Dark', desc: 'Deep slate night UI', icon: Moon },
  { id: 'amoled', label: 'AMOLED Black', desc: 'True #000000 OLED', icon: Contrast },
];

const BACKGROUND_OPTIONS: Array<{ id: ThemeBackgroundStyle; label: string }> = [
  { id: 'solid', label: 'Clean Solid' },
  { id: 'gradient', label: 'Soft Gradient' },
  { id: 'aurora_mesh', label: 'Aurora Mesh' },
  { id: 'grid_subtle', label: 'Cyber Grid' },
  { id: 'amoled_pure', label: 'Pure AMOLED' },
];

const ICON_PACK_OPTIONS: Array<{ id: ThemeIconPack; label: string }> = [
  { id: 'lucide_crisp', label: 'Crisp Line' },
  { id: 'duotone_glow', label: 'Duotone Glow' },
  { id: 'minimal_line', label: 'Minimal Thin' },
  { id: 'bold_fill', label: 'Bold Fill' },
];

const ICON_SHAPE_OPTIONS: Array<{ id: ThemeIconShape; label: string }> = [
  { id: 'rounded', label: 'Rounded' },
  { id: 'squircle', label: 'Squircle' },
  { id: 'circle', label: 'Circle' },
  { id: 'sharp', label: 'Sharp' },
];

const NAV_STYLE_OPTIONS: Array<{ id: ThemeNavStyle; label: string }> = [
  { id: 'glass', label: 'Frosted Glass' },
  { id: 'solid', label: 'Solid Bar' },
  { id: 'floating', label: 'Floating Pill' },
  { id: 'minimal_border', label: 'Crisp Border' },
];

const SIDEBAR_STYLE_OPTIONS: Array<{ id: ThemeSidebarStyle; label: string }> = [
  { id: 'classic', label: 'Classic Clean' },
  { id: 'compact_rail', label: 'Compact Rail' },
  { id: 'tinted', label: 'Accent Tinted' },
  { id: 'elevated_glass', label: 'Elevated Glass' },
];

const BUTTON_STYLE_OPTIONS: Array<{ id: ThemeButtonStyle; label: string }> = [
  { id: 'rounded_gradient', label: 'Gradient' },
  { id: 'pill', label: 'Full Pill' },
  { id: 'soft_flat', label: 'Soft Flat' },
  { id: 'sharp_outline', label: 'Crisp Outline' },
];

const CARD_STYLE_OPTIONS: Array<{ id: ThemeCardStyle; label: string }> = [
  { id: 'elevated', label: 'Elevated' },
  { id: 'glass', label: 'Translucent Glass' },
  { id: 'flat_bordered', label: 'Flat 1px Rule' },
  { id: 'neon_outline', label: 'Accent Glow' },
];

export const ThemeStudioPanel: React.FC = () => {
  const {
    themeStudio,
    setPreviewThemeStudio,
    saveThemeStudio,
    resetThemeStudio,
    isAuthenticated,
  } = useApp();

  const [draft, setDraft] = useState<ThemeStudioConfig>(themeStudio);
  const [activeTab, setActiveTab] = useState<'collections' | 'customize'>('collections');
  const [liveAppPreview, setLiveAppPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasUnsavedChanges = useMemo(
    () => !isSameThemeConfig(draft, themeStudio),
    [draft, themeStudio]
  );
  const isDefaultConfig = useMemo(
    () => isSameThemeConfig(draft, DEFAULT_THEME_STUDIO),
    [draft]
  );

  // Sync draft when saved themeStudio changes externally (e.g. account switch or Navbar quick cycle)
  useEffect(() => {
    setDraft(themeStudio);
  }, [themeStudio]);

  // Apply optional live-app preview ONLY when toggled on and changes exist
  useEffect(() => {
    if (liveAppPreview && hasUnsavedChanges) {
      setPreviewThemeStudio(draft);
    } else {
      setPreviewThemeStudio(null);
    }
  }, [liveAppPreview, hasUnsavedChanges, draft, setPreviewThemeStudio]);

  // Ensure navigating away from Settings never leaves unapplied live preview active
  useEffect(() => {
    return () => {
      setPreviewThemeStudio(null);
    };
  }, [setPreviewThemeStudio]);

  const handleSelectCollection = (presetId: ThemeStudioConfig['presetId']) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setDraft(buildPresetThemeStudio(presetId));
  };

  const updateDraftField = <K extends keyof ThemeStudioConfig>(
    key: K,
    value: ThemeStudioConfig[K]
  ) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setDraft((prev) => ({
      ...prev,
      presetId: 'custom',
      [key]: value,
      ...(key === 'contrastMode' && value === 'amoled'
        ? { backgroundStyle: 'amoled_pure' }
        : key === 'contrastMode' &&
          value === 'light' &&
          prev.backgroundStyle === 'amoled_pure'
        ? { backgroundStyle: 'solid' }
        : {}),
      updatedAtMs: Date.now(),
    }));
  };

  const handleApplyTheme = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      setPreviewThemeStudio(null);
      setLiveAppPreview(false);
      const res = await saveThemeStudio(draft);
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.persistedToFirestore) {
        setStatusMsg('Theme applied and saved securely to your account profile.');
      } else {
        setStatusMsg('Theme applied for your current session. Sign in to sync across devices.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      setPreviewThemeStudio(null);
      setLiveAppPreview(false);
      const res = await resetThemeStudio();
      setDraft(DEFAULT_THEME_STUDIO);
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setStatusMsg('Theme restored to NEXORA Default.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardDraft = () => {
    setPreviewThemeStudio(null);
    setLiveAppPreview(false);
    setDraft(themeStudio);
    setErrorMsg(null);
    setStatusMsg('Preview discarded. Active theme unchanged.');
  };

  const accent = ACCENT_COLOR_TOKENS[draft.accentColor] || ACCENT_COLOR_TOKENS.indigo;
  const font = FONT_FAMILY_TOKENS[draft.typography] || FONT_FAMILY_TOKENS.plus_jakarta;
  const iconShapeCls = getIconShapeClass(draft.iconShape);
  const buttonRadius = getButtonRadiusPx(draft.buttonStyle);

  const isLightPreview = draft.contrastMode === 'light';
  const isAmoledPreview =
    draft.contrastMode === 'amoled' || draft.backgroundStyle === 'amoled_pure';

  const phoneBackgroundStyle = useMemo<React.CSSProperties>(() => {
    if (isAmoledPreview) {
      return { backgroundColor: '#000000' };
    }
    if (isLightPreview) {
      if (draft.backgroundStyle === 'aurora_mesh') {
        return {
          backgroundColor: '#f8fafc',
          backgroundImage: `radial-gradient(circle at 18% 12%, ${accent.soft}, transparent 60%), radial-gradient(circle at 82% 86%, rgba(16,185,129,0.14), transparent 55%)`,
        };
      }
      if (draft.backgroundStyle === 'grid_subtle') {
        return {
          backgroundColor: '#f8fafc',
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.14) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        };
      }
      if (draft.backgroundStyle === 'gradient') {
        return {
          background: `linear-gradient(155deg, #ffffff 0%, ${accent.soft} 100%)`,
        };
      }
      return { backgroundColor: '#f8fafc' };
    }

    // Dark variations
    if (draft.backgroundStyle === 'aurora_mesh') {
      return {
        backgroundColor: '#050a1e',
        backgroundImage: `radial-gradient(circle at 20% 12%, ${accent.ring}, transparent 55%), radial-gradient(circle at 82% 85%, rgba(20,184,166,0.22), transparent 60%)`,
      };
    }
    if (draft.backgroundStyle === 'grid_subtle') {
      return {
        backgroundColor: '#050814',
        backgroundImage: `radial-gradient(circle at 50% 0%, ${accent.soft}, transparent 62%), linear-gradient(to right, rgba(148,163,184,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.09) 1px, transparent 1px)`,
        backgroundSize: '100% 100%, 18px 18px, 18px 18px',
      };
    }
    if (draft.backgroundStyle === 'gradient') {
      return {
        background: `linear-gradient(160deg, #060b1d 0%, #0f172a 65%, ${accent.soft} 100%)`,
      };
    }
    return { backgroundColor: '#0b1220' };
  }, [accent.ring, accent.soft, draft.backgroundStyle, isAmoledPreview, isLightPreview]);

  const phoneCardStyle = useMemo<React.CSSProperties>(() => {
    const baseBg = isAmoledPreview
      ? '#090a10'
      : isLightPreview
      ? draft.cardStyle === 'glass'
        ? 'rgba(255,255,255,0.78)'
        : '#ffffff'
      : draft.cardStyle === 'glass'
      ? 'rgba(15, 23, 42, 0.72)'
      : '#111827';

    return {
      backgroundColor: baseBg,
      borderColor:
        draft.cardStyle === 'neon_outline'
          ? accent.primary
          : isLightPreview
          ? 'rgba(148,163,184,0.26)'
          : 'rgba(148,163,184,0.18)',
      boxShadow:
        draft.cardStyle === 'neon_outline'
          ? `0 0 0 1px ${accent.ring}, 0 8px 20px -10px ${accent.ring}`
          : draft.cardStyle === 'elevated'
          ? isLightPreview
            ? '0 8px 18px -10px rgba(15,23,42,0.16)'
            : '0 8px 20px -10px rgba(0,0,0,0.65)'
          : 'none',
    };
  }, [accent.primary, accent.ring, draft.cardStyle, isAmoledPreview, isLightPreview]);

  const activeCollectionName =
    THEME_COLLECTIONS.find((c) => c.id === draft.presetId)?.name ||
    (draft.presetId === 'default' ? 'NEXORA Default' : 'Custom Studio');

  return (
    <section
      data-testid="theme-studio-panel"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
    >
      {/* Header & Action Toolbar */}
      <div className="flex flex-col gap-3.5 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
              <Palette className="w-4 h-4" />
              <span>NEXORA THEME STUDIO</span>
            </span>
            <span
              data-testid="theme-studio-badge"
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                hasUnsavedChanges
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {hasUnsavedChanges ? 'Previewing Draft' : `Active: ${activeCollectionName}`}
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
            Mobile-Style Theme Store &amp; Live Customization
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Preview curated themes, icon packs, backgrounds, navigation styles, and fonts live before applying to your account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasUnsavedChanges && (
            <button
              type="button"
              data-testid="theme-studio-live-preview-toggle"
              onClick={() => setLiveAppPreview((v) => !v)}
              aria-pressed={liveAppPreview}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer min-h-[40px] ${
                liveAppPreview
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 text-indigo-700 dark:text-indigo-300'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{liveAppPreview ? 'Live App Preview On' : 'Preview Live App'}</span>
            </button>
          )}

          {hasUnsavedChanges && (
            <button
              type="button"
              data-testid="theme-studio-discard"
              onClick={handleDiscardDraft}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer min-h-[40px]"
            >
              <span>Discard</span>
            </button>
          )}

          <button
            type="button"
            data-testid="theme-studio-reset"
            onClick={() => void handleResetDefault()}
            disabled={saving || (isDefaultConfig && !hasUnsavedChanges)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer min-h-[40px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Default</span>
          </button>

          <button
            type="button"
            data-testid="theme-studio-apply"
            onClick={() => void handleApplyTheme()}
            disabled={saving || !hasUnsavedChanges}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition-colors disabled:opacity-50 cursor-pointer min-h-[40px]"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{saving ? 'Applying...' : 'Apply Theme'}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Live Interactive Phone Preview + Store/Studio Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Live Interactive Smartphone Preview */}
        <div className="xl:col-span-5 flex flex-col items-center">
          <div className="w-full max-w-[300px] space-y-2.5">
            <div className="flex items-center justify-between px-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-indigo-500" />
                <span>Interactive Theme Preview</span>
              </span>
              <span className="uppercase tracking-wider text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400">
                {draft.contrastMode}
              </span>
            </div>

            <div
              data-testid="theme-studio-phone-preview"
              style={{ ...phoneBackgroundStyle, fontFamily: font.stack }}
              className={`relative rounded-[28px] border-[5px] p-3 transition-all duration-300 shadow-xl overflow-hidden ${
                isLightPreview
                  ? 'border-slate-800 text-slate-900'
                  : 'border-slate-700 text-slate-100'
              }`}
            >
              {/* Status Bar + Notch */}
              <div className="flex items-center justify-between px-2 pb-2 text-[10px] font-bold opacity-80">
                <span>9:41</span>
                <div className="w-16 h-3 rounded-full bg-black/80 mx-auto" />
                <span>5G</span>
              </div>

              {/* Mini Top Header adapting to navStyle */}
              <div
                style={{
                  backgroundColor:
                    draft.navStyle === 'solid'
                      ? isAmoledPreview
                        ? '#090a10'
                        : isLightPreview
                        ? '#ffffff'
                        : '#0f172a'
                      : isLightPreview
                      ? 'rgba(255,255,255,0.82)'
                      : 'rgba(15,23,42,0.78)',
                  borderColor:
                    draft.navStyle === 'minimal_border'
                      ? accent.primary
                      : isLightPreview
                      ? 'rgba(148,163,184,0.28)'
                      : 'rgba(148,163,184,0.18)',
                }}
                className={`flex items-center justify-between px-2.5 py-2 border mb-2.5 ${
                  draft.navStyle === 'floating'
                    ? 'rounded-2xl shadow-sm'
                    : draft.navStyle === 'minimal_border'
                    ? 'rounded-lg border-b-2'
                    : 'rounded-xl'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{
                      background: `linear-gradient(135deg, ${accent.primary}, ${accent.secondary})`,
                    }}
                    className={`w-6 h-6 ${iconShapeCls} flex items-center justify-center text-white shrink-0`}
                  >
                    <Sparkles className="w-3 h-3" />
                  </span>
                  <div className="leading-tight truncate">
                    <p className="text-[11px] font-extrabold truncate">NEXORA AI</p>
                    <p className="text-[9px] opacity-65">
                      {SIDEBAR_STYLE_OPTIONS.find((s) => s.id === draft.sidebarStyle)?.label}
                    </p>
                  </div>
                </div>
                <span
                  style={{ backgroundColor: accent.soft, color: accent.primary }}
                  className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold shrink-0"
                >
                  2,450 XP
                </span>
              </div>

              {/* Mini Sidebar Preview Strip + Content */}
              <div className="flex gap-2">
                <div
                  style={{
                    backgroundColor:
                      draft.sidebarStyle === 'tinted'
                        ? accent.soft
                        : isAmoledPreview
                        ? '#08090f'
                        : isLightPreview
                        ? 'rgba(255,255,255,0.75)'
                        : 'rgba(15,23,42,0.7)',
                    borderColor: isLightPreview
                      ? 'rgba(148,163,184,0.22)'
                      : 'rgba(148,163,184,0.15)',
                  }}
                  className={`border rounded-xl p-1.5 flex flex-col items-center gap-2 shrink-0 ${
                    draft.sidebarStyle === 'compact_rail' ? 'w-8' : 'w-10'
                  }`}
                >
                  {[Bot, Dna, Trophy, BookOpen].map((IconItem, idx) => (
                    <span
                      key={idx}
                      style={
                        idx === 0
                          ? { backgroundColor: accent.primary, color: '#ffffff' }
                          : draft.iconPack === 'duotone_glow'
                          ? { backgroundColor: accent.soft, color: accent.primary }
                          : undefined
                      }
                      className={`w-6 h-6 ${iconShapeCls} flex items-center justify-center ${
                        idx === 0 ? '' : 'opacity-75'
                      }`}
                    >
                      <IconItem
                        className="w-3.5 h-3.5"
                        strokeWidth={
                          draft.iconPack === 'minimal_line'
                            ? 1.5
                            : draft.iconPack === 'bold_fill'
                            ? 2.4
                            : 2
                        }
                      />
                    </span>
                  ))}
                </div>

                <div className="flex-1 min-w-0 space-y-2.5">
                  {/* Mock App Icons Grid */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: 'Tutor', Icon: Bot },
                      { label: 'Bio', Icon: Dna },
                      { label: 'Pitch', Icon: Trophy },
                      { label: 'Notes', Icon: BookOpen },
                    ].map(({ label, Icon }) => (
                      <div key={label} className="flex flex-col items-center gap-1">
                        <div
                          style={{
                            background:
                              draft.iconPack === 'bold_fill'
                                ? `linear-gradient(135deg, ${accent.primary}, ${accent.secondary})`
                                : draft.iconPack === 'duotone_glow'
                                ? accent.soft
                                : isLightPreview
                                ? '#ffffff'
                                : 'rgba(30,41,59,0.85)',
                            color:
                              draft.iconPack === 'bold_fill'
                                ? '#ffffff'
                                : accent.primary,
                            border:
                              draft.iconPack === 'minimal_line'
                                ? `1px solid ${accent.ring}`
                                : '1px solid transparent',
                          }}
                          className={`w-9 h-9 ${iconShapeCls} flex items-center justify-center shadow-xs`}
                        >
                          <Icon
                            className="w-4 h-4"
                            strokeWidth={
                              draft.iconPack === 'minimal_line'
                                ? 1.5
                                : draft.iconPack === 'bold_fill'
                                ? 2.4
                                : 2
                            }
                          />
                        </div>
                        <span className="text-[9px] font-semibold opacity-80 truncate">
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Mock Study Card */}
                  <div
                    style={phoneCardStyle}
                    className="rounded-2xl border p-2.5 space-y-2 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold truncate">
                        ICSE Physics • Optics
                      </span>
                      <span
                        style={{ color: accent.primary }}
                        className="text-[9px] font-extrabold shrink-0"
                      >
                        86%
                      </span>
                    </div>
                    <p className="text-[10px] opacity-70 leading-snug">
                      {FONT_FAMILY_TOKENS[draft.typography].label} • {activeCollectionName}
                    </p>
                    <div
                      className={`h-1.5 w-full rounded-full overflow-hidden ${
                        isLightPreview ? 'bg-slate-200' : 'bg-slate-800'
                      }`}
                    >
                      <div
                        style={{
                          width: '74%',
                          background: `linear-gradient(90deg, ${accent.primary}, ${accent.secondary})`,
                        }}
                        className="h-full rounded-full"
                      />
                    </div>
                    <div
                      style={{
                        borderRadius: buttonRadius,
                        background:
                          draft.buttonStyle === 'soft_flat'
                            ? accent.primary
                            : draft.buttonStyle === 'sharp_outline'
                            ? 'transparent'
                            : `linear-gradient(135deg, ${accent.primary}, ${accent.secondary})`,
                        color:
                          draft.buttonStyle === 'sharp_outline' ? accent.primary : '#ffffff',
                        border:
                          draft.buttonStyle === 'sharp_outline'
                            ? `1.5px solid ${accent.primary}`
                            : 'none',
                      }}
                      className="w-full py-1.5 text-center text-[10px] font-extrabold tracking-wide"
                    >
                      Continue Chapter →
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Theme Collections Store & Granular Customizer */}
        <div className="xl:col-span-7 space-y-4">
          {/* Store Mode Tabs */}
          <div
            role="tablist"
            aria-label="Theme Studio Sections"
            className="inline-flex w-full sm:w-auto p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'collections'}
              data-testid="theme-tab-collections"
              onClick={() => setActiveTab('collections')}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                activeTab === 'collections'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Collections ({THEME_COLLECTIONS.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'customize'}
              data-testid="theme-tab-customize"
              onClick={() => setActiveTab('customize')}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                activeTab === 'customize'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Customize Studio</span>
            </button>
          </div>

          {activeTab === 'collections' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {THEME_COLLECTIONS.map((col) => {
                const selected = draft.presetId === col.id;
                const active = themeStudio.presetId === col.id;
                return (
                  <button
                    key={col.id}
                    type="button"
                    data-testid={`theme-collection-${col.id}`}
                    onClick={() => handleSelectCollection(col.id)}
                    aria-pressed={selected}
                    className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-2.5 min-h-[100px] ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {col.previewSwatches.map((hex, i) => (
                          <span
                            key={i}
                            style={{ backgroundColor: hex }}
                            className="w-4 h-4 rounded-full border border-white/60 dark:border-slate-700 shadow-xs shrink-0"
                          />
                        ))}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                          active
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {active ? 'Active' : col.badge}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                        {col.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                        {col.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Contrast Mode */}
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Contrast className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Contrast Mode</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {CONTRAST_OPTIONS.map(({ id, label, desc, icon: Icon }) => {
                    const selected = draft.contrastMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-testid={`theme-contrast-${id}`}
                        onClick={() => updateDraftField('contrastMode', id)}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer min-h-[44px] ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{label}</span>
                        </div>
                        <p className="text-[10px] opacity-70 mt-0.5 truncate">{desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Accent Color */}
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Accent Color</span>
                </p>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {(Object.keys(ACCENT_COLOR_TOKENS) as ThemeAccentColor[]).map((colorKey) => {
                    const tok = ACCENT_COLOR_TOKENS[colorKey];
                    const selected = draft.accentColor === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        data-testid={`theme-accent-${colorKey}`}
                        onClick={() => updateDraftField('accentColor', colorKey)}
                        title={tok.label}
                        aria-label={`Accent ${tok.label}`}
                        aria-pressed={selected}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span
                          style={{ backgroundColor: tok.swatch }}
                          className="w-5 h-5 rounded-full border border-white/60 shadow-xs flex items-center justify-center text-white"
                        >
                          {selected && <Check className="w-3 h-3" />}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-full">
                          {tok.label.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* App Background & Card Surface */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-500" />
                    <span>App Background</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {BACKGROUND_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`theme-bg-${opt.id}`}
                        onClick={() => updateDraftField('backgroundStyle', opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          draft.backgroundStyle === opt.id
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Square className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Card Surface</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {CARD_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`theme-card-${opt.id}`}
                        onClick={() => updateDraftField('cardStyle', opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          draft.cardStyle === opt.id
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Icon Pack & Icon Shape */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    Icon Pack Style
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ICON_PACK_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`theme-icon-pack-${opt.id}`}
                        onClick={() => updateDraftField('iconPack', opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          draft.iconPack === opt.id
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    Icon Tile Shape
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ICON_SHAPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`theme-icon-shape-${opt.id}`}
                        onClick={() => updateDraftField('iconShape', opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          draft.iconShape === opt.id
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Navigation Bar & Sidebar Style */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Layout className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Navigation Bar Style</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {NAV_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`theme-nav-${opt.id}`}
                        onClick={() => updateDraftField('navStyle', opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          draft.navStyle === opt.id
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    Sidebar Style
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SIDEBAR_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`theme-sidebar-${opt.id}`}
                        onClick={() => updateDraftField('sidebarStyle', opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          draft.sidebarStyle === opt.id
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Button Style & Typography */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    Button Shape &amp; Fill
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {BUTTON_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`theme-button-${opt.id}`}
                        onClick={() => updateDraftField('buttonStyle', opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          draft.buttonStyle === opt.id
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Typography</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(FONT_FAMILY_TOKENS) as ThemeTypography[]).map((fontKey) => (
                      <button
                        key={fontKey}
                        type="button"
                        data-testid={`theme-font-${fontKey}`}
                        onClick={() => updateDraftField('typography', fontKey)}
                        style={{ fontFamily: FONT_FAMILY_TOKENS[fontKey].stack }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          draft.typography === fontKey
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {FONT_FAMILY_TOKENS[fontKey].label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Account Isolation & Persistence Note */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {isAuthenticated
                ? 'Saved strictly to your Google account profile (never shared across students).'
                : 'Guest preview theme stays isolated from signed-in accounts.'}
            </span>
            <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">
              {FONT_FAMILY_TOKENS[draft.typography].label} · {accent.label}
            </span>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && !errorMsg && (
        <div
          role="status"
          data-testid="settings-theme-status"
          className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
    </section>
  );
};
