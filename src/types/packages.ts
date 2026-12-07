import type { AestheticPayment } from './aesthetic';

/** Paquete de sesiones vendido al paciente (ej. 5 sesiones de depilación láser). */
export interface SessionPackage {
  id: string;
  name: string;            // tratamiento
  sessions: number;        // sesiones compradas
  used: { date: string; note?: string }[]; // sesiones hechas (aaaa-mm-dd)
  price: string;           // precio total (texto con moneda, como en estética)
  payments: AestheticPayment[];
  expires?: string;        // aaaa-mm-dd (opcional)
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}

/** Lote de un producto (toxina, relleno…) con su vencimiento, para saber qué se usó en quién. */
export interface ProductLot {
  id: string;
  product: string;
  lot: string;
  expiry: string;          // aaaa-mm (o aaaa-mm-dd)
  qty?: string;            // cuántos quedan (texto libre: "3 frascos")
  note?: string;
  editedAt: string;
  deleted?: boolean;
}

/** Días que faltan para el vencimiento (negativo = vencido). aaaa-mm vence el último día del mes. */
export function daysToExpiry(expiry: string, today = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(expiry || '');
  if (!m) return null;
  const y = +m[1], mo = +m[2];
  const end = m[3] ? new Date(y, mo - 1, +m[3]) : new Date(y, mo, 0);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((end.getTime() - t.getTime()) / 86400000);
}

/** Lotes vencidos o que vencen en los próximos `days` días. */
export function expiringLots(lots: ProductLot[] = [], days = 60) {
  return lots.filter(l => !l.deleted).map(l => ({ l, d: daysToExpiry(l.expiry) })).filter(x => x.d !== null && x.d <= days).sort((a, b) => (a.d as number) - (b.d as number));
}
