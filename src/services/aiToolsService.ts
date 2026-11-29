import {
  collection,
  db,
  deleteDoc,
  doc,
  handleFirestoreError,
  onSnapshot,
  OperationType,
  query,
  setDoc,
  where,
} from '../firebase';
import { DEFAULT_AI_TOOLS } from '../data/aiToolsCatalog';
import { AiToolItem } from '../types';
import {
  isValidOfficialHttpsUrl,
  mergeCatalogWithFirestoreTools,
  normalizeOfficialUrl,
} from '../utils/aiToolsUtils';
import { uploadImageWithFallback } from '../utils/imageUpload';
import { stripUndefinedFields } from '../utils/mediaChunkUtils';

export function subscribeAiTools(
  onData: (tools: AiToolItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'aiTools';
  const q = query(collection(db, path), where('updatedAtMs', '>=', 0));
  return onSnapshot(
    q,
    (snap) => {
      const remoteDocs: AiToolItem[] = snap.docs.map((d) => {
        const data = d.data() as Partial<AiToolItem>;
        return {
          ...(data as AiToolItem),
          id: data.id || d.id,
        };
      });
      onData(mergeCatalogWithFirestoreTools(DEFAULT_AI_TOOLS, remoteDocs));
    },
    (err) => {
      console.warn('AI Tools subscription note:', err);
      onData(DEFAULT_AI_TOOLS);
      onError?.(err);
    }
  );
}

export async function uploadAiToolLogoFile(
  file: File,
  toolId: string
): Promise<string> {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    const text = await file.text();
    if (text.length > 180_000) {
      throw new Error('SVG logo file is too large (max 180 KB).');
    }
    const base64 = btoa(unescape(encodeURIComponent(text)));
    return `data:image/svg+xml;base64,${base64}`;
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  return await uploadImageWithFallback(file, `ai-tools/logos/${toolId}_${Date.now()}_${safeName}`);
}

export async function saveAiToolInFirestore(
  tool: Omit<AiToolItem, 'updatedAt' | 'updatedAtMs'> & {
    updatedAt?: string;
    updatedAtMs?: number;
  },
  adminUid: string
): Promise<AiToolItem> {
  const normalizedUrl = normalizeOfficialUrl(tool.officialUrl);
  if (!isValidOfficialHttpsUrl(normalizedUrl)) {
    throw new Error('Please enter a valid official HTTPS website URL (e.g. https://chatgpt.com).');
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const payload = stripUndefinedFields({
    id: tool.id,
    name: tool.name.trim(),
    description: tool.description.trim(),
    officialUrl: normalizedUrl,
    category: tool.category,
    secondaryCategories:
      tool.secondaryCategories && tool.secondaryCategories.length > 0
        ? tool.secondaryCategories.slice(0, 6)
        : undefined,
    logoUrl: tool.logoUrl?.trim() ? tool.logoUrl.trim() : undefined,
    logoKey: tool.logoKey || undefined,
    theme: tool.theme,
    badgeText: tool.badgeText?.trim() ? tool.badgeText.trim().slice(0, 24) : undefined,
    featuredOrder: Number.isFinite(tool.featuredOrder) ? tool.featuredOrder : 20,
    isBuiltIn: Boolean(tool.isBuiltIn),
    isDeleted: false,
    updatedByUid: adminUid,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
  }) as AiToolItem;

  const path = `aiTools/${payload.id}`;
  try {
    await setDoc(doc(db, 'aiTools', payload.id), payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function deleteAiToolInFirestore(
  tool: AiToolItem,
  adminUid: string
): Promise<void> {
  const path = `aiTools/${tool.id}`;
  try {
    if (tool.isBuiltIn) {
      const tombstone = stripUndefinedFields({
        ...tool,
        isBuiltIn: true,
        isDeleted: true,
        updatedByUid: adminUid,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
      });
      await setDoc(doc(db, 'aiTools', tool.id), tombstone);
    } else {
      await deleteDoc(doc(db, 'aiTools', tool.id));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}
