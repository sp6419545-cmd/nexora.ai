import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Upload,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  Coins,
  Package,
  ShoppingBag,
  BarChart3,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  RefreshCw,
  Image as ImageIcon,
  Sparkles,
  BookOpen,
  FileText,
  Lock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type {
  StoreClassScope,
  StoreSubjectScope,
  StudyMaterialProductType,
  XpRewardEffectSlot,
  XpStoreAvailability,
  XpStoreCategory,
  XpStoreItem,
  XpStoreItemStatus,
} from '../../types';
import {
  categorizeStoreItemsForAdmin,
  formatStudyClassScopeLabel,
  formatStudySubjectLabel,
  inferDefaultEffectSlotForCategory,
  inferEffectKeyForStudyType,
  INITIAL_XP_STORE_ITEMS,
  isStudyMaterialCategory,
  normalizeDisplayStoreCategory,
  PREMIUM_STUDY_MATERIAL_TYPES,
  resolveStoreItemImageUrl,
  STUDY_CLASS_SCOPE_OPTIONS,
  STUDY_SUBJECT_OPTIONS,
  validateStoreImageFile,
  validateStoreItemInput,
  validateStudyMaterialFile,
  XP_STORE_CATEGORIES,
} from '../../utils/xpStoreUtils';
import {
  uploadXpStoreItemImage,
  uploadXpStoreStudyMaterialFile,
  type UploadedStudyFilePayload,
} from '../../services/xpStoreService';

type AdminStoreTab =
  | 'studyMaterials'
  | 'published'
  | 'drafts'
  | 'outOfStock'
  | 'disabled'
  | 'analytics';

const EFFECT_SLOTS: Array<{ value: XpRewardEffectSlot; label: string }> = [
  { value: 'studyReward', label: 'Premium Study Material / PDF' },
  { value: 'profileFrame', label: 'Profile Frame' },
  { value: 'avatar', label: 'Special Avatar' },
  { value: 'badge', label: 'Profile / Exclusive Badge' },
  { value: 'profileBackground', label: 'Profile Banner Background' },
  { value: 'appTheme', label: 'App Theme Accent' },
  { value: 'chatTheme', label: 'Chat Theme' },
  { value: 'chatBackground', label: 'Chat Background' },
  { value: 'usernameEffect', label: 'Username Color / Effect' },
  { value: 'crown', label: 'Golden Crown' },
  { value: 'vipTag', label: 'VIP Profile Tag' },
  { value: 'leaderboardFrame', label: 'Leaderboard Frame' },
  { value: 'custom', label: 'Custom Collectible' },
];

const AVATAR_DESIGN_PRESETS: Array<{ value: string; label: string }> = [
  { value: 'basic_avatar', label: 'Basic Avatar (Classic Circular)' },
  { value: 'premium_avatar', label: 'Premium Avatar (Octagonal Crest)' },
  { value: 'gaming_avatar', label: 'Gaming Avatar (Controller HUD Notch)' },
  { value: 'developer_avatar', label: 'Developer Avatar (Hexagon Terminal)' },
  { value: 'cyber_tech_avatar', label: 'Cyber Tech Avatar (Neon Chamfer Circuit)' },
  { value: 'legendary_avatar', label: 'Legendary Avatar (Animated Prism Shield)' },
  { value: 'scholar_nova', label: 'Scholar Nova (Orbital Star Crest)' },
];

interface ProductFormState {
  id?: string;
  name: string;
  description: string;
  imageUrl: string;
  imageStoragePath?: string;
  priceXp: string;
  category: XpStoreCategory;
  availability: XpStoreAvailability;
  stockQuantity: string;
  status: XpStoreItemStatus;
  effectSlot: XpRewardEffectSlot;
  effectKey: string;
  studyProductType: StudyMaterialProductType;
  classLevel: StoreClassScope;
  subjectId: StoreSubjectScope;
  chapterTopic: string;
  existingStudyFileName?: string;
  existingStudyFileSize?: string;
  hasExistingStudyFile?: boolean;
  protectedStudyAsset?: UploadedStudyFilePayload;
}

const EMPTY_GENERAL_FORM: ProductFormState = {
  name: '',
  description: '',
  imageUrl: '',
  priceXp: '500',
  category: 'Profile Customization',
  availability: 'unlimited',
  stockQuantity: '',
  status: 'published',
  effectSlot: 'profileFrame',
  effectKey: '',
  studyProductType: 'Premium Digital Notes',
  classLevel: 'common',
  subjectId: 'general',
  chapterTopic: '',
};

const EMPTY_STUDY_FORM: ProductFormState = {
  name: '',
  description: '',
  imageUrl: '',
  priceXp: '500',
  category: 'Premium Study Materials',
  availability: 'unlimited',
  stockQuantity: '',
  status: 'published',
  effectSlot: 'studyReward',
  effectKey: 'premium_digital_notes',
  studyProductType: 'Premium Digital Notes',
  classLevel: '8',
  subjectId: 'physics',
  chapterTopic: '',
};

export const AdminXpStorePanel: React.FC = () => {
  const {
    adminXpStoreItems,
    adminXpPurchases,
    saveAdminStoreItem,
    updateAdminStoreItemFields,
    deleteAdminStoreItem,
    seedDefaultStoreItems,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminStoreTab>('studyMaterials');
  const [studyClassFilter, setStudyClassFilter] = useState<'all' | StoreClassScope>('all');
  const [studySubjectFilter, setStudySubjectFilter] = useState<'all' | StoreSubjectScope>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_STUDY_FORM);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingStudyFile, setUploadingStudyFile] = useState(false);
  const [studyFileProgress, setStudyFileProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<XpStoreItem | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const studyFileInputRef = useRef<HTMLInputElement | null>(null);

  const buckets = useMemo(
    () => categorizeStoreItemsForAdmin(adminXpStoreItems),
    [adminXpStoreItems]
  );

  const filteredStudyMaterials = useMemo(() => {
    return buckets.studyMaterials.filter((item) => {
      if (studyClassFilter !== 'all' && (item.classLevel || 'common') !== studyClassFilter) {
        return false;
      }
      if (studySubjectFilter !== 'all' && (item.subjectId || 'general') !== studySubjectFilter) {
        return false;
      }
      return true;
    });
  }, [buckets.studyMaterials, studyClassFilter, studySubjectFilter]);

  const totalXpRedeemed = useMemo(
    () => adminXpPurchases.reduce((sum, p) => sum + (p.xpSpent || 0), 0),
    [adminXpPurchases]
  );

  const purchaseStatsByItem = useMemo(() => {
    const map = new Map<
      string,
      { itemName: string; category: string; count: number; totalXp: number }
    >();
    for (const p of adminXpPurchases) {
      const existing = map.get(p.itemId) || {
        itemName: p.itemName,
        category: p.category,
        count: 0,
        totalXp: 0,
      };
      existing.count += 1;
      existing.totalXp += p.xpSpent;
      map.set(p.itemId, existing);
    }
    return Array.from(map.entries())
      .map(([itemId, stats]) => ({ itemId, ...stats }))
      .sort((a, b) => b.count - a.count || b.totalXp - a.totalXp);
  }, [adminXpPurchases]);

  const isStudyForm = isStudyMaterialCategory(form.category);

  const openCreateGeneralModal = () => {
    setForm({ ...EMPTY_GENERAL_FORM });
    setFormError(null);
    setUploadProgress(0);
    setStudyFileProgress(0);
    setModalOpen(true);
  };

  const openCreateAvatarModal = () => {
    setForm({
      ...EMPTY_GENERAL_FORM,
      category: 'Profile Customization',
      effectSlot: 'avatar',
      effectKey: 'cyber_tech_avatar',
      priceXp: '1500',
    });
    setFormError(null);
    setUploadProgress(0);
    setStudyFileProgress(0);
    setModalOpen(true);
  };

  const openCreateStudyModal = () => {
    const defaultStudioCover = resolveStoreItemImageUrl({
      id: 'new_study_item',
      imageUrl: '',
      category: 'Premium Study Materials',
      effectSlot: 'studyReward',
      effectKey: 'premium_digital_notes',
      studyProductType: 'Premium Digital Notes',
    });
    setForm({
      ...EMPTY_STUDY_FORM,
      imageUrl: defaultStudioCover,
    });
    setFormError(null);
    setUploadProgress(0);
    setStudyFileProgress(0);
    setModalOpen(true);
  };

  const openEditModal = (item: XpStoreItem) => {
    const normalizedCat = normalizeDisplayStoreCategory(item.category);
    setForm({
      id: item.id,
      name: item.name,
      description: item.description,
      imageUrl: resolveStoreItemImageUrl(item),
      imageStoragePath: item.imageStoragePath,
      priceXp: String(item.priceXp),
      category: normalizedCat,
      availability: item.availability,
      stockQuantity:
        item.stockQuantity !== null && item.stockQuantity !== undefined
          ? String(item.stockQuantity)
          : '',
      status: item.status,
      effectSlot: item.effectSlot,
      effectKey: item.effectKey,
      studyProductType: item.studyProductType || 'Premium Digital Notes',
      classLevel: item.classLevel || 'common',
      subjectId: item.subjectId || 'general',
      chapterTopic: item.chapterTopic || '',
      existingStudyFileName: item.studyFileName,
      existingStudyFileSize: item.studyFileSize,
      hasExistingStudyFile: Boolean(item.hasStudyFile),
      protectedStudyAsset: undefined,
    });
    setFormError(null);
    setUploadProgress(0);
    setStudyFileProgress(0);
    setModalOpen(true);
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setFormError(null);

    const check = validateStoreImageFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!check.valid) {
      setFormError(
        check.error || 'Please choose a valid PNG, JPG, JPEG, or WEBP image (max 5 MB).'
      );
      return;
    }

    setUploadingImage(true);
    setUploadProgress(15);
    try {
      const tempId = form.id || `item_${Date.now()}`;
      const uploaded = await uploadXpStoreItemImage(file, tempId, (pct) =>
        setUploadProgress(pct)
      );
      setForm((prev) => ({
        ...prev,
        imageUrl: uploaded.imageUrl,
        imageStoragePath: uploaded.imageStoragePath,
      }));
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Image upload failed. Please try again.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleStudyFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setFormError(null);

    const check = validateStudyMaterialFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!check.valid) {
      setFormError(
        check.error ||
          'Please upload a supported educational document (PDF, DOC, DOCX, TXT, PNG, JPG, or WEBP).'
      );
      return;
    }

    setUploadingStudyFile(true);
    setStudyFileProgress(12);
    try {
      const tempId = form.id || `study_${Date.now()}`;
      const uploaded = await uploadXpStoreStudyMaterialFile(file, tempId, (pct) =>
        setStudyFileProgress(pct)
      );
      setForm((prev) => ({
        ...prev,
        protectedStudyAsset: uploaded,
      }));
    } catch (err: unknown) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Study material document upload failed. Please try again.'
      );
    } finally {
      setUploadingStudyFile(false);
    }
  };

  const applyStudioCoverForCurrentType = () => {
    const resolved = resolveStoreItemImageUrl({
      id: form.id || 'preview',
      imageUrl: '',
      category: form.category,
      effectSlot: form.effectSlot,
      effectKey: isStudyForm
        ? inferEffectKeyForStudyType(form.studyProductType)
        : form.effectKey,
      studyProductType: isStudyForm ? form.studyProductType : undefined,
    });
    setForm((prev) => ({
      ...prev,
      imageUrl: resolved,
      imageStoragePath: undefined,
    }));
  };

  const handleSaveProduct = async (statusOverride?: XpStoreItemStatus) => {
    if (saving || uploadingImage || uploadingStudyFile) return;
    setFormError(null);

    const effectiveStatus = statusOverride || form.status;
    const parsedPrice = Number.parseInt(form.priceXp, 10);
    const parsedStock =
      form.availability === 'limited'
        ? form.stockQuantity.trim() === ''
          ? NaN
          : Number.parseInt(form.stockQuantity, 10)
        : null;

    if (
      isStudyForm &&
      !form.id &&
      effectiveStatus === 'published' &&
      !form.protectedStudyAsset &&
      !form.hasExistingStudyFile
    ) {
      setFormError(
        'Please upload the actual Study Material file (PDF, planner, mind map, or document) before publishing.'
      );
      return;
    }

    const validation = validateStoreItemInput({
      name: form.name,
      description: form.description,
      priceXp: parsedPrice,
      category: form.category,
      availability: form.availability,
      stockQuantity: parsedStock,
      status: effectiveStatus,
      imageUrl: form.imageUrl,
      classLevel: isStudyForm ? form.classLevel : undefined,
      subjectId: isStudyForm ? form.subjectId : undefined,
      studyProductType: isStudyForm ? form.studyProductType : undefined,
    });
    if (!validation.valid) {
      setFormError(validation.error || 'Please complete all required fields.');
      return;
    }

    setSaving(true);
    try {
      await saveAdminStoreItem({
        id: form.id,
        name: form.name.trim(),
        description: form.description.trim(),
        imageUrl: form.imageUrl.trim(),
        imageStoragePath: form.imageStoragePath,
        priceXp: parsedPrice,
        category: form.category,
        availability: form.availability,
        stockQuantity: form.availability === 'limited' ? parsedStock : null,
        status: effectiveStatus,
        effectSlot: isStudyForm ? 'studyReward' : form.effectSlot,
        effectKey:
          form.effectKey.trim() ||
          (isStudyForm ? inferEffectKeyForStudyType(form.studyProductType) : undefined),
        ...(isStudyForm
          ? {
              studyProductType: form.studyProductType,
              classLevel: form.classLevel,
              subjectId: form.subjectId,
              chapterTopic: form.chapterTopic.trim() || undefined,
              hasStudyFile: Boolean(form.protectedStudyAsset || form.hasExistingStudyFile),
              studyFileName:
                form.protectedStudyAsset?.fileName || form.existingStudyFileName,
              studyFileMimeType: form.protectedStudyAsset?.mimeType,
              studyFileSize:
                form.protectedStudyAsset?.fileSize || form.existingStudyFileSize,
              studyFileSizeBytes: form.protectedStudyAsset?.fileSizeBytes,
              protectedStudyAsset: form.protectedStudyAsset,
            }
          : {}),
      });

      setModalOpen(false);
      setBannerMessage({
        type: 'success',
        text:
          effectiveStatus === 'published'
            ? `"${form.name.trim()}" is now published live in the NAXORA XP Store.`
            : `"${form.name.trim()}" saved as ${effectiveStatus}.`,
      });
      if (isStudyForm && effectiveStatus === 'published') setActiveTab('studyMaterials');
      else if (effectiveStatus === 'draft') setActiveTab('drafts');
      else if (effectiveStatus === 'disabled') setActiveTab('disabled');
      else setActiveTab('published');
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to save store item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item: XpStoreItem, nextStatus: XpStoreItemStatus) => {
    try {
      await updateAdminStoreItemFields(item.id, { status: nextStatus });
      setBannerMessage({
        type: 'success',
        text: `"${item.name}" updated to ${nextStatus}.`,
      });
    } catch (err: unknown) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update status.',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminStoreItem(deleteTarget.id);
      setBannerMessage({
        type: 'success',
        text: `"${deleteTarget.name}" removed from store catalog. Existing student purchases and study material access remain permanently preserved.`,
      });
    } catch (err: unknown) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove item.',
      });
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleSeedDefaults = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      const added = await seedDefaultStoreItems();
      setBannerMessage({
        type: 'success',
        text:
          added > 0
            ? `Synced ${added} default XP Store items & authentic product cover images into Firestore.`
            : `All ${INITIAL_XP_STORE_ITEMS.length} default XP Store items (including Premium Study Materials) are already up to date.`,
      });
    } catch (err: unknown) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to sync default catalog.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const activeList: XpStoreItem[] =
    activeTab === 'studyMaterials'
      ? filteredStudyMaterials
      : activeTab === 'published'
      ? buckets.published
      : activeTab === 'drafts'
      ? buckets.drafts
      : activeTab === 'outOfStock'
      ? buckets.outOfStock
      : activeTab === 'disabled'
      ? buckets.disabled
      : [];

  return (
    <div className="space-y-6">
      {/* Header & Primary Action Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>XP Store Management</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload Premium Study Materials (PDF notes, planners, mind maps) and digital XP rewards directly to protected cloud storage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSeedDefaults}
            disabled={seeding}
            className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>
              {seeding ? 'Syncing...' : `Sync ${INITIAL_XP_STORE_ITEMS.length} Default Items`}
            </span>
          </button>

          <button
            type="button"
            onClick={openCreateAvatarModal}
            className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 hover:border-amber-500 text-amber-800 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>Add Custom Avatar</span>
          </button>

          <button
            type="button"
            onClick={openCreateGeneralModal}
            className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Add New Item</span>
          </button>

          <button
            type="button"
            data-testid="admin-add-study-product-btn"
            onClick={openCreateStudyModal}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>Add Study Product</span>
          </button>
        </div>
      </div>

      {bannerMessage && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs font-bold flex items-center justify-between border ${
            bannerMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {bannerMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {bannerMessage.text}
          </span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            label: 'Study Materials',
            value: buckets.studyMaterials.length,
            color: 'text-indigo-600 dark:text-indigo-400',
          },
          {
            label: 'Published',
            value: buckets.published.length,
            color: 'text-emerald-600 dark:text-emerald-400',
          },
          {
            label: 'Drafts',
            value: buckets.drafts.length,
            color: 'text-amber-600 dark:text-amber-400',
          },
          {
            label: 'Disabled / OOS',
            value: buckets.disabled.length + buckets.outOfStock.length,
            color: 'text-slate-600 dark:text-slate-400',
          },
          {
            label: 'Total Purchases',
            value: adminXpPurchases.length,
            color: 'text-sky-600 dark:text-sky-400',
          },
          {
            label: 'XP Redeemed',
            value: `${totalXpRedeemed.toLocaleString()} XP`,
            color: 'text-purple-600 dark:text-purple-400',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 p-3.5"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {stat.label}
            </p>
            <p className={`text-lg font-black tabular-nums mt-1 ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {(
          [
            {
              id: 'studyMaterials',
              label: `Study Materials (${buckets.studyMaterials.length})`,
            },
            { id: 'published', label: `All Published (${buckets.published.length})` },
            { id: 'drafts', label: `Drafts (${buckets.drafts.length})` },
            { id: 'outOfStock', label: `Out of Stock (${buckets.outOfStock.length})` },
            { id: 'disabled', label: `Disabled (${buckets.disabled.length})` },
            {
              id: 'analytics',
              label: `Purchases & Analytics (${adminXpPurchases.length})`,
            },
          ] as Array<{ id: AdminStoreTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Study Materials Class & Subject Filters */}
      {activeTab === 'studyMaterials' && (
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
              Class:
            </span>
            {(
              [
                { value: 'all', label: 'All Classes' },
                { value: 'common', label: 'Common' },
                { value: '8', label: 'Class 8' },
                { value: '9', label: 'Class 9' },
                { value: '10', label: 'Class 10' },
              ] as Array<{ value: 'all' | StoreClassScope; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStudyClassFilter(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  studyClassFilter === opt.value
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="admin-study-subject-filter"
              className="text-[11px] font-bold uppercase tracking-wider text-slate-500 shrink-0"
            >
              Subject:
            </label>
            <select
              id="admin-study-subject-filter"
              value={studySubjectFilter}
              onChange={(e) =>
                setStudySubjectFilter(e.target.value as 'all' | StoreSubjectScope)
              }
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              <option value="all">All Subjects</option>
              {STUDY_SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Product Cards or Purchases & Analytics View */}
      {activeTab === 'analytics' ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <span>Purchase Count &amp; XP Spent per Product</span>
            </h3>
            {purchaseStatsByItem.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No student purchases recorded yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {purchaseStatsByItem.map((st) => (
                  <div
                    key={st.itemId}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {st.itemName}
                      </p>
                      <p className="text-[11px] text-slate-500">{st.category}</p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                        {st.count} sold
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {st.totalXp.toLocaleString()} XP
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Student Purchase History
              </h3>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                Total: {totalXpRedeemed.toLocaleString()} XP
              </span>
            </div>
            {adminXpPurchases.length === 0 ? (
              <p className="text-xs text-slate-500 p-6 text-center">
                No completed student XP redemptions yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider text-[10px]">
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-4">Product</th>
                      <th className="py-2.5 px-4 text-right">XP Spent</th>
                      <th className="py-2.5 px-4 text-right">Balance</th>
                      <th className="py-2.5 px-4 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {adminXpPurchases.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">{p.userName}</p>
                          <p className="text-[11px] text-slate-500">{p.userEmail}</p>
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-800 dark:text-slate-200">
                          {p.itemName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-extrabold text-indigo-600 dark:text-amber-300 tabular-nums">
                          {p.xpSpent.toLocaleString()} XP
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-500 tabular-nums">
                          {p.previousBalance.toLocaleString()} → {p.newBalance.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-500 whitespace-nowrap">
                          {new Date(p.purchasedAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : activeList.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
          <Package className="w-9 h-9 text-slate-400 mx-auto" />
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No items match this section yet
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Click &ldquo;Add Study Product&rdquo; to upload a new PDF study pack or &ldquo;Add New Item&rdquo; for digital rewards.
            </p>
          </div>
          <button
            type="button"
            onClick={activeTab === 'studyMaterials' ? openCreateStudyModal : openCreateGeneralModal}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {activeTab === 'studyMaterials' ? 'Add Study Product' : 'Add New Item'}
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {activeList.map((item) => {
            const isStudy = isStudyMaterialCategory(item.category);
            const fallbackCover = resolveStoreItemImageUrl({ ...item, imageUrl: '' });
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div>
                  <div className="relative aspect-[16/9] bg-slate-900 overflow-hidden">
                    <img
                      src={resolveStoreItemImageUrl(item)}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (e.currentTarget.src !== fallbackCover) {
                          e.currentTarget.src = fallbackCover;
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10px] font-bold">
                        {item.category}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                          item.status === 'published'
                            ? 'bg-emerald-600 text-white'
                            : item.status === 'draft'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-700 text-slate-200'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-extrabold text-sm text-slate-900 dark:text-white leading-snug">
                        {item.name}
                      </h4>
                      <span className="text-sm font-black text-indigo-600 dark:text-amber-300 tabular-nums shrink-0">
                        {item.priceXp.toLocaleString()} XP
                      </span>
                    </div>

                    {isStudy && (
                      <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                        {formatStudyClassScopeLabel(item.classLevel)} &middot;{' '}
                        {formatStudySubjectLabel(item.subjectId)}
                        {item.chapterTopic ? ` · ${item.chapterTopic}` : ''}
                      </p>
                    )}

                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {item.description}
                    </p>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span className="inline-flex items-center gap-1 truncate">
                        {isStudy ? (
                          <>
                            <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="truncate">
                              {item.studyFileName || 'Protected PDF Pack'}
                            </span>
                          </>
                        ) : (
                          <span>
                            Stock:{' '}
                            {item.availability === 'unlimited'
                              ? 'Unlimited'
                              : `${item.stockQuantity ?? 0} left`}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 ml-2">Purchased: {item.purchaseCount || 0}</span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    {item.status === 'published' ? (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item, 'disabled')}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Unpublish</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item, 'published')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Publish</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label={`Delete ${item.name}`}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Store Item or Study Product Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-store-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3
                  id="admin-store-modal-title"
                  className="text-lg font-extrabold text-slate-900 dark:text-white"
                >
                  {form.id
                    ? isStudyForm
                      ? 'Edit Study Material Product'
                      : 'Edit XP Store Item'
                    : isStudyForm
                    ? 'Add Premium Study Product'
                    : 'Add New XP Store Item'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isStudyForm
                    ? 'Upload a cover image and protected PDF/document file. Students unlock access only after purchasing with XP.'
                    : 'Upload product artwork, configure XP pricing, and publish directly to the live student store.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close product form"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 flex items-start gap-2 text-xs font-semibold text-rose-700 dark:text-rose-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Product Name & XP Price */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder={
                      isStudyForm
                        ? 'e.g., Class 9 Physics Force & Laws Revision Notes'
                        : 'e.g., Premium Profile Frame'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    XP Price *
                  </label>
                  <div className="relative">
                    <Coins className="w-4 h-4 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      value={form.priceXp}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, priceXp: e.target.value }))
                      }
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Product Description */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Product Description *
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder={
                    isStudyForm
                      ? 'Summarize what chapters, formulas, mind maps, or important exam questions are included in this study file...'
                      : 'Describe what students unlock and how this reward enhances their NAXORA profile...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                />
              </div>

              {/* Category + Study-Specific Metadata (Type, Class, Subject, Chapter/Topic) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Product Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const nextCat = e.target.value as XpStoreCategory;
                      const nextIsStudy = isStudyMaterialCategory(nextCat);
                      setForm((prev) => ({
                        ...prev,
                        category: nextCat,
                        effectSlot: inferDefaultEffectSlotForCategory(nextCat),
                        effectKey: nextIsStudy
                          ? inferEffectKeyForStudyType(prev.studyProductType)
                          : prev.effectKey,
                      }));
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {XP_STORE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {isStudyForm ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Study Material Type *
                    </label>
                    <select
                      value={form.studyProductType}
                      onChange={(e) => {
                        const nextType = e.target.value as StudyMaterialProductType;
                        setForm((prev) => ({
                          ...prev,
                          studyProductType: nextType,
                          effectKey: inferEffectKeyForStudyType(nextType),
                        }));
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      {PREMIUM_STUDY_MATERIAL_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Reward Activation Slot
                    </label>
                    <select
                      value={form.effectSlot}
                      onChange={(e) => {
                        const nextSlot = e.target.value as XpRewardEffectSlot;
                        setForm((prev) => ({
                          ...prev,
                          effectSlot: nextSlot,
                          effectKey:
                            nextSlot === 'avatar' && !prev.effectKey
                              ? 'cyber_tech_avatar'
                              : prev.effectKey,
                        }));
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      {EFFECT_SLOTS.map((slot) => (
                        <option key={slot.value} value={slot.value}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {!isStudyForm && form.effectSlot === 'avatar' && (
                <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-4 space-y-2">
                  <label className="block text-xs font-bold text-slate-800 dark:text-amber-200">
                    Dynamic Avatar Container Shape *
                  </label>
                  <select
                    value={form.effectKey || 'cyber_tech_avatar'}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, effectKey: e.target.value }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {AVATAR_DESIGN_PRESETS.map((preset) => (
                      <option key={preset.value} value={preset.value}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Students who equip this avatar get this custom container geometry &amp; visual effects across their Profile, Navbar, Chats, and Gaming Zone.
                  </p>
                </div>
              )}

              {isStudyForm && (
                <div className="rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-900/60 p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Class Selection *
                      </label>
                      <select
                        value={form.classLevel}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            classLevel: e.target.value as StoreClassScope,
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      >
                        {STUDY_CLASS_SCOPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                        Subject *
                      </label>
                      <select
                        value={form.subjectId}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            subjectId: e.target.value as StoreSubjectScope,
                          }))
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      >
                        {STUDY_SUBJECT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Chapter or Topic
                    </label>
                    <input
                      type="text"
                      value={form.chapterTopic}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, chapterTopic: e.target.value }))
                      }
                      placeholder="e.g., Laws of Motion, Organic Chemistry, or Full Syllabus Revision"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  {/* Protected Actual Study Material File Upload */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Actual Study Material File (PDF, DOC, DOCX, TXT, or Sheet Image — max 25 MB) *
                    </label>
                    <input
                      ref={studyFileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/png,image/jpeg,image/webp"
                      onChange={handleStudyFileSelect}
                      className="hidden"
                    />

                    {form.protectedStudyAsset ? (
                      <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {form.protectedStudyAsset.fileName}
                            </p>
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              <span>
                                {form.protectedStudyAsset.fileSize} &middot; Stored in protected purchase-gated storage
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={uploadingStudyFile}
                            onClick={() => studyFileInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Replace File
                          </button>
                          <button
                            type="button"
                            disabled={uploadingStudyFile}
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                protectedStudyAsset: undefined,
                              }))
                            }
                            className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : form.hasExistingStudyFile ? (
                      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {form.existingStudyFileName || 'Attached Protected Study Material'}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {form.existingStudyFileSize
                                ? `${form.existingStudyFileSize} · `
                                : ''}
                              Currently protected for buyers
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={uploadingStudyFile}
                          onClick={() => studyFileInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Upload Replacement File
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={uploadingStudyFile}
                        onClick={() => studyFileInputRef.current?.click()}
                        className="w-full rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-800 hover:border-indigo-500 p-5 flex flex-col items-center justify-center gap-2 bg-white dark:bg-slate-900 transition-colors cursor-pointer"
                      >
                        {uploadingStudyFile ? (
                          <>
                            <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
                            <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                              Uploading protected study document... {studyFileProgress}%
                            </p>
                          </>
                        ) : (
                          <>
                            <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                              <FileText className="w-5 h-5" />
                            </div>
                            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                              Upload PDF Notes, Revision Planner, or Mind Map File
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Stored privately — students cannot download or preview until purchased with XP
                            </p>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Product Cover Image Upload */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Product Cover Image (PNG, JPG, JPEG, WEBP — max 5 MB) *
                  </label>
                  <button
                    type="button"
                    onClick={applyStudioCoverForCurrentType}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Use Default Studio Cover
                  </button>
                </div>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  onChange={handleImageFileSelect}
                  className="hidden"
                />

                {form.imageUrl ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-950">
                    <div className="relative aspect-[16/9] max-h-52 w-full overflow-hidden">
                      <img
                        src={form.imageUrl}
                        alt="Uploaded cover preview"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {form.imageUrl.startsWith('/store-images/')
                          ? 'Studio product cover ready (or upload your own)'
                          : 'Saved to permanent storage'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => imageInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Replace Image</span>
                        </button>
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              imageUrl: '',
                              imageStoragePath: undefined,
                            }))
                          }
                          className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Image</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400 p-6 flex flex-col items-center justify-center gap-2 bg-slate-50 dark:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    {uploadingImage ? (
                      <>
                        <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
                        <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                          Uploading cover image... {uploadProgress}%
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="w-11 h-11 rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                          <Upload className="w-5 h-5" />
                        </div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                          Click to upload product cover image from device
                        </p>
                        <p className="text-[11px] text-slate-500">
                          PNG, JPG, JPEG, or WEBP &middot; Saved permanently to cloud storage
                        </p>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Availability, Stock Quantity & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Availability
                  </label>
                  <select
                    value={form.availability}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        availability: e.target.value as XpStoreAvailability,
                        stockQuantity:
                          e.target.value === 'limited' ? prev.stockQuantity || '25' : '',
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    <option value="unlimited">Unlimited</option>
                    <option value="limited">Limited Stock</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Stock Quantity {form.availability === 'limited' ? '*' : '(Optional)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={form.availability === 'unlimited'}
                    value={form.availability === 'unlimited' ? '' : form.stockQuantity}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, stockQuantity: e.target.value }))
                    }
                    placeholder={form.availability === 'unlimited' ? 'Unlimited' : 'e.g., 50'}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Product Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        status: e.target.value as XpStoreItemStatus,
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    <option value="published">Published (Live in XP Store)</option>
                    <option value="draft">Draft (Hidden from students)</option>
                    <option value="disabled">Disabled (Hidden from store)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Publish & Save as Draft Footer */}
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || uploadingImage || uploadingStudyFile}
                onClick={() => handleSaveProduct('draft')}
                className="px-4 py-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-xs font-extrabold hover:bg-amber-200/70 transition-colors cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={saving || uploadingImage || uploadingStudyFile}
                onClick={() => handleSaveProduct('published')}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="w-4 h-4" />
                    <span>Publish to XP Store</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Soft-Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Remove &ldquo;{deleteTarget.name}&rdquo; from XP Store?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              This product will be removed from the store catalog so no new purchases can occur. Students who already purchased it keep permanent access in My Inventory.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Remove from Store
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
