import React, { useMemo, useState } from 'react';
import {
  Trophy,
  Flame,
  Zap,
  Award,
  Medal,
  Crown,
  LogIn,
  BookCheck,
  HelpCircle,
  Search,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { LeaderboardEntry } from '../../types';
import {
  ACHIEVEMENT_BADGES,
  LeaderboardPeriodFilter,
  RankedLeaderboardEntry,
  evaluateAchievementBadges,
  filterRankedLeaderboardEntries,
  formatClassTrackLabel,
  getMonthKey,
  getWeekKey,
  getXpLevelProgress,
  paginateLeaderboardEntries,
  rankLeaderboardEntries,
} from '../../utils/xpEngine';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';

const AvatarBadge: React.FC<{
  name: string;
  src?: string;
  avatarKey?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, src, avatarKey, size = 'sm' }) => {
  return (
    <DynamicUserAvatar
      src={src}
      alt={name}
      avatarKey={avatarKey}
      size={size}
    />
  );
};

export const LeaderboardView: React.FC = () => {
  const {
    user,
    firebaseUser,
    isAuthenticated,
    setIsAuthModalOpen,
    leaderboardEntries,
  } = useApp();

  const [period, setPeriod] = useState<LeaderboardPeriodFilter>('global');
  const [classFilter, setClassFilter] = useState<string>(user.grade || '8');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  const mergedEntries: LeaderboardEntry[] = useMemo(() => {
    const now = new Date();
    const myUid = firebaseUser?.uid || user.id;
    const myBadges = evaluateAchievementBadges({
      totalXp: user.xp,
      quizzesCompleted: user.quizzesTaken,
      streakDays: user.streakDays,
      chaptersCompleted: user.completedChapters,
    });

    const map = new Map<string, LeaderboardEntry>();
    leaderboardEntries.forEach((entry) => {
      map.set(entry.uid, entry);
    });

    if (isAuthenticated && firebaseUser?.uid) {
      const existingSelf = map.get(myUid);
      const selfCosmetics = {
        avatarKey: user.equippedRewards?.avatarKey ?? existingSelf?.avatarKey,
        leaderboardFrameKey: user.equippedRewards?.leaderboardFrameKey ?? existingSelf?.leaderboardFrameKey,
        crownKey: user.equippedRewards?.crownKey ?? existingSelf?.crownKey,
        vipTagKey: user.equippedRewards?.vipTagKey ?? existingSelf?.vipTagKey,
        badgeLabel: user.equippedRewards?.badgeLabel ?? existingSelf?.badgeLabel,
        usernameEffectKey: user.equippedRewards?.usernameEffectKey ?? existingSelf?.usernameEffectKey,
      };
      if (existingSelf) {
        const syncedXp = Math.max(
          typeof existingSelf.totalXp === 'number' ? existingSelf.totalXp : 0,
          typeof user.lifetimeXp === 'number' ? user.lifetimeXp : 0,
          typeof user.xp === 'number' && user.xp >= 0 ? user.xp : 0
        );
        map.set(myUid, {
          ...existingSelf,
          ...selfCosmetics,
          name: user.name || existingSelf.name,
          photoURL: user.equippedRewards?.avatarImageUrl || user.photoURL || existingSelf.photoURL || user.avatar,
          grade: user.grade || existingSelf.grade,
          totalXp: syncedXp,
          streakDays: Math.max(existingSelf.streakDays || 1, user.streakDays || 1),
          quizzesCompleted: Math.max(existingSelf.quizzesCompleted || 0, user.quizzesTaken || 0),
          chaptersCompleted: Math.max(
            existingSelf.chaptersCompleted || 0,
            user.completedChapters || 0
          ),
          unlockedBadges: Array.from(new Set([...(existingSelf.unlockedBadges || []), ...myBadges])),
        });
      } else {
        const initialXp = Math.max(0, user.lifetimeXp ?? user.xp ?? 0);
        map.set(myUid, {
          uid: myUid,
          name: user.name,
          username: user.username,
          photoURL: user.equippedRewards?.avatarImageUrl || user.photoURL || user.avatar,
          grade: user.grade || '8',
          totalXp: initialXp,
          weeklyXp: initialXp,
          monthlyXp: initialXp,
          weekKey: getWeekKey(now),
          monthKey: getMonthKey(now),
          streakDays: user.streakDays || 1,
          quizzesCompleted: user.quizzesTaken || 0,
          chaptersCompleted: user.completedChapters || 0,
          unlockedBadges: myBadges,
          ...selfCosmetics,
          updatedAt: now.toISOString(),
          updatedAtMs: now.getTime(),
        });
      }
    }

    return Array.from(map.values());
  }, [leaderboardEntries, firebaseUser?.uid, isAuthenticated, user]);

  // Strict descending sort by actual XP -> never artificially boosts admin above any higher-XP user
  const ranked = useMemo(
    () => rankLeaderboardEntries(mergedEntries, period, classFilter),
    [mergedEntries, period, classFilter]
  );

  const filteredRanked = useMemo(
    () => filterRankedLeaderboardEntries(ranked, searchQuery),
    [ranked, searchQuery]
  );

  const paginated = useMemo(
    () => paginateLeaderboardEntries(filteredRanked, page, 10),
    [filteredRanked, page]
  );

  const topThree: RankedLeaderboardEntry[] = useMemo(() => ranked.slice(0, 3), [ranked]);

  const myUid = firebaseUser?.uid || user.id;
  const myRankedEntry = ranked.find((r) => r.uid === myUid);
  const myProgress = getXpLevelProgress(user.xp || 0);
  const myBadges = evaluateAchievementBadges({
    totalXp: user.xp || 0,
    quizzesCompleted: user.quizzesTaken || 0,
    streakDays: user.streakDays || 1,
    chaptersCompleted: user.completedChapters || 0,
  });

  const periodLabel =
    period === 'weekly'
      ? 'Weekly XP'
      : period === 'monthly'
      ? 'Monthly XP'
      : 'Total XP';

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Student Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-amber-300 text-xs font-bold uppercase tracking-wider">
              <Trophy className="w-4 h-4" />
              <span>NEXORA Verified XP Leaderboard</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Scholar Rankings &amp; Achievement Podium
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm max-w-xl leading-relaxed">
              Every student and educator is ranked strictly by verified Knowledge XP earned from quizzes, chapter completions, daily study tasks, and study streaks.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
              <p className="text-[11px] text-slate-300 font-semibold">Your Rank</p>
              <p className="text-xl font-black text-amber-300 tabular-nums mt-0.5">
                {myRankedEntry ? `#${myRankedEntry.rank}` : '—'}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
              <p className="text-[11px] text-slate-300 font-semibold">Total XP</p>
              <p className="text-xl font-black text-white tabular-nums mt-0.5">
                {(myRankedEntry?.totalXp ?? user.xp).toLocaleString()} XP
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
              <p className="text-[11px] text-slate-300 font-semibold">Active Streak</p>
              <p className="text-xl font-black text-orange-300 tabular-nums mt-0.5">
                {user.streakDays}d
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-white/10 border border-white/10">
              <p className="text-[11px] text-slate-300 font-semibold">Quizzes Done</p>
              <p className="text-xl font-black text-emerald-300 tabular-nums mt-0.5">
                {user.quizzesTaken}
              </p>
            </div>
          </div>
        </div>

        {/* Level Progress Card */}
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-center gap-3">
            <DynamicUserAvatar
              alt={user.name}
              src={user.photoURL || user.avatar}
              equipped={user.equippedRewards}
              size="md"
              showCrown={Boolean(user.equippedRewards?.crownKey)}
            />
            <div className="min-w-0">
              <h2 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 truncate">
                {user.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Level {myProgress.level} • {formatClassTrackLabel(user.grade)}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold tabular-nums">
              <span className="text-slate-600 dark:text-slate-300">
                Level {myProgress.level} Progress
              </span>
              <span className="text-indigo-600 dark:text-indigo-400">
                {myProgress.currentLevelXp} / {myProgress.nextLevelXp} XP
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all"
                style={{ width: `${myProgress.progressPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {myProgress.nextLevelXp - myProgress.currentLevelXp} XP needed to reach Level {myProgress.level + 1}
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Award className="w-4 h-4 text-amber-500" />
              {myBadges.length} / {ACHIEVEMENT_BADGES.length} Badges
            </span>
            <span className="inline-flex items-center gap-1">
              <BookCheck className="w-4 h-4 text-emerald-500" />
              {user.completedChapters} Chapters
            </span>
          </div>
        </div>
      </div>

      {/* Sign-In Notice for Guests */}
      {!isAuthenticated && (
        <div className="p-5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Join the Live Student Leaderboard
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sign in with Google to record your real XP to Cloud Firestore and claim your true rank across ICSE &amp; JEE tracks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      )}

      {/* Top 3 Podium Showcase (Gold #1, Silver #2, Bronze #3) */}
      {topThree.length > 0 && (
        <section aria-label="Top three leaderboard podium" className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((entry) => {
            const levelInfo = getXpLevelProgress(entry.totalXp || 0);
            const isGold = entry.rank === 1;
            const isSilver = entry.rank === 2;

            const cardClasses = isGold
              ? 'bg-gradient-to-br from-amber-50 via-yellow-50 to-amber-100/70 dark:from-amber-950/60 dark:via-yellow-950/40 dark:to-slate-900 border-amber-300 dark:border-amber-600/70 shadow-lg shadow-amber-500/10'
              : isSilver
              ? 'bg-gradient-to-br from-slate-50 via-slate-100 to-zinc-100 dark:from-slate-800/90 dark:via-slate-900 dark:to-slate-900 border-slate-300 dark:border-slate-500/70 shadow-md'
              : 'bg-gradient-to-br from-orange-50 via-amber-50/70 to-orange-100/60 dark:from-orange-950/50 dark:via-amber-950/30 dark:to-slate-900 border-orange-300 dark:border-orange-700/70 shadow-md';

            const medalBadgeClass = isGold
              ? 'bg-amber-500 text-white'
              : isSilver
              ? 'bg-slate-500 text-white'
              : 'bg-orange-600 text-white';

            const ringClass = isGold
              ? 'border-amber-400'
              : isSilver
              ? 'border-slate-400'
              : 'border-orange-500';

            const rankTitle = isGold ? 'Gold • Rank #1' : isSilver ? 'Silver • Rank #2' : 'Bronze • Rank #3';

            return (
              <div
                key={entry.uid}
                className={`p-5 rounded-3xl border-2 transition-transform hover:-translate-y-0.5 flex flex-col justify-between gap-4 ${cardClasses}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-black uppercase tracking-wider ${medalBadgeClass}`}
                  >
                    {isGold ? <Crown className="w-3.5 h-3.5" /> : <Medal className="w-3.5 h-3.5" />}
                    <span>{rankTitle}</span>
                  </span>
                  <span className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 tabular-nums">
                    Lv. {levelInfo.level}
                  </span>
                </div>

                <div className="flex items-center gap-3.5">
                  <DynamicUserAvatar
                    alt={entry.name}
                    src={entry.photoURL}
                    avatarKey={entry.avatarKey}
                    size="md"
                    showCrown={Boolean(entry.crownKey)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                        {entry.name} {entry.uid === myUid ? '(You)' : ''}
                      </p>
                      {entry.crownKey && (
                        <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-label="Golden Crown" />
                      )}
                      {entry.vipTagKey && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black uppercase">
                          VIP
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {formatClassTrackLabel(entry.grade)}
                      {entry.badgeLabel ? ` • ${entry.badgeLabel}` : ''}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-black/10 dark:border-white/10 flex items-center justify-between text-xs font-bold tabular-nums">
                  <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400">
                    <Flame className="w-3.5 h-3.5 fill-orange-500" />
                    {entry.streakDays || 1}d streak
                  </span>
                  <span className="inline-flex items-center gap-1 font-black text-indigo-700 dark:text-indigo-300">
                    <Zap className="w-3.5 h-3.5 fill-indigo-500" />
                    {entry.displayXp.toLocaleString()} XP
                  </span>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Leaderboard Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {([
            { id: 'global', label: 'Global All-Time' },
            { id: 'weekly', label: 'Weekly' },
            { id: 'monthly', label: 'Monthly' },
            { id: 'class', label: 'Class-wise' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPeriod(tab.id);
                setPage(1);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                period === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              aria-label="Search leaderboard scholars"
              placeholder="Search scholar or class..."
              className="pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none w-52"
            />
          </div>

          {period === 'class' && (
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Select class leaderboard filter"
              className="text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 p-2 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
            >
              <option value="all">All Classes</option>
              <option value="8">Class 8 ICSE</option>
              <option value="9">Class 9 ICSE</option>
              <option value="10">Class 10 ICSE</option>
              <option value="jee_foundation">JEE Foundation</option>
              <option value="jee_prep">JEE Preparation</option>
            </select>
          )}
        </div>
      </div>

      {/* Rankings Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-4 w-20">Rank</th>
                <th className="py-3.5 px-4">Scholar</th>
                <th className="py-3.5 px-4">Track</th>
                <th className="py-3.5 px-4 text-center">Level</th>
                <th className="py-3.5 px-4 text-center">Quizzes</th>
                <th className="py-3.5 px-4 text-center">Correct</th>
                <th className="py-3.5 px-4 text-center">Streak</th>
                <th className="py-3.5 px-4 text-right">{periodLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {paginated.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    {searchQuery
                      ? `No scholars match "${searchQuery}".`
                      : 'No scholars ranked in this filter yet. Sign in and complete a quiz or study task to appear on the leaderboard.'}
                  </td>
                </tr>
              ) : (
                paginated.items.map((entry) => {
                  const isSelf = entry.uid === myUid;
                  const levelProg = getXpLevelProgress(entry.totalXp || 0);
                  const rowBg =
                    entry.rank === 1
                      ? 'bg-amber-50/60 dark:bg-amber-950/20'
                      : entry.rank === 2
                      ? 'bg-slate-50/80 dark:bg-slate-800/35'
                      : entry.rank === 3
                      ? 'bg-orange-50/60 dark:bg-orange-950/20'
                      : isSelf
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30 font-semibold'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40';

                  return (
                    <tr key={entry.uid} className={`transition-colors ${rowBg}`}>
                      <td className="py-3.5 px-4 tabular-nums font-extrabold">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${
                            entry.rank === 1
                              ? 'bg-amber-500 text-white'
                              : entry.rank === 2
                              ? 'bg-slate-500 text-white'
                              : entry.rank === 3
                              ? 'bg-orange-600 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {entry.rank === 1 ? (
                            <Crown className="w-3.5 h-3.5 shrink-0" />
                          ) : entry.rank <= 3 ? (
                            <Medal className="w-3.5 h-3.5 shrink-0" />
                          ) : null}
                          <span>#{entry.rank}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarBadge
                            name={entry.name}
                            src={entry.photoURL}
                            avatarKey={entry.avatarKey}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                                {entry.name} {isSelf ? '(You)' : ''}
                              </p>
                              {entry.crownKey && (
                                <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-label="Golden Crown" />
                              )}
                              {entry.vipTagKey && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black uppercase">
                                  VIP
                                </span>
                              )}
                              {entry.badgeLabel && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[9px] font-bold">
                                  {entry.badgeLabel}
                                </span>
                              )}
                            </div>
                            {entry.username && (
                              <p className="text-[11px] text-slate-400 truncate">
                                @{entry.username}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatClassTrackLabel(entry.grade)}
                      </td>

                      <td className="py-3.5 px-4 text-center tabular-nums font-bold text-slate-700 dark:text-slate-200">
                        Lv. {levelProg.level}
                      </td>

                      <td className="py-3.5 px-4 text-center tabular-nums text-slate-700 dark:text-slate-200">
                        <span className="inline-flex items-center gap-1">
                          <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
                          {entry.quizzesCompleted || 0}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {entry.totalCorrectAnswers || 0}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center tabular-nums text-orange-600 dark:text-orange-400 font-bold">
                        <span className="inline-flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5 fill-orange-500" />
                          {entry.streakDays || 1}d
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right tabular-nums font-extrabold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Zap className="w-3.5 h-3.5 fill-indigo-500" />
                          {entry.displayXp.toLocaleString()} XP
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {paginated.totalItems > 0 && (
          <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">
              Showing {(paginated.page - 1) * paginated.pageSize + 1}–
              {Math.min(paginated.page * paginated.pageSize, paginated.totalItems)} of{' '}
              {paginated.totalItems} scholars
            </span>
            {paginated.totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={paginated.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <span className="px-2 font-bold tabular-nums">
                  {paginated.page} / {paginated.totalPages}
                </span>
                <button
                  type="button"
                  disabled={paginated.page >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Achievement Badges */}
      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Achievement Badges
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ACHIEVEMENT_BADGES.map((badge) => {
            const unlocked = myBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`p-4 rounded-2xl border transition-all ${
                  unlocked
                    ? badge.colorClass
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 opacity-65'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold">{badge.title}</h3>
                  <span className="text-[10px] font-bold uppercase tracking-wider">
                    {unlocked ? 'Unlocked' : badge.thresholdLabel}
                  </span>
                </div>
                <p className="text-xs mt-1 opacity-90">{badge.description}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
