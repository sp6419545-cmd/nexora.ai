import React, { useState } from 'react';
import {
  Sparkles,
  Search,
  Flame,
  Zap,
  Moon,
  Sun,
  Bell,
  CheckCircle2,
  ChevronDown,
  User,
  ShieldCheck,
  LogOut,
  GraduationCap,
  Settings,
  ShoppingBag,
  Package,
  Award,
  Receipt,
  Crown,
  Coins,
  BookOpen,
  Waves,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getVisibleTracksForUser,
  isJeeTrack,
  normalizeStudentSchoolClass,
} from '../../utils/classPortalUtils';
import { getRewardVisualStyles } from '../../utils/xpStoreUtils';
import { DynamicUserAvatar } from '../common/DynamicUserAvatar';
import { NexoraLogoIcon } from '../common/NexoraLogoIcon';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface NavbarProps {
  onToggleSidebar: () => void;
  sidebarCollapsed: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar }) => {
  const {
    user,
    activeClass,
    setActiveClass,
    activeCurriculum,
    activeView,
    themePreference,
    saveThemePreference,
    setIsSearchOpen,
    notifications,
    handleNotificationClick,
    markAllNotificationsAsRead,
    setActiveView,
    openProfileHub,
    setIsAuthModalOpen,
    logout,
    isAuthenticated,
    isAdmin,
  } = useApp();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const studentClass = normalizeStudentSchoolClass(user.grade, '8');
  const visibleTracks = getVisibleTracksForUser({ isAdmin, userGrade: studentClass });
  const selectValue = isJeeTrack(activeClass)
    ? 'jee_prep'
    : isAdmin
    ? activeClass
    : studentClass;

  const rewardStyles = getRewardVisualStyles(user.equippedRewards);
  const avatarSrc = user.equippedRewards?.avatarImageUrl || user.avatar;

  const handleTrackChange = (next: string) => {
    setActiveClass(next);
    if (isJeeTrack(next)) {
      setActiveView('jee');
    } else if (activeView === 'jee') {
      setActiveView('classes');
    }
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 h-16 px-2.5 sm:px-4 md:px-6 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 transition-colors">
      {/* Left: Hamburger + Logo */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation sidebar"
          className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none shrink-0 cursor-pointer"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('dashboard')}
          className="flex items-center gap-2 cursor-pointer group select-none min-w-0 text-left"
        >
          <NexoraLogoIcon className="w-8 h-8 sm:w-9 sm:h-9 shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform shrink-0 rounded-xl" />
          <div className="hidden min-[430px]:block min-w-0">
            <div className="flex items-center gap-1">
              <span className="font-extrabold text-sm sm:text-xl tracking-tight bg-gradient-to-r from-slate-900 via-indigo-900 to-purple-800 dark:from-white dark:via-indigo-200 dark:to-purple-300 bg-clip-text text-transparent">
                NEXORA
              </span>
              <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white rounded-md shadow-sm">
                AI
              </span>
            </div>
            <p className="text-[10px] font-medium text-slate-400 dark:text-slate-500 tracking-wide hidden sm:block -mt-0.5">
              Learn Smarter • Achieve More
            </p>
          </div>
        </button>
      </div>

      {/* Middle: Class-Isolated Track Switcher + Global Search Bar */}
      <div className="hidden lg:flex items-center gap-3 flex-1 max-w-xl mx-6">
        <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60 text-xs font-semibold">
          <GraduationCap className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 ml-1.5 mr-1 shrink-0" />
          <select
            value={selectValue}
            onChange={(e) => handleTrackChange(e.target.value)}
            aria-label="Select active class or track"
            className="bg-transparent text-slate-700 dark:text-slate-200 outline-none pr-1.5 py-1 cursor-pointer font-semibold"
          >
            {visibleTracks.map((track) =>
              track === 'jee' ? (
                <option key="jee_prep" value="jee_prep">
                  NAXORA JEE
                </option>
              ) : (
                <option key={track} value={track}>
                  Class {track}
                </option>
              )
            )}
          </select>
          <span className="text-slate-300 dark:text-slate-700 px-1">|</span>
          <span className="px-2 py-0.5 text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300 tracking-wide">
            {isJeeTrack(activeClass) ? 'JEE' : activeCurriculum}
          </span>
        </div>

        {/* Global Search Input Button */}
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="flex-1 flex items-center justify-between px-3.5 py-2 text-xs text-slate-400 bg-slate-100/80 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700/60 transition-all text-left shadow-sm cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Search className="w-4 h-4 text-indigo-500 shrink-0" />
            <span className="truncate">Search chapters, notes, PDFs, formulas...</span>
          </div>
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-500 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded shadow-xs">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Right: Gamification Badges, XP Store, Dark Mode, Notifications, Quick AI, Profile */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {/* Compact mobile Class/Track Switcher */}
        <select
          value={selectValue}
          onChange={(e) => handleTrackChange(e.target.value)}
          aria-label="Switch class or track"
          className="lg:hidden px-1.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 outline-none cursor-pointer max-w-[74px]"
        >
          {visibleTracks.map((track) =>
            track === 'jee' ? (
              <option key="jee_prep" value="jee_prep">
                NAXORA JEE
              </option>
            ) : (
              <option key={track} value={track}>
                Cls {track}
              </option>
            )
          )}
        </select>

        {/* Search button mobile */}
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          aria-label="Open search"
          className="lg:hidden p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Streak & XP Store Balance Badges */}
        <div className="hidden sm:flex items-center gap-1.5">
          <div
            title="Daily Active Learning Streak"
            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/60 text-orange-600 dark:text-orange-400 text-xs font-bold shadow-xs tabular-nums"
          >
            <Flame className="w-3.5 h-3.5 fill-orange-500" />
            <span>{user.streakDays}d</span>
          </div>
          <div
            title="Gaming & Activity Coins Balance"
            className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-600 dark:text-amber-300 text-xs font-bold shadow-xs tabular-nums"
          >
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            <span>{(user.coins ?? 0).toLocaleString()}</span>
          </div>
          <div
            title="Current XP Balance"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 text-xs font-bold shadow-xs tabular-nums"
          >
            <Zap className="w-3.5 h-3.5 fill-indigo-500" />
            <span>{user.xp.toLocaleString()} XP</span>
          </div>
        </div>

        {/* PWA Install Prompt Button (auto-hides in standalone mode) */}
        <PWAInstallButton />

        {/* Fast AI Chatbot Button */}
        <button
          type="button"
          onClick={() => setActiveView('chatbot')}
          aria-label="Open AI Tutor"
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-bold shadow-md shadow-purple-500/20 hover:opacity-95 active:scale-95 transition-all cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden md:inline">AI Tutor</span>
        </button>

        {/* Theme Switcher Toggle (Light -> Dark -> Midnight Purple -> Ocean) */}
        <button
          type="button"
          data-testid="navbar-theme-cycle"
          onClick={() => {
            const next =
              themePreference === 'light'
                ? 'dark'
                : themePreference === 'dark'
                ? 'midnight_aurora'
                : themePreference === 'midnight_aurora' || themePreference === 'aurora'
                ? 'ocean'
                : 'light';
            void saveThemePreference(next);
          }}
          title={
            themePreference === 'ocean'
              ? 'Theme: Ocean (click for Light)'
              : themePreference === 'midnight_aurora' || themePreference === 'aurora'
              ? 'Theme: Midnight Purple (click for Ocean)'
              : themePreference === 'dark'
              ? 'Theme: Dark (click for Midnight Purple)'
              : 'Theme: Light (click for Dark)'
          }
          aria-label={`Switch theme (current: ${
            themePreference === 'ocean'
              ? 'Ocean'
              : themePreference === 'midnight_aurora' || themePreference === 'aurora'
              ? 'Midnight Purple'
              : themePreference === 'dark'
              ? 'Dark'
              : 'Light'
          })`}
          className="inline-flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer text-xs font-semibold"
        >
          {themePreference === 'ocean' ? (
            <>
              <Waves className="w-4 h-4 text-sky-400" />
              <span className="hidden xl:inline text-sky-300">Ocean</span>
            </>
          ) : themePreference === 'midnight_aurora' || themePreference === 'aurora' ? (
            <>
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span className="hidden xl:inline text-purple-300">Midnight Purple</span>
            </>
          ) : themePreference === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-amber-400" />
              <span className="hidden xl:inline">Dark</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4" />
              <span className="hidden xl:inline">Light</span>
            </>
          )}
        </button>

        {/* Notifications Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            aria-label="View notifications"
            className="relative p-1.5 sm:p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span
                data-testid="navbar-unread-badge"
                className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-rose-600 text-white text-[10px] font-black leading-none ring-2 ring-white dark:ring-slate-900 tabular-nums"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 py-3 px-2 z-50 animate-fade-in">
              <div className="flex items-center justify-between px-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  Notifications ({unreadCount})
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsAsRead}
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 mt-1">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      handleNotificationClick(n);
                      setShowNotifications(false);
                    }}
                    className={`w-full text-left p-3 rounded-xl cursor-pointer transition-colors ${
                      n.read
                        ? 'opacity-70 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        : 'bg-indigo-50/50 dark:bg-indigo-950/30 hover:bg-indigo-50 dark:hover:bg-indigo-950/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{n.title}</p>
                      <span className="text-[10px] text-slate-400 shrink-0">{n.timestamp}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                      {n.message}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Avatar & Menu or Guest Preview Actions */}
        {!isAuthenticated ? (
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => openProfileHub('overview')}
              aria-label="My Profile"
              title="My Profile, XP Store & Inventory"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <User className="w-4 h-4" />
              <span className="hidden md:inline">Profile</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              aria-label="Sign In"
              className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          </div>
        ) : (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              aria-label="Open account menu"
              className="flex items-center gap-1.5 p-1 pl-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <DynamicUserAvatar
                src={avatarSrc}
                alt={user.name}
                equipped={user.equippedRewards}
                size="sm"
                showCrown={rewardStyles.hasCrown}
              />
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-2 z-50">
                <div className="p-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {user.name}
                    </p>
                    {rewardStyles.hasVipTag && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black uppercase">
                        VIP
                      </span>
                    )}
                  </div>
                  {user.username && (
                    <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                      @{user.username}
                    </p>
                  )}
                  <p className="text-xs text-slate-400 truncate">{user.email}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 uppercase">
                      {isAdmin ? 'Admin' : 'Student'}
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                      Class {studentClass} • {user.xp.toLocaleString()} XP
                    </span>
                  </div>
                </div>

                <div className="py-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      openProfileHub('overview');
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                  >
                    <User className="w-4 h-4 text-indigo-500" />
                    My Profile
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      openProfileHub('achievements');
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                  >
                    <Award className="w-4 h-4 text-amber-500" />
                    My Achievements
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      openProfileHub('store');
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4 text-purple-500" />
                    XP Store
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      openProfileHub('purchases');
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                  >
                    <Receipt className="w-4 h-4 text-emerald-500" />
                    My Purchases
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      openProfileHub('inventory');
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                  >
                    <Package className="w-4 h-4 text-cyan-500" />
                    My Inventory
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView('admin');
                        setShowProfileMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      Admin Control Panel
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('settings');
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    Settings &amp; Preferences
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsAuthModalOpen(true);
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-xl cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Switch Account / Login
                  </button>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setShowProfileMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
