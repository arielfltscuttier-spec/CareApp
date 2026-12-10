import type { ClinicalDiagnosis, Patient, StudyRequest, VitalSigns } from '../types/clinical';
import { patientAgeYears } from '../types/clinical';
import type { Admission } from '../types/hospital';
import { isStandingAntecedent, dxKey } from '../utils/episodes';
import { buildAdmissionDossier, buildPatientDossier } from '../utils/aiDossier';
import { askStructured, defaultInAppEngine, loadAiPrefs } from '../services/aiEngines';
import type { EngineId } from '../services/aiEngines';
import { ALL_DEFS, collectLabColumns, fmt, level, shortDate } from './labs';
import { REFERRAL_TARGETS } from './referrals';
import { tr } from '../i18n';

/**
 * Interconsulta: de dónde sale el pedido (la consulta de hoy, la internación o la ficha)
 * y el resumen que se arma para el especialista, con o sin IA.
 *
 * La base del resumen es la anamnesis de la consulta en la que se pide la interconsulta.
 * Lo que va a la IA nunca lleva nombre, cédula ni teléfono del paciente.
 */
export interface ReferralContext {
  from: 'consulta' | 'internacion' | 'ficha';
  date: string;
  motive: string;
  hpi: string;
  exam: string;
  vitals: string;
  /** Diagnósticos de hoy (consulta) o de la internación: se ofrecen como «Remisión por». */
  todayDx: ClinicalDiagnosis[];
  /** Resultados de estudios cargados hoy. */
  studies: StudyRequest[];
  /** Todo lo demás de la ficha, sin datos personales (para la IA). */
  dossier: string;
}

const s = (x?: string) => String(x || '').trim();

export function vitalsLine(v?: Partial<VitalSigns>): string {
  if (!v) return '';
  const bp = v.bp_systolic || v.bp_diastolic ? `PA ${v.bp_systolic || '--'}/${v.bp_diastolic || '--'} mmHg` : '';
  return [bp, v.pulse && `FC ${v.pulse} lpm`, v.respRate && `FR ${v.respRate} rpm`, v.temp && `Temp ${v.temp} °C`, v.satO2 && `SatO2 ${v.satO2} %`,
    v.glycemia && `Glucemia ${v.glycemia} mg/dL`, v.weight && `Peso ${v.weight} kg`, v.height && `Talla ${v.height} cm`].filter(Boolean).join(' · ');
}

/** "E11.9 - Diabetes…" o texto libre → { code, name }. */
export function parseDx(t: string): ClinicalDiagnosis {
  const m = /^\s*([A-Z]\d{2}(?:\.\d{1,2})?)\s*-\s*(.+)$/.exec(t || '');
  return m ? { code: m[1], name: m[2].trim() } : { code: '', name: s(t) };
}
export const dxLabel = (d: ClinicalDiagnosis) => (d.code ? `${d.code} - ${d.name}` : d.name);

/** Contexto desde una internación: ingreso y la última evolución. */
export function contextFromAdmission(p: Patient, a: Admission): ReferralContext {
  const evs = [...(a.evolutions || [])];
  const last = evs[evs.length - 1];
  const en = a.entry;
  const v = last?.vitals || en?.vitals;
  const vit = v ? [v.pa && `PA ${v.pa}`, v.pulse && `FC ${v.pulse}`, v.fr && `FR ${v.fr}`, v.temp && `Temp ${v.temp}`, ('so2' in v && v.so2) ? `SatO2 ${v.so2}` : ''].filter(Boolean).join(' · ') : '';
  const dx = (last?.diagnoses?.length ? last.diagnoses : a.diagnoses || []).map(parseDx).filter(d => d.name);
  return {
    from: 'internacion',
    date: last?.date || a.date,
    motive: s(en?.motive) || s(a.reason),
    hpi: [s(en?.hpi), last ? `Evolución del ${last.date}: ${s(last.evolution)}` : ''].filter(Boolean).join('\n'),
    exam: s(en?.exam),
    vitals: vit,
    todayDx: dx,
    studies: [last?.labs && { id: 1, type: 'Laboratorio Clínico', content: last.labs }, last?.imaging && { id: 2, type: 'Imágenes', content: last.imaging }].filter(Boolean) as StudyRequest[],
    dossier: buildAdmissionDossier(p, a),
  };
}

/** Contexto desde la ficha (sin consulta abierta): la última consulta guardada. */
export function contextFromChart(p: Patient): ReferralContext {
  const h = [...(p.history || [])].sort((a, b) => Number(b.id) - Number(a.id))[0];
  return {
    from: 'ficha',
    date: h?.date || '',
    motive: s(h?.motive), hpi: s(h?.hpi), exam: s(h?.physicalExam), vitals: vitalsLine(h?.vitals),
    todayDx: (h?.diagnoses || []).filter(d => d.name),
    studies: (h?.studyResults || []).filter(x => s(x.content)),
    dossier: buildPatientDossier(p),
  };
}

/** Otras patologías del paciente (antecedentes que quedan, con su CIE-10), menos las que ya van como «Remisión por». */
export function otherPathologies(p: Patient, ctx: ReferralContext, reasonDx: ClinicalDiagnosis[]): ClinicalDiagnosis[] {
  const taken = new Set(reasonDx.map(d => dxKey(d)));
  const out: ClinicalDiagnosis[] = [];
  const add = (d: ClinicalDiagnosis) => { const k = dxKey(d); if (!d.name || taken.has(k)) return; taken.add(k); out.push({ code: d.code || '', name: d.name }); };
  ctx.todayDx.forEach(add);
  (p.structuredAntecedents || []).filter(a => a.name && isStandingAntecedent(a)).forEach(a => add({ code: a.code || '', name: a.name }));
  return out;
}

/** Laboratorio de los últimos 6 meses con lo anormal marcado (para la lista de estudios). */
export function recentLabLines(p: Patient, keys: string[]): string[] {
  const cols = collectLabColumns(p);
  const out: string[] = [];
  const cut = Date.now() - 183 * 864e5;
  const toTime = (d: string) => { const [dd, mm, yy] = d.split('/').map(Number); return new Date(yy, (mm || 1) - 1, dd || 1).getTime(); };
  const all = keys.length ? keys : [...new Set(cols.flatMap(c => Object.keys(c.values)))];
  for (const k of all) {
    const d = ALL_DEFS[k];
    if (!d) continue;
    for (let i = cols.length - 1; i >= 0; i--) {
      const v = cols[i].values[k];
      if (v === undefined) continue;
      if (toTime(cols[i].date) < cut) break;
      const lv = level(d, v, p.gender, p.targets?.values);
      out.push(`${tr(d.label)}: ${fmt(v, d.decimals)} ${d.unit || ''}`.trim() + ` (${shortDate(cols[i].date)})${lv === 'far' ? ` — ${tr('ANORMAL')}` : lv === 'near' ? ` — ${tr('limítrofe')}` : ''}`);
      break;
    }
  }
  return out;
}

/** Borrador sin IA: se arma solo con lo escrito hoy. El médico lo puede corregir. */
export function draftSummary(p: Patient, ctx: ReferralContext, targetLabel: string, reasonDx: ClinicalDiagnosis[]): string {
  const age = patientAgeYears(p);
  const sex = tr(p.gender === 'F' ? 'Paciente de sexo femenino' : p.gender === 'M' ? 'Paciente de sexo masculino' : 'Paciente');
  const who = `${sex}${age !== null ? `, ${age} ${tr('años')}` : ''}`;
  const lines: string[] = [];
  if (ctx.from === 'internacion') lines.push(`${who}. ${tr(`Internado/a. Motivo de internación: ${ctx.motive || '—'}.`)}`);
  else lines.push(`${who}. ${tr(ctx.date && ctx.motive ? `Consulta del ${ctx.date} por ${ctx.motive}.` : ctx.date ? `Consulta del ${ctx.date}.` : ctx.motive ? `Consulta por ${ctx.motive}.` : 'Consulta.')}`);
  if (ctx.hpi) lines.push(ctx.hpi.replace(/\s+\n/g, '\n').trim());
  const ex = [ctx.vitals, ctx.exam].filter(Boolean).join('. ').replace(/\.+$/, '');
  if (ex) lines.push(tr(`Examen: ${ex}.`));
  if (reasonDx.length) lines.push(tr(`Se remite a ${targetLabel} por ${reasonDx.map(dxLabel).join('; ')}.`));
  return lines.join('\n');
}

/** Estudios de hoy + laboratorio reciente útil para esa especialidad. */
export function draftStudies(p: Patient, ctx: ReferralContext, targetId: string): string[] {
  const t = REFERRAL_TARGETS.find(x => x.id === targetId);
  const today = ctx.studies.filter(x => s(x.content)).map(x => `${x.type}: ${s(x.content)}`);
  return [...today, ...recentLabLines(p, t?.labs?.length ? t.labs : [])];
}

// ---------------------------------------------------------------
// IA de interconsulta (tarea fija de la app, no la consulta general)
// ---------------------------------------------------------------
const SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    studies: { type: 'array', items: { type: 'string' } },
    question: { type: 'string' },
  },
  required: ['summary', 'studies', 'question'],
  additionalProperties: false,
};

export function referralPrompt(p: Patient, ctx: ReferralContext, target: string, reasonDx: ClinicalDiagnosis[], others: ClinicalDiagnosis[], reasons: string[], question: string): string {
  const age = patientAgeYears(p);
  return `Eres un médico que redacta la NOTA DE INTERCONSULTA que otro médico manda a un especialista. El médico revisa y firma la nota: tú solo armas el borrador.

Especialidad a la que se envía: ${target}
Remisión por (CIE-10): ${reasonDx.map(dxLabel).join('; ') || 'no indicada'}
${reasons.length ? `Motivos marcados: ${reasons.join('; ')}\n` : ''}Otras patologías del paciente (CIE-10): ${others.map(dxLabel).join('; ') || 'ninguna registrada'}
${question.trim() ? `Lo que el médico quiere saber: ${question.trim()}\n` : ''}Paciente: sexo ${p.gender === 'M' ? 'masculino' : p.gender === 'F' ? 'femenino' : 'no especificado'}, ${age ?? '¿?'} años.

REGLAS
1. La HISTORIA PRINCIPAL es la anamnesis de ${ctx.from === 'internacion' ? 'la internación (ingreso y última evolución)' : `la consulta del ${ctx.date || 'día'}`} (abajo, "ANAMNESIS DE HOY"). Lo demás de la ficha solo sirve para completar lo que le importa a ${target}.
2. "summary": 5 a 8 líneas, en tercera persona, sin nombre: edad y sexo; qué le pasa hoy (motivo y enfermedad actual con su tiempo de evolución); hallazgos del examen y signos que importan; antecedentes y tratamiento actual que influyen en el motivo; termina con "Se remite por …" con el diagnóstico de remisión. Lenguaje médico, concreto.
3. "studies": lista de los estudios y resultados que le sirven a ${target}, cada uno "Estudio: resultado (fecha)". Marca con "— ANORMAL" lo que esté fuera de rango. Máximo 10. Si no hay, lista vacía.
4. "question": la pregunta concreta para el especialista en 1 o 2 líneas. Si el médico ya la escribió, mejórala sin cambiar su sentido.
5. NO inventes datos que no estén abajo. NO propongas diagnósticos nuevos ni tratamientos. NO expliques enfermedades. Responde en español, en JSON con el esquema indicado.

== ANAMNESIS DE HOY ==
Fecha: ${ctx.date || '—'}
Motivo: ${ctx.motive || '—'}
Enfermedad actual: ${ctx.hpi || '—'}
Signos vitales: ${ctx.vitals || '—'}
Examen físico: ${ctx.exam || '—'}
Diagnósticos de hoy: ${ctx.todayDx.map(dxLabel).join('; ') || '—'}
Estudios cargados hoy: ${ctx.studies.map(x => `${x.type}: ${x.content}`).join(' | ') || '—'}
Alergias: ${s(p.allergies) || 'no registradas'}

== RESTO DE LA FICHA ==
${ctx.dossier.slice(0, 40000)}`;
}

export interface ReferralAiResult { summary: string; studies: string[]; question: string; source: string }

/**
 * Pide el resumen a la IA de la app («IA del programa»). Si en este equipo no está disponible,
 * usa la IA que el médico eligió en Configuración (si responde dentro de la ficha).
 */
export async function askReferralSummary(prompt: string): Promise<ReferralAiResult> {
  const prefs = loadAiPrefs();
  const order: EngineId[] = ['servidor'];
  const own = defaultInAppEngine(prefs);
  if (own && own !== 'servidor') order.push(own);
  let lastErr: unknown;
  for (const id of order) {
    try {
      const { data, source } = await askStructured(id, prompt, SCHEMA, 'resumen_interconsulta', prefs);
      return {
        summary: s(data?.summary),
        studies: (Array.isArray(data?.studies) ? data.studies : []).map((x: unknown) => s(String(x))).filter(Boolean).slice(0, 12),
        question: s(data?.question),
        source,
      };
    } catch (e) { lastErr = e; }
  }
  throw lastErr instanceof Error ? lastErr : new Error('No se pudo armar el resumen con IA.');
}
