'use client';

import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  tagline?: string;
  inverted?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showTagline = false,
  tagline = 'Smart Campaign. Organized Field Work.',
  inverted = false,
}) => {
  const iconDim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const titleSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <svg
        className={`${iconDim} shrink-0`}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="qatra-drop-grad" x1="16" y1="8" x2="48" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="55%" stopColor="#1D70F1" />
            <stop offset="100%" stopColor="#0E4EB5" />
          </linearGradient>
        </defs>
        {/* Main Water Drop */}
        <path
          d="M31 6C31 6 13 24.5 13 37.5C13 47.4411 21.0589 55.5 31 55.5C40.9411 55.5 49 47.4411 49 37.5C49 24.5 31 6 31 6Z"
          fill="url(#qatra-drop-grad)"
        />
        <path
          d="M31 11.5C31 11.5 18 26.5 18 37C18 44.1797 23.8203 50 31 50C38.1797 50 44 44.1797 44 37C44 26.5 31 11.5 31 11.5Z"
          fill="#60A5FA"
          fillOpacity="0.25"
        />
        {/* Family & Child Silhouette */}
        <circle cx="29.5" cy="27" r="3" fill="#FFFFFF" />
        <path
          d="M24.2 38.5C24.2 34.9101 26.5729 32 29.5 32C32.4271 32 34.8 34.9101 34.8 38.5V43.5H24.2V38.5Z"
          fill="#FFFFFF"
        />
        <circle cx="21.5" cy="33" r="2.2" fill="#E0F2FE" />
        <path
          d="M18 41.2C18 38.7699 19.567 36.8 21.5 36.8C23.433 36.8 25 38.7699 25 41.2V43.5H18V41.2Z"
          fill="#E0F2FE"
        />
        <circle cx="37.5" cy="33.5" r="2.1" fill="#E0F2FE" />
        <path
          d="M34.2 41.4C34.2 39.0804 35.6775 37.2 37.5 37.2C39.3225 37.2 40.8 39.0804 40.8 41.4V43.5H34.2V41.4Z"
          fill="#E0F2FE"
        />
        {/* Medical Cross Shield Accent */}
        <path
          d="M47 36L56 39.2V45.8C56 50.8 52.1 54.9 47 56.5C41.9 54.9 38 50.8 38 45.8V39.2L47 36Z"
          fill={inverted ? '#082B59' : '#FFFFFF'}
          stroke="#10B981"
          strokeWidth="2"
        />
        <path
          d="M47 41.5V50.5M42.5 46H51.5"
          stroke={inverted ? '#34D399' : '#0E4EB5'}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
      <div className="min-w-0">
        <div
          className={`font-display font-bold tracking-tight whitespace-nowrap leading-none ${titleSize} ${
            inverted ? 'text-white' : 'text-[#082B59] dark:text-white'
          }`}
        >
          QatraTrack <span className={inverted ? 'text-sky-300' : 'text-[#1D70F1] dark:text-sky-400'}>AI</span>
        </div>
        {showTagline && (
          <p
            className={`mt-1 text-xs truncate ${
              inverted ? 'text-blue-100/80' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tagline}
          </p>
        )}
      </div>
    </div>
  );
};
