/** Paquete para llevar a casa. Todos los pacientes son inventados. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomePackageDocument, packageWarnings } from '../src/components/HomePackage';
import { DEFAULT_DOCTOR } from '../src/config/doctor';
import { buildPackage, dxChoices, medSchedule } from '../src/data/homePackage';
import type { PackageDraft } from '../src/data/homePackage';
import { metabolicGoalRows } from '../src/data/metabolicGoals';
import { doseHours, doseSlots } from '../src/data/homePlan';
import type { Medication, Patient } from '../src/types/clinical';
import { drugName, sameDrug } from '../src/utils/drugName';
import { medicationList, takingNow } from '../src/utils/problems';

vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} }); });
beforeAll(() => { vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00-03:00') }); });
afterAll(() => { vi.useRealTimers(); });

const P = (o: object = {}) => ({ id: '1', fullName: 'Paciente Inventado', gender: 'F', birthDate: '1970-05-05', history: [], structuredAntecedents: [], antecedents: '', allergies: '', ...o }) as unknown as Patient;
const med = (drug: string, o: object = {}) => ({ drug, conc: '50 mg', presentation: '', qty: '', dose: '1 comprimido', freq: 'cada 12 horas', duration: '', ...o }) as Medication;
const visit = (date: string, o: object = {}) => ({ id: date, date, diagnoses: [], studyRequests: [], vitals: {}, motive: 'Control', goals: '', medications: [], ...o });
const ant = (code: string, name: string, o: object = {}) => ({ code, name, time: '', treatment: false, status: 'activo', ...o });
const HTA = ant('I10', 'Hipertensión esencial'), DM = ant('E11.9', 'Diabetes tipo 2');
const html = (p: Patient, change: (d: PackageDraft) => void = () => {}, consult?: object) => {
  const { data, draft } = buildPackage(p, consult as any);
  change(draft);
  return { h: renderToStaticMarkup(<HomePackageDocument data={data} draft={draft} profile={{ ...DEFAULT_DOCTOR, name: 'Dra. Inventada', phone: '021 000 000' }} />), data, draft, w: packageWarnings(data, draft).map(x => x.id) };
};
const ctl = (d: PackageDraft) => d.controls.filter(c => c.on).map(c => c.id);

describe('casillas y contenido', () => {
  it('mínimo: resumen y próxima consulta, sin hoja de controles', () => {
    const { h, draft } = html(P({ history: [visit('10/01/2027', { nextVisit: '2027-02-10' })] }));
    expect(Object.values(draft.sections).every(Boolean)).toBe(true);
    expect(h).toMatch(/Consulta del 10\/01\/2027/); expect(h).toMatch(/10\/02\/2027/); expect(h).toMatch(/021 000 000/);
    expect(h).not.toMatch(/paquete-(controles|remedios|antecedentes|internaciones|metas|procedimientos)/);
  });
  it('sacar una casilla la saca de la hoja', () => {
    const p = P({ history: [visit('10/01/2027', { medications: [med('Losartán')] })] });
    expect(html(p).h).toMatch(/paquete-remedios/);
    expect(html(p, d => { d.sections.remedios = false; d.sections.resumen = false; }).h).not.toMatch(/paquete-(remedios|resumen)/);
  });
  it('ficha vacía: no inventa nada', () => {
    const { h, w } = html(P());
    expect(h).not.toMatch(/paquete-(resumen|remedios|antecedentes|indicaciones|metas)/); expect(w).toEqual(['sin-fecha']);
  });
  it('usa la consulta abierta aunque no esté guardada, y no la mezcla con la anterior', () => {
    const p = P({ history: [visit('01/12/2026', { motive: 'Viejo', goals: 'Reposo 3 días', nextVisit: '2027-06-01' })] });
    const { h } = html(p, undefined, { ...visit('10/01/2027', { motive: 'Nuevo', goals: 'Caminar', nextVisit: '2027-02-01' }), id: null });
    expect(h).toMatch(/Nuevo/); expect(h).toMatch(/Caminar/); expect(h).toMatch(/01\/02\/2027/); expect(h).not.toMatch(/Viejo|Reposo|01\/06\/2027/);
  });
  it('una consulta abierta sin nada escrito usa la última guardada, con su fecha', () => {
    const { h } = html(P({ history: [visit('01/12/2026', { goals: 'Reposo 3 días' })] }), undefined, { ...visit('10/01/2027', { motive: '' }), id: null });
    expect(h).toMatch(/Consulta del 01\/12\/2026/); expect(h).toMatch(/Indicado el 01\/12\/2026/);
  });
  it('fecha de control vencida: sale en blanco y se avisa', () => {
    const { h, w } = html(P({ history: [visit('01/11/2026', { nextVisit: '2026-12-01' })] }));
    expect(h).not.toMatch(/01\/12\/2026/); expect(w).toContain('sin-fecha');
  });
});

describe('medicamentos', () => {
  it('solo nombre y horario; la dosis y la concentración quedan en la receta', () => {
    const p = P({ history: [visit('10/01/2027', { medications: [med('Losartán'), med('Metformina', { conc: '850 mg', freq: '1 vez al día' })] })] });
    const { h } = html(p);
    expect(h).toMatch(/Losartán<\/td><td[^>]*>8:00 · 20:00/); expect(h).toMatch(/Metformina<\/td><td[^>]*>8:00</);
    expect(h).not.toMatch(/50 mg|850 mg|comprimido/);
    expect(html(p, d => { d.showDose = true; }).h).toMatch(/1 comprimido/);
  });
  it('lo que terminó no sale y se avisa; lo de la receta anterior se pregunta', () => {
    const p = P({ history: [visit('10/01/2027', { medications: [med('Losartán')] }), visit('01/12/2026', { medications: [med('Atorvastatina'), med('Amoxicilina', { duration: '7 días' })] })] });
    const { h, draft } = html(p);
    expect(draft.meds.map(m => [m.name, m.on])).toEqual([['Losartán', true], ['Atorvastatina', false]]); expect(h).not.toMatch(/Atorvastatina|Amoxicilina/);
    expect(html(P({ history: [visit('01/12/2026', { medications: [med('Amoxicilina', { duration: '7 días' })] })] })).w).toContain('terminados');
  });
  it('la medicación habitual entra con el horario escrito, o con la línea en blanco', () => {
    const { draft, h, w } = html(P({ structuredAntecedents: [{ ...HTA, treatment: true, medication: 'Losartán 50 mg 1 comprimido cada 12 horas x 30 días; Hidroclorotiazida 25 mg' }] }));
    expect(draft.meds.map(m => [m.name, m.when])).toEqual([['Losartán', '8:00 · 20:00'], ['Hidroclorotiazida', '']]);
    expect(h).toMatch(/Hidroclorotiazida<\/td><td[^>]*>____/); expect(w).toContain('sin-horario');
  });
  it('lo que no se toma todos los días nunca sale con hora fija', () => {
    for (const f of ['1 vez por semana', 'cada 48 horas', 'cada 72 horas', '1 vez al mes', 'cada 15 días', 'lunes y jueves 1 vez al día', 'cada 8 horas si hay dolor', '1 vez al día según necesidad', 'día por medio']) { expect(doseHours(f), f).toEqual([]); expect(doseSlots(f), f).toBeNull(); expect(medSchedule(f)).toBe(f); }
    expect(medSchedule('', 'Metotrexato 2,5 mg 4 comprimidos 1 vez por semana')).toMatch(/1 vez por semana/);
    for (const [f, n] of [['cada 24 horas', 1], ['cada 12 horas', 2], ['cada 8 horas', 3], ['1 vez al día', 1], ['a la noche', 1]] as const) expect(doseHours(f), f).toHaveLength(n);
  });
  it('dos insulinas o dos «ácidos» no se confunden', () => {
    const l = [med('Insulina NPH'), med('Insulina glargina'), med('Ácido fólico')];
    const p = P({ history: [visit('10/01/2027', { medications: l })], structuredAntecedents: [{ ...HTA, treatment: true, medication: 'Ácido acetilsalicílico 100 mg; insulina nph 10 UI' }] });
    expect(takingNow(p).meds.map(m => m.drug)).toEqual(['Insulina NPH', 'Insulina glargina', 'Ácido fólico', 'Ácido acetilsalicílico 100 mg']);
    expect(medicationList(p)).toHaveLength(4);
  });
  it('dos dosis del mismo remedio en la misma receta se conservan', () => {
    expect(takingNow(P({ history: [visit('10/01/2027', { medications: [med('Prednisona', { conc: '20 mg' }), med('Prednisona', { conc: '5 mg' })] })] })).meds).toHaveLength(2);
  });
  it('nombre sin concentración', () => {
    for (const [a, b] of [['Losartán 50 mg', 'Losartán'], ['Losartán 50 mg + Hidroclorotiazida 12,5 mg', 'Losartán + Hidroclorotiazida'], ['Amoxicilina/Clavulánico 875/125 mg', 'Amoxicilina/Clavulánico'], ['Insulina NPH 100 UI/ml', 'Insulina NPH'], ['Vitamina B12', 'Vitamina B12'], ['Salbutamol 100 mcg/dosis 2 puff cada 6 horas', 'Salbutamol'], ['Enalapril 10 mg, 1 vez al día', 'Enalapril'], ['500 mg', '500 mg']]) expect(drugName(a)).toBe(b);
    expect(sameDrug('Losartán', 'losartan 50 mg')).toBe(true); expect(sameDrug('Ácido fólico', 'Ácido valproico')).toBe(false); expect(sameDrug('Metformina 850', 'metformina XR 500')).toBe(true);
  });
});

describe('diagnósticos', () => {
  const p = P({ history: [visit('10/01/2027', { diagnoses: [{ code: 'I10', name: 'Hipertensión esencial' }, { code: '', name: 'Dolencia inventada' }] })], structuredAntecedents: [HTA, DM, ant('F32', 'Depresión'), ant('J18', 'Neumonía', { status: 'agudo' }), ant('M54', 'Lumbalgia laboral', { status: 'laboral' }), ant('K29', 'Gastritis', { status: 'pendiente' })] });
  it('solo código, sin repetir, y lo agudo, laboral o por confirmar no sale', () => {
    const { h, w } = html(p);
    expect(h.match(/>I10</g)).toHaveLength(1); expect(h).toMatch(/E11\.9/);
    expect(h).not.toMatch(/Hipertensión esencial|Diabetes tipo|Dolencia|J18|M54|K29/); expect(w).toEqual(expect.arrayContaining(['sin-codigo', 'por-confirmar']));
  });
  it('con nombre completo, sin inventar el código que falta', () => {
    const { h, w } = html(p, d => { d.showDxNames = true; });
    expect(h).toMatch(/I10 - Hipertensión esencial/); expect(h).toMatch(/<span>Dolencia inventada<\/span>/); expect(w).not.toContain('sin-codigo');
  });
  it('ocultar uno lo saca de todas las partes', () => {
    const { data, draft } = buildPackage(p);
    expect(dxChoices(data, draft).map(c => c.key)).toContain('F32');
    expect(html(p, d => { d.hidden = ['F32', 'I10']; d.showDxNames = true; }).h).not.toMatch(/F32|Depresión|I10/);
    expect(html(p, d => { d.sections.resumen = false; }).h).toMatch(/>I10</);
  });
});

describe('internación', () => {
  const p = P({ admissions: [{ id: 7, date: '01/12/2026', status: 'discharged', sanatorium: 'Sanatorio Inventado', reason: 'x', diagnoses: ['J18.9 - Neumonía'], evolutions: [], discharge: { date: '05/12/2026', diagnoses: [], medications: [], followUp: '' } }] });
  it('solo si el médico la marca', () => {
    expect(html(p).h).not.toMatch(/Sanatorio Inventado|J18/);
    const { h } = html(p, d => { d.stays = ['7']; });
    expect(h).toMatch(/Del 01\/12\/2026 al 05\/12\/2026 en Sanatorio Inventado/); expect(h).toMatch(/J18\.9/); expect(h).not.toMatch(/Neumonía/);
  });
});

describe('controles en casa', () => {
  it('vienen marcados según el diagnóstico', () => {
    expect(ctl(buildPackage(P({ structuredAntecedents: [HTA] })).draft)).toEqual(['presion']);
    expect(ctl(buildPackage(P({ structuredAntecedents: [DM, ant('I50.9', 'ICC')] })).draft)).toEqual(['glicemia', 'peso']);
    expect(ctl(buildPackage(P({ structuredAntecedents: [ant('J45', 'Asma'), ant('I27', 'Hipertensión pulmonar'), { ...HTA, status: 'resuelto' }] })).draft)).toEqual([]);
  });
  it('último valor con su fecha, meta propia y renglones en blanco', () => {
    const p = P({ structuredAntecedents: [HTA], targets: { values: { pas: { high: 129, label: '< 130' }, pad: { high: 79, label: '< 80' } } }, history: [visit('05/01/2027', { vitals: { bp_systolic: '150', bp_diastolic: '90' } }), visit('01/12/2026', { vitals: { bp_systolic: '170', bp_diastolic: '99' } })] });
    const { h } = html(p, d => { d.logRows = 7; });
    const sheet = h.slice(h.indexOf('paquete-controles'));
    expect(sheet).toMatch(/150\/90 mmHg/); expect(sheet).toMatch(/05\/01\/27/); expect(sheet).not.toMatch(/170/); expect(sheet).toMatch(/&lt; 130 \/ &lt; 80/);
    expect(sheet.slice(sheet.indexOf('Mis mediciones')).match(/<tr>/g)).toHaveLength(8);
  });
  it('no pone metas ni alarmas de adulto a un menor ni a una embarazada', () => {
    const preg = { specForms: [{ id: 'e', formId: 'obs-embarazo', date: '2026-10-01', values: { fum: '2026-09-01' } }] };
    for (const o of [{ birthDate: '2018-01-01' }, { birthDate: undefined, age: '' }, preg]) {
      const c = buildPackage(P({ structuredAntecedents: [HTA], ...o })).draft.controls[0];
      expect(c.on).toBe(true); expect(c.goal).toBe(''); expect(c.note).not.toMatch(/180/);
    }
  });
  it('reconoce el embarazo sin la ficha obstétrica y avisa', () => {
    const dx = (code: string, name: string, date = '05/01/2027') => visit(date, { diagnoses: [{ code, name }] });
    const go = (o: object) => html(P({ birthDate: '1997-01-01', structuredAntecedents: [HTA], ...o }));
    for (const o of [{ history: [dx('O24.4', 'Diabetes mellitus en el embarazo')] }, { history: [dx('Z34', 'Control de embarazo')] }, { history: [dx('', 'Embarazo de 20 semanas')] },
      { intakes: [{ id: 'i', pregnant: 'si', receivedAt: '2026-12-20T10:00:00Z' }] }]) {
      const { h, draft, w } = go(o);
      expect(w).toContain('embarazo'); expect(draft.controls[0].goal).toBe(''); expect(h).not.toMatch(/135\/85|180\/110|80 a 130/);
    }
    expect(ctl(go({ history: [dx('O24.4', 'Diabetes mellitus en el embarazo')] }).draft)).toEqual(['presion', 'glicemia']);
    // Ya no: embarazo viejo, o parto posterior.
    for (const history of [[dx('Z34', 'Control de embarazo', '05/01/2026')], [dx('O80', 'Parto único espontáneo', '08/01/2027'), dx('Z34', 'Control de embarazo', '05/12/2026')], [dx('E11.9', 'Diabetes tipo 2')]])
      expect(go({ history }).w).not.toContain('embarazo');
  });
  it('frecuencias en portugués, con barra y en texto libre', () => {
    for (const f of ['48/48h', '48/48 h', '72/72h', 'a cada 8 horas se sentir dor', 'cada 6 horas cuando tenga fiebre']) {
      expect(doseHours(f)).toEqual([]); expect(doseSlots(f)).toBeNull(); expect(medSchedule(f)).toBe(f);
    }
    expect(doseHours('8/8h')).toEqual(doseHours('cada 8 horas')); expect(doseHours('12/12 h')).toEqual(['8:00', '20:00']); expect(doseHours('24/24h')).toEqual(['8:00']);
    expect(medSchedule('', 'Dipirona 500 mg si hay dolor')).toBe('si hay dolor'); expect(drugName('Dipirona 500 mg si hay dolor')).toBe('Dipirona');
    expect(medSchedule('', 'Dipirona 500 mg se tiver febre')).toBe('se tiver febre');
  });
  it('un peso meta sugerido por el programa no se imprime como meta', () => {
    const { draft, w } = html(P({ structuredAntecedents: [ant('I50.9', 'ICC')], history: [visit('05/01/2027', { vitals: { weight: '80' } })] }));
    expect(draft.controls.find(c => c.id === 'peso')).toMatchObject({ on: true, last: '80 kg', goal: '' }); expect(w).toContain('sin-meta');
  });
});

describe('metas sin contradicciones', () => {
  const glu = (x: Patient) => metabolicGoalRows(x).find(r => r.key === 'glu')?.goal;
  const p = P({ structuredAntecedents: [HTA, DM, ant('E66.9', 'Obesidad')], history: [visit('05/01/2027', { vitals: { bp_systolic: '150', bp_diastolic: '90', weight: '100', height: '1.60' } })], labResults: [{ id: 'l', date: '2027-01-05', values: { glu: '180' } }] });
  it('con tabla metabólica, la presión y el peso llevan la misma meta que la tabla; la de azúcar también', () => {
    const { h, draft, w } = html(p);
    expect(draft.controls.find(c => c.id === 'presion')!.goal).toBe('menos de 130/80'); expect(h).not.toMatch(/135\/85/);
    expect(draft.controls.find(c => c.id === 'peso')!.goal).toBe('90 kg'); expect(w).not.toContain('metas-distintas');
    expect(glu(p)).toBe('80 a 130'); expect(h).not.toMatch(/70 a 99/);
  });
  it('azúcar en ayunas: 80 a 130 solo con diabetes, en adultos sin embarazo', () => {
    const lab = { labResults: p.labResults };
    expect(glu(P({ ...lab, structuredAntecedents: [ant('E66.9', 'Obesidad')] }))).toBe('70 a 99');
    expect(glu(P({ ...lab, structuredAntecedents: [ant('', 'Diabetes tipo 2')] }))).toBe('80 a 130');
    expect(glu(P({ ...lab, structuredAntecedents: [DM], birthDate: '2015-01-01' }))).toBe('70 a 99');
    expect(glu(P({ ...lab, structuredAntecedents: [DM], specForms: [{ id: 'e', formId: 'obs-embarazo', date: '2026-10-01', values: { fum: '2026-09-01' } }] }))).toBe('70 a 99');
  });
  it('si el médico puso otra meta de azúcar, manda la suya y se avisa la diferencia', () => {
    const own = { ...p, targets: { values: { glu: { low: 90, high: 150 } } } } as unknown as Patient;
    expect(glu(own)).toBe('90 a 150'); expect(html(own).w).toContain('metas-distintas');
    expect(html(own, d => { d.controls.find(c => c.id === 'glicemia')!.goal = '90 a 150'; }).w).not.toContain('metas-distintas');
  });
  it('con más de 14 renglones sigue en otra hoja, con los títulos de las columnas', () => {
    const { h } = html(p, d => { d.logRows = 30; });
    expect(h.match(/paquete-controles/g)).toHaveLength(2); expect(h.match(/>Hora</g)).toHaveLength(2);
  });
  it('sale sin firma ni sello', () => expect(html(p).h).not.toMatch(/doc-sign-box/));
});
