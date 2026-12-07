import React from 'react';
import type { DoctorProfile, LetterStyle } from '../../config/doctor';

/**
 * Diseños de membrete personal (encabezado y pie con formas y colores).
 * Todo se dibuja con SVG de colores fijos (no variables CSS) para que la
 * impresión, la vista previa y el PDF (html2canvas) salgan iguales.
 */

export const LETTER_STYLES: { id: string; name: string }[] = [
  { id: 'sencillo', name: 'Sencillo' },
  { id: 'ola', name: 'Ola' },
  { id: 'curvas', name: 'Curvas' },
  { id: 'cinta', name: 'Encabezado de color' },
  { id: 'cruces', name: 'Cruces médicas' },
  { id: 'puntos', name: 'Puntos' },
  { id: 'pulso', name: 'Latido' },
  { id: 'burbujas', name: 'Formas suaves' },
  { id: 'diagonal', name: 'Diagonal' },
  { id: 'triangulos', name: 'Triángulos' },
  { id: 'elegante', name: 'Elegante' },
];

/** Colores listos para elegir (además de los que se sacan del logo). */
export const PRESET_COLORS = ['#1e3a8a', '#0f766e', '#0e7490', '#2563eb', '#15803d', '#7c3aed', '#be185d', '#9f1239', '#b45309', '#334155'];

// ---------- utilidades de color ----------
const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
function hexToRgb(hex: string): [number, number, number] {
  let h = String(hex || '').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  if (!/^[0-9a-f]{6}$/i.test(h) || Number.isNaN(n)) return [30, 58, 138];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbToHex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => clamp(v).toString(16).padStart(2, '0')).join('');
/** Mezcla un color con otro (t = cuánto del segundo). */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface LetterColors { c1: string; c2: string; ink: string; soft: string }

/** Colores finales: principal, secundario, tinta para letras (siempre legible) y fondo muy claro. */
export function letterColors(st: LetterStyle): LetterColors {
  const c1 = st.color || '#1e3a8a';
  const c2 = st.color2 || mix(c1, '#ffffff', 0.55);
  const ink = luminance(c1) > 0.18 ? mix(c1, '#000000', luminance(c1) > 0.4 ? 0.55 : 0.35) : c1;
  return { c1, c2, ink, soft: mix(c1, '#ffffff', 0.9) };
}

/** Diseño activo del médico (null = sencillo, como siempre). */
export function activeLetterStyle(profile: DoctorProfile): LetterStyle | null {
  const st = profile.letterStyle;
  if (!st || !st.id || st.id === 'sencillo' || !LETTER_STYLES.some(s => s.id === st.id)) return null;
  return st;
}

export function letterVars(k: LetterColors): React.CSSProperties {
  return { ['--c1' as string]: k.c1, ['--c2' as string]: k.c2, ['--ink' as string]: k.ink, ['--soft' as string]: k.soft } as React.CSSProperties;
}

// ---------- adornos ----------
/*
 * Los dibujos se arman como SVG pero se muestran como <img> (data URL): así los
 * copia bien también el "Descargar PDF" / WhatsApp (html2canvas no dibuja SVG en línea).
 */
const KEEP_CAMEL = new Set(['viewBox', 'preserveAspectRatio']);
const esc = (v: unknown) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function svgString(node: React.ReactNode): string {
  if (node === null || node === undefined || node === false || node === true) return '';
  if (Array.isArray(node)) return node.map(svgString).join('');
  if (typeof node === 'string' || typeof node === 'number') return esc(node);
  if (!React.isValidElement(node)) return '';
  const el = node as React.ReactElement<Record<string, unknown>>;
  const props = el.props || {};
  if (el.type === React.Fragment) return svgString(props.children as React.ReactNode);
  if (typeof el.type === 'function') return svgString((el.type as (p: unknown) => React.ReactNode)(props));
  const tag = String(el.type);
  let attrs = tag === 'svg' ? ' xmlns="http://www.w3.org/2000/svg"' : '';
  for (const [k, v] of Object.entries(props)) {
    if (k === 'children' || k === 'className' || k.startsWith('aria') || v === undefined || v === null || v === false) continue;
    const name = KEEP_CAMEL.has(k) ? k : k.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
    attrs += ` ${name}="${esc(v)}"`;
  }
  return `<${tag}${attrs}>${svgString(props.children as React.ReactNode)}</${tag}>`;
}
/** Dibujo SVG mostrado como imagen. */
const Svg: React.FC<{ className: string; viewBox: string; preserveAspectRatio?: string; children: React.ReactNode }> = ({ className, viewBox, preserveAspectRatio, children }) => {
  // Con ancho y alto propios (los del viewBox) el PDF no recorta ni deforma el dibujo.
  const [, , w, h] = viewBox.split(/\s+/);
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString(<svg width={w} height={h} viewBox={viewBox} preserveAspectRatio={preserveAspectRatio}>{children}</svg>));
  return <img className={className} src={src} alt="" aria-hidden="true" />;
};
const Band: React.FC<{ className: string; h: number; children: React.ReactNode }> = ({ className, h, children }) => (
  <Svg className={className} viewBox={`0 0 1000 ${h}`} preserveAspectRatio="none">{children}</Svg>
);
const Plus: React.FC<{ x: number; y: number; s: number; fill?: string; stroke?: string }> = ({ x, y, s, fill, stroke }) => {
  const a = s / 3;
  const d = `M${x + a} ${y}h${a}v${a}h${a}v${a}h${-a}v${a}h${-a}v${-a}h${-a}v${-a}h${a}z`;
  return <path d={d} fill={fill || 'none'} stroke={stroke || 'none'} strokeWidth={stroke ? s / 14 : 0} strokeLinejoin="round" />;
};

/** Formas del encabezado (esquina y línea divisoria). */
export const HeaderDeco: React.FC<{ id: string; k: LetterColors }> = ({ id, k }) => {
  const { c1, c2 } = k;
  switch (id) {
    case 'ola':
      return (
        <Band className="lhs-div" h={60}>
          <path d="M0 22 C250 0 450 58 700 28 C850 12 930 20 1000 10 L1000 60 L0 60Z" fill={c2} />
          <path d="M0 44 C220 22 480 70 720 42 C860 28 940 36 1000 30 L1000 60 L0 60Z" fill={c1} />
        </Band>
      );
    case 'curvas':
      return (
        <>
          <Svg className="lhs-corner" viewBox="0 0 100 70" preserveAspectRatio="xMaxYMin meet">
            <circle cx="100" cy="0" r="84" fill={c2} />
            <circle cx="100" cy="0" r="70" fill="none" stroke="#fff" strokeWidth="3" />
            <circle cx="100" cy="0" r="60" fill={c1} />
          </Svg>
          <Band className="lhs-div" h={10}>
            <rect x="0" y="3" width="640" height="4" fill={c1} />
            <rect x="660" y="4" width="340" height="2" fill={c2} />
          </Band>
        </>
      );
    case 'cinta':
      return null; // es el fondo de color del propio encabezado (CSS)
    case 'cruces':
      return (
        <>
          <Svg className="lhs-corner" viewBox="0 0 120 84" preserveAspectRatio="xMaxYMin meet">
            <Plus x={72} y={4} s={44} fill={c1} />
            <Plus x={34} y={40} s={28} stroke={c2} />
            <Plus x={14} y={6} s={18} fill={c2} />
            <Plus x={94} y={58} s={22} stroke={c1} />
          </Svg>
          <Band className="lhs-div" h={10}><rect x="0" y="4" width="1000" height="3" fill={c1} /></Band>
        </>
      );
    case 'puntos': {
      const dots: React.ReactNode[] = [];
      for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) if (!(c > 5 && r < 3)) dots.push(<circle key={`${r}-${c}`} cx={8 + c * 13} cy={8 + r * 13} r={(r + c) % 3 === 0 ? 3.8 : 2.8} fill={(r * 9 + c) % 4 === 0 ? c1 : c2} />);
      return (
        <>
          <Svg className="lhs-corner" viewBox="0 0 120 84" preserveAspectRatio="xMaxYMin meet">
            <path d="M80 0 H120 V40 A40 40 0 0 1 80 0Z" fill={c1} />
            {dots}
          </Svg>
          <Band className="lhs-div" h={12}>
            <rect x="0" y="2" width="1000" height="4" fill={c1} />
            <rect x="0" y="9" width="1000" height="1.5" fill={c2} />
          </Band>
        </>
      );
    }
    case 'pulso':
      return (
        <Band className="lhs-div lhs-div-tall" h={60}>
          <path d="M0 40 H1000" stroke={c2} strokeWidth="3" fill="none" />
          <path d="M0 40 H560 L585 40 L600 18 L618 58 L640 4 L662 52 L678 34 L692 40 H760 L772 32 L786 40 H1000" stroke={c1} strokeWidth="4" fill="none" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </Band>
      );
    case 'burbujas':
      return (
        <>
          <Svg className="lhs-corner lhs-corner-wide" viewBox="0 0 160 86" preserveAspectRatio="xMaxYMin meet">
            <defs>
              <linearGradient id="lhsBb1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c2} stopOpacity="1" /><stop offset="1" stopColor={c1} stopOpacity="0.8" /></linearGradient>
              <linearGradient id="lhsBb2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c1} stopOpacity="0.5" /><stop offset="1" stopColor={c2} stopOpacity="0.45" /></linearGradient>
            </defs>
            <path d="M60 0 H160 V58 C140 80 112 66 100 48 C88 30 62 40 52 22 C46 10 50 4 60 0Z" fill="url(#lhsBb1)" />
            <path d="M30 0 H86 C92 16 80 30 62 30 C44 30 26 18 30 0Z" fill="url(#lhsBb2)" />
            <circle cx="126" cy="64" r="9" fill={c1} opacity="0.75" />
          </Svg>
          <Band className="lhs-div" h={8}><rect x="0" y="3" width="1000" height="2" fill={c2} /></Band>
        </>
      );
    case 'diagonal':
      return (
        <Band className="lhs-div" h={24}>
          <polygon points="0,4 640,4 610,20 0,20" fill={c1} />
          <polygon points="660,4 1000,4 1000,20 630,20" fill={c2} />
        </Band>
      );
    case 'triangulos':
      return (
        <>
          <Svg className="lhs-corner" viewBox="0 0 120 84" preserveAspectRatio="xMaxYMin meet">
            <polygon points="120,0 120,84 70,0" fill={c1} />
            <polygon points="70,0 120,84 40,44" fill={c2} />
            <polygon points="70,0 40,44 20,0" fill={c1} opacity="0.55" />
            <polygon points="40,44 120,84 86,84" fill={c1} opacity="0.35" />
            <polygon points="20,0 40,44 0,0" fill={c2} opacity="0.6" />
          </Svg>
          <Band className="lhs-div" h={8}><rect x="0" y="3" width="1000" height="2.5" fill={c1} /></Band>
        </>
      );
    case 'elegante':
      return (
        <Band className="lhs-div" h={16}>
          <rect x="0" y="4" width="1000" height="3" fill={c1} />
          <rect x="0" y="11" width="1000" height="1" fill={c2} />
          <polygon points="500,1 507,5.5 500,10 493,5.5" fill={c1} stroke="#fff" strokeWidth="1.5" />
        </Band>
      );
    default:
      return null;
  }
};

/** Franja al pie de la hoja (debajo de la firma). */
export const FooterDeco: React.FC<{ id: string; k: LetterColors }> = ({ id, k }) => {
  const { c1, c2 } = k;
  switch (id) {
    case 'ola':
      return (
        <Band className="lhs-fband" h={60}>
          <path d="M0 12 C150 30 330 0 520 24 C720 50 860 6 1000 20 L1000 60 L0 60Z" fill={c2} />
          <path d="M0 36 C180 50 360 22 560 40 C760 58 880 30 1000 40 L1000 60 L0 60Z" fill={c1} />
        </Band>
      );
    case 'curvas':
      return (
        <Svg className="lhs-fcorner" viewBox="0 0 100 58" preserveAspectRatio="xMinYMax meet">
          <circle cx="0" cy="58" r="62" fill={c2} />
          <circle cx="0" cy="58" r="50" fill="none" stroke="#fff" strokeWidth="3" />
          <circle cx="0" cy="58" r="42" fill={c1} />
        </Svg>
      );
    case 'cinta':
      return (
        <Band className="lhs-fband lhs-fband-thin" h={20}>
          <rect x="0" y="0" width="1000" height="6" fill={c2} />
          <rect x="0" y="9" width="1000" height="11" fill={c1} />
        </Band>
      );
    case 'cruces':
      return (
        <Svg className="lhs-fcorner" viewBox="0 0 100 58" preserveAspectRatio="xMinYMax meet">
          <Plus x={4} y={16} s={40} fill={c1} />
          <Plus x={50} y={28} s={26} stroke={c2} />
          <Plus x={80} y={8} s={16} fill={c2} />
        </Svg>
      );
    case 'puntos': {
      const dots: React.ReactNode[] = [];
      for (let c = 0; c < 40; c++) dots.push(<circle key={c} cx={12 + c * 25} cy={10} r={c % 5 === 0 ? 5 : 3.5} fill={c % 5 === 0 ? c1 : c2} />);
      return <Band className="lhs-fband lhs-fband-thin" h={20}>{dots}</Band>;
    }
    case 'pulso':
      return (
        <Band className="lhs-fband lhs-fband-thin" h={40}>
          <path d="M0 26 H1000" stroke={c2} strokeWidth="2" fill="none" />
          <path d="M0 26 H140 L152 26 L160 10 L170 38 L182 2 L194 34 L204 26 H1000" stroke={c1} strokeWidth="3" fill="none" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </Band>
      );
    case 'burbujas':
      return (
        <Svg className="lhs-fcorner lhs-fcorner-wide" viewBox="0 0 140 60" preserveAspectRatio="xMinYMax meet">
          <defs>
            <linearGradient id="lhsBf" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor={c1} stopOpacity="0.85" /><stop offset="1" stopColor={c2} stopOpacity="0.9" /></linearGradient>
          </defs>
          <path d="M0 60 V10 C20 -6 50 4 62 22 C74 40 100 34 116 48 C124 54 126 58 128 60Z" fill="url(#lhsBf)" />
          <path d="M0 60 V34 C14 26 30 30 40 42 C48 52 60 54 70 60Z" fill={c1} opacity="0.55" />
          <circle cx="104" cy="20" r="8" fill={c2} />
        </Svg>
      );
    case 'diagonal':
      return (
        <Band className="lhs-fband" h={40}>
          <polygon points="0,12 540,12 576,0 1000,0 1000,6 582,6 548,18 0,18" fill={c2} />
          <polygon points="0,24 560,24 596,10 1000,10 1000,40 0,40" fill={c1} />
        </Band>
      );
    case 'triangulos':
      return (
        <Svg className="lhs-fcorner" viewBox="0 0 100 58" preserveAspectRatio="xMinYMax meet">
          <polygon points="0,58 0,0 60,58" fill={c1} />
          <polygon points="0,0 60,58 88,24" fill={c2} />
          <polygon points="60,58 88,24 100,58" fill={c1} opacity="0.5" />
          <polygon points="0,0 88,24 46,0" fill={c1} opacity="0.25" />
        </Svg>
      );
    case 'elegante':
      return (
        <Band className="lhs-fband lhs-fband-thin" h={14}>
          <rect x="0" y="2" width="1000" height="1" fill={c2} />
          <rect x="0" y="7" width="1000" height="3" fill={c1} />
        </Band>
      );
    default:
      return null;
  }
};

// ---------- colores del logo ----------
/** Saca hasta 4 colores fuertes del logo (ignora blanco, negro, grises y fondo transparente). */
export function colorsFromImage(src: string): Promise<string[]> {
  return new Promise(resolve => {
    if (!src) return resolve([]);
    const img = new Image();
    img.onerror = () => resolve([]);
    img.onload = () => {
      try {
        const size = 80;
        const scale = Math.min(1, size / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d');
        if (!ctx) return resolve([]);
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
          if (a < 128) continue;
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          if (max > 240 && min > 225) continue; // blanco
          if (max < 35) continue;               // negro
          if (sat < 0.22) continue;             // gris
          const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
          const o = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
          o.n++; o.r += r; o.g += g; o.b += b;
          buckets.set(key, o);
        }
        const list = [...buckets.values()].sort((a, b) => b.n - a.n).map(o => rgbToHex(o.r / o.n, o.g / o.n, o.b / o.n));
        const out: string[] = [];
        const dist = (a: string, b: string) => { const x = hexToRgb(a), y = hexToRgb(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]); };
        for (const c of list) {
          if (out.every(o => dist(o, c) > 90)) out.push(c);
          if (out.length >= 4) break;
        }
        resolve(out);
      } catch { resolve([]); }
    };
    img.src = src;
  });
}

/** Logo muy suave para el fondo de la hoja (la transparencia va dentro de la imagen, así sale igual en el PDF). */
export function watermarkSrc(logo: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="400" height="400" viewBox="0 0 100 100"><image width="100" height="100" opacity="0.07" preserveAspectRatio="xMidYMid meet" href="${esc(logo)}" xlink:href="${esc(logo)}"/></svg>`);
}
