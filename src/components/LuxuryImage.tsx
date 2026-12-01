import {useEffect, useState} from 'react';

interface LuxuryImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  tone?: 'dark' | 'light';
  loading?: 'eager' | 'lazy';
}

export function LuxuryImage({
  src,
  alt,
  className = '',
  fallbackTitle = 'IA Fragrance',
  tone = 'dark',
  loading = 'eager',
}: LuxuryImageProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center p-8 text-center select-none ${
          tone === 'dark'
            ? 'bg-gradient-to-br from-[#3E1D27] via-[#2D141C] to-[#4F2633] text-[#FFF8F6]'
            : 'bg-gradient-to-br from-[#FDF0F3] via-[#FFF8F6] to-[#F7DFE6] text-[#3B1B24]'
        } ${className}`}
      >
        <svg
          width="36"
          height="48"
          viewBox="0 0 36 48"
          fill="none"
          aria-hidden="true"
          className={`mb-3 ${tone === 'dark' ? 'text-[#E8B4BC]' : 'text-[#B5536B]'}`}
        >
          <rect x="11" y="2" width="14" height="8" rx="2" stroke="currentColor" strokeWidth="1.2" />
          <path d="M14 10V14H22V10" stroke="currentColor" strokeWidth="1.2" />
          <rect x="5" y="14" width="26" height="32" rx="4" stroke="currentColor" strokeWidth="1.2" />
          <line x1="11" y1="24" x2="25" y2="24" stroke="currentColor" strokeWidth="0.9" opacity="0.7" />
        </svg>
        <span className="font-serif text-lg tracking-wide">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
