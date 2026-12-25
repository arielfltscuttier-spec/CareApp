import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { judgeText, preopMedsFrom, recentLabs, suggestScores } from '../src/data/preopAuto';
import type { Patient } from '../src/types/clinical';
import type { PreopEvaluation } from '../src/types/hospital';

beforeAll(() => { vi.useFakeTimers({ now: new Date('2026-12-20T12:00:00-03:00') }); });
afterAll(() => { vi.useRealTimers(); });

const P = (o: object) => ({ id: '1', fullName: 'Paciente Inventado', gender: 'F', birthDate: '1996-01-01', history: [], structuredAntecedents: [], ...o }) as unknown as Patient;
const E = (o: object = {}) => ({ id: 1, date: '20/12/2026', diagnosis: '', procedure: '', history: {}, exam: {}, labs: {}, ...o }) as unknown as PreopEvaluation;

describe('puntajes sugeridos antes de operar', () => {
  it('persona sana', () => {
    expect(suggestScores(P({}), E({ procedure: 'Hernioplastia' }))).toMatchObject({ asa: { value: 'I' }, rcri: { value: 'I', missing: ['creatinina reciente'] }, caprini: { value: 0 }, highRiskGuess: false });
  });
  it('hipertensa controlada: ASA II', () => {
    expect(suggestScores(P({ structuredAntecedents: [{ code: 'I10', name: 'Hipertensión arterial' }] }), E()).asa.value).toBe('II');
  });
  it('insuficiencia cardíaca, insulina y creatinina alta en cirugía mayor: Lee IV', () => {
    const p = P({ structuredAntecedents: [{ code: 'I50', name: 'Insuficiencia cardíaca' }, { code: 'E11', name: 'Diabetes mellitus tipo 2', medication: 'Insulina NPH' }], labResults: [{ id: 'l', date: '2026-12-10', values: { creat: '2,4' } }] });
    const s = suggestScores(p, E({ procedure: 'Gastrectomía' }));
    expect(s.asa.value).toBe('III');
    expect(s.rcri.value).toBe('IV');
    expect(s.highRiskGuess).toBe(true);
  });
  it('trombosis previa suma 3 en Caprini', () => {
    expect(suggestScores(P({ structuredAntecedents: [{ code: 'I82', name: 'Trombosis venosa profunda' }] }), E()).caprini.value).toBe(3);
  });
});

describe('lectura de la ficha', () => {
  it('examen normal, anormal o a decidir', () => {
    expect(judgeText('Murmullo conservado, sin crepitantes')).toBe(false);
    expect(judgeText('Crepitantes en bases')).toBe(true);
    expect(judgeText('')).toBeNull();
  });
  it('remedios a revisar', () => {
    expect(preopMedsFrom(['Cardioaspirina 100', 'Xarelto 20 mg', 'Paracetamol'])).toEqual(['Aspirina', 'Rivaroxabán / apixabán / edoxabán']);
  });
  it('laboratorio de más de 6 meses no cuenta', () => {
    expect(recentLabs(P({ labResults: [{ id: 'l', date: '2026-03-01', values: { creat: '2,4' } }] }), '20/12/2026')).toEqual({});
  });
});
