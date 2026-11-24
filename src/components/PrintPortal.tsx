import React, { useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Monta el documento a imprimir fuera de la aplicación (en #print-root).
 * En pantalla está oculto; al imprimir se oculta la aplicación y solo sale el documento,
 * sin páginas en blanco ni botones.
 */
export const PrintPortal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [container] = useState<HTMLElement>(() => {
    let el = document.getElementById('print-root');
    if (!el) {
      el = document.createElement('div');
      el.id = 'print-root';
      document.body.appendChild(el);
    }
    return el;
  });
  return createPortal(children, container);
};
