import React, { useId } from 'react';
import { Crown } from 'lucide-react';
import type { EquippedRewards } from '../../types';
import { resolveAvatarVisualProfile } from '../../utils/xpStoreUtils';
import { DEFAULT_NEXORA_AVATAR } from '../../utils/authUtils';

export type DynamicAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_PX: Record<DynamicAvatarSize, number> = {
  xs: 28,
  sm: 36,
  md: 44,
  lg: 64,
  xl: 84,
};

interface DynamicUserAvatarProps {
  src?: string;
  alt: string;
  avatarKey?: string | null;
  equipped?: EquippedRewards;
  size?: DynamicAvatarSize;
  showCrown?: boolean;
  isOnline?: boolean;
  className?: string;
}

export const DynamicUserAvatar: React.FC<DynamicUserAvatarProps> = ({
  src,
  alt,
  avatarKey,
  equipped,
  size = 'md',
  showCrown = false,
  isOnline,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const profile = resolveAvatarVisualProfile(avatarKey ?? equipped);
  const dim = SIZE_PX[size] || 44;
  const safeSrc = (src || equipped?.avatarImageUrl || '').trim() || DEFAULT_NEXORA_AVATAR;

  const isCircle = profile.shapeName === 'circle';
  const showDetailLines = dim >= 34;

  return (
    <div
      data-avatar-shape={profile.shapeName}
      data-avatar-key={profile.key}
      title={profile.label}
      style={{ width: dim, height: dim }}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {/* Legendary animated aura ring */}
      {profile.shapeName === 'legendary_prism' && (
        <span
          aria-hidden="true"
          className="absolute -inset-1 rounded-2xl bg-gradient-to-tr from-amber-400 via-rose-500 to-indigo-500 opacity-65 blur-[4px] animate-pulse pointer-events-none"
        />
      )}

      {/* Cyber Tech subtle glow */}
      {profile.shapeName === 'cyber_chamfer' && (
        <span
          aria-hidden="true"
          className="absolute -inset-0.5 bg-gradient-to-tr from-cyan-400/40 via-sky-500/20 to-fuchsia-500/40 blur-[3px] pointer-events-none"
          style={{ clipPath: profile.clipPath }}
        />
      )}

      {/* Outer shaped housing */}
      <div
        className="w-full h-full relative flex items-center justify-center overflow-hidden shadow-sm transition-transform duration-200"
        style={{
          clipPath: profile.clipPath,
          background: profile.surfaceBg,
          padding: dim >= 64 ? 3 : 2,
        }}
      >
        <div
          className="w-full h-full overflow-hidden bg-slate-900 relative"
          style={{ clipPath: profile.clipPath }}
        >
          <img
            src={safeSrc}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (e.currentTarget.src !== DEFAULT_NEXORA_AVATAR) {
                e.currentTarget.src = DEFAULT_NEXORA_AVATAR;
              }
            }}
            className="w-full h-full object-cover"
          />

          {/* Subtle structural inner tint per theme */}
          {profile.shapeName === 'cyber_chamfer' && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none border border-cyan-300/40 bg-gradient-to-b from-cyan-400/10 via-transparent to-fuchsia-500/15"
              style={{ clipPath: profile.clipPath }}
            />
          )}
          {profile.shapeName === 'legendary_prism' && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-amber-400/15 via-transparent to-rose-400/20"
            />
          )}
        </div>
      </div>

      {/* Structural SVG Frame Geometry & Detailing per Avatar Tier */}
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
      >
        <defs>
          <linearGradient id={`grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={profile.accentHex} />
            <stop offset="100%" stopColor={profile.secondaryHex} />
          </linearGradient>
        </defs>

        {isCircle && (
          <circle
            cx="50"
            cy="50"
            r="48"
            fill="none"
            stroke={`url(#grad-${uid})`}
            strokeWidth={dim >= 60 ? 3 : 4}
            strokeOpacity="0.7"
          />
        )}

        {profile.shapeName === 'octagon' && (
          <>
            <polygon
              points="24,4 76,4 96,24 96,76 76,96 24,96 4,76 4,24"
              fill="none"
              stroke={`url(#grad-${uid})`}
              strokeWidth="4"
            />
            {showDetailLines && (
              <polygon
                points="28,9 72,9 91,28 91,72 72,91 28,91 9,72 9,28"
                fill="none"
                stroke="#fde68a"
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
            )}
          </>
        )}

        {profile.shapeName === 'controller_hud' && (
          <>
            {/* Gaming controller bumper silhouette */}
            <polygon
              points="14,6 36,6 43,14 57,14 64,6 86,6 96,24 96,76 82,94 64,94 56,86 44,86 36,94 18,94 4,76 4,24"
              fill="none"
              stroke={`url(#grad-${uid})`}
              strokeWidth="4.2"
              strokeLinejoin="round"
            />
            {showDetailLines && (
              <>
                <line x1="18" y1="6" x2="34" y2="6" stroke="#34d399" strokeWidth="4" strokeLinecap="round" />
                <line x1="66" y1="6" x2="82" y2="6" stroke="#a78bfa" strokeWidth="4" strokeLinecap="round" />
                <circle cx="88" cy="46" r="2.6" fill="#10b981" />
                <circle cx="88" cy="55" r="2.6" fill="#f43f5e" />
                <path d="M9 48 H15 M12 45 V51" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" />
              </>
            )}
          </>
        )}

        {profile.shapeName === 'hex_terminal' && (
          <>
            <polygon
              points="50,2 94,25 94,75 50,98 6,75 6,25"
              fill="none"
              stroke={`url(#grad-${uid})`}
              strokeWidth="4.2"
              strokeLinejoin="round"
            />
            {showDetailLines && (
              <>
                <rect x="33" y="-3" width="34" height="13" rx="4" fill="#0f172a" stroke="#06b6d4" strokeWidth="1.6" />
                <text
                  x="50"
                  y="6"
                  textAnchor="middle"
                  fill="#22d3ee"
                  fontSize="8.5"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  &lt;/&gt;
                </text>
                <circle cx="6" cy="50" r="2.8" fill="#06b6d4" />
                <circle cx="94" cy="50" r="2.8" fill="#3b82f6" />
              </>
            )}
          </>
        )}

        {profile.shapeName === 'cyber_chamfer' && (
          <>
            <polygon
              points="18,2 82,2 98,22 98,66 80,96 20,96 2,66 2,22"
              fill="none"
              stroke={`url(#grad-${uid})`}
              strokeWidth="4.2"
            />
            {showDetailLines && (
              <>
                {/* Circuit traces & corner nodes */}
                <polyline points="2,28 11,18 22,18" fill="none" stroke="#22d3ee" strokeWidth="1.8" />
                <polyline points="98,70 89,80 78,80" fill="none" stroke="#e879f9" strokeWidth="1.8" />
                <circle cx="22" cy="18" r="2.5" fill="#22d3ee" />
                <circle cx="78" cy="80" r="2.5" fill="#e879f9" />
                <line x1="36" y1="2" x2="64" y2="2" stroke="#67e8f9" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="32" y1="96" x2="68" y2="96" stroke="#e879f9" strokeWidth="3" strokeLinecap="round" />
              </>
            )}
          </>
        )}

        {profile.shapeName === 'legendary_prism' && (
          <>
            <polygon
              points="50,1 67,12 88,12 95,32 99,50 91,71 79,90 50,99 21,90 9,71 1,50 5,32 12,12 33,12"
              fill="none"
              stroke={`url(#grad-${uid})`}
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            {showDetailLines && (
              <>
                <polygon points="50,6 65,16 84,16 90,34 94,50 86,69 75,86 50,94 25,86 14,69 6,50 10,34 16,16 35,16" fill="none" stroke="#fef08a" strokeOpacity="0.6" strokeWidth="1.3" />
                <circle cx="50" cy="1" r="3.4" fill="#fde047" />
                <circle cx="99" cy="50" r="2.8" fill="#fb7185" />
                <circle cx="1" cy="50" r="2.8" fill="#fb7185" />
              </>
            )}
          </>
        )}

        {profile.shapeName === 'orbital_crest' && (
          <>
            <polygon
              points="28,3 72,3 97,28 97,72 72,97 28,97 3,72 3,28"
              fill="none"
              stroke={`url(#grad-${uid})`}
              strokeWidth="4"
            />
            {showDetailLines && (
              <ellipse
                cx="50"
                cy="50"
                rx="53"
                ry="18"
                transform="rotate(-24 50 50)"
                fill="none"
                stroke="#38bdf8"
                strokeOpacity="0.55"
                strokeWidth="1.6"
              />
            )}
          </>
        )}
      </svg>

      {/* Top Crown Ornament for Legendary / Crown Equipped */}
      {(showCrown || profile.shapeName === 'legendary_prism') && dim >= 34 && (
        <span
          aria-hidden="true"
          className="absolute -top-2 -right-1.5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-md border border-slate-900"
          style={{
            width: Math.max(16, Math.round(dim * 0.34)),
            height: Math.max(16, Math.round(dim * 0.34)),
          }}
        >
          <Crown
            style={{
              width: Math.max(10, Math.round(dim * 0.2)),
              height: Math.max(10, Math.round(dim * 0.2)),
            }}
          />
        </span>
      )}

      {/* Optional Online Status Dot */}
      {typeof isOnline === 'boolean' && (
        <span
          aria-label={isOnline ? 'Online' : 'Offline'}
          className={`absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-white dark:border-slate-900 ${
            isOnline ? 'bg-emerald-500' : 'bg-slate-400'
          }`}
          style={{
            width: Math.max(10, Math.round(dim * 0.26)),
            height: Math.max(10, Math.round(dim * 0.26)),
          }}
        />
      )}
    </div>
  );
};
