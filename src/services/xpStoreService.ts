import {
  auth,
  db,
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  runTransaction,
  writeBatch,
} from '../firebase';
import type {
  EquippedRewards,
  ProtectedStudyAssetRecord,
  StoreClassScope,
  StoreSubjectScope,
  StudyMaterialProductType,
  UserInventoryItem,
  XpPurchaseRecord,
  XpRewardEffectSlot,
  XpStoreAvailability,
  XpStoreCategory,
  XpStoreItem,
  XpStoreItemStatus,
  XpTransactionRecord,
} from '../types';
import {
  downloadPdfFile,
  resolveMediaPlayableUrl,
  uploadImageWithFallback,
  uploadProtectedStudyMaterialFile,
} from '../utils/imageUpload';
import { stripUndefinedFields } from '../utils/mediaChunkUtils';
import {
  buildStudyMaterialFileName,
  buildStudyMaterialPdfBlob,
} from '../utils/studyPdfGenerator';
import {
  computeEquippedRewardsUpdate,
  evaluatePurchaseEligibility,
  inferDefaultEffectSlotForCategory,
  inferEffectKeyForStudyType,
  INITIAL_XP_STORE_ITEMS,
  INSUFFICIENT_XP_MESSAGE,
  isStudyMaterialCategory,
  normalizeDisplayStoreCategory,
  resolveStoreItemImageUrl,
  validateStoreImageFile,
  validateStoreItemInput,
  validateStudyMaterialFile,
} from '../utils/xpStoreUtils';

const XP_STORE_ITEMS_COL = 'xpStoreItems';
const XP_STORE_STUDY_ASSETS_COL = 'xpStoreStudyAssets';
const XP_PURCHASES_COL = 'xpPurchases';

const inFlightPurchases = new Set<string>();

function sanitizeStoreDocId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `store_${base || 'reward'}_${Date.now().toString(36)}`;
}

function hydrateStoreItem(raw: XpStoreItem): XpStoreItem {
  return {
    ...raw,
    category: normalizeDisplayStoreCategory(raw.category),
    imageUrl: resolveStoreItemImageUrl(raw),
  };
}

function mergeCatalogWithBuiltIns(firestoreItems: XpStoreItem[]): XpStoreItem[] {
  const byId = new Map<string, XpStoreItem>();
  for (const builtIn of INITIAL_XP_STORE_ITEMS) {
    byId.set(builtIn.id, builtIn);
  }
  for (const fsItem of firestoreItems) {
    byId.set(fsItem.id, hydrateStoreItem(fsItem));
  }
  return Array.from(byId.values());
}

/**
 * Subscribe to published XP Store items for students (non-admin read query).
 * Merges live Firestore catalog over built-in defaults so existing admin edits/deletions
 * take precedence while new Premium Study Materials appear immediately.
 */
export function subscribePublishedXpStoreItems(
  onUpdate: (items: XpStoreItem[]) => void
): () => void {
  const q = query(
    collection(db, XP_STORE_ITEMS_COL),
    where('status', '==', 'published')
  );

  return onSnapshot(
    q,
    (snap) => {
      const firestoreItems = snap.docs.map(
        (d) => ({ id: d.id, ...d.data() } as XpStoreItem)
      );
      const merged = mergeCatalogWithBuiltIns(firestoreItems).filter(
        (item) => item.status === 'published' && !item.isDeleted
      );
      onUpdate(merged);
    },
    () => {
      onUpdate(INITIAL_XP_STORE_ITEMS);
    }
  );
}

/**
 * Subscribe to ALL XP Store items (published, draft, disabled, out-of-stock) for verified Admin.
 */
export function subscribeAdminXpStoreItems(
  onUpdate: (items: XpStoreItem[]) => void
): () => void {
  return onSnapshot(
    collection(db, XP_STORE_ITEMS_COL),
    (snap) => {
      const firestoreItems = snap.docs.map(
        (d) => ({ id: d.id, ...d.data() } as XpStoreItem)
      );
      onUpdate(mergeCatalogWithBuiltIns(firestoreItems));
    },
    () => {
      onUpdate(INITIAL_XP_STORE_ITEMS);
    }
  );
}

export function subscribeUserInventory(
  uid: string,
  onUpdate: (items: UserInventoryItem[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'inventory'),
    orderBy('purchasedAtMs', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data() as UserInventoryItem;
        return {
          ...data,
          itemId: data.itemId || d.id,
          category: normalizeDisplayStoreCategory(data.category),
          itemImage: resolveStoreItemImageUrl({
            id: data.itemId || d.id,
            imageUrl: data.itemImage,
            category: data.category,
            effectSlot: data.effectSlot,
            effectKey: data.effectKey,
            studyProductType: data.studyProductType,
          }),
        };
      });
      onUpdate(rows);
    },
    () => {
      onUpdate([]);
    }
  );
}

export function subscribeUserXpTransactions(
  uid: string,
  onUpdate: (rows: XpTransactionRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'xpTransactions'),
    orderBy('createdAtMs', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as XpTransactionRecord));
      onUpdate(rows);
    },
    () => {
      onUpdate([]);
    }
  );
}

export function subscribeAdminXpPurchases(
  onUpdate: (rows: XpPurchaseRecord[]) => void
): () => void {
  const q = query(collection(db, XP_PURCHASES_COL), orderBy('purchasedAtMs', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() } as XpPurchaseRecord));
      onUpdate(rows);
    },
    () => {
      onUpdate([]);
    }
  );
}

export const subscribeAllXpStoreItemsAdmin = subscribeAdminXpStoreItems;
export const subscribeAllXpPurchasesAdmin = subscribeAdminXpPurchases;


/**
 * Seeds built-in rewards into Firestore and upgrades any legacy SVG cover URLs
 * on built-in items to the real studio product images. Admin-only.
 */
export async function seedInitialXpStoreItems(adminUid: string): Promise<number> {
  const existingSnap = await getDocs(collection(db, XP_STORE_ITEMS_COL));
  const existingMap = new Map<string, XpStoreItem>();
  for (const d of existingSnap.docs) {
    existingMap.set(d.id, { id: d.id, ...d.data() } as XpStoreItem);
  }

  let written = 0;
  const batch = writeBatch(db);
  for (const item of INITIAL_XP_STORE_ITEMS) {
    const existing = existingMap.get(item.id);
    if (!existing) {
      batch.set(
        doc(db, XP_STORE_ITEMS_COL, item.id),
        stripUndefinedFields({
          ...item,
          createdByUid: adminUid,
        })
      );
      written += 1;
    } else if (/^data:image\/svg\+xml/i.test(existing.imageUrl || '')) {
      // Upgrade legacy geometric SVG artwork on built-in item to real studio product image
      batch.update(doc(db, XP_STORE_ITEMS_COL, item.id), {
        imageUrl: item.imageUrl,
        category: item.category,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
      });
      written += 1;
    }
  }
  if (written > 0) {
    await batch.commit();
  }
  return written;
}

/**
 * Uploads an XP Store product cover image to permanent Firebase Storage (with inline fallback)
 * and rejects temporary preview URLs.
 */
export async function uploadXpStoreItemImage(
  file: File,
  itemIdHint: string,
  onProgress?: (pct: number) => void
): Promise<{ imageUrl: string; imageStoragePath: string }> {
  const validation = validateStoreImageFile({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid product image file.');
  }

  onProgress?.(10);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `xpStoreItems/${itemIdHint}/${Date.now()}_${safeName}`;
  const permanentUrl = await uploadImageWithFallback(file, storagePath);
  if (!permanentUrl || permanentUrl.startsWith('blob:')) {
    throw new Error('Failed to persist uploaded image to permanent storage.');
  }
  onProgress?.(100);
  return {
    imageUrl: permanentUrl,
    imageStoragePath: permanentUrl.startsWith('data:')
      ? `firestore-inline/${storagePath}`
      : storagePath,
  };
}

export interface UploadedStudyFilePayload {
  fileUrl: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: string;
  fileSizeBytes: number;
}

/**
 * Uploads an actual protected study material file (PDF notes, planners, mind maps, docs)
 * strictly for storage inside the protected `xpStoreStudyAssets/{itemId}` collection.
 */
export async function uploadXpStoreStudyMaterialFile(
  file: File,
  itemIdHint: string,
  onProgress?: (pct: number) => void
): Promise<UploadedStudyFilePayload> {
  const validation = validateStudyMaterialFile({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid study material document.');
  }

  const uploaded = await uploadProtectedStudyMaterialFile(file, itemIdHint, onProgress);
  if (!uploaded.url || uploaded.url.startsWith('blob:')) {
    throw new Error('Failed to store protected study material file.');
  }

  return {
    fileUrl: uploaded.url,
    storagePath: uploaded.storagePath,
    fileName: uploaded.fileName,
    mimeType: uploaded.mimeType,
    fileSize: uploaded.fileSize,
    fileSizeBytes: uploaded.fileSizeBytes,
  };
}

export interface SaveXpStoreItemPayload {
  id?: string;
  name: string;
  description: string;
  imageUrl: string;
  imageStoragePath?: string;
  priceXp: number;
  category: XpStoreCategory;
  availability: XpStoreAvailability;
  stockQuantity: number | null;
  status: XpStoreItemStatus;
  effectSlot?: XpRewardEffectSlot;
  effectKey?: string;
  studyProductType?: StudyMaterialProductType;
  classLevel?: StoreClassScope;
  subjectId?: StoreSubjectScope;
  chapterTopic?: string;
  hasStudyFile?: boolean;
  studyFileName?: string;
  studyFileMimeType?: string;
  studyFileSize?: string;
  studyFileSizeBytes?: number;
  protectedStudyAsset?: UploadedStudyFilePayload;
}

export async function saveXpStoreItemAdmin(
  payload: SaveXpStoreItemPayload,
  adminUid: string
): Promise<XpStoreItem> {
  const normalizedCategory = normalizeDisplayStoreCategory(payload.category);
  const isStudyItem = isStudyMaterialCategory(normalizedCategory);

  const check = validateStoreItemInput({
    name: payload.name,
    description: payload.description,
    priceXp: payload.priceXp,
    category: normalizedCategory,
    availability: payload.availability,
    stockQuantity: payload.stockQuantity,
    status: payload.status,
    imageUrl: payload.imageUrl,
    classLevel: isStudyItem ? payload.classLevel || 'common' : undefined,
    subjectId: isStudyItem ? payload.subjectId || 'general' : undefined,
    studyProductType: isStudyItem ? payload.studyProductType : undefined,
  });
  if (!check.valid) {
    throw new Error(check.error || 'Invalid store item fields.');
  }

  // Server-side admin token & product payload validation
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      const resp = await fetch('/api/admin/store/validate-publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          name: payload.name.trim(),
          description: payload.description.trim(),
          priceXp: Math.floor(payload.priceXp),
          category: normalizedCategory,
          availability: payload.availability,
          stockQuantity:
            payload.availability === 'limited'
              ? Math.max(0, Math.floor(payload.stockQuantity ?? 0))
              : null,
          status: payload.status,
          imageUrl: payload.imageUrl.trim(),
          classLevel: isStudyItem ? payload.classLevel || 'common' : undefined,
        }),
      });
      if (resp.status === 401 || resp.status === 403) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.message || 'Access denied. Administrator privileges are required.');
      }
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.message || 'Server validation rejected this store product.');
      }
    } catch (err) {
      if (err instanceof Error && /Access denied|Administrator|validation|required|invalid/i.test(err.message)) {
        throw err;
      }
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const itemId = payload.id || sanitizeStoreDocId(payload.name);
  const existingRef = doc(db, XP_STORE_ITEMS_COL, itemId);
  const existingSnap = await getDoc(existingRef);
  const existingData = existingSnap.exists() ? (existingSnap.data() as XpStoreItem) : null;

  const effectSlot =
    payload.effectSlot ||
    existingData?.effectSlot ||
    inferDefaultEffectSlotForCategory(normalizedCategory);
  const effectKey =
    payload.effectKey ||
    existingData?.effectKey ||
    (isStudyItem
      ? inferEffectKeyForStudyType(payload.studyProductType)
      : payload.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .slice(0, 48) || 'custom_reward');

  const hasStudyFile =
    Boolean(payload.protectedStudyAsset) ||
    Boolean(payload.hasStudyFile) ||
    Boolean(existingData?.hasStudyFile);

  const itemDoc: XpStoreItem = {
    id: itemId,
    name: payload.name.trim(),
    description: payload.description.trim(),
    imageUrl: payload.imageUrl.trim(),
    ...(payload.imageStoragePath ? { imageStoragePath: payload.imageStoragePath } : {}),
    priceXp: Math.floor(payload.priceXp),
    category: normalizedCategory,
    availability: payload.availability,
    stockQuantity:
      payload.availability === 'limited'
        ? Math.max(0, Math.floor(payload.stockQuantity ?? 0))
        : null,
    status: payload.status,
    effectSlot,
    effectKey,
    purchaseCount: existingData?.purchaseCount ?? 0,
    ...(isStudyItem
      ? {
          studyProductType: payload.studyProductType || existingData?.studyProductType || 'Premium Digital Notes',
          classLevel: payload.classLevel || existingData?.classLevel || 'common',
          subjectId: payload.subjectId || existingData?.subjectId || 'general',
          ...(payload.chapterTopic?.trim()
            ? { chapterTopic: payload.chapterTopic.trim().slice(0, 160) }
            : existingData?.chapterTopic
            ? { chapterTopic: existingData.chapterTopic }
            : {}),
          hasStudyFile,
          ...(payload.protectedStudyAsset?.fileName || payload.studyFileName || existingData?.studyFileName
            ? {
                studyFileName:
                  payload.protectedStudyAsset?.fileName ||
                  payload.studyFileName ||
                  existingData?.studyFileName,
              }
            : {}),
          ...(payload.protectedStudyAsset?.mimeType ||
          payload.studyFileMimeType ||
          existingData?.studyFileMimeType
            ? {
                studyFileMimeType:
                  payload.protectedStudyAsset?.mimeType ||
                  payload.studyFileMimeType ||
                  existingData?.studyFileMimeType,
              }
            : {}),
          ...(payload.protectedStudyAsset?.fileSize ||
          payload.studyFileSize ||
          existingData?.studyFileSize
            ? {
                studyFileSize:
                  payload.protectedStudyAsset?.fileSize ||
                  payload.studyFileSize ||
                  existingData?.studyFileSize,
              }
            : {}),
          ...(typeof (payload.protectedStudyAsset?.fileSizeBytes ??
            payload.studyFileSizeBytes ??
            existingData?.studyFileSizeBytes) === 'number'
            ? {
                studyFileSizeBytes:
                  payload.protectedStudyAsset?.fileSizeBytes ??
                  payload.studyFileSizeBytes ??
                  existingData?.studyFileSizeBytes,
              }
            : {}),
        }
      : {}),
    isBuiltIn: existingData?.isBuiltIn ?? false,
    isDeleted: false,
    createdByUid: existingData?.createdByUid ?? adminUid,
    createdAt: existingData?.createdAt ?? nowIso,
    createdAtMs: existingData?.createdAtMs ?? nowMs,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
  };

  // Write public catalog record (NEVER includes private studyFileUrl!)
  await setDoc(existingRef, stripUndefinedFields(itemDoc));

  // Persist actual study material file strictly inside protected `xpStoreStudyAssets/{itemId}`
  if (payload.protectedStudyAsset) {
    const protectedDoc: ProtectedStudyAssetRecord = {
      itemId,
      fileUrl: payload.protectedStudyAsset.fileUrl,
      storagePath: payload.protectedStudyAsset.storagePath,
      fileName: payload.protectedStudyAsset.fileName,
      mimeType: payload.protectedStudyAsset.mimeType,
      fileSize: payload.protectedStudyAsset.fileSize,
      fileSizeBytes: payload.protectedStudyAsset.fileSizeBytes,
      updatedByUid: adminUid,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    await setDoc(doc(db, XP_STORE_STUDY_ASSETS_COL, itemId), protectedDoc);
  }

  return itemDoc;
}

export async function updateXpStoreItemFieldsAdmin(
  itemId: string,
  updates: Partial<
    Pick<
      XpStoreItem,
      | 'status'
      | 'priceXp'
      | 'stockQuantity'
      | 'availability'
      | 'imageUrl'
      | 'imageStoragePath'
      | 'name'
      | 'description'
      | 'category'
      | 'classLevel'
      | 'subjectId'
      | 'chapterTopic'
      | 'studyProductType'
    >
  >
): Promise<void> {
  const ref = doc(db, XP_STORE_ITEMS_COL, itemId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const builtIn = INITIAL_XP_STORE_ITEMS.find((i) => i.id === itemId);
    if (!builtIn) {
      throw new Error('Store item not found.');
    }
    const merged: XpStoreItem = {
      ...builtIn,
      ...updates,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };
    await setDoc(ref, stripUndefinedFields(merged));
    return;
  }

  await updateDoc(
    ref,
    stripUndefinedFields({
      ...updates,
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    })
  );
}

/**
 * Soft-deletes a store item so no new purchases can occur while preserving
 * all historical purchases, protected study material downloads, and owned inventories.
 */
export async function softDeleteXpStoreItemAdmin(itemId: string): Promise<void> {
  const ref = doc(db, XP_STORE_ITEMS_COL, itemId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const builtIn = INITIAL_XP_STORE_ITEMS.find((i) => i.id === itemId);
    if (!builtIn) return;
    await setDoc(
      ref,
      stripUndefinedFields({
        ...builtIn,
        status: 'disabled',
        isDeleted: true,
        updatedAt: new Date().toISOString(),
        updatedAtMs: Date.now(),
      })
    );
    return;
  }

  await updateDoc(ref, {
    status: 'disabled',
    isDeleted: true,
    updatedAt: new Date().toISOString(),
    updatedAtMs: Date.now(),
  });
}

export interface PurchaseStoreItemResult {
  success: boolean;
  error?: string;
  newBalance?: number;
  purchase?: XpPurchaseRecord;
  inventoryItem?: UserInventoryItem;
}

/**
 * Atomically verifies XP balance, class eligibility, item publish status, stock,
 * and non-ownership inside a Firestore transaction, deducts XP, logs transaction +
 * purchase receipt, increments item purchaseCount (and decrements stock),
 * and permanently unlocks the item in `users/{uid}/inventory/{itemId}`.
 */
export async function purchaseXpStoreItemAtomic(params: {
  uid: string;
  userName: string;
  userEmail: string;
  item: XpStoreItem;
  currentKnownBalance: number;
  userGrade?: string;
  isAdmin?: boolean;
}): Promise<PurchaseStoreItemResult> {
  const lockKey = `${params.uid}__${params.item.id}`;
  if (inFlightPurchases.has(lockKey)) {
    return {
      success: false,
      error: 'Purchase is already processing. Please wait a moment.',
    };
  }

  inFlightPurchases.add(lockKey);
  try {
    const currentUser = auth.currentUser;
    if (currentUser) {
      try {
        const idToken = await currentUser.getIdToken();
        const resp = await fetch('/api/store/validate-purchase', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            itemId: params.item.id,
            priceXp: params.item.priceXp,
            currentBalance: params.currentKnownBalance,
            stockQuantity: params.item.stockQuantity,
            availability: params.item.availability,
            itemClassLevel: params.item.classLevel,
            userGrade: params.userGrade,
            isAdmin: Boolean(params.isAdmin),
          }),
        });
        if (!resp.ok) {
          const data = await resp.json().catch(() => ({}));
          if (data?.error === 'INSUFFICIENT_XP') {
            return { success: false, error: INSUFFICIENT_XP_MESSAGE };
          }
          if (data?.message) {
            return { success: false, error: data.message };
          }
        }
      } catch {
        // Firestore transaction + security rules still strictly enforce atomic balance & ownership
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const nowMs = now.getTime();
    const purchaseId = `buy_${params.uid.slice(0, 12)}_${nowMs}_${Math.random()
      .toString(36)
      .slice(2, 7)}`;

    const userRef = doc(db, 'users', params.uid);
    const inventoryRef = doc(db, 'users', params.uid, 'inventory', params.item.id);
    const txRef = doc(db, 'users', params.uid, 'xpTransactions', purchaseId);
    const purchaseRef = doc(db, XP_PURCHASES_COL, purchaseId);
    const itemRef = doc(db, XP_STORE_ITEMS_COL, params.item.id);

    const txResult = await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const invSnap = await transaction.get(inventoryRef);
      const itemSnap = await transaction.get(itemRef);

      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please sign in again.');
      }

      let liveItem: XpStoreItem;
      if (itemSnap.exists()) {
        liveItem = hydrateStoreItem({
          id: itemSnap.id,
          ...(itemSnap.data() as Omit<XpStoreItem, 'id'>),
        });
      } else {
        const canonicalBuiltIn = INITIAL_XP_STORE_ITEMS.find((b) => b.id === params.item.id);
        if (!canonicalBuiltIn) {
          throw new Error('Store item is not available in the catalog.');
        }
        liveItem = hydrateStoreItem(canonicalBuiltIn);
      }

      const userData = userSnap.data() as {
        xp?: number;
        lifetimeXp?: number;
        grade?: string;
        role?: string;
      };
      const currentBalance = Math.max(0, Math.floor(Number(userData.xp || 0)));
      const effectiveGrade = userData.grade || params.userGrade;

      const check = evaluatePurchaseEligibility({
        userXp: currentBalance,
        item: liveItem,
        ownedItemIds: invSnap.exists() ? [params.item.id] : [],
        userGrade: effectiveGrade,
        isAdmin: params.isAdmin || userData.role === 'admin',
      });

      if (!check.allowed) {
        throw new Error(check.error || INSUFFICIENT_XP_MESSAGE);
      }

      const newBalance = check.remainingBalance;
      const lifetimeXp = Math.max(Number(userData.lifetimeXp || 0), currentBalance);
      const isStudyItem = isStudyMaterialCategory(liveItem.category);

      const inventoryItem: UserInventoryItem = {
        itemId: liveItem.id,
        userId: params.uid,
        purchaseId,
        itemName: liveItem.name,
        itemDescription: liveItem.description,
        itemImage: liveItem.imageUrl,
        category: liveItem.category,
        effectSlot: liveItem.effectSlot,
        effectKey: liveItem.effectKey,
        xpSpent: liveItem.priceXp,
        purchasedAt: nowIso,
        purchasedAtMs: nowMs,
        isActive: false,
        ...(isStudyItem
          ? {
              studyProductType: liveItem.studyProductType || 'Premium Digital Notes',
              classLevel: liveItem.classLevel || 'common',
              subjectId: liveItem.subjectId || 'general',
              ...(liveItem.chapterTopic ? { chapterTopic: liveItem.chapterTopic } : {}),
              hasStudyFile: true,
              ...(liveItem.studyFileName ? { studyFileName: liveItem.studyFileName } : {}),
              ...(liveItem.studyFileMimeType ? { studyFileMimeType: liveItem.studyFileMimeType } : {}),
              ...(liveItem.studyFileSize ? { studyFileSize: liveItem.studyFileSize } : {}),
            }
          : {}),
      };

      const xpTx: XpTransactionRecord = {
        id: purchaseId,
        userId: params.uid,
        type: 'spend',
        xpAmount: liveItem.priceXp,
        previousBalance: currentBalance,
        newBalance,
        itemId: liveItem.id,
        itemName: liveItem.name,
        category: liveItem.category,
        createdAt: nowIso,
        createdAtMs: nowMs,
      };

      const purchaseRecord: XpPurchaseRecord = {
        id: purchaseId,
        userId: params.uid,
        userName: params.userName || 'Student',
        userEmail: params.userEmail || '',
        itemId: liveItem.id,
        itemName: liveItem.name,
        itemImage: liveItem.imageUrl,
        category: liveItem.category,
        xpSpent: liveItem.priceXp,
        previousBalance: currentBalance,
        newBalance,
        purchasedAt: nowIso,
        purchasedAtMs: nowMs,
        status: 'completed',
      };

      transaction.update(userRef, {
        xp: newBalance,
        lifetimeXp,
        lastPurchaseId: purchaseId,
        lastActiveAt: nowIso,
        lastActiveAtMs: nowMs,
      });

      transaction.set(txRef, xpTx);
      transaction.set(inventoryRef, stripUndefinedFields(inventoryItem));
      transaction.set(purchaseRef, purchaseRecord);

      if (itemSnap.exists()) {
        const nextStock =
          liveItem.availability === 'limited' && typeof liveItem.stockQuantity === 'number'
            ? Math.max(0, liveItem.stockQuantity - 1)
            : liveItem.stockQuantity;
        transaction.update(itemRef, {
          purchaseCount: (liveItem.purchaseCount || 0) + 1,
          stockQuantity: nextStock,
          updatedAt: nowIso,
          updatedAtMs: nowMs,
        });
      }

      return { newBalance, purchaseRecord, inventoryItem };
    });

    return {
      success: true,
      newBalance: txResult.newBalance,
      purchase: txResult.purchaseRecord,
      inventoryItem: txResult.inventoryItem,
    };
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Unable to complete purchase right now. Please try again.';
    return {
      success: false,
      error: msg.includes('Not Enough XP') ? INSUFFICIENT_XP_MESSAGE : msg,
    };
  } finally {
    inFlightPurchases.delete(lockKey);
  }
}

export interface ResolvedStudyMaterialAsset {
  url: string;
  fileName: string;
  mimeType: string;
  isPdf: boolean;
  isImage: boolean;
  isAdminUploaded: boolean;
  rawFileUrl?: string;
  shouldRevokeOnClose: boolean;
}

/**
 * Securely resolves a purchased study material for preview or download.
 * - Authenticated users: reads protected `xpStoreStudyAssets/{itemId}` (Firestore rules verify
 *   `isAdmin() || exists(/users/{uid}/inventory/{itemId})`).
 * - If admin uploaded an actual PDF/DOC/DOCX/TXT/Image file, resolves & returns that exact file.
 * - For built-in seeded Premium Study Materials without a custom uploaded binary, generates a
 *   real, standards-compliant PDF-1.4 study pack on the fly so every study product opens and
 *   downloads cleanly as a genuine `.pdf` file.
 */
export async function resolvePurchasedStudyMaterialAccess(
  item: UserInventoryItem,
  studentName: string
): Promise<ResolvedStudyMaterialAsset> {
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const assetSnap = await getDoc(doc(db, XP_STORE_STUDY_ASSETS_COL, item.itemId));
      if (assetSnap.exists()) {
        const asset = assetSnap.data() as ProtectedStudyAssetRecord;
        if (asset.fileUrl) {
          const resolved = await resolveMediaPlayableUrl(asset.fileUrl, {
            includeUnpublished: true,
          });
          const mime = (asset.mimeType || 'application/pdf').toLowerCase();
          return {
            url: resolved.url,
            fileName: asset.fileName || buildStudyMaterialFileName(item.itemName),
            mimeType: mime,
            isPdf: mime.includes('pdf') || (asset.fileName || '').toLowerCase().endsWith('.pdf'),
            isImage: mime.startsWith('image/'),
            isAdminUploaded: true,
            rawFileUrl: asset.fileUrl,
            shouldRevokeOnClose: false, // cached inside resolvedBlobUrlCache
          };
        }
      }
    } catch (err) {
      console.warn('Protected study asset fetch notice (falling back to built-in study PDF if seeded):', err);
      // If item is NOT built-in and had a custom uploaded file, surface explicit permission/access error
      const isBuiltIn = INITIAL_XP_STORE_ITEMS.some((b) => b.id === item.itemId);
      if (!isBuiltIn) {
        throw new Error(
          'Access denied or file unavailable. Ensure you are signed in with the account that purchased this study material.'
        );
      }
    }
  }

  const pdfBlob = buildStudyMaterialPdfBlob({ item, studentName });
  const blobUrl = URL.createObjectURL(pdfBlob);
  return {
    url: blobUrl,
    fileName: buildStudyMaterialFileName(item.itemName, item.studyFileName),
    mimeType: 'application/pdf',
    isPdf: true,
    isImage: false,
    isAdminUploaded: false,
    shouldRevokeOnClose: true,
  };
}

export async function downloadPurchasedStudyMaterial(
  item: UserInventoryItem,
  studentName: string
): Promise<{ fileName: string; isAdminUploaded: boolean }> {
  const resolved = await resolvePurchasedStudyMaterialAccess(item, studentName);

  if (resolved.isAdminUploaded && resolved.rawFileUrl) {
    await downloadPdfFile(resolved.rawFileUrl, resolved.fileName, {
      includeUnpublished: true,
      preserveExtension: true,
    });
    return { fileName: resolved.fileName, isAdminUploaded: true };
  }

  const link = document.createElement('a');
  link.href = resolved.url;
  link.download = resolved.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (resolved.shouldRevokeOnClose) {
    setTimeout(() => {
      try {
        URL.revokeObjectURL(resolved.url);
      } catch {}
    }, 15000);
  }
  return { fileName: resolved.fileName, isAdminUploaded: false };
}

/**
 * Activates or deactivates an owned reward item in `users/{uid}/inventory/{itemId}`
 * and persists `equippedRewards` onto `users/{uid}` (and cosmetic highlights onto `leaderboard/{uid}`).
 */
export async function toggleInventoryItemActivation(params: {
  uid: string;
  currentEquipped: EquippedRewards | undefined;
  inventory: UserInventoryItem[];
  itemId: string;
  activate: boolean;
}): Promise<{ success: boolean; error?: string; nextEquipped?: EquippedRewards }> {
  const computed = computeEquippedRewardsUpdate(
    params.currentEquipped,
    params.inventory,
    params.itemId,
    params.activate
  );
  if (!computed.valid) {
    return { success: false, error: computed.error };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const batch = writeBatch(db);

  batch.update(doc(db, 'users', params.uid, 'inventory', params.itemId), {
    isActive: params.activate,
    ...(params.activate ? { activatedAt: nowIso, activatedAtMs: nowMs } : {}),
  });

  for (const prevId of computed.deactivatedItemIds) {
    batch.update(doc(db, 'users', params.uid, 'inventory', prevId), {
      isActive: false,
    });
  }

  batch.update(doc(db, 'users', params.uid), {
    equippedRewards: computed.nextEquipped,
    lastActiveAt: nowIso,
    lastActiveAtMs: nowMs,
  });

  await batch.commit();

  try {
    const lbRef = doc(db, 'leaderboard', params.uid);
    const lbSnap = await getDoc(lbRef);
    if (lbSnap.exists()) {
      await updateDoc(lbRef, {
        avatarKey: computed.nextEquipped.avatarKey || '',
        leaderboardFrameKey: computed.nextEquipped.leaderboardFrameKey || '',
        crownKey: computed.nextEquipped.crownKey || '',
        vipTagKey: computed.nextEquipped.vipTagKey || '',
        badgeLabel: computed.nextEquipped.badgeLabel || '',
        usernameEffectKey: computed.nextEquipped.usernameEffectKey || '',
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      });
    }
  } catch {
    // Non-fatal if leaderboard doc does not exist yet
  }

  try {
    const dirRef = doc(db, 'userDirectory', params.uid);
    const dirSnap = await getDoc(dirRef);
    if (dirSnap.exists()) {
      await updateDoc(dirRef, {
        avatarKey: computed.nextEquipped.avatarKey || '',
      });
    }
  } catch {
    // Non-fatal if directory entry does not exist yet
  }

  return { success: true, nextEquipped: computed.nextEquipped };
}
