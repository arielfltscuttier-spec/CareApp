import type { Patient } from '../types/clinical';
import { bmi, num } from './baseline';
import { homeVitalsByDate } from './homePlan';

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
  auto?: boolean;        // lo calcula Vitafolio (no se carga)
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
  { key: 'vsg', label: 'VSG (eritrosedimentación)', unit: 'mm/h', group: 'Sangre', high: 20, highF: 30, ref: 'H < 20 · M < 30' },
  { key: 'inr', label: 'INR', unit: '', group: 'Sangre', ref: '2–3 si toma warfarina o acenocumarol', decimals: 1 },
  { key: 'eos', label: 'Eosinófilos', unit: '/µL', group: 'Sangre', high: 500 },
  { key: 'hto', label: 'Hematocrito', unit: '%', group: 'Sangre', low: 40, high: 52, lowF: 36, highF: 46, decimals: 1 },
  { key: 'vcm', label: 'VCM', unit: 'fL', group: 'Sangre', low: 80, high: 100, decimals: 1 },
  { key: 'hcm', label: 'HCM', unit: 'pg', group: 'Sangre', low: 27, high: 33, decimals: 1 },
  { key: 'neu', label: 'Neutrófilos', unit: '%', group: 'Sangre', low: 40, high: 75, decimals: 0 },
  { key: 'lin', label: 'Linfocitos', unit: '%', group: 'Sangre', low: 20, high: 45, decimals: 0 },
  // Coagulación
  { key: 'tp', label: 'Tiempo de protrombina (actividad)', unit: '%', group: 'Coagulación', low: 70, high: 120 },
  { key: 'ttpa', label: 'TTPa', unit: 's', group: 'Coagulación', low: 25, high: 40 },
  { key: 'fib', label: 'Fibrinógeno', unit: 'mg/dL', group: 'Coagulación', low: 200, high: 400 },
  { key: 'ddim', label: 'Dímero D', unit: 'ng/mL', group: 'Coagulación', high: 500, ref: '< 500' },
  // Hierro y vitaminas
  { key: 'ferritin', label: 'Ferritina', unit: 'ng/mL', group: 'Hierro y vitaminas', low: 30, high: 300, lowF: 15, highF: 150 },
  { key: 'fe', label: 'Hierro sérico', unit: 'µg/dL', group: 'Hierro y vitaminas', low: 60, high: 170 },
  { key: 'tsat', label: 'Saturación de transferrina', unit: '%', group: 'Hierro y vitaminas', low: 20, high: 45 },
  { key: 'folate', label: 'Ácido fólico', unit: 'ng/mL', group: 'Hierro y vitaminas', low: 3 },
  // Corazón
  { key: 'tropo', label: 'Troponina', unit: 'ng/L', group: 'Corazón', ref: 'según el laboratorio' },
  { key: 'cpk', label: 'CPK', unit: 'U/L', group: 'Corazón', high: 190 },
  { key: 'ntprobnp', label: 'NT-proBNP', unit: 'pg/mL', group: 'Corazón', high: 125, ref: '< 125 (descarta IC crónica)' },
  // Hígado y otros
  { key: 'got', label: 'TGO (AST)', unit: 'U/L', group: 'Hígado y otros', high: 40 },
  { key: 'gpt', label: 'TGP (ALT)', unit: 'U/L', group: 'Hígado y otros', high: 41 },
  { key: 'bt', label: 'Bilirrubina total', unit: 'mg/dL', group: 'Hígado y otros', high: 1.2, decimals: 1 },
  { key: 'bd', label: 'Bilirrubina directa', unit: 'mg/dL', group: 'Hígado y otros', high: 0.3, decimals: 1 },
  { key: 'fal', label: 'Fosfatasa alcalina', unit: 'U/L', group: 'Hígado y otros', low: 40, high: 130 },
  { key: 'ggt', label: 'GGT', unit: 'U/L', group: 'Hígado y otros', high: 60, highF: 40 },
  { key: 'ldh', label: 'LDH', unit: 'U/L', group: 'Hígado y otros', high: 250 },
  { key: 'amyl', label: 'Amilasa', unit: 'U/L', group: 'Hígado y otros', high: 100 },
  { key: 'lipase', label: 'Lipasa', unit: 'U/L', group: 'Hígado y otros', high: 60 },
  { key: 'prot', label: 'Proteínas totales', unit: 'g/dL', group: 'Hígado y otros', low: 6, high: 8.3, decimals: 1 },
  { key: 'alb', label: 'Albúmina', unit: 'g/dL', group: 'Hígado y otros', low: 3.5, high: 5, decimals: 1 },
  { key: 'tsh', label: 'TSH', unit: 'µUI/mL', group: 'Hígado y otros', low: 0.4, high: 4.5, decimals: 2 },
  { key: 't4l', label: 'T4 libre', unit: 'ng/dL', group: 'Hígado y otros', low: 0.8, high: 1.8, decimals: 2 },
  { key: 'atpo', label: 'Anti-TPO', unit: 'UI/mL', group: 'Hígado y otros', high: 35, ref: '< 35' },
  { key: 'b12', label: 'Vitamina B12', unit: 'pg/mL', group: 'Hígado y otros', low: 200, high: 900 },
  { key: 'vitd', label: 'Vitamina D', unit: 'ng/mL', group: 'Hígado y otros', low: 30, ref: '≥ 30' },
  { key: 'mg', label: 'Magnesio', unit: 'mg/dL', group: 'Electrolitos', low: 1.7, high: 2.4, decimals: 1 },
  { key: 'cl', label: 'Cloro', unit: 'mEq/L', group: 'Electrolitos', low: 98, high: 107 },
  { key: 'psa', label: 'PSA total', unit: 'ng/mL', group: 'Hígado y otros', high: 4, ref: '< 4' },
  { key: 'insulin', label: 'Insulina basal', unit: 'µUI/mL', group: 'Azúcar', high: 25 },
  { key: 'procalc', label: 'Procalcitonina', unit: 'ng/mL', group: 'Sangre', high: 0.5, ref: '< 0,5', decimals: 2 },
  { key: 'pth', label: 'PTH', unit: 'pg/mL', group: 'Hígado y otros', low: 15, high: 65 },
];
export const LAB_BY_KEY: Record<string, LabDef> = Object.fromEntries(LAB_DEFS.map(d => [d.key, d]));
export const LAB_GROUPS = [...new Set(LAB_DEFS.map(d => d.group))];

/** Signos vitales y medidas: salen de cada consulta e ingreso, por la fecha de la atención. */
export const VITAL_DEFS: LabDef[] = [
  { key: 'pas', label: 'Presión sistólica', unit: 'mmHg', group: 'Signos vitales y medidas', low: 90, high: 139, ref: '< 140', decimals: 0 },
  { key: 'pad', label: 'Presión diastólica', unit: 'mmHg', group: 'Signos vitales y medidas', high: 89, ref: '< 90', decimals: 0 },
  { key: 'pulse', label: 'Pulso', unit: 'lpm', group: 'Signos vitales y medidas', low: 50, high: 100, decimals: 0 },
  { key: 'weight', label: 'Peso', unit: 'kg', group: 'Signos vitales y medidas', decimals: 1 },
  { key: 'bmi', label: 'IMC', unit: 'kg/m²', group: 'Signos vitales y medidas', low: 18.5, high: 24.9, auto: true, decimals: 1 },
  { key: 'waist', label: 'Cintura', unit: 'cm', group: 'Signos vitales y medidas', high: 102, highF: 88, ref: 'H ≤ 102 · M ≤ 88', decimals: 0 },
  { key: 'capglu', label: 'Glucemia capilar', unit: 'mg/dL', group: 'Signos vitales y medidas', low: 70, high: 180, ref: '70–180', decimals: 0 },
  { key: 'sat', label: 'Saturación O₂', unit: '%', group: 'Signos vitales y medidas', low: 94, ref: '≥ 94', decimals: 0 },
];
export const ALL_DEFS: Record<string, LabDef> = Object.fromEntries([...LAB_DEFS, ...VITAL_DEFS].map(d => [d.key, d]));

/** Metas propias de un paciente: reemplazan la referencia general para los colores. */
export type Targets = Record<string, { low?: number; high?: number; label?: string }>;
export interface PatientTargets { values: Targets; editedAt?: string }

/** Metas que se ofrecen con un toque (el médico puede escribir otras). */
export const TARGET_PRESETS: { key: string; options: { label: string; low?: number; high?: number }[] }[] = [
  { key: 'pas', options: [{ label: '< 140', high: 139 }, { label: '< 130', high: 129 }, { label: '< 120', high: 119 }] },
  { key: 'pad', options: [{ label: '< 90', high: 89 }, { label: '< 80', high: 79 }] },
  { key: 'hba1c', options: [{ label: '< 6,5', high: 6.4 }, { label: '< 7', high: 6.9 }, { label: '< 8', high: 7.9 }] },
  { key: 'ldl', options: [{ label: '< 116', high: 115 }, { label: '< 100', high: 99 }, { label: '< 70', high: 69 }, { label: '< 55', high: 54 }] },
  { key: 'glu', options: [{ label: '70–100', low: 70, high: 100 }, { label: '80–130', low: 80, high: 130 }] },
  { key: 'capglu', options: [{ label: '80–130', low: 80, high: 130 }, { label: '70–180', low: 70, high: 180 }] },
  { key: 'weight', options: [] },
  { key: 'waist', options: [] },
  { key: 'egfr', options: [] },
  { key: 'acr', options: [{ label: '< 30', high: 29 }] },
];

/** Un laboratorio cargado aparte de la consulta, con su fecha de toma. */
export interface LabResult {
  id: string;
  date: string;                      // aaaa-mm-dd: fecha de la toma de muestra
  values: Record<string, string>;    // clave de LAB_DEFS -> valor escrito
  lab?: string;                      // nombre del laboratorio
  note?: string;
  /** Análisis que no están en la lista (ej. serologías, orina): se guardan tal cual. */
  extra?: { name: string; value: string; unit?: string }[];
  attachmentIds?: string[];          // foto(s) o PDF del informe
  source?: 'carga' | 'foto';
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
  for (const r of results) put(r.date, r.values, r.source === 'foto' ? 'Foto' : 'Carga', r.id);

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
export function limits(d: LabDef, gender?: string, targets?: Targets): { low?: number; high?: number } {
  const t = targets?.[d.key];
  if (t && (t.low !== undefined || t.high !== undefined)) return { low: t.low, high: t.high };
  const f = gender === 'F';
  return { low: f && d.lowF !== undefined ? d.lowF : d.low, high: f && d.highF !== undefined ? d.highF : d.high };
}
export function level(d: LabDef, v: number | undefined, gender?: string, targets?: Targets): Level {
  if (v === undefined) return 'none';
  const { low, high } = limits(d, gender, targets);
  if (low === undefined && high === undefined) return 'none';
  if (low !== undefined && v < low) return v >= low * 0.85 ? 'near' : 'far';
  if (high !== undefined && v > high) return v <= high * 1.15 ? 'near' : 'far';
  return 'ok';
}
/** true si el paciente tiene meta propia para este análisis. */
export function hasTarget(d: LabDef, targets?: Targets): boolean {
  const t = targets?.[d.key];
  return !!t && (t.low !== undefined || t.high !== undefined);
}
/** Texto de una meta propia: el de la opción elegida (ej. "< 130") o el rango escrito a mano. */
export function targetText(t: { low?: number; high?: number; label?: string }): string {
  if (t.label) return t.label;
  if (t.low !== undefined && t.high !== undefined) return `${fmt(t.low)}–${fmt(t.high)}`;
  if (t.high !== undefined) return `≤ ${fmt(t.high)}`;
  if (t.low !== undefined) return `≥ ${fmt(t.low)}`;
  return '';
}
export function refText(d: LabDef, gender?: string, targets?: Targets): string {
  if (hasTarget(d, targets)) return targetText(targets![d.key]);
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

// ---------------------------------------------------------------
// Signos vitales por fecha de atención
// ---------------------------------------------------------------
export function collectVitalColumns(p: Patient): LabColumn[] {
  type Row = { date: string; source: string; vals: Record<string, unknown>; height?: unknown };
  const rows: Row[] = [];
  // Lo anotado en casa va primero: si el mismo día hubo consulta, manda lo medido en la consulta.
  for (const d of homeVitalsByDate(p)) rows.push({ date: d.date, source: 'En casa', vals: d.vals });
  for (const h of p.history || []) {
    const v = h.vitals;
    if (!v) continue;
    rows.push({ date: displayToIso(h.date), source: 'Consulta', height: v.height,
      vals: { pas: v.bp_systolic, pad: v.bp_diastolic, pulse: v.pulse, weight: v.weight, waist: v.abdCircumference, capglu: v.glycemia, sat: v.satO2 } });
  }
  for (const a of p.admissions || []) {
    const v = a.entry?.vitals;
    if (!v) continue;
    const [s, d] = String(v.pa || '').split(/[/\-]/);
    rows.push({ date: displayToIso(a.date), source: 'Internación', height: a.entry?.research?.height,
      vals: { pas: s, pad: d, pulse: v.pulse, weight: v.weight, capglu: v.hgt, sat: v.so2 } });
  }
  // Examen médico laboral: sus signos también quedan en la ficha (solo los dictámenes guardados, no borradores).
  for (const e of p.occupationalHistory || []) {
    const v = e.vitals;
    if (!v || e.status === 'draft') continue;
    rows.push({ date: displayToIso(e.date), source: 'Laboral', height: v.height,
      vals: { pas: v.bp_systolic, pad: v.bp_diastolic, pulse: v.pulse, weight: v.weight } });
  }
  rows.sort((x, y) => x.date.localeCompare(y.date) || (x.source === 'En casa' ? -1 : 0) - (y.source === 'En casa' ? -1 : 0));
  const byDate = new Map<string, LabColumn>();
  let lastHeight: number | null = null;
  for (const r of rows) {
    if (!r.date) continue;
    const h = num(r.height);
    if (h) lastHeight = h;
    const col = byDate.get(r.date) || { date: r.date, values: {}, raw: {}, sources: [], resultIds: [] };
    let any = false;
    for (const [k, raw] of Object.entries(r.vals)) {
      const n = num(raw);
      if (n === null || n <= 0) continue;
      col.values[k] = n; col.raw[k] = String(raw).trim(); any = true;
    }
    const b = col.values.weight !== undefined ? bmi(col.values.weight, h || lastHeight) : null;
    if (b !== null && b > 8 && b < 90) { col.values.bmi = b; col.raw.bmi = String(b); }
    if (!any) continue;
    if (!col.sources.includes(r.source)) col.sources.push(r.source);
    byDate.set(r.date, col);
  }
  return [...byDate.values()];
}

/** Texto corto de un laboratorio («Hb 12,5 g/dL · Creatinina 1,1 mg/dL…») para la consulta o la internación. */
export function labSummary(r: Pick<LabResult, 'date' | 'values' | 'lab' | 'extra'>): string {
  const vals = LAB_DEFS.filter(d => r.values[d.key] !== undefined && String(r.values[d.key]).trim() !== '')
    .map(d => `${d.label} ${String(r.values[d.key]).replace('.', ',')}${d.unit ? ` ${d.unit}` : ''}`);
  const ex = (r.extra || []).map(x => `${x.name} ${x.value}${x.unit ? ` ${x.unit}` : ''}`);
  return `${shortDate(r.date)}${r.lab ? ` (${r.lab})` : ''}: ${[...vals, ...ex].join(' · ')}`;
}
