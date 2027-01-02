import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardList, Copy, Link2, MessageCircle, Tablet, UserPlus, UserCheck, X, Check } from 'lucide-react';
import type { Patient } from '../types/clinical';
import { CONDITIONS, applyIntake, conditionLabels, findMatch, inviteLink } from '../data/intake';
import type { IntakeAnswers, IntakeRecord } from '../data/intake';
import { ModalShell } from './HospitalShared';
import { PatientIntakeForm } from './PatientIntakeForm';
import { legalWhen } from '../data/legal';
import { useDoctor } from '../config/doctor';
import { waLink, waNumber } from '../services/pdfShare';
import { getLang, tr } from '../i18n';
import { isoToDisplay } from '../utils/format';

type Notify = (m: string, t?: 'info' | 'success' | 'error') => void;
const btn = 'px-4 py-2.5 rounded-full font-bold flex items-center justify-center gap-2 text-sm';

/** Mandar la ficha previa al paciente (WhatsApp) o hacérsela llenar en este equipo. */
export const IntakeSendModal: React.FC<{ name?: string; phone?: string; onClose: () => void; onFillHere: () => void; notify: Notify }> = ({ name = '', phone = '', onClose, onFillHere, notify }) => {
  const profile = useDoctor();
  const [tel, setTel] = useState(phone);
  const [link, setLink] = useState('');
  const first = name.trim().split(/\s+/)[0] || '';
  useEffect(() => {
    void inviteLink({ d: profile.name || '', w: waNumber(profile.phone || ''), l: getLang(), ...(name.trim() ? { n: name.trim() } : {}) }).then(setLink);
  }, [profile.name, profile.phone, name]);
  const text = `${tr('Hola')}${first ? ` ${first}` : ''}, ${tr('antes de la consulta, por favor complete su ficha en este enlace (lleva unos 3 minutos)')}:\n${link}\n${profile.name || ''}`.trim();
  return (
    <ModalShell title="Ficha previa del paciente" onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0"><ClipboardList size={22} /></div>
        <p className="text-sm text-slate-600">El paciente completa sus datos, enfermedades, alergias y remedios en su celular. Cuando termina, le llega a usted un WhatsApp con un enlace: lo toca y se carga en la ficha.</p>
      </div>
      {!profile.phone?.trim() ? <p className="text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-2">Cargue su celular en Configuración (Mis datos) para que la ficha vuelva a su WhatsApp.</p> : null}
      <div>
        <label className="block text-xs font-bold text-slate-600 mb-1">Celular del paciente</label>
        <input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white" value={tel} onChange={e => setTel(e.target.value)} inputMode="tel" placeholder="0981 123 456" />
      </div>
      <div className="grid sm:grid-cols-3 gap-2">
        <a href={link && tel.trim() ? waLink(tel, text) : undefined} target="_blank" rel="noreferrer" aria-disabled={!link || !tel.trim()}
          onClick={e => { if (!link || !tel.trim()) { e.preventDefault(); notify('Escriba el celular del paciente.', 'error'); } }}
          className={`${btn} bg-green-600 hover:bg-green-700 text-white`} data-testid="previa-mandar"><MessageCircle size={17} /> Mandar por WhatsApp</a>
        <button type="button" disabled={!link} onClick={() => { void navigator.clipboard?.writeText(link).then(() => notify('Enlace copiado.', 'success')); }} className={`${btn} border border-slate-300 bg-white text-slate-700`}><Copy size={16} /> Copiar enlace</button>
        <button type="button" onClick={onFillHere} className={`${btn} bg-teal-700 hover:bg-teal-800 text-white`} data-testid="previa-aca"><Tablet size={17} /> Llenar en este equipo</button>
      </div>
      <p className="text-[11px] text-slate-400 flex items-center gap-1"><Link2 size={12} /> Los datos viajan dentro del WhatsApp; no pasan por ningún servidor.</p>
    </ModalShell>
  );
};

/** Pantalla completa para que el paciente llene la ficha en la tablet o PC del consultorio. */
export const IntakeTabletOverlay: React.FC<{ name?: string; phone?: string; onDone: (a: IntakeAnswers) => void; onClose: () => void }> = ({ name, phone, onDone, onClose }) => {
  const profile = useDoctor();
  const [answers, setAnswers] = useState<IntakeAnswers | null>(null);
  return createPortal(
    <div className="fixed inset-0 z-[70] bg-[#f5f7fb] overflow-auto px-3 py-6" data-testid="previa-tablet">
      <button type="button" onClick={onClose} className="fixed top-3 right-3 p-2 rounded-full bg-white shadow text-slate-500" aria-label="Cerrar"><X size={18} /></button>
      {answers ? (
        <div className="max-w-md mx-auto text-center space-y-4 py-16">
          <div className="w-16 h-16 mx-auto rounded-full bg-green-100 text-green-700 flex items-center justify-center"><Check size={34} /></div>
          <h2 className="text-2xl font-extrabold text-slate-900">¡Gracias!</h2>
          <p className="text-slate-600">Devuelva el equipo al médico o a la secretaria.</p>
          <button type="button" onClick={() => onDone(answers)} className={`${btn} mx-auto bg-teal-700 text-white`} data-testid="previa-revisar">Soy el médico: revisar</button>
        </div>
      ) : <PatientIntakeForm doctor={profile.name || ''} mode="tablet" seed={{ name: name || '', phone: phone || '' }} onSubmit={setAnswers} />}
    </div>,
    document.body,
  );
};

const Row: React.FC<{ k: string; v?: string }> = ({ k, v }) => (v && v.trim() ? <div className="flex gap-2 text-sm"><span className="w-36 shrink-0 text-slate-500">{k}</span><span className="text-slate-900 font-medium whitespace-pre-wrap">{v}</span></div> : null);

/** Resumen de una ficha previa (en la revisión y en la ficha del paciente). */
export const IntakeSummary: React.FC<{ a: IntakeAnswers }> = ({ a }) => (
  <div className="space-y-1.5">
    {a.booking ? <Row k="Turno pedido" v={`${new Date(`${a.booking.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${a.booking.time ? ` · ${a.booking.time}` : ' · por orden de llegada'} · ${a.booking.place}`} /> : null}
    <Row k="Nombre" v={a.name} />
    <Row k="Documento" v={a.ci} />
    <Row k="Nacimiento" v={a.birth ? isoToDisplay(a.birth) : ''} />
    <Row k="Celular" v={a.phone} />
    <Row k="Correo" v={a.email} />
    <Row k="Dirección" v={a.address} />
    <Row k="Motivo" v={a.motive} />
    <Row k="Enfermedades" v={conditionLabels(a).join(', ')} />
    <Row k="Alergias" v={a.noAllergies && !a.allergies ? 'No tiene' : a.allergies} />
    <Row k="Remedios" v={a.meds} />
    <Row k="Cirugías" v={a.surgeries} />
    <Row k="Fuma" v={a.smoker === 'si' ? 'Sí' : a.smoker === 'ex' ? 'Dejó' : a.smoker === 'no' ? 'No' : ''} />
    <Row k="Embarazo / lactancia" v={a.pregnant === 'si' ? 'Sí' : a.pregnant === 'no' ? 'No' : ''} />
    <Row k="Cómo nos conoció" v={a.source} />
    <Row k="Autorizó sus datos" v={a.consent && a.consentAt ? legalWhen(a.consentAt) : 'Sin registro'} />
    {a.sign ? <div className="flex gap-2 text-sm items-end"><span className="w-36 shrink-0 text-slate-500">Firma</span><img src={a.sign} alt="Firma" className="h-12" /></div> : null}
  </div>
);

/** Revisar la ficha que llegó y cargarla en un paciente (existente o nuevo). */
export const IntakeImportModal: React.FC<{
  answers: IntakeAnswers; via: IntakeRecord['via']; patients: Patient[]; preferId?: string;
  onApply: (p: Patient, isNew: boolean, changes: string[]) => void; onClose: () => void;
}> = ({ answers, via, patients, preferId, onApply, onClose }) => {
  const auto = useMemo(() => (preferId ? patients.find(p => p.id === preferId) || null : null) || findMatch(patients, answers), [patients, answers, preferId]);
  const [target, setTarget] = useState<'match' | 'new'>(auto ? 'match' : 'new');
  const apply = () => {
    const now = new Date().toISOString();
    const rec: IntakeRecord = { ...answers, id: `fp${Date.now().toString(36)}`, receivedAt: now, via, editedAt: now };
    const existing = target === 'match' ? auto : null;
    const r = applyIntake(rec, existing, patients.map(p => p.id));
    onApply(r.patient, !existing, r.changes);
  };
  return (
    <ModalShell title="Llegó una ficha previa" onClose={onClose} footer={<>
      <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border text-sm font-bold text-slate-600">Ahora no</button>
      <button type="button" onClick={apply} className="px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-bold flex items-center gap-1.5" data-testid="previa-cargar"><Check size={16} /> Cargar en la ficha</button>
    </>}>
      <div className="bg-white rounded-xl border border-slate-200 p-3"><IntakeSummary a={answers} /></div>
      <div className="grid sm:grid-cols-2 gap-2">
        {auto ? (
          <button type="button" onClick={() => setTarget('match')} className={`rounded-xl border-2 p-3 text-left ${target === 'match' ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-white'}`}>
            <div className="font-bold text-slate-900 flex items-center gap-1.5"><UserCheck size={16} /> Agregar a {auto.fullName}</div>
            <div className="text-xs text-slate-500">C.I. {auto.id}. Solo completa lo que falta; no borra nada.</div>
          </button>
        ) : <div className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">No hay un paciente con ese documento o nombre.</div>}
        <button type="button" onClick={() => setTarget('new')} className={`rounded-xl border-2 p-3 text-left ${target === 'new' ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-white'}`}>
          <div className="font-bold text-slate-900 flex items-center gap-1.5"><UserPlus size={16} /> Paciente nuevo</div>
          <div className="text-xs text-slate-500">Crea la ficha con estos datos.</div>
        </button>
      </div>
      <p className="text-[11px] text-slate-400">Las enfermedades marcadas pasan a Antecedentes con su código ({CONDITIONS.slice(0, 3).map(c => c[2]).join(', ')}…). Lo que escribió el paciente queda guardado tal cual en la ficha.</p>
    </ModalShell>
  );
};
