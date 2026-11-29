import React from 'react';

interface NexoraLogoIconProps {
  className?: string;
}

/**
 * Custom geometric NEXORA AI brand emblem:
 * Rounded hexagonal prism housing an interlocking precision 'N' wave and orbital apex node.
 */
export const NexoraLogoIcon: React.FC<NexoraLogoIconProps> = ({ className = 'w-9 h-9' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nexoraBadgeBg" x1="8" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="52%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id="nexoraStrokeGlow" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#nexoraBadgeBg)" />
      <rect
        x="5.5"
        y="5.5"
        width="53"
        height="53"
        rx="14.5"
        stroke="white"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />
      {/* Subtle orbital ring */}
      <ellipse
        cx="32"
        cy="32"
        rx="21"
        ry="10.5"
        transform="rotate(-24 32 32)"
        stroke="#38BDF8"
        strokeOpacity="0.48"
        strokeWidth="1.75"
      />
      {/* Bold geometric 'N' neural monogram */}
      <path
        d="M20 44V20L44 44V20"
        stroke="url(#nexoraStrokeGlow)"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Quantum Apex Nodes */}
      <circle cx="20" cy="20" r="3" fill="#FFFFFF" />
      <circle cx="44" cy="44" r="3" fill="#7DD3FC" />
      <circle cx="47.5" cy="17.5" r="3.4" fill="#FBBF24" />
    </svg>
  );
};
