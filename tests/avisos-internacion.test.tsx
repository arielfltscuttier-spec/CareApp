/** Avisos de remedios en internación, iguales a los de la consulta. Todos los pacientes son inventados. */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Patient } from '../src/types/clinical';
import type { Admission } from '../src/types/hospital';
import { OrdersModal } from '../src/components/OrdersEditor';
import { DischargeEditor, newDischargeFor } from '../src/components/InpatientEditors';
import { rxAlerts } from '../src/utils/rxAlerts';
import { todayStr } from '../src/utils/format';

vi.hoisted(() => { (globalThis as any).window = Object.assign(globalThis, { addEventListener: () => {} }); });
const med = (drug: string) => ({ drug, conc: '', presentation: '', qty: '', dose: '', freq: '', duration: '' });
const adm = (o = {}) => ({ id: 'a1', date: todayStr(), time: '', status: 'active', diagnoses: ['Celulitis'], evolutions: [], createdAt: '', ...o }) as unknown as Admission;
const P = (o = {}) => ({ id: '1', fullName: 'Ficticia', gender: 'F', age: '60', allergies: 'Penicilina', history: [], structuredAntecedents: [], admissions: [adm()], ...o }) as unknown as Patient;
const habit = [{ code: 'I48', name: 'Fibrilación auricular', time: '', treatment: true, medication: 'Warfarina 5 mg', status: 'activo' }];
const orders = (p: Patient, ...drugs: string[]) => renderToStaticMarkup(<OrdersModal patient={p} title="Indicaciones" dayLabel="Día 1" onClose={() => {}} onSave={() => {}} onPrint={() => {}}
  initial={{ meds: drugs.map((drug, i) => ({ id: i, drug, dose: '', route: 'EV', freq: '', note: '' })), hydration: [], general: [] }} />);

describe('indicaciones del día', () => {
  it('alergia fuerte y suave, con el contador junto a Guardar', () => {
    const h = orders(P(), 'Ampicilina sulbactam 3 g', 'Ceftriaxona 1 g', 'Omeprazol 40 mg');
    expect(h).toContain('alergia-fuerte'); expect(h).toContain('alergia-suave'); expect(h).toContain('2 avisos'); expect(h).not.toContain('Omeprazol 40 mg ↔');
  });
  it('compara con lo que toma en su casa y con el resto de las indicaciones', () => {
    expect(orders(P({ allergies: '', structuredAntecedents: habit }), 'Ketorolac 30 mg')).toContain('Interacción grave');
    expect(orders(P({ allergies: '' }), 'Enalapril', 'Losartan')).toContain('avisos-receta');
  });
  it('sin riesgo no muestra nada', () => expect(orders(P({ allergies: 'Niega' }), 'Omeprazol 40 mg')).not.toMatch(/alergia-|avisos-receta|contador-avisos/));
});

describe('receta de alta', () => {
  const show = (p: Patient, a: Admission, ...drugs: string[]) => renderToStaticMarkup(<DischargeEditor patient={p} admission={a} initial={{ ...newDischargeFor(a), medications: drugs.map(med) }} onClose={() => {}} onSave={() => {}} onPrint={() => {}} />);
  it('avisa por alergia e interacción', () => {
    const h = show(P({ structuredAntecedents: habit }), adm(), 'Amoxicilina', 'Ibuprofeno');
    expect(h).toContain('alergia-fuerte'); expect(h).toContain('Interacción grave'); expect(h).toContain('Alergias: ');
  });
  it('no compara el alta con lo que ya se le sacó a esa misma alta', () => {
    const p = P({ allergies: '', admissions: [adm({ status: 'discharged', discharge: { date: todayStr(), medications: [med('Warfarina')] } })] });
    expect(rxAlerts(p, ['Ibuprofeno'], { skipDischarge: 'a1' }).count).toBe(0);
    expect(rxAlerts(p, ['Ibuprofeno']).count).toBeGreaterThan(0);
  });
});
