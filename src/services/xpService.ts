import {
  collection,
  db,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from '../firebase';
import {
  LeaderboardEntry,
  SubjectId,
  UserProfile,
  XpActivityType,
  XpEventRecord,
} from '../types';
import {
  applyXpToLeaderboardRecord,
  buildXpEventId,
  calculateActivityXpPoints,
  evaluateAchievementBadges,
  getMonthKey,
  getWeekKey,
} from '../utils/xpEngine';

async function validateRewardWithBackend(params: {
  activityType: XpActivityType;
  referenceId: string;
  correctCount?: number;
  percentage?: number;
  streakDays?: number;
}): Promise<number> {
  const localComputed = calculateActivityXpPoints(params.activityType, {
    correctCount: params.correctCount,
    percentage: params.percentage,
    streakDays: params.streakDays,
  });

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const resp = await fetch('/api/xp/calculate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (resp.ok) {
      const json = (await resp.json()) as { valid?: boolean; points?: number };
      if (json.valid && typeof json.points === 'number' && Number.isFinite(json.points)) {
        return Math.max(1, Math.min(200, Math.round(json.points)));
      }
    }
  } catch {
    // Graceful fallback when backend helper is unavailable in offline/static context
  }
  return localComputed;
}

export async function awardXpInFirestore(params: {
  uid: string;
  user: UserProfile;
  activityType: XpActivityType;
  referenceId: string;
  description: string;
  subjectId?: SubjectId;
  classLevel?: string;
  correctCount?: number;
  percentage?: number;
  pointsOverride?: number;
}): Promise<{ awarded: boolean; points: number; nextTotalXp: number; totalCorrectAnswers?: number; totalActivitiesCompleted?: number; completedChapters?: number; xpAchievedAtMs?: number }> {
  const { uid, user, activityType, referenceId, description } = params;
  const eventId = buildXpEventId(activityType, referenceId);
  const eventRef = doc(db, 'users', uid, 'xpEvents', eventId);

  try {
    const existingEvent = await getDoc(eventRef);
    if (existingEvent.exists()) {
      return { awarded: false, points: 0, nextTotalXp: user.xp };
    }
  } catch (err) {
    console.warn('XP idempotency check warning:', err);
  }

  const authoritativePoints = await validateRewardWithBackend({
    activityType,
    referenceId,
    correctCount: params.correctCount,
    percentage: params.percentage,
    streakDays: user.streakDays,
  });

  const points =
    typeof params.pointsOverride === 'number'
      ? Math.max(1, Math.min(authoritativePoints, Math.round(params.pointsOverride)))
      : authoritativePoints;

  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const isQuiz = activityType === 'quiz_completed' || activityType === 'chapter_test_completed';
  const correctDelta =
    activityType === 'correct_answer'
      ? 1
      : isQuiz
      ? Math.max(0, Math.floor(params.correctCount ?? 0))
      : 0;

  const eventPayload: XpEventRecord = {
    id: eventId,
    userId: uid,
    activityType,
    points,
    referenceId: referenceId.slice(0, 160),
    ...(params.subjectId ? { subjectId: params.subjectId } : {}),
    ...(params.classLevel ? { classLevel: params.classLevel } : {}),
    ...(correctDelta > 0 ? { correctCount: correctDelta } : {}),
    description: description.trim().slice(0, 300),
    createdAt: nowIso,
    createdAtMs: nowMs,
  };

  try {
    await setDoc(eventRef, eventPayload);
  } catch (err) {
    console.warn('XP event create warning (possibly already awarded):', err);
    return { awarded: false, points: 0, nextTotalXp: user.xp };
  }

  const authoritativeUserSnap = await getDoc(doc(db, 'users', uid)).catch(() => null);
  const remoteData = authoritativeUserSnap && authoritativeUserSnap.exists() ? authoritativeUserSnap.data() : null;

  const remoteUserXp =
    remoteData && typeof remoteData.xp === 'number'
      ? Math.max(0, Number(remoteData.xp))
      : Math.max(0, user.xp || 0);
  const remoteCorrect =
    remoteData && typeof remoteData.totalCorrectAnswers === 'number'
      ? Math.max(0, Number(remoteData.totalCorrectAnswers))
      : Math.max(0, user.totalCorrectAnswers || 0);
  const remoteActivities =
    remoteData && typeof remoteData.totalActivitiesCompleted === 'number'
      ? Math.max(0, Number(remoteData.totalActivitiesCompleted))
      : Math.max(0, user.totalActivitiesCompleted || 0);
  const remoteQuizzes =
    remoteData && typeof remoteData.quizzesTaken === 'number'
      ? Math.max(0, Number(remoteData.quizzesTaken))
      : Math.max(0, user.quizzesTaken || 0);
  const remoteChapters =
    remoteData && typeof remoteData.completedChapters === 'number'
      ? Math.max(0, Number(remoteData.completedChapters))
      : Math.max(0, user.completedChapters || 0);

  const nextTotalXp = Math.max(0, remoteUserXp + points);
  const nextCorrect = remoteCorrect + correctDelta;
  const nextActivities = remoteActivities + 1;
  const nextQuizzes = isQuiz ? remoteQuizzes + 1 : Math.max(user.quizzesTaken || 0, remoteQuizzes);

  const isChapterCompletion =
    activityType === 'chapter_completed' || activityType === 'chapter_test_completed';
  const nextChapters = isChapterCompletion
    ? Math.max((user.completedChapters || 0) + 1, remoteChapters + 1)
    : remoteChapters;

  try {
    await updateDoc(doc(db, 'users', uid), {
      xp: nextTotalXp,
      quizzesTaken: nextQuizzes,
      totalCorrectAnswers: nextCorrect,
      totalActivitiesCompleted: nextActivities,
      xpAchievedAtMs: nowMs,
      lastActiveAt: nowIso,
      lastActiveAtMs: nowMs,
      ...(isChapterCompletion ? { completedChapters: nextChapters } : {}),
    });
  } catch (err) {
    console.warn('User XP sync warning:', err);
  }

  try {
    const lbRef = doc(db, 'leaderboard', uid);
    const lbSnap = await getDoc(lbRef);
    const existingLb = lbSnap.exists() ? (lbSnap.data() as LeaderboardEntry) : null;
    const boundedBaseXp = existingLb
      ? Math.min(
          Math.max(existingLb.totalXp || 0, remoteUserXp),
          (existingLb.totalXp || 0) + Math.max(0, 200 - points)
        )
      : remoteUserXp;
    const nextLb = applyXpToLeaderboardRecord(
      existingLb ? { ...existingLb, totalXp: boundedBaseXp } : null,
      {
        uid,
        name: user.name,
        username: user.username,
        photoURL: user.photoURL || user.avatar,
        grade: user.grade || '10',
        role: user.role,
        xp: remoteUserXp,
        streakDays: user.streakDays || 1,
        quizzesTaken: nextQuizzes,
        totalCorrectAnswers: nextCorrect,
        totalActivitiesCompleted: nextActivities,
        completedChapters: Math.max(user.completedChapters || 0, remoteChapters),
      },
      points,
      activityType,
      now,
      correctDelta
    );

    await setDoc(lbRef, nextLb);
  } catch (err) {
    console.warn('Leaderboard update warning:', err);
  }

  return {
    awarded: true,
    points,
    nextTotalXp,
    totalCorrectAnswers: nextCorrect,
    totalActivitiesCompleted: nextActivities,
    xpAchievedAtMs: nowMs,
  };
}

export async function syncUserToLeaderboard(user: UserProfile, uid: string): Promise<void> {
  if (!uid) return;
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const lbRef = doc(db, 'leaderboard', uid);
  try {
    const snap = await getDoc(lbRef);
    if (snap.exists()) {
      const existing = snap.data() as LeaderboardEntry;
      const existingXp = Math.max(0, existing.totalXp || 0);
      const requestedXp = typeof user.xp === 'number' ? Math.max(0, user.xp) : existingXp;
      const safeTotalXp = Math.max(existingXp, Math.min(existingXp + 200, requestedXp));
      const nextStreak = Math.max(existing.streakDays || 1, user.streakDays || 1);
      const nextQuizzes = Math.max(existing.quizzesCompleted || 0, user.quizzesTaken || 0);
      const nextCorrect = Math.max(existing.totalCorrectAnswers || 0, user.totalCorrectAnswers || 0);
      const nextActivities = Math.max(existing.totalActivitiesCompleted || 0, user.totalActivitiesCompleted || 0);
      const nextChapters = Math.max(existing.chaptersCompleted || 0, user.completedChapters || 0);
      // Preserve existing xpAchievedAtMs so editing profile does NOT alter tie-breaking!
      const preservedXpAchievedAtMs =
        safeTotalXp > (existing.totalXp || 0)
          ? nowMs
          : existing.xpAchievedAtMs || user.xpAchievedAtMs || existing.updatedAtMs || nowMs;

      await setDoc(lbRef, {
        ...existing,
        uid,
        name: user.name.trim().slice(0, 100) || 'NEXORA Scholar',
        ...(user.username ? { username: user.username } : {}),
        ...(user.photoURL || user.avatar ? { photoURL: user.photoURL || user.avatar } : {}),
        ...(user.equippedRewards?.avatarKey
          ? { avatarKey: user.equippedRewards.avatarKey }
          : existing.avatarKey
          ? { avatarKey: existing.avatarKey }
          : {}),
        grade: user.grade || '10',
        ...(user.role ? { role: user.role } : existing.role ? { role: existing.role } : {}),
        totalXp: safeTotalXp,
        streakDays: nextStreak,
        quizzesCompleted: nextQuizzes,
        totalCorrectAnswers: nextCorrect,
        totalActivitiesCompleted: nextActivities,
        chaptersCompleted: nextChapters,
        xpAchievedAtMs: preservedXpAchievedAtMs,
        lastActiveAt: user.lastActiveAt || nowIso,
        lastActiveAtMs: user.lastActiveAtMs || nowMs,
        unlockedBadges: evaluateAchievementBadges({
          totalXp: safeTotalXp,
          quizzesCompleted: nextQuizzes,
          streakDays: nextStreak,
          chaptersCompleted: nextChapters,
        }),
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      });
    } else {
      const initialXp = Math.max(0, Math.min(10000, user.xp || 0));
      const payload: LeaderboardEntry = {
        uid,
        name: user.name.trim().slice(0, 100) || 'NEXORA Scholar',
        ...(user.username ? { username: user.username } : {}),
        ...(user.photoURL || user.avatar ? { photoURL: user.photoURL || user.avatar } : {}),
        ...(user.equippedRewards?.avatarKey ? { avatarKey: user.equippedRewards.avatarKey } : {}),
        grade: user.grade || '10',
        ...(user.role ? { role: user.role } : {}),
        totalXp: initialXp,
        weeklyXp: Math.min(200, initialXp),
        monthlyXp: Math.min(500, initialXp),
        weekKey: getWeekKey(now),
        monthKey: getMonthKey(now),
        streakDays: Math.max(1, user.streakDays || 1),
        quizzesCompleted: Math.max(0, user.quizzesTaken || 0),
        totalCorrectAnswers: Math.max(0, user.totalCorrectAnswers || 0),
        totalActivitiesCompleted: Math.max(0, user.totalActivitiesCompleted || 0),
        chaptersCompleted: Math.max(0, user.completedChapters || 0),
        xpAchievedAtMs: user.xpAchievedAtMs || nowMs,
        lastActiveAt: user.lastActiveAt || nowIso,
        lastActiveAtMs: user.lastActiveAtMs || nowMs,
        unlockedBadges: evaluateAchievementBadges({
          totalXp: initialXp,
          quizzesCompleted: user.quizzesTaken || 0,
          streakDays: user.streakDays || 1,
          chaptersCompleted: user.completedChapters || 0,
        }),
        updatedAt: nowIso,
        updatedAtMs: nowMs,
      };
      await setDoc(lbRef, payload);
    }
  } catch (err) {
    console.warn('Leaderboard initial sync warning:', err);
  }
}

export function subscribeLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'leaderboard'),
    where('totalXp', '>=', 0),
    orderBy('totalXp', 'desc'),
    limit(500)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as LeaderboardEntry),
        uid: d.id,
      }));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Leaderboard subscription warning:', err);
    }
  );
}

export async function fetchUserXpEvents(uid: string): Promise<XpEventRecord[]> {
  try {
    const q = query(
      collection(db, 'users', uid, 'xpEvents'),
      orderBy('createdAtMs', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as XpEventRecord),
      id: d.id,
    }));
  } catch {
    return [];
  }
}

export async function claimServerVerifiedGamingReward(params: {
  uid: string;
  user: UserProfile;
  getIdToken: () => Promise<string | null>;
  payload: import('../utils/gamingRewards').GameRewardClaimPayload;
  claimNonce: string;
  achievementId?: string;
}): Promise<{
  claimed: boolean;
  xpEarned: number;
  coinsEarned: number;
  nextTotalXp: number;
  nextCoins: number;
  description: string;
  error?: string;
}> {
  const { uid, user, getIdToken, payload, claimNonce, achievementId } = params;
  const currentCoins = Math.max(0, Math.round(user.coins ?? 0));

  try {
    const idToken = await getIdToken();
    if (!idToken) {
      return {
        claimed: false,
        xpEarned: 0,
        coinsEarned: 0,
        nextTotalXp: user.xp,
        nextCoins: currentCoins,
        description: '',
        error: 'Sign in required to claim verified rewards.',
      };
    }

    const resp = await fetch('/api/gaming/claim-reward', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ payload, claimNonce }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      valid?: boolean;
      xpEarned?: number;
      coinsEarned?: number;
      description?: string;
      eventId?: string;
      message?: string;
    };

    if (!resp.ok || !data.valid) {
      return {
        claimed: false,
        xpEarned: 0,
        coinsEarned: 0,
        nextTotalXp: user.xp,
        nextCoins: currentCoins,
        description: '',
        error: data.message || 'Could not verify game reward.',
      };
    }

    const xpEarned = Math.max(0, Math.min(200, Math.round(Number(data.xpEarned ?? 0))));
    const coinsEarned = Math.max(0, Math.min(250, Math.round(Number(data.coinsEarned ?? 0))));
    const description = String(data.description || 'Gaming match reward');
    const eventRefId = String(data.eventId || claimNonce);

    let nextTotalXp = user.xp;
    if (xpEarned > 0) {
      const xpRes = await awardXpInFirestore({
        uid,
        user,
        activityType: 'gaming_reward',
        referenceId: eventRefId,
        description,
        pointsOverride: xpEarned,
      });
      nextTotalXp = xpRes.nextTotalXp;
    }

    // Persist Coins & Gaming stats cleanly to user profile
    const userDocRef = doc(db, 'users', uid);
    const snap = await getDoc(userDocRef).catch(() => null);
    const remoteCoins =
      snap && snap.exists() && typeof snap.data()?.coins === 'number'
        ? Math.max(0, Number(snap.data()!.coins))
        : currentCoins;
    const nextCoins = remoteCoins + coinsEarned;

    const existingStats =
      snap && snap.exists() && snap.data()?.gamingStats && typeof snap.data()!.gamingStats === 'object'
        ? snap.data()!.gamingStats
        : user.gamingStats || {};
    const unlockedAchievements = Array.from(
      new Set<string>([
        ...(Array.isArray(existingStats.unlockedAchievements) ? existingStats.unlockedAchievements : []),
        ...(achievementId ? [achievementId] : []),
      ])
    ).slice(0, 32);

    const nextGamingStats = {
      ...existingStats,
      racingWins:
        payload.game === 'racing' && payload.rank === 1
          ? Number(existingStats.racingWins || 0) + 1
          : Number(existingStats.racingWins || 0),
      carromWins:
        payload.game === 'carrom' && payload.won
          ? Number(existingStats.carromWins || 0) + 1
          : Number(existingStats.carromWins || 0),
      runnerBestScore:
        payload.game === 'runner'
          ? Math.max(Number(existingStats.runnerBestScore || 0), Math.round(payload.score || 0))
          : Number(existingStats.runnerBestScore || 0),
      runnerBestDistance:
        payload.game === 'runner'
          ? Math.max(Number(existingStats.runnerBestDistance || 0), Math.round(payload.distanceMeters || 0))
          : Number(existingStats.runnerBestDistance || 0),
      footballWins:
        payload.game === 'football' && payload.won
          ? Number(existingStats.footballWins || 0) + 1
          : Number(existingStats.footballWins || 0),
      footballGoals:
        payload.game === 'football'
          ? Number(existingStats.footballGoals || 0) + Math.max(0, Math.round(payload.goalsScored || 0))
          : Number(existingStats.footballGoals || 0),
      footballMatches:
        payload.game === 'football'
          ? Number(existingStats.footballMatches || 0) + 1
          : Number(existingStats.footballMatches || 0),
      footballTournamentsWon:
        payload.game === 'football' && payload.tournamentWon
          ? Number(existingStats.footballTournamentsWon || 0) + 1
          : Number(existingStats.footballTournamentsWon || 0),
      unlockedAchievements,
    };

    await updateDoc(userDocRef, {
      coins: nextCoins,
      gamingStats: nextGamingStats,
      lastActiveAt: new Date().toISOString(),
      lastActiveAtMs: Date.now(),
    });

    return {
      claimed: true,
      xpEarned,
      coinsEarned,
      nextTotalXp,
      nextCoins,
      description,
    };
  } catch (err: any) {
    return {
      claimed: false,
      xpEarned: 0,
      coinsEarned: 0,
      nextTotalXp: user.xp,
      nextCoins: currentCoins,
      description: '',
      error: err?.message || 'Reward claim error.',
    };
  }
}
