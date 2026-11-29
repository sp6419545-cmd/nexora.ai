import { AiToolCategory, AiToolItem } from '../types';

export function isValidOfficialHttpsUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return false;
    return true;
  } catch {
    return false;
  }
}

export function normalizeOfficialUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }
  return `https://${trimmed}`;
}

export function formatOfficialHostLabel(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

export function buildAiToolIdFromName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return slug ? `tool_${slug}_${Date.now().toString(36)}` : `tool_${Date.now().toString(36)}`;
}

export function mergeCatalogWithFirestoreTools(
  defaults: AiToolItem[],
  remoteDocs: AiToolItem[]
): AiToolItem[] {
  const mergedMap = new Map<string, AiToolItem>();

  for (const tool of defaults) {
    mergedMap.set(tool.id, { ...tool, isBuiltIn: true });
  }

  for (const remote of remoteDocs) {
    if (!remote || !remote.id) continue;
    if (remote.isDeleted) {
      mergedMap.delete(remote.id);
      continue;
    }
    const existing = mergedMap.get(remote.id);
    mergedMap.set(remote.id, {
      ...existing,
      ...remote,
      isBuiltIn: existing ? true : Boolean(remote.isBuiltIn),
    });
  }

  return Array.from(mergedMap.values()).sort((a, b) => {
    const orderDiff = (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999);
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name);
  });
}

export function filterAiTools(
  tools: AiToolItem[],
  options: {
    query: string;
    category: AiToolCategory | 'All' | 'Favourites';
    favouriteIds: string[];
  }
): AiToolItem[] {
  const q = options.query.trim().toLowerCase();
  const favSet = new Set(options.favouriteIds);

  return tools.filter((tool) => {
    if (tool.isDeleted) return false;

    if (options.category === 'Favourites') {
      if (!favSet.has(tool.id)) return false;
    } else if (options.category !== 'All') {
      const matchesPrimary = tool.category === options.category;
      const matchesSecondary =
        Array.isArray(tool.secondaryCategories) &&
        tool.secondaryCategories.includes(options.category);
      if (!matchesPrimary && !matchesSecondary) return false;
    }

    if (!q) return true;

    const haystack = [
      tool.name,
      tool.description,
      tool.category,
      ...(tool.secondaryCategories || []),
      formatOfficialHostLabel(tool.officialUrl),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function toggleFavouriteToolId(favIds: string[], toolId: string): string[] {
  if (!toolId) return favIds;
  return favIds.includes(toolId)
    ? favIds.filter((id) => id !== toolId)
    : [...favIds, toolId];
}

export function recordRecentToolId(
  recentIds: string[],
  toolId: string,
  maxItems: number = 8
): string[] {
  if (!toolId) return recentIds;
  const deduped = [toolId, ...recentIds.filter((id) => id !== toolId)];
  return deduped.slice(0, Math.max(1, maxItems));
}
