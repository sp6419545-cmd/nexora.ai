import React from 'react';
import { Home, BookOpen, FolderOpen, Bot, HelpCircle, User } from 'lucide-react';
import { useApp, MainView } from '../../context/AppContext';

export const BottomTaskbar: React.FC = () => {
  const { activeView, setActiveView, activeClass } = useApp();

  const studyTargetView: MainView =
    activeClass === 'jee_foundation' || activeClass === 'jee_prep' ? 'jee' : 'classes';

  const items: Array<{
    id: string;
    label: string;
    targetView: MainView;
    isActive: boolean;
    icon: React.ElementType;
  }> = [
    {
      id: 'home',
      label: 'Home',
      targetView: 'dashboard',
      isActive: activeView === 'dashboard',
      icon: Home,
    },
    {
      id: 'study',
      label: 'Subjects',
      targetView: studyTargetView,
      isActive: activeView === 'classes' || activeView === 'jee',
      icon: BookOpen,
    },
    {
      id: 'materials',
      label: 'Materials',
      targetView: 'library',
      isActive: activeView === 'library' || activeView === 'notes' || activeView === 'gallery',
      icon: FolderOpen,
    },
    {
      id: 'chatbot',
      label: 'NEXORA AI',
      targetView: 'chatbot',
      isActive: activeView === 'chatbot' || activeView === 'workspace',
      icon: Bot,
    },
    {
      id: 'quiz',
      label: 'Quiz',
      targetView: 'quiz',
      isActive: activeView === 'quiz' || activeView === 'testseries',
      icon: HelpCircle,
    },
    {
      id: 'profile',
      label: 'Profile',
      targetView: 'profile',
      isActive:
        activeView === 'profile' ||
        activeView === 'xpstore' ||
        activeView === 'settings' ||
        activeView === 'analytics',
      icon: User,
    },
  ];

  return (
    <nav
      aria-label="Bottom taskbar"
      className="fixed bottom-0 inset-x-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] px-2 sm:px-6"
    >
      <div className="max-w-3xl mx-auto h-full grid grid-cols-6 items-center gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.targetView)}
              aria-current={item.isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center h-12 rounded-xl transition-colors cursor-pointer select-none px-0.5 ${
                item.isActive
                  ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/90 dark:bg-indigo-950/60'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />
              <span className="mt-1 text-[9.5px] sm:text-[11px] font-bold leading-none whitespace-nowrap tracking-tight">
                {item.label}
              </span>
              {item.isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
