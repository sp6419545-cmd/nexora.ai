import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Search,
  ShoppingBag,
  CheckCircle2,
  Lock,
  AlertCircle,
  Package,
  Coins,
  X,
  ArrowRight,
  Layers,
  Loader2,
  ShieldCheck,
  FileText,
  GraduationCap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type {
  StoreClassScope,
  StoreSubjectScope,
  XpStoreCategory,
  XpStoreItem,
} from '../../types';
import {
  evaluatePurchaseEligibility,
  filterStoreItemsForUser,
  formatStudyClassScopeLabel,
  formatStudySubjectLabel,
  INSUFFICIENT_XP_MESSAGE,
  isStoreItemOutOfStock,
  isStudyMaterialCategory,
  normalizeDisplayStoreCategory,
  resolveAvatarVisualProfile,
  resolveStoreItemImageUrl,
  STUDY_CLASS_SCOPE_OPTIONS,
  STUDY_SUBJECT_OPTIONS,
  XP_STORE_CATEGORIES,
} from '../../utils/xpStoreUtils';
import { normalizeStudentSchoolClass } from '../../utils/classPortalUtils';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';

interface XpStoreViewProps {
  compact?: boolean;
}

export const XpStoreView: React.FC<XpStoreViewProps> = ({ compact = false }) => {
  const {
    user,
    isAdmin,
    xpStoreItems,
    userInventory,
    purchaseStoreItem,
    openProfileHub,
  } = useApp();

  const studentClass = normalizeStudentSchoolClass(user.grade, '8');

  const [selectedCategory, setSelectedCategory] = useState<XpStoreCategory | 'All'>('All');
  const [selectedSubject, setSelectedSubject] = useState<StoreSubjectScope | 'all'>('all');
  const [adminClassScope, setAdminClassScope] = useState<StoreClassScope | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'affordable' | 'owned'>('all');
  const [previewItem, setPreviewItem] = useState<XpStoreItem | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [purchaseSuccess, setPurchaseSuccess] = useState<{
    itemName: string;
    isStudyMaterial: boolean;
    xpSpent: number;
    remainingBalance: number;
  } | null>(null);

  const ownedItemIds = useMemo(
    () => new Set(userInventory.map((inv) => inv.itemId)),
    [userInventory]
  );

  // Strict class-isolated catalog visible to the active student (or full catalog for admin)
  const visibleCatalogItems = useMemo(
    () =>
      filterStoreItemsForUser(xpStoreItems, {
        userGrade: studentClass,
        isAdmin,
      }),
    [xpStoreItems, studentClass, isAdmin]
  );

  const filteredItems = useMemo(() => {
    const base = filterStoreItemsForUser(xpStoreItems, {
      category: selectedCategory,
      subjectId:
        selectedCategory === 'All' || isStudyMaterialCategory(selectedCategory)
          ? selectedSubject
          : 'all',
      classScope: isAdmin ? adminClassScope : 'all',
      searchQuery,
      userGrade: studentClass,
      isAdmin,
    });
    if (filterMode === 'affordable') {
      return base.filter(
        (item) =>
          user.xp >= item.priceXp &&
          !ownedItemIds.has(item.id) &&
          !isStoreItemOutOfStock(item)
      );
    }
    if (filterMode === 'owned') {
      return base.filter((item) => ownedItemIds.has(item.id));
    }
    return base;
  }, [
    xpStoreItems,
    selectedCategory,
    selectedSubject,
    adminClassScope,
    searchQuery,
    filterMode,
    studentClass,
    isAdmin,
    user.xp,
    ownedItemIds,
  ]);

  const showStudyFilters =
    selectedCategory === 'All' || isStudyMaterialCategory(selectedCategory);

  const handleOpenPreview = (item: XpStoreItem) => {
    setPreviewItem(item);
    setPurchaseError(null);
    setPurchaseSuccess(null);
  };

  const handleCloseModal = () => {
    if (isPurchasing) return;
    setPreviewItem(null);
    setPurchaseError(null);
    setPurchaseSuccess(null);
  };

  const handleConfirmPurchase = async () => {
    if (!previewItem || isPurchasing) return;
    setPurchaseError(null);

    const check = evaluatePurchaseEligibility({
      userXp: user.xp,
      item: previewItem,
      ownedItemIds,
      userGrade: studentClass,
      isAdmin,
    });
    if (!check.allowed) {
      setPurchaseError(check.error || INSUFFICIENT_XP_MESSAGE);
      return;
    }

    setIsPurchasing(true);
    try {
      const result = await purchaseStoreItem(previewItem);
      if (!result.success) {
        setPurchaseError(result.error || INSUFFICIENT_XP_MESSAGE);
      } else {
        setPurchaseSuccess({
          itemName: previewItem.name,
          isStudyMaterial: isStudyMaterialCategory(previewItem.category),
          xpSpent: previewItem.priceXp,
          remainingBalance: result.newBalance ?? Math.max(0, user.xp - previewItem.priceXp),
        });
      }
    } finally {
      setIsPurchasing(false);
    }
  };

  const modalEligibility = useMemo(() => {
    if (!previewItem) return null;
    return evaluatePurchaseEligibility({
      userXp: user.xp,
      item: previewItem,
      ownedItemIds,
      userGrade: studentClass,
      isAdmin,
    });
  }, [previewItem, user.xp, ownedItemIds, studentClass, isAdmin]);

  return (
    <div className="space-y-6">
      {/* Header Summary Banner (compact single-row bar when nested inside User Profile Hub) */}
      {compact ? (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>NAXORA XP Store</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
              Premium Study Materials &amp; Digital Rewards
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 flex items-center gap-2.5">
              <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700/80 dark:text-amber-300/80 leading-none">
                  XP Balance
                </p>
                <p
                  data-testid="xp-store-balance"
                  className="text-sm font-black text-amber-700 dark:text-amber-300 tabular-nums mt-0.5 leading-none"
                >
                  {user.xp.toLocaleString()} XP
                </p>
              </div>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center gap-2.5">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none">
                  {isAdmin ? 'All Classes' : `Class ${studentClass}`}
                </p>
                <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5 leading-none">
                  {visibleCatalogItems.length} Items
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openProfileHub('inventory')}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>My Inventory ({userInventory.length})</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-80" />
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-7 border border-indigo-500/20 shadow-lg">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                <ShoppingBag className="w-4 h-4" />
                <span>NAXORA XP Store</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Premium Study Materials &amp; Digital Rewards
              </h1>
              <p className="text-sm text-slate-300 mt-1.5 max-w-2xl">
                Redeem your earned XP for downloadable PDF notes, revision planners, mind maps, formula sheets, and exclusive profile rewards.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => openProfileHub('inventory')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 font-bold text-sm hover:bg-indigo-50 transition-colors shadow-sm cursor-pointer"
              >
                <Package className="w-4 h-4 text-indigo-600" />
                <span>My Inventory ({userInventory.length})</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>

          {/* Store KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-6">
            <div className="rounded-2xl bg-white/10 border border-white/10 px-4 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                  Available XP Balance
                </p>
                <p
                  data-testid="xp-store-balance"
                  className="text-2xl font-black text-amber-300 tabular-nums mt-0.5"
                >
                  {user.xp.toLocaleString()} XP
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center">
                <Coins className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/10 px-4 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                  Available for {isAdmin ? 'All Classes' : `Class ${studentClass}`}
                </p>
                <p className="text-2xl font-black text-white tabular-nums mt-0.5">
                  {visibleCatalogItems.length}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-indigo-400/20 text-indigo-200 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 border border-white/10 px-4 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                  Unlocked in Inventory
                </p>
                <p className="text-2xl font-black text-emerald-300 tabular-nums mt-0.5">
                  {userInventory.length}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-400/20 text-emerald-300 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Search, Class Scope, Subject & Category Filter Controls */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes, planners, mind maps, chapters, or rewards..."
              aria-label="Search XP Store products"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'affordable', 'owned'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  filterMode === mode
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {mode === 'all'
                  ? 'All Items'
                  : mode === 'affordable'
                  ? 'Can Unlock Now'
                  : 'Owned'}
              </button>
            ))}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            All Categories ({visibleCatalogItems.length})
          </button>
          {XP_STORE_CATEGORIES.map((category) => {
            const count = visibleCatalogItems.filter(
              (i) => normalizeDisplayStoreCategory(i.category) === category
            ).length;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {category} ({count})
              </button>
            );
          })}
        </div>

        {/* Class Isolation Indicator & Subject Filter */}
        {showStudyFilters && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              {isAdmin ? (
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Admin Class Filter:
                  </span>
                  <select
                    aria-label="Admin class filter"
                    value={adminClassScope}
                    onChange={(e) =>
                      setAdminClassScope(e.target.value as StoreClassScope | 'all')
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">All Classes</option>
                    {STUDY_CLASS_SCOPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <span data-testid="xp-store-class-scope">
                  Showing <strong className="text-slate-900 dark:text-slate-100">Class {studentClass}</strong> &amp; Common Study Materials
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="xp-store-subject-filter"
                className="text-xs font-semibold text-slate-500 shrink-0"
              >
                Subject:
              </label>
              <select
                id="xp-store-subject-filter"
                data-testid="xp-store-subject-filter"
                value={selectedSubject}
                onChange={(e) =>
                  setSelectedSubject(e.target.value as StoreSubjectScope | 'all')
                }
                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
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
      </section>

      {/* Reward Product Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center">
          <Sparkles className="w-10 h-10 text-indigo-400 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            No matching products found
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Try clearing your search or switching subject/category filters to view all available items for Class {studentClass}.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSelectedSubject('all');
              setAdminClassScope('all');
              setSearchQuery('');
              setFilterMode('all');
            }}
            className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div
          data-testid="xp-store-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
        >
          {filteredItems.map((item) => {
            const isOwned = ownedItemIds.has(item.id);
            const outOfStock = isStoreItemOutOfStock(item);
            const canAfford = user.xp >= item.priceXp;
            const isStudy = isStudyMaterialCategory(item.category);
            const resolvedImg = resolveStoreItemImageUrl(item);
            const fallbackImg = resolveStoreItemImageUrl({ ...item, imageUrl: '' });

            return (
              <article
                key={item.id}
                data-testid={`store-card-${item.id}`}
                className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
              >
                <div>
                  <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden">
                    {item.effectSlot === 'avatar' ? (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-950 via-indigo-950/90 to-slate-900 p-3 relative">
                        <DynamicUserAvatar
                          src={user.photoURL || resolvedImg}
                          alt={item.name}
                          avatarKey={item.effectKey}
                          size="lg"
                        />
                        <span className="px-2 py-0.5 rounded-md bg-white/10 text-indigo-200 text-[10px] font-bold tracking-wide">
                          {resolveAvatarVisualProfile(item.effectKey).label}
                        </span>
                      </div>
                    ) : (
                      <img
                        src={resolvedImg}
                        alt={item.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          if (e.currentTarget.src !== fallbackImg) {
                            e.currentTarget.src = fallbackImg;
                          }
                        }}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    )}
                    {isOwned ? (
                      <div className="absolute top-2.5 right-2.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shadow-xs">
                          <CheckCircle2 className="w-3 h-3" />
                          Owned
                        </span>
                      </div>
                    ) : outOfStock ? (
                      <div className="absolute top-2.5 right-2.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold shadow-xs">
                          Out of Stock
                        </span>
                      </div>
                    ) : item.availability === 'limited' && item.stockQuantity !== null ? (
                      <div className="absolute top-2.5 right-2.5">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-500/95 text-slate-950 text-[11px] font-extrabold">
                          {item.stockQuantity} left
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="p-4 space-y-1.5">
                    <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 truncate">
                      {isStudy
                        ? `${formatStudyClassScopeLabel(item.classLevel)} · ${formatStudySubjectLabel(item.subjectId)}`
                        : item.category}
                    </p>
                    <h3 className="font-extrabold text-base text-slate-900 dark:text-white leading-snug">
                      {item.name}
                    </h3>
                    <p className="text-xs leading-[1.15rem] text-slate-600 dark:text-slate-400 line-clamp-2 overflow-hidden min-h-[2.3rem]">
                      {item.description}
                    </p>
                    {isStudy && item.chapterTopic && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1 pt-0.5">
                        <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{item.chapterTopic}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {isStudy ? 'PDF Pack' : 'Reward'}
                    </p>
                    <p className="text-base font-black text-indigo-600 dark:text-amber-300 tabular-nums">
                      {item.priceXp === 0 ? 'Free (0 XP)' : `${item.priceXp.toLocaleString()} XP`}
                    </p>
                  </div>

                  {isOwned ? (
                    <button
                      type="button"
                      onClick={() => openProfileHub('inventory')}
                      className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
                    >
                      {isStudy ? 'Open in Inventory' : 'In Inventory'}
                    </button>
                  ) : outOfStock ? (
                    <button
                      type="button"
                      disabled
                      className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-bold cursor-not-allowed"
                    >
                      Sold Out
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(item)}
                      aria-label={`Buy ${item.name} for ${item.priceXp} XP`}
                      className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-colors flex items-center gap-1.5 cursor-pointer ${
                        canAfford
                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {!canAfford && <Lock className="w-3.5 h-3.5 text-slate-400" />}
                      <span>Buy Now</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Reward Preview & Purchase Confirmation Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="xp-purchase-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="relative aspect-[16/9] bg-slate-950">
              {previewItem.effectSlot === 'avatar' ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-4">
                  <DynamicUserAvatar
                    src={user.photoURL || resolveStoreItemImageUrl(previewItem)}
                    alt={previewItem.name}
                    avatarKey={previewItem.effectKey}
                    size="xl"
                  />
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 text-indigo-200 text-xs font-bold">
                    Container Shape: {resolveAvatarVisualProfile(previewItem.effectKey).label}
                  </span>
                </div>
              ) : (
                <img
                  src={resolveStoreItemImageUrl(previewItem)}
                  alt={previewItem.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const fb = resolveStoreItemImageUrl({ ...previewItem, imageUrl: '' });
                    if (e.currentTarget.src !== fb) e.currentTarget.src = fb;
                  }}
                  className="w-full h-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={isPurchasing}
                aria-label="Close reward preview"
                className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-slate-950/75 text-white flex items-center justify-center hover:bg-slate-900 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-3">
                <span className="px-3 py-1 rounded-lg bg-slate-950/80 text-indigo-200 text-xs font-bold">
                  {previewItem.category}
                </span>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <h2
                  id="xp-purchase-modal-title"
                  className="text-xl font-extrabold text-slate-900 dark:text-white"
                >
                  {previewItem.name}
                </h2>
                {isStudyMaterialCategory(previewItem.category) && (
                  <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                    {formatStudyClassScopeLabel(previewItem.classLevel)} &middot;{' '}
                    {formatStudySubjectLabel(previewItem.subjectId)}
                    {previewItem.chapterTopic ? ` · ${previewItem.chapterTopic}` : ''}
                  </p>
                )}
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                  {previewItem.description}
                </p>
              </div>

              {isStudyMaterialCategory(previewItem.category) && !purchaseSuccess && (
                <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/70 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-indigo-900 dark:text-indigo-200">
                  <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <span>
                    Protected Study Material &mdash; unlocks permanent in-app PDF preview and file download inside <strong>My Inventory</strong> immediately after purchase.
                  </span>
                </div>
              )}

              {purchaseSuccess ? (
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                        Purchase Confirmed!
                      </p>
                      <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                        <strong>{purchaseSuccess.itemName}</strong> has been unlocked for{' '}
                        <span className="tabular-nums font-bold">
                          {purchaseSuccess.xpSpent.toLocaleString()} XP
                        </span>{' '}
                        and added to My Inventory. Remaining balance:{' '}
                        <span className="tabular-nums font-bold">
                          {purchaseSuccess.remainingBalance.toLocaleString()} XP
                        </span>
                        .
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseModal();
                        openProfileHub('inventory');
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      {purchaseSuccess.isStudyMaterial
                        ? 'Open My Inventory & Download PDF'
                        : 'Open My Inventory & Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseModal}
                      className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      Continue Browsing
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Transparent XP Balance Summary */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-400">Your Current XP</span>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {user.xp.toLocaleString()} XP
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-400">Product Price</span>
                      <span className="font-bold text-indigo-600 dark:text-amber-300 tabular-nums">
                        -{previewItem.priceXp.toLocaleString()} XP
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">
                        Balance After Purchase
                      </span>
                      <span
                        className={`font-black tabular-nums ${
                          user.xp >= previewItem.priceXp
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {user.xp >= previewItem.priceXp
                          ? `${(user.xp - previewItem.priceXp).toLocaleString()} XP`
                          : `Need ${(previewItem.priceXp - user.xp).toLocaleString()} more XP`}
                      </span>
                    </div>
                  </div>

                  {/* Exact Insufficient XP / Eligibility Error Notice */}
                  {(purchaseError || (modalEligibility && !modalEligibility.allowed)) && (
                    <div
                      role="alert"
                      data-testid="xp-purchase-error"
                      className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3.5 flex items-start gap-2.5 text-rose-800 dark:text-rose-200"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                      <p className="text-xs font-semibold leading-relaxed">
                        {purchaseError || modalEligibility?.error || INSUFFICIENT_XP_MESSAGE}
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleCloseModal}
                      disabled={isPurchasing}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmPurchase}
                      disabled={
                        isPurchasing || Boolean(modalEligibility && !modalEligibility.allowed)
                      }
                      className="flex-1 py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-extrabold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isPurchasing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Processing Purchase...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>
                            {previewItem.priceXp === 0
                              ? 'Unlock Free Item (0 XP)'
                              : `Confirm Purchase (${previewItem.priceXp.toLocaleString()} XP)`}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
