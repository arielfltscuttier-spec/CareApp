import type { ConsultationRecord, Medication, Patient } from '../types/clinical';
import { patientAgeYears } from '../types/clinical';
import type { Admission } from '../types/hospital';
import type { PlanConsult } from './homePlan';
import { dmyToIso, isoToDisplay, todayStr } from '../utils/format';
import { dxKey, dxNameOnly, isStandingAntecedent } from '../utils/episodes';
import { finalDiagnoses, lastEvolution } from '../utils/problems';
import { antStatus } from './problemStatus';
import { ALL_DEFS, collectLabColumns, displayToIso, fmt, level } from './labs';
import { tr } from '../i18n';

/**
 * Resumen clínico completo, redactado como lo escribe el médico: quién es, sus antecedentes, sus internaciones,
 * por qué consulta ahora, qué recibe, su último laboratorio y qué se recomienda.
 * Se arma solo con lo que está escrito en la ficha (sin IA) y el médico lo corrige antes de enviarlo.
 */
type Visit = Partial<ConsultationRecord> & { date: string };

const s = (x?: string) => String(x || '').trim();
const end = (x: string) => x.replace(/[\s.;,]+$/, '');
/** "Hipertensión arterial" → "hipertensión arterial"; las siglas (EPOC, HTA) quedan igual. */
const low = (x: string) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]/.test(x) ? x[0].toLowerCase() + x.slice(1) : x);
const name = (x: string) => low(tr(end(dxNameOnly(s(x)))));
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${tr('y')} ${l[l.length - 1]}`);
const filled = (l?: Medication[]) => (l || []).filter(m => s(m.drug));
const uniq = (l: string[]) => l.filter((x, i) => x && l.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i);

/** Consultas de la más nueva a la más vieja; la que está abierta (aunque no esté guardada) reemplaza a su versión guardada. */
function visitsOf(p: Patient, consult?: PlanConsult | null): Visit[] {
  const open = consult as Partial<ConsultationRecord> | null | undefined;
  const useOpen = !!open && !!(s(open.motive) || open.diagnoses?.length || filled(open.medications).length || s(open.goals));
  const saved = (p.history || []).filter(h => !(useOpen && open!.id !== undefined && String(h.id) === String(open!.id)));
  return [...(useOpen ? [{ ...open, date: open!.date || todayStr() }] : []), ...saved]
    .sort((a, b) => dmyToIso(b.date).localeCompare(dmyToIso(a.date)));
}

const staysOf = (p: Patient): Admission[] => [...(p.admissions || [])].sort((a, b) => dmyToIso(b.date).localeCompare(dmyToIso(a.date)));

/** Tratamiento e indicaciones vigentes: lo más nuevo entre las consultas y las altas de internación. */
export function currentPlan(p: Patient, consult?: PlanConsult | null) {
  const src = [
    ...visitsOf(p, consult).map(v => ({ date: v.date, from: 'consulta', meds: filled(v.medications), advice: s(v.goals), next: v.nextVisit ? isoToDisplay(v.nextVisit) : '' })),
    ...staysOf(p).filter(a => a.discharge).map(a => ({ date: a.discharge!.date, from: 'alta', meds: filled(a.discharge!.medications), advice: s(a.discharge!.indications), next: s(a.discharge!.followUp) })),
  ].sort((a, b) => dmyToIso(b.date).localeCompare(dmyToIso(a.date)));
  return { meds: src.find(x => x.meds.length), advice: src.find(x => x.advice), next: src[0]?.next ? { date: src[0].date, text: src[0].next } : null };
}

const medLine = (m: Medication) => {
  const how = [m.dose, m.freq].map(s).filter(Boolean).join(' ');
  return [[s(m.drug), s(m.conc)].filter(Boolean).join(' '), how].filter(Boolean).join(', ') + (s(m.duration) ? ` (${s(m.duration)})` : '');
};

/** El laboratorio más nuevo: valores cargados por fecha o, si es más reciente, el texto de una consulta o internación. */
function lastLab(p: Patient, visits: Visit[]): { iso: string; text: string } | null {
  const byDate = new Map<string, string[]>();
  for (const c of collectLabColumns(p)) {
    byDate.set(c.date, Object.keys(c.values).filter(k => ALL_DEFS[k]).map(k => {
      const d = ALL_DEFS[k], lv = level(d, c.values[k], p.gender);
      return `${tr(d.label)} ${fmt(c.values[k], d.decimals)} ${d.unit || ''}`.trim() + (lv === 'near' || lv === 'far' ? ` (${tr('fuera de rango')})` : '');
    }));
  }
  for (const r of (p.labResults || []).filter(x => !x.deleted && x.date)) {
    const ex = (r.extra || []).filter(e => s(e.value)).map(e => `${e.name} ${s(e.value)} ${e.unit || ''}`.trim());
    if (ex.length) byDate.set(r.date, uniq([...(byDate.get(r.date) || []), ...ex]));
  }
  const free = [
    ...visits.flatMap(v => (v.studyResults || []).filter(x => /laborat/i.test(x.type) && s(x.content)).map(x => ({ iso: displayToIso(v.date), text: s(x.content) }))),
    ...(p.admissions || []).flatMap(a => (a.evolutions || []).filter(e => s(e.labs)).map(e => ({ iso: displayToIso(e.date), text: s(e.labs) }))),
  ];
  const all = [...[...byDate].filter(([, l]) => l.length).map(([iso, l]) => ({ iso, text: l.join('; ') })), ...free];
  // Con la misma fecha gana lo cargado por valores (va primero).
  return all.sort((a, b) => b.iso.localeCompare(a.iso))[0] || null;
}

export function clinicalSummary(p: Patient, consult?: PlanConsult | null): string {
  const visits = visitsOf(p, consult);
  const v = visits[0];
  const f = p.gender === 'F', m = p.gender === 'M';
  const g = (fem: string, mas: string) => (f ? fem : m ? mas : `${mas}/a`);
  const age = patientAgeYears(p);
  const out: string[] = [];

  // Quién es y sus antecedentes. El diagnóstico que nació en la consulta actual no es un antecedente.
  const now = new Set((v?.diagnoses || []).map(d => dxKey(d)));
  const ants = uniq((p.structuredAntecedents || [])
    .filter(a => s(a.name) && isStandingAntecedent(a) && !(now.has(dxKey({ code: a.code || '', name: a.name })) && a.dxDate === v?.date))
    .map(a => name(a.name)));
  const who = [`${tr('Paciente')} ${s(p.fullName)}`, f ? tr('sexo femenino') : m ? tr('sexo masculino') : '', age !== null ? `${age} ${tr('años')}` : ''].filter(Boolean).join(', ');
  const free = end(s(p.antecedents));
  const pending = (p.structuredAntecedents || []).some(a => antStatus(a) === 'pendiente');
  out.push([
    `${who}, ${ants.length ? `${tr('con antecedentes patológicos de')} ${list(ants)}` : free ? tr('con los siguientes antecedentes') : pending ? tr('con antecedentes todavía por confirmar') : tr('sin antecedentes patológicos registrados')}${!ants.length && free ? `: ${free}` : ''}.`,
    ants.length && free ? `${tr('Otros antecedentes')}: ${free}.` : '',
    s(p.allergies) ? `${tr('Alergias')}: ${end(s(p.allergies))}.` : '',
  ].filter(Boolean).join(' '));

  const solved = uniq((p.structuredAntecedents || []).filter(a => s(a.name) && antStatus(a) === 'resuelto').map(a => name(a.name)));
  if (solved.length) out[0] += ` ${tr('Ya resueltos')}: ${list(solved)}.`;

  // Internaciones, de la más vieja a la más nueva
  const stays = staysOf(p).reverse().map(a => {
    const dx = uniq(finalDiagnoses(a).map(name));
    const why = dx.length ? ` ${tr('por')} ${list(dx)}` : s(a.reason) ? ` ${tr('por')} ${low(end(s(a.reason)))}` : '';
    const at = s(a.sanatorium) ? ` ${tr('en')} ${s(a.sanatorium)}` : '';
    if (a.discharge) return `${tr(g('Estuvo internada', 'Estuvo internado'))} ${tr('del')} ${a.date} ${tr('al')} ${a.discharge.date}${at}${why}${a.discharge.condition ? `; ${tr('condición al alta')}: ${tr(a.discharge.condition).toLowerCase()}` : ''}.`;
    const evo = lastEvolution(a);
    return `${tr(g('Internada', 'Internado'))} ${tr('desde el')} ${a.date}${at}${why}.${evo && s(evo.evolution) ? ` ${tr('Última evolución')} (${evo.date}): ${end(s(evo.evolution))}.` : ''}`;
  });
  if (stays.length) out.push(stays.join(' '));

  // Preoperatorio y evaluación laboral más recientes. Lo propio del trabajo (empresa, accidentes) queda en su certificado.
  const last = <T extends { date: string }>(l?: T[]) => [...(l || [])].sort((a, b) => dmyToIso(b.date).localeCompare(dmyToIso(a.date)))[0];
  const pre = last(p.preopEvaluations), occ = last((p.occupationalHistory || []).filter(e => e.status !== 'draft'));
  const other: string[] = [];
  if (pre) other.push(`${tr('Evaluación preoperatoria')} (${pre.date})${s(pre.procedure) ? `, ${tr('cirugía propuesta')}: ${low(end(s(pre.procedure)))}` : ''}${[pre.asa && `ASA ${pre.asa}${pre.asaE ? ' E' : ''}`, pre.rcri && `Lee ${pre.rcri}`].filter(Boolean).map(x => `; ${x}`).join('')}.`);
  if (occ?.aptitude) other.push(`${tr('Evaluación médica laboral')} (${occ.date}): ${tr(occ.aptitude).toLowerCase()}.`);
  if (other.length) out.push(other.join(' '));

  // Consulta actual (o la última guardada, con su fecha)
  if (v) {
    const dx = uniq((v.diagnoses || []).map(d => name(d.name)));
    const motive = low(end(s(v.motive)));
    const head = v.date === todayStr() ? `${tr('Actualmente consulta')} (${v.date})` : `${tr('Última consulta')}: ${v.date}`;
    if (motive || dx.length) out.push(`${head}${motive ? `${v.date === todayStr() ? '' : ','} ${tr('por')} ${motive}` : ''}.${dx.length ? ` ${tr('Diagnóstico')}: ${list(dx)}.` : ''}`);
  }

  // Tratamiento: la última receta y, aparte, lo habitual de sus antecedentes que no esté en ella
  const plan = currentPlan(p, consult);
  const t: string[] = [];
  if (plan.meds) t.push(`${tr(plan.meds.from === 'alta' ? 'Tratamiento indicado al alta' : 'Tratamiento indicado en la consulta')} (${plan.meds.date}): ${plan.meds.meds.map(medLine).join('; ')}.`);
  const already = (plan.meds?.meds || []).map(x => s(x.drug).toLowerCase());
  const usual = uniq((p.structuredAntecedents || []).filter(a => isStandingAntecedent(a) && a.treatment && s(a.medication))
    .flatMap(a => s(a.medication).split(/\s*;\s*/)).map(end)
    .filter(x => x && !already.some(d => x.toLowerCase().includes(d) || d.includes(x.toLowerCase().split(/\s+/)[0]))));
  if (usual.length) t.push(`${tr('Medicación habitual registrada en sus antecedentes')}: ${usual.join('; ')}.`);
  if (t.length) out.push(t.join(' '));

  // Último laboratorio y otros estudios de la última consulta
  const lab = lastLab(p, visits);
  const st: string[] = [];
  if (lab) st.push(`${tr('Último laboratorio')} (${isoToDisplay(lab.iso)}): ${end(lab.text)}.`);
  (v?.studyResults || []).filter(x => !/laborat/i.test(x.type) && s(x.content)).forEach(x => st.push(`${tr(x.type)} (${v!.date}): ${end(s(x.content))}.`));
  if (st.length) out.push(st.join(' '));

  // Lo que no es de hoy lleva la fecha en que se indicó ("en 7 días" solo se entiende con ella).
  const on = (d: string) => (d === todayStr() ? '' : ` (${d})`);
  const rec = [plan.advice ? `${tr('Se recomienda')}${on(plan.advice.date)}: ${low(end(plan.advice.advice))}.` : '', plan.next ? `${tr('Próximo control')}${on(plan.next.date)}: ${low(end(plan.next.text))}.` : ''].filter(Boolean);
  if (rec.length) out.push(rec.join(' '));
  return out.join('\n\n');
}
