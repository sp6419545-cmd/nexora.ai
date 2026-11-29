import React, { useEffect, useState } from 'react';
import {
  Settings,
  User as UserIcon,
  LogOut,
  LogIn,
  Check,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { UserProfile } from '../../types';
import {
  ALLOWED_CURRICULA,
  ALLOWED_GRADES,
  ALLOWED_TARGET_EXAMS,
  MAX_DAILY_STUDY_GOAL_MINUTES,
  MIN_DAILY_STUDY_GOAL_MINUTES,
  clampDailyStudyGoal,
  getInitials,
  normalizeUserSettingsPayload,
  recommendTargetExamForGrade,
  validateDisplayName,
} from '../../utils/settingsUtils';
import { SCHOOL_CLASS_LEVELS, normalizeStudentSchoolClass } from '../../utils/classPortalUtils';
import { SettingsGoogleHubSection } from './SettingsGoogleHubSection';
import { ThemeStudioPanel } from './ThemeStudioPanel';

const GOAL_PRESETS = [60, 120, 180, 240];

export const SettingsView: React.FC = () => {
  const {
    user,
    firebaseUser,
    isAuthenticated,
    isAdmin,
    activeClass,
    activeCurriculum,
    dailyStudyGoalMinutes,
    themePreference,
    updateProfileSettings,
    clearLocalStudyCache,
    signOutUser,
    setIsAuthModalOpen,
    setActiveView,
  } = useApp();

  const normalizedUserGrade = normalizeStudentSchoolClass(user.grade, '8');
  const [nameInput, setNameInput] = useState(user.name);
  const [gradeInput, setGradeInput] = useState(
    isAdmin ? activeClass || user.grade || '8' : normalizedUserGrade
  );
  const [curriculumInput, setCurriculumInput] = useState<UserProfile['curriculum']>('ICSE');
  const [targetExamInput, setTargetExamInput] = useState<UserProfile['targetExam']>(
    user.targetExam || 'ICSE Board'
  );
  const [goalInput, setGoalInput] = useState<string>(String(dailyStudyGoalMinutes || 120));

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [cacheClearedMsg, setCacheClearedMsg] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(user.name);
    setGradeInput(isAdmin ? activeClass || user.grade || '8' : normalizeStudentSchoolClass(user.grade, '8'));
    setCurriculumInput('ICSE');
    setTargetExamInput(user.targetExam || 'ICSE Board');
    setGoalInput(String(dailyStudyGoalMinutes || 120));
    setAvatarFailed(false);
  }, [
    user.name,
    user.grade,
    user.curriculum,
    user.targetExam,
    user.avatar,
    activeClass,
    activeCurriculum,
    dailyStudyGoalMinutes,
    isAdmin,
  ]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaveMessage(null);

    const nameCheck = validateDisplayName(nameInput);
    if (!nameCheck.valid) {
      setFormError(nameCheck.error || 'Please enter a valid display name.');
      return;
    }

    const parsedGoal = Number(goalInput);
    if (!Number.isFinite(parsedGoal)) {
      setFormError('Daily study goal must be a valid number of minutes.');
      return;
    }

    const clampedGoal = clampDailyStudyGoal(parsedGoal);
    setGoalInput(String(clampedGoal));

    try {
      setSaving(true);
      const normalized = normalizeUserSettingsPayload({
        name: nameCheck.trimmed,
        grade: gradeInput,
        curriculum: curriculumInput,
        targetExam: targetExamInput,
        dailyStudyGoalMinutes: clampedGoal,
      });
      await updateProfileSettings({
        ...normalized,
        themePreference,
      });
      setSaveMessage(
        isAuthenticated
          ? 'Profile, Class Portal & Theme updated in Cloud Firestore. All XP, quizzes, purchases, and inventory remain preserved.'
          : 'Class Portal & preferences updated for this session. All XP and progress remain preserved.'
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to save settings right now. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutUser();
    } finally {
      setSigningOut(false);
    }
  };

  const handleClearCache = () => {
    clearLocalStudyCache();
    setCacheClearedMsg('Local quiz & draft cache cleared.');
    setTimeout(() => setCacheClearedMsg(null), 3000);
  };

  const accountRoleLabel = isAdmin
    ? 'Super Admin'
    : isAuthenticated
    ? 'Registered Student'
    : 'Guest Preview';

  return (
    <div className="space-y-6 pb-12">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            <Settings className="w-4 h-4" />
            <span>Account & Workspace Preferences</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Manage your academic track, daily study goal, appearance theme, and active sign-in session.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          {signingOut ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LogOut className="w-4 h-4" />
          )}
          <span>{isAuthenticated ? 'Sign Out' : 'Exit Guest Preview'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main Column: Profile & Appearance */}
        <div className="lg:col-span-2 space-y-6">
          {/* Profile & Academic Track Form */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
              {user.avatar && !avatarFailed ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-14 h-14 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-extrabold text-base flex items-center justify-center shrink-0">
                  {getInitials(user.name)}
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {user.name}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    {accountRoleLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{firebaseUser?.email || user.email}</span>
                  {user.username && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">@{user.username}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="pt-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="settings-display-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Display Name
                  </label>
                  <input
                    id="settings-display-name"
                    type="text"
                    value={nameInput}
                    maxLength={100}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-class-level"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    School Class Portal
                  </label>
                  <select
                    id="settings-class-level"
                    value={gradeInput}
                    onChange={(e) => {
                      const nextGrade = e.target.value;
                      setGradeInput(nextGrade);
                      setTargetExamInput(recommendTargetExamForGrade(nextGrade));
                    }}
                    className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  >
                    {(isAdmin ? ALLOWED_GRADES : SCHOOL_CLASS_LEVELS).map((cls) => (
                      <option key={cls} value={cls}>
                        {cls === 'jee_foundation'
                          ? 'JEE Foundation'
                          : cls === 'jee_prep'
                          ? 'NAXORA JEE'
                          : `Class ${cls} (ICSE)`}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Switching class updates your Class Portal immediately while preserving all XP, quizzes, and inventory. NAXORA JEE stays available for all classes.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-curriculum"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Curriculum Board
                  </label>
                  <select
                    id="settings-curriculum"
                    value={curriculumInput}
                    onChange={(e) =>
                      setCurriculumInput(e.target.value as UserProfile['curriculum'])
                    }
                    className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  >
                    {ALLOWED_CURRICULA.map((board) => (
                      <option key={board} value={board}>
                        {board} Board Curriculum
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-target-exam"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Target Exam
                  </label>
                  <select
                    id="settings-target-exam"
                    value={targetExamInput}
                    onChange={(e) =>
                      setTargetExamInput(e.target.value as UserProfile['targetExam'])
                    }
                    className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  >
                    {ALLOWED_TARGET_EXAMS.map((exam) => (
                      <option key={exam} value={exam}>
                        {exam}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-daily-goal"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Daily Study Goal (minutes)
                  </label>
                  <input
                    id="settings-daily-goal"
                    type="number"
                    min={MIN_DAILY_STUDY_GOAL_MINUTES}
                    max={MAX_DAILY_STUDY_GOAL_MINUTES}
                    value={goalInput}
                    onChange={(e) => setGoalInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {GOAL_PRESETS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setGoalInput(String(mins))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          Number(goalInput) === mins
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {saveMessage && (
                <div
                  role="status"
                  className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{saveMessage}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isAuthenticated
                    ? 'Synced securely to your Firestore profile.'
                    : 'Sign in with Google to persist changes across devices.'}
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Advanced Mobile-Style NEXORA Theme Studio */}
          <ThemeStudioPanel />
        </div>

        {/* Right Column: Session, Identity & Sign Out */}
        <div className="space-y-6">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <UserIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Account & Session
              </h2>
            </div>

            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">Status</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">
                  {isAuthenticated ? 'Google Verified' : 'Guest Preview'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">Access Role</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">
                  {accountRoleLabel}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">Daily Goal</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {dailyStudyGoalMinutes} min
                </dd>
              </div>
            </dl>

            <div className="pt-2 space-y-2.5 border-t border-slate-100 dark:border-slate-800">
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign in with Google</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {signingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                <span>{isAuthenticated ? 'Sign Out of Account' : 'Exit Guest Preview'}</span>
              </button>
            </div>
          </section>

          {/* Storage & Shortcuts */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Shortcuts & Local Data
            </h2>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setActiveView('profile')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer"
              >
                <span>Open Profile, XP Store &amp; Inventory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveView('analytics')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <span>Open Smart Analytics</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveView('admin')}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    Open Admin Control Centre
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={handleClearCache}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Local Quiz & Draft Cache</span>
              </button>
              {cacheClearedMsg && (
                <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 text-center">
                  {cacheClearedMsg}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Google Hub at the absolute bottom of Settings */}
      <SettingsGoogleHubSection />
    </div>
  );
};
