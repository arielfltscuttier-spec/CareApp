/**
 * Calculadoras médicas. Cada una indica a qué especialidades pertenece; el médico
 * elige sus especialidades y ve solo las suyas. Fórmulas estándar publicadas;
 * los resultados son orientativos y no reemplazan el juicio clínico.
 */

import { appLocale } from '../i18n';

export type Specialty = 'clinica' | 'uti' | 'cardio' | 'nefro' | 'gastro' | 'neumo' | 'obstetricia' | 'general';

export const SPECIALTIES: Array<[Specialty, string]> = [
  ['clinica', 'Clínica médica'],
  ['uti', 'Terapia intensiva / Internación'],
  ['cardio', 'Cardiología'],
  ['nefro', 'Nefrología'],
  ['gastro', 'Gastroenterología / Hepatología'],
  ['neumo', 'Neumología'],
  ['obstetricia', 'Ginecología y obstetricia'],
  ['general', 'Medicina general / familiar'],
];

export type Field =
  | { id: string; label: string; kind: 'number'; unit?: string; step?: number; placeholder?: string }
  | { id: string; label: string; kind: 'select'; options: Array<[string, string]> }
  | { id: string; label: string; kind: 'check'; points?: number }
  | { id: string; label: string; kind: 'date' };

export interface CalcResult {
  main: string;
  detail?: string;
  level?: 'ok' | 'warn' | 'bad';
}

export interface Calculator {
  id: string;
  name: string;
  short: string;
  specialties: Specialty[];
  fields: Field[];
  compute: (v: Record<string, any>) => CalcResult | null;
  note?: string;
}

const num = (x: any): number => {
  const n = parseFloat(String(x ?? '').replace(',', '.'));
  return isNaN(n) ? NaN : n;
};
const ok = (...xs: number[]) => xs.every(x => !isNaN(x));
const r1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('es-PY');
const r0 = (x: number) => Math.round(x).toLocaleString('es-PY');
const score = (v: Record<string, any>, fields: Field[]) =>
  fields.reduce((s, f) => s + (f.kind === 'check' && v[f.id] ? f.points ?? 1 : f.kind === 'select' ? num(v[f.id]) || 0 : 0), 0);

const SEX: Field = { id: 'sexo', label: 'Sexo', kind: 'select', options: [['M', 'Masculino'], ['F', 'Femenino']] };

function kdigo(g: number): string {
  if (g >= 90) return 'G1 (normal o alto)';
  if (g >= 60) return 'G2 (levemente disminuido)';
  if (g >= 45) return 'G3a (leve a moderado)';
  if (g >= 30) return 'G3b (moderado a severo)';
  if (g >= 15) return 'G4 (severamente disminuido)';
  return 'G5 (falla renal)';
}

const wellsTep: Field[] = [
  { id: 'a', label: 'Signos clínicos de TVP', kind: 'check', points: 3 },
  { id: 'b', label: 'TEP es el diagnóstico más probable', kind: 'check', points: 3 },
  { id: 'c', label: 'FC > 100 lpm', kind: 'check', points: 1.5 },
  { id: 'd', label: 'Inmovilización ≥ 3 días o cirugía en las últimas 4 semanas', kind: 'check', points: 1.5 },
  { id: 'e', label: 'TVP o TEP previos', kind: 'check', points: 1.5 },
  { id: 'f', label: 'Hemoptisis', kind: 'check', points: 1 },
  { id: 'g', label: 'Cáncer activo', kind: 'check', points: 1 },
];
const wellsTvp: Field[] = [
  { id: 'a', label: 'Cáncer activo', kind: 'check' },
  { id: 'b', label: 'Parálisis, paresia o yeso reciente en miembro inferior', kind: 'check' },
  { id: 'c', label: 'Encamado > 3 días o cirugía mayor en 12 semanas', kind: 'check' },
  { id: 'd', label: 'Dolor en el trayecto del sistema venoso profundo', kind: 'check' },
  { id: 'e', label: 'Edema de toda la pierna', kind: 'check' },
  { id: 'f', label: 'Pantorrilla > 3 cm más que la otra', kind: 'check' },
  { id: 'g', label: 'Edema con fóvea en la pierna sintomática', kind: 'check' },
  { id: 'h', label: 'Venas superficiales colaterales (no varicosas)', kind: 'check' },
  { id: 'i', label: 'TVP previa documentada', kind: 'check' },
  { id: 'j', label: 'Diagnóstico alternativo igual o más probable', kind: 'check', points: -2 },
];
const cha: Field[] = [
  { id: 'icc', label: 'Insuficiencia cardíaca / disfunción VI', kind: 'check' },
  { id: 'hta', label: 'Hipertensión arterial', kind: 'check' },
  { id: 'edad', label: 'Edad', kind: 'select', options: [['0', 'Menor de 65'], ['1', '65 a 74'], ['2', '75 o más']] },
  { id: 'dm', label: 'Diabetes', kind: 'check' },
  { id: 'acv', label: 'ACV, AIT o tromboembolia previa', kind: 'check', points: 2 },
  { id: 'vasc', label: 'Enfermedad vascular (IAM, arteriopatía, placa aórtica)', kind: 'check' },
  { id: 'fem', label: 'Sexo femenino', kind: 'check' },
];
const hasbled: Field[] = [
  { id: 'h', label: 'HTA no controlada (PAS > 160)', kind: 'check' },
  { id: 'r', label: 'Función renal alterada (diálisis, trasplante, Cr ≥ 2,26)', kind: 'check' },
  { id: 'l', label: 'Función hepática alterada (cirrosis o bili > 2× y transaminasas > 3×)', kind: 'check' },
  { id: 's', label: 'ACV previo', kind: 'check' },
  { id: 'b', label: 'Sangrado previo o predisposición', kind: 'check' },
  { id: 'i', label: 'INR lábil', kind: 'check' },
  { id: 'e', label: 'Edad > 65 años', kind: 'check' },
  { id: 'd', label: 'Fármacos (antiagregantes, AINE)', kind: 'check' },
  { id: 'a', label: 'Alcohol (≥ 8 tragos/semana)', kind: 'check' },
];
const curb: Field[] = [
  { id: 'c', label: 'Confusión', kind: 'check' },
  { id: 'u', label: 'Urea > 42 mg/dL (BUN > 19 mg/dL)', kind: 'check' },
  { id: 'r', label: 'FR ≥ 30 rpm', kind: 'check' },
  { id: 'b', label: 'PAS < 90 o PAD ≤ 60 mmHg', kind: 'check' },
  { id: 'e', label: 'Edad ≥ 65 años', kind: 'check' },
];
const qsofa: Field[] = [
  { id: 'fr', label: 'FR ≥ 22 rpm', kind: 'check' },
  { id: 'm', label: 'Alteración del estado mental (Glasgow < 15)', kind: 'check' },
  { id: 'p', label: 'PAS ≤ 100 mmHg', kind: 'check' },
];
const glasgow: Field[] = [
  { id: 'o', label: 'Apertura ocular', kind: 'select', options: [['4', '4 Espontánea'], ['3', '3 A la voz'], ['2', '2 Al dolor'], ['1', '1 No abre']] },
  { id: 'v', label: 'Respuesta verbal', kind: 'select', options: [['5', '5 Orientada'], ['4', '4 Confusa'], ['3', '3 Palabras inapropiadas'], ['2', '2 Sonidos incomprensibles'], ['1', '1 Ninguna']] },
  { id: 'm', label: 'Respuesta motora', kind: 'select', options: [['6', '6 Obedece órdenes'], ['5', '5 Localiza el dolor'], ['4', '4 Retira al dolor'], ['3', '3 Flexión anormal'], ['2', '2 Extensión'], ['1', '1 Ninguna']] },
];
const child: Field[] = [
  { id: 'bili', label: 'Bilirrubina total', kind: 'select', options: [['1', '< 2 mg/dL'], ['2', '2 a 3 mg/dL'], ['3', '> 3 mg/dL']] },
  { id: 'alb', label: 'Albúmina', kind: 'select', options: [['1', '> 3,5 g/dL'], ['2', '2,8 a 3,5 g/dL'], ['3', '< 2,8 g/dL']] },
  { id: 'inr', label: 'INR', kind: 'select', options: [['1', '< 1,7'], ['2', '1,7 a 2,3'], ['3', '> 2,3']] },
  { id: 'asc', label: 'Ascitis', kind: 'select', options: [['1', 'Ausente'], ['2', 'Leve'], ['3', 'Moderada a severa']] },
  { id: 'enc', label: 'Encefalopatía', kind: 'select', options: [['1', 'Ausente'], ['2', 'Grado 1 a 2'], ['3', 'Grado 3 a 4']] },
];

export const CALCULATORS: Calculator[] = [
  {
    id: 'imc', name: 'Índice de masa corporal (IMC)', short: 'IMC', specialties: ['clinica', 'general', 'cardio', 'obstetricia'],
    fields: [{ id: 'peso', label: 'Peso', kind: 'number', unit: 'kg' }, { id: 'talla', label: 'Talla', kind: 'number', unit: 'cm' }],
    compute: v => {
      const p = num(v.peso), t = num(v.talla) / 100;
      if (!ok(p, t) || t <= 0) return null;
      const imc = p / (t * t);
      const c = imc < 18.5 ? 'Bajo peso' : imc < 25 ? 'Normal' : imc < 30 ? 'Sobrepeso' : imc < 35 ? 'Obesidad grado I' : imc < 40 ? 'Obesidad grado II' : 'Obesidad grado III';
      return { main: `${r1(imc)} kg/m²`, detail: c, level: imc < 18.5 || imc >= 30 ? 'warn' : imc < 25 ? 'ok' : 'warn' };
    },
  },
  {
    id: 'sc', name: 'Superficie corporal (Mosteller)', short: 'SC', specialties: ['clinica', 'uti', 'nefro'],
    fields: [{ id: 'peso', label: 'Peso', kind: 'number', unit: 'kg' }, { id: 'talla', label: 'Talla', kind: 'number', unit: 'cm' }],
    compute: v => {
      const p = num(v.peso), t = num(v.talla);
      if (!ok(p, t)) return null;
      return { main: `${(Math.sqrt((p * t) / 3600)).toFixed(2).replace('.', ',')} m²` };
    },
  },
  {
    id: 'peso-ideal', name: 'Peso ideal y peso ajustado', short: 'Peso ideal', specialties: ['clinica', 'uti', 'nefro'],
    fields: [SEX, { id: 'talla', label: 'Talla', kind: 'number', unit: 'cm' }, { id: 'peso', label: 'Peso real', kind: 'number', unit: 'kg' }],
    compute: v => {
      const t = num(v.talla), p = num(v.peso);
      if (!ok(t)) return null;
      const pi = (v.sexo === 'F' ? 45.5 : 50) + 2.3 * (t / 2.54 - 60);
      const adj = ok(p) ? pi + 0.4 * (p - pi) : NaN;
      return { main: `Peso ideal ${r1(pi)} kg`, detail: ok(adj) ? `Peso ajustado ${r1(adj)} kg (Devine; ajustado = ideal + 0,4 × exceso)` : 'Fórmula de Devine' };
    },
  },
  {
    id: 'cg', name: 'Depuración de creatinina (Cockcroft-Gault)', short: 'Cockcroft-Gault', specialties: ['clinica', 'uti', 'nefro', 'general'],
    fields: [SEX, { id: 'edad', label: 'Edad', kind: 'number', unit: 'años' }, { id: 'peso', label: 'Peso', kind: 'number', unit: 'kg' }, { id: 'cr', label: 'Creatinina', kind: 'number', unit: 'mg/dL', step: 0.01 }],
    compute: v => {
      const e = num(v.edad), p = num(v.peso), cr = num(v.cr);
      if (!ok(e, p, cr) || cr <= 0) return null;
      const cl = (((140 - e) * p) / (72 * cr)) * (v.sexo === 'F' ? 0.85 : 1);
      return { main: `${r1(cl)} mL/min`, detail: 'Es el valor que usan la mayoría de las tablas de ajuste de dosis.', level: cl < 30 ? 'bad' : cl < 60 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'ckdepi', name: 'Filtrado glomerular CKD-EPI 2021', short: 'CKD-EPI', specialties: ['clinica', 'nefro', 'general', 'uti'],
    fields: [SEX, { id: 'edad', label: 'Edad', kind: 'number', unit: 'años' }, { id: 'cr', label: 'Creatinina', kind: 'number', unit: 'mg/dL', step: 0.01 }],
    compute: v => {
      const e = num(v.edad), cr = num(v.cr);
      if (!ok(e, cr) || cr <= 0) return null;
      const f = v.sexo === 'F';
      const k = f ? 0.7 : 0.9, a = f ? -0.241 : -0.302;
      const g = 142 * Math.pow(Math.min(cr / k, 1), a) * Math.pow(Math.max(cr / k, 1), -1.2) * Math.pow(0.9938, e) * (f ? 1.012 : 1);
      return { main: `${r0(g)} mL/min/1,73 m²`, detail: `Estadio KDIGO ${kdigo(g)}`, level: g < 30 ? 'bad' : g < 60 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'na-corr', name: 'Sodio corregido por glucemia', short: 'Na corregido', specialties: ['clinica', 'uti', 'nefro'],
    fields: [{ id: 'na', label: 'Sodio medido', kind: 'number', unit: 'mEq/L' }, { id: 'glu', label: 'Glucemia', kind: 'number', unit: 'mg/dL' }],
    compute: v => {
      const na = num(v.na), glu = num(v.glu);
      if (!ok(na, glu)) return null;
      const exc = Math.max(0, glu - 100) / 100;
      return { main: `${r1(na + 1.6 * exc)} mEq/L`, detail: `Factor 1,6 (Katz). Con factor 2,4 (Hillier): ${r1(na + 2.4 * exc)} mEq/L` };
    },
  },
  {
    id: 'anion-gap', name: 'Anión gap (corregido por albúmina)', short: 'Anión gap', specialties: ['clinica', 'uti', 'nefro'],
    fields: [{ id: 'na', label: 'Sodio', kind: 'number', unit: 'mEq/L' }, { id: 'cl', label: 'Cloro', kind: 'number', unit: 'mEq/L' }, { id: 'hco3', label: 'Bicarbonato', kind: 'number', unit: 'mEq/L' }, { id: 'alb', label: 'Albúmina (opcional)', kind: 'number', unit: 'g/dL', step: 0.1 }],
    compute: v => {
      const na = num(v.na), cl = num(v.cl), hco3 = num(v.hco3), alb = num(v.alb);
      if (!ok(na, cl, hco3)) return null;
      const ag = na - (cl + hco3);
      const corr = ok(alb) ? ag + 2.5 * (4 - alb) : NaN;
      const ref = ok(corr) ? corr : ag;
      return { main: `${r1(ag)} mEq/L`, detail: `${ok(corr) ? `Corregido por albúmina: ${r1(corr)} mEq/L. ` : ''}Normal aproximado 8 a 12 mEq/L (según laboratorio).`, level: ref > 12 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'osm', name: 'Osmolaridad plasmática calculada', short: 'Osmolaridad', specialties: ['clinica', 'uti', 'nefro'],
    fields: [{ id: 'na', label: 'Sodio', kind: 'number', unit: 'mEq/L' }, { id: 'glu', label: 'Glucemia', kind: 'number', unit: 'mg/dL' }, { id: 'urea', label: 'Urea', kind: 'number', unit: 'mg/dL' }],
    compute: v => {
      const na = num(v.na), glu = num(v.glu), urea = num(v.urea);
      if (!ok(na, glu, urea)) return null;
      const o = 2 * na + glu / 18 + urea / 6; // urea/6 = BUN/2,8
      return { main: `${r0(o)} mOsm/L`, detail: 'Normal 275 a 295 mOsm/L. Fórmula 2Na + glucosa/18 + urea/6.', level: o > 295 || o < 275 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'ca-corr', name: 'Calcio corregido por albúmina', short: 'Ca corregido', specialties: ['clinica', 'uti', 'nefro'],
    fields: [{ id: 'ca', label: 'Calcio total', kind: 'number', unit: 'mg/dL', step: 0.1 }, { id: 'alb', label: 'Albúmina', kind: 'number', unit: 'g/dL', step: 0.1 }],
    compute: v => {
      const ca = num(v.ca), alb = num(v.alb);
      if (!ok(ca, alb)) return null;
      const c = ca + 0.8 * (4 - alb);
      return { main: `${r1(c)} mg/dL`, detail: 'Normal aproximado 8,5 a 10,5 mg/dL.', level: c > 10.5 || c < 8.5 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'agua-libre', name: 'Déficit de agua libre (hipernatremia)', short: 'Déficit de agua', specialties: ['clinica', 'uti', 'nefro'],
    fields: [
      { id: 'tipo', label: 'Paciente', kind: 'select', options: [['0.6', 'Hombre adulto'], ['0.5', 'Mujer adulta u hombre anciano'], ['0.45', 'Mujer anciana']] },
      { id: 'peso', label: 'Peso', kind: 'number', unit: 'kg' },
      { id: 'na', label: 'Sodio', kind: 'number', unit: 'mEq/L' },
    ],
    compute: v => {
      const f = num(v.tipo || '0.6'), p = num(v.peso), na = num(v.na);
      if (!ok(f, p, na)) return null;
      const d = f * p * (na / 140 - 1);
      return { main: `${r1(d)} L`, detail: `Agua corporal total ${r1(f * p)} L. Corregir el sodio sin bajar más de 10 a 12 mEq/L en 24 h.`, level: d > 0 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'pam', name: 'Presión arterial media', short: 'PAM', specialties: ['clinica', 'uti', 'cardio'],
    fields: [{ id: 'pas', label: 'PAS', kind: 'number', unit: 'mmHg' }, { id: 'pad', label: 'PAD', kind: 'number', unit: 'mmHg' }],
    compute: v => {
      const s = num(v.pas), d = num(v.pad);
      if (!ok(s, d)) return null;
      const m = (s + 2 * d) / 3;
      return { main: `${r0(m)} mmHg`, detail: m < 65 ? 'Por debajo de 65 mmHg.' : undefined, level: m < 65 ? 'bad' : 'ok' };
    },
  },
  {
    id: 'glasgow', name: 'Escala de coma de Glasgow', short: 'Glasgow', specialties: ['clinica', 'uti', 'general'], fields: glasgow,
    compute: v => {
      if (!v.o || !v.v || !v.m) return null;
      const s = num(v.o) + num(v.v) + num(v.m);
      return { main: `${s} / 15`, detail: `O${v.o} V${v.v} M${v.m}. ${s <= 8 ? 'TEC grave (considerar vía aérea).' : s <= 12 ? 'Moderado.' : 'Leve.'}`, level: s <= 8 ? 'bad' : s <= 12 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'curb65', name: 'CURB-65 (neumonía)', short: 'CURB-65', specialties: ['clinica', 'neumo', 'general'], fields: curb,
    compute: v => {
      const s = score(v, curb);
      return { main: `${s} puntos`, detail: s <= 1 ? 'Riesgo bajo: tratamiento ambulatorio posible.' : s === 2 ? 'Riesgo intermedio: considerar internación.' : 'Neumonía grave: internar, evaluar terapia intensiva si 4 a 5.', level: s <= 1 ? 'ok' : s === 2 ? 'warn' : 'bad' };
    },
  },
  {
    id: 'qsofa', name: 'qSOFA (sepsis)', short: 'qSOFA', specialties: ['clinica', 'uti', 'general'], fields: qsofa,
    compute: v => {
      const s = score(v, qsofa);
      return { main: `${s} / 3`, detail: s >= 2 ? 'Alto riesgo de mala evolución si hay infección: buscar disfunción orgánica.' : 'Riesgo bajo (no descarta sepsis).', level: s >= 2 ? 'bad' : 'ok' };
    },
  },
  {
    id: 'cha2ds2vasc', name: 'CHA₂DS₂-VASc (FA, riesgo de ACV)', short: 'CHA₂DS₂-VASc', specialties: ['clinica', 'cardio'], fields: cha,
    compute: v => {
      const s = score(v, cha);
      const fem = !!v.fem;
      const sinFem = s - (fem ? 1 : 0);
      return { main: `${s} puntos`, detail: sinFem === 0 ? 'Riesgo bajo: no anticoagular.' : sinFem === 1 ? 'Considerar anticoagulación.' : 'Anticoagulación recomendada (salvo contraindicación).', level: sinFem === 0 ? 'ok' : sinFem === 1 ? 'warn' : 'bad' };
    },
  },
  {
    id: 'hasbled', name: 'HAS-BLED (riesgo de sangrado)', short: 'HAS-BLED', specialties: ['clinica', 'cardio'], fields: hasbled,
    compute: v => {
      const s = score(v, hasbled);
      return { main: `${s} puntos`, detail: s >= 3 ? 'Riesgo alto de sangrado: corregir factores modificables y controlar de cerca.' : 'Riesgo bajo a moderado.', level: s >= 3 ? 'bad' : 'ok' };
    },
  },
  {
    id: 'wells-tep', name: 'Wells para tromboembolismo pulmonar', short: 'Wells TEP', specialties: ['clinica', 'neumo', 'uti'], fields: wellsTep,
    compute: v => {
      const s = score(v, wellsTep);
      return { main: `${r1(s)} puntos`, detail: `${s > 4 ? 'TEP probable (> 4).' : 'TEP improbable (≤ 4): considerar dímero D.'} Probabilidad ${s < 2 ? 'baja' : s <= 6 ? 'moderada' : 'alta'}.`, level: s > 6 ? 'bad' : s > 4 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'wells-tvp', name: 'Wells para trombosis venosa profunda', short: 'Wells TVP', specialties: ['clinica', 'general'], fields: wellsTvp,
    compute: v => {
      const s = score(v, wellsTvp);
      return { main: `${s} puntos`, detail: s >= 2 ? 'TVP probable: ecografía Doppler.' : 'TVP improbable: dímero D.', level: s >= 2 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'child', name: 'Child-Pugh (cirrosis)', short: 'Child-Pugh', specialties: ['clinica', 'gastro'], fields: child,
    compute: v => {
      if (child.some(f => !v[f.id])) return null;
      const s = score(v, child);
      const c = s <= 6 ? 'A' : s <= 9 ? 'B' : 'C';
      return { main: `Clase ${c} (${s} puntos)`, detail: c === 'A' ? 'Enfermedad compensada.' : c === 'B' ? 'Compromiso funcional significativo.' : 'Enfermedad descompensada.', level: c === 'A' ? 'ok' : c === 'B' ? 'warn' : 'bad' };
    },
  },
  {
    id: 'meld', name: 'MELD-Na', short: 'MELD-Na', specialties: ['clinica', 'gastro'],
    fields: [
      { id: 'bili', label: 'Bilirrubina total', kind: 'number', unit: 'mg/dL', step: 0.1 },
      { id: 'inr', label: 'INR', kind: 'number', step: 0.01 },
      { id: 'cr', label: 'Creatinina', kind: 'number', unit: 'mg/dL', step: 0.01 },
      { id: 'na', label: 'Sodio', kind: 'number', unit: 'mEq/L' },
      { id: 'dial', label: 'Diálisis 2 veces o más en la última semana', kind: 'check' },
    ],
    compute: v => {
      let b = num(v.bili), i = num(v.inr), c = num(v.cr), na = num(v.na);
      if (!ok(b, i, c, na)) return null;
      b = Math.max(1, b); i = Math.max(1, i); c = v.dial ? 4 : Math.min(4, Math.max(1, c)); na = Math.min(137, Math.max(125, na));
      let m = Math.round((0.957 * Math.log(c) + 0.378 * Math.log(b) + 1.12 * Math.log(i) + 0.643) * 10);
      const meld = m;
      if (m > 11) m = Math.round(m + 1.32 * (137 - na) - 0.033 * m * (137 - na));
      return { main: `MELD-Na ${m}`, detail: `MELD ${meld}. Mortalidad a 90 días aumenta con el puntaje (≥ 15: evaluar trasplante).`, level: m >= 20 ? 'bad' : m >= 15 ? 'warn' : 'ok' };
    },
  },
  {
    id: 'goteo', name: 'Goteo de sueros', short: 'Goteo', specialties: ['clinica', 'uti', 'general'],
    fields: [
      { id: 'vol', label: 'Volumen', kind: 'number', unit: 'mL' },
      { id: 'horas', label: 'Tiempo', kind: 'number', unit: 'horas' },
      { id: 'equipo', label: 'Equipo', kind: 'select', options: [['20', 'Macrogotero (20 gotas = 1 mL)'], ['60', 'Microgotero (60 microgotas = 1 mL)'], ['15', 'Macrogotero (15 gotas = 1 mL)']] },
    ],
    compute: v => {
      const vol = num(v.vol), h = num(v.horas), f = num(v.equipo || '20');
      if (!ok(vol, h) || h <= 0) return null;
      const mlh = vol / h;
      return { main: `${r0((mlh * f) / 60)} gotas/min`, detail: `${r1(mlh)} mL/h` };
    },
  },
  {
    id: 'eg', name: 'Edad gestacional y fecha probable de parto', short: 'Edad gestacional', specialties: ['obstetricia', 'general', 'clinica'],
    fields: [{ id: 'fum', label: 'Fecha de última menstruación (FUM)', kind: 'date' }],
    compute: v => {
      if (!v.fum) return null;
      const [y, m, d] = String(v.fum).split('-').map(Number);
      const fum = new Date(y, m - 1, d);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const days = Math.round((today.getTime() - fum.getTime()) / 86400000);
      if (days < 0) return { main: 'La FUM es posterior a hoy.' , level: 'warn' };
      const fpp = new Date(fum);
      fpp.setDate(fpp.getDate() + 280);
      return { main: `${Math.floor(days / 7)} semanas y ${days % 7} días`, detail: `Fecha probable de parto: ${fpp.toLocaleDateString(appLocale())} (regla de Naegele).` };
    },
  },
  {
    id: 'hidratacion', name: 'Hidratación de mantenimiento (Holliday-Segar)', short: 'Hidratación', specialties: ['clinica', 'uti', 'general'],
    fields: [{ id: 'peso', label: 'Peso', kind: 'number', unit: 'kg' }],
    compute: v => {
      const p = num(v.peso);
      if (!ok(p) || p <= 0) return null;
      const day = p <= 10 ? p * 100 : p <= 20 ? 1000 + (p - 10) * 50 : 1500 + (p - 20) * 20;
      return { main: `${r0(day)} mL/día`, detail: `${r0(day / 24)} mL/h (regla 4-2-1). En adultos se usa también 25 a 30 mL/kg/día = ${r0(p * 25)} a ${r0(p * 30)} mL/día. No incluye déficit ni pérdidas.` };
    },
  },
  {
    id: 'sodio-adrogue', name: 'Corrección de sodio (Adrogué-Madias)', short: 'Corrección de Na', specialties: ['clinica', 'uti', 'nefro'],
    fields: [
      { id: 'tipo', label: 'Paciente', kind: 'select', options: [['0.6', 'Hombre adulto'], ['0.5', 'Mujer adulta u hombre anciano'], ['0.45', 'Mujer anciana']] },
      { id: 'peso', label: 'Peso', kind: 'number', unit: 'kg' },
      { id: 'na', label: 'Sodio actual', kind: 'number', unit: 'mEq/L' },
      { id: 'sol', label: 'Solución a infundir', kind: 'select', options: [['513|0', 'NaCl 3 % (513 mEq/L)'], ['154|0', 'NaCl 0,9 % (154 mEq/L)'], ['130|4', 'Ringer lactato (130 mEq/L)'], ['77|0', 'NaCl 0,45 % (77 mEq/L)'], ['0|0', 'Dextrosa 5 % (0 mEq/L)']] },
      { id: 'meta', label: 'Cambio buscado en 24 h', kind: 'number', unit: 'mEq/L', placeholder: 'Ej.: 8 (o -10 para bajar)' },
    ],
    compute: v => {
      const f = num(v.tipo || '0.6'), p = num(v.peso), na = num(v.na), meta = num(v.meta);
      const [nai, ki] = String(v.sol || '513|0').split('|').map(Number);
      if (!ok(f, p, na)) return null;
      const act = f * p;
      const perL = (nai + ki - na) / (act + 1);
      let detail = `Cada litro cambia el sodio ${perL >= 0 ? '+' : ''}${r1(perL)} mEq/L (agua corporal ${r1(act)} L).`;
      if (ok(meta) && meta !== 0 && Math.sign(meta) === Math.sign(perL) && perL !== 0) {
        const liters = meta / perL;
        detail += ` Para ${meta > 0 ? '+' : ''}${meta} mEq/L: ${r0(liters * 1000)} mL en 24 h (${r0((liters * 1000) / 24)} mL/h), más las pérdidas.`;
      }
      detail += ' No superar 8 a 10 mEq/L en 24 h (riesgo de desmielinización). Controlar sodio cada 4 a 6 h.';
      return { main: `${perL >= 0 ? '+' : ''}${r1(perL)} mEq/L por litro`, detail, level: Math.abs(meta) > 10 ? 'bad' : 'ok' };
    },
  },
  {
    id: 'potasio', name: 'Reposición de potasio (velocidad y concentración)', short: 'Potasio', specialties: ['clinica', 'uti', 'nefro'],
    fields: [
      { id: 'meq', label: 'KCl agregado', kind: 'number', unit: 'mEq' },
      { id: 'vol', label: 'Volumen del suero', kind: 'number', unit: 'mL' },
      { id: 'mlh', label: 'Velocidad', kind: 'number', unit: 'mL/h' },
      { id: 'via', label: 'Vía', kind: 'select', options: [['p', 'Periférica'], ['c', 'Central con monitoreo']] },
    ],
    compute: v => {
      const meq = num(v.meq), vol = num(v.vol), mlh = num(v.mlh);
      if (!ok(meq, vol) || vol <= 0) return null;
      const conc = (meq / vol) * 1000;
      const rate = ok(mlh) ? (meq / vol) * mlh : NaN;
      const central = v.via === 'c';
      const maxRate = central ? 20 : 10, maxConc = central ? 200 : 40;
      const bad = (ok(rate) && rate > maxRate) || conc > maxConc;
      return {
        main: ok(rate) ? `${r1(rate)} mEq/h` : `${r0(conc)} mEq/L`,
        detail: `Concentración ${r0(conc)} mEq/L. Referencia habitual: vía ${central ? 'central hasta 20 mEq/h' : 'periférica hasta 10 mEq/h y 40 mEq/L'}. Cada 10 mEq suelen subir el K unos 0,1 mEq/L. Verificar protocolo de su institución.`,
        level: bad ? 'bad' : 'ok',
      };
    },
  },
  {
    id: 'bicarbonato', name: 'Déficit de bicarbonato', short: 'Bicarbonato', specialties: ['clinica', 'uti', 'nefro'],
    fields: [
      { id: 'peso', label: 'Peso', kind: 'number', unit: 'kg' },
      { id: 'hco3', label: 'HCO₃ actual', kind: 'number', unit: 'mEq/L' },
      { id: 'meta', label: 'HCO₃ deseado', kind: 'number', unit: 'mEq/L', placeholder: 'Ej.: 15' },
    ],
    compute: v => {
      const p = num(v.peso), h = num(v.hco3), m = num(v.meta || 15);
      if (!ok(p, h, m)) return null;
      const d = 0.5 * p * (m - h);
      return { main: `${r0(d)} mEq`, detail: `Fórmula 0,5 × peso × (deseado − actual). Habitualmente se repone la mitad en las primeras horas y se reevalúa con gasometría. Bicarbonato de sodio 8,4 % = 1 mEq/mL (${r0(d)} mL).`, level: d > 0 ? 'warn' : 'ok' };
    },
  },

];

/** Infusiones continuas: preparación habitual (editable) y rango de dosis de referencia. */
export interface Infusion {
  id: string;
  name: string;
  amount: number;          // cantidad en la preparación
  amountUnit: 'mg' | 'U';
  ml: number;              // volumen total
  dose: 'mcg/kg/min' | 'mcg/min' | 'U/h';
  range: string;
}

export const INFUSIONS: Infusion[] = [
  { id: 'noradrenalina', name: 'Noradrenalina', amount: 4, amountUnit: 'mg', ml: 250, dose: 'mcg/kg/min', range: '0,05 a 0,5 mcg/kg/min (hasta 1 en shock refractario)' },
  { id: 'adrenalina', name: 'Adrenalina', amount: 4, amountUnit: 'mg', ml: 250, dose: 'mcg/kg/min', range: '0,01 a 0,5 mcg/kg/min' },
  { id: 'dopamina', name: 'Dopamina', amount: 400, amountUnit: 'mg', ml: 250, dose: 'mcg/kg/min', range: '2 a 20 mcg/kg/min' },
  { id: 'dobutamina', name: 'Dobutamina', amount: 250, amountUnit: 'mg', ml: 250, dose: 'mcg/kg/min', range: '2 a 20 mcg/kg/min' },
  { id: 'milrinona', name: 'Milrinona', amount: 20, amountUnit: 'mg', ml: 100, dose: 'mcg/kg/min', range: '0,375 a 0,75 mcg/kg/min' },
  { id: 'nitroprusiato', name: 'Nitroprusiato de sodio', amount: 50, amountUnit: 'mg', ml: 250, dose: 'mcg/kg/min', range: '0,3 a 10 mcg/kg/min (proteger de la luz)' },
  { id: 'nitroglicerina', name: 'Nitroglicerina', amount: 50, amountUnit: 'mg', ml: 250, dose: 'mcg/min', range: '5 a 200 mcg/min' },
  { id: 'insulina', name: 'Insulina regular (cristalina)', amount: 100, amountUnit: 'U', ml: 100, dose: 'U/h', range: 'Cetoacidosis: 0,1 U/kg/h; ajustar por glucemia horaria según protocolo' },
];

/** mL/h a partir de la dosis, y al revés. */
export function infusionRate(inf: Pick<Infusion, 'amount' | 'amountUnit' | 'ml' | 'dose'>, dose: number, weight: number): number {
  const conc = inf.amountUnit === 'U' ? inf.amount / inf.ml : (inf.amount * 1000) / inf.ml; // U/mL o mcg/mL
  if (inf.dose === 'U/h') return dose / conc;
  if (inf.dose === 'mcg/min') return (dose * 60) / conc;
  return (dose * weight * 60) / conc;
}
export function infusionDose(inf: Pick<Infusion, 'amount' | 'amountUnit' | 'ml' | 'dose'>, mlh: number, weight: number): number {
  const conc = inf.amountUnit === 'U' ? inf.amount / inf.ml : (inf.amount * 1000) / inf.ml;
  if (inf.dose === 'U/h') return mlh * conc;
  if (inf.dose === 'mcg/min') return (mlh * conc) / 60;
  return (mlh * conc) / 60 / weight;
}
