import React, { useId } from 'react';

/** Marca de Vitafolio: carpeta con corazón sobre azul y violeta (versión A elegida por el médico). */
export const LogoMark: React.FC<{ size?: number; className?: string }> = ({ size = 36, className }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role="img" aria-label="Vitafolio">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2563eb" /><stop offset="1" stopColor="#7a5af0" /></linearGradient>
      </defs>
      <rect width="100" height="100" rx="23" fill={`url(#${id})`} />
      <path d="M16 32a7 7 0 0 1 7-7H40l7 8H77a7 7 0 0 1 7 7V73a7 7 0 0 1-7 7H23a7 7 0 0 1-7-7Z" fill="#fff" />
      <path d="M50 73C37 64 31 57.5 31 50.5A9.7 9.7 0 0 1 50 47A9.7 9.7 0 0 1 69 50.5C69 57.5 63 64 50 73Z" fill={`url(#${id})`} />
    </svg>
  );
};
