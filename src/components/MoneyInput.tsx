import React, { useEffect, useRef, useState } from 'react';
import { moneyNumber, parseGs, typingMoney } from '../config/practice';

/**
 * Casilla de monto: muestra los miles con punto (150.000) y, en reales, deja escribir centavos
 * con coma (87,50). Guarda siempre un número.
 */
export const MoneyInput: React.FC<
  { value?: number; onChange: (n: number) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>
> = ({ value, onChange, ...rest }) => {
  const show = (n?: number) => (n ? moneyNumber(n) : '');
  const [text, setText] = useState(show(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(show(value));
  }, [value]);
  return (
    <input
      {...rest}
      inputMode="decimal"
      value={text}
      onFocus={e => { focused.current = true; rest.onFocus?.(e); }}
      onBlur={e => { focused.current = false; setText(show(parseGs(text))); rest.onBlur?.(e); }}
      onChange={e => { setText(typingMoney(e.target.value)); onChange(parseGs(e.target.value)); }}
    />
  );
};
