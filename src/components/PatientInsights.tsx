import React, { useMemo, useState } from 'react';
import { ClipboardList, Check, Loader2, Sparkles } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { displayToIso } from '../data/labs';
import { hasClinicalData } from '../utils/problems';
import { buildPatientDossier } from '../utils/aiDossier';
import { DATA_RULE, askStructured, engineFor, engineInfo, loadAiPrefs } from '../services/aiEngines';
import { patientAgeLabel } from '../types/clinical';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;

export interface PendingStudy { key: string; date: string; type: string; content: string; days: number }

const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso + 'T12:00:00').getTime()) / 86400000);

/**
 * Estudios pedidos en los últimos 6 meses que todavía no tienen resultado: no hay un resultado
 * del mismo tipo en una consulta posterior, ni un laboratorio (para pedidos de laboratorio) ni un
 * adjunto de estudio desde esa fecha. El médico puede marcar «Ya llegó».
 */
export function pendingStudies(p: Patient): PendingStudy[] {
  const done = new Set(p.pendingDone || []);
  const out: PendingStudy[] = [];
  const hist = p.history || [];
  const labDates = (p.labResults || []).filter(r => !r.deleted).map(r => r.date);
  const attDates = (p.attachments || []).filter(a => !a.deleted && a.kind !== 'foto').map(a => displayToIso(a.date));
  for (const h of hist) {
    const d = displayToIso(h.date);
    if (!d) continue;
    const age = daysSince(d);
    if (age > 183 || age < 1) continue;
    for (const s of h.studyRequests || []) {
      if (!s.content?.trim()) continue;
      const key = `${h.id}:${s.id}`;
      if (done.has(key)) continue;
      const isLab = /laborat/i.test(s.type);
      const answered = hist.some(o => displayToIso(o.date) >= d && o.id !== h.id && (o.studyResults || []).some(r => r.content?.trim() && r.type === s.type))
        || (h.studyResults || []).some(r => r.content?.trim() && r.type === s.type)
        || (isLab && labDates.some(x => x >= d))
        || (!isLab && attDates.some(x => x > d));
      if (!answered) out.push({ key, date: h.date, type: s.type, content: s.content, days: age });
    }
  }
  return out;
}

const SCHEMA = {
  type: 'object',
  properties: {
    bullets: { type: 'array', items: { type: 'string' } },
    watch: { type: 'array', items: { type: 'string' } },
  },
  required: ['bullets', 'watch'],
  additionalProperties: false,
};

/** Estudios pedidos sin resultado, con el botón «Ya llegó». */
export const PendingStudies: React.FC<{ patient: Patient; onMarkDone: (key: string) => void }> = ({ patient, onMarkDone }) => {
  const pending = useMemo(() => pendingStudies(patient), [patient]);
  if (!pending.length) return null;
  return (
    <div data-testid="estudios-pendientes">
      <div className="flex items-center gap-2 text-sm font-bold text-amber-900"><ClipboardList size={16} /> {`Estudios pedidos sin resultado (${pending.length})`}</div>
      <ul className="mt-1.5 divide-y divide-slate-100">
        {pending.map(s => (
          <li key={s.key} className="py-1.5 flex items-center gap-2 text-sm">
            <span className="flex-1 min-w-0"><b>{s.type}</b>: {s.content} <span className="text-xs text-slate-500">{`· pedido el ${s.date} (${s.days} días)`}</span></span>
            <button type="button" onClick={() => onMarkDone(s.key)} className="shrink-0 h-8 px-3 rounded-full ring-1 ring-slate-300 text-xs font-bold flex items-center gap-1 hover:bg-slate-50"><Check size={13} /> Ya llegó</button>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Resumen de la ficha hecho por IA. */
export const PatientInsights: React.FC<{ patient: Patient; notify: Notify }> = ({ patient, notify }) => {
  const cacheKey = `careapp_resumen_${patient.id}`;
  const [sum, setSum] = useState<{ bullets: string[]; watch: string[]; source: string } | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(cacheKey) || 'null'); } catch { return null; }
  });
  const [busy, setBusy] = useState(false);
  const engine = engineFor('clinico');
  const hasData = hasClinicalData(patient);

  const run = async () => {
    if (!engine) return notify('Para el resumen hace falta una IA. Elíjala en Configuración > Motor de IA.', 'error');
    setBusy(true);
    try {
      const age = patientAgeLabel(patient);
      const system = `Sos un asistente de un médico. Con la ficha que trae el mensaje del usuario, hacé un resumen para leer en 20 segundos antes de atender.
- "bullets": 3 a 6 puntos de máximo 15 palabras: problemas activos, si está internado (motivo y evolución), tratamiento actual, último control y cómo vienen los valores clave.
- "watch": 0 a 4 puntos de máximo 15 palabras con lo que conviene revisar hoy (valores fuera de meta, controles atrasados, estudios pedidos sin resultado, interacciones).
Los episodios agudos, lo resuelto y lo que figura «por confirmar» NO son problemas activos: no los presentes como tales. Los datos laborales van aparte. Los remedios marcados para revisar antes de una cirugía no son medicación habitual.
No expliques enfermedades. No inventes nada que no esté en la ficha. En español.
${DATA_RULE}`;
      const user = `Paciente${age ? ` de ${age} años` : ''}.\n${buildPatientDossier(patient)}`;
      const r = await askStructured(engine, { system, user }, SCHEMA, 'resumen_paciente', loadAiPrefs());
      const v = { bullets: (r.data?.bullets || []).map(String).slice(0, 6), watch: (r.data?.watch || []).map(String).slice(0, 4), source: r.source };
      setSum(v);
      try { sessionStorage.setItem(cacheKey, JSON.stringify(v)); } catch { /* sin espacio */ }
    } catch (e: any) { notify(e?.message || String(e), 'error'); }
    finally { setBusy(false); }
  };

  if (!hasData) return null;
  return (
    <div data-testid="resumen-ia">
        <div className="rounded-xl bg-gradient-to-br from-violet-50 to-white ring-1 ring-violet-200 p-3">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-violet-700" />
            <b className="text-sm text-slate-900">Resumen del paciente</b>
            <button type="button" onClick={run} disabled={busy || !engine} className="ml-auto h-8 px-3 rounded-full bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1">
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} {sum ? 'Actualizar' : 'Hacer resumen'}
            </button>
          </div>
          {sum ? (
            <div className="mt-2 text-sm text-slate-800 space-y-2">
              <ul className="list-disc ml-5 space-y-0.5">{sum.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
              {sum.watch.length > 0 && (
                <div className="rounded-lg bg-amber-50 ring-1 ring-amber-200 px-3 py-2 text-amber-900">
                  <b className="text-xs">Para revisar hoy</b>
                  <ul className="list-disc ml-5 text-sm">{sum.watch.map((b, i) => <li key={i}>{b}</li>)}</ul>
                </div>
              )}
              <p className="text-[10px] text-slate-400">Hecho por {sum.source}. Revise la ficha: la IA puede equivocarse.</p>
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-500">{engine ? `Un toque y ${engineInfo(engine)?.name || 'la IA'} le resume la ficha (sin nombre ni C.I.).` : 'Elija una IA en Configuración > Motor de IA para usar el resumen.'}</p>
          )}
        </div>
    </div>
  );
};
