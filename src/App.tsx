/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { GlobalSearchModal } from './components/common/GlobalSearchModal';
import { AuthModal } from './components/auth/AuthModal';
import { AuthLandingPage } from './components/auth/AuthLandingPage';
import { StudentRegistrationScreen } from './components/auth/StudentRegistrationScreen';

import { StudentDashboard } from './components/dashboard/StudentDashboard';
import { ClassesView } from './components/classes/ClassesView';
import { JeePrepView } from './components/jee/JeePrepView';
import { NexoraChatbot } from './components/chatbot/NexoraChatbot';
import { AiStudyWorkspace } from './components/workspace/AiStudyWorkspace';
import { QuizLab } from './components/quiz/QuizLab';
import { TestSeriesEngine } from './components/testseries/TestSeriesEngine';
import { VirtualLabsView } from './components/labs/VirtualLabsView';
import { MathLabView } from './components/mathlab/MathLabView';
import { StudyLibraryView } from './components/library/StudyLibraryView';
import { AiStudioView } from './components/studio/AiStudioView';
import { ImageStudioView } from './components/studio/ImageStudioView';
import { NexoraChatSystem } from './components/chat/NexoraChatSystem';
import { StudyPlannerView } from './components/planner/StudyPlannerView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { LeaderboardView } from './components/leaderboard/LeaderboardView';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { GamingZoneView } from './components/chess/GamingZoneView';
import { SettingsView } from './components/settings/SettingsView';
import { AiToolsHubView } from './components/aitools/AiToolsHubView';
import { BioLabView } from './components/biolab/BioLabView';
import { UserProfileHubView } from './components/xpstore/UserProfileHubView';
import { BottomTaskbar } from './components/layout/BottomTaskbar';
import { FounderFooter } from './components/common/FounderFooter';
import { getRewardVisualStyles } from './utils/xpStoreUtils';
import { formatSuspensionRemaining, isOwnerSuperAdminEmail } from './utils/adminUserUtils';
import { Sparkles, Shield, ShieldAlert, LogIn, Zap, X } from 'lucide-react';

const AppContent: React.FC = () => {
  const {
    user,
    activeView,
    setActiveView,
    isAuthenticated,
    isAdmin,
    needsRegistration,
    guestPreview,
    authLoading,
    setIsAuthModalOpen,
    recentXpToast,
    dismissXpToast,
    adminAccessDeniedNotice,
    dismissAdminAccessDeniedNotice,
    signOutUser,
  } = useApp();

  const rewardStyles = getRewardVisualStyles(user.equippedRewards);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return typeof window !== 'undefined' ? window.innerWidth < 1024 : false;
  });

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setSidebarCollapsed(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Auth Loading Screen
  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B132B] text-white">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-2xl shadow-indigo-500/40 animate-bounce">
          <Sparkles className="w-8 h-8 text-white" />
        </div>
        <h2 className="mt-6 font-extrabold text-2xl tracking-tight bg-gradient-to-r from-white via-indigo-100 to-purple-200 bg-clip-text text-transparent">
          NEXORA AI
        </h2>
        <p className="mt-2 text-xs font-semibold text-indigo-300/80 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>Synchronizing Firebase Authentication & Firestore...</span>
        </p>
      </div>
    );
  }

  // Protected Mode: If not authenticated and not in guest preview, display the Registration / Login Page
  if (!isAuthenticated && !guestPreview) {
    return (
      <>
        <AuthLandingPage />
        <AuthModal />
      </>
    );
  }

  // First-time student registration gate (Admin bypasses)
  if (isAuthenticated && !isAdmin && needsRegistration) {
    return <StudentRegistrationScreen />;
  }

  // Account suspension / soft removal enforcement (Owner Super Admin is always immune)
  if (
    isAuthenticated &&
    !isAdmin &&
    !isOwnerSuperAdminEmail(user.email) &&
    (user.accountStatus === 'suspended' || user.accountStatus === 'removed')
  ) {
    const isRemoved = user.accountStatus === 'removed';
    return (
      <div
        data-testid="account-restricted-screen"
        className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6"
      >
        <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-rose-500/40 p-7 text-center space-y-4 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold">
            {isRemoved ? 'Account Deactivated' : 'Account Suspended'}
          </h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            {isRemoved
              ? `Your NEXORA account (${user.email}) has been removed or archived by the platform administrator.`
              : `Your NEXORA account (${user.email}) has been temporarily suspended by an administrator.`}
          </p>
          {user.suspensionReason && (
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-left space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                Moderation Reason
              </p>
              <p className="text-xs text-slate-200">{user.suspensionReason}</p>
            </div>
          )}
          {!isRemoved && (
            <p className="text-[11px] font-bold text-amber-300">
              {formatSuspensionRemaining(user.suspendedUntilMs)}
              {typeof user.suspendedUntilMs === 'number' && user.suspendedUntilMs > 0
                ? ` (Until ${new Date(user.suspendedUntilMs).toLocaleString()})`
                : ''}
            </p>
          )}
          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // Dedicated full-screen NEXORA AI Chatbot interface
  if (activeView === 'chatbot') {
    return (
      <div className="fixed inset-0 h-dvh w-screen overflow-hidden flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 z-40">
        <NexoraChatbot onExit={() => setActiveView('dashboard')} />
        <GlobalSearchModal />
        <AuthModal />
      </div>
    );
  }

  // Dedicated full-screen Messaging & Study Rooms interface
  if (activeView === 'chatting') {
    return (
      <div className="fixed inset-0 h-dvh w-screen overflow-hidden flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 z-40">
        <NexoraChatSystem onExit={() => setActiveView('dashboard')} />
        <GlobalSearchModal />
        <AuthModal />
      </div>
    );
  }

  const renderActiveView = () => {
    switch (activeView) {
      case 'dashboard':
        return <StudentDashboard />;
      case 'classes':
        return <ClassesView />;
      case 'jee':
        return <JeePrepView />;
      case 'xpstore':
      case 'profile':
        return <UserProfileHubView />;
      case 'chess':
        return <GamingZoneView />;
      case 'workspace':
        return <AiStudyWorkspace />;
      case 'quiz':
        return <QuizLab />;
      case 'testseries':
        return <TestSeriesEngine />;
      case 'labs':
        return <VirtualLabsView />;
      case 'biolab':
        return <BioLabView />;
      case 'mathlab':
        return <MathLabView />;
      case 'library':
      case 'notes':
      case 'gallery':
        return <StudyLibraryView />;
      case 'studio':
        return <AiStudioView />;
      case 'imagestudio':
        return <ImageStudioView />;
      case 'planner':
        return <StudyPlannerView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'leaderboard':
        return <LeaderboardView />;
      case 'aitools':
        return <AiToolsHubView />;
      case 'settings':
        return <SettingsView />;
      case 'admin':
        return isAdmin ? <AdminDashboard /> : <StudentDashboard />;
      default:
        return <StudentDashboard />;
    }
  };

  return (
    <div className={`aurora-app-shell h-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors ${rewardStyles.appThemeAccentClass}`}>
      {/* Strict Admin Route Access Denied Banner */}
      {adminAccessDeniedNotice && (
        <div
          role="alert"
          data-testid="admin-access-denied-banner"
          className="bg-rose-600 text-white px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-2 max-w-5xl mx-auto">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{adminAccessDeniedNotice}</span>
          </div>
          <button
            type="button"
            onClick={dismissAdminAccessDeniedNotice}
            aria-label="Dismiss access denied alert"
            className="p-1 rounded-lg hover:bg-white/15 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Guest Preview Notification Banner */}
      {guestPreview && !isAuthenticated && (
        <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2 max-w-4xl mx-auto truncate">
            <Shield className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="truncate">
              Exploring in Guest Preview Mode. Sign in with Google to automatically save your quiz scores, test series percentiles, and notes to Cloud Firestore.
            </span>
          </div>
          <button
            onClick={() => setIsAuthModalOpen(true)}
            className="ml-4 px-3 py-1 rounded-lg bg-white text-indigo-700 font-bold hover:bg-slate-100 transition-all text-xs flex items-center gap-1.5 shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign in with Google</span>
          </button>
        </div>
      )}

      <Navbar
        onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
        sidebarCollapsed={sidebarCollapsed}
      />

      <div className="flex flex-1 overflow-hidden relative">
        {/* Mobile backdrop */}
        {!sidebarCollapsed && (
          <div
            onClick={() => setSidebarCollapsed(true)}
            className="fixed inset-0 top-16 z-30 bg-slate-900/50 backdrop-blur-xs md:hidden"
          />
        )}

        <Sidebar
          collapsed={sidebarCollapsed}
          onCloseMobile={() => {
            if (typeof window !== 'undefined' && window.innerWidth < 768) {
              setSidebarCollapsed(true);
            }
          }}
        />

        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 max-w-7xl mx-auto w-full flex flex-col justify-between">
          <div>{renderActiveView()}</div>
          <FounderFooter />
        </main>
      </div>

      {recentXpToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900 dark:bg-indigo-950 text-white border border-indigo-500/40 shadow-xl max-w-xs"
        >
          <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4 fill-amber-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-amber-300 tabular-nums">
              +{recentXpToast.points} XP Earned
            </p>
            <p className="text-[11px] text-slate-200 truncate">{recentXpToast.description}</p>
          </div>
          <button
            type="button"
            onClick={dismissXpToast}
            aria-label="Dismiss XP notification"
            className="p-1 rounded-lg hover:bg-white/10 text-slate-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <BottomTaskbar />
      <GlobalSearchModal />
      <AuthModal />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
