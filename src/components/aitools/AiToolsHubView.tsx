import React, { useMemo, useState } from 'react';
import {
  Search,
  Star,
  ExternalLink,
  Sparkles,
  LayoutGrid,
  Grid3X3,
  Clock,
  X,
  ArrowUpRight,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AI_TOOL_CATEGORIES } from '../../data/aiToolsCatalog';
import { AiToolCardTheme, AiToolCategory, AiToolItem } from '../../types';
import {
  filterAiTools,
  formatOfficialHostLabel,
} from '../../utils/aiToolsUtils';
import { AiToolBrandLogo } from './AiToolBrandLogo';

type FilterTab = 'All' | 'Favourites' | AiToolCategory;

interface ThemeSurfaceStyle {
  cardClass: string;
  isLight: boolean;
  accentGlow: string;
  codeBackdrop?: boolean;
  auroraSky?: boolean;
  botanicalAurora?: boolean;
}

function getThemeSurface(theme: AiToolCardTheme): ThemeSurfaceStyle {
  switch (theme) {
    case 'light_white':
      return {
        cardClass:
          'bg-white text-slate-900 border-white/80 shadow-[0_14px_34px_rgba(15,23,42,0.28)]',
        isLight: true,
        accentGlow: 'group-hover:shadow-[0_20px_48px_rgba(255,255,255,0.22)]',
      };
    case 'magenta':
      return {
        cardClass:
          'bg-gradient-to-br from-[#d91b8e] via-[#c0137e] to-[#7c0a57] text-white border-pink-400/35',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(217,27,142,0.38)]',
      };
    case 'aurora_sky':
      return {
        cardClass:
          'bg-[#0a1329] text-white border-cyan-400/30',
        isLight: false,
        auroraSky: true,
        accentGlow: 'group-hover:shadow-[0_18px_42px_rgba(56,189,248,0.28)]',
      };
    case 'emerald':
      return {
        cardClass:
          'bg-gradient-to-br from-[#23776c] via-[#175e56] to-[#0f3d39] text-white border-emerald-400/35',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(20,184,166,0.34)]',
      };
    case 'navy':
      return {
        cardClass:
          'bg-gradient-to-br from-[#103880] via-[#0c275e] to-[#071840] text-white border-blue-400/30',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(59,130,246,0.32)]',
      };
    case 'gold':
      return {
        cardClass:
          'bg-gradient-to-br from-[#facc15] via-[#eab308] to-[#ca8a04] text-slate-950 border-yellow-300/60',
        isLight: true,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(250,204,21,0.32)]',
      };
    case 'crimson':
      return {
        cardClass:
          'bg-gradient-to-br from-[#f8fafc] via-[#fff7ed] to-[#ffedd5] text-slate-900 border-orange-300/60',
        isLight: true,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(249,115,22,0.28)]',
      };
    case 'aurora_dark':
      return {
        cardClass:
          'bg-gradient-to-br from-[#0c1124] via-[#131936] to-[#1a1333] text-white border-indigo-400/30',
        isLight: false,
        botanicalAurora: true,
        accentGlow: 'group-hover:shadow-[0_18px_45px_rgba(129,140,248,0.32)]',
      };
    case 'matrix_dark':
      return {
        cardClass:
          'bg-gradient-to-br from-[#0e1222] via-[#121629] to-[#090c17] text-white border-slate-600/40',
        isLight: false,
        codeBackdrop: true,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(99,102,241,0.24)]',
      };
    case 'amber':
      return {
        cardClass:
          'bg-gradient-to-br from-[#9a4626] via-[#7c341a] to-[#471c0d] text-white border-orange-400/30',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(249,115,22,0.28)]',
      };
    case 'slate_cyan':
      return {
        cardClass:
          'bg-gradient-to-br from-[#134e5e] via-[#0e3946] to-[#08222b] text-white border-cyan-400/30',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(34,211,238,0.28)]',
      };
    case 'cobalt':
      return {
        cardClass:
          'bg-gradient-to-br from-[#1d4ed8] via-[#1e40af] to-[#172554] text-white border-blue-400/35',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(59,130,246,0.35)]',
      };
    case 'indigo':
      return {
        cardClass:
          'bg-gradient-to-br from-[#3730a3] via-[#312e81] to-[#1e1b4b] text-white border-indigo-400/35',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(99,102,241,0.34)]',
      };
    case 'violet':
      return {
        cardClass:
          'bg-gradient-to-br from-[#6d28d9] via-[#5b21b6] to-[#2e1065] text-white border-purple-400/35',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(168,85,247,0.34)]',
      };
    case 'obsidian':
      return {
        cardClass:
          'bg-gradient-to-br from-[#18181b] via-[#09090b] to-[#000000] text-white border-white/15',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(255,255,255,0.14)]',
      };
    case 'graphite':
    default:
      return {
        cardClass:
          'bg-gradient-to-br from-[#1e293b] via-[#0f172a] to-[#020617] text-white border-slate-500/30',
        isLight: false,
        accentGlow: 'group-hover:shadow-[0_18px_40px_rgba(148,163,184,0.22)]',
      };
  }
}

export const AiToolsHubView: React.FC = () => {
  const {
    aiTools,
    favouriteAiToolIds,
    recentAiToolIds,
    toggleFavouriteAiTool,
    recordRecentAiTool,
    clearRecentAiTools,
    isAdmin,
    setActiveView,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FilterTab>('All');
  const [viewMode, setViewMode] = useState<'bento' | 'all'>('bento');
  const [searchFocused, setSearchFocused] = useState(false);

  const filteredTools = useMemo(
    () =>
      filterAiTools(aiTools, {
        query: searchQuery,
        category: selectedCategory,
        favouriteIds: favouriteAiToolIds,
      }),
    [aiTools, searchQuery, selectedCategory, favouriteAiToolIds]
  );

  const recentTools = useMemo(() => {
    const map = new Map(aiTools.map((t) => [t.id, t]));
    return recentAiToolIds
      .map((id) => map.get(id))
      .filter((t): t is AiToolItem => Boolean(t && !t.isDeleted));
  }, [aiTools, recentAiToolIds]);

  const showSignatureBento =
    viewMode === 'bento' &&
    selectedCategory === 'All' &&
    !searchQuery.trim() &&
    filteredTools.length > 0;

  // Deterministic Bento slot assignment matching reference image visual flow
  const bentoSlots = useMemo(() => {
    if (!showSignatureBento) return null;
    const byId = new Map(filteredTools.map((t) => [t.id, t]));
    const consumed = new Set<string>();
    const pick = (id: string, fallbackIndex: number): AiToolItem | undefined => {
      const exact = byId.get(id);
      if (exact && !consumed.has(exact.id)) {
        consumed.add(exact.id);
        return exact;
      }
      const next = filteredTools.find((t) => !consumed.has(t.id) && filteredTools.indexOf(t) >= fallbackIndex)
        || filteredTools.find((t) => !consumed.has(t.id));
      if (next) consumed.add(next.id);
      return next;
    };

    const copilot = pick('copilot', 0);
    const canva = pick('canva', 1);
    const dalle = pick('dalle', 2);
    const chatgpt = pick('chatgpt', 3);
    const frase = pick('frase', 4);
    const huggingface = pick('huggingface', 5);
    const firefly = pick('firefly', 6);
    const claude = pick('claude', 7);
    const perplexity = pick('perplexity', 8);
    const gemini = pick('gemini', 9);
    const githubCopilot = pick('github_copilot', 10);
    const remaining = filteredTools.filter((t) => !consumed.has(t.id));

    return {
      copilot,
      canva,
      dalle,
      chatgpt,
      frase,
      huggingface,
      firefly,
      claude,
      perplexity,
      gemini,
      githubCopilot,
      remaining,
    };
  }, [showSignatureBento, filteredTools]);

  const renderToolCard = (
    tool: AiToolItem,
    opts?: {
      layoutClass?: string;
      compact?: boolean;
      variant?: 'horizontal' | 'hero-tall' | 'square' | 'wide-banner';
    }
  ) => {
    const style = getThemeSurface(tool.theme);
    const isFav = favouriteAiToolIds.includes(tool.id);
    const hostLabel = formatOfficialHostLabel(tool.officialUrl);
    const variant = opts?.variant || 'square';

    return (
      <div
        key={tool.id}
        data-testid={`ai-tool-card-${tool.id}`}
        className={`group relative rounded-2xl border overflow-hidden transition-all duration-300 hover:-translate-y-1 ${style.cardClass} ${style.accentGlow} ${opts?.layoutClass || 'min-h-[146px]'}`}
      >
        {/* Atmospheric Decorative Artwork Layers (matches reference aurora / code / wave backdrops) */}
        {style.auroraSky && (
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -top-6 -left-6 w-40 h-28 rounded-full bg-cyan-400/35 blur-2xl" />
            <div className="absolute top-0 right-0 w-44 h-32 rounded-full bg-purple-500/35 blur-2xl" />
            <div className="absolute -bottom-8 inset-x-4 h-20 rounded-full bg-emerald-400/25 blur-xl" />
          </div>
        )}

        {style.botanicalAurora && (
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
            <div className="absolute -left-10 bottom-0 w-48 h-44 rounded-full bg-indigo-500/25 blur-2xl" />
            <div className="absolute right-6 top-0 w-44 h-36 rounded-full bg-purple-500/20 blur-2xl" />
            <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-indigo-400/40 to-transparent" />
          </div>
        )}

        {style.codeBackdrop && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-20 font-mono text-[9px] leading-relaxed text-indigo-300/80 p-3 select-none overflow-hidden"
          >
            <div>const assist = await copilot.suggest(ctx);</div>
            <div>function solveICSE(equation: string) {'{'}</div>
            <div>&nbsp;&nbsp;return verifyProof(equation);</div>
            <div>{'}'}</div>
            <div>export async function syncWorkspace()</div>
          </div>
        )}

        {/* Sibling Favourite Toggle Button (never nested inside <a>) */}
        <button
          type="button"
          onClick={() => toggleFavouriteAiTool(tool.id)}
          aria-label={isFav ? `Remove ${tool.name} from favourites` : `Save ${tool.name} to favourites`}
          aria-pressed={isFav}
          title={isFav ? 'Remove from Favourites' : 'Save to Favourites'}
          className={`absolute top-2.5 right-2.5 z-20 p-2 rounded-xl transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
            isFav
              ? 'bg-amber-400 text-slate-950 shadow-md'
              : style.isLight
              ? 'bg-slate-900/10 hover:bg-slate-900/20 text-slate-700'
              : 'bg-black/25 hover:bg-black/45 text-white/80 hover:text-white'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-slate-950' : ''}`} />
        </button>

        {/* Semantic Primary Launcher Link (Opens Official App / Browser Website) */}
        <a
          href={tool.officialUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => recordRecentAiTool(tool.id)}
          aria-label={`Open ${tool.name} official website (${hostLabel})`}
          className={`relative z-10 flex h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400 ${
            variant === 'horizontal'
              ? 'flex-row items-center justify-between gap-4 px-5 py-4 pr-12'
              : variant === 'wide-banner'
              ? 'flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 pr-12'
              : variant === 'hero-tall'
              ? 'flex-col items-center justify-center text-center gap-3 p-5 pt-9'
              : 'flex-col justify-between gap-3 p-4 pt-4 pr-11'
          }`}
        >
          {variant === 'horizontal' ? (
            <>
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 ${
                    style.isLight ? 'bg-slate-100/90' : 'bg-white/10 backdrop-blur-xs'
                  }`}
                >
                  <AiToolBrandLogo
                    logoKey={tool.logoKey}
                    logoUrl={tool.logoUrl}
                    name={tool.name}
                    sizeClass="w-7 h-7"
                    onDarkSurface={!style.isLight}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-sm sm:text-base tracking-tight truncate">
                      {tool.name}
                    </h3>
                    {tool.badgeText && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          style.isLight
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white/20 text-white'
                        }`}
                      >
                        {tool.badgeText}
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-[11px] truncate ${
                      style.isLight ? 'text-slate-600' : 'text-white/75'
                    }`}
                  >
                    {hostLabel} • {tool.category}
                  </p>
                </div>
              </div>
              <ArrowUpRight
                className={`w-4 h-4 shrink-0 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all ${
                  style.isLight ? 'text-slate-700' : 'text-white'
                }`}
              />
            </>
          ) : variant === 'wide-banner' ? (
            <>
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105 ${
                    style.isLight ? 'bg-slate-100' : 'bg-white/10 backdrop-blur-md border border-white/10'
                  }`}
                >
                  <AiToolBrandLogo
                    logoKey={tool.logoKey}
                    logoUrl={tool.logoUrl}
                    name={tool.name}
                    sizeClass="w-8 h-8 sm:w-9 sm:h-9"
                    onDarkSurface={!style.isLight}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-extrabold text-base sm:text-lg tracking-tight">
                      {tool.name}
                    </h3>
                    {tool.badgeText && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-slate-900 shadow-xs">
                        {tool.badgeText}
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-xs line-clamp-2 ${
                      style.isLight ? 'text-slate-600' : 'text-slate-200/85'
                    }`}
                  >
                    {tool.description}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold shrink-0 opacity-80 group-hover:opacity-100">
                <span>{hostLabel}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </div>
            </>
          ) : variant === 'hero-tall' ? (
            <>
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 ${
                  style.isLight ? 'bg-slate-100' : 'bg-white/15 backdrop-blur-xs'
                }`}
              >
                <AiToolBrandLogo
                  logoKey={tool.logoKey}
                  logoUrl={tool.logoUrl}
                  name={tool.name}
                  sizeClass="w-9 h-9"
                  onDarkSurface={!style.isLight}
                />
              </div>
              <div className="space-y-1">
                <h3 className="font-extrabold text-base tracking-tight">{tool.name}</h3>
                <p
                  className={`text-[11px] line-clamp-2 leading-relaxed ${
                    style.isLight ? 'text-slate-600' : 'text-white/80'
                  }`}
                >
                  {tool.description}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold pt-1 ${
                  style.isLight ? 'text-slate-700' : 'text-white/90'
                }`}
              >
                <span>Open</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 ${
                    style.isLight ? 'bg-slate-900/10' : 'bg-white/12 backdrop-blur-xs'
                  }`}
                >
                  <AiToolBrandLogo
                    logoKey={tool.logoKey}
                    logoUrl={tool.logoUrl}
                    name={tool.name}
                    sizeClass="w-6 h-6"
                    onDarkSurface={!style.isLight}
                  />
                </div>
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-extrabold text-sm sm:text-[15px] tracking-tight leading-snug">
                    {tool.name}
                  </h3>
                  {tool.badgeText && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                        style.isLight ? 'bg-indigo-600 text-white' : 'bg-white/20 text-white'
                      }`}
                    >
                      {tool.badgeText}
                    </span>
                  )}
                </div>
                <p
                  className={`text-[11px] font-semibold truncate ${
                    style.isLight ? 'text-slate-700/80' : 'text-white/70'
                  }`}
                >
                  {tool.category}
                </p>
                {!opts?.compact && (
                  <p
                    className={`text-xs leading-relaxed line-clamp-2 pt-0.5 ${
                      style.isLight ? 'text-slate-800/85' : 'text-white/80'
                    }`}
                  >
                    {tool.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-bold">
                <span
                  className={`truncate ${
                    style.isLight ? 'text-slate-700/80' : 'text-white/75'
                  }`}
                >
                  {hostLabel}
                </span>
                <span className="inline-flex items-center gap-1 shrink-0 group-hover:translate-x-0.5 transition-transform">
                  <span>Launch</span>
                  <ExternalLink className="w-3 h-3" />
                </span>
              </div>
            </>
          )}
        </a>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Main Dark Glassmorphic Stage (Purple, Blue & Black Gradient inspired by reference) */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#060711] via-[#0d1025] to-[#170c2b] border border-indigo-500/25 shadow-[0_24px_80px_rgba(7,9,26,0.65)] p-5 sm:p-8 lg:p-10 text-white">
        {/* Ambient Edge Orbs */}
        <div
          aria-hidden="true"
          className="absolute -left-24 -bottom-24 w-72 h-72 rounded-full bg-indigo-600/25 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-20 w-80 h-80 rounded-full bg-fuchsia-600/20 blur-3xl pointer-events-none"
        />

        {/* Frosted Inner Canvas */}
        <div className="relative z-10 space-y-6">
          {/* Top Header Row matching Reference Screenshot */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-3 max-w-2xl">
              <div className="flex items-center gap-2.5 text-xs font-bold tracking-wide text-indigo-300">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <span>AI Tools Hub</span>
                <span className="text-slate-500">•</span>
                <span className="tabular-nums text-slate-300">{aiTools.length} Official Tools</span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white">
                All Your{' '}
                <span className="inline-block px-2.5 py-0.5 rounded-xl border border-indigo-400/70 bg-gradient-to-r from-indigo-500/25 via-purple-500/25 to-pink-500/20 shadow-[0_0_24px_rgba(129,140,248,0.3)] text-white">
                  AI Tools
                </span>{' '}
                in One Place.
              </h1>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-3 max-w-md">
              <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed lg:text-right">
                Direct launcher to verified AI chatbots, image studios, coding assistants, video tools, and study companions.
              </p>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setViewMode((m) => (m === 'bento' ? 'all' : 'bento'))}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition-all cursor-pointer"
                >
                  {viewMode === 'bento' ? (
                    <>
                      <Grid3X3 className="w-3.5 h-3.5 text-indigo-300" />
                      <span>View All Tools ({aiTools.length})</span>
                    </>
                  ) : (
                    <>
                      <LayoutGrid className="w-3.5 h-3.5 text-purple-300" />
                      <span>Bento Showcase</span>
                    </>
                  )}
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setActiveView('admin')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-400/40 text-xs font-bold text-indigo-200 transition-all cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Manage AI Tools</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Animated Glassmorphic Search Bar */}
          <div className="relative">
            <div
              aria-hidden="true"
              className={`absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 transition-opacity duration-300 blur-xs pointer-events-none ${
                searchFocused ? 'opacity-75' : 'opacity-25'
              }`}
            />
            <div className="relative flex items-center bg-[#0c1022]/95 rounded-2xl border border-white/15 px-4 py-3">
              <Search className="w-4 h-4 text-indigo-300 shrink-0 mr-3" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Search AI tools by name, category, or workflow (e.g. ChatGPT, Gemini, coding, image)..."
                aria-label="Search AI tools"
                className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Category Tabs & Favourites Filter */}
          <div className="flex items-center gap-2 overflow-x-auto sm:overflow-visible sm:flex-wrap pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md shadow-indigo-500/25'
                  : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
              }`}
            >
              All Tools
            </button>

            <button
              type="button"
              onClick={() => setSelectedCategory('Favourites')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                selectedCategory === 'Favourites'
                  ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  selectedCategory === 'Favourites' ? 'fill-slate-950' : 'text-amber-400'
                }`}
              />
              <span className="tabular-nums">Favourites ({favouriteAiToolIds.length})</span>
            </button>

            {AI_TOOL_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md shadow-indigo-500/25'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {/* Recently Used Strip */}
          {recentTools.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Recently Used</span>
                </div>
                <button
                  type="button"
                  onClick={clearRecentAiTools}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {recentTools.map((tool) => (
                  <a
                    key={`recent-${tool.id}`}
                    href={tool.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => recordRecentAiTool(tool.id)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white whitespace-nowrap transition-all shrink-0"
                  >
                    <AiToolBrandLogo
                      logoKey={tool.logoKey}
                      logoUrl={tool.logoUrl}
                      name={tool.name}
                      sizeClass="w-4 h-4"
                      onDarkSurface
                    />
                    <span>{tool.name}</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Grid Body */}
          {filteredTools.length === 0 ? (
            <div className="py-14 px-6 rounded-2xl bg-white/[0.03] border border-white/10 text-center space-y-3">
              <Sparkles className="w-8 h-8 text-indigo-400 mx-auto" />
              <h3 className="text-base font-bold text-white">
                {selectedCategory === 'Favourites'
                  ? 'No favourite AI tools saved yet'
                  : 'No AI tools match your filter'}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {selectedCategory === 'Favourites'
                  ? 'Click the star icon on any AI tool card to pin your go-to assistants here.'
                  : 'Try clearing your search term or switching back to All Tools.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                Show All Tools
              </button>
            </div>
          ) : showSignatureBento && bentoSlots ? (
            <div className="space-y-4">
              {/* Primary Bento Canvas (mirrors reference screenshot asymmetric proportions on lg+, cleanly stacked on mobile/tablet) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
                {/* Left Column Top: White Copilot Card + Frase Navy Card + Claude/Perplexity Squares */}
                <div className="lg:col-span-4 flex flex-col gap-3.5">
                  {bentoSlots.copilot &&
                    renderToolCard(bentoSlots.copilot, {
                      layoutClass: 'min-h-[86px]',
                      variant: 'horizontal',
                    })}
                  {bentoSlots.frase &&
                    renderToolCard(bentoSlots.frase, {
                      layoutClass: 'min-h-[86px]',
                      variant: 'horizontal',
                    })}
                  <div className="grid grid-cols-2 gap-3.5 flex-1">
                    {bentoSlots.claude &&
                      renderToolCard(bentoSlots.claude, {
                        layoutClass: 'min-h-[144px]',
                        compact: true,
                        variant: 'square',
                      })}
                    {bentoSlots.perplexity &&
                      renderToolCard(bentoSlots.perplexity, {
                        layoutClass: 'min-h-[144px]',
                        compact: true,
                        variant: 'square',
                      })}
                  </div>
                </div>

                {/* Middle Column: Tall Canva AI + Wide DALL·E 3 + Wide Featured Gemini */}
                <div className="lg:col-span-5 flex flex-col gap-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                    {bentoSlots.canva &&
                      renderToolCard(bentoSlots.canva, {
                        layoutClass: 'sm:col-span-2 min-h-[176px]',
                        variant: 'hero-tall',
                      })}
                    {bentoSlots.dalle &&
                      renderToolCard(bentoSlots.dalle, {
                        layoutClass: 'sm:col-span-3 min-h-[176px]',
                        variant: 'square',
                      })}
                  </div>
                  {bentoSlots.gemini &&
                    renderToolCard(bentoSlots.gemini, {
                      layoutClass: 'min-h-[154px] flex-1',
                      variant: 'wide-banner',
                    })}
                </div>

                {/* Right Column: ChatGPT Emerald + Hugging Face Yellow & Firefly Coral + Dark GitHub Copilot */}
                <div className="sm:col-span-2 lg:col-span-3 flex flex-col gap-3.5">
                  {bentoSlots.chatgpt &&
                    renderToolCard(bentoSlots.chatgpt, {
                      layoutClass: 'min-h-[86px]',
                      variant: 'horizontal',
                    })}
                  <div className="grid grid-cols-2 gap-3.5">
                    {bentoSlots.huggingface &&
                      renderToolCard(bentoSlots.huggingface, {
                        layoutClass: 'min-h-[120px]',
                        compact: true,
                        variant: 'square',
                      })}
                    {bentoSlots.firefly &&
                      renderToolCard(bentoSlots.firefly, {
                        layoutClass: 'min-h-[120px]',
                        compact: true,
                        variant: 'square',
                      })}
                  </div>
                  {bentoSlots.githubCopilot &&
                    renderToolCard(bentoSlots.githubCopilot, {
                      layoutClass: 'min-h-[120px] flex-1',
                      variant: 'square',
                    })}
                </div>
              </div>

              {/* Lower Bento Band: DeepSeek, Google NotebookLM, Grok, Gamma AI, ElevenLabs + Admin Additions */}
              {bentoSlots.remaining.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  {bentoSlots.remaining.map((tool) =>
                    renderToolCard(tool, {
                      layoutClass: 'min-h-[152px]',
                      variant: 'square',
                    })
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Unified Full Grid (All Tools / Category / Search / Favourites) */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {filteredTools.map((tool) =>
                renderToolCard(tool, {
                  layoutClass: 'min-h-[164px]',
                  variant: 'square',
                })
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
