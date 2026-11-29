import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface AiToolBrandLogoProps {
  logoKey?: string;
  logoUrl?: string;
  name: string;
  sizeClass?: string;
  onDarkSurface?: boolean;
}

export const AiToolBrandLogo: React.FC<AiToolBrandLogoProps> = ({
  logoKey,
  logoUrl,
  name,
  sizeClass = 'w-9 h-9',
  onDarkSurface = true,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (logoUrl && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} object-contain rounded-lg select-none`}
      />
    );
  }

  const normalizedKey = (logoKey || name).toLowerCase().replace(/[^a-z0-9]/g, '');

  // 1. ChatGPT (OpenAI geometric floral knot)
  if (normalizedKey.includes('chatgpt') || normalizedKey === 'openai') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={sizeClass}
      >
        <path d="M12 2.8a4.2 4.2 0 0 1 3.7 2.2 4.2 4.2 0 0 1 5 4.2 4.2 4.2 0 0 1-1.3 3.1 4.2 4.2 0 0 1-1.4 6.1 4.2 4.2 0 0 1-4.1.6A4.2 4.2 0 0 1 8.3 19a4.2 4.2 0 0 1-5-4.2 4.2 4.2 0 0 1 1.3-3.1A4.2 4.2 0 0 1 6 5.6a4.2 4.2 0 0 1 4.1-.6c.5-1.3 1.2-2.2 1.9-2.2Z" />
        <polygon points="12 8.2 15.3 10.1 15.3 13.9 12 15.8 8.7 13.9 8.7 10.1" />
        <path d="M12 8.2V4.5M15.3 10.1l3.2-1.8M15.3 13.9l3.2 1.8M12 15.8v3.7M8.7 13.9l-3.2 1.8M8.7 10.1L5.5 8.3" />
      </svg>
    );
  }

  // 2. Google Gemini (4-point luminous sparkle)
  if (normalizedKey.includes('gemini')) {
    return (
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={sizeClass}>
        <defs>
          <linearGradient id="nexora-gemini-grad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="48%" stopColor="#A855F7" />
            <stop offset="100%" stopColor="#F472B6" />
          </linearGradient>
        </defs>
        <path
          d="M14 2C14.7 8.4 19.6 13.3 26 14C19.6 14.7 14.7 19.6 14 26C13.3 19.6 8.4 14.7 2 14C8.4 13.3 13.3 8.4 14 2Z"
          fill="url(#nexora-gemini-grad)"
        />
      </svg>
    );
  }

  // 3. Microsoft Copilot (Interlocking multicolor curved ribbon)
  if (normalizedKey === 'copilot' || normalizedKey.includes('microsoftcopilot')) {
    return (
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={sizeClass}>
        <defs>
          <linearGradient id="cop-a" x1="3" y1="6" x2="15" y2="18" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0EA5E9" />
            <stop offset="1" stopColor="#2563EB" />
          </linearGradient>
          <linearGradient id="cop-b" x1="13" y1="4" x2="25" y2="16" gradientUnits="userSpaceOnUse">
            <stop stopColor="#22C55E" />
            <stop offset="1" stopColor="#14B8A6" />
          </linearGradient>
          <linearGradient id="cop-c" x1="4" y1="14" x2="16" y2="24" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F59E0B" />
            <stop offset="1" stopColor="#EF4444" />
          </linearGradient>
          <linearGradient id="cop-d" x1="12" y1="12" x2="25" y2="24" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8B5CF6" />
            <stop offset="1" stopColor="#EC4899" />
          </linearGradient>
        </defs>
        <path d="M5 13C5 7.5 9.2 4 14 4C11.5 7 11.2 10.2 13 13.5H7.5C6 13.5 5 13.3 5 13Z" fill="url(#cop-b)" />
        <path d="M23 15C23 20.5 18.8 24 14 24C16.5 21 16.8 17.8 15 14.5H20.5C22 14.5 23 14.7 23 15Z" fill="url(#cop-d)" />
        <path d="M14 4C19.5 4 23 8 23 13.5C20 11 17 11 14 14C11 11 10.5 7 14 4Z" fill="url(#cop-a)" />
        <path d="M14 24C8.5 24 5 20 5 14.5C8 17 11 17 14 14C17 17 17.5 21 14 24Z" fill="url(#cop-c)" />
      </svg>
    );
  }

  // 4. Claude (Anthropic radiating coral-amber starburst)
  if (normalizedKey.includes('claude')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true" className={sizeClass}>
        <path d="M12 2.5v19M2.5 12h19M5.2 5.2l13.6 13.6M18.8 5.2L5.2 18.8M8.3 3.3l7.4 17.4M20.7 8.3L3.3 15.7M15.7 3.3L8.3 20.7M3.3 8.3l17.4 7.4" />
      </svg>
    );
  }

  // 5. Perplexity AI (Symmetric layered prism)
  if (normalizedKey.includes('perplexity')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={sizeClass}>
        <path d="M12 2v20M4.5 6.5 12 11l7.5-4.5M4.5 17.5 12 13l7.5 4.5" />
        <path d="M6.5 4v5.5L12 13l5.5-3.5V4M6.5 20v-5.5L12 11l5.5 3.5V20" />
      </svg>
    );
  }

  // 6. DeepSeek (Whale fin emblem)
  if (normalizedKey.includes('deepseek')) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={sizeClass}>
        <path d="M19.8 11.2c-.8-1.4-2.1-2-3.5-2.1.5-1.5.2-3.1-.8-4.1-.4-.4-1.1-.1-1 .5.2 1.2-.2 2.4-1.1 3.2-1.8-.3-3.8.2-5.4 1.5-2 1.6-3.2 4.1-3.1 6.7.1 2 1.4 3.4 3.4 3.9 2.6.6 5.8-.1 7.9-1.9 1.6-1.4 2.7-3.4 2.9-5.5.4.1.9.1 1.3-.2.4-.4.1-1.3-.6-2ZM10.4 16.4c-.7 0-1.2-.5-1.2-1.2s.5-1.2 1.2-1.2 1.2.5 1.2 1.2-.5 1.2-1.2 1.2Z" />
      </svg>
    );
  }

  // 7. Google NotebookLM (Crisp curved acoustic/book arcs)
  if (normalizedKey.includes('notebooklm')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className={sizeClass}>
        <path d="M4 18a8 8 0 0 1 16 0" />
        <path d="M7 18a5 5 0 0 1 10 0" />
        <path d="M10 18a2 2 0 0 1 4 0" />
        <circle cx="12" cy="6" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  // 8. Canva AI (Rounded F/C geometric sparkle emblem)
  if (normalizedKey.includes('canva')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={sizeClass}>
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" />
        <path
          d="M15.2 9.4c-.6-1-1.7-1.6-3-1.6-2.3 0-4 1.9-4 4.2s1.7 4.2 4 4.2c1.4 0 2.5-.6 3.1-1.6"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d="M16.5 6.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4Z" fill="currentColor" />
      </svg>
    );
  }

  // 9. Adobe Firefly (Faceted gradient 'F' / spark prism)
  if (normalizedKey.includes('firefly')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={sizeClass}>
        <defs>
          <linearGradient id="firefly-g" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FB7185" />
            <stop offset="0.5" stopColor="#F97316" />
            <stop offset="1" stopColor="#FACC15" />
          </linearGradient>
        </defs>
        <path
          d="M6 4.5h12.5L15 9.5H10v3h6l-2.5 4H10v4.5L6 20V4.5Z"
          fill="url(#firefly-g)"
        />
      </svg>
    );
  }

  // 10. DALL·E (Chromatic spectrum palette bars)
  if (normalizedKey.includes('dalle')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={sizeClass}>
        <rect x="2.5" y="4" width="3.8" height="16" rx="1.2" fill="#38BDF8" />
        <rect x="7.3" y="4" width="3.8" height="16" rx="1.2" fill="#34D399" />
        <rect x="12.1" y="4" width="3.8" height="16" rx="1.2" fill="#FACC15" />
        <rect x="16.9" y="4" width="4.6" height="16" rx="1.2" fill="#F472B6" />
      </svg>
    );
  }

  // 11. Grok (Bold diagonal slash inside circle)
  if (normalizedKey.includes('grok')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true" className={sizeClass}>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M8.5 16.5 16 7.5" />
        <path d="M16.5 5.5 18 4" />
      </svg>
    );
  }

  // 12. Frase AI (Modular horizontal grid signal)
  if (normalizedKey.includes('frase')) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={sizeClass}>
        <rect x="3" y="5" width="7" height="3" rx="1" />
        <rect x="12" y="5" width="9" height="3" rx="1" opacity="0.65" />
        <rect x="3" y="10.5" width="12" height="3" rx="1" />
        <rect x="17" y="10.5" width="4" height="3" rx="1" opacity="0.65" />
        <rect x="3" y="16" width="6" height="3" rx="1" />
        <rect x="11" y="16" width="10" height="3" rx="1" opacity="0.8" />
      </svg>
    );
  }

  // 13. Hugging Face (Friendly symmetrical face emblem)
  if (normalizedKey.includes('huggingface')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={sizeClass}>
        <circle cx="12" cy="12" r="8.5" />
        <circle cx="9.2" cy="10" r="1" fill="currentColor" stroke="none" />
        <circle cx="14.8" cy="10" r="1" fill="currentColor" stroke="none" />
        <path d="M8.5 13.8c1 1.7 2.2 2.4 3.5 2.4s2.5-.7 3.5-2.4" />
      </svg>
    );
  }

  // 14. GitHub Copilot (Visor / code companion icon)
  if (normalizedKey.includes('github')) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={sizeClass}>
        <path d="M4 11.5C4 7.5 7.6 5 12 5s8 2.5 8 6.5v3.2c0 2.1-1.6 3.8-3.8 4.1-2.8.4-5.6.4-8.4 0C5.6 18.5 4 16.8 4 14.7v-3.2Z" />
        <rect x="7" y="10" width="4" height="4" rx="1.2" fill="currentColor" stroke="none" />
        <rect x="13" y="10" width="4" height="4" rx="1.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  // 15. Gamma AI (Faceted card wing)
  if (normalizedKey.includes('gamma')) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={sizeClass}>
        <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h11.5L15 10.5H8.5l6.5 9.5H7a2.5 2.5 0 0 1-2.5-2.5v-11Z" />
      </svg>
    );
  }

  // 16. ElevenLabs (Signature parallel voice pillars 'II')
  if (normalizedKey.includes('elevenlabs')) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={sizeClass}>
        <rect x="6.5" y="4.5" width="3.8" height="15" rx="1.3" />
        <rect x="13.7" y="4.5" width="3.8" height="15" rx="1.3" />
      </svg>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-xl flex items-center justify-center font-black ${
        onDarkSurface ? 'bg-white/15 text-white' : 'bg-slate-900/10 text-slate-900'
      }`}
    >
      <Sparkles className="w-5 h-5" />
    </div>
  );
};
