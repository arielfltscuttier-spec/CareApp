import React, { useEffect, useState } from 'react';
import { Check, Smartphone } from 'lucide-react';
import type { Patient, ConsultationRecord } from '../types/clinical';
import { patientAgeLabel } from '../types/clinical';
import { useDoctor, licenseText } from '../config/doctor';
import { DocumentModal } from './DocumentModal';
import { ClinicalDocument, ClinicalDocMode, posology, medQuantity } from './documents/ClinicalDocument';
import { HistoryDocument } from './documents/HistoryDocument';
import { isoToDisplay, safeFileName, todayStr } from '../utils/format';
import { TemplateDocument } from './documents/TemplateDocument';
import { DocGeneratorPanel } from './DocGeneratorPanel';
import { BUILTIN_TEMPLATES, buildContext, initialValues, renderTemplate, resolveTemplate } from '../data/docTemplates';
import type { CustomDocTemplate, DocSpecialty } from '../data/docTemplates';
import { placeName, todayWorkplace } from '../config/practice';
import { doctorSpecialties, specialtyInfo } from '../config/specialties';
import { tr } from '../i18n';

export type PrintTab = ClinicalDocMode | 'history' | 'otros';

interface PrintMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: Patient | null;
  consultation: Partial<ConsultationRecord> | null;
  initialTab?: PrintTab;
  /** Documento que se abre primero en "Otros documentos". */
  initialTemplate?: string;
  /** Lugar a usar en los documentos (ej. el sanatorio de la internación). */
  placeOverride?: string;
  /** Abre "Papeles para el paciente" (metas, presión en casa, vacunas…). */
  onOpenPapers?: () => void;
}

export const PrintMenuModal: React.FC<PrintMenuModalProps> = ({ isOpen, onClose, patient, consultation, initialTab = 'prescription', initialTemplate, placeOverride, onOpenPapers }) => {
  const profile = useDoctor();
  const [tab, setTab] = useState<PrintTab>(initialTab);
  const [copied, setCopied] = useState(false);
  const [tplId, setTplId] = useState(initialTemplate || 'reposo');
  const [tplVals, setTplVals] = useState<Record<string, Record<string, string>>>({});
  const [editBody, setEditBody] = useState<string | null>(null);
  const mineDocs = Array.from(new Set(doctorSpecialties(profile).map(id => specialtyInfo(id)?.doc).filter((d): d is DocSpecialty => !!d && d !== 'todas')));
  const [docSpec, setDocSpec] = useState<DocSpecialty | 'all' | 'mine'>(() => (mineDocs.length > 1 ? 'mine' : profile.docSpecialty && profile.docSpecialty !== 'todas' ? profile.docSpecialty as DocSpecialty : 'all'));

  useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);

  if (!isOpen || !patient) return null;

  const data = consultation || {};
  const hasConsultation = Boolean(consultation);
  const tabs = [
    ...(hasConsultation
      ? [
          { id: 'prescription', label: 'Receta + indicación' },
          { id: 'rx', label: 'Solo receta' },
          { id: 'indications', label: 'Solo indicación' },
          { id: 'studies', label: 'Solicitud de estudios' },
          { id: 'summary', label: 'Resumen de consulta' },
          { id: 'discharge', label: 'Alta médica' },
        ]
      : []),
    { id: 'history', label: 'Historia clínica completa' },
    { id: 'otros', label: 'Otros documentos' },
    ...(onOpenPapers ? [{ id: 'papeles', label: 'Papeles para el paciente ↗' }] : []),
  ];
  const activeTab: PrintTab = !hasConsultation && tab !== 'otros' ? 'history' : tab;

  // ----- Otros documentos (plantillas) -----
  const ctx = buildContext(patient, consultation, profile, placeOverride || placeName(profile, consultation?.placeId || todayWorkplace()));
  const custom = profile.docTemplates || [];
  const rawTpl = custom.find(c => c.id === tplId) || BUILTIN_TEMPLATES.find(t => t.id === tplId) || BUILTIN_TEMPLATES[0];
  const editedTpl = editBody !== null ? ('fields' in rawTpl ? { ...rawTpl, body: editBody } : { ...rawTpl, body: editBody }) : rawTpl;
  const tpl = resolveTemplate(editedTpl, ctx);
  const tplValues = { ...initialValues(tpl, ctx), ...(tplVals[tpl.id] || {}) };
  const saveTemplates = (list: CustomDocTemplate[]) => window.dispatchEvent(new CustomEvent('careapp:doc-templates', { detail: list }));

  const doc =
    activeTab === 'otros' ? (
      <TemplateDocument patient={patient} profile={profile} tag={tpl.tag} date={data.date || todayStr()} lines={renderTemplate(tpl, ctx, tplValues)} patientBox={tpl.patientBox} />
    ) : activeTab === 'history' ? (
      <HistoryDocument patient={patient} profile={profile} />
    ) : (
      <ClinicalDocument patient={patient} data={data} mode={activeTab} profile={profile} />
    );

  const label = activeTab === 'otros' ? safeFileName(tpl.title) : safeFileName(tr({ prescription: 'Receta', rx: 'Receta', indications: 'Indicaciones', studies: 'Estudios', summary: 'Resumen', discharge: 'Alta', history: 'Historia clínica' }[activeTab]));
  const fileTitle = `${label}_${safeFileName(patient.fullName)}_${safeFileName(data.date || todayStr())}`;

  const copyWhatsApp = async () => {
    const age = patientAgeLabel(patient);
    let text = `*${profile.name}*\n${profile.specialty}${profile.license ? ` • ${licenseText(profile.license)}` : ''}\n`;
    text += `----------------------\n`;
    text += `*Paciente:* ${patient.fullName}\n*C.I.:* ${patient.id}${age ? ` (${age} años)` : ''}\n*Fecha:* ${data.date || todayStr()}\n\n`;
    const meds = (data.medications || []).filter(m => m.drug);
    if (activeTab === 'prescription' || activeTab === 'rx' || activeTab === 'indications') {
      text += `*${activeTab === 'indications' ? 'INDICACIONES' : 'RECETA (Rp)'}:*\n`;
      if (meds.length) {
        meds.forEach((m, i) => {
          text += `${i + 1}. *${m.drug}* ${m.conc}${medQuantity(m) ? ` (${medQuantity(m)})` : ''}\n   ${posology(m)}\n`;
        });
      } else text += `_Sin medicación indicada._\n`;
      if (data.goals) text += `\n*Indicaciones:*\n${data.goals}\n`;
      if (data.nextVisit) text += `\n*Próximo control:* ${isoToDisplay(data.nextVisit)}\n`;
    } else if (activeTab === 'studies') {
      text += `*ESTUDIOS SOLICITADOS:*\n`;
      const st = (data.studyRequests || []).filter(s => s.content);
      if (st.length) st.forEach(s => (text += `• *${s.type}:* ${s.content}\n`));
      else text += `_Sin estudios solicitados._\n`;
    } else {
      text += `*RESUMEN:*\n*Motivo:* ${data.motive || 'Control'}\n`;
      if (data.diagnoses?.length) text += `*Diagnóstico:* ${data.diagnoses.map(d => `${d.code} - ${d.name}`).join(', ')}\n`;
      if (data.goals) text += `*Indicaciones:* ${data.goals}\n`;
    }
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copie el texto (Ctrl+C):', text.trim());
    }
  };

  return (
    <DocumentModal
      title="Imprimir documentos"
      subtitle={`Paciente: ${patient.fullName} (C.I. ${patient.id})`}
      onClose={onClose}
      tabs={tabs}
      activeTab={activeTab}
      onTab={id => { if (id === 'papeles') { onOpenPapers?.(); return; } setTab(id as PrintTab); }}
      document={doc}
      fileTitle={fileTitle}
      sendTo={{ name: patient.fullName, phone: patient.phone, what: activeTab === 'otros' ? `su ${tpl.title.toLowerCase()}` : { prescription: 'su receta', rx: 'su receta', indications: 'sus indicaciones', studies: 'su orden de estudios', summary: 'el resumen de su consulta', discharge: 'su alta médica', history: 'su historia clínica' }[activeTab] }}
      sidePanel={activeTab === 'otros' ? (
        <DocGeneratorPanel
          specialty={docSpec}
          mine={mineDocs}
          onSpecialty={sp => { setDocSpec(sp); if (sp !== 'mine') window.dispatchEvent(new CustomEvent('careapp:doc-specialty', { detail: sp })); }}
          custom={custom}
          selectedId={tpl.id}
          onSelect={id => { setTplId(id); setEditBody(null); }}
          template={tpl}
          values={tplValues}
          onValue={(id, v) => setTplVals(all => ({ ...all, [tpl.id]: { ...(all[tpl.id] || {}), [id]: v } }))}
          editing={editBody !== null}
          body={editBody ?? rawTpl.body}
          onEdit={on => setEditBody(on ? rawTpl.body : null)}
          onBody={setEditBody}
          onSaveCustom={title => {
            const existing = custom.find(c => c.id === tplId);
            const item: CustomDocTemplate = {
              id: existing ? existing.id : `mia-${Date.now()}`, title, specialty: tpl.specialty,
              body: editBody ?? rawTpl.body, baseId: existing ? existing.baseId : ('fields' in rawTpl ? rawTpl.id : undefined), editedAt: new Date().toISOString(),
            };
            saveTemplates(existing ? custom.map(c => (c.id === existing.id ? item : c)) : [...custom, item]);
            setTplId(item.id); setEditBody(null);
          }}
          onDeleteCustom={id => { saveTemplates(custom.filter(c => c.id !== id)); setTplId('reposo'); setEditBody(null); }}
          ctx={ctx}
        />
      ) : undefined}
      extraActions={
        activeTab !== 'history' && activeTab !== 'otros' ? (
          <button
            onClick={copyWhatsApp}
            className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
            title="Copia el texto de la receta para pegarlo en WhatsApp"
          >
            {copied ? <Check size={15} className="text-emerald-600" /> : <Smartphone size={15} />}
            {copied ? '¡Copiado!' : 'Copiar texto'}
          </button>
        ) : null
      }
    />
  );
};
