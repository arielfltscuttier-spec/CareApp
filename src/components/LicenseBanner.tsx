import React, { useEffect, useState } from 'react';
import { Gift, Lock, CalendarClock } from 'lucide-react';
import { effective, paidUntilMs } from '../services/license';
import type { LicenseStatus } from '../services/license';

/** Franja bajo el encabezado: días y pacientes que quedan de la prueba, o aviso de solo lectura. */
export const LicenseBanner: React.FC<{ status: LicenseStatus | null; patients?: number }> = ({ status, patients = 0 }) => {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 60000); return () => clearInterval(t); }, []);
  const s = effective(status);
  if (!s || s.mode !== 'managed' || s.plan === 'lifetime') return null;
  const hire = s.contact ? (
    <a href={s.contact} target="_blank" rel="noreferrer" className="ml-auto shrink-0 px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold">Contratar</a>
  ) : null;
  const box = 'px-3.5 py-2 text-xs sm:text-sm flex flex-wrap items-center gap-2 border-b ';

  if (!s.active) {
    const what = s.plan === 'trial' ? 'Terminó su prueba gratis.' : s.plan === 'paid' ? 'Su suscripción venció.' : 'Su cuenta está suspendida.';
    return (
      <div className={box + 'bg-red-50 border-red-200 text-red-900'} role="status">
        <Lock size={15} className="shrink-0" />
        <span><b>{what}</b> Sus datos siguen guardados: puede verlos, imprimirlos y bajar el respaldo, pero no cargar datos nuevos.</span>
        {hire}
      </div>
    );
  }
  if (s.plan === 'paid') {
    const days = s.until ? Math.ceil((paidUntilMs(s.until) - Date.now()) / 86400000) : 99;
    if (days > 7) return null;
    return (
      <div className={box + 'bg-amber-50 border-amber-200 text-amber-900'} role="status">
        <CalendarClock size={15} className="shrink-0" />
        <span>Su suscripción vence en <b>{days} {days === 1 ? 'día' : 'días'}</b>.</span>
        {hire}
      </div>
    );
  }
  // prueba en curso
  const used = Math.max(s.patients || 0, patients);
  const left = Math.max(0, (s.patientLimit || 0) - used);
  const days = s.daysLeft ?? 0;
  const full = !s.canAddPatients || left === 0;
  return (
    <div className={box + (full || days <= 1 ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-teal-50 border-teal-200 text-teal-900')} role="status">
      <Gift size={15} className="shrink-0" />
      <span>
        <b>Prueba gratis:</b> {days === 1 ? 'queda 1 día' : `quedan ${days} días`}
        {full ? <> · ya cargó los <b>{s.patientLimit} pacientes</b> de la prueba (puede seguir atendiéndolos)</> : <> y {left === 1 ? '1 paciente nuevo' : `${left} pacientes nuevos`}</>}.
      </span>
      {hire}
    </div>
  );
};
