/**
 * Fichas por especialidad (pediatría, gineco-obstetricia, cirugía y gastroenterología).
 * Basadas en los formularios que mandó Ariel (29/11/2026), revisados y corregidos:
 * ver /mnt/project-files/careapp/especialidades/Revision_fichas_especialidades.md
 */
import type { Patient } from '../types/clinical';
import { antStatus } from './problemStatus';
import { dmyToIso } from '../utils/format';
import type { SpecialtyId } from '../config/specialties';

export type FVal = string | string[] | undefined;
export type FValues = Record<string, FVal>;

export interface FField {
  id: string;
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'date' | 'yesno' | 'choice' | 'multi';
  options?: string[];
  unit?: string;
  hint?: string;
  wide?: boolean;
  /** Se muestra solo si devuelve true. */
  when?: (v: FValues) => boolean;
  /** Marca roja: opciones que son señal de alarma. */
  alarm?: string[];
}
export interface FSection { title: string; note?: string; fields: FField[]; }
export type Tone = 'ok' | 'warn' | 'bad' | 'info';
export interface FComputed { label: string; value: string; tone: Tone; }

export interface SpecForm {
  id: string;
  specialties: SpecialtyId[];
  title: string;
  emoji: string;
  desc: string;
  sections: FSection[];
  /** Una sola por paciente (ej. datos del nacimiento) o una por vez/consulta. */
  single?: boolean;
  /** Columnas para la tabla de seguimiento (en orden). */
  columns?: string[];
  onlyFemale?: boolean;
  minAge?: number; maxAge?: number; // edad del paciente en años para mostrarla
  computed?: (v: FValues, p: Patient, all: SpecRecord[]) => FComputed[];
  summary?: (v: FValues) => string;
}

export interface SpecRecord {
  id: string;
  formId: string;
  date: string;        // aaaa-mm-dd
  values: FValues;
  placeId?: string;    // lugar donde se atendió ('personal' o id del membrete)
  createdAt: string;
  editedAt: string;    // la unión entre equipos usa este campo
  deleted?: boolean;
}

// ---------- utilidades ----------
const DAY = 86400000;
export const parseIso = (s?: FVal) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const fmt = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
const n = (x: FVal) => { const v = parseFloat(String(x ?? '').replace(',', '.')); return Number.isFinite(v) ? v : null; };
const has = (v: FVal, opt: string) => Array.isArray(v) ? v.includes(opt) : v === opt;
const weeksDays = (days: number) => `${Math.floor(days / 7)} sem ${Math.round(days % 7)} d`;

/** Edad gestacional (días) a una fecha, con corrección por ecografía del 1er trimestre. */
export function gestationalDays(preg: FValues, at: Date): { days: number; by: string; fpp: Date } | null {
  const fum = parseIso(preg.fum);
  const eco = parseIso(preg.eco_fecha);
  const ecoDays = (n(preg.eco_sem) ?? NaN) * 7 + (n(preg.eco_dias) ?? 0);
  let byFum: number | null = fum ? (at.getTime() - fum.getTime()) / DAY : null;
  let byEco: number | null = eco && Number.isFinite(ecoDays) ? ecoDays + (at.getTime() - eco.getTime()) / DAY : null;
  if (byFum === null && byEco === null) return null;
  // Regla ACOG/SOGC simplificada: si la eco antes de las 14 semanas difiere > 7 días de la FUM (o FUM dudosa), manda la eco.
  let use: 'fum' | 'eco' = byFum !== null ? 'fum' : 'eco';
  if (byFum !== null && byEco !== null && eco && fum) {
    const fumAtEco = (eco.getTime() - fum.getTime()) / DAY;
    const diff = Math.abs(fumAtEco - ecoDays);
    const limit = ecoDays < 63 ? 5 : 7;
    if (preg.fum_segura === 'Dudosa' || (ecoDays < 98 && diff > limit)) use = 'eco';
  }
  const days = use === 'fum' ? byFum! : byEco!;
  const fpp = new Date(at.getTime() + (280 - days) * DAY);
  return { days, by: use === 'fum' ? 'por FUM' : 'por ecografía', fpp };
}

// ---------- PEDIATRÍA ----------
const PED_NACIMIENTO: SpecForm = {
  id: 'ped-nacimiento', specialties: ['pediatria'], single: true, maxAge: 18, emoji: '👶',
  title: 'Embarazo, parto y recién nacido',
  desc: 'Como en la Libreta del Niño y la Niña (MSPBS 2024): datos del nacimiento, tamizajes y alimentación al alta.',
  sections: [
    { title: 'Embarazo y parto', fields: [
      { id: 'gesta_n', label: 'Número de embarazo', kind: 'number' },
      { id: 'controles', label: 'Controles prenatales', kind: 'number' },
      { id: 'unico', label: 'Embarazo único', kind: 'yesno' },
      { id: 'pat_emb', label: 'Patología en el embarazo', kind: 'text', hint: 'Vacío = no' },
      { id: 'vdrl_mat', label: 'VDRL materna', kind: 'choice', options: ['No reactiva', 'Reactiva — tratada', 'Reactiva — no tratada', 'Sin dato'], alarm: ['Reactiva — no tratada', 'Sin dato'] },
      { id: 'vih_mat', label: 'VIH materno', kind: 'choice', options: ['No reactivo', 'Reactivo', 'Sin dato'], alarm: ['Reactivo', 'Sin dato'] },
      { id: 'vac_mat', label: 'Vacunas de la madre', kind: 'multi', options: ['Tdpa', 'Influenza', 'VSR', 'Td'] },
      { id: 'parto', label: 'Parto', kind: 'choice', options: ['Vaginal institucional', 'Cesárea', 'Domiciliario / otro'] },
    ] },
    { title: 'Recién nacido', fields: [
      { id: 'eg', label: 'Edad gestacional', kind: 'number', unit: 'semanas' },
      { id: 'peso', label: 'Peso al nacer', kind: 'number', unit: 'g' },
      { id: 'talla', label: 'Talla', kind: 'number', unit: 'cm' },
      { id: 'pc', label: 'Perímetro cefálico', kind: 'number', unit: 'cm' },
      { id: 'apgar1', label: 'Apgar 1º min', kind: 'number' },
      { id: 'apgar5', label: 'Apgar 5º min', kind: 'number' },
      { id: 'reanim', label: 'Reanimación', kind: 'yesno' },
      { id: 'grupo', label: 'Grupo y Rh', kind: 'text' },
      { id: 'coombs', label: 'Coombs directo', kind: 'choice', options: ['Negativo', 'Positivo', 'No hecho'] },
      { id: 'malform', label: 'Malformaciones', kind: 'text', hint: 'Vacío = no' },
    ] },
    { title: 'Tamizajes', note: 'Test del piecito: TSH y fenilalanina (ley 2138/03). Otoemisiones a todos los recién nacidos.', fields: [
      { id: 'piecito', label: 'Test del piecito', kind: 'choice', options: ['Normal', 'Alterado', 'Pendiente', 'No hecho'], alarm: ['Alterado', 'No hecho'] },
      { id: 'oea', label: 'Otoemisiones acústicas', kind: 'choice', options: ['Pasa ambos oídos', 'No pasa (repetir / PEAT)', 'Pendiente', 'No hecho'], alarm: ['No pasa (repetir / PEAT)', 'No hecho'] },
      { id: 'rojo', label: 'Reflejo rojo', kind: 'choice', options: ['Presente bilateral', 'Ausente o asimétrico', 'No hecho'], alarm: ['Ausente o asimétrico'] },
      { id: 'cardio', label: 'Oximetría (cardiopatía congénita)', kind: 'choice', options: ['Normal', 'Alterada', 'No hecha'], alarm: ['Alterada'] },
    ] },
    { title: 'Alta', fields: [
      { id: 'peso_alta', label: 'Peso de egreso', kind: 'number', unit: 'g' },
      { id: 'alim', label: 'Alimentación al alta', kind: 'choice', options: ['Lactancia materna exclusiva', 'Mixta', 'Fórmula'] },
    ] },
  ],
  computed: v => {
    const out: FComputed[] = [];
    const eg = n(v.eg), peso = n(v.peso);
    if (eg !== null && eg < 37) out.push({ label: 'Prematuro', value: `${eg} sem: usar edad corregida hasta los 24 meses (Fenton hasta 50 sem)`, tone: 'warn' });
    if (eg !== null && (eg < 32 || (peso !== null && peso < 1500))) out.push({ label: 'Retina', value: 'Control oftalmológico de retinopatía del prematuro', tone: 'bad' });
    if (peso !== null && peso < 2500) out.push({ label: 'Bajo peso', value: `${peso} g`, tone: 'warn' });
    if (n(v.apgar5) !== null && n(v.apgar5)! < 7) out.push({ label: 'Apgar 5º < 7', value: 'Riesgo: seguimiento del neurodesarrollo y audición', tone: 'warn' });
    return out;
  },
};

// ---------- GINECOLOGÍA Y OBSTETRICIA ----------
const GIN_FICHA: SpecForm = {
  id: 'gin-ficha', specialties: ['gineco'], onlyFemale: true, minAge: 10, emoji: '🌸',
  title: 'Ficha ginecológica',
  desc: 'Antecedentes gineco-obstétricos, tamizaje de cáncer de cuello y mama, examen y plan.',
  columns: ['motivo', 'fum', 'formula', 'pap_fecha'],
  sections: [
    { title: 'Motivo', fields: [
      { id: 'motivo', label: 'Motivo de consulta', kind: 'multi', wide: true, options: ['Control anual / PAP', 'Control prenatal / sospecha de embarazo', 'Anticoncepción', 'Sangrado uterino anormal', 'Dolor pélvico', 'Flujo / prurito / ardor', 'Dolor o nódulo mamario', 'Climaterio / sofocos', 'Dispareunia', 'Infertilidad'] },
    ] },
    { title: 'Antecedentes gineco-obstétricos', fields: [
      { id: 'menarca', label: 'Menarca', kind: 'number', unit: 'años' },
      { id: 'ritmo', label: 'Ritmo menstrual', kind: 'text', hint: 'ej.: 5/28' },
      { id: 'fum', label: 'FUM', kind: 'date' },
      { id: 'fum_segura', label: '¿FUM segura?', kind: 'choice', options: ['Segura', 'Dudosa'] },
      { id: 'ivsa', label: 'Inicio de vida sexual', kind: 'number', unit: 'años' },
      { id: 'mac', label: 'Método anticonceptivo', kind: 'choice', options: ['Ninguno', 'Preservativo', 'Oral combinado', 'Solo progestágeno', 'Inyectable', 'Implante', 'DIU cobre', 'DIU hormonal', 'Ligadura', 'Otro'] },
      { id: 'g', label: 'Gestas', kind: 'number' }, { id: 'p', label: 'Partos', kind: 'number' }, { id: 'c', label: 'Cesáreas', kind: 'number' },
      { id: 'a', label: 'Abortos', kind: 'number' }, { id: 'e', label: 'Ectópicos', kind: 'number' }, { id: 'hv', label: 'Hijos vivos', kind: 'number' },
      { id: 'compl_prev', label: 'Complicaciones obstétricas previas', kind: 'multi', wide: true, options: ['Preeclampsia', 'Diabetes gestacional', 'Parto prematuro', 'Hemorragia posparto', 'RCIU', 'Muerte fetal'] },
    ] },
    { title: 'Tamizaje', note: 'Cuello: OMS 2021 recomienda test de VPH cada 5 años desde los 30 (cada 3 años si solo PAP desde los 25). Mama: mamografía según edad y riesgo.', fields: [
      { id: 'pap_fecha', label: 'Último PAP', kind: 'date' },
      { id: 'pap_res', label: 'Resultado', kind: 'choice', options: ['Normal (NILM)', 'ASC-US', 'LSIL', 'HSIL / ASC-H', 'AGC', 'Sin dato'], alarm: ['HSIL / ASC-H', 'AGC'] },
      { id: 'vph_fecha', label: 'Último test de VPH', kind: 'date' },
      { id: 'vph_res', label: 'VPH', kind: 'choice', options: ['Negativo', 'Positivo 16/18', 'Positivo otros', 'Sin dato'], alarm: ['Positivo 16/18'] },
      { id: 'mama_fecha', label: 'Última mamografía / eco mamaria', kind: 'date' },
      { id: 'birads', label: 'BI-RADS', kind: 'choice', options: ['0', '1', '2', '3', '4', '5', '6'], alarm: ['0', '4', '5', '6'] },
      { id: 'vac_vph', label: 'Vacuna VPH', kind: 'yesno' },
    ] },
    { title: 'Examen y plan', fields: [
      { id: 'mamas', label: 'Mamas y axilas', kind: 'text', wide: true },
      { id: 'genitales', label: 'Genitales / especuloscopia / tacto bimanual', kind: 'textarea', wide: true },
      { id: 'plan', label: 'Plan, estudios y próximo control', kind: 'textarea', wide: true },
    ] },
  ],
  summary: v => [v.g !== undefined && `G${v.g ?? 0} P${v.p ?? 0} C${v.c ?? 0} A${v.a ?? 0}`].filter(Boolean).join(' '),
  computed: (v, p) => {
    const out: FComputed[] = [];
    const now = Date.now();
    const pap = parseIso(v.pap_fecha), vph = parseIso(v.vph_fecha);
    const last = [pap, vph].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0];
    const age = p.birthDate ? Math.floor((now - parseIso(p.birthDate)!.getTime()) / (365.25 * DAY)) : null;
    if (age !== null && age >= 25 && age <= 65) {
      const years = last ? (now - last.getTime()) / (365.25 * DAY) : null;
      const limit = vph ? 5 : 3;
      if (years === null) out.push({ label: 'Tamizaje de cuello', value: 'sin dato', tone: 'warn' });
      else out.push({ label: 'Tamizaje de cuello', value: years > limit ? `vencido (hace ${years.toFixed(1)} años)` : `al día (hace ${years.toFixed(1)} años)`, tone: years > limit ? 'bad' : 'ok' });
    }
    if (has(v.pap_res, 'HSIL / ASC-H') || has(v.vph_res, 'Positivo 16/18')) out.push({ label: 'Cuello', value: 'Indicar colposcopia', tone: 'bad' });
    if (['0', '4', '5'].includes(String(v.birads))) out.push({ label: 'Mama', value: v.birads === '0' ? 'BI-RADS 0: completar estudios' : 'BI-RADS 4–5: biopsia', tone: 'bad' });
    const fum = parseIso(v.fum);
    if (fum) { const d = (now - fum.getTime()) / DAY; if (d > 35 && d < 300 && has(v.motivo, 'Control prenatal / sospecha de embarazo')) out.push({ label: 'Por FUM', value: weeksDays(d), tone: 'info' }); }
    return out;
  },
};

const OBS_EMBARAZO: SpecForm = {
  id: 'obs-embarazo', specialties: ['gineco'], onlyFemale: true, minAge: 10, emoji: '🤰',
  title: 'Embarazo actual (carné perinatal)',
  desc: 'FUM, eco del 1er trimestre, edad gestacional y fecha probable de parto, riesgo, vacunas y serologías por trimestre.',
  columns: ['fum', 'riesgo'],
  sections: [
    { title: 'Edad gestacional', fields: [
      { id: 'fum', label: 'FUM', kind: 'date' },
      { id: 'fum_segura', label: '¿FUM segura?', kind: 'choice', options: ['Segura', 'Dudosa'] },
      { id: 'eco_fecha', label: 'Fecha de la eco más temprana', kind: 'date' },
      { id: 'eco_sem', label: 'EG por eco: semanas', kind: 'number' },
      { id: 'eco_dias', label: 'días', kind: 'number' },
      { id: 'multiple', label: 'Embarazo', kind: 'choice', options: ['Único', 'Gemelar', 'Múltiple (3 o más)'] },
      { id: 'peso_previo', label: 'Peso previo', kind: 'number', unit: 'kg' },
      { id: 'talla', label: 'Talla', kind: 'number', unit: 'm' },
    ] },
    { title: 'Riesgo', fields: [
      { id: 'riesgo', label: 'Riesgo obstétrico', kind: 'choice', options: ['Bajo', 'Alto'], alarm: ['Alto'] },
      { id: 'factores', label: 'Factores', kind: 'multi', wide: true, options: ['Preeclampsia previa', 'HTA crónica', 'Diabetes previa', 'Enfermedad renal', 'Autoinmune (LES, SAF)', 'Gemelar', 'Primigesta', 'IMC > 30', 'Edad ≥ 35 / ≤ 15', 'Fertilización asistida', 'Cesárea anterior', 'Rh negativo'] },
    ] },
    { title: 'Suplementos, prevención y vacunas', note: 'AAS 150 mg de noche desde las 12–16 hasta las 36 semanas si hay 1 factor alto o 2 moderados de preeclampsia (FIGO / ISSHP). Anti-D a las 28 sem si Rh negativo con Coombs indirecto negativo.', fields: [
      { id: 'grupo', label: 'Grupo y Rh', kind: 'text' },
      { id: 'coombs', label: 'Coombs indirecto', kind: 'choice', options: ['Negativo', 'Positivo', 'No corresponde'], alarm: ['Positivo'] },
      { id: 'antid', label: 'Anti-D 28 semanas', kind: 'choice', options: ['Sí', 'No', 'No corresponde'] },
      { id: 'hierro', label: 'Hierro + ácido fólico', kind: 'yesno' },
      { id: 'aas', label: 'AAS 150 mg', kind: 'choice', options: ['Sí', 'No', 'No indicado'] },
      { id: 'calcio', label: 'Calcio (si baja ingesta)', kind: 'choice', options: ['Sí', 'No', 'No indicado'] },
      { id: 'tdpa', label: 'Tdpa (desde 20 sem)', kind: 'date' },
      { id: 'flu', label: 'Influenza', kind: 'date' },
      { id: 'vsr', label: 'VSR (según país)', kind: 'date', hint: 'Abrysvo: 32–36 sem (FDA); 24–36 sem (EMA). Seguir el calendario nacional.' },
    ] },
    { title: '1er trimestre', fields: [
      { id: 't1_hb', label: 'Hb', kind: 'number', unit: 'g/dL' },
      { id: 't1_glu', label: 'Glucemia en ayunas', kind: 'number', unit: 'mg/dL' },
      { id: 't1_vih', label: 'VIH', kind: 'choice', options: ['NR', 'R'], alarm: ['R'] },
      { id: 't1_vdrl', label: 'Sífilis', kind: 'choice', options: ['NR', 'R'], alarm: ['R'] },
      { id: 't1_hbsag', label: 'HBsAg', kind: 'choice', options: ['Neg', 'Pos'], alarm: ['Pos'] },
      { id: 't1_hcv', label: 'Hepatitis C', kind: 'choice', options: ['Neg', 'Pos', 'No hecho'], alarm: ['Pos'] },
      { id: 't1_chagas', label: 'Chagas', kind: 'choice', options: ['Neg', 'Pos'], alarm: ['Pos'] },
      { id: 't1_toxo', label: 'Toxoplasmosis', kind: 'choice', options: ['IgG+ (inmune)', 'IgG– IgM– (susceptible)', 'IgM+'], alarm: ['IgM+'] },
      { id: 't1_orina', label: 'Urocultivo', kind: 'choice', options: ['Neg', 'Pos'], alarm: ['Pos'] },
    ] },
    { title: '2º trimestre', fields: [
      { id: 't2_hb', label: 'Hb', kind: 'number', unit: 'g/dL' },
      { id: 't2_ptog0', label: 'PTOG 75 g (24–28 sem): 0 min', kind: 'number', unit: 'mg/dL' },
      { id: 't2_ptog60', label: '60 min', kind: 'number', unit: 'mg/dL' },
      { id: 't2_ptog120', label: '120 min', kind: 'number', unit: 'mg/dL' },
      { id: 't2_vih', label: 'VIH', kind: 'choice', options: ['NR', 'R'], alarm: ['R'] },
      { id: 't2_vdrl', label: 'Sífilis', kind: 'choice', options: ['NR', 'R'], alarm: ['R'] },
      { id: 't2_toxo', label: 'Toxo (si susceptible)', kind: 'choice', options: ['IgG– IgM–', 'Seroconversión'], alarm: ['Seroconversión'] },
    ] },
    { title: '3er trimestre', fields: [
      { id: 't3_hb', label: 'Hb', kind: 'number', unit: 'g/dL' },
      { id: 't3_vih', label: 'VIH', kind: 'choice', options: ['NR', 'R'], alarm: ['R'] },
      { id: 't3_vdrl', label: 'Sífilis', kind: 'choice', options: ['NR', 'R'], alarm: ['R'] },
      { id: 't3_hbsag', label: 'HBsAg', kind: 'choice', options: ['Neg', 'Pos'], alarm: ['Pos'] },
      { id: 't3_toxo', label: 'Toxo (si susceptible)', kind: 'choice', options: ['IgG– IgM–', 'Seroconversión'], alarm: ['Seroconversión'] },
      { id: 't3_egb', label: 'Estreptococo B (36–37+6 sem)', kind: 'choice', options: ['Neg', 'Pos'], alarm: ['Pos'], hint: 'ACOG 2020: hisopado entre 36+0 y 37+6 semanas.' },
    ] },
  ],
  computed: (v, p) => {
    const out: FComputed[] = [];
    const g = gestationalDays(v, new Date());
    if (g && g.days >= 0 && g.days < 310) {
      out.push({ label: 'Hoy', value: `${weeksDays(g.days)} (${g.by})`, tone: 'info' });
      out.push({ label: 'Fecha probable de parto', value: fmt(g.fpp), tone: 'info' });
      const w = g.days / 7;
      if (w >= 24 && w < 29 && v.t2_ptog0 === undefined) out.push({ label: 'Toca', value: 'PTOG 75 g (24–28 sem)', tone: 'warn' });
      if (w >= 20 && !v.tdpa) out.push({ label: 'Toca', value: 'Vacuna Tdpa', tone: 'warn' });
      if (w >= 36 && w < 38 && !v.t3_egb) out.push({ label: 'Toca', value: 'Hisopado de estreptococo B', tone: 'warn' });
      if (w >= 28 && /-|neg/i.test(String(v.grupo || '')) && v.coombs === 'Negativo' && v.antid !== 'Sí') out.push({ label: 'Rh negativo', value: 'Anti-D a las 28 semanas', tone: 'warn' });
      if (w >= 41) out.push({ label: 'Atención', value: '41 semanas o más: evaluar inducción', tone: 'bad' });
    }
    const age = p.birthDate ? (Date.now() - parseIso(p.birthDate)!.getTime()) / (365.25 * DAY) : null;
    if (age !== null && (age < 15 || age >= 35)) out.push({ label: 'Edad materna', value: `${Math.floor(age)} años: factor de riesgo`, tone: 'warn' });
    const pp = n(v.peso_previo), t = n(v.talla);
    if (pp && t) { const imc = pp / (t * t); out.push({ label: 'IMC previo', value: imc.toFixed(1), tone: imc >= 30 || imc < 18.5 ? 'warn' : 'ok' }); }
    // Diabetes gestacional (IADPSG): ayunas ≥ 92, 1 h ≥ 180, 2 h ≥ 153. Diabetes franca: ayunas ≥ 126.
    const g0 = n(v.t1_glu);
    if (g0 !== null && g0 >= 126) out.push({ label: 'Glucemia', value: 'Ayunas ≥ 126: diabetes franca', tone: 'bad' });
    else if (g0 !== null && g0 >= 92) out.push({ label: 'Glucemia', value: 'Ayunas 92–125: diabetes gestacional', tone: 'bad' });
    const p0 = n(v.t2_ptog0), p60 = n(v.t2_ptog60), p120 = n(v.t2_ptog120);
    if ((p0 ?? 0) >= 92 || (p60 ?? 0) >= 180 || (p120 ?? 0) >= 153) out.push({ label: 'PTOG', value: 'Diabetes gestacional (IADPSG)', tone: 'bad' });
    for (const k of ['t1_hb', 't2_hb', 't3_hb']) { const hb = n(v[k]); if (hb !== null && hb < (k === 't2_hb' ? 10.5 : 11)) { out.push({ label: 'Anemia', value: `Hb ${hb} g/dL`, tone: 'warn' }); break; } }
    if (['t1_vdrl', 't2_vdrl', 't3_vdrl'].some(k => v[k] === 'R')) out.push({ label: 'Sífilis', value: 'Reactiva: tratar a la gestante y a la pareja', tone: 'bad' });
    if (['t1_vih', 't2_vih', 't3_vih'].some(k => v[k] === 'R')) out.push({ label: 'VIH', value: 'Reactivo: confirmar y derivar (prevención de transmisión vertical)', tone: 'bad' });
    return out;
  },
};

const OBS_CONTROL: SpecForm = {
  id: 'obs-control', specialties: ['gineco'], onlyFemale: true, minAge: 10, emoji: '📅',
  title: 'Control prenatal',
  desc: 'Una fila por consulta: semanas (se calculan solas), peso, presión, altura uterina, latidos fetales y signos de alarma.',
  columns: ['_eg', 'peso', 'pa', 'au', 'lcf', 'mov', 'edema', 'proximo'],
  sections: [
    { title: 'Control', fields: [
      { id: 'peso', label: 'Peso', kind: 'number', unit: 'kg' },
      { id: 'pa', label: 'Presión arterial', kind: 'text', unit: 'mmHg', hint: 'ej.: 120/80' },
      { id: 'au', label: 'Altura uterina', kind: 'number', unit: 'cm' },
      { id: 'pres', label: 'Presentación', kind: 'choice', options: ['Cefálica', 'Pelviana', 'Transversa', 'No evaluable'] },
      { id: 'lcf', label: 'Latidos fetales', kind: 'number', unit: 'lpm' },
      { id: 'mov', label: 'Movimientos fetales', kind: 'choice', options: ['Presentes', 'Disminuidos', 'Ausentes', 'Aún no'], alarm: ['Disminuidos', 'Ausentes'] },
      { id: 'edema', label: 'Edema', kind: 'choice', options: ['No', '+', '++', '+++'] },
      { id: 'prot', label: 'Proteinuria (tira)', kind: 'choice', options: ['Neg', 'Trazas', '+', '++ o más'], alarm: ['++ o más'] },
      { id: 'alarma', label: 'Signos de alarma', kind: 'multi', wide: true, options: ['Sangrado genital', 'Pérdida de líquido', 'Cefalea intensa', 'Visión borrosa / escotomas', 'Dolor epigástrico', 'Contracciones < 37 sem', 'Fiebre'], alarm: ['Sangrado genital', 'Pérdida de líquido', 'Cefalea intensa', 'Visión borrosa / escotomas', 'Dolor epigástrico', 'Contracciones < 37 sem', 'Fiebre'] },
      { id: 'educ', label: 'Se explicaron los signos de alarma', kind: 'yesno' },
      { id: 'conducta', label: 'Conducta', kind: 'textarea', wide: true },
      { id: 'proximo', label: 'Próxima cita', kind: 'date' },
    ] },
  ],
  computed: (v, _p, all) => {
    const out: FComputed[] = [];
    const preg = latestPregnancy(all);
    const at = parseIso(v._date) || new Date();
    const g = preg ? gestationalDays(preg.values, at) : null;
    if (g) out.push({ label: 'Edad gestacional', value: weeksDays(g.days), tone: 'info' });
    const m = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(String(v.pa || ''));
    if (m) {
      const s = +m[1], d = +m[2];
      if (s >= 160 || d >= 110) out.push({ label: 'Presión', value: `${s}/${d}: hipertensión severa, derivar con urgencia`, tone: 'bad' });
      else if (s >= 140 || d >= 90) out.push({ label: 'Presión', value: `${s}/${d}: hipertensión${g && g.days >= 140 ? ' (≥ 20 sem: descartar preeclampsia)' : ''}`, tone: 'bad' });
    }
    const lcf = n(v.lcf);
    if (lcf !== null && (lcf < 110 || lcf > 160)) out.push({ label: 'Latidos fetales', value: `${lcf} lpm: fuera de 110–160`, tone: 'bad' });
    const au = n(v.au);
    if (au !== null && g && g.days >= 168 && g.days <= 280) { const w = g.days / 7; if (Math.abs(au - w) > 3) out.push({ label: 'Altura uterina', value: `${au} cm a las ${Math.floor(w)} sem: ${au < w ? 'menor' : 'mayor'} de lo esperado (±3 cm): pedir eco`, tone: 'warn' }); }
    return out;
  },
};

export function latestPregnancy(all: SpecRecord[]): SpecRecord | undefined {
  return all.filter(r => r.formId === 'obs-embarazo' && !r.deleted).sort((a, b) => b.date.localeCompare(a.date))[0];
}
const PREGNANT_DX = { code: /^(O(?!0[0-8]|8|9[0-2])|Z3[3-5])/i, name: /embaraz|gestante|gestacional|gravidez|gr[aá]vida/i };
/** Parto, puerperio o embarazo que terminó. */
const ENDED_DX = /^(O(0[0-8]|8|9[0-2])|Z3[79])/i;
/**
 * ¿Cursa un embarazo ahora? Mira la ficha obstétrica, los diagnósticos de los últimos 300 días y la ficha previa.
 * Sirve para NO poner metas generales de adulto: ante la duda responde que sí y el médico escribe las metas.
 */
export const isPregnant = (p: Patient): boolean => {
  if (p.gender === 'M') return false;
  const preg = latestPregnancy((p.specForms || []).filter(r => !r.deleted));
  const g = preg ? gestationalDays(preg.values, new Date()) : null;
  if (g && g.days >= 0 && g.days < 310) return true;
  const is = (d: { code?: string; name?: string }, r: typeof PREGNANT_DX) => (d.code ? r.code.test(d.code) : r.name.test(d.name || ''));
  const visits = (p.history || []).map(h => ({ iso: dmyToIso(h.date) || '', dx: h.diagnoses || [] }));
  const ended = visits.filter(v => v.dx.some(d => ENDED_DX.test(d.code || ''))).map(v => v.iso).sort().at(-1) || '';
  const from = new Date(Date.now() - 300 * DAY).toISOString().slice(0, 10);
  const current = (iso: string) => iso >= from && iso > ended;
  return visits.some(v => current(v.iso) && v.dx.some(d => is(d, PREGNANT_DX)))
    || (!ended && (p.structuredAntecedents || []).some(a => antStatus(a) === 'activo' && is(a, PREGNANT_DX)))
    || (p.intakes || []).some(i => i.pregnant === 'si' && current((i.receivedAt || '').slice(0, 10)));
};


/** Remedios a revisar antes de un procedimiento (ESGE/BSG 2021, ACC/AHA 2024, guía multisocietaria GLP-1 2024). */
export const PREOP_MEDS = ['Aspirina', 'Clopidogrel / prasugrel / ticagrelor', 'Warfarina / acenocumarol', 'Rivaroxabán / apixabán / edoxabán', 'Dabigatrán', 'Heparina de bajo peso', 'Semaglutida / liraglutida / tirzepatida (GLP-1)', 'Dapagliflozina / empagliflozina (SGLT2)', 'Insulina', 'Corticoides crónicos', 'AINEs'];
export function medAdvice(o: { meds: string[]; high: boolean; stent?: boolean; valvula?: boolean; clcr?: number | null; surgery?: boolean }): FComputed[] {
  const out: FComputed[] = [];
  const { meds, high } = o;
  const clcr = o.clcr ?? null;
  if (meds.includes('Clopidogrel / prasugrel / ticagrelor')) out.push({ label: 'P2Y12', value: high ? (o.stent ? 'Stent < 12 meses: NO suspender sin el cardiólogo; diferir si se puede' : 'Suspender antes: clopidogrel 5 días, ticagrelor 3 a 5, prasugrel 7; seguir con aspirina si la toma') : 'Procedimiento de bajo riesgo: continuar', tone: high ? 'bad' : 'ok' });
  if (meds.includes('Aspirina')) out.push({ label: 'Aspirina', value: high && o.surgery && !o.stent ? 'En prevención primaria se puede suspender 7 días; en secundaria, continuar' : 'Continuar en general', tone: 'info' });
  if (meds.includes('Warfarina / acenocumarol')) out.push({ label: 'Warfarina', value: high ? `Suspender 5 días antes y controlar RIN (< 1,5)${o.valvula ? '; riesgo trombótico alto: puente con heparina' : ''}` : 'Bajo riesgo: continuar con RIN en rango terapéutico', tone: high ? 'bad' : 'ok' });
  if (meds.includes('Rivaroxabán / apixabán / edoxabán')) out.push({ label: 'Anticoagulante directo', value: high ? `Última dosis 48 h antes${clcr !== null && clcr < 30 ? ' (ClCr < 30: 72 h)' : ''}` : 'Bajo riesgo: omitir solo la dosis de la mañana', tone: high ? 'bad' : 'ok' });
  if (meds.includes('Dabigatrán')) out.push({ label: 'Dabigatrán', value: high ? (clcr === null ? 'Suspender 48–96 h según función renal: cargue el ClCr' : clcr >= 50 ? 'Última dosis 48 h antes' : clcr >= 30 ? 'Última dosis 72 h antes' : 'ClCr < 30: 96 h, consultar') : 'Bajo riesgo: omitir la dosis de la mañana', tone: high ? 'bad' : 'ok' });
  if (meds.includes('Heparina de bajo peso')) out.push({ label: 'Heparina', value: 'Dosis profiláctica: última 12 h antes; dosis terapéutica: 24 h antes', tone: 'info' });
  if (meds.includes('Semaglutida / liraglutida / tirzepatida (GLP-1)')) out.push({ label: 'GLP-1', value: 'La mayoría sigue igual (guía multisocietaria 2024). Con riesgo alto de síntomas digestivos (está subiendo la dosis, dosis alta, náuseas o vómitos, estómago lento): dieta líquida 24 h antes y considerar saltear la dosis semanal previa. Si ese día tiene náuseas, vómitos o distensión, postergar', tone: 'warn' });
  if (meds.includes('Dapagliflozina / empagliflozina (SGLT2)')) out.push({ label: 'SGLT2', value: 'Suspender 3 días antes (ertugliflozina 4): cetoacidosis euglucémica', tone: 'warn' });
  if (meds.includes('Insulina')) out.push({ label: 'Insulina', value: 'La noche anterior, 75–80 % de la basal; el día del procedimiento, sin rápida en ayunas y control de glucemia', tone: 'info' });
  if (meds.includes('Corticoides crónicos')) out.push({ label: 'Corticoides', value: 'Evaluar dosis de estrés', tone: 'info' });
  if (meds.includes('AINEs')) out.push({ label: 'AINEs', value: 'Suspender 3–7 días antes en cirugía con riesgo de sangrado', tone: 'info' });
  return out;
}

// ---------- CIRUGÍA Y GASTROENTEROLOGÍA ----------
const CIR_HISTORIA: SpecForm = {
  id: 'cir-historia', specialties: ['cirugia', 'gastro'], emoji: '🩻',
  title: 'Historia digestiva y quirúrgica',
  desc: 'Síntomas digestivos, señales de alarma, antecedentes, examen de abdomen, pared y región anal.',
  columns: ['sintomas', 'alarma', 'dx'],
  sections: [
    { title: 'Síntomas', fields: [
      { id: 'sintomas', label: 'Síntomas', kind: 'multi', wide: true, options: ['Pirosis / regurgitación', 'Disfagia', 'Dispepsia / dolor epigástrico', 'Náuseas / vómitos', 'Cólico biliar', 'Ictericia / coluria / acolia', 'Dolor abdominal difuso', 'Distensión', 'Constipación', 'Diarrea', 'Bulto en pared o ingle', 'Dolor / prurito / prolapso anal'] },
      { id: 'alarma', label: 'Señales de alarma', kind: 'multi', wide: true, options: ['Hematemesis', 'Melena', 'Rectorragia / hematoquecia', 'Pérdida de peso involuntaria (> 5 % en 6–12 meses)', 'Anemia ferropénica', 'Masa palpable', 'Disfagia progresiva', 'Fiebre', 'Inicio de síntomas después de los 50 años'], alarm: ['Hematemesis', 'Melena', 'Rectorragia / hematoquecia', 'Pérdida de peso involuntaria (> 5 % en 6–12 meses)', 'Anemia ferropénica', 'Masa palpable', 'Disfagia progresiva', 'Fiebre', 'Inicio de síntomas después de los 50 años'] },
      { id: 'dolor', label: 'Dolor (inicio, localización, irradiación, intensidad, agravantes, atenuantes)', kind: 'textarea', wide: true },
    ] },
    { title: 'Antecedentes', fields: [
      { id: 'cirugias', label: 'Cirugías y endoscopías previas (año, hallazgos, mallas, complicaciones)', kind: 'textarea', wide: true },
      { id: 'fam', label: 'Familiares con', kind: 'multi', wide: true, options: ['Cáncer colorrectal', 'Pólipos', 'Cáncer gástrico', 'Cáncer de páncreas', 'Enfermedad inflamatoria intestinal', 'Celiaquía'] },
      { id: 'tabaco', label: 'Tabaco', kind: 'number', unit: 'paq/año' },
      { id: 'alcohol', label: 'Alcohol', kind: 'text' },
    ] },
    { title: 'Examen', fields: [
      { id: 'inspeccion', label: 'Inspección', kind: 'multi', options: ['Plano', 'Globoso', 'Cicatrices', 'Circulación colateral'] },
      { id: 'palpacion', label: 'Palpación', kind: 'multi', options: ['Blando y depresible', 'Defensa', 'Murphy +', 'Blumberg +', 'Hepatomegalia', 'Masa'], alarm: ['Defensa', 'Blumberg +'] },
      { id: 'rha', label: 'Ruidos', kind: 'choice', options: ['Normales', 'Aumentados', 'Disminuidos', 'Ausentes'] },
      { id: 'pared', label: 'Pared (reposo y Valsalva)', kind: 'multi', options: ['Sin defectos', 'Hernia epigástrica', 'Umbilical', 'Inguinal derecha', 'Inguinal izquierda', 'Crural', 'Eventración'] },
      { id: 'reductible', label: 'Reductible', kind: 'choice', options: ['Sí', 'No (atascada)', 'No corresponde'], alarm: ['No (atascada)'] },
      { id: 'tacto', label: 'Tacto rectal / anoscopia', kind: 'text', wide: true, hint: 'Tono, masas, sangre. Vacío = no indicado.' },
      { id: 'dx', label: 'Diagnóstico presuntivo', kind: 'text', wide: true },
      { id: 'plan', label: 'Plan, estudios y órdenes', kind: 'textarea', wide: true },
    ] },
  ],
  computed: (v, p) => {
    const out: FComputed[] = [];
    const alarms = Array.isArray(v.alarma) ? v.alarma : [];
    if (alarms.length) out.push({ label: 'Señales de alarma', value: `${alarms.length}: estudio endoscópico prioritario`, tone: 'bad' });
    if (has(v.reductible, 'No (atascada)')) out.push({ label: 'Hernia', value: 'No reductible: evaluar cirugía de urgencia', tone: 'bad' });
    const fam = Array.isArray(v.fam) ? v.fam : [];
    const age = p.birthDate ? (Date.now() - parseIso(p.birthDate)!.getTime()) / (365.25 * DAY) : null;
    if (fam.includes('Cáncer colorrectal') || fam.includes('Pólipos')) out.push({ label: 'Colon', value: 'Familiar con cáncer o pólipos: colonoscopia desde los 40 años (o 10 años antes del caso)', tone: 'warn' });
    else if (age !== null && age >= 45 && age <= 75) out.push({ label: 'Colon', value: 'Tamizaje de cáncer colorrectal desde los 45 años', tone: 'info' });
    return out;
  },
};

const CIR_PREOP: SpecForm = {
  id: 'cir-preop', specialties: ['cirugia', 'gastro', 'plastica'], emoji: '🛡️',
  title: 'Riesgo antes del procedimiento',
  desc: 'ASA, Lee (RCRI), Caprini, antitrombóticos y otros remedios a suspender, ayuno, lateralidad y consentimiento.',
  columns: ['procedimiento', 'asa', 'caprini'],
  sections: [
    { title: 'Procedimiento', fields: [
      { id: 'procedimiento', label: 'Procedimiento o cirugía', kind: 'text', wide: true },
      { id: 'fecha_proc', label: 'Fecha prevista', kind: 'date' },
      { id: 'riesgo_sangrado', label: 'Riesgo de sangrado del procedimiento', kind: 'choice', options: ['Bajo (endoscopía diagnóstica, biopsias)', 'Alto (polipectomía, esfinterotomía, cirugía)'] },
      { id: 'lado', label: 'Lateralidad', kind: 'choice', options: ['No corresponde', 'Derecha', 'Izquierda', 'Bilateral'] },
      { id: 'marcado', label: 'Sitio marcado con el paciente despierto', kind: 'yesno', when: v => !!v.lado && v.lado !== 'No corresponde' },
    ] },
    { title: 'Riesgo', fields: [
      { id: 'asa', label: 'ASA', kind: 'choice', options: ['I', 'II', 'III', 'IV', 'V'] },
      { id: 'urgencia', label: 'Urgencia (E)', kind: 'yesno' },
      { id: 'lee', label: 'Índice de Lee (RCRI): marque los que tiene', kind: 'multi', wide: true, options: ['Cirugía de alto riesgo (intraperitoneal, intratorácica o vascular suprainguinal)', 'Cardiopatía isquémica', 'Insuficiencia cardíaca', 'ACV o AIT', 'Diabetes con insulina', 'Creatinina > 2 mg/dL'] },
      { id: 'caprini', label: 'Caprini (puntos)', kind: 'number', hint: 'La calculadora de Caprini está en Calculadoras.' },
      { id: 'estudios', label: 'Estudios', kind: 'multi', options: ['Laboratorio', 'Coagulograma', 'ECG', 'Rx tórax', 'Ecografía', 'TAC', 'Riesgo cardiológico'] },
    ] },
    { title: 'Remedios', note: 'Guías ESGE/BSG 2021 y ACC/AHA 2024. La decisión final de suspender un antiagregante en un paciente con stent la toma con el cardiólogo.', fields: [
      { id: 'meds', label: 'Toma', kind: 'multi', wide: true, options: PREOP_MEDS },
      { id: 'stent', label: 'Stent coronario en los últimos 12 meses', kind: 'yesno' },
      { id: 'valvula', label: 'Válvula mecánica o TVP/TEP en los últimos 3 meses', kind: 'yesno' },
      { id: 'clcr', label: 'Clearance de creatinina', kind: 'number', unit: 'mL/min' },
    ] },
    { title: 'Preparación', fields: [
      { id: 'ayuno', label: 'Ayuno indicado', kind: 'choice', options: ['Sólidos 6–8 h, líquidos claros 2 h', 'Otro'] },
      { id: 'prep_colon', label: 'Preparación de colon', kind: 'text', when: v => /colon/i.test(String(v.procedimiento || '')) },
      { id: 'atb', label: 'Profilaxis antibiótica', kind: 'text' },
      { id: 'tev', label: 'Profilaxis tromboembólica', kind: 'choice', options: ['No necesita', 'Mecánica', 'Heparina', 'Mecánica + heparina'] },
      { id: 'consent', label: 'Consentimiento específico firmado', kind: 'yesno' },
      { id: 'anest', label: 'Consentimiento de anestesia', kind: 'yesno' },
    ] },
  ],
  computed: v => {
    const out: FComputed[] = [];
    const lee = Array.isArray(v.lee) ? v.lee.length : 0;
    if (v.lee !== undefined) out.push({ label: 'Lee (RCRI)', value: `${lee} punto${lee === 1 ? '' : 's'}: riesgo cardíaco ${['3,9 %', '6 %', '10,1 %', '15 % o más'][Math.min(lee, 3)]}`, tone: lee >= 2 ? 'bad' : lee === 1 ? 'warn' : 'ok' });
    const cap = n(v.caprini);
    if (cap !== null) out.push({ label: 'Caprini', value: cap < 1 ? 'Muy bajo: deambulación precoz' : cap <= 2 ? 'Bajo: profilaxis mecánica' : cap <= 4 ? 'Moderado: heparina o mecánica' : 'Alto: heparina + mecánica', tone: cap >= 5 ? 'bad' : cap >= 3 ? 'warn' : 'ok' });
    out.push(...medAdvice({ meds: Array.isArray(v.meds) ? v.meds : [], high: String(v.riesgo_sangrado || '').startsWith('Alto'), stent: v.stent === 'si', valvula: v.valvula === 'si', clcr: n(v.clcr), surgery: /cirug/i.test(String(v.procedimiento || '')) }));
    if (v.lado && v.lado !== 'No corresponde' && v.marcado !== 'si') out.push({ label: 'Lateralidad', value: 'Falta marcar el sitio', tone: 'bad' });
    if (v.consent === 'no') out.push({ label: 'Consentimiento', value: 'Falta el consentimiento específico', tone: 'bad' });
    return out;
  },
};

const GAS_ENDOSCOPIA: SpecForm = {
  id: 'gas-endoscopia', specialties: ['gastro', 'cirugia'], emoji: '🔬',
  title: 'Informe endoscópico y biopsias',
  desc: 'Equipo, sedación, preparación (Boston), hallazgos con clasificaciones, biopsias rotuladas y seguimiento de anatomía patológica.',
  columns: ['estudio', 'hallazgos', 'frascos', 'ap_estado'],
  sections: [
    { title: 'Estudio', fields: [
      { id: 'estudio', label: 'Estudio', kind: 'choice', options: ['VEDA', 'Colonoscopia total', 'Rectosigmoidoscopia', 'CPRE', 'Ligadura de várices', 'Otro'] },
      { id: 'indicacion', label: 'Indicación', kind: 'text', wide: true },
      { id: 'equipo', label: 'Equipo', kind: 'text' },
      { id: 'sedacion', label: 'Sedación', kind: 'text', hint: 'Fármacos y dosis, quién la administró' },
      { id: 'boston', label: 'Boston (0–9)', kind: 'number', when: v => /colon|recto/i.test(String(v.estudio || '')), hint: '≥ 6 y cada segmento ≥ 2 = adecuada' },
      { id: 'ciego', label: 'Llegó a ciego (foto de válvula y orificio apendicular)', kind: 'yesno', when: v => v.estudio === 'Colonoscopia total' },
      { id: 'retiro', label: 'Tiempo de retiro', kind: 'number', unit: 'min', when: v => v.estudio === 'Colonoscopia total' },
    ] },
    { title: 'Hallazgos', fields: [
      { id: 'hallazgos', label: 'Hallazgos por segmento', kind: 'textarea', wide: true },
      { id: 'la', label: 'Esofagitis (Los Ángeles)', kind: 'choice', options: ['No', 'A', 'B', 'C', 'D'] },
      { id: 'forrest', label: 'Úlcera (Forrest)', kind: 'choice', options: ['No', 'Ia', 'Ib', 'IIa', 'IIb', 'IIc', 'III'], alarm: ['Ia', 'Ib', 'IIa', 'IIb'] },
      { id: 'paris', label: 'Lesión (París)', kind: 'choice', options: ['No', '0-Ip', '0-Is', '0-IIa', '0-IIb', '0-IIc', '0-III'] },
      { id: 'polipos', label: 'Pólipos (número, tamaño, sitio)', kind: 'text', wide: true },
      { id: 'terapeutica', label: 'Terapéutica (hemostasia, polipectomía, ligadura…)', kind: 'text', wide: true },
      { id: 'compl', label: 'Complicaciones / tolerancia', kind: 'text', wide: true },
    ] },
    { title: 'Biopsias y anatomía patológica', note: 'Una biopsia sin resultado avisado al paciente es el error de seguimiento más grave en auditoría.', fields: [
      { id: 'frascos', label: 'Frascos rotulados', kind: 'number' },
      { id: 'sitios', label: 'Sitio de cada frasco (ej. 1 antro, 2 cuerpo — Sydney; 3 pólipo de ciego)', kind: 'textarea', wide: true },
      { id: 'hp', label: 'Test de ureasa', kind: 'choice', options: ['No hecho', 'Negativo', 'Positivo'] },
      { id: 'ap_estado', label: 'Anatomía patológica', kind: 'choice', options: ['Pendiente', 'Recibida', 'Avisada al paciente', 'No corresponde'] },
      { id: 'ap_fecha', label: 'Fecha de resultado', kind: 'date' },
      { id: 'ap_res', label: 'Resultado', kind: 'textarea', wide: true },
      { id: 'proximo', label: 'Próximo control endoscópico', kind: 'date' },
    ] },
  ],
  computed: v => {
    const out: FComputed[] = [];
    const fr = n(v.frascos) ?? 0;
    if (fr > 0 && (v.ap_estado === 'Pendiente' || !v.ap_estado)) {
      const d = parseIso(v._date);
      const days = d ? Math.floor((Date.now() - d.getTime()) / DAY) : 0;
      out.push({ label: 'Biopsia', value: `Pendiente hace ${days} días`, tone: days > 21 ? 'bad' : 'warn' });
    }
    if (v.ap_estado === 'Recibida') out.push({ label: 'Biopsia', value: 'Falta avisar el resultado al paciente', tone: 'bad' });
    const b = n(v.boston);
    if (b !== null && b < 6) out.push({ label: 'Preparación', value: `Boston ${b}: inadecuada, repetir en ≤ 1 año`, tone: 'warn' });
    const r = n(v.retiro);
    if (r !== null && r < 6) out.push({ label: 'Retiro', value: `${r} min: menos de 6`, tone: 'warn' });
    if (['Ia', 'Ib', 'IIa', 'IIb'].includes(String(v.forrest))) out.push({ label: 'Úlcera', value: `Forrest ${v.forrest}: alto riesgo de resangrado (IBP en dosis alta)`, tone: 'bad' });
    return out;
  },
};

export const SPEC_FORMS: SpecForm[] = [PED_NACIMIENTO, GIN_FICHA, OBS_EMBARAZO, OBS_CONTROL, CIR_HISTORIA, CIR_PREOP, GAS_ENDOSCOPIA];
export const SPEC_FORM_BY_ID: Record<string, SpecForm> = Object.fromEntries(SPEC_FORMS.map(f => [f.id, f]));

/** Avisos importantes del paciente (biopsias sin resultado, etc.) para mostrar arriba del panel. */
export function patientAlerts(records: SpecRecord[]): string[] {
  const out: string[] = [];
  for (const r of records) {
    if (r.deleted || r.formId !== 'gas-endoscopia') continue;
    const fr = n(r.values.frascos) ?? 0;
    if (fr > 0 && (!r.values.ap_estado || r.values.ap_estado === 'Pendiente')) out.push(`Biopsia del ${r.date.split('-').reverse().join('/')} sin resultado de anatomía patológica`);
    if (r.values.ap_estado === 'Recibida') out.push(`Resultado de biopsia del ${r.date.split('-').reverse().join('/')} sin avisar al paciente`);
  }
  return out;
}
