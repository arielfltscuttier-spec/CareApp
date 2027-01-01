import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeDoctor } from '../src/config/doctor';
import { SS_WORKPLACE } from '../src/config/practice';
import {
  admissionRef, institutionPlace, letterheadGaps, pickAdmissionPlace, preopRef, resolveLetterhead, todayRef, typeSanatorium,
} from '../src/config/letterhead';
import { pageCut } from '../src/services/printLayout';

const lh = (id: string, name: string, extra = {}) => ({ id, name, title: name.toUpperCase(), lines: 'Calle Demo 123', logo: '', logoRight: '', ...extra });
const profile = mergeDoctor({
  name: 'Dr. Ficticio',
  letterheads: [lh('lhA', 'Sanatorio Alfa'), lh('lhB', 'Sanatorio Beta'), lh('lhC', 'Sanatorio Alfa Central'), lh('lhD1', 'Clínica Doble'), lh('lhD2', 'Clinica doble')],
});

afterEach(() => vi.unstubAllGlobals());
const memory = (data: Record<string, string>) => ({ getItem: (k: string) => data[k] ?? null, setItem() {}, removeItem() {} });

describe('membrete según el lugar', () => {
  it('usa el del lugar guardado en la consulta o internación', () => {
    expect(resolveLetterhead(profile, { placeId: 'lhA' })).toEqual({ id: 'lhA', status: 'lugar' });
    expect(resolveLetterhead(profile, { placeId: 'lhB' })).toEqual({ id: 'lhB', status: 'lugar' });
  });
  it('respeta el personal cuando ese es el lugar', () => {
    expect(resolveLetterhead(profile, { placeId: 'personal', placeName: 'Sanatorio Alfa' })).toEqual({ id: 'personal', status: 'lugar' });
  });
  it('una consulta vieja de otro lugar no toma el lugar de hoy ni el último usado', () => {
    vi.stubGlobal('sessionStorage', memory({ [SS_WORKPLACE]: 'lhA' }));
    vi.stubGlobal('localStorage', memory({ medigestion_letterhead: 'lhA' }));
    expect(resolveLetterhead(profile, { placeId: 'lhB' }).id).toBe('lhB');
    expect(resolveLetterhead(profile, { placeId: undefined })).toEqual({ id: 'personal', status: 'desconocido' });
    expect(resolveLetterhead(profile, undefined)).toEqual({ id: 'personal', status: 'desconocido' });
  });
  it('los papeles que se emiten hoy usan el lugar elegido hoy', () => {
    vi.stubGlobal('sessionStorage', memory({ [SS_WORKPLACE]: 'lhB' }));
    expect(resolveLetterhead(profile, todayRef())).toEqual({ id: 'lhB', status: 'hoy' });
  });
  it('un id que ya no existe avisa y sale con el personal', () => {
    expect(resolveLetterhead(profile, { placeId: 'lhBorrado' })).toEqual({ id: 'personal', status: 'borrado' });
  });
});

describe('internaciones', () => {
  it('registro antiguo: solo vale el nombre idéntico (sin contar tildes ni mayúsculas)', () => {
    expect(resolveLetterhead(profile, admissionRef({ sanatorium: ' sanatorio ALFA ' }))).toEqual({ id: 'lhA', status: 'nombre' });
  });
  it('registro antiguo: un parecido o un nombre repetido no alcanza, se pregunta', () => {
    for (const sanatorium of ['Sanatorio', 'Alfa', 'Sanatorio Gamma', 'Clínica Doble', ''])
      expect(resolveLetterhead(profile, admissionRef({ sanatorium }))).toEqual({ id: 'personal', status: 'desconocido' });
  });
  it('el lugar guardado manda sobre el nombre escrito', () => {
    expect(resolveLetterhead(profile, admissionRef({ sanatorium: 'Sanatorio Alfa', placeId: 'lhC' })).id).toBe('lhC');
  });
  it('al escribir otro sanatorio se suelta el membrete anterior', () => {
    expect(typeSanatorium(profile, 'Sanatorio Gamma').placeId).toBeUndefined();
    expect(typeSanatorium(profile, 'Sanatorio Beta').placeId).toBe('lhB');
  });
  it('al elegir el membrete se completa el nombre sin pisar uno propio', () => {
    expect(pickAdmissionPlace(profile, { sanatorium: '' }, 'lhA')).toEqual({ placeId: 'lhA', sanatorium: 'Sanatorio Alfa' });
    expect(pickAdmissionPlace(profile, { sanatorium: 'Sanatorio Alfa' }, 'lhB').sanatorium).toBe('Sanatorio Beta');
    expect(pickAdmissionPlace(profile, { sanatorium: 'Alfa, piso 3' }, 'lhA').sanatorium).toBe('Alfa, piso 3');
    expect(pickAdmissionPlace(profile, { sanatorium: 'X' }, '').placeId).toBeUndefined();
  });
  it('internar desde el consultorio particular no supone ningún sanatorio', () => {
    expect(institutionPlace(profile, 'personal')).toBeNull();
    expect(institutionPlace(profile, 'lhB')).toEqual({ placeId: 'lhB', sanatorium: 'Sanatorio Beta' });
  });
  it('el prequirúrgico toma el lugar de su internación o de su consulta', () => {
    const p = { admissions: [{ id: 7, sanatorium: 'Sanatorio Beta' }], history: [{ id: 3, placeId: 'lhA' }] } as any;
    expect(resolveLetterhead(profile, preopRef(p, { admissionId: 7 })).id).toBe('lhB');
    expect(resolveLetterhead(profile, preopRef(p, { consultId: 3 })).id).toBe('lhA');
    expect(resolveLetterhead(profile, preopRef(p, { admissionId: 7, placeId: 'lhC' })).id).toBe('lhC');
    expect(resolveLetterhead(profile, preopRef(p, {})).status).toBe('desconocido');
  });
});

describe('membrete incompleto', () => {
  it('avisa qué falta y cuándo no hay nada que identifique al lugar', () => {
    expect(letterheadGaps(null)).toEqual({ blank: false, missing: [] });
    expect(letterheadGaps(lh('x', 'X'))).toEqual({ blank: false, missing: [] });
    expect(letterheadGaps(lh('x', 'X', { lines: ' ' }))).toEqual({ blank: false, missing: ['dirección o teléfono'] });
    expect(letterheadGaps(lh('x', 'X', { title: '', lines: '' }))).toEqual({ blank: true, missing: ['título o logo', 'dirección o teléfono'] });
    expect(letterheadGaps(lh('x', 'X', { title: '', logo: 'data:,' })).blank).toBe(false);
  });
});

describe('corte de página del PDF', () => {
  it('sube el corte hasta no partir renglones ni la firma', () => {
    expect(pageCut(0, 1000, [[10, 30], [990, 1010]])).toBe(990);
    expect(pageCut(0, 1000, [[990, 1010], [900, 992]])).toBe(900);
    expect(pageCut(0, 1000, [[100, 1200], [980, 1005]])).toBe(980); // un bloque enorme sí se parte, entre renglones
    expect(pageCut(0, 1000, [])).toBe(1000);
  });
});
