import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { decodeData, hashParam } from '../data/intake';
import type { IntakeInvite } from '../data/intake';
import { PatientIntakeForm } from './PatientIntakeForm';
import { setLocale } from '../i18n';

/** Página que abre el paciente desde el enlace del médico (#previa=…). No pide Google ni carga datos de nadie. */
export const PatientIntakePage: React.FC = () => {
  const [inv, setInv] = useState<IntakeInvite | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    const code = hashParam('previa');
    if (!code) { setBad(true); return; }
    decodeData<IntakeInvite>(code).then(async v => {
      document.title = 'Ficha antes de la consulta';
      if (v.l === 'pt') await setLocale({ lang: 'pt' });
      setInv(v);
    }).catch(() => setBad(true));
  }, []);
  return (
    <div className="min-h-screen bg-[#f5f7fb] px-3 py-6 sm:py-10">
      {bad ? <p className="text-center text-slate-600 mt-20">El enlace está incompleto. Pídale al consultorio que se lo mande de nuevo.</p>
        : !inv ? <div className="flex justify-center mt-20 text-slate-500"><Loader2 className="animate-spin" /></div>
        : <PatientIntakeForm doctor={inv.d} mode="phone" doctorWhatsApp={inv.w} seed={inv.n ? { name: inv.n } : undefined} />}
      <p className="text-center text-[11px] text-slate-400 mt-8">Vitafolio</p>
    </div>
  );
};
