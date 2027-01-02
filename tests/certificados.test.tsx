/** Certificados de salud e inspecciones. Todos los pacientes son inventados. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TemplateDocument } from '../src/components/documents/TemplateDocument';
import { DEFAULT_DOCTOR } from '../src/config/doctor';
import { certificateWarnings, todayConsult } from '../src/data/certificates';
import { BUILTIN_TEMPLATES, buildContext, initialValues, renderTemplate, resolveTemplate } from '../src/data/docTemplates';
import { setLocale } from '../src/i18n';
import type { Patient } from '../src/types/clinical';

vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} }); });
beforeAll(() => { vi.useFakeTimers({ now: new Date('2027-02-10T12:00:00-03:00') }); });
afterAll(() => { vi.useRealTimers(); });

const V = { bp_systolic: '110', bp_diastolic: '70', pulse: '80', respRate: '18', satO2: '98', weight: '35', height: '140', temp: '' };
const visit = (date: string, o: object = {}) => ({ id: date, date, diagnoses: [], studyRequests: [], vitals: V, motive: '', goals: '', medications: [], physicalExam: 'Examen normal', ...o });
const P = (o: object = {}) => ({ id: '123', fullName: 'Paciente Inventado', gender: 'M', birthDate: '2016-05-05', history: [], structuredAntecedents: [], antecedents: '', allergies: '', ...o }) as unknown as Patient;
const asma = { code: 'J45', name: 'Asma', time: '', treatment: false, status: 'activo' };
const profile = { ...DEFAULT_DOCTOR, name: 'Dra. Inventada', city: 'Asunción' };
const make = (id: string, p: Patient, set: Record<string, string> = {}) => {
  const t = BUILTIN_TEMPLATES.find(x => x.id === id)!;
  const c = todayConsult(p);
  const ctx = buildContext(p, c, profile, 'Consultorio');
  const v = { ...initialValues(t, ctx), ...set };
  const lines = renderTemplate(t, ctx, v);
  return { v, text: lines.map(l => l.text).join('\n'), w: certificateWarnings(t, v, ctx, !!c).join('\n'),
    h: renderToStaticMarkup(<TemplateDocument patient={p} profile={profile} tag={t.tag} date={ctx.fecha} lines={lines} />) };
};

describe('nada se afirma solo', () => {
  it.each(['buena-salud', 'inspeccion-salud', 'salud-escolar'])('%s: ficha vacía sin aptitud, vacunas ni antecedentes inventados', id => {
    const { text, w } = make(id, P());
    expect(text).not.toMatch(/☒|\*\*APTO\*\* para|Buen estado|[Vv]acunas|Sin antecedentes|No refiere|undefined/);
    expect(w).toMatch(/Falta elegir la conclusión/); expect(w).toMatch(/No hay un examen/);
  });
  it('antecedentes y alergias se avisan al médico, pero se imprimen solo si los marca', () => {
    const p = P({ history: [visit('10/02/2027')], structuredAntecedents: [asma], allergies: 'Penicilina' });
    for (const id of ['buena-salud', 'inspeccion-salud', 'salud-escolar']) {
      const a = make(id, p, { aptitud: 'Apto' });
      expect(a.text).not.toMatch(/Asma|Penicilina/); expect(a.w).toMatch(/Asma[\s\S]*Penicilina/); expect(a.w).not.toMatch(/No hay un examen/);
      expect(make(id, p, { con_ant: 'si' }).text).toMatch(/Asma[\s\S]*Penicilina/);
    }
  });
});

describe('signos', () => {
  it('los del día van sin fecha aparte; los de otro día, con su fecha y aviso', () => {
    expect(make('inspeccion-salud', P({ history: [visit('10/02/2027')] })).text).toMatch(/PA 110\/70 mmHg · FC 80 lpm · FR 18 rpm · SpO2 98 % · Peso 35 kg · Talla 140 cm/);
    expect(make('inspeccion-salud', P({ history: [visit('10/02/2027')] })).text).not.toMatch(/Signos medidos/);
    const old = make('inspeccion-salud', P({ history: [visit('01/02/2027')] }));
    expect(old.text).toMatch(/Signos medidos el 01\/02\/2027/); expect(old.w).toMatch(/Signos del 01\/02\/2027/);
  });
  it('de más de 30 días o anotados en casa no se usan', () => {
    expect(make('salud-escolar', P({ history: [visit('01/12/2026')] })).v.pa).toBe('');
    expect(make('salud-escolar', P({ homeLog: [{ id: 'h', date: '2027-02-10', sys: '150', dia: '90' }] })).v.pa).toBe('');
  });
  it('la talla vieja sirve en el adulto y no en el niño', () => {
    const h = [visit('01/03/2025')];
    expect(make('buena-salud', P({ history: h })).v.talla).toBe(''); expect(make('buena-salud', P({ history: h, birthDate: '1980-01-01' })).v.talla).toBe('140');
  });
});

describe('hojas', () => {
  it('certificado de salud: uso elegido u otro, sin datos del trabajo', () => {
    const p = P({ occupationalHistory: [{ id: 'o', date: '10/02/2027', status: 'completed', companyName: 'Empresa Demo', jobPosition: 'Chofer', vitals: V }] });
    const { text, h } = make('buena-salud', p, { aptitud: 'Apto' });
    expect(text).toMatch(/\*\*APTO\*\* para \*\*usar la piscina\*\*/); expect(h).not.toMatch(/Empresa Demo|Chofer/);
    expect(make('buena-salud', p, { aptitud: 'No apto', otro_uso: 'bucear' }).text).toMatch(/NO APTO\*\* para \*\*bucear/);
  });
  it('colegios: una sola casilla y la tabla en reposo y después del ejercicio', () => {
    const { text, h } = make('salud-escolar', P({ history: [visit('10/02/2027')] }), { aptitud: 'Apto con observaciones', pa2: '130/75' });
    expect(text.match(/☒/g)).toHaveLength(1); expect(text).toMatch(/☒ \*\*APTO CON OBSERVACIONES/); expect(text).toMatch(/de 10 años/);
    expect(h).toMatch(/Presión arterial \(mmHg\)<\/td><td[^>]*>110\/70<\/td><td[^>]*>130\/75/);
  });
  it('las plantillas propias hechas sobre las anteriores siguen andando', () => {
    const ctx = buildContext(P(), null, profile, '');
    for (const [baseId, body] of [['buena-salud', 'Apto para {{apto_para}}. {{observaciones}}'], ['salud-escolar', 'Peso {{peso}} {{talla}} {{vacunas}} {{agudeza}} {{grado}}']]) {
      const t = resolveTemplate({ id: 'mia', title: 'Mía', baseId, body }, ctx);
      expect(new Set(t.fields.map(f => f.id)).size).toBe(t.fields.length);
      expect(t.fields.map(f => f.id)).toEqual(BUILTIN_TEMPLATES.find(b => b.id === baseId)!.fields.map(f => f.id));
    }
  });
});

describe('diagnóstico y constancias', () => {
  const p = P({ history: [visit('10/02/2027', { diagnoses: [{ code: 'J18', name: 'Neumonía' }] })], structuredAntecedents: [asma] });
  const full = { modo_dx: 'Código CIE-10 y descripción' };
  it('sale solo el código CIE-10; la descripción, si se elige; y se puede no poner', () => {
    for (const id of ['constancia', 'acompanamiento']) expect(make(id, p).text).not.toMatch(/Neumonía|J18|Asma/);
    for (const id of ['reposo', 'enfermedad']) {
      expect(make(id, p).text).toMatch(/CIE-10 J18/); expect(make(id, p).text).not.toMatch(/Neumonía|Asma/);
      expect(make(id, p, full).text).toMatch(/Neumonía \(CIE-10 J18\)/);
      expect(make(id, p, { modo_dx: 'No poner' }).text).not.toMatch(/Neumonía|J18/);
    }
    expect(make('enfermedad', p).text).not.toMatch(/Estado actual|autorización/);
  });
  it('varios diagnósticos, y el que no tiene código se avisa', () => {
    const r = make('reposo', p, { diagnostico: 'Asma (CIE-10 J45.9); J06.9 Resfrío; Lumbalgia' });
    expect(r.text).toMatch(/con diagnóstico CIE-10 J45\.9, J06\.9\./); expect(r.w).toMatch(/no sale en la hoja: Lumbalgia/);
    expect(make('reposo', p, { diagnostico: 'Lumbalgia' }).text).not.toMatch(/con diagnóstico|Lumbalgia/);
  });
  it('reposo: el primer día cuenta, también al pasar de mes', () => {
    expect(make('reposo', p, { dias: '3', desde: '2027-02-27' }).text).toMatch(/3 \(tres\) días\*\*, desde el 27\/02\/2027 hasta el 01\/03\/2027/);
    expect(make('reposo', p, { dias: '1' }).text).toMatch(/1 \(uno\) día\*\*, desde el 10\/02\/2027 hasta el 10\/02\/2027/);
    expect(make('reposo', p, { desde: '2027-02-08' }).w).toMatch(/empieza antes/);
  });
  it('no posee: avisa si la ficha dice lo contrario', () => {
    const n = make('posee', p, { tipo: 'No posee', enfermedad: 'asma' });
    expect(n.text).toMatch(/no presenta evidencia de \*\*asma/); expect(n.w).toMatch(/La ficha dice lo contrario: Asma/); expect(n.w).toMatch(/estudio/);
    expect(make('posee', p).text).toMatch(/a la fecha ________/);
    expect(make('posee', p, { tipo: 'Posee', enfermedad: 'Asma (CIE-10 J45.9)' }).text).toMatch(/posee diagnóstico de \*\*CIE-10 J45\.9\*\*/);
  });
  it('acompañamiento: datos del familiar y días solo si se marcan', () => {
    const f = { familiar: 'María Inventada', fam_ci: '999', vinculo: 'madre', hora_desde: '08:00', hora_hasta: '09:30' };
    expect(make('acompanamiento', p, f).text).toMatch(/María Inventada\*\*, C\.I\. N° 999, acompañó al paciente[\s\S]*de 08:00 a 09:30 horas/);
    expect(make('acompanamiento', p, f).text).not.toMatch(/necesita el cuidado/);
    expect(make('acompanamiento', p, { ...f, con_dias: 'si', dias: '2' }).text).toMatch(/2 \(dos\) días, desde el 10\/02\/2027 hasta el 11\/02\/2027/);
  });
});

it('en portugués no queda ningún renglón en español, y en Brasil el reposo con diagnóstico lleva la autorización', async () => {
  const doc = { documentElement: {}, title: '', body: {}, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [], addEventListener: () => {} };
  vi.stubGlobal('document', doc); for (const f of ['alert', 'confirm', 'prompt']) vi.stubGlobal(f, () => {});
  vi.stubGlobal('NodeFilter', {}); vi.stubGlobal('Node', {}); vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
  await setLocale({ lang: 'pt', country: 'BR' });
  const p = P({ history: [visit('01/02/2027'), visit('10/02/2027', { vitals: {}, diagnoses: [{ code: 'J18', name: 'X' }] })], structuredAntecedents: [asma], allergies: 'Z' });
  const all = { con_signos: 'si', con_ant: 'si', modo_dx: 'Código CIE-10 y descripción', con_med: 'si', con_dias: 'si', dias: '2', aptitud: 'Apto con observaciones', estado: 'Buen estado de salud, con observaciones', tipo: 'Posee', situacion: 'en estudio', vacunas: 'no presenta carnet',
    observaciones: 'Z', validez: 'Z', grado: 'Z', institucion: 'Z', agudeza: 'Z', recomendaciones: 'Z', desde_cuando: 'Z', medicacion: 'Z', estudios_c: 'Z', acompanante: 'Z', examen_c: 'Z', enfermedad: 'Z', destino: 'quien corresponda' };
  for (const t of BUILTIN_TEMPLATES.filter(x => x.group === 'certificado')) {
    const { text, h } = make(t.id, p, t.id === 'reposo' ? { ...all, tipo: 'reposo' } : all);
    expect(text.replace(/^.*\|.*$/gm, '') + (/<table[\s\S]*<\/table>/.exec(h)?.[0] || '').replace(/<[^>]+>/g, ' '), t.id).not.toMatch(/\b(el|los|las|y|años|días|según|con|fue|examen|salud|una|del|hasta|constancia|certificado|talla|desde el)\b/i);
  }
  expect(make('reposo', p).text).not.toMatch(/J18|autorização/);
  expect(make('reposo', p, { modo_dx: 'Solo código CIE-10' }).text).toMatch(/CID-10 J18[\s\S]*autorização do paciente/);
  await setLocale({ lang: 'es', country: 'PY' });
  vi.unstubAllGlobals();
});
