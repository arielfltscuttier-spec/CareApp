/** Pantalla única del internado y origen de los signos del preoperatorio. Todos los pacientes son inventados. */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Patient } from '../src/types/clinical';
import type { Admission, PreopEvaluation } from '../src/types/hospital';
import { inpatientTasks, missingDays, saveTask, vitalsByDay } from '../src/utils/inpatientBoard';
import { mergePatient } from '../src/utils/merge';
import { suggestScores, vitalsGroups } from '../src/data/preopAuto';
import { InpatientTasks, VitalsTrend } from '../src/components/InpatientBoard';
import { DischargeEditor, newDischargeFor } from '../src/components/InpatientEditors';
import { newPreopFor } from '../src/components/PreopEditor';
import { PreopDocument } from '../src/components/documents/HospitalDocuments';
import { DEFAULT_DOCTOR } from '../src/config/doctor';

vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} }); });
const V = { pa: '130/80', pulse: '90', fr: '18', so2: '95', temp: '37', hgt: '' };
const evo = (id: number, date: string, o = {}) => ({ id, date, time: '08:00', diagnoses: [], evolution: '', plan: '', vitals: V, ...o });
const adm = (o = {}) => ({ id: 'a1', date: '28/12/2026', time: '10:00', status: 'active', diagnoses: ['Neumonía'], reason: '', createdAt: '', evolutions: [],
  entry: { vitals: { ...V, weight: '80' }, pendingStudies: 'Hemocultivo; PCR\nNinguno', plan: 'Iniciar ATB. Solicitar Rx de tórax.' }, ...o }) as unknown as Admission;
const P = (o = {}) => ({ id: '1', fullName: 'Ficticia', gender: 'F', history: [], structuredAntecedents: [], admissions: [adm()], ...o }) as unknown as Patient;
const texts = (a: Admission) => inpatientTasks(a).open.map(x => x.text);

describe('pendientes de la internación', () => {
  it('salen de lo pedido en el ingreso y en el plan, sin inventar', () => {
    expect(texts(adm({ evolutions: [evo(1, '29/12/2026', { plan: 'Continuar igual. Interconsulta con infectología; No solicitar TAC' })] })))
      .toEqual(['Hemocultivo', 'PCR', 'Solicitar Rx de tórax', 'Interconsulta con infectología']);
    expect(texts(adm({ entry: undefined }))).toEqual([]);
  });
  it('se marca, se reabre y se quita; lo repetido aparece una vez', () => {
    let a = adm({ evolutions: [evo(1, '29/12/2026', { plan: 'Solicitar Rx de torax' })] });
    expect(texts(a)).toEqual(['Hemocultivo', 'PCR', 'Solicitar Rx de tórax']);
    const row = inpatientTasks(a).open[0];
    a = saveTask(a, row, { doneOn: '30/12/2026' });
    expect(texts(a)).not.toContain('Hemocultivo'); expect(inpatientTasks(a).done[0]).toMatchObject({ text: 'Hemocultivo', doneOn: '30/12/2026' });
    a = saveTask(a, inpatientTasks(a).done[0], { doneOn: undefined });
    expect(texts(a)[0]).toBe('Hemocultivo'); expect(a.tasks).toHaveLength(1);
    a = saveTask(a, inpatientTasks(a).open[0], { deleted: true });
    expect(texts(a)).toEqual(['PCR', 'Solicitar Rx de tórax']);
  });
  it('marcar en el celular no pisa la evolución escrita en la computadora, ni al revés', () => {
    const base = adm({ editedAt: '2026-12-29T08:00' });
    const pc = P({ updatedAt: '2026-12-29T09:00', admissions: [{ ...base, evolutions: [evo(1, '29/12/2026')], editedAt: '2026-12-29T09:00' }] });
    const cel = P({ updatedAt: '2026-12-29T10:00', admissions: [saveTask(base, inpatientTasks(base).open[0], { doneOn: '29/12/2026' })] });
    for (const m of [mergePatient(pc, cel), mergePatient(cel, pc)]) { expect(m.admissions![0].evolutions).toHaveLength(1); expect(inpatientTasks(m.admissions![0]).done).toHaveLength(1); }
  });
  it('el alta muestra lo que quedó sin marcar', () => {
    const h = renderToStaticMarkup(<DischargeEditor patient={P()} admission={adm()} initial={newDischargeFor(adm())} onClose={() => {}} onSave={() => {}} onPrint={() => {}} />);
    expect(h).toContain('Quedan 3 pendientes sin marcar'); expect(h).toContain('Hemocultivo');
    expect(renderToStaticMarkup(<InpatientTasks admission={adm()} onChange={() => {}} />)).toContain('Pendientes (3)');
  });
});

describe('días y signos', () => {
  it('días sin evolución, hasta hoy o el alta', () => {
    const a = adm({ evolutions: [evo(1, '30/12/2026')] });
    expect(missingDays(a, '01/01/2027')).toEqual(['29/12/2026', '31/12/2026', '01/01/2027']);
    expect(missingDays(adm(), '28/12/2026')).toEqual([]);
    expect(missingDays(adm({ status: 'discharged', discharge: { date: '29/12/2026' } }), '05/01/2027')).toEqual(['29/12/2026']);
  });
  it('reconoce los signos copiados del día anterior y de qué día vienen', () => {
    const a = adm({ evolutions: [evo(2, '30/12/2026'), evo(1, '29/12/2026'), evo(3, '31/12/2026', { vitals: { ...V, pa: '120/80' } })] });
    expect(vitalsByDay(a).map(d => d.copiedFrom)).toEqual([undefined, '28/12/2026', '28/12/2026', undefined]);
    expect(renderToStaticMarkup(<VitalsTrend admission={a} dayKey="3" />)).toContain('confirme que se midieron');
    expect(vitalsByDay(adm({ evolutions: [evo(1, '29/12/2026', { vitals: {} })], entry: undefined }))[1].copiedFrom).toBeUndefined();
  });
});

describe('preoperatorio: fecha y origen de los signos', () => {
  const visits = [{ id: 2, date: '20/12/2026', diagnoses: [], vitals: { weight: '82', height: '' } }, { id: 1, date: '03/05/2026', diagnoses: [], vitals: { weight: '90', height: '165' } }];
  it('cada signo lleva su fecha; peso y talla de otra consulta no pasan por actuales', () => {
    const e = newPreopFor(P({ admissions: [], history: visits }), { from: 'consulta', date: '28/12/2026', vitals: { pa: '150/90', weight: '', height: '' } });
    expect(e.vitals).toMatchObject({ pa: '150/90', weight: '82', height: '165', bmi: '30.1' });
    expect(e.vitalsOrigin).toMatchObject({ pa: { date: '28/12/2026', from: 'consulta' }, weight: { date: '20/12/2026' }, height: { date: '03/05/2026' } });
    expect(vitalsGroups(e.vitals, e.vitalsOrigin).map(g => g.origin)).toEqual(['Consulta 28/12/2026', 'Consulta 20/12/2026', 'Consulta 03/05/2026']);
    const h = renderToStaticMarkup(<PreopDocument patient={P()} data={e} profile={DEFAULT_DOCTOR} />);
    expect(h).toContain('Consulta 28/12/2026'); expect(h).toContain('PA 150/90 mmHg');
  });
  it('no usa un peso tomado después de la evaluación', () => {
    expect(newPreopFor(P({ admissions: [], history: visits }), { from: 'consulta', date: '01/12/2026' }).vitals?.weight).toBe('90');
  });
  it('desde la internación distingue ingreso y evolución', () => {
    const e = newPreopFor(P(), { from: 'internacion', vitals: { pa: '120/80', weight: '80' }, vitalsOrigin: { pa: { date: '30/12/2026', from: 'evolucion' }, weight: { date: '28/12/2026', from: 'ingreso' } } });
    expect(vitalsGroups(e.vitals, e.vitalsOrigin)).toEqual([{ origin: 'Evolución 30/12/2026', text: 'PA 120/80 mmHg' }, { origin: 'Al ingreso 28/12/2026', text: 'Peso 80 kg' }]);
  });
  it('las evaluaciones viejas se imprimen como antes', () => expect(vitalsGroups({ pa: '120/80', weight: '70' })).toEqual([{ origin: '', text: 'PA 120/80 mmHg · Peso 70 kg' }]));
  it('la edad es la cumplida el día de la evaluación', () => {
    const e = { id: 1, date: '20/12/2026', diagnosis: '', procedure: '', history: {}, exam: {}, labs: {} } as unknown as PreopEvaluation;
    expect(suggestScores(P({ birthDate: '1965-12-25' }), e).caprini.why).toEqual(['60 años (+1)']);
    expect(suggestScores(P({ birthDate: '1965-12-20' }), e).caprini.why).toEqual(['61 años (+2)']);
  });
});
