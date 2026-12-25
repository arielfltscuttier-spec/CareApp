import { describe, expect, it } from 'vitest';
import { mergeById, mergePatient } from '../src/utils/merge';
import type { Patient } from '../src/types/clinical';

const P = (o: object) => ({ id: '1', fullName: 'Paciente Inventado', history: [], updatedAt: '2026-01-01', ...o }) as unknown as Patient;

describe('unir la ficha cargada en dos equipos', () => {
  it('conserva las consultas de los dos', () => {
    const pc = P({ updatedAt: '2026-01-02', history: [{ id: 1 }, { id: 2 }] }), cel = P({ history: [{ id: 1 }, { id: 3 }] });
    for (const m of [mergePatient(pc, cel), mergePatient(cel, pc)]) expect(m.history.map(h => h.id).sort()).toEqual([1, 2, 3]);
  });

  it('ninguna lista de la ficha se pierde', () => {
    const lists = ['history', 'occupationalHistory', 'admissions', 'preopEvaluations', 'urgencies', 'attachments', 'aesthetic', 'labResults', 'followups', 'specForms', 'surgeries', 'packages', 'intakes', 'reviews', 'homeLog'];
    const full = (id: string) => Object.fromEntries(lists.map(l => [l, [{ id }]]));
    const m = mergePatient(P({ ...full('a'), updatedAt: '2026-01-02' }), P(full('b'))) as unknown as Record<string, { id: string }[]>;
    for (const l of lists) expect(m[l].map(x => x.id).sort(), l).toEqual(['a', 'b']);
  });

  it('de lo mismo editado dos veces queda lo último, aunque la otra ficha sea más nueva', () => {
    const a = P({ updatedAt: '2026-02-01', history: [{ id: 1, motive: 'viejo', editedAt: '2026-01-01' }] });
    const b = P({ history: [{ id: 1, motive: 'nuevo', editedAt: '2026-01-15' }] });
    expect(mergePatient(a, b).history[0].motive).toBe('nuevo');
  });

  it('lo borrado en un equipo sigue borrado', () => {
    const del = { id: 1, deleted: true, editedAt: '2026-01-10' }, old = { id: 1, editedAt: '2026-01-01' };
    expect(mergeById([old], [del])).toEqual([del]);
    expect(mergeById([del], [old])).toEqual([del]);
  });

  it('los datos personales salen de la ficha más nueva y los antecedentes no se repiten', () => {
    const m = mergePatient(P({ phone: '1', structuredAntecedents: [{ code: 'I10' }] }), P({ phone: '2', updatedAt: '2026-01-05', structuredAntecedents: [{ code: 'I10' }, { code: 'E11' }] }));
    expect((m as { phone?: string }).phone).toBe('2');
    expect(m.structuredAntecedents).toHaveLength(2);
  });
});
