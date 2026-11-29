import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Palette } from 'lucide-react';
import { CHAT_THEMES, ChatThemeId, getChatThemeById } from '../../utils/chatThemeUtils';

interface ChatThemePickerProps {
  currentThemeId: ChatThemeId;
  onSelectTheme: (themeId: ChatThemeId) => void;
  align?: 'left' | 'right';
}

export const ChatThemePicker: React.FC<ChatThemePickerProps> = ({
  currentThemeId,
  onSelectTheme,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeTheme = getChatThemeById(currentThemeId);
  const { tokens } = activeTheme;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Change chat theme (current: ${activeTheme.name})`}
        title={`Chat Theme: ${activeTheme.name}`}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${tokens.headerButton}`}
      >
        <Palette className="w-3.5 h-3.5 shrink-0" />
        <span
          className={`w-2.5 h-2.5 rounded-full border shrink-0 ${activeTheme.swatchAccentClass} ${activeTheme.swatchRingClass}`}
        />
        <span className="hidden sm:inline">{activeTheme.name}</span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Chat workspace themes"
          className={`absolute top-full mt-2 w-64 rounded-2xl border p-2 shadow-2xl z-50 ${
            align === 'left' ? 'left-0' : 'right-0'
          } ${tokens.popoverBg} ${tokens.popoverBorder}`}
        >
          <div className="px-2.5 py-1.5 mb-1">
            <p className={`text-[11px] font-extrabold uppercase tracking-wider ${tokens.metaText}`}>
              Workspace Theme
            </p>
          </div>
          <div className="space-y-1">
            {CHAT_THEMES.map((theme) => {
              const isSelected = theme.id === activeTheme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => {
                    onSelectTheme(theme.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected ? tokens.popoverItemActive : tokens.popoverItemHover
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg border shrink-0 flex items-end justify-end p-1 shadow-xs ${theme.swatchSurfaceClass} ${theme.swatchRingClass}`}
                  >
                    <span className={`w-3 h-3 rounded-sm ${theme.swatchAccentClass}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{theme.name}</p>
                    <p className={`text-[10px] truncate ${tokens.metaText}`}>{theme.subtitle}</p>
                  </div>
                  {isSelected && <Check className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
