import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Plus,
  Pencil,
  Trash2,
  ExternalLink,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { AI_TOOL_CATEGORIES } from '../../data/aiToolsCatalog';
import { AiToolCardTheme, AiToolCategory, AiToolItem } from '../../types';
import {
  buildAiToolIdFromName,
  formatOfficialHostLabel,
  isValidOfficialHttpsUrl,
  normalizeOfficialUrl,
} from '../../utils/aiToolsUtils';
import { AiToolBrandLogo } from '../aitools/AiToolBrandLogo';

const THEME_OPTIONS: Array<{ value: AiToolCardTheme; label: string }> = [
  { value: 'emerald', label: 'Emerald Teal (ChatGPT)' },
  { value: 'aurora_dark', label: 'Aurora Indigo Dark' },
  { value: 'light_white', label: 'Crisp White (Copilot)' },
  { value: 'magenta', label: 'Vivid Magenta (Canva)' },
  { value: 'aurora_sky', label: 'Aurora Night Sky (DALL·E)' },
  { value: 'navy', label: 'Deep Navy (Frase)' },
  { value: 'gold', label: 'Golden Yellow (Hugging Face)' },
  { value: 'crimson', label: 'Warm Coral Cream (Firefly)' },
  { value: 'amber', label: 'Warm Amber (Claude)' },
  { value: 'slate_cyan', label: 'Slate Cyan (Perplexity)' },
  { value: 'cobalt', label: 'Cobalt Blue (DeepSeek)' },
  { value: 'indigo', label: 'Royal Indigo (NotebookLM)' },
  { value: 'violet', label: 'Deep Violet (Gamma)' },
  { value: 'matrix_dark', label: 'Code Matrix Dark (GitHub Copilot)' },
  { value: 'obsidian', label: 'Obsidian Black (Grok)' },
  { value: 'graphite', label: 'Graphite Slate (ElevenLabs)' },
];

export const AdminAiToolsPanel: React.FC<{
  onLog: (action: string) => void;
}> = ({ onLog }) => {
  const { aiTools, saveAdminAiTool, deleteAdminAiTool, setActiveView } = useApp();

  const [editingTool, setEditingTool] = useState<AiToolItem | null>(null);
  const [name, setName] = useState('');
  const [officialUrl, setOfficialUrl] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<AiToolCategory>('AI Chatbots');
  const [secondaryCategories, setSecondaryCategories] = useState<AiToolCategory[]>([]);
  const [theme, setTheme] = useState<AiToolCardTheme>('indigo');
  const [badgeText, setBadgeText] = useState('');
  const [featuredOrder, setFeaturedOrder] = useState<string>('20');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [existingLogoUrl, setExistingLogoUrl] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
    };
  }, [logoPreviewUrl]);

  const resetForm = () => {
    setEditingTool(null);
    setName('');
    setOfficialUrl('');
    setDescription('');
    setCategory('AI Chatbots');
    setSecondaryCategories([]);
    setTheme('indigo');
    setBadgeText('');
    setFeaturedOrder(String(aiTools.length + 1));
    setLogoFile(null);
    setLogoPreviewUrl(null);
    setExistingLogoUrl(undefined);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleSelectEdit = (tool: AiToolItem) => {
    setEditingTool(tool);
    setName(tool.name);
    setOfficialUrl(tool.officialUrl);
    setDescription(tool.description);
    setCategory(tool.category);
    setSecondaryCategories(tool.secondaryCategories || []);
    setTheme(tool.theme);
    setBadgeText(tool.badgeText || '');
    setFeaturedOrder(String(tool.featuredOrder ?? 20));
    setLogoFile(null);
    setLogoPreviewUrl(null);
    setExistingLogoUrl(tool.logoUrl);
    setErrorMsg(null);
  };

  const handleLogoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') && !/\.svg$/i.test(file.name)) {
      setErrorMsg('Please upload a PNG, JPG, JPEG, WEBP, or SVG logo image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Logo image must be under 5 MB.');
      return;
    }
    setErrorMsg(null);
    setLogoFile(file);
    setLogoPreviewUrl(URL.createObjectURL(file));
  };

  const toggleSecondaryCat = (cat: AiToolCategory) => {
    if (cat === category) return;
    setSecondaryCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const trimmedName = name.trim();
    const trimmedDesc = description.trim();
    const normalizedUrl = normalizeOfficialUrl(officialUrl);

    if (!trimmedName) {
      setErrorMsg('Tool name is required.');
      return;
    }
    if (!trimmedDesc) {
      setErrorMsg('Tool description is required.');
      return;
    }
    if (!isValidOfficialHttpsUrl(normalizedUrl)) {
      setErrorMsg('Enter a valid official HTTPS website URL (for example: https://chatgpt.com).');
      return;
    }

    setSaving(true);
    try {
      const targetId = editingTool ? editingTool.id : buildAiToolIdFromName(trimmedName);
      const parsedOrder = parseInt(featuredOrder, 10);
      const saved = await saveAdminAiTool(
        {
          id: targetId,
          name: trimmedName,
          description: trimmedDesc,
          officialUrl: normalizedUrl,
          category,
          secondaryCategories: secondaryCategories.filter((c) => c !== category),
          logoUrl: existingLogoUrl,
          logoKey: editingTool?.logoKey || (logoFile ? undefined : targetId),
          theme,
          badgeText: badgeText.trim() || undefined,
          featuredOrder: Number.isFinite(parsedOrder) ? parsedOrder : 20,
          isBuiltIn: editingTool?.isBuiltIn ?? false,
          isDeleted: false,
        },
        logoFile
      );

      onLog(
        editingTool
          ? `Updated AI Tool: ${saved.name} (${saved.officialUrl})`
          : `Added AI Tool: ${saved.name} (${saved.officialUrl})`
      );
      setStatusMsg(
        editingTool
          ? `Updated "${saved.name}" — changes are now live for all users.`
          : `Added "${saved.name}" to the AI Tools Hub for all users.`
      );
      resetForm();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save AI tool to Cloud Firestore.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (tool: AiToolItem) => {
    setErrorMsg(null);
    try {
      await deleteAdminAiTool(tool);
      setConfirmDeleteId(null);
      if (editingTool?.id === tool.id) resetForm();
      onLog(`Removed AI Tool from Hub: ${tool.name}`);
      setStatusMsg(`Removed "${tool.name}" from the AI Tools Hub.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete AI tool.');
    }
  };

  const visibleTools = aiTools.filter((t) => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.officialUrl.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {statusMsg}
          </span>
          <button type="button" onClick={() => setStatusMsg(null)} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg(null)} className="p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Add / Edit AI Tool Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 h-fit"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-indigo-600" />
              <span>{editingTool ? `Edit "${editingTool.name}"` : 'Add New AI Tool'}</span>
            </h3>
            {editingTool && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              AI Tool Name *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Runway ML, Midjourney, Cursor AI"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Official Website URL (HTTPS) *
            </label>
            <input
              type="url"
              required
              maxLength={400}
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Description *
            </label>
            <textarea
              required
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of what students use this official AI tool for..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Primary Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AiToolCategory)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {AI_TOOL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Card Surface Theme
              </label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as AiToolCardTheme)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {THEME_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Additional Categories (Optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {AI_TOOL_CATEGORIES.filter((c) => c !== category).map((cat) => {
                const selected = secondaryCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleSecondaryCat(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Badge Label (Optional)
              </label>
              <input
                type="text"
                maxLength={24}
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="e.g. Featured, New"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Display Order
              </label>
              <input
                type="number"
                min={1}
                max={999}
                value={featuredOrder}
                onChange={(e) => setFeaturedOrder(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Custom Logo / Icon Upload */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Custom Tool Logo / Icon (PNG, JPG, WEBP, SVG)
            </label>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
              onChange={handleLogoSelected}
              className="hidden"
            />
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
                <AiToolBrandLogo
                  logoKey={editingTool?.logoKey}
                  logoUrl={logoPreviewUrl || existingLogoUrl}
                  name={name || 'AI'}
                  sizeClass="w-7 h-7"
                  onDarkSurface
                />
              </div>
              <div className="flex-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{logoFile ? logoFile.name : 'Upload Logo'}</span>
                </button>
                {(logoPreviewUrl || existingLogoUrl) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoFile(null);
                      setLogoPreviewUrl(null);
                      setExistingLogoUrl(undefined);
                    }}
                    className="px-2.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    Use Default Icon
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-md transition-all cursor-pointer"
          >
            {saving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Publishing to All Users...</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>{editingTool ? 'Save & Publish Changes' : 'Add Tool to Hub'}</span>
              </>
            )}
          </button>
        </form>

        {/* Right: Managed AI Tools Catalog */}
        <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 tabular-nums">
                Active AI Tools ({aiTools.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Any additions, logo updates, URL edits, or removals sync immediately across all users.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('aitools')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 cursor-pointer shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview Hub</span>
            </button>
          </div>

          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter tools by name, category, or URL..."
            className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-1">
            {visibleTools.map((tool) => (
              <div
                key={tool.id}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <AiToolBrandLogo
                      logoKey={tool.logoKey}
                      logoUrl={tool.logoUrl}
                      name={tool.name}
                      sizeClass="w-6 h-6"
                      onDarkSurface
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">
                        {tool.name}
                      </p>
                      <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                        {tool.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {formatOfficialHostLabel(tool.officialUrl)} — {tool.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={tool.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit ${tool.name}`}
                    className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleSelectEdit(tool)}
                    aria-label={`Edit ${tool.name}`}
                    className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteId === tool.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleConfirmDelete(tool)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(tool.id)}
                      aria-label={`Delete ${tool.name}`}
                      className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
