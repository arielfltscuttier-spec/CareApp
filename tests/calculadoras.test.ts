import { describe, expect, it } from 'vitest';
import { CALCULATORS, INFUSIONS, infusionDose, infusionRate } from '../src/data/calculators';

// Los resultados esperados se calcularon a mano con la fórmula publicada, no copiando lo que da la app.
const calc = (id: string, v: Record<string, unknown>) => {
  const c = CALCULATORS.find(x => x.id === id);
  if (!c) throw new Error(`No existe la calculadora ${id}`);
  return c.compute(v);
};

describe('calculadoras', () => {
  it.each([
    ['imc', { peso: 70, talla: 170 }, '24,2 kg/m²', 'ok'],
    ['imc', { peso: '97,4', talla: 160 }, '38 kg/m²', 'warn'],
    ['sc', { peso: 70, talla: 170 }, '1,82 m²', undefined],
    ['peso-ideal', { sexo: 'M', talla: 170 }, 'Peso ideal 65,9 kg', undefined],
    ['cg', { sexo: 'M', edad: 60, peso: 72, cr: 1 }, '80 mL/min', 'ok'],
    ['cg', { sexo: 'F', edad: 60, peso: 72, cr: 1 }, '68 mL/min', 'ok'],
    ['cg', { sexo: 'M', edad: 80, peso: 60, cr: '2,5' }, '20 mL/min', 'bad'],
    ['ckdepi', { sexo: 'M', edad: 50, cr: 1 }, '92 mL/min/1,73 m²', 'ok'],
    ['ckdepi', { sexo: 'F', edad: 50, cr: 1 }, '69 mL/min/1,73 m²', 'ok'],
    ['na-corr', { na: 130, glu: 600 }, '138 mEq/L', undefined],
    ['anion-gap', { na: 140, cl: 100, hco3: 24 }, '16 mEq/L', 'warn'],
    ['osm', { na: 140, glu: 90, urea: 30 }, '290 mOsm/L', 'ok'],
    ['ca-corr', { ca: 8, alb: 2 }, '9,6 mg/dL', 'ok'],
    ['agua-libre', { tipo: '0.6', peso: 70, na: 154 }, '4,2 L', 'warn'],
    ['pam', { pas: 120, pad: 80 }, '93 mmHg', 'ok'],
    ['pam', { pas: 80, pad: 40 }, '53 mmHg', 'bad'],
    ['meld', { bili: 1, inr: 1, cr: 1, na: 140 }, 'MELD-Na 6', 'ok'],
    ['goteo', { vol: 1000, horas: 8, equipo: '20' }, '42 gotas/min', undefined],
    ['hidratacion', { peso: 25 }, '1.600 mL/día', undefined],
    ['bicarbonato', { peso: 70, hco3: 8, meta: 15 }, '245 mEq', 'warn'],
  ])('%s %j → %s', (id, v, main, level) => {
    const r = calc(id, v);
    expect(r?.main).toBe(main);
    expect(r?.level).toBe(level);
  });

  it('el anión gap avisa el valor corregido por albúmina', () => {
    expect(calc('anion-gap', { na: 140, cl: 104, hco3: 26, alb: 2 })).toMatchObject({ main: '10 mEq/L', level: 'warn', detail: expect.stringContaining('15 mEq/L') });
  });

  it('puntajes', () => {
    expect(calc('glasgow', { o: '2', v: '2', m: '4' })).toMatchObject({ main: '8 / 15', level: 'bad' });
    expect(calc('curb65', { c: true, u: true, r: true })).toMatchObject({ main: '3 puntos', level: 'bad' });
    expect(calc('qsofa', { fr: true, p: true })).toMatchObject({ main: '2 / 3', level: 'bad' });
    expect(calc('cha2ds2vasc', { hta: true, edad: '2', fem: true })).toMatchObject({ main: '4 puntos', level: 'bad' });
    // Mujer sin otro factor: no se anticoagula por el sexo.
    expect(calc('cha2ds2vasc', { fem: true, edad: '0' })).toMatchObject({ level: 'ok' });
    expect(calc('wells-tep', { a: true, c: true })).toMatchObject({ main: '4,5 puntos', level: 'warn' });
    expect(calc('wells-tvp', { a: true, d: true, j: true })).toMatchObject({ main: '0 puntos', level: 'ok' });
    expect(calc('child', { bili: '2', alb: '2', inr: '1', asc: '2', enc: '1' })).toMatchObject({ main: 'Clase B (8 puntos)' });
  });

  it('potasio: avisa si va muy rápido o muy concentrado por vía periférica', () => {
    expect(calc('potasio', { meq: 40, vol: 1000, mlh: 125, via: 'p' })).toMatchObject({ main: '5 mEq/h', level: 'ok' });
    expect(calc('potasio', { meq: 40, vol: 1000, mlh: 300, via: 'p' })).toMatchObject({ level: 'bad' });
    expect(calc('potasio', { meq: 40, vol: 500, mlh: 100, via: 'p' })).toMatchObject({ level: 'bad' });
  });

  it('sin datos no inventa un resultado', () => {
    for (const c of CALCULATORS.filter(x => x.fields.some(f => f.kind === 'number'))) expect(c.compute({}), c.id).toBeNull();
  });

  it('infusiones: mL/h y dosis', () => {
    const nora = INFUSIONS.find(i => i.id === 'noradrenalina')!; // 4 mg en 250 mL = 16 mcg/mL
    expect(infusionRate(nora, 0.1, 70)).toBeCloseTo(26.25);
    expect(infusionRate(INFUSIONS.find(i => i.id === 'nitroglicerina')!, 10, 70)).toBeCloseTo(3);
    expect(infusionRate(INFUSIONS.find(i => i.id === 'insulina')!, 7, 70)).toBeCloseTo(7);
    for (const i of INFUSIONS) expect(infusionDose(i, infusionRate(i, 2, 70), 70), i.id).toBeCloseTo(2);
  });
});
