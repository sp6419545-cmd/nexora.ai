import React from 'react';
import {
  LayoutDashboard,
  GraduationCap,
  Award,
  Bot,
  Sparkles,
  HelpCircle,
  FileCheck2,
  Atom,
  Binary,
  MessageCircle,
  Video,
  CalendarDays,
  LineChart,
  ShieldAlert,
  ChevronRight,
  Flame,
  Crown,
  Settings,
  LogOut,
  Trophy,
  FolderOpen,
  Cpu,
  User,
  Dna,
  Image as ImageIcon,
  Code2,
  Presentation,
} from 'lucide-react';
import { useApp, MainView } from '../../context/AppContext';
import {
  getVisibleTracksForUser,
  isJeeTrack,
  normalizeStudentSchoolClass,
} from '../../utils/classPortalUtils';

interface SidebarProps {
  collapsed: boolean;
  onCloseMobile?: () => void;
}

interface SidebarNavItem {
  id: string;
  label: string;
  targetView: MainView;
  targetClass?: string;
  icon: React.ElementType;
  badge?: string;
  highlight?: boolean;
}

interface NavSection {
  title: string;
  items: SidebarNavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, onCloseMobile }) => {
  const {
    activeView,
    setActiveView,
    activeClass,
    setActiveClass,
    user,
    isAuthenticated,
    isAdmin,
    logout,
    unreadChatCount,
    pendingChessInvites,
  } = useApp();

  const studentClass = normalizeStudentSchoolClass(user.grade, '8');
  const visibleTracks = getVisibleTracksForUser({ isAdmin, userGrade: studentClass });

  const curriculumTrackItems: SidebarNavItem[] = [
    { id: 'dashboard', targetView: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ...visibleTracks.map((track): SidebarNavItem => {
      if (track === 'jee') {
        return {
          id: 'naxora_jee',
          targetView: 'jee',
          targetClass: 'jee_prep',
          label: 'NAXORA JEE',
          icon: Award,
          badge: 'All-in-One',
        };
      }
      return {
        id: `class_${track}`,
        targetView: 'classes',
        targetClass: track,
        label: `Class ${track}`,
        icon: GraduationCap,
        badge: 'ICSE',
      };
    }),
  ];

  const navSections: NavSection[] = [
    {
      title: 'CURRICULUM & TRACKS',
      items: curriculumTrackItems,
    },
    {
      title: 'STUDY & RESOURCES',
      items: [
        { id: 'study_materials', targetView: 'library', label: 'Study Materials', icon: FolderOpen },
        { id: 'quizzes', targetView: 'quiz', label: 'Quizzes', icon: HelpCircle, badge: 'Custom' },
        { id: 'tasks', targetView: 'planner', label: 'Tasks', icon: CalendarDays },
        { id: 'leaderboard', targetView: 'leaderboard', label: 'Leaderboard', icon: Trophy },
      ],
    },
    {
      title: 'AI, ARENA & TOOLS',
      items: [
        { id: 'chatbot', targetView: 'chatbot', label: 'NEXORA AI Tutor', icon: Bot, highlight: true },
        { id: 'aitools', targetView: 'aitools', label: 'AI Tools Hub', icon: Cpu, badge: 'Hub' },
        {
          id: 'chatting',
          targetView: 'chatting',
          label: 'Messages',
          icon: MessageCircle,
          badge: unreadChatCount > 0 ? `${unreadChatCount} New` : undefined,
        },
        {
          id: 'chess',
          targetView: 'chess',
          label: 'Gaming Zone',
          icon: Crown,
          badge: pendingChessInvites.length > 0 ? `${pendingChessInvites.length} Invite` : 'Play',
        },
        { id: 'workspace', targetView: 'workspace', label: 'AI Study Workspace', icon: Sparkles },
        { id: 'coding', targetView: 'coding', label: 'Coding Studio', icon: Code2, badge: 'IDE' },
        { id: 'testseries', targetView: 'testseries', label: 'NTA Test Series', icon: FileCheck2 },
        { id: 'studio', targetView: 'studio', label: 'NAXORA AI STUDIO', icon: Video, badge: 'New' },
        { id: 'imagestudio', targetView: 'imagestudio', label: 'AI Image Studio', icon: ImageIcon, badge: 'Pro' },
        { id: 'googleslides', targetView: 'googleslides', label: 'Google Slides', icon: Presentation, badge: 'Slides' },
        { id: 'biolab', targetView: 'biolab', label: 'BIO LAB', icon: Dna, badge: 'Lab' },
        { id: 'labs', targetView: 'labs', label: 'Physics & Chem Lab', icon: Atom },
        { id: 'mathlab', targetView: 'mathlab', label: 'Mathematics Lab', icon: Binary },
        { id: 'analytics', targetView: 'analytics', label: 'Smart Analytics', icon: LineChart },
      ],
    },
    {
      title: 'ACCOUNT',
      items: [
        { id: 'profile', targetView: 'profile', label: 'My Profile & Inventory', icon: User },
        { id: 'settings', targetView: 'settings', label: 'Settings', icon: Settings },
      ],
    },
    ...(isAdmin
      ? [
          {
            title: 'ADMINISTRATION',
            items: [
              {
                id: 'admin',
                targetView: 'admin' as MainView,
                label: 'Admin Dashboard',
                icon: ShieldAlert,
                badge: 'Owner',
              },
            ],
          },
        ]
      : []),
  ];

  const isItemActive = (item: SidebarNavItem): boolean => {
    if (item.id === 'naxora_jee') {
      return activeView === 'jee' || (activeView === 'classes' && isJeeTrack(activeClass));
    }
    if (item.targetClass) {
      return activeView === item.targetView && activeClass === item.targetClass;
    }
    return activeView === item.targetView;
  };

  return (
    <aside
      aria-label="Primary sidebar navigation"
      className={`fixed md:relative top-16 md:top-auto bottom-0 left-0 z-40 flex flex-col h-[calc(100vh-4rem)] md:h-full border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 transition-transform md:transition-all duration-200 ease-in-out shrink-0 select-none shadow-2xl md:shadow-none pb-16 ${
        collapsed ? '-translate-x-full w-64 pointer-events-none md:pointer-events-auto md:translate-x-0 md:w-20' : 'translate-x-0 w-64'
      }`}
    >
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navSections.map((section, sIdx) => (
          <div key={sIdx}>
            {!collapsed && (
              <h3 className="px-3 mb-2 text-[10px] font-black tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                {section.title}
              </h3>
            )}
            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isItemActive(item);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.targetClass) {
                        setActiveClass(item.targetClass);
                      }
                      setActiveView(item.targetView);
                      onCloseMobile?.();
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group relative cursor-pointer ${
                      active
                        ? item.highlight
                          ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-500/25'
                          : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : item.highlight
                        ? 'text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/30'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div
                      className={`shrink-0 transition-transform ${
                        active ? 'scale-110' : 'group-hover:scale-105'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    {!collapsed && (
                      <div className="flex items-center justify-between flex-1 truncate">
                        <span className="truncate">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`ml-1.5 px-1.5 py-0.5 text-[9px] font-bold rounded-md uppercase tracking-wider shrink-0 ${
                              active
                                ? item.highlight
                                  ? 'bg-white/25 text-white'
                                  : 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white'
                                : item.badge.includes('New') || item.badge.includes('Invite')
                                ? 'bg-emerald-500 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                    )}

                    {active && (
                      <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-600 dark:bg-indigo-400 rounded-l" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer Info & Sign Out Box */}
      {!collapsed ? (
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 m-2 rounded-xl space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center font-bold text-xs shrink-0">
                <Flame className="w-4 h-4 fill-orange-500" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                  Target: {user.targetExam}
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  ICSE • {user.xp} XP
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveView('analytics');
                onCloseMobile?.();
              }}
              aria-label="Open analytics"
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onCloseMobile?.();
              logout();
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/80 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>{isAuthenticated ? 'Sign Out' : 'Exit Preview'}</span>
          </button>
        </div>
      ) : (
        <div className="p-2 border-t border-slate-200 dark:border-slate-800 flex justify-center">
          <button
            type="button"
            onClick={logout}
            aria-label={isAuthenticated ? 'Sign Out' : 'Exit Preview'}
            title={isAuthenticated ? 'Sign Out' : 'Exit Preview'}
            className="p-2.5 rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}
    </aside>
  );
};
