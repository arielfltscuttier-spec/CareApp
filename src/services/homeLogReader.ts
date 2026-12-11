import { askStructured, loadAiPrefs } from './aiEngines';
import { blobToMedia, readerEngine } from './labReader';
import { splitBp } from '../data/homePlan';

/** Lo que la IA leyó de la hoja "Mi control en casa" que llenó el paciente. */
export interface HomeReading {
  rows: { date: string; time: string; pas: string; pad: string; pulse: string; capglu: string; weight: string; note: string }[];
  /** Por indicación y fecha: ✔ (true) o ✘ (false). */
  checks: { task: string; date: string; ok: boolean }[];
  /** Hoja semanal "Cómo me siento con el tratamiento". */
  weeks: FeelWeek[];
  source: string;
}

export interface FeelWeek { date: string; dose: string; weight: string; hunger: string; mood: string; symptoms: { name: string; level: number }[]; checks: { task: string; ok: boolean }[]; note: string }

const s = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: {
    rows: {
      type: 'array',
      items: {
        type: 'object',
        properties: { date: s, time: s, bp: s, pulse: s, glucose: s, weight: s, note: s },
        required: ['date', 'time', 'bp', 'pulse', 'glucose', 'weight', 'note'],
        additionalProperties: false,
      },
    },
    checks: {
      type: 'array',
      items: {
        type: 'object',
        properties: { task: s, date: s, done: s },
        required: ['task', 'date', 'done'],
        additionalProperties: false,
      },
    },
    weeks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          date: s, dose: s, weight: s, hunger: s, mood: s, note: s,
          symptoms: { type: 'array', items: { type: 'object', properties: { name: s, level: s }, required: ['name', 'level'], additionalProperties: false } },
          checks: { type: 'array', items: { type: 'object', properties: { task: s, done: s }, required: ['task', 'done'], additionalProperties: false } },
        },
        required: ['date', 'dose', 'weight', 'hunger', 'mood', 'note', 'symptoms', 'checks'],
        additionalProperties: false,
      },
    },
  },
  required: ['rows', 'checks', 'weeks'],
  additionalProperties: false,
};

const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function prompt(tasks: string[], symptoms: string[]): string {
  return `Sos un asistente que transcribe hojas escritas a mano por un paciente. Hoy es ${isoToday()}.
Puede ser la hoja "Mi control en casa", la hoja "Cómo me siento con el tratamiento" o las dos (varias fotos).
La hoja "Mi control en casa" tiene dos partes:
1) "Mis mediciones": filas con Fecha, Hora, Presión (máxima/mínima), Pulso, Azúcar (glucemia), Peso y notas.
   Devolvé una fila en "rows" por cada renglón escrito. "date" en formato aaaa-mm-dd (si el paciente no puso el año, usá el año más reciente que no quede en el futuro). "time" hh:mm o vacío. "bp" como "130/80". Números con punto decimal. Vacío si no lo escribió.
2) "¿Lo hice?": una tabla con una indicación por renglón y una columna por día (con la fecha arriba). En cada casilla el paciente puso ✔ (lo hizo) o ✘ (no lo hizo).
   Devolvé en "checks" una entrada por casilla marcada: "task" = el texto de la indicación tal como está impreso o escrito, "date" = la fecha de esa columna (aaaa-mm-dd), "done" = "si" o "no". Las casillas vacías no se devuelven.
${tasks.length ? `Las indicaciones impresas en la hoja suelen ser estas (usá este texto exacto si coincide):\n${tasks.map(t => `- ${t}`).join('\n')}\n` : ''}
La hoja "Cómo me siento con el tratamiento" tiene una columna por semana (Semana 1, 2, 3…) con la fecha arriba:
   Devolvé en "weeks" una entrada por cada columna que tenga algo escrito: "date" = fecha de esa semana (aaaa-mm-dd), "dose" = la dosis que anotó, "weight" = peso en kg, "hunger" = hambre de 0 a 10, "mood" = ánimo de 1 a 5.
   "symptoms": por cada molestia (renglón) con un número escrito en esa semana, { "name": el texto impreso del renglón, "level": "0", "1", "2" o "3" } (0 nada, 1 poco, 2 bastante, 3 mucho). Las casillas vacías no se devuelven.
   "checks": por cada renglón de ✔ / ✘ marcado esa semana, { "task": el texto impreso, "done": "si" o "no" }.
   "note": lo que escribió con sus palabras para esa semana (abajo, en "Con mis palabras"), copiado tal cual.
${symptoms.length ? `Las molestias impresas en la hoja suelen ser estas (usá este texto exacto si coincide):\n${symptoms.map(t => `- ${t}`).join('\n')}\n` : ''}Si solo está una de las hojas, devolvé vacías las listas de la otra.
Transcribí SOLO lo escrito, sin inventar ni interpretar. Si una fecha o un valor no se entiende, dejalo vacío.`;
}

const iso = (x: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? String(x) : '');
const numStr = (x: unknown) => { const v = String(x ?? '').trim().replace(',', '.'); return v && !isNaN(parseFloat(v)) ? String(parseFloat(v)) : ''; };

/** Lee la foto (o varias) de la hoja del paciente. */
export async function readHomeSheet(files: Blob[], tasks: string[], symptoms: string[] = []): Promise<HomeReading> {
  const engine = readerEngine();
  if (!engine) throw new Error('Para leer la hoja hace falta una IA. Elíjala en Configuración > Motor de IA.');
  const media = await Promise.all(files.map(blobToMedia));
  const { data, source } = await askStructured(engine, prompt(tasks, symptoms), SCHEMA, 'control_en_casa', loadAiPrefs(), media);
  const rows = (Array.isArray(data?.rows) ? data.rows : []).map((r: any) => {
    const bp = splitBp(String(r?.bp || ''));
    return {
      date: iso(r?.date), time: /^\d{1,2}:\d{2}$/.test(String(r?.time || '').trim()) ? String(r.time).trim() : '',
      pas: bp.pas || '', pad: bp.pad || '', pulse: numStr(r?.pulse), capglu: numStr(r?.glucose), weight: numStr(r?.weight),
      note: String(r?.note || '').trim().slice(0, 200),
    };
  }).filter((r: any) => r.date && (r.pas || r.pulse || r.capglu || r.weight || r.note));
  const checks = (Array.isArray(data?.checks) ? data.checks : []).map((c: any) => ({
    task: String(c?.task || '').trim().slice(0, 90), date: iso(c?.date), ok: /^s|^y|✔|true/i.test(String(c?.done || '').trim()),
  })).filter((c: any) => c.task && c.date);
  const weeks: FeelWeek[] = (Array.isArray(data?.weeks) ? data.weeks : []).map((w: any) => ({
    date: iso(w?.date), dose: String(w?.dose || '').trim().slice(0, 40), weight: numStr(w?.weight),
    hunger: numStr(w?.hunger), mood: numStr(w?.mood), note: String(w?.note || '').trim().slice(0, 300),
    symptoms: (Array.isArray(w?.symptoms) ? w.symptoms : []).map((x: any) => ({ name: String(x?.name || '').trim().slice(0, 60), level: Math.max(0, Math.min(3, Math.round(Number(String(x?.level ?? '').replace(',', '.')) || 0))) })).filter((x: any) => x.name),
    checks: (Array.isArray(w?.checks) ? w.checks : []).map((c: any) => ({ task: String(c?.task || '').trim().slice(0, 90), ok: /^s|^y|✔|true/i.test(String(c?.done || '').trim()) })).filter((c: any) => c.task),
  })).filter((w: FeelWeek) => w.date && (w.weight || w.hunger || w.mood || w.dose || w.note || w.symptoms.length || w.checks.length));
  return { rows, checks, weeks, source };
}
