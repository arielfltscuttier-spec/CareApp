/** Medicación vigente, próximo control, alergias e historia por fecha. Todos los pacientes son inventados. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AllergyLine, PatientGlance, Timeline } from '../src/components/PatientGlance';
import { doseHours, doseSlots, homeTasks, planEnded, planGoalsDate, planMeds } from '../src/data/homePlan';
import type { Medication, Patient } from '../src/types/clinical';
import { allergyState } from '../src/utils/allergies';
import { medicationList, nextControl, timeline } from '../src/utils/problems';

vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} }); });
beforeAll(() => { vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00-03:00') }); });
afterAll(() => { vi.useRealTimers(); });

const P = (o: object = {}) => ({ id: '1', fullName: 'Paciente Inventado', gender: 'F', history: [], structuredAntecedents: [], antecedents: '', allergies: '', ...o }) as unknown as Patient;
const med = (drug: string, duration = '', o: object = {}) => ({ drug, conc: '', presentation: '', qty: '', dose: '1', freq: 'cada 12 horas', duration, ...o }) as Medication;
const visit = (date: string, medications: Medication[], o: object = {}) => ({ id: date, date, diagnoses: [], studyRequests: [], vitals: {}, motive: 'Control', goals: '', medications, ...o });
const drugs = (p: Patient, c?: object) => planMeds(p, c as any).map(m => m.drug);
const hta = (medication: string) => ({ code: 'I10', name: 'Hipertensión', time: '', treatment: true, medication, status: 'activo' });
const stay = (date: string, medications: Medication[], o: object = {}) => ({ id: 'a', date: '01/01/2027', status: 'discharged', reason: 'Fiebre', diagnoses: [], evolutions: [], discharge: { date, diagnoses: [], medications, followUp: '', ...o } });

describe('remedios de «Mi plan de salud»', () => {
  it('un antibiótico que ya terminó no se imprime ni se pide marcar, y se avisa', () => {
    const p = P({ history: [visit('01/12/2026', [med('Amoxicilina', '7 días'), med('Losartán')])] });
    expect(drugs(p)).toEqual(['Losartán']);
    expect(homeTasks(p).join()).not.toMatch(/Amoxicilina/);
    expect(planEnded(p).map(e => e.med.drug)).toEqual(['Amoxicilina']);
  });
  it('una receta sin duración de hace más de 180 días se pregunta, no se imprime', () => {
    const p = P({ history: [visit('01/03/2026', [med('Warfarina')])] });
    expect(drugs(p)).toEqual([]);
    expect(planEnded(p)[0]).toMatchObject({ date: '01/03/2026', med: { drug: 'Warfarina' } });
  });
  it('el tratamiento que todavía corre se imprime con su horario', () => {
    expect(planMeds(P({ history: [visit('08/01/2027', [med('Amoxicilina', '7 días')])] }))[0]).toMatchObject({ drug: 'Amoxicilina', freq: 'cada 12 horas' });
  });
  it('suma la medicación habitual sin repetirla y conserva el horario de la receta', () => {
    const p = P({ history: [visit('05/01/2027', [med('Losartán', '', { conc: '50 mg' })])], structuredAntecedents: [hta('losartan 50 mg; Hidroclorotiazida 25 mg')] });
    expect(planMeds(p).map(m => [m.drug, m.freq])).toEqual([['Losartán', 'cada 12 horas'], ['Hidroclorotiazida 25 mg', '']]);
  });
  it('si la receta venció pero sigue como tratamiento habitual, no se da por terminada', () => {
    const p = P({ history: [visit('01/03/2026', [med('Losartán')])], structuredAntecedents: [hta('Losartán 50 mg')] });
    expect(drugs(p)).toEqual(['Losartán 50 mg']); expect(planEnded(p)).toEqual([]);
  });
  it('un problema resuelto no aporta medicación', () => expect(drugs(P({ structuredAntecedents: [{ ...hta('Losartán'), status: 'resuelto' }] }))).toEqual([]));
  it('toma lo indicado en un alta posterior a la consulta', () => {
    expect(drugs(P({ history: [visit('01/12/2026', [med('Omeprazol')])], admissions: [stay('08/01/2027', [med('Cefuroxima', '7 días')])] }))).toEqual(['Cefuroxima', 'Omeprazol']);
  });
  it('lo recetado hoy manda y no avisa', () => {
    const p = P({ history: [visit('01/03/2026', [med('Warfarina')])] }), c = { medications: [med('Apixabán')] };
    expect(drugs(p, c)).toEqual(['Apixabán']); expect(planEnded(p, c)).toEqual([]);
  });
  it('coincide con la lista de la ficha', () => {
    const p = P({ history: [visit('01/12/2026', [med('Amoxicilina', '7 días'), med('Losartán')])] });
    expect(medicationList(p).map(m => [m.drug, m.kind])).toEqual([['Amoxicilina', 'anterior'], ['Losartán', 'vigente']]);
  });
  const both = (x: string, y: string) => P({ history: [visit('05/01/2027', [med(x), med(y)])] });
  for (const [x, y] of [['Insulina NPH', 'Insulina glargina'], ['Ácido fólico', 'Ácido acetilsalicílico']]) it(`${x} y ${y} salen los dos`, () => {
    expect(drugs(both(x, y))).toEqual([x, y]); expect(medicationList(both(x, y)).map(m => m.drug)).toEqual([x, y]);
  });
  it('una insulina habitual no tapa a la otra recetada', () => {
    expect(drugs(P({ history: [visit('05/01/2027', [med('Insulina glargina')])], structuredAntecedents: [hta('Insulina NPH 10 UI')] }))).toEqual(['Insulina glargina', 'Insulina NPH 10 UI']);
  });
  it('dos dosis del mismo remedio en una receta salen las dos', () => expect(drugs(both('Levotiroxina 50 mcg', 'Levotiroxina 75 mcg'))).toHaveLength(2));
  for (const f of ['cada 48 horas', '1 vez por semana', 'lunes y viernes', 'si hay dolor']) it(`«${f}» no se marca como toma diaria`, () => { expect(doseSlots(f)).toBeNull(); expect(doseHours(f)).toEqual([]); });
  it('«cada 12 horas» sigue con su horario', () => expect(doseHours('cada 12 horas')).toEqual(['8:00', '20:00']));
  it('las indicaciones de otra fecha llevan su fecha', () => {
    const p = P({ history: [visit('01/03/2026', [], { goals: 'Reposo 3 días' })] });
    expect(planGoalsDate(p)).toBe('01/03/2026'); expect(planGoalsDate(p, { goals: 'Caminar' })).toBe('');
  });
});

describe('próximo control', () => {
  it('fecha futura', () => expect(nextControl(P({ history: [visit('05/01/2027', [], { nextVisit: '2027-02-05' })] }))).toMatchObject({ iso: '2027-02-05', late: false }));
  it('pasó la fecha y no volvió', () => expect(nextControl(P({ history: [visit('01/11/2026', [], { nextVisit: '2026-12-01' })] }))).toMatchObject({ late: true }));
  it('pasó la fecha pero ya volvió', () => expect(nextControl(P({ history: [visit('01/11/2026', [], { nextVisit: '2026-12-01' }), visit('02/12/2026', [])] }))).toBeNull());
  it('lo indicado en un alta más nueva', () => expect(nextControl(P({ history: [visit('01/11/2026', [], { nextVisit: '2026-12-01' })], admissions: [stay('08/01/2027', [], { followUp: 'En 7 días' })] }))).toMatchObject({ text: 'En 7 días', from: '08/01/2027' }));
  it('sin datos', () => expect(nextControl(P())).toBeNull());
});

describe('alergias', () => {
  for (const x of ['', '  ']) it(`«${x}» está sin cargar`, () => expect(allergyState(x)).toBe('sin cargar'));
  for (const x of ['Niega', 'Niega alergias', 'Ninguna', 'No refiere alergias', 'Sin alergias conocidas.', 'Nega alergias']) it(`«${x}» es que no tiene`, () => expect(allergyState(x)).toBe('niega'));
  for (const x of ['Penicilina', 'Niega, salvo penicilina', 'Niega alergias excepto dipirona', 'No tolera ibuprofeno', 'Nimesulida', 'Ninguna a alimentos; penicilina']) it(`«${x}» es una alergia`, () => expect(allergyState(x)).toBe('si'));
  it('sin cargar se avisa', () => expect(renderToStaticMarkup(<AllergyLine patient={P()} onNone={() => {}} onEdit={() => {}} />)).toMatch(/Alergias sin cargar/));
});

describe('historia por fecha', () => {
  const p = P({
    history: [visit('05/01/2027', [])], admissions: [{ ...stay('04/01/2027', []), evolutions: [{ id: 'e1', date: '02/01/2027', diagnoses: [] }, { id: 'e2', date: '03/01/2027', diagnoses: [] }] }],
    labResults: [{ id: 'l', date: '2027-01-06', values: { glu: '90', urea: '' }, extra: [{ name: 'X', value: '1' }] }, { id: 'l2', date: '2027-01-06', values: { creat: '1' } }, { id: 'l3', date: '2027-01-07', values: {}, deleted: true }],
    surgeries: [{ id: 's', date: '2026-06-01', procedure: 'Cirugía inventada' }], attachments: [{ id: 'f', kind: 'foto', date: '01/01/2027', name: 'foto.jpg' }, { id: 'd', kind: 'estudio', date: '09/01/2027', name: 'rx.pdf', note: 'Rx tórax' }],
  });
  it('junta todo, de lo más nuevo a lo más viejo, sin borrados ni fotos sueltas', () => expect(timeline(p).map(r => r.kind)).toEqual(['documento', 'laboratorio', 'consulta', 'internacion', 'cirugia']));
  it('un laboratorio por fecha con sus valores', () => expect(timeline(p)[1]).toMatchObject({ date: '06/01/2027', title: '3 valores' }));
  it('muestra las evoluciones y abre la hoja de origen', () => {
    const h = renderToStaticMarkup(<Timeline patient={p} onOpen={() => () => {}} />);
    expect(h).toMatch(/2 evoluciones, la última del 03\/01\/2027/); expect(h).toMatch(/Abrir Laboratorio 06\/01\/2027/);
  });
  it('ficha vacía: no inventa', () => { expect(timeline(P())).toEqual([]); expect(renderToStaticMarkup(<PatientGlance patient={P()} onMeds={() => {}} />)).toMatch(/Nada registrado.*Sin fecha/); });
});
