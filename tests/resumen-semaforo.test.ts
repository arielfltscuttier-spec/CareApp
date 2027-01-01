import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { semaphoreItems } from '../src/components/PatientSemaphore';
import { VACCINES_PY } from '../src/data/vaccines';
import type { Patient } from '../src/types/clinical';

// Casos que ya fallaron alguna vez (revisión del PR #34): no tienen que volver.
beforeAll(() => { vi.useFakeTimers({ now: new Date('2026-12-20T12:00:00-03:00') }); });
afterAll(() => { vi.useRealTimers(); });

const ago = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const dmy = (n: number) => ago(n).split('-').reverse().join('/');
const items = (o: object) => semaphoreItems({ id: '1', fullName: 'Paciente Inventado', gender: 'F', birthDate: '1988-01-01', history: [], ...o } as unknown as Patient, [], 'PY');
const get = (o: object, key: string) => items(o).find(i => i.key === key);
const preg = (days: number, v: object) => ({ specForms: [{ id: 'f', formId: 'obs-embarazo', date: ago(days - 20), values: { fum: ago(days), ...v } }] });
const visit = (days: number, vitals: object) => ({ id: days, date: dmy(days), vitals });
const aes = (days: number, o: object) => ({ id: `a${days}`, date: ago(days), toxin: [], filler: [], plan: [], points: [], ...o });
const TOX = { toxin: [{ region: 'Frente', units: '30' }] };

describe('resumen: solo lo fuera de rango', () => {
  it('embarazo terminado no da alertas; en curso da una por tema', () => {
    expect(items(preg(500, { riesgo: 'Alto', t1_vdrl: 'R' }))).toEqual([]);
    const now = items(preg(182, { t1_vdrl: 'R', t1_vih: 'R' }));
    expect(now.filter(i => i.label === 'VIH')).toMatchObject([{ value: 'Reactivo', lv: 'far' }]);
    expect(now.filter(i => i.label === 'Sífilis')).toMatchObject([{ value: 'Reactiva', lv: 'far' }]);
  });
  it('vacunas: las que faltan van primero en el detalle', () => {
    const values = Object.fromEntries(VACCINES_PY.slice(4).map(v => [v.id, 'si']));
    const it4 = get({ birthDate: '2025-04-10', specForms: [{ id: 'v', formId: 'ped-vacunas', date: ago(1), values: { pais: 'PY', ...values } }] }, 'vacunas');
    const late = Number(it4?.value);
    expect(late).toBeGreaterThan(0);
    expect(it4?.checks?.slice(0, late).every(c => !c.ok)).toBe(true);
    expect(it4?.checks?.slice(late).every(c => c.ok)).toBe(true);
  });
  it('presión: los dos números son del mismo día', () => {
    expect(get({ history: [visit(45, { bp_systolic: '150', bp_diastolic: '95' }), visit(2, { bp_systolic: '120' })] }, 'pa')).toMatchObject({ value: '120/–', lv: 'ok' });
  });
  it('urgentes en rojo: sodio, potasio y saturación', () => {
    const lab = (values: object) => ({ labResults: [{ id: 'l', date: ago(3), values }] });
    expect(get(lab({ na: '128' }), 'na')?.lv).toBe('far');
    expect(get(lab({ na: '140' }), 'na')?.lv).toBe('ok');
    expect(get(lab({ k: '5,8' }), 'k')?.lv).toBe('far');
    expect(get({ history: [visit(2, { satO2: '88' })] }, 'sat')?.lv).toBe('far');
    expect(get({ history: [visit(60, { satO2: '88' })] }, 'sat')).toBeUndefined();
  });
  it('la meta propia del paciente manda sobre el IMC', () => {
    const o = { history: [visit(2, { weight: '66,8', height: '160' })] };
    expect(get(o, 'peso')?.lv).toBe('near');
    expect(get({ ...o, targets: { values: { bmi: { low: 20, high: 27 } } } }, 'peso')).toMatchObject({ lv: 'ok', meta: 'IMC 20–27' });
  });
  it('estética: toxina una sola vez, retoque hecho cierra el control, falta de firma no se tapa', () => {
    expect(get({ aesthetic: [aes(14, { ...TOX, points: [{ kind: 'toxina', dose: '30' }] })] }, 'aes-tox')).toMatchObject({ value: '30', lv: 'near' });
    expect(get({ aesthetic: [aes(14, { ...TOX, touchUps: [{ id: 't', date: ago(1), done: true }] })] }, 'aes-tox')?.lv).toBe('ok');
    expect(get({ aesthetic: [aes(5, TOX), aes(0, {})] }, 'aes-cons')).toMatchObject({ value: 'Sin firmar', lv: 'far' });
  });
});
