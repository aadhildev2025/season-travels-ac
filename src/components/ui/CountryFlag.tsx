import React from 'react';
import { resolveCountry } from '@/lib/countries';

interface CountryFlagProps {
  country?: string;
  code?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function CountryFlag({ country = '', code = '', className = '', size = 'md' }: CountryFlagProps) {
  const resolved = resolveCountry(code || country);
  const norm = (resolved?.code || code || country).trim().toUpperCase();

  const sizeClasses = {
    sm: 'w-4 h-3',
    md: 'w-5 h-3.5',
    lg: 'w-6 h-4',
  }[size];

  // Sweden
  if (norm === 'SE' || norm.includes('SWEDEN') || norm === 'SEK') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#005293" />
          <rect width="2" height="10" x="5" fill="#FECC00" />
          <rect width="16" height="2" y="4" fill="#FECC00" />
        </svg>
      </span>
    );
  }

  // Denmark
  if (norm === 'DK' || norm.includes('DENMARK') || norm === 'DKK') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#C8102E" />
          <rect width="2" height="10" x="4.5" fill="#FFFFFF" />
          <rect width="16" height="2" y="4" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  // Italy
  if (norm === 'IT' || norm.includes('ITALY')) {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="5.33" height="10" x="0" fill="#008C45" />
          <rect width="5.34" height="10" x="5.33" fill="#F4F5F0" />
          <rect width="5.33" height="10" x="10.67" fill="#CD212A" />
        </svg>
      </span>
    );
  }

  // Sri Lanka
  if (norm === 'LK' || norm.includes('SRI LANKA') || norm === 'LKR') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          {/* Gold outer border */}
          <rect width="16" height="10" fill="#FFBE29" />
          {/* Inner stripes */}
          <rect width="1.8" height="8" x="1" y="1" fill="#005F41" />
          <rect width="1.8" height="8" x="3.2" y="1" fill="#EB7711" />
          {/* Main maroon box with lion representation */}
          <rect width="9" height="8" x="5.5" y="1" fill="#8D1B3D" />
          {/* Simplified stylized lion & sword in gold */}
          <circle cx="9.5" cy="4.5" r="1.8" fill="#FFBE29" />
          <rect width="4.5" height="1.2" x="8" y="6" rx="0.4" fill="#FFBE29" />
          <rect width="1" height="4" x="12.5" y="3" fill="#FFBE29" />
        </svg>
      </span>
    );
  }

  // European Union (Euro)
  if (norm === 'EU' || norm === 'EUR' || norm.includes('EURO')) {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#003399" />
          {/* 12 Gold Stars ring representation */}
          <circle cx="8" cy="2" r="0.6" fill="#FFCC00" />
          <circle cx="8" cy="8" r="0.6" fill="#FFCC00" />
          <circle cx="5" cy="5" r="0.6" fill="#FFCC00" />
          <circle cx="11" cy="5" r="0.6" fill="#FFCC00" />
          <circle cx="5.8" cy="3" r="0.55" fill="#FFCC00" />
          <circle cx="10.2" cy="3" r="0.55" fill="#FFCC00" />
          <circle cx="5.8" cy="7" r="0.55" fill="#FFCC00" />
          <circle cx="10.2" cy="7" r="0.55" fill="#FFCC00" />
        </svg>
      </span>
    );
  }

  // United States
  if (norm === 'US' || norm === 'USA' || norm === 'USD' || norm.includes('UNITED STATES')) {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          {/* Red & white stripes */}
          <rect width="16" height="10" fill="#B22234" />
          <rect width="16" height="1.54" y="1.54" fill="#FFFFFF" />
          <rect width="16" height="1.54" y="4.62" fill="#FFFFFF" />
          <rect width="16" height="1.54" y="7.7" fill="#FFFFFF" />
          {/* Blue canton */}
          <rect width="6.5" height="5.4" fill="#3C3B6E" />
          <circle cx="2" cy="1.8" r="0.4" fill="#FFFFFF" />
          <circle cx="4.5" cy="1.8" r="0.4" fill="#FFFFFF" />
          <circle cx="3.25" cy="2.7" r="0.4" fill="#FFFFFF" />
          <circle cx="2" cy="3.6" r="0.4" fill="#FFFFFF" />
          <circle cx="4.5" cy="3.6" r="0.4" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  // Qatar
  if (norm === 'QA' || norm.includes('QATAR') || norm === 'QAR') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#8A1538" />
          <polygon points="0,0 5,0 4.2,1.1 5,2.2 4.2,3.3 5,4.4 4.2,5.5 5,6.6 4.2,7.7 5,8.8 4.2,10 0,10" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  // United Arab Emirates
  if (norm === 'AE' || norm.includes('EMIRATES') || norm.includes('UAE') || norm === 'AED') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="3.33" y="0" fill="#00732F" />
          <rect width="16" height="3.34" y="3.33" fill="#FFFFFF" />
          <rect width="16" height="3.33" y="6.67" fill="#000000" />
          <rect width="4.5" height="10" x="0" fill="#FF0000" />
        </svg>
      </span>
    );
  }

  // Turkey
  if (norm === 'TR' || norm.includes('TURKEY') || norm.includes('TURKISH') || norm === 'TRY') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#E30A17" />
          <circle cx="7" cy="5" r="2.5" fill="#FFFFFF" />
          <circle cx="7.7" cy="5" r="2" fill="#E30A17" />
          <polygon points="9.5,4 9.9,4.9 10.9,4.6 10.4,5.4 11.2,6 10.3,6.2 10.4,7.1 9.7,6.4 9,7 9.2,6 8.5,5.4 9.4,5.2" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  // United Kingdom / GBP
  if (norm === 'GB' || norm === 'UK' || norm.includes('BRITAIN') || norm.includes('KINGDOM') || norm === 'GBP') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#012169" />
          <path d="M0,0 L16,10 M16,0 L0,10" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M0,0 L16,10 M16,0 L0,10" stroke="#C8102E" strokeWidth="0.8" />
          <path d="M8,0 V10 M0,5 H16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M8,0 V10 M0,5 H16" stroke="#C8102E" strokeWidth="2" />
        </svg>
      </span>
    );
  }

  // Norway / NOK
  if (norm === 'NO' || norm.includes('NORWAY') || norm === 'NOK') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#BA0C2F" />
          <path d="M5,0 V10 M0,5 H16" stroke="#FFFFFF" strokeWidth="2.8" />
          <path d="M5,0 V10 M0,5 H16" stroke="#00205B" strokeWidth="1.4" />
        </svg>
      </span>
    );
  }

  // Switzerland / CHF
  if (norm === 'CH' || norm.includes('SWISS') || norm.includes('SWITZERLAND') || norm === 'CHF') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#D52B1E" />
          <rect width="2.4" height="6" x="6.8" y="2" fill="#FFFFFF" rx="0.3" />
          <rect width="6" height="2.4" x="5" y="3.8" fill="#FFFFFF" rx="0.3" />
        </svg>
      </span>
    );
  }

  // Canada / CAD
  if (norm === 'CA' || norm.includes('CANADA') || norm === 'CAD') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="4" height="10" fill="#FF0000" />
          <rect width="8" height="10" x="4" fill="#FFFFFF" />
          <rect width="4" height="10" x="12" fill="#FF0000" />
          <polygon points="8,2.5 8.8,4.5 9.8,4 9.2,5.2 10.5,5.8 9.2,6.5 8.5,8 8,6.8 7.5,8 6.8,6.5 5.5,5.8 6.8,5.2 6.2,4 7.2,4.5" fill="#FF0000" />
        </svg>
      </span>
    );
  }

  // Australia / AUD
  if (norm === 'AU' || norm.includes('AUSTRALIA') || norm === 'AUD') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#00008B" />
          <rect width="7" height="4.5" fill="#012169" />
          <path d="M0,0 L7,4.5 M7,0 L0,4.5" stroke="#FFFFFF" strokeWidth="1" />
          <path d="M3.5,0 V4.5 M0,2.25 H7" stroke="#C8102E" strokeWidth="0.8" />
          <circle cx="3.5" cy="7.5" r="1.2" fill="#FFFFFF" />
          <circle cx="12" cy="2.5" r="0.6" fill="#FFFFFF" />
          <circle cx="10.5" cy="4.5" r="0.6" fill="#FFFFFF" />
          <circle cx="13.5" cy="4.5" r="0.6" fill="#FFFFFF" />
          <circle cx="12" cy="7.5" r="0.6" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  // Japan / JPY
  if (norm === 'JP' || norm.includes('JAPAN') || norm === 'JPY') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#FFFFFF" />
          <circle cx="8" cy="5" r="2.8" fill="#BC002D" />
        </svg>
      </span>
    );
  }

  // India / INR
  if (norm === 'IN' || norm.includes('INDIA') || norm === 'INR') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="3.33" y="0" fill="#FF9933" />
          <rect width="16" height="3.34" y="3.33" fill="#FFFFFF" />
          <rect width="16" height="3.33" y="6.67" fill="#138808" />
          <circle cx="8" cy="5" r="1.1" fill="#000080" />
        </svg>
      </span>
    );
  }

  // Saudi Arabia / SAR
  if (norm === 'SA' || norm.includes('SAUDI') || norm === 'SAR') {
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
        <svg viewBox="0 0 16 10" className="w-full h-full block">
          <rect width="16" height="10" fill="#006C35" />
          <rect width="8" height="1.2" x="4" y="6" rx="0.3" fill="#FFFFFF" />
          <path d="M4,4.2 Q8,3.2 12,4.2" stroke="#FFFFFF" strokeWidth="0.8" fill="none" />
        </svg>
      </span>
    );
  }

  // Automatic Flag for any other world country via ISO code
  if (resolved?.code && /^[A-Z]{2}$/.test(resolved.code)) {
    const iso = resolved.code.toLowerCase();
    return (
      <span className={`inline-block rounded-[3px] overflow-hidden shadow-sm border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`} title={resolved.name || norm}>
        <img
          src={`https://flagcdn.com/w40/${iso}.png`}
          alt={resolved.name || norm}
          className="w-full h-full object-cover block"
          loading="lazy"
        />
      </span>
    );
  }

  // Fallback: 2-letter uppercase badge
  return (
    <span className={`inline-flex items-center justify-center bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[9px] rounded-[3px] border border-slate-300/40 dark:border-slate-700/60 flex-shrink-0 ${sizeClasses} ${className}`}>
      {norm ? norm.slice(0, 2) : '🌐'}
    </span>
  );
}

export default CountryFlag;

