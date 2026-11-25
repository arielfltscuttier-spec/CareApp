/**
 * Gastos del consultorio (caja). Se guardan por mes ('g:aaaa-mm') en el equipo y se
 * sincronizan con el Drive del médico. Borrar deja una marca para que no reaparezca en otros equipos.
 */
import { getAllRecords, upsertInRecord } from './localStore';
import { emitLocalChange, isExpenseKey } from './dbService';

export interface Expense {
  id: string;
  kind?: 'gasto' | 'ingreso'; // vacío = gasto. Ingreso = lo que no sale de las consultas (sueldo, guardias…)
  date: string;        // aaaa-mm-dd
  category: string;
  description: string;
  amount: number;      // Gs.
  placeId?: string;    // lugar al que corresponde (vacío = general)
  createdAt: string;
  editedAt: string;
  deleted?: boolean;
}

export const EXPENSE_CATEGORIES = [
  'Alquiler', 'Sueldos (secretaria, ayudantes)', 'Insumos médicos', 'Medicamentos', 'Luz, agua, internet, teléfono',
  'Impuestos y contador', 'Equipos y mantenimiento', 'Seguros, colegio y cuotas', 'Transporte y combustible',
  'Cursos y congresos', 'Publicidad', 'Otros',
];

export const INCOME_CATEGORIES = ['Sueldo (lugar público)', 'Guardias', 'Cirugías y procedimientos', 'Informes y peritajes', 'Docencia', 'Otros ingresos'];

export const expenseKey = (date: string) => `g:${date.slice(0, 7)}`;

/** Todos los gastos guardados en el equipo (sin los borrados). */
export async function listExpenses(includeDeleted = false): Promise<Expense[]> {
  const rows = (await getAllRecords()).filter(r => isExpenseKey(r.key) && !r.deleted && Array.isArray(r.data));
  const byId = new Map<string, Expense>();
  for (const r of rows) for (const e of r.data as Expense[]) {
    if (!e?.id) continue;
    const prev = byId.get(e.id);
    if (!prev || (e.editedAt || '') > (prev.editedAt || '')) byId.set(e.id, e);
  }
  return [...byId.values()].filter(e => includeDeleted || !e.deleted).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export async function saveExpense(e: Expense, previousDate?: string): Promise<void> {
  const now = new Date().toISOString();
  // Si cambió de mes, se deja la marca de borrado en el mes viejo.
  if (previousDate && expenseKey(previousDate) !== expenseKey(e.date)) {
    await upsertInRecord(expenseKey(previousDate), { ...e, date: previousDate, deleted: true, editedAt: now });
  }
  await upsertInRecord(expenseKey(e.date), { ...e, editedAt: now });
  emitLocalChange();
  window.dispatchEvent(new CustomEvent('careapp:expenses-changed'));
}

export async function deleteExpense(e: Expense): Promise<void> {
  await upsertInRecord(expenseKey(e.date), { ...e, deleted: true, editedAt: new Date().toISOString() });
  emitLocalChange();
  window.dispatchEvent(new CustomEvent('careapp:expenses-changed'));
}

/** Para el respaldo: agrega gastos que vienen de un archivo, sin pisar los más nuevos. */
export async function importExpenses(list: Expense[]): Promise<void> {
  const have = new Map((await listExpenses(true)).map(e => [e.id, e]));
  for (const e of list || []) {
    if (!e?.id || !e.date) continue;
    const h = have.get(e.id);
    if (h && (h.editedAt || '') >= (e.editedAt || '')) continue;
    await upsertInRecord(expenseKey(e.date), e);
  }
  emitLocalChange();
}
