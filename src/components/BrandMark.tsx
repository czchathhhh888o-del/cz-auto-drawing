import React from 'react';

interface BrandMarkProps {
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="cz-brand-bg" x1="10" y1="8" x2="112" y2="114" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#090D16" />
        <stop offset="55%" stopColor="#111827" />
        <stop offset="100%" stopColor="#1E293B" />
      </linearGradient>
      <linearGradient id="cz-brand-gold" x1="48" y1="36" x2="92" y2="82" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="55%" stopColor="#D4AF37" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="112" height="112" rx="28" fill="url(#cz-brand-bg)" />
    <rect x="5" y="5" width="110" height="110" rx="27" stroke="#D4AF37" strokeOpacity="0.45" strokeWidth="2" />
    <path
      d="M32 82L22 97L41 90"
      fill="#D4AF37"
      stroke="#D4AF37"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M78.5 34.5C72.8 29.4 65.4 26.5 57.2 26.5C39.2 26.5 24.6 41.5 24.6 60C24.6 78.5 39.2 93.5 57.2 93.5C65.4 93.5 72.8 90.6 78.5 85.5"
      stroke="#F8FAFC"
      strokeWidth="10"
      strokeLinecap="round"
    />
    <path
      d="M54 47.5H83L53.5 72.5H84.5"
      stroke="url(#cz-brand-gold)"
      strokeWidth="8.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="91" cy="34" r="5" fill="#FDE68A" />
  </svg>
);
