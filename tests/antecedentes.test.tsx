/** Antecedentes y patologías entre internación, preoperatorio, evaluación laboral y ficha. Todos los pacientes son inventados. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActiveAdmissionCard, ProblemsPanel } from '../src/components/ProblemsPanel';
import { clinicalSummary } from '../src/data/clinicalSummary';
import { autofillOccupational } from '../src/data/occupationalAuto';
import { applyPreopToPatient, autofillPreop } from '../src/data/preopAuto';
import { antStatus } from '../src/data/problemStatus';
import type { Medication, Patient, StructuredAntecedent } from '../src/types/clinical';
import type { Admission, DischargeInfo, Evolution, PreopEvaluation } from '../src/types/hospital';
import { emptyOrders } from '../src/types/hospital';
import type { OccupationalEvaluation } from '../src/types/occupational';
import { buildPatientDossier } from '../src/utils/aiDossier';
import { applyListEdit } from '../src/utils/episodes';
import { dischargePatient, entryFor, saveEntryIn } from '../src/utils/inpatientSheets';
import { mergePatient } from '../src/utils/merge';
import { conflictsOf, hasClinicalData, reconcile, reconcileAll, timeline, withStatus } from '../src/utils/problems';

// Algunas pantallas escuchan avisos del navegador al cargarse; acá no hay navegador.
vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} }); });

beforeAll(() => { vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00-03:00') }); });
afterAll(() => { vi.useRealTimers(); });

const P = (o: object = {}) => ({ id: '1', fullName: 'Paciente Inventado', gender: 'F', birthDate: '1970-01-01', history: [], structuredAntecedents: [], antecedents: '', allergies: '', ...o }) as unknown as Patient;
const evo = (date: string, diagnoses: string[], o: object = {}) => ({ id: `e${date}`, date, time: '08:00', diagnoses, evolution: 'Estable', vitals: {}, systems: {}, ...o }) as unknown as Evolution;
const adm = (o: object = {}) => ({ id: 'a1', date: '05/01/2027', time: '10:00', sanatorium: 'Sanatorio Inventado', room: '3', reason: 'Fiebre y tos', diagnoses: [], evolutions: [], status: 'active', ...o }) as unknown as Admission;
const med = (o: object) => ({ id: 'm', drug: '', dose: '', frequency: '', duration: '', ...o }) as unknown as Medication;
const alta = (diagnoses: string[], o: object = {}) => ({ date: '09/01/2027', time: '10:00', condition: 'Mejoría', diagnoses, summary: '', indications: '', medications: [], studyRequests: [], ...o }) as unknown as DischargeInfo;
const preop = (o: object = {}) => ({ id: 'q1', date: '08/01/2027', bloodGroup: '', diagnosis: '', procedure: '', history: {}, historyOtherLabel: '', exam: {}, labs: {}, ...o }) as unknown as PreopEvaluation;
const lab = (basePathologies: string[], o: any = {}) => ({
  id: 'l1', date: '07/01/2027', status: 'completed', examType: 'Periódico Anual', companyName: 'Empresa Inventada', vitals: {}, studies: {}, ...o,
  antecedents: { basePathologies, regularMedication: '', surgicalTrauma: '', declaredWorkAccidents: '', declaredOccupationalDiseases: '', ...o.antecedents },
}) as unknown as OccupationalEvaluation;
const yes = (obs = '') => ({ yes: true, obs });
const find = (p: Patient, re: RegExp) => (p.structuredAntecedents || []).filter(a => re.test(`${a.code} ${a.name}`));
const one = (p: Patient, re: RegExp) => { const l = find(p, re); expect(l, `${re} una sola vez`).toHaveLength(1); return l[0]; };
const st = (p: Patient, re: RegExp) => antStatus(one(p, re));
const decide = (p: Patient, re: RegExp, s: 'activo' | 'resuelto' | 'agudo') => ({ ...p, structuredAntecedents: p.structuredAntecedents!.map(a => (re.test(`${a.code} ${a.name}`) ? withStatus(a, s) : a)) }) as Patient;
const panel = (p: Patient) => renderToStaticMarkup(<ProblemsPanel patient={p} onChange={() => {}} />);
const card = (p: Patient) => renderToStaticMarkup(<ActiveAdmissionCard patient={p} onOpen={() => {}} />);
const emptyOcc = () => ({ antecedents: lab([]).antecedents, vitals: { bp_systolic: '', bp_diastolic: '', pulse: '', weight: '', height: '' }, studies: {} as any });

describe('1. paciente creado solo desde Internación', () => {
  const p0 = reconcile(P({ admissions: [adm({ diagnoses: ['J18.9 - Neumonía', 'N18.3 - Enfermedad renal crónica'] })] }));
  const opened = entryFor(p0, p0.admissions![0]);
  const p = saveEntryIn(p0, 'a1', { ...opened, pathHistory: [{ id: 1, condition: 'I10 - Hipertensión arterial', code: 'I10', treatment: 'Losartán 50 mg', since: '5 años' }] }, opened);
  it('los antecedentes previos quedan activos y el ingreso no se hace crónico solo', () => {
    expect(st(p, /I10/)).toBe('activo');
    expect(one(p, /I10/)).toMatchObject({ treatment: true, medication: 'Losartán 50 mg' });
    expect(st(p, /J18/)).toBe('agudo');
    expect(st(p, /N18/)).toBe('pendiente');
    expect(one(p, /J18/).sources).toMatchObject([{ kind: 'ingreso', id: 'a1', date: '05/01/2027' }]);
  });
  it('se ven en Antecedentes y en la tarjeta de internación activa', () => {
    expect(panel(p)).toMatch(/Por confirmar \(1\)/);
    expect(panel(p)).toContain('Hipertensión arterial');
    expect(card(p)).toMatch(/Internado.*05\/01\/2027.*Fiebre y tos.*Neumonía.*todavía no hay/s);
    expect(card(P({ admissions: [adm({ status: 'discharged' })] }))).toBe('');
  });
  it('los diagnósticos del ingreso no aparecen como antecedente previo de esa misma internación', () => {
    expect(entryFor(p, p.admissions![0]).pathHistory.map(r => r.condition).join()).not.toMatch(/Neumon|renal/);
  });
});

describe('2. la evolución agrega un diagnóstico', () => {
  const p = reconcile(P({ admissions: [adm({ diagnoses: ['J18.9 - Neumonía'], evolutions: [evo('06/01/2027', ['J18.9 - Neumonía', 'E11.9 - Diabetes mellitus tipo 2']), evo('07/01/2027', ['E11.9 - Diabetes mellitus tipo 2'])] })] }));
  it('queda en la cronología y pendiente', () => {
    expect(timeline(p)[0].dx.join()).toMatch(/Diabetes/);
    expect(st(p, /E11/)).toBe('pendiente');
  });
  it('es problema activo solo cuando el médico lo confirma, y se mantiene', () => {
    const ok = reconcile(decide(p, /E11/, 'activo'));
    expect(st(ok, /E11/)).toBe('activo');
    expect(antStatus(one(reconcile({ ...ok, admissions: [adm({ evolutions: [evo('08/01/2027', ['E11.9 - Diabetes mellitus tipo 2'])] })] }), /E11/))).toBe('activo');
  });
  it('«sospecha de» no es un diagnóstico confirmado', () => {
    const s = reconcile(P({ admissions: [adm({ evolutions: [evo('06/01/2027', ['I26 - Sospecha de tromboembolismo pulmonar'])] })] }));
    expect(st(s, /tromboembolismo/)).toBe('pendiente');
    expect(card(s)).toMatch(/En estudio:.*tromboembolismo/s);
  });
});

describe('3. alta', () => {
  const base = reconcile(P({ admissions: [adm({ diagnoses: ['J18.9 - Neumonía', 'I10 - Hipertensión arterial'], evolutions: [evo('06/01/2027', ['J18.9 - Neumonía', 'I10 - Hipertensión arterial'])] })] }));
  const p = dischargePatient(base, 'a1', alta(['J18.9 - Neumonía (resuelta)', 'I10 - Hipertensión arterial'], {
    medications: [med({ drug: 'Amoxicilina', duration: '7 días', forDx: ['J18'] }), med({ drug: 'Losartán', dose: '50 mg', duration: '3 meses', forDx: ['I10'] })],
  }));
  it('no duplica y lo resuelto no queda activo', () => {
    expect(p.structuredAntecedents).toHaveLength(2);
    expect(st(p, /J18/)).toBe('resuelto');
    expect(st(p, /I10/)).toBe('activo');
    expect(one(p, /I10/).sources!.map(s => s.kind).sort()).toEqual(['alta', 'evolucion', 'ingreso']);
  });
  it('cada tratamiento va a su diagnóstico y el antibiótico corto no queda como habitual', () => {
    expect(one(p, /I10/).medication).toMatch(/Losartán/);
    expect(JSON.stringify(p.structuredAntecedents)).not.toMatch(/Amoxicilina/);
  });
  it('sin vínculo y con varios diagnósticos no se adivina a cuál corresponde', () => {
    const q = dischargePatient(base, 'a1', alta(['J18.9 - Neumonía', 'I10 - Hipertensión arterial'], { medications: [med({ drug: 'Losartán', duration: '3 meses' })] }));
    expect(one(q, /I10/).medication).toBeFalsy();
    expect(st(q, /J18/)).toBe('agudo');
  });
  it('una sola fila por internación en la cronología', () => expect(timeline(p).filter(r => r.kind === 'internacion')).toHaveLength(1));
});

describe('4. preoperatorio', () => {
  const e = preop({
    procedure: 'Colecistectomía', historyOtherLabel: 'E03.9 - Hipotiroidismo; Dolor de rodilla', meds: ['Warfarina / acenocumarol'],
    history: { hta: yes('Enalapril 10 mg'), diabetes: { yes: false, obs: '' }, acv: yes(), cardiopatia: yes(), asma: yes(), otras: yes('Celiaquía'), alergia: yes('Penicilina'), fuma: yes('10 por día'), alcohol: { yes: false, obs: '' }, quirurgicos: yes('Cesárea 2010') },
  });
  const p = applyPreopToPatient(P(), e, true);
  it('las filas conocidas pasan con su estado y tratamiento', () => {
    expect(one(p, /hipertens|HTA|I10/i)).toMatchObject({ treatment: true, medication: 'Enalapril 10 mg' });
    expect(st(p, /hipertens|HTA|I10/i)).toBe('activo');
    expect(st(p, /asma/i)).toBe('activo');
    expect(find(p, /diabet/i)).toHaveLength(0);
  });
  it('«Otras»: con CIE-10 crónico queda activa, sin CIE-10 queda por confirmar', () => {
    expect(st(p, /E03/)).toBe('activo');
    expect(st(p, /rodilla/)).toBe('pendiente');
    expect(st(p, /Celiaqu/)).toBe('pendiente');
  });
  it('alergias, hábitos y cirugías llegan a la ficha; la cirugía propuesta no figura como hecha', () => {
    expect(p.allergies).toBe('Penicilina');
    expect(p.baseline?.smoking).toBe('activo');
    expect(st(p, /Cesárea/)).toBe('antecedente');
    expect(st(p, /Colecistectom/)).toBe('pendiente');
  });
  it('alergia «Sí» sin detalle avisa y no borra la que ya estaba', () => {
    const sin = preop({ history: { alergia: yes() } });
    expect(applyPreopToPatient(P({ allergies: 'Niega' }), sin, true).allergies).toMatch(/falta especificar/);
    expect(applyPreopToPatient(P({ allergies: 'Dipirona' }), sin, true).allergies).toBe('Dipirona');
  });
  it('los remedios a revisar quedan solo en la hoja', () => {
    expect(p.preopEvaluations![0].meds).toEqual(['Warfarina / acenocumarol']);
    expect(JSON.stringify(p.structuredAntecedents)).not.toMatch(/arfarina/);
  });
});

describe('5. preoperatorio iniciado desde internación', () => {
  const p = reconcile(P({
    history: [
      { id: 'h1', date: '20/12/2026', motive: 'Control', diagnoses: [{ code: 'I10', name: 'Hipertensión arterial', chronic: true }], medications: [med({ drug: 'Aspirina 100 mg', duration: '90 días' })] },
      { id: 'h0', date: '01/02/2025', motive: 'Trombosis', diagnoses: [{ code: 'J06', name: 'Resfrío' }], medications: [med({ drug: 'Warfarina 5 mg', duration: '30 días' })] },
    ],
    admissions: [adm({ diagnoses: ['K80.2 - Litiasis vesicular'], evolutions: [evo('07/01/2027', ['K80.2 - Litiasis vesicular'], { orders: { ...emptyOrders(), meds: [{ id: 1, drug: 'Enoxaparina', dose: '40 mg', route: 'SC', freq: '24 h', note: '' }] } })] })],
  }));
  const e = autofillPreop(p, preop({ diagnosis: 'I10 - Hipertensión arterial' }), { from: 'internacion', admissionId: 'a1', diagnosis: 'K80.2 - Litiasis vesicular', meds: [] });
  it('usa el diagnóstico y la medicación de esta internación y de la ficha, con su origen', () => {
    expect(e.diagnosis).toMatch(/Litiasis/);
    expect(e.meds).toEqual(expect.arrayContaining(['Aspirina', 'Heparina de bajo peso']));
    expect(e.medsOrigin!['Heparina de bajo peso']).toMatch(/internación actual/);
  });
  it('una receta vieja no se marca como actual', () => expect(e.meds!.join()).not.toMatch(/Warfarina/));
  it('si la última receta ya terminó, se pregunta', () => {
    const q = autofillPreop(P({ history: [{ id: 'h0', date: '01/02/2025', motive: '', diagnoses: [], medications: [med({ drug: 'Warfarina 5 mg', duration: '30 días' })] }] }), preop(), { from: 'ficha' });
    expect(q.meds || []).toEqual([]);
    expect(q.medsAsk!.join()).toMatch(/Warfarina.*01\/02\/2025/);
  });
});

describe('6. evaluación laboral de un paciente con solo internación', () => {
  const p = dischargePatient(P({ admissions: [adm({ diagnoses: ['J18.9 - Neumonía'] })] }), 'a1', alta(['J18.9 - Neumonía', 'E11.9 - Diabetes mellitus tipo 2', 'M54.5 - Lumbalgia'], {
    medications: [med({ drug: 'Metformina 850 mg', duration: '3 meses' }), med({ drug: 'Amoxicilina', duration: '7 días' })],
  }));
  const f = autofillOccupational(p, emptyOcc(), '10/01/2027');
  it('trae lo activo con procedencia y fecha; lo agudo no', () => {
    expect(f.antecedents.basePathologies).toEqual(['E11.9 - Diabetes mellitus tipo 2']);
    expect(Object.values(f.antecedents.origins!)[0]).toContain('Alta 09/01/2027');
    expect(f.antecedents.regularMedication).toMatch(/Metformina/);
    expect(f.antecedents.regularMedication).not.toMatch(/Amoxicilina/);
  });
  it('avisa la internación, lo pendiente y el tratamiento corto', () => {
    expect(f.notes.join('\n')).toMatch(/Internación del 05\/01\/2027 al 09\/01\/2027/);
    expect(f.notes.join('\n')).toMatch(/Por confirmar.*Lumbalgia/);
    expect(f.notes.join('\n')).toMatch(/Amoxicilina/);
  });
  it('lo ocupacional no se mezcla con enfermedades comunes', () => {
    const q = reconcile({ ...p, occupationalHistory: [lab(f.antecedents.basePathologies, { antecedents: { origins: f.antecedents.origins, declaredWorkAccidents: 'Corte de mano 2020', declaredOccupationalDiseases: 'Dermatitis por guantes' } })] });
    expect(find(q, /Corte|Dermatitis/)).toHaveLength(0);
    expect(panel(q)).toMatch(/Datos laborales.*Corte de mano 2020.*Dermatitis por guantes/s);
    one(q, /E11/);
  });
});

describe('7. patología laboral', () => {
  const list = ['Dolor de hombro', 'I10 - Hipertensión arterial', 'J18.9 - Neumonía', 'Z57.0 - Exposición ocupacional al ruido'];
  it('sin CIE-10 pendiente, crónica activa, aguda como episodio, ocupacional aparte', () => {
    const p = reconcile(P({ occupationalHistory: [lab(list)] }));
    expect([st(p, /hombro/), st(p, /I10/), st(p, /J18/), st(p, /Z57/)]).toEqual(['pendiente', 'activo', 'agudo', 'laboral']);
    expect(panel(p)).toMatch(/Por confirmar \(1\).*Problemas activos.*Hipertensión.*Datos laborales.*ruido.*Episodios agudos \(1\)/s);
  });
  it('en borrador, lo crónico espera confirmación', () => {
    const d = reconcile(P({ occupationalHistory: [lab(list, { status: 'draft' })] }));
    expect(st(d, /I10/)).toBe('pendiente');
    expect(st(reconcile({ ...d, occupationalHistory: [lab(list)] }), /I10/)).toBe('activo');
  });
});

describe('8. editar o borrar la hoja de origen', () => {
  const p = reconcile(P({ admissions: [adm({ status: 'discharged', discharge: alta(['I10 - Hipertensión arterial']) })], occupationalHistory: [lab(['I10 - Hipertensión arterial', 'E11.9 - Diabetes mellitus tipo 2'])] }));
  it('si está en otra fuente, sigue igual', () => {
    const q = reconcile({ ...p, occupationalHistory: [] });
    expect(st(q, /I10/)).toBe('activo');
    expect(one(q, /I10/).sources!.every(s => s.kind === 'alta' && !s.gone)).toBe(true);
    expect(conflictsOf(q, one(q, /I10/))).toEqual([]);
  });
  it('si era la única fuente, no se borra: se pregunta', () => {
    const q = reconcile({ ...p, occupationalHistory: [lab(['I10 - Hipertensión arterial'])] });
    expect(st(q, /E11/)).toBe('pendiente');
    expect(conflictsOf(q, one(q, /E11/))[0]).toMatch(/se borró/);
    const ok = reconcile(decide(q, /E11/, 'activo'));
    expect(st(ok, /E11/)).toBe('activo');
    expect(conflictsOf(ok, one(ok, /E11/))).toEqual([]);
  });
  it('lo que el médico quitó no vuelve', () => {
    const q = reconcile({ ...p, structuredAntecedents: p.structuredAntecedents!.filter(a => a.code.slice(0, 3) !== 'E11') });
    expect(find(reconcile({ ...q }), /E11/)).toHaveLength(0);
  });
  it('un «No» del preoperatorio se muestra como contradicción y no borra', () => {
    const q = applyPreopToPatient(p, preop({ history: { hta: { yes: false, obs: '' } } }), true);
    expect(st(q, /I10/)).toBe('activo');
    expect(conflictsOf(q, one(q, /I10/)).join()).toMatch(/respondió «No»/);
  });
  it('guardar una pantalla vieja no borra lo que entró desde otra', () => {
    const A = { code: 'I10', name: 'Hipertensión', treatment: false, medication: '', time: '' } as StructuredAntecedent;
    const B = { ...A, code: 'E11', name: 'Diabetes' }, C = { ...A, code: 'J45', name: 'Asma' };
    expect(applyListEdit([A, B], [A], [A, C]).map(x => x.code)).toEqual(['I10', 'E11', 'J45']);
    expect(applyListEdit([A, B], [A], []).map(x => x.code)).toEqual(['E11']);
  });
});

describe('9. migración de fichas viejas', () => {
  const old = (o: object = {}) => P({
    history: [{ id: 'h1', date: '01/06/2026', motive: '', diagnoses: [{ code: 'J03', name: 'Amigdalitis' }, { code: 'E11.9', name: 'Diabetes mellitus tipo 2' }], medications: [] }],
    admissions: [adm({ date: '01/03/2026', status: 'discharged', diagnoses: ['J18.9 - Neumonía'], evolutions: [evo('02/03/2026', ['N39.0 - Infección urinaria'])], discharge: alta(['J18.9 - Neumonía', 'I10 - Hipertensión arterial'], { date: '05/03/2026' }) })],
    occupationalHistory: [lab(['I10 - Hipertensión arterial'])], ...o,
  });
  for (const [name, p0] of [['nunca migrada', old()], ['migrada por la versión anterior', old({ antecedentsBackfilled: true, structuredAntecedents: [{ code: 'I10', name: 'Hipertensión arterial', time: '', treatment: true, medication: 'Losartán' }] })]] as const) {
    it(`${name}: idempotente, sin duplicados y sin promover lo agudo`, () => {
      const p1 = reconcile(p0), copy = JSON.parse(JSON.stringify(p1));
      expect(reconcile(p1)).toBe(p1);
      expect(reconcile(copy)).toEqual(p1);
      const keys = p1.structuredAntecedents!.map(a => a.code.slice(0, 3));
      expect(new Set(keys).size).toBe(keys.length);
      expect(st(p1, /I10/)).toBe('activo');
      for (const a of find(p1, /J18|J03|N39/)) expect(antStatus(a)).toBe('agudo');
      expect(p1.updatedAt).toBe(p0.updatedAt);
    });
  }
  it('no pisa lo que ya estaba y pregunta lo que faltaba', () => {
    const p = reconcile(old({ antecedentsBackfilled: true, structuredAntecedents: [{ code: 'I10', name: 'Hipertensión arterial', time: '', treatment: true, medication: 'Losartán' }] }));
    expect(one(p, /I10/).medication).toBe('Losartán');
    expect(st(p, /E11/)).toBe('pendiente');
  });
  it('es incremental: una hoja nueva entra aunque la ficha ya esté migrada', () => {
    const p = reconcile(old());
    expect(st(reconcile({ ...p, admissions: [adm({ id: 'a2', diagnoses: ['K35 - Apendicitis aguda'] }), ...p.admissions!] }), /K35/)).toBe('agudo');
  });
  it('la lista completa no se vuelve a procesar si nada cambió', () => { const l = reconcileAll([old()]); expect(reconcileAll(l)).toBe(l); });
  it('al unir dos equipos gana la decisión más nueva', () => {
    const p = reconcile(P({ admissions: [adm({ evolutions: [evo('06/01/2027', ['E11.9 - Diabetes mellitus tipo 2'])] })] }));
    const m = reconcile(mergePatient({ ...p, updatedAt: '2027-01-10T13:00:00Z' }, { ...decide(p, /E11/, 'activo'), updatedAt: '2027-01-10T12:30:00Z' }));
    expect(st(m, /E11/)).toBe('activo');
  });
});

describe('10. resumen sin consultas ni laboratorio', () => {
  it('sin datos no se ofrece', () => expect(hasClinicalData(P())).toBe(false));
  const cases: [string, Patient, RegExp][] = [
    ['hospitalización', reconcile(P({ admissions: [adm({ diagnoses: ['J18.9 - Neumonía'] })] })), /Neumonía/i],
    ['preoperatorio', applyPreopToPatient(P(), preop({ diagnosis: 'K80.2 - Litiasis vesicular', procedure: 'Colecistectomía', history: { hta: yes() } }), true), /Colecistectomía/i],
    ['laboral', reconcile(P({ occupationalHistory: [lab(['I10 - Hipertensión arterial'])] })), /Hipertensión/i],
  ];
  for (const [name, p, re] of cases) it(`solo ${name}: disponible, con sus datos y sin inventar`, () => {
    expect(hasClinicalData(p)).toBe(true);
    for (const text of [clinicalSummary(p), buildPatientDossier(p)]) {
      expect(text).toMatch(re);
      expect(text).not.toMatch(/undefined|null|NaN|\[object/);
      expect(text).not.toMatch(/diabetes mellitus|metformina/i);
    }
    expect(panel(p)).toMatch(/Historia por fecha \(1\)/);
  });
  it('lo que falta confirmar se dice como tal en el PDF y la IA', () => {
    const p = reconcile(P({ admissions: [adm({ diagnoses: ['N18.3 - Enfermedad renal crónica'] })] }));
    expect(clinicalSummary(p)).not.toMatch(/sin antecedentes/);
    expect(buildPatientDossier(p)).toMatch(/confirmar[^\n]*\n?[^\n]*renal/i);
  });
});
