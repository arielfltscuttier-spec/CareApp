import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, MessageCircle, Sparkles, UserRound, X } from 'lucide-react';
import type { Patient } from '../types/clinical';
import type { Appointment } from '../types/agenda';
import { isoDay } from '../config/practice';
import { waLink } from '../services/pdfShare';
import { isPt } from '../i18n';
import { countFrom, nextApplication } from '../utils/touchUps';

const ddmmIso = (s?: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const monthsBetween = (a: string, b: string) => {
  const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
};
const addDays = (iso: string, n: number) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const first = (n: string) => n.trim().split(/\s+/)[0] || '';

export interface ReactivateRow {
  patient: Patient;
  last: string;          // aaaa-mm-dd
  months: number;
  what: string;          // lo último que se hizo
  aesthetic: boolean;    // la última fue de estética
  toxin: boolean;        // tuvo toxina (dura 4 a 6 meses)
}

/**
 * Pacientes que no volvieron: última visita (consulta o estética) hace N meses o más, sin turno a futuro
 * y sin que se les haya escrito en los últimos 30 días.
 */
export function reactivateList(patients: Patient[], appointments: Appointment[], minMonths: number): ReactivateRow[] {
  const today = isoDay();
  const future = new Set(appointments.filter(a => !a.deleted && a.patientId && (a.date > today || (a.date === today && !['cancelado', 'atendido', 'no-vino'].includes(a.status)))).map(a => a.patientId!));
  const out: ReactivateRow[] = [];
  for (const p of patients) {
    if (future.has(p.id)) continue;
    if (p.contactedAt && p.contactedAt > addDays(today, -30)) continue;
    // Estética: la toxina dura 4 a 6 meses; si la última sesión tuvo toxina, se avisa desde los 4 meses
    // aunque haya venido por otra cosa.
    const aes = (p.aesthetic || []).filter(r => !r.deleted).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (aes) {
      const toxin = aes.toxin.length > 0 || (aes.points || []).some(x => x.kind === 'toxina');
      // Se cuenta desde el último retoque hecho; si el médico puso fecha de próxima aplicación, manda esa.
      const from = countFrom(aes).date;
      const next = nextApplication(aes);
      const months = monthsBetween(from, today);
      if (toxin && next > today) continue;
      if (toxin && (next || months >= Math.min(4, minMonths))) {
        out.push({ patient: p, last: from, months, what: aes.plan.filter(Boolean).join(', ') || 'Toxina botulínica', aesthetic: true, toxin: true });
        continue;
      }
    }
    let last = aes?.date || ''; let what = aes ? aes.plan.filter(Boolean).join(', ') || 'Estética' : ''; let aesthetic = !!aes;
    for (const h of p.history || []) {
      const iso = ddmmIso(h.date);
      if (iso > last) { last = iso; aesthetic = false; what = h.diagnoses?.[0]?.name || h.motive || 'Consulta'; }
    }
    if (!last) continue;
    const months = monthsBetween(last, today);
    if (months >= minMonths) out.push({ patient: p, last, months, what, aesthetic, toxin: false });
  }
  return out.sort((a, b) => Number(b.toxin) - Number(a.toxin) || a.months - b.months);
}

export const ReactivateModal: React.FC<{
  patients: Patient[];
  appointments: Appointment[];
  doctorName: string;
  onMarkContacted: (patientId: string) => void;
  onOpenPatient: (patientId: string) => void;
  onClose: () => void;
}> = ({ patients, appointments, doctorName, onMarkContacted, onOpenPatient, onClose }) => {
  const [min, setMin] = useState(6);
  const [onlyAes, setOnlyAes] = useState(false);
  const rows = useMemo(() => reactivateList(patients, appointments, min).filter(r => !onlyAes || r.aesthetic), [patients, appointments, min, onlyAes]);
  const anyAes = useMemo(() => patients.some(p => (p.aesthetic || []).some(r => !r.deleted)), [patients]);

  const sign = doctorName ? ` — ${doctorName}` : '';
  const message = (r: ReactivateRow) => isPt()
    ? (r.toxin
      ? `Olá ${first(r.patient.fullName)}, tudo bem? Já se passaram ${r.months} meses desde a sua última aplicação. É um bom momento para a próxima aplicação. Quer que eu reserve um horário?${sign}`
      : `Olá ${first(r.patient.fullName)}, tudo bem? Faz ${r.months} meses da sua última consulta. Quer marcar um horário para um controle?${sign}`)
    : (r.toxin
      ? `Hola ${first(r.patient.fullName)}, ¿cómo estás? Ya pasaron ${r.months} meses desde tu última aplicación. Es un buen momento para la próxima aplicación. ¿Querés que te reserve un turno?${sign}`
      : `Hola ${first(r.patient.fullName)}, ¿cómo estás? Hace ${r.months} meses de tu última consulta. ¿Querés que te demos un turno para un control?${sign}`);

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-slate-900/40 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="px-5 pt-5 pb-3 flex items-start gap-3">
          <div className="flex-1">
            <h2 className="font-display text-2xl font-extrabold text-night-900">Pacientes para reactivar</h2>
            <p className="text-sm text-slate-500 mt-0.5">No volvieron y no tienen turno. Escribiles por WhatsApp con un toque.</p>
          </div>
          <button onClick={onClose} className="p-2 -mr-2 rounded-full hover:bg-slate-100" aria-label="Cerrar"><X size={22} /></button>
        </div>
        <div className="px-5 pb-3 flex flex-wrap gap-2">
          {[3, 6, 12].map(m => (
            <button key={m} onClick={() => setMin(m)} className={`h-10 px-4 rounded-full text-sm font-bold ring-1 ${min === m ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white text-slate-700 ring-slate-200'}`}>Más de {m} meses</button>
          ))}
          {anyAes && (
            <button onClick={() => setOnlyAes(v => !v)} className={`h-10 px-4 rounded-full text-sm font-bold ring-1 flex items-center gap-1.5 ${onlyAes ? 'bg-fuchsia-600 text-white ring-fuchsia-600' : 'bg-white text-slate-700 ring-slate-200'}`}><Sparkles size={15} /> Solo estética</button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {rows.length === 0 ? (
            <p className="px-2 py-10 text-center text-sm text-slate-500">No hay pacientes para reactivar con este filtro.</p>
          ) : rows.map(r => (
            <div key={r.patient.id} className="flex items-center gap-3 px-2 py-3 border-b border-slate-100 last:border-0">
              <button onClick={() => onOpenPatient(r.patient.id)} className="h-11 w-11 shrink-0 rounded-full bg-teal-50 text-teal-800 flex items-center justify-center" aria-label="Abrir ficha"><UserRound size={20} /></button>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-slate-900 truncate">{r.patient.fullName}</div>
                <div className="text-xs text-slate-500 truncate">
                  {r.toxin && <span className="font-bold text-fuchsia-700">Próxima aplicación de toxina · </span>}
                  hace {r.months} meses · {r.what}
                </div>
              </div>
              {r.patient.phone ? (
                <a href={waLink(r.patient.phone, message(r))} target="_blank" rel="noreferrer" onClick={() => onMarkContacted(r.patient.id)}
                  className="h-10 px-3.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-1.5 shrink-0"><MessageCircle size={16} /> <span className="hidden sm:inline">WhatsApp</span></a>
              ) : <span className="text-[11px] text-slate-400 shrink-0">sin teléfono</span>}
              <button onClick={() => onMarkContacted(r.patient.id)} title="Ya le avisé" className="h-10 w-10 rounded-full ring-1 ring-slate-200 flex items-center justify-center shrink-0 hover:bg-slate-50"><Check size={16} /></button>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
};
