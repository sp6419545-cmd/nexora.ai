import React, { useEffect, useMemo, useState } from 'react';
import {
  User,
  Award,
  ShoppingBag,
  Receipt,
  Package,
  Crown,
  Sparkles,
  Flame,
  Trophy,
  Zap,
  GraduationCap,
  Settings,
  ArrowUpRight,
  ArrowDownRight,
  BookOpen,
  X,
  Download,
  ShieldCheck,
  FileText,
  ExternalLink,
  Loader2,
  AlertCircle,
  Coins,
} from 'lucide-react';
import { useApp, type ProfileHubTab } from '../../context/AppContext';
import type { UserInventoryItem } from '../../types';
import {
  formatStudyClassScopeLabel,
  formatStudySubjectLabel,
  getRewardVisualStyles,
  isStudyMaterialCategory,
  mergeXpTransactionHistory,
  resolveStoreItemImageUrl,
} from '../../utils/xpStoreUtils';
import {
  normalizeStudentSchoolClass,
  SCHOOL_CLASS_LEVELS,
  type SchoolClassLevel,
} from '../../utils/classPortalUtils';
import { getXpLevelProgress } from '../../utils/xpEngine';
import { recommendTargetExamForGrade } from '../../utils/settingsUtils';
import { resolveStudyMaterialBlueprint } from '../../utils/studyPdfGenerator';
import {
  downloadPurchasedStudyMaterial,
  resolvePurchasedStudyMaterialAccess,
  type ResolvedStudyMaterialAsset,
} from '../../services/xpStoreService';
import { XpStoreView } from './XpStoreView';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';

const PROFILE_TABS: Array<{
  id: ProfileHubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'My Profile', icon: User },
  { id: 'achievements', label: 'My Achievements', icon: Award },
  { id: 'store', label: 'XP Store', icon: ShoppingBag },
  { id: 'purchases', label: 'My Purchases', icon: Receipt },
  { id: 'inventory', label: 'My Inventory', icon: Package },
];

export const UserProfileHubView: React.FC = () => {
  const {
    user,
    isAdmin,
    profileHubTab,
    setProfileHubTab,
    userInventory,
    xpSpendTransactions,
    xpEarnedEvents,
    toggleInventoryReward,
    updateProfileSettings,
    setActiveView,
    leaderboardEntries,
  } = useApp();

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [inventoryNotice, setInventoryNotice] = useState<string | null>(null);
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'active' | 'inactive' | 'study'>('all');
  const [classSwitching, setClassSwitching] = useState(false);
  const [classSwitchFeedback, setClassSwitchFeedback] = useState<string | null>(null);

  // Protected Study Material PDF / Document Preview Modal State
  const [activeStudyItem, setActiveStudyItem] = useState<UserInventoryItem | null>(null);
  const [resolvedStudyAsset, setResolvedStudyAsset] =
    useState<ResolvedStudyMaterialAsset | null>(null);
  const [loadingStudyAsset, setLoadingStudyAsset] = useState(false);
  const [studyAssetError, setStudyAssetError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'document' | 'outline'>('document');

  const studentClass = normalizeStudentSchoolClass(user.grade, '8');
  const rewardStyles = useMemo(
    () => getRewardVisualStyles(user.equippedRewards),
    [user.equippedRewards]
  );
  const levelInfo = useMemo(
    () => getXpLevelProgress(Math.max(user.lifetimeXp ?? 0, user.xp)),
    [user.lifetimeXp, user.xp]
  );

  const historyRows = useMemo(
    () => mergeXpTransactionHistory(xpEarnedEvents, xpSpendTransactions),
    [xpEarnedEvents, xpSpendTransactions]
  );

  const myLeaderboardRank = useMemo(() => {
    const idx = leaderboardEntries.findIndex((e) => e.uid === (user.uid || user.id));
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboardEntries, user.uid, user.id]);

  const totalXpSpent = useMemo(
    () =>
      xpSpendTransactions.reduce(
        (sum, tx) => sum + (tx.type === 'spend' ? tx.xpAmount : 0),
        0
      ),
    [xpSpendTransactions]
  );

  const inventoryCounts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let study = 0;
    for (const item of userInventory) {
      const isStudy =
        item.effectSlot === 'studyReward' || isStudyMaterialCategory(item.category);
      if (isStudy) {
        study += 1;
      } else if (item.isActive) {
        active += 1;
      } else {
        inactive += 1;
      }
    }
    return { all: userInventory.length, active, inactive, study };
  }, [userInventory]);

  const filteredInventory = useMemo(() => {
    if (inventoryFilter === 'all') return userInventory;
    return userInventory.filter((item) => {
      const isStudy =
        item.effectSlot === 'studyReward' || isStudyMaterialCategory(item.category);
      if (inventoryFilter === 'study') return isStudy;
      if (inventoryFilter === 'active') return !isStudy && Boolean(item.isActive);
      return !isStudy && !item.isActive;
    });
  }, [userInventory, inventoryFilter]);

  // Revoke temporary PDF blob URLs cleanly whenever modal closes or changes
  useEffect(() => {
    return () => {
      if (resolvedStudyAsset?.shouldRevokeOnClose && resolvedStudyAsset.url) {
        try {
          URL.revokeObjectURL(resolvedStudyAsset.url);
        } catch {}
      }
    };
  }, [resolvedStudyAsset]);

  const handleCloseStudyViewer = () => {
    if (resolvedStudyAsset?.shouldRevokeOnClose && resolvedStudyAsset.url) {
      try {
        URL.revokeObjectURL(resolvedStudyAsset.url);
      } catch {}
    }
    setActiveStudyItem(null);
    setResolvedStudyAsset(null);
    setStudyAssetError(null);
    setLoadingStudyAsset(false);
    setPreviewMode('document');
  };

  const handleOpenStudyMaterial = async (item: UserInventoryItem) => {
    setActiveStudyItem(item);
    setResolvedStudyAsset(null);
    setStudyAssetError(null);
    setPreviewMode('document');
    setLoadingStudyAsset(true);
    try {
      const asset = await resolvePurchasedStudyMaterialAccess(item, user.name);
      setResolvedStudyAsset(asset);
    } catch (err: unknown) {
      setStudyAssetError(
        err instanceof Error
          ? err.message
          : 'Unable to load this study material right now. Please try downloading.'
      );
    } finally {
      setLoadingStudyAsset(false);
    }
  };

  const handleDownloadStudyMaterial = async (item: UserInventoryItem) => {
    if (downloadingId) return;
    setDownloadingId(item.itemId);
    setInventoryNotice(null);
    try {
      const result = await downloadPurchasedStudyMaterial(item, user.name);
      setInventoryNotice(`Downloaded "${result.fileName}" cleanly to your device.`);
    } catch (err: unknown) {
      setInventoryNotice(
        err instanceof Error
          ? err.message
          : 'Could not download this study material right now.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleToggleActivation = async (item: UserInventoryItem) => {
    if (togglingId) return;
    setTogglingId(item.itemId);
    setInventoryNotice(null);
    try {
      const nextActive = !item.isActive;
      const res = await toggleInventoryReward(item.itemId, nextActive);
      if (!res.success) {
        setInventoryNotice(res.error || 'Could not update reward status.');
      } else {
        setInventoryNotice(
          nextActive
            ? `${item.itemName} is now Active on your profile!`
            : `${item.itemName} has been deactivated.`
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleQuickClassSwitch = async (nextClass: SchoolClassLevel) => {
    if (nextClass === studentClass || classSwitching) return;
    setClassSwitching(true);
    setClassSwitchFeedback(null);
    try {
      await updateProfileSettings({
        name: user.name,
        grade: nextClass,
        curriculum: 'ICSE',
        targetExam: recommendTargetExamForGrade(nextClass),
        dailyStudyGoalMinutes: user.dailyStudyGoalMinutes || 120,
      });
      setClassSwitchFeedback(
        `Switched portal to Class ${nextClass} (ICSE). Your XP, quizzes, and inventory have been preserved.`
      );
    } catch {
      setClassSwitchFeedback('Unable to switch class right now. Please try again.');
    } finally {
      setClassSwitching(false);
    }
  };

  const activeAvatarSrc = user.equippedRewards?.avatarImageUrl || user.avatar;

  const activeStudyBlueprint = useMemo(
    () => (activeStudyItem ? resolveStudyMaterialBlueprint(activeStudyItem) : null),
    [activeStudyItem]
  );

  const achievements = [
    {
      id: 'ach_xp_500',
      title: 'Rising Scholar',
      description: 'Reach 500 lifetime XP through quizzes and lessons.',
      unlocked: user.xp + totalXpSpent >= 500,
      progress: Math.min(100, Math.round(((user.xp + totalXpSpent) / 500) * 100)),
    },
    {
      id: 'ach_xp_2000',
      title: 'NAXORA Achiever',
      description: 'Accumulate 2,000 XP across ICSE and NAXORA JEE tracks.',
      unlocked: user.xp + totalXpSpent >= 2000,
      progress: Math.min(100, Math.round(((user.xp + totalXpSpent) / 2000) * 100)),
    },
    {
      id: 'ach_quiz_5',
      title: 'Quiz Challenger',
      description: 'Complete at least 5 timed quizzes or chapter tests.',
      unlocked: user.quizzesTaken >= 5,
      progress: Math.min(100, Math.round((user.quizzesTaken / 5) * 100)),
    },
    {
      id: 'ach_streak_7',
      title: '7-Day Consistency Streak',
      description: 'Maintain an active study streak for 7 consecutive days.',
      unlocked: user.streakDays >= 7,
      progress: Math.min(100, Math.round((user.streakDays / 7) * 100)),
    },
    {
      id: 'ach_store_1',
      title: 'First XP Reward Unlocked',
      description: 'Redeem your first study pack or digital reward from the NAXORA XP Store.',
      unlocked: userInventory.length >= 1,
      progress: userInventory.length >= 1 ? 100 : 0,
    },
    {
      id: 'ach_collector',
      title: 'Reward Collector',
      description: 'Own 3 or more digital items in your NAXORA Inventory.',
      unlocked: userInventory.length >= 3,
      progress: Math.min(100, Math.round((userInventory.length / 3) * 100)),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Dynamic Equipped-Cosmetics Profile Hero Banner */}
      <section
        className={`rounded-3xl p-6 sm:p-7 text-white border shadow-lg transition-all ${rewardStyles.profileBannerClass}`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 sm:gap-5">
            <DynamicUserAvatar
              src={activeAvatarSrc}
              alt={user.name}
              equipped={user.equippedRewards}
              size="xl"
              showCrown={rewardStyles.hasCrown}
            />

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className={`text-xl sm:text-2xl font-black tracking-tight ${
                    rewardStyles.usernameClass || 'text-white'
                  }`}
                >
                  {user.name}
                </h1>
                {rewardStyles.hasVipTag && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black tracking-wider uppercase">
                    VIP
                  </span>
                )}
                {rewardStyles.badgeLabel && (
                  <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/30 border border-indigo-300/40 text-indigo-100 text-[11px] font-bold inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    {rewardStyles.badgeLabel}
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm text-slate-300 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{user.email}</span>
                <span className="text-slate-500">&bull;</span>
                <span className="font-semibold text-indigo-200">
                  {isAdmin ? 'Administrator' : `Class ${studentClass} (ICSE) + NAXORA JEE`}
                </span>
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-3 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 text-amber-300 tabular-nums">
                  <Zap className="w-3.5 h-3.5 fill-amber-300" />
                  {user.xp.toLocaleString()} XP Available
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 text-yellow-200 tabular-nums">
                  <Coins className="w-3.5 h-3.5 text-yellow-300" />
                  {(user.coins ?? 0).toLocaleString()} Coins
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 text-indigo-100 tabular-nums">
                  <Trophy className="w-3.5 h-3.5 text-indigo-300" />
                  Level {levelInfo.level}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 text-orange-200 tabular-nums">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  {user.streakDays}d Streak
                </span>
                {myLeaderboardRank && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 text-emerald-200 tabular-nums">
                    Rank #{myLeaderboardRank}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {profileHubTab === 'store' ? (
              <button
                type="button"
                onClick={() => setProfileHubTab('inventory')}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Package className="w-4 h-4" />
                <span>My Inventory ({userInventory.length})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setProfileHubTab('store')}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Open XP Store</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-colors inline-flex items-center gap-1.5 border border-white/15 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Account Settings</span>
            </button>
          </div>
        </div>
      </section>

      {/* Profile Navigation Bar: My Profile | My Achievements | XP Store | My Purchases | My Inventory */}
      <nav
        aria-label="Profile Hub sections"
        className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs"
      >
        {PROFILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = profileHubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`profile-tab-${tab.id}`}
              onClick={() => setProfileHubTab(tab.id)}
              className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.id === 'inventory' && userInventory.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300'
                  }`}
                >
                  {userInventory.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: MY PROFILE */}
      {profileHubTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-5">
            {!isAdmin && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5 shadow-xs">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    My School Class Portal
                  </h2>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Your portal and XP Store study materials stay scoped strictly to your active class plus <strong>NAXORA JEE</strong>. Switching class preserves all XP and unlocked items.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {SCHOOL_CLASS_LEVELS.map((cls) => {
                    const isCurrent = studentClass === cls;
                    return (
                      <button
                        key={cls}
                        type="button"
                        disabled={classSwitching}
                        onClick={() => handleQuickClassSwitch(cls)}
                        className={`py-2.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                        }`}
                      >
                        Class {cls}
                      </button>
                    );
                  })}
                </div>
                {classSwitchFeedback && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-2.5">
                    {classSwitchFeedback}
                  </p>
                )}
              </div>
            )}

            {/* Active Equipped Rewards Card */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Active Customizations
                </h2>
                <button
                  type="button"
                  onClick={() => setProfileHubTab('inventory')}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Manage
                </button>
              </div>
              {userInventory.filter((i) => i.isActive).length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No profile cosmetics currently activated. Unlock items in the XP Store and activate them in My Inventory.
                </p>
              ) : (
                <div className="space-y-2">
                  {userInventory
                    .filter((i) => i.isActive)
                    .map((item) => {
                      const imgSrc = resolveStoreItemImageUrl({
                        id: item.itemId,
                        imageUrl: item.itemImage,
                        category: item.category,
                        effectSlot: item.effectSlot,
                        effectKey: item.effectKey,
                        studyProductType: item.studyProductType,
                      });
                      return (
                        <div
                          key={item.itemId}
                          className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                        >
                          <img
                            src={imgSrc}
                            alt={item.itemName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.itemName}
                            </p>
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                              Active &bull; {item.category}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>

          {/* XP Transaction History Ledger */}
          <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  XP Transaction History
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Complete audit trail of XP earned from activities and XP redeemed in the store.
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                  Balance: {user.xp.toLocaleString()} XP
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                  Spent: {totalXpSpent.toLocaleString()} XP
                </span>
              </div>
            </div>

            {historyRows.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-8 text-center">
                <Zap className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  No XP transactions recorded yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Complete a quiz, finish a chapter, or redeem a study material to build your XP ledger.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto pr-1">
                {historyRows.map((row) => (
                  <div
                    key={row.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          row.type === 'earn'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {row.type === 'earn' ? (
                          <ArrowUpRight className="w-4 h-4" />
                        ) : (
                          <ArrowDownRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {row.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                          {row.subtitle} &bull; {new Date(row.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-black tabular-nums ${
                          row.type === 'earn'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {row.xpDelta > 0
                          ? `+${row.xpDelta.toLocaleString()}`
                          : row.xpDelta.toLocaleString()}{' '}
                        XP
                      </p>
                      {typeof row.previousBalance === 'number' &&
                        typeof row.newBalance === 'number' && (
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {row.previousBalance.toLocaleString()} →{' '}
                            {row.newBalance.toLocaleString()} XP
                          </p>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MY ACHIEVEMENTS */}
      {profileHubTab === 'achievements' && (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {achievements.map((ach) => (
            <div
              key={ach.id}
              className={`rounded-2xl p-5 border shadow-xs ${
                ach.unlocked
                  ? 'bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-800'
                  : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    ach.unlocked
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  <Award className="w-5 h-5" />
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold tabular-nums ${
                    ach.unlocked
                      ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {ach.unlocked ? 'Unlocked' : `${ach.progress}%`}
                </span>
              </div>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white mt-3">
                {ach.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {ach.description}
              </p>
              <div className="mt-4 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    ach.unlocked ? 'bg-emerald-500' : 'bg-indigo-500'
                  }`}
                  style={{ width: `${ach.progress}%` }}
                />
              </div>
            </div>
          ))}
        </section>
      )}

      {/* TAB 3: XP STORE */}
      {profileHubTab === 'store' && <XpStoreView compact />}

      {/* TAB 4: MY PURCHASES */}
      {profileHubTab === 'purchases' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                My Purchase History
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Permanent redemption receipts preserved even if a store listing is later updated or removed.
              </p>
            </div>
            <span className="px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold tabular-nums">
              {xpSpendTransactions.length} Purchase
              {xpSpendTransactions.length === 1 ? '' : 's'}
            </span>
          </div>

          {xpSpendTransactions.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-10 text-center">
              <Receipt className="w-9 h-9 text-slate-400 mx-auto mb-2.5" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                No XP Store purchases yet
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Visit the XP Store to unlock premium study materials, planners, mind maps, and profile rewards.
              </p>
              <button
                type="button"
                onClick={() => setProfileHubTab('store')}
                className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Browse XP Store
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">XP Spent</th>
                    <th className="py-3 px-4 text-right">Balance Change</th>
                    <th className="py-3 pl-4 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {xpSpendTransactions.map((tx) => {
                    const invMatch = userInventory.find((inv) => inv.itemId === tx.itemId);
                    const thumb = invMatch
                      ? resolveStoreItemImageUrl({
                          id: invMatch.itemId,
                          imageUrl: invMatch.itemImage,
                          category: invMatch.category,
                          effectSlot: invMatch.effectSlot,
                          effectKey: invMatch.effectKey,
                          studyProductType: invMatch.studyProductType,
                        })
                      : null;
                    return (
                      <tr key={tx.id}>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={tx.itemName}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover shrink-0 bg-slate-800"
                              />
                            )}
                            <span className="font-bold text-slate-900 dark:text-white">
                              {tx.itemName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                          {tx.category || 'XP Store'}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                          -{tx.xpAmount.toLocaleString()} XP
                        </td>
                        <td className="py-3 px-4 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {tx.previousBalance.toLocaleString()} →{' '}
                          {tx.newBalance.toLocaleString()} XP
                        </td>
                        <td className="py-3 pl-4 text-right text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: MY INVENTORY */}
      {profileHubTab === 'inventory' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                My Inventory &amp; Unlocked Study Materials
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Preview and download your unlocked PDF study materials permanently, or activate digital cosmetics anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProfileHubTab('store')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Browse XP Store
            </button>
          </div>

          {inventoryNotice && (
            <div
              role="status"
              className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-4 py-3 text-xs font-bold text-indigo-800 dark:text-indigo-200 flex items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                {inventoryNotice}
              </span>
              <button
                type="button"
                onClick={() => setInventoryNotice(null)}
                aria-label="Dismiss inventory notice"
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {userInventory.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center shadow-xs">
              <Package className="w-10 h-10 text-indigo-400 mx-auto mb-3" />
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Your Inventory is Empty
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Earn XP by solving quizzes and studying chapters, then redeem Premium Study Materials or profile rewards in the XP Store.
              </p>
              <button
                type="button"
                onClick={() => setProfileHubTab('store')}
                className="mt-4 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition-colors cursor-pointer"
              >
                Explore XP Store
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: `All (${inventoryCounts.all})` },
                    { id: 'active', label: `Active / Equipped (${inventoryCounts.active})` },
                    { id: 'inactive', label: `Available (${inventoryCounts.inactive})` },
                    { id: 'study', label: `Study Packs (${inventoryCounts.study})` },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setInventoryFilter(pill.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      inventoryFilter === pill.id
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {filteredInventory.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    No inventory items in this filter
                  </p>
                  <button
                    type="button"
                    onClick={() => setInventoryFilter('all')}
                    className="mt-3 px-4 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Show All Items
                  </button>
                </div>
              ) : (
                <div
                  data-testid="my-inventory-grid"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                >
                  {filteredInventory.map((item) => {
                const isStudyReward =
                  item.effectSlot === 'studyReward' ||
                  isStudyMaterialCategory(item.category);
                const resolvedImg = resolveStoreItemImageUrl({
                  id: item.itemId,
                  imageUrl: item.itemImage,
                  category: item.category,
                  effectSlot: item.effectSlot,
                  effectKey: item.effectKey,
                  studyProductType: item.studyProductType,
                });
                const fallbackImg = resolveStoreItemImageUrl({
                  id: item.itemId,
                  imageUrl: '',
                  category: item.category,
                  effectSlot: item.effectSlot,
                  effectKey: item.effectKey,
                  studyProductType: item.studyProductType,
                });

                return (
                  <article
                    key={item.itemId}
                    data-testid={`inventory-card-${item.itemId}`}
                    className={`rounded-2xl bg-white dark:bg-slate-900 border overflow-hidden flex flex-col justify-between shadow-xs transition-all ${
                      item.isActive
                        ? 'border-emerald-400 dark:border-emerald-700 ring-1 ring-emerald-400/40'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden">
                        <img
                          src={resolvedImg}
                          alt={item.itemName}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            if (e.currentTarget.src !== fallbackImg) {
                              e.currentTarget.src = fallbackImg;
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2.5 right-2.5">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                              isStudyReward
                                ? 'bg-emerald-600 text-white'
                                : item.isActive
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-900/80 text-slate-200'
                            }`}
                          >
                            {isStudyReward
                              ? 'Permanent PDF'
                              : item.isActive
                              ? 'Active'
                              : 'Inactive'}
                          </span>
                        </div>
                      </div>

                      <div className="p-4 space-y-1.5">
                        <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 truncate">
                          {isStudyReward
                            ? `${formatStudyClassScopeLabel(item.classLevel)} · ${formatStudySubjectLabel(item.subjectId)}`
                            : item.category}
                        </p>
                        <h3 className="font-extrabold text-base text-slate-900 dark:text-white leading-snug">
                          {item.itemName}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {item.itemDescription}
                        </p>
                        {isStudyReward && item.chapterTopic && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                            <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{item.chapterTopic}</span>
                          </p>
                        )}
                        <div className="pt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>
                            Unlocked: {new Date(item.purchasedAt).toLocaleDateString()}
                          </span>
                          <span className="font-bold">{item.xpSpent.toLocaleString()} XP</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                      {isStudyReward ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenStudyMaterial(item)}
                            className="flex-1 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Open PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingId === item.itemId}
                            onClick={() => handleDownloadStudyMaterial(item)}
                            className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-extrabold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            {downloadingId === item.itemId ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Preparing...</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3.5 h-3.5" />
                                <span>Download PDF</span>
                              </>
                            )}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={togglingId === item.itemId}
                          onClick={() => handleToggleActivation(item)}
                          className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                            item.isActive
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-300'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                          }`}
                        >
                          {togglingId === item.itemId
                            ? 'Updating...'
                            : item.isActive
                            ? 'Deactivate'
                            : 'Activate'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Protected Study Material In-App PDF / Document Viewer Modal */}
      {activeStudyItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="study-viewer-title"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/80">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Unlocked Study Material &middot;{' '}
                  {formatStudyClassScopeLabel(activeStudyItem.classLevel)} &middot;{' '}
                  {formatStudySubjectLabel(activeStudyItem.subjectId)}
                </p>
                <h3
                  id="study-viewer-title"
                  className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate mt-0.5"
                >
                  {activeStudyItem.itemName}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex rounded-xl bg-slate-200/80 dark:bg-slate-800 p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('document')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      previewMode === 'document'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    PDF Viewer
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('outline')}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      previewMode === 'outline'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Study Outline
                  </button>
                </div>

                {resolvedStudyAsset && (
                  <a
                    href={resolvedStudyAsset.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Open Tab</span>
                  </a>
                )}

                <button
                  type="button"
                  disabled={downloadingId === activeStudyItem.itemId}
                  onClick={() => handleDownloadStudyMaterial(activeStudyItem)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleCloseStudyViewer}
                  aria-label="Close study material preview"
                  className="p-2 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-hidden bg-slate-100 dark:bg-slate-950 flex flex-col">
              {previewMode === 'outline' && activeStudyBlueprint ? (
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-1">
                    <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {activeStudyBlueprint.title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeStudyBlueprint.subtitle}
                    </p>
                  </div>
                  {activeStudyBlueprint.sections.map((sec) => (
                    <div
                      key={sec.heading}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
                    >
                      <h5 className="text-sm font-extrabold text-indigo-700 dark:text-indigo-300">
                        {sec.heading}
                      </h5>
                      <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 list-disc pl-5 leading-relaxed">
                        {sec.items.map((b, idx) => (
                          <li key={idx}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : loadingStudyAsset ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500">
                  <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
                  <p className="text-xs font-bold">
                    Verifying purchase ownership and loading protected PDF...
                  </p>
                </div>
              ) : studyAssetError ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center max-w-md mx-auto">
                  <AlertCircle className="w-8 h-8 text-rose-500" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {studyAssetError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('outline')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                  >
                    View Study Outline
                  </button>
                </div>
              ) : resolvedStudyAsset?.isImage ? (
                <div className="flex-1 overflow-auto p-6 flex items-center justify-center">
                  <img
                    src={resolvedStudyAsset.url}
                    alt={activeStudyItem.itemName}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain rounded-2xl shadow-lg"
                  />
                </div>
              ) : resolvedStudyAsset?.isPdf ? (
                <iframe
                  src={resolvedStudyAsset.url}
                  title={activeStudyItem.itemName}
                  data-testid="study-pdf-iframe"
                  className="flex-1 w-full h-full border-0 bg-white"
                />
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <FileText className="w-7 h-7" />
                  </div>
                  <div className="space-y-1 max-w-md">
                    <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {resolvedStudyAsset?.fileName || activeStudyItem.itemName}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      This document format downloads directly to your device for offline reading.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadStudyMaterial(activeStudyItem)}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Study Material</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
