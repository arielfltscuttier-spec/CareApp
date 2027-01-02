import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} }); });
import { suggestScores } from '../src/data/preopAuto';
import { bangRisk, preopAlerts, surgeryHighRisk } from '../src/data/preopRisk';
import { medAdvice } from '../src/data/specialtyForms';
import { suggestAptitude } from '../src/data/occupationalAuto';
import { addRestrictions, restrictionsOf, restrictionsText, withRows, withTexts } from '../src/utils/occupationalRecords';
import { buildCompanyRows } from '../src/components/CompanyReportModal';
import { OccupationalDocument, OccupationalEmployerCopy } from '../src/components/documents/OccupationalDocument';
import type { Patient } from '../src/types/clinical';
import type { PreopEvaluation } from '../src/types/hospital';

beforeAll(() => { vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00-03:00') }); });
afterAll(() => { vi.useRealTimers(); });

const P = (ants: object[] = [], o: object = {}) => ({ id: '1', fullName: 'Paciente Inventado', gender: 'F', birthDate: '1996-01-01', history: [], structuredAntecedents: ants, ...o }) as unknown as Patient;
const E = (o: object = {}) => ({ id: 1, date: '10/01/2027', diagnosis: '', procedure: 'Hernioplastia inguinal', history: {}, exam: {}, labs: {}, ...o }) as unknown as PreopEvaluation;
const old = (code: string, name: string, dxDate = '01/01/2020') => ({ code, name, status: 'resuelto', dxDate });

describe('preoperatorio P1 a P10', () => {
  it('P1: lo resuelto que deja riesgo cuenta siempre', () => {
    expect(suggestScores(P([old('I82', 'Trombosis venosa profunda')]), E()).caprini.value).toBe(3);
    expect(suggestScores(P([old('C50', 'Cáncer de mama')]), E()).caprini.value).toBe(2);
    for (const a of [old('I64', 'ACV'), old('G45', 'AIT'), old('I21', 'Infarto agudo de miocardio')]) expect(suggestScores(P([a]), E())).toMatchObject({ asa: { value: 'III' }, rcri: { value: 'II' } });
  });
  it('P1: lo demás resuelto, lo dudoso y otras trombosis no suman', () => {
    expect(suggestScores(P([old('J18', 'Neumonía'), old('I82', 'Sospecha de trombosis venosa'), old('K64', 'Trombosis hemorroidal')]), E())).toMatchObject({ asa: { value: 'I' }, rcri: { value: 'I' }, caprini: { value: 0 } });
  });
  it('P2: Crohn, hormonas, familiar, fractura y ACV de menos de un mes', () => {
    expect(suggestScores(P([{ code: 'K50', name: 'Enfermedad de Crohn' }]), E()).caprini.value).toBe(1);
    expect(suggestScores(P(), E({ riskAnswers: { hormones: true, familyVte: true, fracture: true } })).caprini.value).toBe(9);
    expect(suggestScores(P([{ code: 'I64', name: 'ACV', status: 'antecedente', dxDate: '01/01/2027' }]), E()).caprini.value).toBe(5);
    expect(suggestScores(P([{ code: 'I64', name: 'ACV', status: 'antecedente', dxDate: '01/01/2027' }]), E({ riskAnswers: { stroke: '>3' } })).caprini.value).toBe(0);
  });
  it('P3: la insuficiencia cardíaca suma solo si fue en el último mes', () => {
    const p = P([{ code: 'I50', name: 'Insuficiencia cardíaca' }]);
    expect(suggestScores(p, E()).caprini).toMatchObject({ value: 0, missing: expect.arrayContaining(['fecha de la insuficiencia cardíaca']) });
    expect(suggestScores(p, E({ riskAnswers: { iccMonth: true } })).caprini.value).toBe(1);
  });
  it('P4: cirugía de alto riesgo', () => {
    for (const s of ['Apendicectomía', 'Histerectomía abdominal', 'Esplenectomía', 'Colecistectomía laparoscópica', 'Bypass aortobifemoral', 'Lobectomía pulmonar']) expect(surgeryHighRisk(s), s).toBe(true);
    for (const s of ['Amputación de dedo del pie', 'Cirugía vascular de várices', 'Fístula arteriovenosa', 'Bypass femoropoplíteo', 'Lobectomía tiroidea', 'Hernioplastia']) expect(surgeryHighRisk(s), s).toBe(false);
    for (const s of ['', 'Cesárea', 'Histerectomía vaginal']) expect(surgeryHighRisk(s), s).toBeNull();
    expect(suggestScores(P(), E({ procedure: 'Cesárea' })).rcri.missing).toContain('si la cirugía es de alto riesgo');
  });
  it('P5: embarazo es ASA II y suma en Caprini', () => {
    const p = P([{ code: 'Z34.9', name: 'Embarazo normal', status: 'activo', dxDate: '01/11/2026' }]);
    expect(suggestScores(p, E())).toMatchObject({ asa: { value: 'II' }, caprini: { value: 1 } });
  });
  it('P6: niveles de STOP-Bang y cuello según el sexo', () => {
    expect([bangRisk(2, 1, true), bangRisk(3, 1, true), bangRisk(3, 2, false), bangRisk(3, 2, true), bangRisk(5, 1, false)]).toEqual(['bajo', 'intermedio', 'intermedio', 'alto', 'alto']);
    expect(suggestScores(P(), E()).stopBang.missing).toContain('N: ¿cuello de 41 cm o más?');
    const s = suggestScores(P([], { gender: 'M' }), E({ riskAnswers: { snore: true, tired: true, observed: false, neck: false } })).stopBang;
    expect(s).toMatchObject({ value: 3, risk: 'alto' });
  });
  it('P7 y P8: avisos de postergar, salvo urgencia', () => {
    const o = { bang: null, highRisk: true, strokeMonths: 2 };
    expect(preopAlerts(E({ vitals: { pa: '182/100' } }), o)).toHaveLength(2);
    expect(preopAlerts(E({ vitals: { pa: '150/110' } }), { ...o, strokeMonths: 4 })).toHaveLength(1);
    expect(preopAlerts(E({ vitals: { pa: '182/100' }, asaE: true }), o)).toHaveLength(0);
  });
  it('P9 y P10: antiagregantes y GLP-1', () => {
    const t = medAdvice({ meds: ['Clopidogrel / prasugrel / ticagrelor', 'Semaglutida / liraglutida / tirzepatida (GLP-1)'], high: true }).map(a => a.value).join(' ');
    expect(t).toMatch(/ticagrelor 3 a 5/); expect(t).toMatch(/La mayoría sigue igual/);
  });
});

const NONE = { altura: false, vehiculos: false, maquinas: false, nocturno: false };
const apt = (dx: string[], o: any = {}) => suggestAptitude({
  patient: P(), date: '10/01/2027', jobTasks: NONE, physicalExam: { agudezaVisualOD: '20/20', agudezaVisualOI: '20/20' },
  ...o, vitals: { bp_systolic: '120', bp_diastolic: '80', pulse: '70', weight: '60', height: '165', ...o.vitals },
  riskFactors: { ...o.riskFactors }, studies: { hemograma: 'Normal', ...o.studies },
  antecedents: { basePathologies: dx, regularMedication: '', surgicalTrauma: '', declaredWorkAccidents: '', declaredOccupationalDiseases: '', ...o.antecedents },
} as any);
const ALL = { altura: true, vehiculos: true, maquinas: true, nocturno: true };

describe('laboral L1 a L8', () => {
  it('L1: nada de lo que ve el empleador deja adivinar la enfermedad', () => {
    const h = apt(['G40 - Epilepsia', 'E11 - Diabetes', 'I25 - Cardiopatía', 'J45 - Asma', 'H90 - Hipoacusia', 'Z34 - Embarazo', 'M51 - Hernia discal'], { jobTasks: ALL, riskFactors: { fisicos: true, quimicos: true, ergonomicos: true }, antecedents: { regularMedication: 'Insulina NPH' }, vitals: { bp_systolic: '165' }, physicalExam: { agudezaVisualOD: '20/100' } });
    expect([...h.restrictions, ...h.employer].join(' ')).not.toMatch(/presi[oó]n|az[uú]car|insulin|embaraz|cardiol|coraz|visi[oó]n|epilep|medicaci[oó]n|diabet|asma|audici/i);
    expect(h.worker.join(' ')).toMatch(/Motivo de sus restricciones:.*presión arterial alta.*epilepsia/);
  });
  it('L2 y L5: presión muy alta o ECG alterado quedan pendientes, nunca «no apto»', () => {
    expect(apt([], { vitals: { bp_systolic: '182' } }).aptitude).toBe('PENDIENTE DE REEVALUACIÓN');
    expect(apt([], { studies: { ecgResultado: 'Bloqueo de rama derecha' } })).toMatchObject({ aptitude: 'PENDIENTE DE REEVALUACIÓN', restrictions: [], missing: ['evaluación de cardiología'] });
  });
  it('L3 y L4: sin las tareas no se sugiere APTO; el nombre del puesto no decide', () => {
    expect(apt([], { jobTasks: {} })).toMatchObject({ aptitude: '' });
    expect(apt(['G40 - Epilepsia'], { jobTasks: { ...NONE, maquinas: true } }).aptitude).toBe('APTO CON RESTRICCIONES');
    expect(apt(['G40 - Epilepsia'], { jobPosition: 'Operadora de caja' }).restrictions).toEqual([]);
    expect(apt([]).aptitude).toBe('APTO');
  });
  it('L6: filas separadas, con las evaluaciones viejas intactas', () => {
    const base = { basePathologies: [], regularMedication: '', surgicalTrauma: '', declaredWorkAccidents: 'Corte de mano 2020', declaredOccupationalDiseases: '' };
    expect(withTexts(withRows(base)).declaredWorkAccidents).toBe('Corte de mano 2020');
    const t = withTexts({ ...base, accidents: [], diseases: [{ id: 'a', disease: 'Hipoacusia', agent: 'ruido', exposure: '10 años', state: 'sospecha', notified: false }, { id: 'b', disease: '', agent: '', exposure: '', state: '', notified: null }] });
    expect(t.declaredWorkAccidents).toBe('');
    expect(t.declaredOccupationalDiseases).toBe('Hipoacusia (sospecha, agente: ruido, exposición: 10 años, sin notificar)');
    expect(apt([], { antecedents: { diseases: [{ disease: 'Hipoacusia', state: 'descartada' }] } }).why.join()).not.toMatch(/audición/);
  });
  it('L7: temporal con fecha o permanente', () => {
    const l = addRestrictions([{ id: 'x', text: 'No cargar peso', kind: 'permanente' }], ['No trabajar en altura.', 'No cargar peso.']);
    expect(l).toHaveLength(2);
    l[1].until = '2027-04-10';
    expect(restrictionsText(l)).toBe('• No cargar peso (permanente).\n• No trabajar en altura hasta nueva evaluación médica (revisar el 10/04/2027).');
    expect(restrictionsOf({ restrictionsDetail: '• Uno.\nDos' }).map(r => r.text)).toEqual(['Uno.', 'Dos']);
  });
  it('L8: el certificado completo advierte; la copia del empleador no lleva datos médicos', () => {
    const ev: any = { id: 1, date: '10/01/2027', status: 'completed', companyName: 'Empresa Inventada', aptitude: 'PENDIENTE DE REEVALUACIÓN', reviewDate: '2027-02-10', riskFactors: {}, vitals: {}, physicalExam: {}, studies: {}, antecedents: { basePathologies: ['G40 - Epilepsia'], declaredOccupationalDiseases: 'Hipoacusia' }, employerRecommendations: '', workerRecommendations: 'Epilepsia: no suspender' };
    const prof: any = { name: 'Dr. Prueba', specialty: '' };
    const full = renderToStaticMarkup(<OccupationalDocument patient={P()} evaluation={ev} profile={prof} />);
    const copy = renderToStaticMarkup(<OccupationalEmployerCopy patient={P()} evaluation={ev} profile={prof} />);
    expect(full.match(/no entregar al empleador/g)).toHaveLength(2);
    expect(copy).toContain('10/02/2027');
    expect(copy).not.toMatch(/Epilepsia|Hipoacusia/);
    expect(buildCompanyRows([P([], { occupationalHistory: [ev] })], 'empresa inventada', false)[0]?.resolucion).toBe('PENDIENTE DE REEVALUACIÓN (10/02/2027)');
  });
});
