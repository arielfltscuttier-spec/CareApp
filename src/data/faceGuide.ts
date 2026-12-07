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
