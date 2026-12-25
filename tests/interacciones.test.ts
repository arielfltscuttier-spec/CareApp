import { describe, expect, it } from 'vitest';
import { interactionAlerts, renalAlerts } from '../src/data/interactions';

const sev = (a: string[], b: string[] = []) => interactionAlerts(a, b).map(x => x.sev);

describe('interacciones al recetar', () => {
  it.each([
    [['Warfarina 5 mg', 'Ibuprofeno 400 mg']],
    [['Sildenafil 50 mg', 'Isosorbide 20 mg']],
    [['Enalapril', 'Losartán']],
    [['Simvastatina', 'Claritromicina']],
    [['Metotrexato', 'Cotrimoxazol']],
    [['Clonazepam', 'Morfina']],
    [['Alopurinol', 'Azatioprina']],
    [['Litio', 'Hidroclorotiazida']],
  ])('%j es grave', drugs => {
    expect(sev(drugs)).toContain('grave');
    expect(sev([...drugs].reverse())).toContain('grave');
  });

  it('avisa contra lo que ya toma y lo dice', () => {
    const r = interactionAlerts(['Ibuprofeno'], ['Warfarina']);
    expect(r[0]).toMatchObject({ sev: 'grave', title: 'Ibuprofeno + Warfarina (ya lo toma)' });
  });

  it('no avisa entre dos remedios viejos ni por el mismo remedio repetido', () => {
    expect(interactionAlerts(['Paracetamol'], ['Warfarina', 'Ibuprofeno'])).toEqual([]);
    expect(interactionAlerts(['Ibuprofeno'], ['ibuprofeno'])).toEqual([]);
  });

  it('no avisa con combinaciones habituales', () => {
    expect(interactionAlerts(['Metformina', 'Enalapril', 'Atorvastatina', 'Paracetamol'])).toEqual([]);
  });

  it('suma los remedios que alargan el QT y pone lo grave primero', () => {
    expect(interactionAlerts(['Azitromicina', 'Ondansetrón']).some(x => /QT/.test(x.text))).toBe(true);
    expect(sev(['Warfarina', 'Ibuprofeno', 'Claritromicina'])[0]).toBe('grave');
  });
});

describe('ajuste por función renal', () => {
  it('metformina según filtración', () => {
    expect(renalAlerts(['Metformina 850'], 29)).toMatchObject([{ sev: 'grave' }]);
    expect(renalAlerts(['Metformina 850'], 30)).toMatchObject([{ sev: 'moderada' }]);
    expect(renalAlerts(['Metformina 850'], 45)).toEqual([]);
  });
  it('sin filtración no avisa', () => { expect(renalAlerts(['Metformina'], null)).toEqual([]); });
  it('nitrofurantoína y litio', () => {
    expect(renalAlerts(['Nitrofurantoína'], 25)).toMatchObject([{ sev: 'grave' }]);
    expect(renalAlerts(['Litio'], 50)).toMatchObject([{ sev: 'grave' }]);
  });
});
