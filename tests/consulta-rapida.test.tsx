/** Consulta rápida: copiar de la anterior, frecuentes, guías y borrador de la IA. Todos los pacientes son inventados. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Medication, Patient } from '../src/types/clinical';
import { SPECIALTY_LIST } from '../src/config/specialties';
import { AiDataNotice, ConsultContext } from '../src/components/ConsultParts';
import { anonymize, dictationItems, mergeParts } from '../src/components/ConsultDictation';
import type { DictationResult } from '../src/components/ConsultDictation';
import { appendText, dropEmptyGuides, guideText } from '../src/data/consultGuides';
import { allergyConflicts } from '../src/utils/allergies';
import { dxKey } from '../src/utils/episodes';
import { copyFromPrevious, frequentItems } from '../src/utils/quickConsult';

vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} }); });
beforeAll(() => { vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00-03:00') }); });
afterAll(() => { vi.useRealTimers(); });

const P = (o: object = {}) => ({ id: '1', fullName: 'Paciente Inventado', gender: 'F', age: '50', history: [], structuredAntecedents: [], antecedents: '', allergies: '', ...o }) as unknown as Patient;
const med = (drug: string, duration = '', o: object = {}) => ({ drug, conc: '', presentation: '', qty: '', dose: '1', freq: 'cada 12 horas', duration, ...o }) as Medication;
const visit = (date: string, o: object = {}) => ({ id: date, date, diagnoses: [], studyRequests: [], vitals: {}, motive: 'Control', hpi: 'relato viejo', physicalExam: 'examen viejo', goals: '', medications: [], ...o });
const D = (o: object = {}) => ({ id: null, diagnoses: [], medications: [], goals: '', vitals: { height: '' }, activeAntecedents: [], ...o }) as any;
const hta = { code: 'I10', name: 'Hipertensión', time: '', treatment: true, medication: 'Losartán 50 mg', status: 'activo' };
const copy = (p: Patient, d = D()) => copyFromPrevious(p, d).items;
const row = (p: Patient, text: string, d = D()) => copy(p, d).find(x => x.text.startsWith(text))!;

describe('copiar de la atención anterior', () => {
  it('marca lo crónico y lo vigente; lo agudo y lo que ya terminó quedan sin marcar', () => {
    const p = P({ history: [visit('01/12/2026', { diagnoses: [{ code: 'I10', name: 'Hipertensión' }, { code: 'J02.9', name: 'Faringitis' }], medications: [med('Losartán'), med('Amoxicilina', '7 días')] })] });
    expect(row(p, 'I10').on).toBe(true);
    expect(row(p, 'J02.9').on).toBe(false);
    expect(row(p, 'Losartán').on).toBe(true);
    expect(row(p, 'Amoxicilina')).toMatchObject({ on: false, note: 'Ya terminó (receta del 01/12/2026)' });
  });
  it('nunca ofrece motivo, relato, signos ni examen', () => {
    const p = P({ history: [visit('01/12/2026', { vitals: { bp_systolic: '180', weight: '90' } })] });
    expect(copy(p)).toEqual([]);
  });
  it('un remedio al que es alérgico queda sin marcar y en rojo', () => {
    const p = P({ allergies: 'Dipirona', history: [visit('05/01/2027', { medications: [med('Dipirona')] })] });
    expect(row(p, 'Dipirona')).toMatchObject({ on: false, danger: true });
  });
  it('no repite lo que ya está en la consulta y avisa si cambia la concentración', () => {
    const p = P({ history: [visit('05/01/2027', { diagnoses: [{ code: 'I10', name: 'Hipertensión' }], medications: [med('Losartán', '', { conc: '50 mg' })] })] });
    expect(copy(p, D({ diagnoses: [{ code: 'I10', name: 'Hipertensión' }], medications: [med('losartan', '', { conc: '50 mg' })] }))).toEqual([]);
    expect(row(p, 'Losartán', D({ medications: [med('Losartán', '', { conc: '100 mg' })] }))).toMatchObject({ on: false, note: 'Ya está en la receta de hoy: Losartán 100 mg' });
  });
  it('dos insulinas de la misma receta se ofrecen las dos', () => {
    const p = P({ history: [visit('05/01/2027', { medications: [med('Insulina NPH'), med('Insulina glargina')] })] });
    expect(copy(p).map(x => (x.value as Medication).drug)).toEqual(['Insulina NPH', 'Insulina glargina']);
  });
  it('el mismo remedio con dos horarios en una receta no se pierde, y el del alta no se duplica', () => {
    const same = P({ history: [visit('05/01/2027', { medications: [med('Insulina NPH', '', { dose: '20 UI' }), med('Insulina NPH', '', { dose: '10 UI' })] })] });
    expect(copy(same)).toHaveLength(2);
    const both = P({ history: [visit('01/12/2026', { medications: [med('Losartán')] })], admissions: [{ id: 'a', date: '02/01/2027', status: 'discharged', diagnoses: [], evolutions: [], discharge: { date: '05/01/2027', diagnoses: [], medications: [med('Losartán')] } }] });
    expect(copy(both)).toHaveLength(1);
  });
  it('el remedio copiado queda unido a la enfermedad que trata, no al diagnóstico de hoy', () => {
    const p = P({ structuredAntecedents: [hta], history: [visit('05/01/2027', { medications: [med('Losartán', '', { conc: '50 mg' })] })] });
    expect((row(p, 'Losartán', D({ activeAntecedents: [hta] })).value as Medication).forDx).toEqual([dxKey({ code: 'I10', name: 'Hipertensión' })]);
  });
  it('no se copia a sí misma la consulta que se está editando', () => {
    const p = P({ history: [visit('05/01/2027', { medications: [med('Losartán')] })] });
    expect(copy(p, D({ id: '05/01/2027' }))).toEqual([]);
  });
  it('la talla se trae solo en adultos', () => {
    const h = [visit('05/01/2027', { vitals: { height: '165' } })];
    expect(row(P({ history: h }), 'Talla').on).toBe(true);
    expect(copy(P({ age: '8', history: h }))).toEqual([]);
  });
});

describe('mis frecuentes', () => {
  const dx = (code: string) => ({ diagnoses: [{ code, name: code }] });
  const v = (code: string, specialty?: string) => visit('05/01/2027', { ...dx(code), specialty });
  const list = [P({ history: [v('A00'), v('A00'), v('A00'), v('B00', 'gineco'), v('B00', 'gineco'), v('C00')] })];
  it('solo lo usado dos veces o más, lo más usado primero', () => expect(frequentItems(list).dx.map(d => d.code)).toEqual(['A00', 'B00']));
  it('primero lo de la especialidad de hoy', () => expect(frequentItems(list, 'gineco').dx.map(d => d.code)).toEqual(['B00', 'A00']));
});

describe('guías para completar', () => {
  it('ninguna guía trae un hallazgo escrito', () => {
    for (const s of SPECIALTY_LIST) for (const f of ['hpi', 'physicalExam', 'goals'] as const) {
      const t = guideText(f, s.id);
      expect(t).not.toMatch(/normal|sin particularidad|conservad|niega/i);
      expect(dropEmptyGuides(t)).toBe('');
    }
  });
  it('los títulos vacíos no se guardan y lo completado sí', () => {
    expect(dropEmptyGuides('Estado general: bueno\nAbdomen: \nPiel: ')).toBe('Estado general: bueno');
    expect(dropEmptyGuides('Abdomen:\ndoloroso a la palpación\nPiel:')).toBe('Abdomen:\ndoloroso a la palpación');
  });
  it('lo que escribió el médico no se toca', () => expect(dropEmptyGuides('Dolor:\n\n  tres días\nPlan: ver')).toBe('Dolor:\n\n  tres días\nPlan: ver'));
  it('agregar no borra lo anterior', () => expect(appendText('uno\n', 'dos')).toBe('uno\ndos'));
});

describe('borrador de la IA', () => {
  const r: DictationResult = { motive: 'Tos', hpi: '', physicalExam: 'Roncus', vitals: { bp_systolic: '120', bp_diastolic: '80', pulse: '', respRate: '', temp: '', satO2: '', glycemia: '', weight: '', height: '' },
    diagnoses: [{ code: 'J20.9', name: 'Bronquitis' }], studies: [{ type: 'Laboratorio', content: 'Hemograma' }], medications: [med('Salbutamol') as any, med('Dipirona') as any], goals: '', symptomDays: '', eva: '', glasgow: '' };
  const items = dictationItems(r);
  it('cada parte se decide sola; lo vacío no aparece', () => expect(items.map(x => x.key)).toEqual(['motive', 'vitals', 'physicalExam', 'dx0', 'st0', 'md0', 'md1']));
  it('diagnósticos, estudios y remedios no entran en la aprobación de varios', () => {
    const q = mergeParts(items.filter(x => !x.single));
    expect(q).toMatchObject({ motive: 'Tos', physicalExam: 'Roncus', diagnoses: [], studies: [], medications: [] });
  });
  it('aprobar un remedio pasa solo ese', () => {
    const one = mergeParts(items.filter(x => x.key === 'md1'));
    expect(one.medications.map(m => m.drug)).toEqual(['Dipirona']); expect(one.motive).toBe('');
  });
  it('el aviso dice a quién se envía y con quién se reintenta', () => {
    const h = renderToStaticMarkup(<AiDataNotice providers={['Gemini', 'Claude']} sends="el texto dictado." />);
    expect(h).toContain('Se envía a Gemini:'); expect(h).toContain('se prueba con Claude');
  });
  it('tacha el nombre y la C.I. si quedaron escritos', () => expect(anonymize('Inventado, CI 1.234.567, refiere tos', { fullName: 'Paciente Inventado', id: '1234567' })).toBe('[paciente], CI [C.I.], refiere tos'));
});

describe('contexto antes de empezar', () => {
  it('muestra internación en curso, problemas activos y medicación; no lo resuelto', () => {
    const h = renderToStaticMarkup(<ConsultContext onHistory={() => {}} patient={P({ structuredAntecedents: [hta, { code: 'J18.9', name: 'Neumonía', status: 'resuelto' }], admissions: [{ id: 'a', date: '08/01/2027', status: 'active', diagnoses: ['Celulitis'], evolutions: [] }] })} />);
    expect(h).toContain('Internado desde el 08/01/2027'); expect(h).toContain('Celulitis'); expect(h).toContain('I10 Hipertensión'); expect(h).toContain('Losartán 50 mg'); expect(h).not.toContain('Neumonía');
  });
  it('avisa si se receta algo a lo que es alérgico', () => expect(allergyConflicts('Dipirona', [med('Dipirona')])).toHaveLength(1));
});
