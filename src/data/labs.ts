import type { Patient } from '../types/clinical';
import { num } from './baseline';

/**
 * Laboratorio con su FECHA DE TOMA (no la de carga), para ver la evolución del paciente.
 * Junta lo cargado en "Laboratorio y evolución" con los valores numéricos de consultas e ingresos.
 */

export interface LabDef {
  key: string;
  label: string;
  unit: string;
  group: string;
  /** Rango de referencia o meta general. M/F cuando cambia según sexo. */
  low?: number; high?: number;
  lowF?: number; highF?: number;
  ref?: string;          // texto que se muestra como meta/referencia
  auto?: boolean;        // lo calcula CareApp (no se carga)
  decimals?: number;
}

export const LAB_DEFS: LabDef[] = [
  // Riñón
  { key: 'creat', label: 'Creatinina', unit: 'mg/dL', group: 'Riñón', low: 0.7, high: 1.3, lowF: 0.5, highF: 1.1, decimals: 2 },
  { key: 'egfr', label: 'Filtración (CKD-EPI 2021)', unit: 'ml/min/1,73 m²', group: 'Riñón', low: 60, ref: '≥ 60', auto: true, decimals: 0 },
  { key: 'urea', label: 'Urea', unit: 'mg/dL', group: 'Riñón', low: 15, high: 45 },
  { key: 'acr', label: 'Albúmina/creatinina orina', unit: 'mg/g', group: 'Riñón', high: 30, ref: '< 30' },
  { key: 'upcr', label: 'Proteína/creatinina orina', unit: 'mg/g', group: 'Riñón', high: 150, ref: '< 150' },
  { key: 'prot24', label: 'Proteinuria de 24 horas', unit: 'mg/24 h', group: 'Riñón', high: 150, ref: '< 150' },
  { key: 'alb24', label: 'Albuminuria de 24 horas', unit: 'mg/24 h', group: 'Riñón', high: 30, ref: '< 30' },
  { key: 'uric', label: 'Ácido úrico', unit: 'mg/dL', group: 'Riñón', low: 3.4, high: 7, lowF: 2.4, highF: 6, decimals: 1 },
  // Electrolitos
  { key: 'na', label: 'Sodio', unit: 'mEq/L', group: 'Electrolitos', low: 135, high: 145 },
  { key: 'k', label: 'Potasio', unit: 'mEq/L', group: 'Electrolitos', low: 3.5, high: 5, decimals: 1 },
  { key: 'hco3', label: 'Bicarbonato', unit: 'mEq/L', group: 'Electrolitos', low: 22, high: 29 },
  { key: 'ca', label: 'Calcio', unit: 'mg/dL', group: 'Electrolitos', low: 8.5, high: 10.5, decimals: 1 },
  { key: 'p', label: 'Fósforo', unit: 'mg/dL', group: 'Electrolitos', low: 2.5, high: 4.5, decimals: 1 },
  // Azúcar
  { key: 'glu', label: 'Glucemia', unit: 'mg/dL', group: 'Azúcar', low: 70, high: 100, ref: '70–100 en ayunas' },
  { key: 'hba1c', label: 'HbA1c', unit: '%', group: 'Azúcar', high: 7, ref: '< 7 (meta general en diabetes)', decimals: 1 },
  // Lípidos
  { key: 'chol', label: 'Colesterol total', unit: 'mg/dL', group: 'Lípidos', high: 200, ref: '< 200' },
  { key: 'ldl', label: 'LDL', unit: 'mg/dL', group: 'Lípidos', high: 100, ref: '< 100 (según riesgo)' },
  { key: 'hdl', label: 'HDL', unit: 'mg/dL', group: 'Lípidos', low: 40, lowF: 50, ref: 'H > 40 · M > 50' },
  { key: 'tg', label: 'Triglicéridos', unit: 'mg/dL', group: 'Lípidos', high: 150, ref: '< 150' },
  // Sangre
  { key: 'hb', label: 'Hemoglobina', unit: 'g/dL', group: 'Sangre', low: 13, high: 17, lowF: 12, highF: 15.5, decimals: 1 },
  { key: 'wbc', label: 'Glóbulos blancos', unit: '/mm³', group: 'Sangre', low: 4000, high: 11000 },
  { key: 'plt', label: 'Plaquetas', unit: '/mm³', group: 'Sangre', low: 150000, high: 450000 },
  { key: 'pcr', label: 'PCR', unit: 'mg/L', group: 'Sangre', high: 5, ref: '< 5' },
  // Hígado y otros
  { key: 'got', label: 'TGO (AST)', unit: 'U/L', group: 'Hígado y otros', high: 40 },
  { key: 'gpt', label: 'TGP (ALT)', unit: 'U/L', group: 'Hígado y otros', high: 41 },
  { key: 'alb', label: 'Albúmina', unit: 'g/dL', group: 'Hígado y otros', low: 3.5, high: 5, decimals: 1 },
  { key: 'tsh', label: 'TSH', unit: 'µUI/mL', group: 'Hígado y otros', low: 0.4, high: 4.5, decimals: 2 },
  { key: 'b12', label: 'Vitamina B12', unit: 'pg/mL', group: 'Hígado y otros', low: 200, high: 900 },
  { key: 'vitd', label: 'Vitamina D', unit: 'ng/mL', group: 'Hígado y otros', low: 30, ref: '≥ 30' },
  { key: 'pth', label: 'PTH', unit: 'pg/mL', group: 'Hígado y otros', low: 15, high: 65 },
];
export const LAB_BY_KEY: Record<string, LabDef> = Object.fromEntries(LAB_DEFS.map(d => [d.key, d]));
export const LAB_GROUPS = [...new Set(LAB_DEFS.map(d => d.group))];

/** Un laboratorio cargado aparte de la consulta, con su fecha de toma. */
export interface LabResult {
  id: string;
  date: string;                      // aaaa-mm-dd: fecha de la toma de muestra
  values: Record<string, string>;    // clave de LAB_DEFS -> valor escrito
  lab?: string;                      // nombre del laboratorio
  note?: string;
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}

// ---------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------
/** dd/mm/aaaa -> aaaa-mm-dd ('' si no se entiende). */
export function displayToIso(s?: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || '');
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (/^\d{4}-\d{2}-\d{2}/.test(s || '') ? (s as string).slice(0, 10) : '');
}
export function shortDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : iso;
}

/** Edad en años en una fecha dada (aaaa-mm-dd), con la fecha de nacimiento; si no hay, la edad cargada. */
export function ageAt(p: Pick<Patient, 'birthDate' | 'age'>, iso: string): number | null {
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(p.birthDate || '');
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (b && d) {
    let a = +d[1] - +b[1];
    if (+d[2] < +b[2] || (+d[2] === +b[2] && +d[3] < +b[3])) a--;
    return a >= 0 && a < 130 ? a : null;
  }
  const n = parseInt(String(p.age ?? ''), 10);
  return Number.isFinite(n) ? n : null;
}

// ---------------------------------------------------------------
// Cálculos
// ---------------------------------------------------------------
/** Filtración glomerular CKD-EPI 2021 con creatinina (sin raza). */
export function ckdEpi2021(creat: number, age: number, sex: 'M' | 'F'): number | null {
  if (!(creat > 0) || !(age >= 18)) return null;
  const f = sex === 'F';
  const k = f ? 0.7 : 0.9;
  const a = f ? -0.241 : -0.302;
  const r = creat / k;
  const v = 142 * Math.pow(Math.min(r, 1), a) * Math.pow(Math.max(r, 1), -1.2) * Math.pow(0.9938, age) * (f ? 1.012 : 1);
  return Math.round(v);
}

/** Estadio KDIGO por filtración (G) y albuminuria (A). */
export function gStage(egfr: number | null): string {
  if (egfr === null) return '';
  return egfr >= 90 ? 'G1' : egfr >= 60 ? 'G2' : egfr >= 45 ? 'G3a' : egfr >= 30 ? 'G3b' : egfr >= 15 ? 'G4' : 'G5';
}
/**
 * Estadio A de KDIGO. Usa la albúmina/creatinina; si no hay, la albuminuria de 24 h,
 * la proteína/creatinina o la proteinuria de 24 h (equivalencias de KDIGO).
 */
export function aStage(v: { acr?: number; alb24?: number; upcr?: number; prot24?: number } | number | null): string {
  if (v === null || v === undefined) return '';
  const o = typeof v === 'number' ? { acr: v } : v;
  const cut = (x: number, a: number, b: number) => (x < a ? 'A1' : x <= b ? 'A2' : 'A3');
  if (o.acr !== undefined) return cut(o.acr, 30, 300);
  if (o.alb24 !== undefined) return cut(o.alb24, 30, 300);
  if (o.upcr !== undefined) return cut(o.upcr, 150, 500);
  if (o.prot24 !== undefined) return cut(o.prot24, 150, 500);
  return '';
}

// ---------------------------------------------------------------
// Columnas de evolución (una por fecha de toma)
// ---------------------------------------------------------------
export interface LabColumn {
  date: string;                          // aaaa-mm-dd
  values: Record<string, number>;
  raw: Record<string, string>;
  sources: string[];                     // "Carga", "Consulta", "Internación"
  resultIds: string[];                   // ids de LabResult de esa fecha (para editar)
}

export function collectLabColumns(p: Patient): LabColumn[] {
  const byDate = new Map<string, LabColumn>();
  const put = (date: string, vals: Record<string, string | undefined> | undefined, source: string, resultId?: string) => {
    if (!date || !vals) return;
    const entries = Object.entries(vals).filter(([k, v]) => LAB_BY_KEY[k] && !LAB_BY_KEY[k].auto && num(v) !== null);
    if (!entries.length) return;
    const col = byDate.get(date) || { date, values: {}, raw: {}, sources: [], resultIds: [] };
    for (const [k, v] of entries) { col.values[k] = num(v) as number; col.raw[k] = String(v).trim(); }
    if (!col.sources.includes(source)) col.sources.push(source);
    if (resultId) col.resultIds.push(resultId);
    byDate.set(date, col);
  };
  // Primero consultas e ingresos; lo cargado aparte (más preciso) gana si coincide la fecha.
  for (const h of p.history || []) put(h.research?.labDate || displayToIso(h.date), h.research?.labs, 'Consulta');
  for (const a of p.admissions || []) put(a.entry?.research?.labDate || displayToIso(a.date), a.entry?.research?.labs, 'Internación');
  const results = (p.labResults || []).filter(r => !r.deleted).sort((x, y) => String(x.editedAt).localeCompare(String(y.editedAt)));
  for (const r of results) put(r.date, r.values, 'Carga', r.id);

  const cols = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const sex = p.gender === 'M' || p.gender === 'F' ? p.gender : null;
  for (const c of cols) {
    const age = ageAt(p, c.date);
    if (sex && age !== null && c.values.creat !== undefined) {
      const e = ckdEpi2021(c.values.creat, age, sex);
      if (e !== null) { c.values.egfr = e; c.raw.egfr = String(e); }
    }
  }
  return cols;
}

// ---------------------------------------------------------------
// Colores: verde en rango, amarillo cerca (hasta 15 % afuera), rojo lejos
// ---------------------------------------------------------------
export type Level = 'ok' | 'near' | 'far' | 'none';
export function limits(d: LabDef, gender?: string): { low?: number; high?: number } {
  const f = gender === 'F';
  return { low: f && d.lowF !== undefined ? d.lowF : d.low, high: f && d.highF !== undefined ? d.highF : d.high };
}
export function level(d: LabDef, v: number | undefined, gender?: string): Level {
  if (v === undefined) return 'none';
  const { low, high } = limits(d, gender);
  if (low === undefined && high === undefined) return 'none';
  if (low !== undefined && v < low) return v >= low * 0.85 ? 'near' : 'far';
  if (high !== undefined && v > high) return v <= high * 1.15 ? 'near' : 'far';
  return 'ok';
}
export function refText(d: LabDef, gender?: string): string {
  if (d.ref) return d.ref;
  const { low, high } = limits(d, gender);
  if (low !== undefined && high !== undefined) return `${fmt(low)}–${fmt(high)}`;
  if (low !== undefined) return `≥ ${fmt(low)}`;
  if (high !== undefined) return `≤ ${fmt(high)}`;
  return '';
}
export function fmt(n: number, decimals?: number): string {
  const d = decimals ?? (Math.abs(n) >= 100 || Number.isInteger(n) ? 0 : 1);
  return n.toLocaleString('es-PY', { maximumFractionDigits: d, minimumFractionDigits: 0 });
}
