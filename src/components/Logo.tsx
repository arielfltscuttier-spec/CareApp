import React, { useId } from 'react';

/** Marca de CareApp: anillo en forma de C con pulso y cruz (opción 3 elegida por el médico). */
export const LogoMark: React.FC<{ size?: number; className?: string }> = ({ size = 36, className }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role="img" aria-label="CareApp">
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#14306b" /><stop offset="1" stopColor="#7a5af0" /></linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#7a5af0" /><stop offset="1" stopColor="#22c6e0" /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b6cf4" /><stop offset="1" stopColor="#2fd0e8" /></linearGradient>
      </defs>
      <path d="M70 18 A36 36 0 1 0 86 62" fill="none" stroke={`url(#${id}a)`} strokeWidth="12" strokeLinecap="round" />
      <path d="M20 54 L33 54 L39 38 L47 70 L54 44 L60 54 L74 54" fill="none" stroke={`url(#${id}b)`} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M78 6 h8 v8 h8 v8 h-8 v8 h-8 v-8 h-8 v-8 h8 z" fill={`url(#${id}c)`} />
    </svg>
  );
};
