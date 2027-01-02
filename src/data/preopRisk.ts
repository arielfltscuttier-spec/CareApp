/**
 * Reglas del preoperatorio aprobadas por el médico responsable el 02/01/2027 (P1 a P10).
 * No cambiar sin su aprobación. Fuentes: ACC/AHA 2024 (Lee, presión, ACV), Caprini, STOP-Bang actualizado, ASA 2020, guía multisocietaria GLP-1 2024.
 */
import type { Patient, StructuredAntecedent } from '../types/clinical';
import type { PreopEvaluation } from '../types/hospital';
import { parseDmy } from '../utils/format';
import { medicationList } from '../utils/problems';
import { antStatus, isUnsure } from './problemStatus';
import { isPregnant } from './specialtyForms';

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// P4. Alto riesgo para Lee = dentro del abdomen, dentro del tórax o vascular por encima de la ingle.
const LOW_SURGERY = /amputaci\w*|varices|varicos\w*|safen\w*|fistula arterio\w*|arteriovenos\w*|\bfav\b|bypass (?!aort)[^,;+]*(femor|poplit|tibial)\w*|lobectomia\w* (de )?(la )?tiroid\w*|tiroidect\w*|hernioplast\w*|herniorraf\w*|hernia (inguinal|umbilical|crural)|colangiopancreat\w*|\bcpre\b|dacriocistect\w*|catarata\w*|artroscop\w*|mastectom\w*|circuncis\w*/g;
const HIGH_SURGERY = /laparot|apendicect|colecistect|colect|proctocol|sigmoidect|gastrect|bypass gastr|manga gastr|esofag|funduplic|pancreat|hepatect|esplenect|whipple|duodenopanc|duodenect|reseccion intestinal|nefrectom|cistectom|histerectom(?!ia vaginal)|toracot|toracosc|lobectom|neumonect|pulmon|aort|bypass|coronari|revascularizacion mioc|carotid/;
/** true / false si el nombre alcanza para saberlo; null = preguntar (también si todavía no se escribió la cirugía). */
export function surgeryHighRisk(procedure: string): boolean | null {
  const t = plain(procedure || ''), rest = t.replace(LOW_SURGERY, ' ');
  if (HIGH_SURGERY.test(rest)) return true;
  return rest !== t ? false : null;
}

/** Meses entre una fecha de la ficha y el día de la evaluación (null = sin fecha o posterior). */
export function monthsBefore(dmy: string | undefined, onDmy: string): number | null {
  const d = parseDmy(dmy), ref = parseDmy(onDmy) || new Date();
  if (!d) return null;
  const m = (ref.getTime() - d.getTime()) / (30.4 * 86400000);
  return m < -0.1 ? null : Math.max(0, m);
}

// P1. Hechos del pasado que cuentan siempre, aunque figuren como resueltos.
export const isPast = (a: StructuredAntecedent) => antStatus(a) === 'resuelto' && !isUnsure(a.name);
export const isInfarct = (a: StructuredAntecedent) => /^I2[1-5]/i.test(a.code || '') || /infarto (agudo )?(de|del) mioc|\biam\b/i.test(a.name);
const NOT_VTE = /hemorroid|coronari|cerebral|retin|arterial/i;
export const isVte = (a: StructuredAntecedent) => /^(I26|I80|I82|Z86\.7)/i.test(a.code || '') || (/trombo(sis|embol)|\btvp\b|\btep\b|embolia pulmonar/i.test(a.name) && !NOT_VTE.test(a.name));
export const isTia = (a: StructuredAntecedent) => /^G45/i.test(a.code || '') || /\bait\b|isqu[eé]mic[oa] transitori|isquemia transitoria/i.test(a.name);

// P2. Embarazo y hormonas.
export function pregnantNow(p: Patient, ants: StructuredAntecedent[], onDmy: string): boolean {
  if (p.gender === 'M') return false;
  return isPregnant(p) || ants.some(a => ['activo', 'agudo', 'pendiente', 'antecedente'].includes(antStatus(a)) && !isUnsure(a.name)
    && (/^(Z3[3-5]|O([1-3]|4[0-8]))/i.test(a.code || '') || /^(embarazo|embarazada|gestaci[oó]n|gestante)\b/i.test(a.name)) && (monthsBefore(a.dxDate, onDmy) ?? 99) <= 9.5);
}
const HORMONES = /anticoncepti|etinilestradiol|drospirenona|desogestrel|gestodeno|estradiol|estr[oó]geno/i;
export const onHormones = (p: Patient, onDmy: string) => medicationList(p, onDmy).some(m => m.kind !== 'anterior' && HORMONES.test(m.text));

// P6. STOP-Bang.
export const neckLimit = (p: Patient) => (p.gender === 'M' ? 43 : 41);
export type BangRisk = 'bajo' | 'intermedio' | 'alto';
export function bangRisk(score: number, stopYes: number, body: boolean): BangRisk {
  if (score >= 5 || (stopYes >= 2 && body)) return 'alto';
  return score >= 3 ? 'intermedio' : 'bajo';
}

/** Avisos antes de operar (P6, P7, P8 y los que ya existían). `strokeMonths`: meses desde el último ACV o AIT. */
export function preopAlerts(e: PreopEvaluation, o: { bang: BangRisk | null; highRisk: boolean | null; strokeMonths: number | null }): string[] {
  const out: string[] = [];
  const [pas, pad] = String(e.vitals?.pa || '').split('/').map(x => parseFloat(x));
  if (!e.asaE && o.highRisk !== false && (pas >= 180 || pad >= 110)) out.push(`PA ${e.vitals!.pa}: si la cirugía es electiva y de riesgo elevado, considerar postergarla hasta controlar la presión (ACC/AHA 2024).`);
  if (!e.asaE && o.strokeMonths !== null && o.strokeMonths < 3) out.push('ACV o AIT hace menos de 3 meses: es razonable esperar al menos 3 meses para una cirugía electiva (ACC/AHA 2024).');
  if (e.mets === '< 4 METs' && (e.rcri === 'III' || e.rcri === 'IV')) out.push('Capacidad < 4 METs con Lee ≥ 2: considerar BNP/troponina o evaluación cardiológica antes de cirugía no urgente (ESC 2022 / ACC-AHA 2024).');
  if (o.bang === 'alto') out.push('STOP-Bang de riesgo alto de apnea del sueño: avisar al anestesiólogo y vigilar oximetría en el posoperatorio.');
  const cap = Number(e.caprini);
  if (e.caprini && cap >= 5) out.push('Caprini ≥ 5: profilaxis con heparina más medidas mecánicas.');
  else if (e.caprini && cap >= 3) out.push('Caprini 3–4: heparina o medidas mecánicas.');
  return out;
}
