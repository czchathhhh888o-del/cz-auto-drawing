import React, { useId } from 'react';

interface CZLogoProps {
  size?: number;
  variant?: 'badge' | 'mark';
  className?: string;
}

export const CZLogo: React.FC<CZLogoProps> = ({
  size = 40,
  variant = 'badge',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `cz-bg-${uid}`;
  const glowId = `cz-glow-${uid}`;
  const cGradId = `cz-c-${uid}`;
  const zGradId = `cz-z-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="CZ Chat logo"
    >
      <defs>
        <linearGradient id={bgId} x1="10" y1="8" x2="112" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#050507" />
          <stop offset="55%" stopColor="#111115" />
          <stop offset="100%" stopColor="#1D170B" />
        </linearGradient>
        <radialGradient id={glowId} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(34 28) rotate(50) scale(78)">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={cGradId} x1="24" y1="26" x2="78" y2="94" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F5ECD4" />
        </linearGradient>
        <linearGradient id={zGradId} x1="50" y1="45" x2="88" y2="75" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8E294" />
          <stop offset="55%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#B8860B" />
        </linearGradient>
      </defs>

      {variant === 'badge' && (
        <>
          <rect x="4" y="4" width="112" height="112" rx="30" fill={`url(#${bgId})`} />
          <rect x="4" y="4" width="112" height="112" rx="30" fill={`url(#${glowId})`} />
          <rect
            x="5"
            y="5"
            width="110"
            height="110"
            rx="29"
            stroke="#D4AF37"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
        </>
      )}

      {/* Integrated Speech-Tail Pointer on bottom-left */}
      <path
        d="M32 82L22 97L41 90"
        fill={variant === 'badge' ? '#D4AF37' : '#B8860B'}
        fillOpacity={variant === 'badge' ? '0.94' : '0.92'}
        stroke={variant === 'badge' ? '#D4AF37' : '#B8860B'}
        strokeOpacity={variant === 'badge' ? '0.94' : '0.92'}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Precision Geometric C Arc */}
      <path
        d="M78.5 34.5C72.8 29.4 65.4 26.5 57.2 26.5C39.2 26.5 24.6 41.5 24.6 60C24.6 78.5 39.2 93.5 57.2 93.5C65.4 93.5 72.8 90.6 78.5 85.5"
        stroke={variant === 'badge' ? `url(#${cGradId})` : 'currentColor'}
        strokeWidth="10.5"
        strokeLinecap="round"
      />

      {/* Crisp Centered Z Signal Bridge */}
      <path
        d="M54 47.5H83L53.5 72.5H84.5"
        stroke={variant === 'badge' ? `url(#${zGradId})` : '#D4AF37'}
        strokeWidth="8.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Live Signal Beacon Node */}
      <circle
        cx="91"
        cy="34"
        r="5.2"
        fill={variant === 'badge' ? '#F3D578' : '#D4AF37'}
      />
    </svg>
  );
};
