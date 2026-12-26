import React from 'react';

interface LogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({
  variant = 'dark',
  compact = false,
  size = 'md',
  className = '',
}) => {
  const markSize = size === 'sm' ? 28 : size === 'lg' ? 42 : 34;
  const textClass =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-[19px]';
  const wordmarkColor = variant === 'light' ? 'text-white' : 'text-laut';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={markSize}
        height={markSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="64"
          height="64"
          rx="16"
          fill={variant === 'light' ? 'rgba(255,255,255,0.12)' : '#0B4F4A'}
        />
        <circle
          cx="32"
          cy="30"
          r="18"
          stroke="#FFFFFF"
          strokeOpacity="0.24"
          strokeWidth="2.5"
          strokeDasharray="4 4"
        />
        <path
          d="M32 13C23.72 13 17 19.72 17 28C17 38.75 32 51 32 51C32 51 47 38.75 47 28C47 19.72 40.28 13 32 13Z"
          fill="#FF7A45"
        />
        <circle cx="32" cy="28" r="7.5" fill="#FFFFFF" />
        <path
          d="M28.5 28.2L31 30.7L36 25.4"
          stroke="#083B37"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="44" cy="17" r="3.6" fill="#FFC247" />
      </svg>
      {!compact && (
        <span
          className={`font-extrabold tracking-tight leading-none whitespace-nowrap ${textClass} ${wordmarkColor}`}
        >
          Sapa<span className={variant === 'light' ? 'text-mentari' : 'text-sapa-gelap'}>Hadir</span>
        </span>
      )}
    </div>
  );
};
