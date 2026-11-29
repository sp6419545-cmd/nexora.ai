import React from 'react';

interface FounderFooterProps {
  variant?: 'default' | 'auth';
}

export const FounderFooter: React.FC<FounderFooterProps> = ({ variant = 'default' }) => {
  if (variant === 'auth') {
    return (
      <footer className="w-full px-6 py-6 border-t border-indigo-900/40 bg-[#080e21]/70 text-center">
        <div className="max-w-4xl mx-auto space-y-1">
          <p className="text-sm sm:text-base font-black tracking-widest uppercase text-white">
            SHISHIR PATEL
          </p>
          <p className="text-xs font-medium text-indigo-200/80">
            Founder and Developer
          </p>
          <p className="text-[11px] text-slate-500 pt-1">
            © 2026 NEXORA AI. Protected by Firebase Authentication & Cloud Firestore.
          </p>
        </div>
      </footer>
    );
  }

  return (
    <footer className="w-full mt-8 pt-6 pb-8 border-t border-slate-200/80 dark:border-slate-800/80 text-center select-none">
      <div className="space-y-0.5">
        <p className="text-sm sm:text-base font-black tracking-widest uppercase text-slate-900 dark:text-white">
          SHISHIR PATEL
        </p>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Founder and Developer
        </p>
      </div>
    </footer>
  );
};
