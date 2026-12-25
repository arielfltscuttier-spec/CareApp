import { LAB_DEFS, LAB_BY_KEY } from '../data/labs';
import { askStructured, loadAiPrefs, runsInApp } from './aiEngines';
import type { AiMedia, EngineId } from './aiEngines';

/** IA que se puede usar desde la app (la primera elegida por el médico). */
export function readerEngine(): EngineId | null {
  const prefs = loadAiPrefs();
  return (prefs.selected.filter(id => runsInApp(id, prefs))[0] as EngineId) || null;
}

/** Archivo (foto o PDF) a base64 para la IA. Las fotos ya vienen achicadas por prepareFile. */
export async function blobToMedia(b: Blob): Promise<AiMedia> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { mime: (b.type || 'image/jpeg').split(';')[0], data: btoa(bin) };
}

export interface LabReading {
  date: string;                                  // aaaa-mm-dd (fecha de toma; '' si no figura)
  lab: string;
  patientName: string;                           // nombre que figura en el informe (solo para comparar)
  values: Record<string, string>;                // clave de LAB_DEFS -> valor en la unidad de Vitafolio
  extra: { name: string; value: string; unit?: string }[];
  source: string;
}

const SCHEMA = {
  type: 'object',
  properties: {
    date: { type: 'string', description: 'Fecha de toma de la muestra en formato aaaa-mm-dd. Vacío si no figura.' },
    lab: { type: 'string', description: 'Nombre del laboratorio que emite el informe. Vacío si no figura.' },
    patientName: { type: 'string', description: 'Nombre del paciente tal como figura en el informe. Vacío si no figura.' },
    values: {
      type: 'array',
      items: {
        type: 'object',
        properties: { key: { type: 'string' }, value: { type: 'string' } },
        required: ['key', 'value'],
        additionalProperties: false,
      },
    },
    extra: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, value: { type: 'string' }, unit: { type: 'string' } },
        required: ['name', 'value', 'unit'],
        additionalProperties: false,
      },
    },
  },
  required: ['date', 'lab', 'patientName', 'values', 'extra'],
  additionalProperties: false,
};

function prompt(): string {
  const list = LAB_DEFS.filter(d => !d.auto).map(d => `${d.key} = ${d.label}${d.unit ? ` (${d.unit})` : ''}`).join('\n');
  return `Sos un asistente que transcribe informes de laboratorio clínico. Leé el informe adjunto (foto o PDF, puede tener varias páginas) y devolvé SOLO lo que está escrito, sin inventar.

1) "values": cada resultado que corresponda a uno de estos análisis, con su clave. Convertí a la unidad indicada si el informe usa otra (ej.: glóbulos blancos 7,5 x10³/µL -> 7500; plaquetas 250 x10³ -> 250000; creatinina en µmol/L -> mg/dL dividiendo por 88,4; glucosa en mmol/L -> mg/dL multiplicando por 18). Usá punto decimal. Si el informe da neutrófilos y linfocitos en % y en valor absoluto, usá el %.
${list}

2) "extra": los demás resultados del informe que no están en la lista (serologías, orina completa, grupo sanguíneo, etc.), con nombre, valor y unidad tal como figuran.

3) "date": la fecha de TOMA o extracción de la muestra (no la de impresión). "lab": el nombre del laboratorio. "patientName": el nombre del paciente que figura en el informe.

No agregues interpretación ni comentarios.`;
}

/** Valores con clave conocida y numéricos. Lo que no se puede usar como número vuelve aparte, para no perderlo. */
export function cleanLabValues(list: unknown): { values: Record<string, string>; rejected: { name: string; value: string; unit: string }[] } {
  const values: Record<string, string> = {};
  const rejected: { name: string; value: string; unit: string }[] = [];
  for (const v of Array.isArray(list) ? list : []) {
    const k = String(v?.key || '').trim();
    const val = String(v?.value ?? '').trim().replace(',', '.');
    const def = LAB_BY_KEY[k];
    if (!val || def?.auto) continue;
    if (def && !isNaN(parseFloat(val))) values[k] = val;
    else rejected.push({ name: def?.label || k || '?', value: val, unit: def?.unit || '' });
  }
  return { values, rejected };
}

export function cleanExtra(list: unknown): { name: string; value: string; unit: string }[] {
  return (Array.isArray(list) ? list : [])
    .map((x: any) => ({ name: String(x?.name || '').trim(), value: String(x?.value ?? '').trim(), unit: String(x?.unit || '').trim() }))
    .filter(x => x.name && x.value)
    .slice(0, 60);
}

/** Lee uno o varios archivos de un mismo informe y devuelve los valores ordenados. */
export async function readLabReport(files: Blob[]): Promise<LabReading> {
  const engine = readerEngine();
  if (!engine) throw new Error('Para leer el laboratorio hace falta una IA. Elíjala en Configuración > Motor de IA.');
  const media = await Promise.all(files.map(blobToMedia));
  const { data, source } = await askStructured(engine, prompt(), SCHEMA, 'lectura_laboratorio', loadAiPrefs(), media);
  const { values } = cleanLabValues(data?.values);
  const extra = cleanExtra(data?.extra);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(data?.date || '')) ? String(data.date) : '';
  return { date, lab: String(data?.lab || '').trim(), patientName: String(data?.patientName || '').trim(), values, extra, source };
}

/** ¿El nombre del informe parece de otro paciente? (compara palabras, sin tildes). */
export function nameMismatch(reportName: string, patientName: string): boolean {
  const words = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-zñ]+/).filter(w => w.length > 2);
  const a = words(reportName);
  const b = new Set(words(patientName));
  if (!a.length || !b.size) return false;
  return a.filter(w => b.has(w)).length < Math.min(2, b.size);
}
