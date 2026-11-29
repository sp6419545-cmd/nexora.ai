import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Medal,
  RefreshCw,
  Search,
  Trophy,
} from 'lucide-react';
import { collection, db, getDocs } from '../../firebase';
import { LeaderboardEntry } from '../../types';
import {
  filterRankedLeaderboardEntries,
  formatClassTrackLabel,
  getMonthKey,
  getWeekKey,
  paginateLeaderboardEntries,
  rankLeaderboardEntries,
} from '../../utils/xpEngine';
import { DEFAULT_NEXORA_AVATAR } from '../../utils/authUtils';

interface AdminUserRecord {
  uid: string;
  name: string;
  email: string;
  grade: string;
  role: 'student' | 'teacher' | 'admin';
  photoURL?: string;
  xp: number;
  streakDays: number;
  quizzesTaken: number;
  totalCorrectAnswers: number;
  totalActivitiesCompleted: number;
  completedChapters: number;
  xpAchievedAtMs?: number;
  lastActiveAt?: string;
  lastActiveAtMs?: number;
}

interface AdminLeaderboardPanelProps {
  leaderboardEntries: LeaderboardEntry[];
  isAuthenticated: boolean;
  onError: (msg: string) => void;
}

export const AdminLeaderboardPanel: React.FC<AdminLeaderboardPanelProps> = ({
  leaderboardEntries,
  isAuthenticated,
  onError,
}) => {
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const loadFullLeaderboardUsers = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'users'));
      const list: AdminUserRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const email = String(data.email || '');
        const resolvedRole: AdminUserRecord['role'] =
          email.toLowerCase() === 'vermasantosh15885@gmail.com' || data.role === 'admin'
            ? 'admin'
            : data.role === 'teacher'
            ? 'teacher'
            : 'student';

        return {
          uid: d.id,
          name: String(data.name || 'NEXORA Scholar'),
          email,
          grade: String(data.grade || '10'),
          role: resolvedRole,
          photoURL: data.photoURL ? String(data.photoURL) : '',
          xp: Number(data.xp ?? 0),
          streakDays: Number(data.streakDays ?? 1),
          quizzesTaken: Number(data.quizzesTaken ?? 0),
          totalCorrectAnswers: Number(data.totalCorrectAnswers ?? 0),
          totalActivitiesCompleted: Number(data.totalActivitiesCompleted ?? 0),
          completedChapters: Number(data.completedChapters ?? 0),
          xpAchievedAtMs: typeof data.xpAchievedAtMs === 'number' ? data.xpAchievedAtMs : undefined,
          lastActiveAt: data.lastActiveAt
            ? String(data.lastActiveAt)
            : data.lastLoginAt
            ? String(data.lastLoginAt)
            : undefined,
          lastActiveAtMs: typeof data.lastActiveAtMs === 'number' ? data.lastActiveAtMs : undefined,
        };
      });
      setAdminUsers(list);
    } catch (err: any) {
      onError(err?.message || 'Unable to load admin leaderboard user data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFullLeaderboardUsers();
  }, [isAuthenticated]);

  const { rankedRows, emailByUid } = useMemo(() => {
    const now = new Date();
    const weekKey = getWeekKey(now);
    const monthKey = getMonthKey(now);
    const mergedMap = new Map<string, LeaderboardEntry>();
    const emails = new Map<string, string>();

    for (const lb of leaderboardEntries) {
      mergedMap.set(lb.uid, lb);
    }

    for (const u of adminUsers) {
      emails.set(u.uid, u.email);
      const existing = mergedMap.get(u.uid);
      const totalXp = Math.max(0, existing ? Math.max(existing.totalXp || 0, u.xp) : u.xp);
      mergedMap.set(u.uid, {
        uid: u.uid,
        name: u.name || existing?.name || 'NEXORA Scholar',
        username: existing?.username,
        photoURL: u.photoURL || existing?.photoURL,
        grade: u.grade || existing?.grade || '10',
        role: u.role,
        totalXp,
        weeklyXp: existing?.weeklyXp || 0,
        monthlyXp: existing?.monthlyXp || 0,
        weekKey: existing?.weekKey || weekKey,
        monthKey: existing?.monthKey || monthKey,
        streakDays: Math.max(existing?.streakDays || 1, u.streakDays || 1),
        quizzesCompleted: Math.max(existing?.quizzesCompleted || 0, u.quizzesTaken || 0),
        totalCorrectAnswers: Math.max(
          existing?.totalCorrectAnswers || 0,
          u.totalCorrectAnswers || 0
        ),
        totalActivitiesCompleted: Math.max(
          existing?.totalActivitiesCompleted || 0,
          u.totalActivitiesCompleted || 0
        ),
        chaptersCompleted: Math.max(existing?.chaptersCompleted || 0, u.completedChapters || 0),
        xpAchievedAtMs: existing?.xpAchievedAtMs || u.xpAchievedAtMs || existing?.updatedAtMs || 0,
        lastActiveAt: existing?.lastActiveAt || u.lastActiveAt || existing?.updatedAt,
        lastActiveAtMs: existing?.lastActiveAtMs || u.lastActiveAtMs || existing?.updatedAtMs || 0,
        unlockedBadges: existing?.unlockedBadges || [],
        updatedAt: existing?.updatedAt || now.toISOString(),
        updatedAtMs: existing?.updatedAtMs || now.getTime(),
      });
    }

    // Ranked STRICTLY by verified totalXp descending via shared rankLeaderboardEntries (Admin gets NO boost)
    const ranked = rankLeaderboardEntries(Array.from(mergedMap.values()), 'global');
    return { rankedRows: ranked, emailByUid: emails };
  }, [leaderboardEntries, adminUsers]);

  const filtered = useMemo(
    () => filterRankedLeaderboardEntries(rankedRows, searchQuery),
    [rankedRows, searchQuery]
  );

  const paged = useMemo(() => paginateLeaderboardEntries(filtered, page, 12), [filtered, page]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery]);

  const formatLastActive = (iso?: string, ms?: number) => {
    const val = ms || iso;
    if (!val) return '—';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>Global Leaderboard Audit ({rankedRows.length} Ranked Scholars)</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Strictly ordered by verified XP across all users and admins. Admin accounts receive zero ranking privilege.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadFullLeaderboardUsers()}
          disabled={loading || !isAuthenticated}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Sync Firestore Stats'}</span>
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search scholar by name, email, or class..."
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none"
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-wider font-bold text-[11px]">
            <tr>
              <th className="py-3 pr-3">Rank</th>
              <th className="py-3 px-3">User Name</th>
              <th className="py-3 px-3">Email</th>
              <th className="py-3 px-3 text-right">Total XP</th>
              <th className="py-3 px-3 text-center">Quizzes</th>
              <th className="py-3 px-3 text-center">Correct Ans</th>
              <th className="py-3 px-3 text-center">Activities</th>
              <th className="py-3 pl-3 text-right">Last Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {paged.items.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500 dark:text-slate-400">
                  No ranked accounts match your search.
                </td>
              </tr>
            ) : (
              paged.items.map((entry) => {
                const email = emailByUid.get(entry.uid) || 'Synced leaderboard profile';
                return (
                  <tr key={entry.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-3 font-extrabold tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg ${
                          entry.rank === 1
                            ? 'bg-amber-500 text-white'
                            : entry.rank === 2
                            ? 'bg-slate-500 text-white'
                            : entry.rank === 3
                            ? 'bg-orange-600 text-white'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {entry.rank === 1 ? (
                          <Crown className="w-3 h-3" />
                        ) : entry.rank <= 3 ? (
                          <Medal className="w-3 h-3" />
                        ) : null}
                        <span>#{entry.rank}</span>
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={entry.photoURL || DEFAULT_NEXORA_AVATAR}
                          alt={entry.name}
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {entry.name}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {formatClassTrackLabel(entry.grade)} · {entry.role || 'student'}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                      {email}
                    </td>

                    <td className="py-3 px-3 text-right font-mono font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums whitespace-nowrap">
                      {entry.totalXp.toLocaleString()} XP
                    </td>

                    <td className="py-3 px-3 text-center tabular-nums font-bold text-slate-700 dark:text-slate-200">
                      {entry.quizzesCompleted || 0}
                    </td>

                    <td className="py-3 px-3 text-center tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      {entry.totalCorrectAnswers || 0}
                    </td>

                    <td className="py-3 px-3 text-center tabular-nums font-bold text-slate-700 dark:text-slate-200">
                      {entry.totalActivitiesCompleted || 0}
                    </td>

                    <td className="py-3 pl-3 text-right tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatLastActive(entry.lastActiveAt || entry.updatedAt, entry.lastActiveAtMs)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {paged.totalPages > 1 && (
        <div className="pt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            Page {paged.page} of {paged.totalPages} · {paged.totalItems} scholars
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={paged.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={paged.page >= paged.totalPages}
              onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold disabled:opacity-40 cursor-pointer"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
