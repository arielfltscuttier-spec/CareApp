import type { FacePointKind } from '../types/aesthetic';

/**
 * Puntos de referencia habituales sobre el rostro de frente (x, y en % de la imagen /anatomia/*-frente.jpg).
 * Solo orientan: el médico toca el punto de la guía y queda marcado con su zona.
 */
export type GuideZone = { zone: string; pts: [number, number][] };

export const FACE_GUIDE: Record<Exclude<FacePointKind, 'otro'>, GuideZone[]> = {
  toxina: [
    { zone: 'Frente (frontal)', pts: [[21, 27], [30, 27], [40, 27], [60, 27], [70, 27], [79, 27], [25, 33], [37, 33], [50, 33], [63, 33], [75, 33]] },
    { zone: 'Entrecejo (corrugador)', pts: [[43.5, 41.5], [56.5, 41.5]] },
    { zone: 'Entrecejo (prócer)', pts: [[50, 46]] },
    { zone: 'Cola de la ceja', pts: [[24, 40], [76, 40]] },
    { zone: 'Patas de gallo', pts: [[15, 45.5], [13.5, 50], [15, 54.5], [85, 45.5], [86.5, 50], [85, 54.5]] },
    { zone: 'Líneas de la nariz', pts: [[43.5, 56], [56.5, 56]] },
    { zone: 'Sonrisa gingival', pts: [[42.5, 69.5], [57.5, 69.5]] },
    { zone: 'Labio superior', pts: [[42, 74], [47, 73.5], [53, 73.5], [58, 74]] },
    { zone: 'Masetero', pts: [[19, 77], [22, 78], [19, 80.5], [22, 81.5], [81, 77], [78, 78], [81, 80.5], [78, 81.5]] },
    { zone: 'Comisuras (depresor)', pts: [[31, 85], [69, 85]] },
    { zone: 'Mentón', pts: [[50, 90]] },
  ],
  relleno: [
    { zone: 'Sienes', pts: [[14, 37], [86, 37]] },
    { zone: 'Ojeras', pts: [[36, 54.5], [64, 54.5]] },
    { zone: 'Pómulos', pts: [[24, 56.5], [76, 56.5]] },
    { zone: 'Nariz', pts: [[50, 61]] },
    { zone: 'Surco nasogeniano', pts: [[38, 69.5], [35.5, 73.5], [62, 69.5], [64.5, 73.5]] },
    { zone: 'Labios', pts: [[45, 76], [55, 76], [45, 79.5], [55, 79.5]] },
    { zone: 'Comisuras', pts: [[33, 78.5], [67, 78.5]] },
    { zone: 'Líneas de marioneta', pts: [[34, 83], [66, 83]] },
    { zone: 'Mentón', pts: [[50, 92]] },
    { zone: 'Mandíbula', pts: [[21, 84], [79, 84], [27, 90], [73, 90]] },
  ],
};

/** La guía se muestra en las vistas de frente (reposo, sonrisa, fruncido). */
export const hasGuide = (view: string) => view.endsWith('-frente') && !view.startsWith('cuerpo');

/** Áreas del cuerpo (elipses: centro x, y y radios en % de la imagen /anatomia/cuerpo-*.jpg). */
export type BodyArea = { zone: string; areas: [number, number, number, number][] };
export type BodyMode = 'extraer' | 'injertar' | 'implante';
export const BODY_MODE_KIND: Record<BodyMode, FacePointKind> = { extraer: 'otro', injertar: 'relleno', implante: 'otro' };
export const BODY_MODE_COLOR: Record<BodyMode, string> = { extraer: '#d97706', injertar: '#db2777', implante: '#2563eb' };
/** Producto que se propone al marcar la primera vez en cada modo/zona. */
export const bodyProduct = (mode: BodyMode, zone: string) =>
  mode === 'extraer' ? 'Liposucción' : mode === 'injertar' ? 'Injerto de grasa' : zone === 'Mamas' ? 'Implante mamario' : 'Implante de glúteo';

export const BODY_GUIDE: Record<BodyMode, Record<string, BodyArea[]>> = {
  extraer: {
    'cuerpo-frente': [
      { zone: 'Papada', areas: [[50, 15.3, 4.5, 1.3]] },
      { zone: 'Brazos', areas: [[26.5, 31, 3.5, 6], [73.5, 31, 3.5, 6]] },
      { zone: 'Abdomen', areas: [[50, 44, 9, 5.5]] },
      { zone: 'Cintura', areas: [[34, 42, 2.8, 4], [66, 42, 2.8, 4]] },
      { zone: 'Caderas', areas: [[32.5, 53.5, 3, 4.5], [67.5, 53.5, 3, 4.5]] },
      { zone: 'Muslos', areas: [[38.5, 61, 4.5, 6.5], [61.5, 61, 4.5, 6.5]] },
      { zone: 'Cara interna del muslo', areas: [[46.5, 57.5, 2.3, 4], [53.5, 57.5, 2.3, 4]] },
      { zone: 'Rodillas', areas: [[40.5, 70.5, 3.5, 2.3], [59.5, 70.5, 3.5, 2.3]] },
      { zone: 'Piernas', areas: [[40, 82, 3.3, 6], [60, 82, 3.3, 6]] },
      { zone: 'Tobillos', areas: [[41.5, 92.5, 2.5, 1.4], [58.5, 92.5, 2.5, 1.4]] },
    ],
    'cuerpo-espalda': [
      { zone: 'Espalda', areas: [[50, 28.5, 11, 5]] },
      { zone: 'Brazos', areas: [[25.5, 31, 3.5, 6], [74.5, 31, 3.5, 6]] },
      { zone: 'Flancos', areas: [[35.5, 43, 4, 3.5], [64.5, 43, 4, 3.5]] },
      { zone: 'Caderas', areas: [[33, 52, 2.8, 4.5], [67, 52, 2.8, 4.5]] },
      { zone: 'Debajo del glúteo', areas: [[41.5, 57.5, 6, 1.4], [58.5, 57.5, 6, 1.4]] },
      { zone: 'Muslos', areas: [[40.5, 64, 4.8, 6], [59.5, 64, 4.8, 6]] },
      { zone: 'Pantorrillas', areas: [[40, 80, 3.4, 6], [60, 80, 3.4, 6]] },
    ],
  },
  injertar: {
    'cuerpo-frente': [
      { zone: 'Pómulos', areas: [[46.5, 9.8, 1.4, 1], [53.5, 9.8, 1.4, 1]] },
      { zone: 'Labios', areas: [[50, 12.6, 1.8, 0.6]] },
      { zone: 'Mentón', areas: [[50, 14.1, 1.4, 0.6]] },
      { zone: 'Pecho', areas: [[40.5, 30, 5.5, 3.6], [59.5, 30, 5.5, 3.6]] },
      { zone: 'Pubis', areas: [[50, 51.5, 3.8, 1.8]] },
    ],
    'cuerpo-espalda': [
      { zone: 'Glúteos', areas: [[41.5, 51.5, 7.5, 5], [58.5, 51.5, 7.5, 5]] },
      { zone: 'Pantorrillas', areas: [[40, 80, 3.4, 6], [60, 80, 3.4, 6]] },
    ],
  },
  implante: {
    'cuerpo-frente': [
      { zone: 'Mamas', areas: [[40.5, 30, 5.5, 3.6], [59.5, 30, 5.5, 3.6]] },
    ],
    'cuerpo-espalda': [
      { zone: 'Glúteos', areas: [[41.5, 51.5, 7.5, 5], [58.5, 51.5, 7.5, 5]] },
    ],
  },
};
