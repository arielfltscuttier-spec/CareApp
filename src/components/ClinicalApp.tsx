import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search, UserPlus, Activity, FileText, AlertCircle, Save, ChevronRight, Stethoscope, X, Printer,
  Plus, Trash2, Pill, Sparkles, Phone, AlertTriangle, History, ArrowLeft, Pencil, ShieldAlert, Check, ClipboardList, FlaskConical, Camera, Baby, IdCard, ClipboardCheck, Send, BedDouble, House, HeartPulse, Scissors } from 'lucide-react';
import type {
  Patient, ConsultationRecord, Cie10Entry, Medication, StudyRequest, VitalSigns, StructuredAntecedent, ClinicalDiagnosis,
} from '../types/clinical';
import { calculateAgeFromBirthDate, patientAgeLabel, patientAgeYears } from '../types/clinical';
import { BaselineEditor } from './BaselineEditor';
import { HomeLogPanel, HomeLogReadModal } from './HomeLogPanel';
import type { HomeLogEntry } from '../data/homePlan';
import { PreopEditor, newPreopFor } from './PreopEditor';
import { applyPreopToPatient, vitalsFromConsult } from '../data/preopAuto';
import type { PreopEvaluation } from '../types/hospital';
import { DocumentModal } from './DocumentModal';
import { PreopDocument } from './documents/HospitalDocuments';
import type { Baseline, EncounterData } from '../data/baseline';
import { EncounterDataEditor } from './EncounterDataEditor';
import type { HospitalFocus } from './HospitalModule';
import { newAdmission } from './InpatientEditors';
import { ordersFromMedications } from './OrdersEditor';
import { emptyEntry } from '../types/hospital';
import { PrintMenuModal, PrintTab } from './PrintMenuModal';
import { licenseGate } from '../services/license';
import { PreviousConsultationsDrawer } from './PreviousConsultationsDrawer';
import { ConsultationSummary } from './ConsultationSummary';
import { AiPanel, runClinicalAi } from './AiPanel';
import { DictateButton } from './DictateButton';
import { bumpDictationScope } from '../services/speech';
import { MedicalAiMenu } from './MedicalAis';
import { logAccess } from '../services/accessLog';
import { AttachmentsPanel } from './AttachmentsPanel';
import { AestheticPanel } from './AestheticPanel';
import type { AestheticRecord } from '../types/aesthetic';
import type { LabResult, PatientTargets } from '../data/labs';
import type { FollowUp, Values as FollowValues } from '../data/programs';
import { activePrograms, carryValues, consultFollowup, upsertConsultFollowup } from '../data/programs';
import { MetabolicConsultBlock } from './MetabolicConsultBlock';
import { displayToIso } from '../data/labs';
import { ProgramsPanel } from './ProgramsPanel';
import { LabEvolutionPanel } from './LabEvolutionPanel';
import { LabReadModal } from './LabReadModal';
import { PatientInsights, PendingStudies, pendingStudies } from './PatientInsights';
import { PatientSemaphore } from './PatientSemaphore';
import { IntakeSummary } from './IntakeModals';
import { PATIENT_SOURCES } from '../data/intake';
import type { LabReadSaved } from './LabReadModal';
import { dropAttachments } from './LabReadModal';
import { labSummary, collectLabColumns } from '../data/labs';
import { interactionAlerts, renalAlerts } from '../data/interactions';
import { LAB_FIELDS } from '../data/baseline';
import type { Attachment } from '../types/clinical';
import { ConsultDictation, anonymize } from './ConsultDictation';
import type { DictationResult } from './ConsultDictation';
import type { AiState, AiMed } from './AiPanel';
import type { EngineId } from '../services/aiEngines';
import { buildConsultDossier, EXTERNAL_ASK } from '../utils/aiDossier';
import { AntecedentsEditor } from './HospitalShared';
import { dxKey, recurrences, medicationSummary, mergeAntecedents, applyListEdit, rowFromAnt, adherenceText, dxIsChronic, isStandingAntecedent } from '../utils/episodes';
import { antStatus } from '../data/problemStatus';
import { finalDiagnoses, hasClinicalData, isShortCourse, reconcile } from '../utils/problems';
import { ActiveAdmissionCard, ProblemsPanel } from './ProblemsPanel';
import { AllergyLine, PatientGlance, Timeline } from './PatientGlance';
import { allergyWarnings, allergyState } from '../utils/allergies';
import { timeline } from '../utils/problems';
import { BASE_CIE10, PRESENTATIONS, STUDY_TYPES } from '../data/catalogs';
import { searchCie10, useCie10Full } from '../data/cie10Full';
import { usePyDrugs } from '../data/drugsPy';
import { useDoctor } from '../config/doctor';
import { institutionPlace, preopRef, todayRef, withPreopPlace, type PlaceRef } from '../config/letterhead';
import { tr } from '../i18n';
import { doctorSpecialties, specialtyInfo } from '../config/specialties';
import type { SpecialtyId } from '../config/specialties';
import { addDays, isProvisionalId, isProvisionalName, motherLabel, newbornDue, newbornMissing, newbornPending, provisionalId, provisionalName, todayIso, addMonths, NEWBORN_MONTHS } from '../data/newborn';
import type { NewbornInfo } from '../data/newborn';
import { showsPanel } from '../config/specialties';
import { SurgeriesPanel } from './SurgeriesPanel';
import type { Surgery } from '../types/surgery';
import { SpecialtyFormsPanel, hasSpecForms } from './SpecialtyFormsPanel';
import { ConsultBar, ConsultContext, CopyPreviousModal, Fold, PhrasePicker, Step, StepIndex, goToStep } from './ConsultParts';
import type { StepId, StepInfo } from './ConsultParts';
import { appendText, dropEmptyGuides } from '../data/consultGuides';
import type { PhraseField } from '../data/consultGuides';
import { copyFromPrevious, frequentItems } from '../utils/quickConsult';
import type { CopyItem } from '../utils/quickConsult';
import { sameDrug } from '../utils/drugName';
import { takingNow } from '../utils/problems';
import { PatientPapersModal } from './PatientPapers';
import { HomePackageModal } from './HomePackage';
import { ReferralModal } from './ReferralModal';
import { contextFromChart, vitalsLine } from '../data/referralSummary';
import type { ReferralContext } from '../data/referralSummary';
import type { SpecRecord } from '../data/specialtyForms';
import type { DoctorProfile } from '../config/doctor';
import { MODALITIES, Modality, PERSONAL_PLACE, VisitType, Coverage, newId, coverageFee, dateFromIso, ddmmToIso, listPlaces, moneyNumber, parseGs, placeSettings, todayWorkplace } from '../config/practice';
import { todayStr, genderLabel } from '../utils/format';

type Notify = (msg: string, type?: 'success' | 'error' | 'info') => void;

interface Props {
  patients: Patient[];
  onSavePatients: (patients: Patient[]) => void;
  onRenamePatient?: (fromId: string, toId: string) => void; // la C.I. cambió (p. ej. el RN ya tiene la suya): mover sus turnos
  notify: Notify;
  onOpenHospital?: (f?: HospitalFocus) => void;
  initialPatientId?: string; // abrir directamente la ficha (desde la agenda)
  initialNewPatient?: boolean; // abrir directamente el formulario de paciente nuevo (desde el inicio)
  initialAction?: 'consult' | 'dictate' | 'recipe'; // botones grandes del celular: ir directo a la consulta, al dictado o a la receta
}

// ---------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------
const LEARNED_KEY = 'medigestion_learned_dx';
const norm = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function loadLearned(): Cie10Entry[] {
  try {
    const raw = localStorage.getItem(LEARNED_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter(x => x && x.name) : [];
  } catch {
    return [];
  }
}
function saveLearned(list: Cie10Entry[]) {
  try { localStorage.setItem(LEARNED_KEY, JSON.stringify(list.slice(-300))); } catch { /* sin almacenamiento */ }
}

/** "K29.7 - Gastritis" o "Gastritis" -> diagnóstico */
function parseManualDiagnosis(text: string): ClinicalDiagnosis | null {
  const t = text.trim();
  if (!t) return null;
  const m = /^([A-Za-z]\d{2}(?:\.\d{1,2})?)\s*[-–:]\s*(.+)$/.exec(t);
  if (m) return { code: m[1].toUpperCase(), name: m[2].trim() };
  return { code: '', name: t };
}

const emptyVitals = (): VitalSigns => ({
  bp_systolic: '', bp_diastolic: '', pulse: '', respRate: '', temp: '', height: '', weight: '',
  satO2: '', glycemia: '', abdCircumference: '',
});
const emptyMed = (): Medication => ({ drug: '', conc: '', presentation: 'Comp', qty: '', boxes: '1', dose: '', freq: '', duration: '' });

interface ConsultationDraft {
  id: number | string | null; // null = nueva
  date: string;
  motive: string;
  hpi: string;
  physicalExam: string;
  vitals: VitalSigns;
  diagnoses: ClinicalDiagnosis[];
  medications: Medication[];
  studyRequests: StudyRequest[];
  studyResults: StudyRequest[];
  goals: string;
  nextVisit: string;
  activeAntecedents: StructuredAntecedent[];
  /** La lista como estaba al abrir la consulta: al guardar solo se aplica lo que se cambió acá. */
  antecedentsBase?: StructuredAntecedent[];
  consultationFee: string;
  proceduresFee: string;
  placeId: string;
  visitType: VisitType;
  modality: Modality;
  coverageId: string;
  paidAt?: string;
  baseline?: Baseline; // ficha basal editada en esta consulta (se guarda en el paciente)
  research?: EncounterData;
  /** Control metabólico y de obesidad cargado en esta consulta (pasa a Seguimiento > Síndrome metabólico). */
  metabolic?: FollowValues;
  metabolicTouched?: boolean;
  /** Especialidad en la que se atiende hoy (si el médico tiene más de una). */
  specialty?: SpecialtyId;
}

const SPEC_TODAY = 'careapp_especialidad_hoy';

/** Lo escrito, sin los títulos de guía que quedaron vacíos. */
const cleanDraft = (d: ConsultationDraft): ConsultationDraft => ({ ...d, hpi: dropEmptyGuides(d.hpi), physicalExam: dropEmptyGuides(d.physicalExam), goals: dropEmptyGuides(d.goals) });

/** Consulta o control: control si tuvo una consulta en los últimos 30 días. */
function guessVisitType(patient: Patient): VisitType {
  const last = patient.history?.[0]?.date;
  const iso = last ? ddmmToIso(last) : '';
  if (!iso) return 'consulta';
  const days = (Date.now() - dateFromIso(iso).getTime()) / 86400000;
  return days >= 0 && days <= 30 ? 'control' : 'consulta';
}

/** Precio que corresponde al lugar, la cobertura y el tipo de visita. */
function feeFor(profile: DoctorProfile, placeId: string, coverageId: string, type: VisitType, modality: Modality = 'presencial'): string {
  const ps = placeSettings(profile, placeId);
  if (ps.kind === 'publico') return '';
  const fee = coverageFee(ps.coverages.find(c => c.id === coverageId), type, modality);
  return fee ? moneyNumber(fee) : '';
}

const newDraft = (patient: Patient, profile: DoctorProfile): ConsultationDraft => {
  const placeId = todayWorkplace();
  const ps = placeSettings(profile, placeId);
  const coverageId = ps.coverages[0]?.id || '';
  const visitType = guessVisitType(patient);
  return {
  id: null,
  placeId,
  visitType,
  modality: 'presencial',
  coverageId,
  date: todayStr(),
  motive: '', hpi: '', physicalExam: '',
  vitals: emptyVitals(),
  diagnoses: [],
  medications: [],
  studyRequests: [],
  studyResults: [],
  goals: '',
  nextVisit: '',
  activeAntecedents: JSON.parse(JSON.stringify(patient.structuredAntecedents || [])),
  antecedentsBase: patient.structuredAntecedents || [],
  consultationFee: feeFor(profile, placeId, coverageId, visitType),
  proceduresFee: '',
  };
};

const draftFromRecord = (r: ConsultationRecord): ConsultationDraft => ({
  id: r.id,
  date: r.date,
  motive: r.motive || '', hpi: r.hpi || '', physicalExam: r.physicalExam || '',
  vitals: { ...emptyVitals(), ...(r.vitals || {}) },
  diagnoses: JSON.parse(JSON.stringify(r.diagnoses || [])),
  medications: JSON.parse(JSON.stringify(r.medications || [])),
  studyRequests: JSON.parse(JSON.stringify(r.studyRequests || [])),
  studyResults: JSON.parse(JSON.stringify(r.studyResults || [])),
  research: r.research ? JSON.parse(JSON.stringify(r.research)) : undefined,
  goals: r.goals || '',
  nextVisit: r.nextVisit || '',
  activeAntecedents: JSON.parse(JSON.stringify(r.activeAntecedents || [])),
  antecedentsBase: r.activeAntecedents || [],
  consultationFee: String(r.costs?.consultation ?? r.costTotal ?? ''),
  proceduresFee: String(r.costs?.procedures ?? ''),
  placeId: r.placeId || PERSONAL_PLACE,
  visitType: r.visitType || 'consulta',
  modality: r.modality || 'presencial',
  coverageId: r.coverageId || '',
  paidAt: r.paidAt,
  specialty: r.specialty,
});

const draftHasContent = (d: ConsultationDraft) =>
  !!(d.motive.trim() || d.hpi.trim() || d.physicalExam.trim() || d.diagnoses.length || d.medications.some(m => m.drug.trim()) ||
    Object.values(d.vitals).some(v => String(v || '').trim()));

function vitalAlerts(v: VitalSigns): string[] {
  const out: string[] = [];
  const n = (x?: string) => (x === undefined || x === '' ? NaN : parseFloat(String(x).replace(',', '.')));
  const sys = n(v.bp_systolic), dia = n(v.bp_diastolic), fc = n(v.pulse), t = n(v.temp), sat = n(v.satO2), gl = n(v.glycemia), fr = n(v.respRate);
  if (sys >= 180 || dia >= 110) out.push(`PA ${sys}/${dia}: crisis hipertensiva`);
  else if (sys >= 140 || dia >= 90) out.push(`PA ${sys}/${dia}: elevada`);
  if (sys < 90 || dia < 60) if (!isNaN(sys) && sys > 0 && sys < 90) out.push(`PA sistólica ${sys}: hipotensión`);
  if (fc > 100) out.push(`FC ${fc}: taquicardia`);
  if (fc > 0 && fc < 50) out.push(`FC ${fc}: bradicardia`);
  if (t >= 38) out.push(`Temp ${t} °C: fiebre`);
  if (t > 0 && t < 35) out.push(`Temp ${t} °C: hipotermia`);
  if (sat > 0 && sat < 92) out.push(`SatO₂ ${sat}%: hipoxemia`);
  if (gl >= 200) out.push(`Glucemia ${gl}: hiperglucemia`);
  if (gl > 0 && gl < 70) out.push(`Glucemia ${gl}: hipoglucemia`);
  if (fr > 22) out.push(`FR ${fr}: taquipnea`);
  return out;
}

/** Próxima visita de un toque. */
const NEXT_VISIT: [string, (iso: string) => string][] = [['7 días', d => addDays(d, 7)], ['15 días', d => addDays(d, 15)], ['1 mes', d => addMonths(d, 1)], ['3 meses', d => addMonths(d, 3)], ['6 meses', d => addMonths(d, 6)]];

const inputCls = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white';
const labelCls = 'block text-xs font-bold text-slate-600 mb-1';

// ---------------------------------------------------------------
// Buscador CIE-10
// ---------------------------------------------------------------
const Cie10Search: React.FC<{ onAdd: (d: ClinicalDiagnosis) => void; learned: Cie10Entry[]; onLearn: (d: ClinicalDiagnosis) => void; placeholder?: string }> = ({ onAdd, learned, onLearn, placeholder }) => {
  const [q, setQ] = useState('');
  const all = useMemo(() => [...BASE_CIE10, ...learned], [learned]);
  const full = useCie10Full();
  const results = useMemo(() => searchCie10(q, all, full), [q, all, full]);

  const addManual = () => {
    const d = parseManualDiagnosis(q);
    if (!d) return;
    onAdd(d);
    onLearn(d);
    setQ('');
  };

  return (
    <div className="relative">
      <div className="flex gap-2">
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (results[0]) { onAdd(results[0]); setQ(''); } else addManual(); } }}
          placeholder={placeholder || "Buscar diagnóstico o código CIE-10… (Enter agrega)"}
          className={inputCls}
        />
        <button type="button" onClick={addManual} disabled={!q.trim()} className="px-3 rounded-lg bg-slate-800 text-white text-xs font-bold disabled:opacity-40 whitespace-nowrap">
          Agregar texto libre
        </button>
      </div>
      <p className="text-[11px] text-slate-500 mt-1">Texto libre: escriba "K29.7 - Gastritis" o solo el nombre. Quedará guardado para próximas veces.</p>
      {results.length > 0 && (
        <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-auto">
          {results.map(r => (
            <button type="button" key={r.code + r.name} onClick={() => { onAdd(r); setQ(''); }} className="w-full text-left px-3 py-2 text-sm hover:bg-teal-50 border-b border-slate-100 last:border-0">
              <span className="font-mono font-bold text-teal-700 mr-2">{r.code}</span>{r.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------
// Aviso del recién nacido (RN) cargado sin C.I. propia
// ---------------------------------------------------------------
const NewbornBanner: React.FC<{ p: Patient; onEdit: () => void; onPostpone: () => void }> = ({ p, onEdit, onPostpone }) => {
  const nb = p.newborn!;
  if (!newbornPending(p)) {
    return motherLabel(nb) ? <div className="mt-4 text-xs text-slate-500 flex items-center gap-1.5"><Baby size={14} /> {motherLabel(nb)}</div> : null;
  }
  if (nb.kind === 'sin') {
    return (
      <div data-testid="sd-aviso" className="mt-4 rounded-xl px-3 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-300 text-amber-950">
        <div className="flex items-start gap-2 min-w-0">
          <IdCard size={18} className="shrink-0 mt-0.5" />
          <div><b>Sin documento.</b> {motherLabel(nb) && <span>{`${motherLabel(nb)}.`} </span>}<span>Pida la C.I. en la próxima consulta y cárguela aquí.</span></div>
        </div>
        <button onClick={onEdit} data-testid="sd-actualizar" className="px-3 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1 bg-amber-600 hover:bg-amber-700"><Pencil size={13} /> Cargar documento</button>
      </div>
    );
  }
  const due = newbornDue(p);
  const when = (nb.remindAt || addMonths(nb.since, NEWBORN_MONTHS)).split('-').reverse().join('/');
  return (
    <div data-testid="rn-aviso" className={`mt-4 rounded-xl px-3 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2 ${due ? 'bg-amber-50 border border-amber-300 text-amber-950' : 'bg-pink-50 border border-pink-200 text-pink-950'}`}>
      <div className="flex items-start gap-2 min-w-0">
        <Baby size={18} className="shrink-0 mt-0.5" />
        <div>
          <b>{due ? newbornMissing(p) : 'Recién nacido con datos provisorios.'}</b>{' '}
          <span>{`${motherLabel(nb)}.`}</span>{' '}
          {due ? <span>{`Ya pasaron ${NEWBORN_MONTHS} meses: actualice los datos.`}</span> : <span>{`Le avisaremos el ${when} para cargar nombre y C.I.`}</span>}
        </div>
      </div>
      <div className="flex gap-2">
        {due && <button onClick={onPostpone} className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-bold text-amber-900">Recordar en 1 mes</button>}
        <button onClick={onEdit} data-testid="rn-actualizar" className={`px-3 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1 ${due ? 'bg-amber-600 hover:bg-amber-700' : 'bg-pink-600 hover:bg-pink-700'}`}><Pencil size={13} /> Actualizar datos</button>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------
// Formulario de paciente (nuevo / editar)
// ---------------------------------------------------------------
const PatientFormModal: React.FC<{
  initial: Patient | null;
  existingIds: string[];
  onClose: () => void;
  onSubmit: (p: Patient, originalId: string | null) => void;
}> = ({ initial, existingIds, onClose, onSubmit }) => {
  const doctor = useDoctor();
  const specs = doctorSpecialties(doctor);
  const rnAllowed = specs.includes('pediatria') || specs.includes('gineco') || initial?.newborn?.kind !== 'sin' && !!initial?.newborn;
  const [f, setF] = useState(() => ({
    id: initial && isProvisionalId(initial.id) ? '' : initial?.id || '',
    doc: (initial?.newborn && !initial.newborn.doneAt ? initial.newborn.kind || 'rn' : '') as '' | 'rn' | 'sin',
    motherName: initial?.newborn?.motherName || '',
    motherId: initial?.newborn?.motherId || '',
    fullName: initial?.fullName || '',
    gender: (initial?.gender || 'M') as 'M' | 'F' | 'O',
    birthDate: initial?.birthDate || '',
    age: initial?.age !== undefined ? String(initial.age) : '',
    phone: initial?.phone || '',
    origin: initial?.origin || '',
    allergies: initial?.allergies || '',
    antecedents: initial?.antecedents || '',
    source: initial?.source || '',
  }));
  const [err, setErr] = useState('');
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }));
  const pickDoc = (d: 'rn' | 'sin') => setF(p => ({ ...p, doc: p.doc === d ? '' : d, ...(d === 'rn' && p.doc !== 'rn' && !initial && !p.age ? { age: '0' } : {}) }));
  const rn = f.doc === 'rn', sin = f.doc === 'sin';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    let id = f.id.trim();
    let fullName = f.fullName.trim();
    let newborn: NewbornInfo | undefined = initial?.newborn;
    const today = todayIso();
    if (f.doc) {
      if (rn && !f.motherName.trim()) return setErr('Ingrese el nombre de la madre.');
      if (sin && !fullName && !f.motherName.trim()) return setErr('Ingrese el nombre del paciente o el de la madre o tutor.');
      const prefix = rn ? 'RN' : 'SD';
      if (!id) id = initial && isProvisionalId(initial.id) && initial.id.toUpperCase().startsWith(prefix) ? initial.id : provisionalId(f.motherId.trim(), existingIds.filter(x => x !== initial?.id), prefix);
      if (!fullName) fullName = rn ? provisionalName(f.motherName) : `Paciente de ${f.motherName.trim()}`;
      const done = !isProvisionalId(id) && (sin || !isProvisionalName(fullName));
      newborn = {
        kind: rn ? undefined : 'sin',
        motherName: f.motherName.trim(),
        motherId: f.motherId.trim() || undefined,
        since: initial?.newborn?.since || today,
        remindAt: initial?.newborn?.remindAt,
        doneAt: done ? today : undefined,
      };
    } else if (newborn && !newborn.doneAt) {
      newborn = { ...newborn, doneAt: today };
    }
    if (!id) return setErr('Ingrese la C.I. del paciente.');
    if (!f.doc && isProvisionalId(id)) return setErr('Ingrese la C.I. propia del paciente, o deje marcado «Recién nacido» o «No tiene / no porta».');
    if (!fullName) return setErr('Ingrese el nombre completo.');
    if (id !== initial?.id && existingIds.includes(id)) return setErr('Ya existe un paciente con esa C.I.');
    const age = f.birthDate ? calculateAgeFromBirthDate(f.birthDate) : f.age.trim();
    const base: Patient = initial || { id, fullName: '', gender: 'M', age: '', phone: '', origin: '', allergies: '', antecedents: '', structuredAntecedents: [], history: [] };
    onSubmit({
      ...base,
      id,
      fullName,
      gender: f.gender,
      birthDate: f.birthDate || undefined,
      age,
      phone: f.phone.trim(),
      origin: f.origin.trim(),
      allergies: f.allergies.trim(),
      antecedents: f.antecedents.trim(),
      source: f.source || undefined,
      newborn,
      createdAt: base.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }, initial ? initial.id : null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <form onSubmit={submit} className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-auto">
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="font-bold text-slate-900">{initial ? 'Editar paciente' : 'Nuevo paciente'}</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:text-slate-900"><X size={20} /></button>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 flex flex-wrap gap-2" data-testid="sin-documento">
            {rnAllowed && (
              <button type="button" onClick={() => pickDoc('rn')} data-testid="rn-toggle" aria-pressed={rn}
                className={`px-4 py-2.5 rounded-xl border-2 text-sm font-bold flex items-center gap-2 ${rn ? 'bg-pink-50 border-pink-400 text-pink-900' : 'bg-white border-slate-200 text-slate-700 hover:border-pink-300'}`}>
                <Baby size={18} /> Recién nacido (RN) {rn && <Check size={16} />}
              </button>
            )}
            <button type="button" onClick={() => pickDoc('sin')} data-testid="sd-toggle" aria-pressed={sin}
              className={`px-4 py-2.5 rounded-xl border-2 text-sm font-bold flex items-center gap-2 ${sin ? 'bg-amber-50 border-amber-400 text-amber-900' : 'bg-white border-slate-200 text-slate-700 hover:border-amber-300'}`}>
              <IdCard size={18} /> No tiene / no porta documento {sin && <Check size={16} />}
            </button>
          </div>
          {f.doc && (
            <div className={`sm:col-span-2 border rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 ${rn ? 'bg-pink-50/60 border-pink-200' : 'bg-amber-50/60 border-amber-200'}`} data-testid="rn-datos">
              <div><label className={labelCls}>{rn ? 'Nombre de la madre *' : 'Nombre de la madre o tutor'}</label><input className={inputCls} value={f.motherName} onChange={e => set('motherName', e.target.value)} autoFocus placeholder="Ej.: María Benítez" /></div>
              <div><label className={labelCls}>{rn ? 'C.I. de la madre' : 'C.I. de la madre o tutor'}</label><input className={inputCls} value={f.motherId} onChange={e => set('motherId', e.target.value)} inputMode="numeric" /></div>
              <p className={`sm:col-span-2 text-xs ${rn ? 'text-pink-900' : 'text-amber-900'}`}>
                {rn
                  ? `Si el bebé todavía no tiene nombre o C.I., deje esos datos en blanco: se guarda como «${provisionalName(f.motherName.trim() || '…')}». A los ${NEWBORN_MONTHS} meses Vitafolio le avisa para cargar el nombre y la C.I. del bebé.`
                  : <>La ficha se guarda con el nombre y, si los carga, los datos de la madre o tutor. Hasta que traiga su documento, la ficha le recuerda que falta la C.I.</>}
              </p>
            </div>
          )}
          <div><label className={labelCls}>{rn ? 'C.I. del bebé (si ya tiene)' : sin ? 'C.I. (cuando la traiga)' : 'C.I. *'}</label><input className={inputCls} value={f.id} onChange={e => set('id', e.target.value)} autoFocus={!f.doc} placeholder={f.doc ? (initial && isProvisionalId(initial.id) ? `Provisoria: ${initial.id}` : 'Aún no tiene') : ''} /></div>
          <div><label className={labelCls}>{rn ? 'Nombre del bebé (si ya tiene)' : sin ? 'Nombre completo' : 'Nombre completo *'}</label><input className={inputCls} value={f.fullName} onChange={e => set('fullName', e.target.value)} placeholder={rn ? provisionalName(f.motherName || '…') : ''} /></div>
          <div>
            <label className={labelCls}>Sexo</label>
            <select className={inputCls} value={f.gender} onChange={e => set('gender', e.target.value)}>
              <option value="M">Masculino</option><option value="F">Femenino</option><option value="O">Otro</option>
            </select>
          </div>
          <div><label className={labelCls}>Fecha de nacimiento</label><input type="date" className={inputCls} value={f.birthDate} onChange={e => set('birthDate', e.target.value)} /></div>
          <div>
            <label className={labelCls}>Edad {f.birthDate ? '(se calcula sola)' : '(si no sabe la fecha)'}</label>
            <input className={inputCls} value={f.birthDate ? String(calculateAgeFromBirthDate(f.birthDate)) : f.age} disabled={!!f.birthDate} onChange={e => set('age', e.target.value)} />
          </div>
          <div><label className={labelCls}>Teléfono</label><input className={inputCls} value={f.phone} onChange={e => set('phone', e.target.value)} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Procedencia / dirección</label><input className={inputCls} value={f.origin} onChange={e => set('origin', e.target.value)} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Alergias (separe con comas)</label><input className={inputCls} value={f.allergies} onChange={e => set('allergies', e.target.value)} placeholder="Ej.: Penicilina, Dipirona" /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Antecedentes (texto libre)</label><textarea rows={3} className={inputCls} value={f.antecedents} onChange={e => set('antecedents', e.target.value)} /></div>
          <div className="sm:col-span-2">
            <span className={labelCls}>¿Cómo nos conoció?</span>
            <div className="flex flex-wrap gap-1.5" data-testid="origen-paciente">
              {PATIENT_SOURCES.map(s => <button key={s} type="button" onClick={() => set('source', f.source === s ? '' : s)} className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${f.source === s ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>{s}</button>)}
            </div>
          </div>
        </div>
        {err && <p className="px-4 text-sm text-red-600 font-semibold">{err}</p>}
        <div className="p-4 flex justify-end gap-2 border-t">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border text-sm font-bold text-slate-600">Cancelar</button>
          <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold flex items-center gap-1"><Save size={16} /> Guardar</button>
        </div>
      </form>
    </div>
  );
};

// ---------------------------------------------------------------
// Componente principal
// ---------------------------------------------------------------

type PatientTabId = 'resumen' | 'consultas' | 'laboratorio' | 'seguimiento' | 'especialidad' | 'fotos' | 'estetica';

/** "María Elena Benítez" -> "MB". */
const patientInitials = (n: string) => {
  const p = String(n || '').trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};

export const ClinicalApp: React.FC<Props> = ({ patients, onSavePatients, notify, onOpenHospital, initialPatientId, initialNewPatient, initialAction, onRenamePatient }) => {
  const profile = useDoctor();
  /** Pestañas de la ficha: solo las que sirven para la especialidad del médico (o que ya tienen datos). */
  const patientTabs = (pt: Patient) => {
    const alive = <T extends { deleted?: boolean }>(l?: T[]) => (l || []).filter(x => !x.deleted).length;
    const out: Array<{ id: PatientTabId; label: string; Icon: typeof History; count?: number }> = [
      { id: 'resumen', label: 'Resumen', Icon: ClipboardList },
      { id: 'consultas', label: 'Consultas', Icon: History, count: pt.history.length },
    ];
    if (showsPanel(profile, 'labs') || collectLabColumns(pt).length > 0) out.push({ id: 'laboratorio', label: 'Laboratorio', Icon: FlaskConical, count: (pt.labResults || []).length });
    if (showsPanel(profile, 'programs') || (pt.followups || []).length > 0 || alive(pt.homeLog) > 0) out.push({ id: 'seguimiento', label: 'Seguimiento', Icon: Activity });
    if (showsPanel(profile, 'spec') || alive(pt.specForms) > 0) out.push({ id: 'especialidad', label: 'Especialidad', Icon: Stethoscope, count: alive(pt.specForms) });
    out.push({ id: 'fotos', label: 'Fotos y estudios', Icon: Camera, count: alive(pt.attachments) });
    if (showsPanel(profile, 'aesthetic') || alive(pt.aesthetic) > 0 || alive(pt.packages) > 0) out.push({ id: 'estetica', label: 'Estética', Icon: Sparkles, count: alive(pt.aesthetic) });
    return out;
  };
  const [showPapers, setShowPapers] = useState(false);
  const [showPackage, setShowPackage] = useState(false);
  const [referral, setReferral] = useState<{ patient: Patient; context: ReferralContext; place: PlaceRef } | null>(null);
  // Evaluación pre-quirúrgica dentro de la consulta (y desde la ficha)
  const [preop, setPreop] = useState<{ value: PreopEvaluation; isNew: boolean } | null>(null);
  const [preopPrint, setPreopPrint] = useState<number | string | null>(null);
  const [view, setView] = useState<'home' | 'patient' | 'consult'>(initialPatientId ? 'patient' : 'home');
  const [patientTab, setPatientTab] = useState<PatientTabId>('resumen');
  const [selectedId, setSelectedId] = useState<string | null>(initialPatientId || null);
  /** Botón abierto en el Resumen de la ficha (uno a la vez; al entrar a otra ficha arranca cerrado). */
  const [summaryOpen, setSummaryOpen] = useState<string | null>(null);
  useEffect(() => { setSummaryOpen(null); }, [selectedId]);
  useEffect(() => () => bumpDictationScope(), [selectedId, view]);
  useEffect(() => { if (summaryOpen) document.getElementById('resumen-detalle')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [summaryOpen]);
  const [search, setSearch] = useState('');
  const [formModal, setFormModal] = useState<{ open: boolean; patient: Patient | null }>({ open: !!initialNewPatient && !licenseGate(patients.length, true), patient: null });
  const [draft, setDraft] = useState<ConsultationDraft | null>(null);
  /** «Leer laboratorio de una foto o PDF»: desde la ficha (Laboratorio, Fotos) o desde la consulta. */
  const [labRead, setLabRead] = useState<{ attachments?: Attachment[]; attachDate?: string; toConsult?: boolean } | null>(null);
  const [homeRead, setHomeRead] = useState(false);
  const [printState, setPrintState] = useState<{ open: boolean; consultation: Partial<ConsultationRecord> | null; tab: PrintTab; template?: string }>({ open: false, consultation: null, tab: 'prescription' });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ai, setAi] = useState<AiState>({ loading: false, analysis: null });
  const [learned, setLearned] = useState<Cie10Entry[]>(() => loadLearned());
  const pyDrugs = usePyDrugs();
  // Consulta por pasos: cuál se está viendo, cuáles plegó el médico y la ventana de «Copiar de la anterior».
  const [step, setStep] = useState<StepId>('contexto');
  const [folded, setFolded] = useState<Partial<Record<StepId, boolean>>>({});
  const [copying, setCopying] = useState<CopyItem[] | null>(null);
  const openStep = (id: StepId) => { setFolded(f => ({ ...f, [id]: false })); setStep(id); goToStep(id); };
  const specs = doctorSpecialties(profile);
  const [specToday, setSpecToday] = useState(() => { try { return localStorage.getItem(SPEC_TODAY) || ''; } catch { return ''; } });
  // Si cambió sus especialidades en Configuración, la que ya no está deja de contar.
  const specialty = [draft?.specialty, specToday as SpecialtyId].find(x => x && specs.includes(x)) || specs[0];
  useEffect(() => {
    if (view !== 'consult') return;
    setStep('contexto'); setFolded({}); setCopying(null);
    let frame = 0;
    const look = () => {
      frame = 0;
      const all = [...document.querySelectorAll<HTMLElement>('[data-step]')];
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const on = end ? all.at(-1) : all.filter(x => x.getBoundingClientRect().top <= 220).at(-1) || all[0];
      if (on) setStep(on.dataset.step as StepId);
    };
    const h = () => { if (!frame) frame = requestAnimationFrame(look); };
    window.addEventListener('scroll', h, { passive: true });
    return () => { window.removeEventListener('scroll', h); cancelAnimationFrame(frame); };
  }, [view]);
  const [dirty, setDirty] = useState(false);
  const draftTimer = useRef<number | undefined>(undefined);

  const patient = useMemo(() => patients.find(p => p.id === selectedId) || null, [patients, selectedId]);
  useEffect(() => {
    if (patient && view !== 'home') logAccess('Abrió la ficha', { patientId: patient.id, patient: patient.fullName });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, view]);

  // si el paciente seleccionado desapareció, volver al inicio
  useEffect(() => {
    if (selectedId && !patient && view !== 'home') { setView('home'); setDraft(null); }
  }, [selectedId, patient, view]);

  // aviso al cerrar con consulta sin guardar
  useEffect(() => {
    if (!(view === 'consult' && dirty)) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [view, dirty]);

  // autoguardado de borrador de consulta (navegador)
  useEffect(() => {
    if (view !== 'consult' || !draft || !patient || !dirty || draft.id !== null) return;
    window.clearTimeout(draftTimer.current);
    draftTimer.current = window.setTimeout(() => {
      try { localStorage.setItem(`medigestion_draft_${patient.id}`, JSON.stringify(draft)); } catch { /* ignorar */ }
    }, 800);
    return () => window.clearTimeout(draftTimer.current);
  }, [draft, view, patient, dirty]);

  const clearStoredDraft = (id: string) => { try { localStorage.removeItem(`medigestion_draft_${id}`); } catch { /* ignorar */ } };

  const filtered = useMemo(() => {
    const s = norm(search.trim());
    const list = [...patients].sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
    if (!s) return list;
    return list.filter(p => norm(p.fullName).includes(s) || p.id.toLowerCase().includes(s) || norm(p.phone || '').includes(s) || (p.newborn ? norm(p.newborn.motherName).includes(s) || (p.newborn.motherId || '').toLowerCase().includes(s) : false));
  }, [patients, search]);

  const learn = (d: ClinicalDiagnosis) => {
    if (!d.name) return;
    const exists = [...BASE_CIE10, ...learned].some(e => norm(e.name) === norm(d.name) && e.code === d.code);
    if (exists) return;
    const next = [...learned, { code: d.code, name: d.name }];
    setLearned(next);
    saveLearned(next);
  };

  // ---------- Pacientes ----------
  const submitPatient = (p0: Patient, originalId: string | null) => {
    const p = { ...p0, infoEditedAt: new Date().toISOString() };
    if (originalId === null) {
      logAccess('Creó paciente', { patientId: p.id, patient: p.fullName });
      onSavePatients([...patients, p]);
      notify('Paciente registrado.', 'success');
      setSelectedId(p.id);
      setView('patient');
    } else {
      let updated = p;
      if (originalId !== p.id && p.occupationalHistory) {
        updated = { ...p, occupationalHistory: p.occupationalHistory.map(ev => ({ ...ev, patientId: p.id } as any)) };
      }
      onSavePatients(patients.map(x => (x.id === originalId ? updated : x)));
      if (originalId !== p.id) onRenamePatient?.(originalId, p.id);
      logAccess('Editó datos del paciente', { patientId: p.id, patient: p.fullName });
      setSelectedId(p.id);
      notify('Datos del paciente actualizados.', 'success');
    }
    setFormModal({ open: false, patient: null });
  };

  /** "Recordar en 1 mes": pospone el aviso del RN. */
  const postponeNewborn = (p: Patient) => {
    if (!p.newborn) return;
    const remindAt = addDays(todayIso(), 30);
    onSavePatients(patients.map(x => (x.id === p.id ? { ...x, newborn: { ...p.newborn!, remindAt }, updatedAt: new Date().toISOString() } : x)));
    notify(`Le volvemos a avisar el ${remindAt.split('-').reverse().join('/')}.`, 'info');
  };

  const deletePatient = (p: Patient) => {
    const n = p.history.length;
    const occ = p.occupationalHistory?.length || 0;
    if (!window.confirm(`¿Eliminar a ${p.fullName} definitivamente?\n\nSe borrarán ${n} consulta(s) y ${occ} evaluación(es) laboral(es). Esta acción no se puede deshacer (descargue una copia de seguridad antes si tiene dudas).`)) return;
    onSavePatients(patients.filter(x => x.id !== p.id));
    logAccess('Eliminó paciente', { patientId: p.id, patient: p.fullName });
    clearStoredDraft(p.id);
    setSelectedId(null);
    setView('home');
    notify('Paciente eliminado.', 'info');
  };

  // ---------- Consulta ----------
  const startConsult = (existing?: ConsultationRecord) => {
    if (!existing) { const why = licenseGate(patients.length); if (why) { notify(why, 'error'); return; } }
    if (!patient) return;
    setAi({ loading: false, analysis: null });
    const obesOn = activePrograms(patient).some(a => a.def.key === 'obes');
    if (existing) {
      const fu = consultFollowup(patient, 'obes', existing.id);
      setDraft({ ...draftFromRecord(existing), ...(fu ? { metabolic: { ...fu.values } } : obesOn ? { metabolic: carryValues(patient, 'obes') } : {}) });
      setDirty(false);
    } else {
      let restored: ConsultationDraft | null = null;
      try {
        const raw = localStorage.getItem(`medigestion_draft_${patient.id}`);
        if (raw) restored = JSON.parse(raw);
      } catch { /* ignorar */ }
      if (restored && draftHasContent(restored) && window.confirm('Hay una consulta sin terminar de este paciente (borrador automático). ¿Desea recuperarla?\n\nAceptar = recuperar · Cancelar = empezar de cero')) {
        setDraft({ ...newDraft(patient, profile), ...restored, id: null, 
          activeAntecedents: restored.antecedentsBase
            ? applyListEdit(patient.structuredAntecedents || [], restored.antecedentsBase, restored.activeAntecedents || [])
            : mergeAntecedents(restored.activeAntecedents || [], patient.structuredAntecedents || []),
          antecedentsBase: patient.structuredAntecedents || [] });
        setDirty(true);
      } else {
        clearStoredDraft(patient.id);
        setDraft({ ...newDraft(patient, profile), ...(obesOn ? { metabolic: carryValues(patient, 'obes') } : {}) });
        setDirty(false);
      }
    }
    setView('consult');
  };

  // Celular: "Dictar" abre la consulta nueva con el dictado; "Receta" repite la receta de la última consulta.
  const didAction = useRef(false);
  useEffect(() => {
    if (didAction.current || !initialAction || !patient) return;
    didAction.current = true;
    const last = patient.history[0];
    if (initialAction === 'recipe' && last) { setPrintState({ open: true, consultation: last, tab: 'prescription' }); return; }
    startConsult();
    if (initialAction === 'dictate') setTimeout(() => document.querySelector('[data-dictation]')?.scrollIntoView({ block: 'start' }), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAction, patient]);

  const patchDraft = (patch: Partial<ConsultationDraft>) => {
    setDraft(d => (d ? { ...d, ...patch } : d));
    setDirty(true);
  };
  const setVital = (k: keyof VitalSigns, v: string) => patchDraft({ vitals: { ...(draft as ConsultationDraft).vitals, [k]: v } });

  const updateMed = (i: number, patch: Partial<Medication>) =>
    patchDraft({ medications: (draft as ConsultationDraft).medications.map((m, idx) => (idx === i ? { ...m, ...patch } : m)) });
  const updateStudy = (i: number, patch: Partial<StudyRequest>) =>
    patchDraft({ studyRequests: (draft as ConsultationDraft).studyRequests.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) });
  const updateAnt = (i: number, patch: Partial<StructuredAntecedent>) =>
    patchDraft({ activeAntecedents: (draft as ConsultationDraft).activeAntecedents.map((a, idx) => (idx === i ? { ...a, ...patch } : a)) });

  const addAntecedent = (d: ClinicalDiagnosis) => {
    if (!draft) return;
    if (draft.activeAntecedents.some(a => dxKey({ code: a.code, name: a.name }) === dxKey(d))) return notify('Ese antecedente ya está en la lista.', 'info');
    patchDraft({ activeAntecedents: [...draft.activeAntecedents, { code: d.code, name: d.name, time: '', treatment: false, medication: '', dxDate: '' }] });
  };

  const addDiagnosis = (d: ClinicalDiagnosis) => {
    if (!draft) return;
    if (draft.diagnoses.some(x => x.code === d.code && norm(x.name) === norm(d.name))) return notify('Ese diagnóstico ya está en la lista.', 'info');
    patchDraft({ diagnoses: [...draft.diagnoses, d] });
  };

  const handleCopyPreviousMedications = (meds: Medication[]) => {
    if (!draft) return;
    const copy: Medication[] = JSON.parse(JSON.stringify(meds));
    patchDraft({ medications: [...draft.medications, ...copy] });
    notify(`${copy.length} medicamento(s) copiados. Revise dosis y duración.`, 'success');
  };

  const applyCopy = (picked: CopyItem[]) => {
    if (!draft) return;
    const next = { ...draft, vitals: { ...draft.vitals }, diagnoses: [...draft.diagnoses], medications: draft.medications.filter(m => m.drug.trim()) };
    for (const x of picked) {
      if (x.kind === 'dx') next.diagnoses.push(x.value);
      else if (x.kind === 'med') next.medications.push(x.value);
      else if (x.kind === 'height') next.vitals.height = x.value;
      else next.goals = appendText(next.goals, x.value);
    }
    patchDraft(next);
    setCopying(null);
    notify('Copiado a esta consulta. Revise dosis y duración.', 'success');
  };

  const buildRecord = (raw: ConsultationDraft): ConsultationRecord => {
    const d = cleanDraft(raw);
    const ps = placeSettings(profile, d.placeId);
    const isPublic = ps.kind === 'publico';
    const cov = isPublic ? undefined : ps.coverages.find(c => c.id === d.coverageId);
    const cons = isPublic ? 0 : parseGs(String(d.consultationFee));
    const proc = isPublic ? 0 : parseGs(String(d.proceduresFee));
    return {
      id: d.id ?? Date.now(),
      date: d.date,
      motive: d.motive.trim(),
      hpi: d.hpi.trim(),
      physicalExam: d.physicalExam.trim(),
      vitals: d.vitals,
      diagnoses: d.diagnoses,
      medications: d.medications.filter(m => m.drug.trim()),
      studyRequests: d.studyRequests.filter(s => s.content.trim()),
      studyResults: (d.studyResults || []).filter(s => s.content.trim()),
      costTotal: cons + proc,
      costs: { consultation: cons, procedures: proc },
      goals: d.goals.trim(),
      research: d.research,
      activeAntecedents: d.activeAntecedents,
      nextVisit: d.nextVisit || undefined,
      editedAt: d.id !== null ? new Date().toISOString() : undefined,
      placeId: d.placeId || PERSONAL_PLACE,
      visitType: d.visitType,
      modality: d.modality || 'presencial',
      coverageId: cov?.id,
      coverageName: cov?.name,
      paysLater: cov ? cov.paysLater : undefined,
      paidAt: cov?.paysLater ? d.paidAt : undefined,
      specialty: d.specialty ?? (d.id === null ? specialty : undefined),
    };
  };

  const previewRecord = (): Partial<ConsultationRecord> | null => (draft ? buildRecord(draft) : null);

  const saveConsult = (mutate?: (p: Patient, rec: ConsultationRecord) => Patient): ConsultationRecord | null => {
    if (!patient || !draft) return null;
    if (!draft.motive.trim() && !draft.diagnoses.length) {
      notify('Ingrese al menos el motivo de consulta o un diagnóstico.', 'error');
      openStep('motivo');
      return null;
    }
    const rec = buildRecord(draft);
    logAccess(draft.id !== null ? 'Editó consulta' : 'Guardó consulta', { patientId: patient.id, patient: patient.fullName, detail: rec.date });
    const history = draft.id !== null
      ? patient.history.map(h => (h.id === draft.id ? rec : h))
      : [rec, ...patient.history];
    // Los diagnósticos nuevos pasan solos a antecedentes activos, con la fecha del diagnóstico y el tratamiento de la receta.
    // Cada medicamento va al diagnóstico que el médico marcó. Si no marcó ninguno y hay un solo diagnóstico nuevo, va a ese.
    const meds = rec.medications.filter(m => m.drug.trim());
    const anyLinked = meds.some(m => (m.forDx || []).length);
    const onlyNew = draft.diagnoses.length === 1 ? dxKey(draft.diagnoses[0]) : null;
    // Un curso corto (antibiótico de 7 días) no reemplaza la medicación habitual; una consulta vieja que se corrige tampoco.
    const newest = !history.some(h => h.id !== rec.id && displayToIso(h.date) > displayToIso(rec.date));
    const medsFor = (key: string) => (newest ? medicationSummary(meds.filter(m => !isShortCourse(m) && ((m.forDx || []).includes(key) || (!anyLinked && onlyNew === key)))) : '');
    const edited = draft.activeAntecedents.filter(a => a.name.trim()).map(a => {
      const t = medsFor(dxKey({ code: a.code, name: a.name }));
      return t ? { ...a, treatment: true, medication: t } : a;
    });
    // Los diagnósticos crónicos de hoy los suma `reconcile` (utils/problems), igual que los de las demás hojas; lo agudo queda en la consulta.
    let updated: Patient = {
      ...patient,
      history,
      structuredAntecedents: applyListEdit(patient.structuredAntecedents || [], draft.antecedentsBase || patient.structuredAntecedents || [], edited),
      ...(draft.baseline ? { baseline: draft.baseline } : {}),
      updatedAt: new Date().toISOString(),
    };
    // Control metabólico de esta consulta: queda como control con la fecha de la consulta
    if (draft.metabolic && (draft.metabolicTouched || consultFollowup(patient, 'obes', rec.id) || (draft.vitals.weight || '').trim())) {
      updated = { ...updated, followups: upsertConsultFollowup(updated.followups || [], 'obes', rec.id, displayToIso(rec.date), draft.metabolic) };
    }
    updated = reconcile(updated);
    if (mutate) updated = reconcile(mutate(updated, rec));
    onSavePatients(patients.map(p => (p.id === patient.id ? updated : p)));
    draft.diagnoses.forEach(learn);
    clearStoredDraft(patient.id);
    setDraft({ ...draft, id: rec.id, specialty: rec.specialty, activeAntecedents: updated.structuredAntecedents, antecedentsBase: updated.structuredAntecedents });
    setDirty(false);
    notify('Consulta guardada.', 'success');
    return rec;
  };

  /** El paciente como se ve en esta consulta (con lo escrito y todavía sin guardar: signos, laboratorio, antecedentes, receta). */
  const patientNow = (): Patient | undefined => {
    if (!patient) return undefined;
    if (!draft) return patient;
    const rec = buildRecord(draft);
    return { ...patient, structuredAntecedents: draft.activeAntecedents, history: [rec, ...patient.history.filter(h => h.id !== draft.id)] };
  };

  const openPreop = () => {
    const pn = patientNow();
    if (!pn) return;
    const src = draft ? {
      from: 'consulta' as const, date: draft.date, consultId: draft.id,
      vitals: vitalsFromConsult(draft.vitals), examText: dropEmptyGuides(draft.physicalExam),
      studies: (draft.studyResults || []).filter(x => x.content.trim()).map(x => ({ type: x.type, content: x.content })),
      meds: draft.medications.map(m => m.drug).filter(Boolean),
      diagnosis: draft.diagnoses.filter(d => d.name).map(d => (d.code ? `${d.code} - ${d.name}` : d.name)).join('; '),
    } : { from: 'ficha' as const, diagnosis: (patient?.admissions || []).find(a => a.status === 'active')?.diagnoses.join('; '), vitals: vitalsFromConsult(patient?.history[0]?.vitals), examText: patient?.history[0]?.physicalExam };
    setPreop({ value: { ...newPreopFor(pn, src), placeId: draft ? draft.placeId : todayWorkplace() }, isNew: true });
  };

  /** Interconsulta: la base es la anamnesis de la consulta abierta (o la última consulta si se pide desde la ficha). */
  const openReferral = () => {
    const pn = patientNow();
    if (!pn) return;
    if (!draft) { setReferral({ patient: pn, context: contextFromChart(pn), place: todayRef() }); return; }
    setReferral({
      patient: pn,
      context: {
        from: 'consulta', date: draft.date, motive: draft.motive.trim(), hpi: dropEmptyGuides(draft.hpi).trim(), exam: dropEmptyGuides(draft.physicalExam).trim(),
        vitals: vitalsLine(draft.vitals),
        todayDx: draft.diagnoses.filter(d => d.name),
        studies: (draft.studyResults || []).filter(x => x.content.trim()),
        dossier: buildConsultDossier(pn, cleanDraft(draft)),
      },
      place: { placeId: draft.placeId },
    });
  };

  const savePreop = (e: PreopEvaluation, isNew: boolean, ants: StructuredAntecedent[], opened: StructuredAntecedent[]): void => {
    if (!patient) return;
    const updated = applyPreopToPatient(patient, e, isNew, applyListEdit(patient.structuredAntecedents || [], draft?.antecedentsBase || opened, ants));
    onSavePatients(patients.map(p => (p.id === patient.id ? updated : p)));
    // La consulta abierta sigue con la lista de antecedentes actualizada (para no perder lo de la hoja al guardar la consulta).
    if (draft) setDraft({ ...draft, activeAntecedents: updated.structuredAntecedents, antecedentsBase: updated.structuredAntecedents });
    logAccess('Guardó evaluación pre-quirúrgica', { patientId: patient.id, patient: patient.fullName, detail: e.date });
    setPreop(null);
    notify('Evaluación pre-quirúrgica guardada. Los datos pasaron a la ficha del paciente.', 'success');
  };

  const preopModals = patient && (
    <>
      {referral && <ReferralModal patient={referral.patient} context={referral.context} place={referral.place} notify={notify} onClose={() => setReferral(null)} />}
      {preop && (
        <PreopEditor
          patient={patientNow() || patient} initial={preop.value} isNew={preop.isNew} onClose={() => setPreop(null)}
          onSave={(e, ants, opened) => savePreop(e, preop.isNew, ants, opened)}
          onPrint={(e, ants, opened) => { savePreop(e, preop.isNew, ants, opened); setPreopPrint(e.id); }}
        />
      )}
      {preopPrint != null && (() => {
        const e = (patient.preopEvaluations || []).find(x => x.id === preopPrint);
        return e ? <DocumentModal title="Evaluación pre-quirúrgica" subtitle={patient.fullName} onClose={() => setPreopPrint(null)} document={<PreopDocument patient={patient} data={e} profile={profile} />} place={preopRef(patient, e)} onRememberPlace={placeId => onSavePatients(patients.map(p => (p.id === patient.id ? withPreopPlace(p, e.id, placeId) : p)))} fileTitle={`Evaluacion_prequirurgica_${patient.fullName.replace(/[^\w]+/g, '_')}`} sendTo={{ name: patient.fullName, phone: patient.phone, what: 'su evaluación pre-quirúrgica' }} /> : null;
      })()}
    </>
  );

  const saveAndOpen = (tab: PrintTab, template?: string) => {
    const rec = saveConsult();
    if (rec) setPrintState({ open: true, consultation: rec, tab, template });
  };
  const saveAndPrint = () => saveAndOpen('prescription');

  /** Alta desde la consulta: guarda y abre la hoja de alta con indicaciones, medicación y estudios. */
  const dischargeFromConsult = () => {
    const rec = saveConsult();
    if (rec) setPrintState({ open: true, consultation: rec, tab: 'discharge' });
  };

  /** Internación desde la consulta: guarda la consulta y crea el ingreso precargado (día 1). */
  const admitFromConsult = () => {
    if (!patient || !draft) return;
    const existing = (patient.admissions || []).find(a => a.status === 'active');
    if (existing) {
      if (!window.confirm('Este paciente ya está internado. ¿Guardar la consulta y abrir su internación actual?')) return;
      if (!saveConsult()) return;
      onOpenHospital?.({ tab: 'internados', patientId: patient.id, admissionId: existing.id });
      return;
    }
    let admId: number | string = '';
    const rec = saveConsult((p, r) => {
      // Solo se completa el sanatorio si la consulta fue en esa institución; no se supone el de la internación anterior.
      const adm = newAdmission(institutionPlace(profile, r.placeId));
      admId = adm.id;
      const dx = r.diagnoses.filter(d => d.name).map(d => (d.code ? `${d.code} - ${d.name}` : d.name));
      const rows = p.structuredAntecedents.filter(isStandingAntecedent).map(x => rowFromAnt(x, Math.random()));
      const v = r.vitals;
      adm.reason = r.motive;
      adm.diagnoses = dx;
      adm.entry = {
        ...emptyEntry(), motive: r.motive, hpi: r.hpi, pathHistory: rows, pathOther: p.antecedents, exam: r.physicalExam, diagnoses: dx, plan: r.goals,
        vitals: { pa: v.bp_systolic || v.bp_diastolic ? `${v.bp_systolic || ''}/${v.bp_diastolic || ''}` : '', pulse: v.pulse || '', fr: v.respRate || '', temp: v.temp || '', so2: v.satO2 || '', hgt: v.glycemia || '', weight: v.weight || '' },
        pendingStudies: r.studyRequests.filter(x => x.content.trim()).map(x => `${x.type}: ${x.content}`).join('\n'),
        labs: (r.studyResults || []).filter(x => x.content.trim()).map(x => `${x.type}: ${x.content}`).join('\n'),
      };
      adm.entryOrders = ordersFromMedications(r.medications);
      return { ...p, admissions: [adm, ...(p.admissions || [])] };
    });
    if (rec && onOpenHospital) onOpenHospital({ tab: 'internados', patientId: patient.id, admissionId: admId, openEntry: true });
  };

  const leaveConsult = () => {
    if (dirty && draft && draftHasContent(draft) && !window.confirm('Tiene cambios sin guardar en esta consulta. ¿Salir de todos modos?\n(El borrador queda guardado automáticamente en este navegador.)')) return;
    setDraft(null);
    setDirty(false);
    setView('patient');
  };

  const deleteConsultation = (rec: ConsultationRecord) => {
    if (!patient) return;
    if (!window.confirm(`¿Eliminar la consulta del ${rec.date}? No se puede deshacer.`)) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, history: p.history.filter(h => h.id !== rec.id) } : p)));
    notify('Consulta eliminada.', 'info');
  };

  // ---------- IA ----------
  const consultAi = async (engine?: EngineId) => {
    if (!draft || !patient) return;
    if (!draft.motive.trim() && !draft.hpi.trim()) return notify('Escriba el motivo de consulta o la enfermedad actual primero.', 'error');
    setAi({ loading: true, analysis: null });
    const dossier = anonymize(buildConsultDossier(patient, cleanDraft(draft)), patient);
    setAi(await runClinicalAi('consult', { gender: genderLabel(patient.gender), age: patientAgeLabel(patient) }, dossier, engine));
  };
  /** Caso sin nombre ni C.I., listo para pegar en otra herramienta de IA. */
  const externalCase = (): string | null => {
    if (!draft || !patient) return null;
    if (!draft.motive.trim() && !draft.hpi.trim()) {
      notify('Escriba el motivo de consulta o la enfermedad actual primero.', 'error');
      return null;
    }
    const age = patientAgeLabel(patient);
    const head = `Paciente ${genderLabel(patient.gender).toLowerCase()}${age ? `, ${age} años` : ''}. Consulta médica (Paraguay).\n`;
    const body = anonymize(buildConsultDossier(patient, cleanDraft(draft)), patient);
    return (head + body).slice(0, 9000) + EXTERNAL_ASK;
  };
  /** Los adjuntos se guardan enseguida en la ficha (no esperan a "Guardar" la consulta). */
  const saveAttachments = (list: Attachment[]) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, attachments: list, updatedAt: new Date().toISOString() } : p)));
  };
  /** Laboratorio leído de una foto: va al laboratorio del paciente y el informe a sus fotos; en la consulta, además, a «Resultados de estudios». */
  const saveLabReading = (r: LabReadSaved, toConsult?: boolean) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? {
      ...p, labResults: [...(p.labResults || []), r.result], attachments: [...dropAttachments(p.attachments, r.removedIds), ...r.attachments], updatedAt: new Date().toISOString(),
    } : p)));
    if (toConsult && draft) {
      const labs = { ...(draft.research?.labs || {}) } as Record<string, string>;
      for (const [k] of LAB_FIELDS) if (r.result.values[k] && !String(labs[k] || '').trim()) labs[k] = r.result.values[k];
      patchDraft({
        studyResults: [...(draft.studyResults || []), { id: Date.now(), type: STUDY_TYPES[0], content: labSummary(r.result) }],
        research: { ...(draft.research || {}), labs, labDate: draft.research?.labDate || r.result.date },
      });
    }
  };
  /** Lo que el paciente anotó en su casa (leído de la foto de su hoja o cargado a mano). */
  const saveHomeLog = (list: HomeLogEntry[]) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, homeLog: list, updatedAt: new Date().toISOString() } : p)));
  };
  const saveLabResults = (list: LabResult[]) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, labResults: list, updatedAt: new Date().toISOString() } : p)));
  };
  const saveSpecForms = (list: SpecRecord[]) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, specForms: list, updatedAt: new Date().toISOString() } : p)));
  };
  const saveFollowups = (list: FollowUp[]) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, followups: list, updatedAt: new Date().toISOString() } : p)));
  };
  const savePrograms = (v: { on?: string[]; off?: string[] }) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, programs: v, updatedAt: new Date().toISOString() } : p)));
  };
  const saveTargets = (t: PatientTargets) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, targets: t, updatedAt: new Date().toISOString() } : p)));
  };
  const saveSurgeries = (list: Surgery[]) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, surgeries: list, updatedAt: new Date().toISOString() } : p)));
  };
  const savePackages = (list: import('../types/packages').SessionPackage[]) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, packages: list, updatedAt: new Date().toISOString() } : p)));
  };
  const saveAesthetic = (list: AestheticRecord[]) => {
    if (!patient) return;
    onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, aesthetic: list, updatedAt: new Date().toISOString() } : p)));
  };
  const dictBtn = (k: 'motive' | 'hpi' | 'physicalExam' | 'goals', label: string) =>
    draft ? <DictateButton value={draft[k]} onChange={v => patchDraft({ [k]: v } as Partial<ConsultationDraft>)} label={label} onError={m => notify(m, 'error')} /> : null;
  const phraseBtn = (k: PhraseField) =>
    draft && patient ? <PhrasePicker field={k} specialty={specialty} current={draft[k]} clean={t => anonymize(dropEmptyGuides(t), patient)} onAdd={t => patchDraft({ [k]: appendText(draft[k], t) } as Partial<ConsultationDraft>)} /> : null;
  /** Pasa a la consulta lo que la IA ordenó del dictado: completa lo vacío y agrega al final de lo ya escrito. */
  const applyDictation = (r: DictationResult) => {
    if (!draft) return;
    const para = (prev: string, add: string) => (add ? (prev.trim() ? prev.replace(/\s+$/, '') + '\n' + add : add) : prev);
    const vitals = { ...draft.vitals } as Record<string, string | undefined>;
    for (const [k, v] of Object.entries(r.vitals)) if (v && !String(vitals[k] || '').trim()) vitals[k] = v;
    const dx = [...draft.diagnoses];
    for (const d of r.diagnoses) if (!dx.some(x => (d.code && x.code === d.code) || norm(x.name) === norm(d.name))) dx.push(d);
    const studies = [...draft.studyRequests];
    r.studies.forEach((st, i) => studies.push({ id: Date.now() + i + studies.length, type: STUDY_TYPES.includes(st.type) ? st.type : 'Otros', content: st.content }));
    const meds = draft.medications.filter(m => m.drug.trim()).map(m => ({ ...m }));
    for (const m of r.medications) meds.push({ drug: m.drug, conc: m.conc, presentation: PRESENTATIONS.includes(m.presentation) ? m.presentation : 'Otro', qty: m.qty, boxes: m.boxes || '1', dose: m.dose, freq: m.freq, duration: m.duration });
    const research = { ...(draft.research || {}) };
    if (r.symptomDays && !research.symptomDays) research.symptomDays = r.symptomDays;
    if (r.eva && !research.eva) research.eva = r.eva;
    if (r.glasgow && !research.glasgow) research.glasgow = r.glasgow;
    patchDraft({
      motive: draft.motive.trim() ? (r.motive && !norm(draft.motive).includes(norm(r.motive)) ? `${draft.motive}; ${r.motive}` : draft.motive) : r.motive,
      hpi: para(draft.hpi, r.hpi),
      physicalExam: para(draft.physicalExam, r.physicalExam),
      goals: para(draft.goals, r.goals),
      vitals: vitals as unknown as VitalSigns,
      diagnoses: dx,
      studyRequests: studies,
      medications: meds.length ? meds : draft.medications,
      research,
    });
  };
  const aiAddStudy = (type: string, content: string) => {
    if (!draft) return;
    patchDraft({ studyRequests: [...draft.studyRequests, { id: Date.now() + draft.studyRequests.length, type: STUDY_TYPES.includes(type) ? type : 'Otros', content }] });
    notify('Estudio agregado a la solicitud.', 'info');
  };
  const aiAddMed = (m: AiMed) => {
    if (!draft) return;
    const row: Medication = { drug: m.drug, conc: m.conc, presentation: PRESENTATIONS.includes(m.presentation) ? m.presentation : 'Otro', qty: m.qty, dose: [m.dose, m.route && `vía ${m.route}`].filter(Boolean).join(' '), freq: m.freq, duration: m.duration };
    const empty = draft.medications.findIndex(x => !x.drug.trim());
    const list = draft.medications.map(x => ({ ...x }));
    if (empty >= 0) list[empty] = row; else list.push(row);
    patchDraft({ medications: list });
    notify('Medicamento agregado a la receta. Revise dosis y disponibilidad.', 'info');
  };

  const alerts = useMemo(() => (draft ? vitalAlerts(draft.vitals) : []), [draft?.vitals]);
  const dxOptions = (() => {
    const seen = new Set<string>();
    const out: { key: string; label: string }[] = [];
    for (const d of draft ? [...draft.diagnoses, ...draft.activeAntecedents.filter(a => a.name.trim() && isStandingAntecedent(a))] : []) {
      const key = dxKey({ code: d.code, name: d.name });
      if (seen.has(key)) continue;
      seen.add(key);
      const nm = tr(d.name);
      out.push({ key, label: nm.length > 38 ? nm.slice(0, 36) + '…' : nm });
    }
    return out;
  })();
  const conflicts = useMemo(() => (draft && patient ? allergyWarnings(patient.allergies, draft.medications) : []), [draft?.medications, patient?.allergies]);
  /** Interacciones (receta nueva entre sí y con lo de la última consulta) y ajuste por riñón (última filtración del laboratorio). */
  const drugAlerts = useMemo(() => {
    if (!draft || !patient) return [];
    const names = draft.medications.map(m => [m.drug, m.conc].filter(Boolean).join(' ')).filter(n => n.trim());
    if (!names.length) return [];
    const prev = (patient.history || []).filter(h => h.id !== draft.id)[0];
    // Con lo de la última consulta y con todo lo que toma hoy (medicación habitual y alta de internación).
    const taking = takingNow({ ...patient, history: (patient.history || []).filter(h => h.id !== draft.id) }).meds;
    const current = [...new Set([...(prev?.medications || []), ...taking].map(m => m.drug))].filter(c => !draft.medications.some(m => m.drug.trim() && sameDrug(m.drug, c)));
    const cols = collectLabColumns(patient);
    let egfr: number | null = null;
    for (let i = cols.length - 1; i >= 0; i--) if (cols[i].values.egfr !== undefined) { egfr = cols[i].values.egfr; break; }
    return [...interactionAlerts(draft.medications.map(m => m.drug), current), ...renalAlerts(draft.medications.map(m => m.drug), egfr)];
  }, [draft?.medications, patient]);
  /** Mis frecuentes: diagnósticos y remedios que el médico más usa (de todas sus consultas). */
  const frequent = useMemo(() => frequentItems(patients, specialty), [patients, specialty]);
  const bmi = useMemo(() => {
    if (!draft) return '';
    const h = parseFloat(draft.vitals.height) / 100, w = parseFloat(draft.vitals.weight);
    return h > 0 && w > 0 ? (w / (h * h)).toFixed(1) : '';
  }, [draft?.vitals.height, draft?.vitals.weight]);

  // ===============================================================
  // RENDER
  // ===============================================================
  const printModal = (
    <PrintMenuModal
      isOpen={printState.open}
      onClose={() => setPrintState(s => ({ ...s, open: false }))}
      patient={patient}
      consultation={printState.consultation}
      initialTab={printState.tab}
      initialTemplate={printState.template}
      onOpenPapers={() => { setPrintState(s => ({ ...s, open: false })); setShowPapers(true); }}
      onAttach={a => { if (patient) { saveAttachments([...(patient.attachments || []), a]); notify('Documento guardado en Fotos y estudios.', 'success'); } }}
    />
  );
  const labReadModal = labRead && patient && (
    <LabReadModal patient={patient} notify={notify} attachments={labRead.attachments} attachDate={labRead.attachDate}
      onClose={() => setLabRead(null)} onSave={r => saveLabReading(r, labRead.toConsult)} />
  );
  const homeReadModal = homeRead && patient && (
    <HomeLogReadModal patient={patient} consult={view === 'consult' ? draft : null} notify={notify}
      onClose={() => setHomeRead(false)} onSave={entries => saveHomeLog([...(patient.homeLog || []), ...entries])} />
  );

  const patientForm = formModal.open && (
    <PatientFormModal
      initial={formModal.patient}
      existingIds={patients.map(p => p.id)}
      onClose={() => setFormModal({ open: false, patient: null })}
      onSubmit={submitPatient}
    />
  );

  // ---------- HOME ----------
  if (view === 'home') {
    return (
      <div className="max-w-5xl mx-auto p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-5">
          <div>
            <h1 className="text-3xl font-extrabold text-night-900">Pacientes</h1>
            <p className="text-sm text-slate-500 mt-1">{patients.length} paciente(s) registrados</p>
          </div>
          <button onClick={() => { const why = licenseGate(patients.length, true); if (why) { notify(why, 'error'); return; } setFormModal({ open: true, patient: null }); }} className="bg-teal-600 hover:bg-teal-800 text-white px-5 py-3 rounded-full text-sm font-bold flex items-center gap-2 self-start shadow-md shadow-teal-600/25">
            <UserPlus size={18} /> Nuevo paciente
          </button>
          <button onClick={() => window.dispatchEvent(new CustomEvent('careapp:intake', { detail: {} }))} className="h-12 px-5 rounded-full ring-1 ring-slate-200 bg-white hover:bg-slate-50 text-sm font-bold text-slate-700 flex items-center gap-2 sm:order-none" title="El paciente llena sus datos en su celular o en la tablet" data-testid="previa-nueva">
            <ClipboardList size={18} /> Ficha previa
          </button>
        </div>
        <div className="relative mb-4">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nombre, C.I. o teléfono…" className={inputCls + ' pl-10'} />
        </div>
        {filtered.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-300 text-slate-500">
            <UserPlus size={40} className="mx-auto mb-3 opacity-40" />
            <p className="font-bold text-slate-700">{patients.length === 0 ? 'Todavía no hay pacientes' : 'Sin resultados'}</p>
            <p className="text-sm">{patients.length === 0 ? 'Pulse "Nuevo paciente" para registrar el primero.' : 'Pruebe con otro nombre o C.I.'}</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70 divide-y divide-slate-100 overflow-hidden">
            {filtered.map(p => (
              <button key={p.id} onClick={() => { setSelectedId(p.id); setPatientTab('resumen'); setView('patient'); }} className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-teal-50/60 transition">
                <span className="h-10 w-10 shrink-0 rounded-full bg-teal-50 text-teal-800 text-xs font-bold flex items-center justify-center">{patientInitials(p.fullName)}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">{p.fullName}{newbornPending(p) && (p.newborn!.kind === 'sin'
                    ? <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-amber-100 text-amber-900">Sin documento</span>
                    : <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${newbornDue(p) ? 'bg-amber-100 text-amber-900' : 'bg-pink-100 text-pink-800'}`}>{newbornDue(p) ? 'RN · actualizar datos' : 'RN'}</span>)}</div>
                  <div className="text-xs text-slate-500">
                    {p.newborn && newbornPending(p) && motherLabel(p.newborn) ? `${motherLabel(p.newborn)} · ` : ''}{p.newborn?.kind === 'sin' && newbornPending(p) ? 'Sin documento' : <>C.I. {p.id}</>}{patientAgeLabel(p) ? ` · ${patientAgeLabel(p)} años` : ''} · {genderLabel(p.gender)}{p.phone ? ` · ${p.phone}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  {allergyState(p.allergies) === 'si' && <span className="text-red-600 font-bold flex items-center gap-1"><AlertTriangle size={13} /> Alergias</span>}
                  <span>{p.history.length} consulta(s)</span>
                  <ChevronRight size={16} />
                </div>
              </button>
            ))}
          </div>
        )}
        {patientForm}
      </div>
    );
  }

  if (!patient) return null;

  // ---------- PERFIL DEL PACIENTE ----------
  if (view === 'patient') {
    const tabs = patientTabs(patient);
    const tab = tabs.some(t => t.id === patientTab) ? patientTab : 'resumen';
    const last = patient.history[0];
    const card = 'bg-white rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,35,71,0.06)] ring-1 ring-slate-200/70';
    return (
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
        <button onClick={() => { setView('home'); setSelectedId(null); }} className="text-sm font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1"><ArrowLeft size={16} /> Pacientes</button>

        <div className={card}>
          {/* En la PC, si el nombre y los botones no entran en una fila, los botones bajan. */}
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-4">
            <div className="flex items-center gap-3.5 min-w-0 lg:min-w-[360px] flex-1">
              <span className="h-14 w-14 shrink-0 rounded-2xl bg-teal-50 text-teal-800 font-display font-extrabold text-lg flex items-center justify-center">{patientInitials(patient.fullName)}</span>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-[28px] leading-tight font-extrabold text-night-900 truncate">{patient.fullName}</h1>
                <p className="text-sm text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                  <span>{newbornPending(patient) && patient.newborn?.kind === 'sin' ? 'Sin documento' : <>C.I. {patient.id}</>}</span>
                  {patientAgeLabel(patient) && <span>{patientAgeLabel(patient)} años</span>}
                  <span>{genderLabel(patient.gender)}</span>
                  {patient.phone && <span className="flex items-center gap-1"><Phone size={13} /> {patient.phone}</span>}
                  {patient.bloodGroup && <span className="font-semibold text-red-800" data-testid="grupo-sanguineo">Grupo {patient.bloodGroup}</span>}
                  {patient.source && <span>Llegó por: {patient.source}</span>}
                </p>
              </div>
            </div>
            {/* En el celular va en una sola fila que se desliza, para que lo fuera de rango se vea sin bajar. */}
            <div className="-mx-4 px-4 py-1 sm:mx-0 sm:px-0 flex sm:flex-wrap items-center gap-2 overflow-x-auto sm:overflow-visible no-scrollbar [&>*]:shrink-0">
              <button onClick={() => startConsult()} className="bg-teal-600 hover:bg-teal-800 text-white px-5 py-3 rounded-full text-sm font-bold flex items-center gap-2 shadow-md shadow-teal-600/25"><Plus size={18} /> Nueva consulta</button>
              <button onClick={() => setShowPackage(true)} className="h-11 px-4 rounded-full ring-1 ring-teal-300 bg-teal-50 hover:bg-teal-100 text-sm font-bold text-teal-900 flex items-center gap-1.5" title="Resumen, remedios con horario, metas y controles en casa en un solo PDF" aria-label="Preparar paquete para el paciente" data-testid="paquete-ficha"><House size={16} /> <span className="sm:hidden">Paquete</span><span className="hidden sm:inline">Preparar paquete para el paciente</span></button>
              <button onClick={() => { startConsult(); setTimeout(() => document.getElementById('consulta-receta')?.scrollIntoView({ block: 'start' }), 150); }} className="h-11 px-4 rounded-full ring-1 ring-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 flex items-center gap-1.5" title="Abre una consulta nueva directo en la receta" data-testid="atajo-receta"><Pill size={16} /> Receta</button>
              <button onClick={() => setLabRead({})} className="h-11 px-4 rounded-full ring-1 ring-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 flex items-center gap-1.5" title="Cargar un laboratorio con foto" data-testid="atajo-laboratorio"><FlaskConical size={16} /> Cargar laboratorio</button>
              <button onClick={() => setShowPapers(true)} className="h-11 px-4 rounded-full ring-1 ring-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 flex items-center gap-1.5" title="Mi plan de salud, metas y remedios, evolución"><FileText size={16} /> Papeles</button>
              <button onClick={openReferral} className="h-11 px-4 rounded-full ring-1 ring-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 flex items-center gap-1.5" title="Pedido de interconsulta a otra especialidad, con resumen del caso" data-testid="interconsulta-ficha"><Send size={16} /> Interconsulta</button>
              <button onClick={() => window.dispatchEvent(new CustomEvent('careapp:intake', { detail: { name: patient.fullName, phone: patient.phone, patientId: patient.id } }))} className="h-11 px-4 rounded-full ring-1 ring-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 flex items-center gap-1.5" title="Mandar la ficha previa al paciente o llenarla en este equipo" data-testid="previa-paciente"><ClipboardList size={17} /> Ficha previa</button>
              <button onClick={() => setPrintState({ open: true, consultation: null, tab: 'history' })} className="h-11 w-11 rounded-full ring-1 ring-slate-200 hover:bg-slate-50 text-slate-600 flex items-center justify-center" title="Imprimir historia clínica" aria-label="Imprimir historia clínica"><Printer size={17} /></button>
              <button onClick={() => setFormModal({ open: true, patient })} className="h-11 w-11 rounded-full ring-1 ring-slate-200 hover:bg-slate-50 text-slate-600 flex items-center justify-center" title="Editar datos" aria-label="Editar datos"><Pencil size={17} /></button>
              <button onClick={() => deletePatient(patient)} className="h-11 w-11 rounded-full ring-1 ring-red-100 hover:bg-red-50 text-red-500 flex items-center justify-center" title="Eliminar paciente" aria-label="Eliminar paciente"><Trash2 size={17} /></button>
            </div>
          </div>
          {patient.newborn && <NewbornBanner p={patient} onEdit={() => setFormModal({ open: true, patient })} onPostpone={() => postponeNewborn(patient)} />}
          <AllergyLine patient={patient} onEdit={() => setFormModal({ open: true, patient })}
            onNone={() => onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, allergies: tr('Niega alergias'), updatedAt: new Date().toISOString() } : p)))} />


          <div className="mt-4 -mx-4 sm:-mx-5 px-4 sm:px-5 border-b border-slate-100 flex gap-1 overflow-x-auto no-scrollbar" role="tablist">
            {tabs.map(t => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setPatientTab(t.id)}
                className={`shrink-0 px-3.5 py-2.5 text-sm font-semibold border-b-2 -mb-px transition flex items-center gap-1.5 ${tab === t.id ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-900'}`}>
                <t.Icon size={16} /> {t.label}{t.count ? <span className={`text-[11px] rounded-full px-1.5 ${tab === t.id ? 'bg-teal-50' : 'bg-slate-100'}`}>{t.count}</span> : null}
              </button>
            ))}
          </div>

          {tab === 'resumen' && (() => {
            const intake = [...(patient.intakes || [])].filter(x => !(x as { deleted?: boolean }).deleted).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))[0];
            const pending = pendingStudies(patient);
            const story = timeline(patient).length;
            const hasLabs = collectLabColumns(patient).length > 0;
            const isLab = (t: string) => /laborat/i.test(t || '');
            const results = patient.history.flatMap(h => (h.studyResults || []).filter(x => x.content).map(x => ({ date: h.date, x })));
            const admitted = (patient.admissions || []).some(a => a.status === 'active');
            const hospitalCount = (patient.admissions || []).length + (patient.urgencies || []).length + (patient.preopEvaluations || []).length;
            const standing = patient.structuredAntecedents.filter(isStandingAntecedent).length;
            const toConfirm = patient.structuredAntecedents.filter(a => antStatus(a) === 'pendiente').length;
            const surgeries = (patient.surgeries || []).filter(x => !x.deleted).length;
            // Todo lo escrito queda detrás de un botón: a la vista solo está lo fuera de rango.
            const sections: { id: string; label: string; Icon: typeof History; count?: number; alert?: boolean; show: boolean; go?: () => void }[] = [
              { id: 'consulta', label: 'Última consulta', Icon: Stethoscope, show: !!last },
              { id: 'laboratorio', label: 'Laboratorio', Icon: FlaskConical, show: tabs.some(t => t.id === 'laboratorio'), go: () => setPatientTab('laboratorio') },
              { id: 'antecedentes', label: 'Antecedentes', Icon: HeartPulse, count: toConfirm || standing, alert: toConfirm > 0, show: true },
              { id: 'historia', label: 'Historia por fecha', Icon: History, count: story, show: story > 0 },
              { id: 'pendientes', label: 'Pendientes', Icon: ClipboardCheck, count: pending.length, alert: true, show: pending.length > 0 },
              { id: 'internacion', label: admitted ? 'Internado' : 'Internación', Icon: BedDouble, count: hospitalCount, alert: admitted, show: hospitalCount > 0 || !!onOpenHospital },
              { id: 'estudios', label: 'Estudios', Icon: FileText, count: results.length, show: results.length > 0 },
              { id: 'cirugias', label: 'Cirugías', Icon: Scissors, count: surgeries, show: true },
              { id: 'previa', label: 'Ficha previa', Icon: ClipboardList, show: !!intake },
              { id: 'ia', label: 'Resumen IA', Icon: Sparkles, show: hasClinicalData(patient) },
            ];
            const open = sections.find(x => x.show && !x.go && x.id === summaryOpen)?.id;
            return (
            <div className="pt-4 space-y-4">
              <ActiveAdmissionCard patient={patient} onOpen={onOpenHospital ? id => onOpenHospital({ tab: 'internados', patientId: patient.id, admissionId: id }) : undefined} />
              <PatientGlance patient={patient} onMeds={() => setSummaryOpen('antecedentes')} />
              <PatientSemaphore patient={patient} specs={doctorSpecialties(profile)} country={profile.country === 'BR' ? 'BR' : profile.country === 'PY' ? 'PY' : undefined}
                onGo={id => setPatientTab((tabs.find(t => t.id === id)?.id ?? 'consultas') as PatientTabId)} onConsult={() => startConsult()} />
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-2" data-testid="resumen-botones">
                {sections.filter(x => x.show).map(x => (
                  <button key={x.id} type="button" aria-expanded={x.go ? undefined : open === x.id} data-testid={`resumen-${x.id}`}
                    onClick={x.go || (() => setSummaryOpen(open === x.id ? null : x.id))}
                    className={`relative min-h-[76px] rounded-2xl px-1.5 py-2.5 flex flex-col items-center justify-center gap-1.5 text-center text-[12px] leading-tight font-semibold ring-1 transition active:scale-[0.98] ${open === x.id ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'}`}>
                    <x.Icon size={21} className={open === x.id ? '' : 'text-teal-600'} />
                    {x.label}
                    {x.count ? <span className={`absolute top-1.5 right-1.5 min-w-5 h-5 px-1 rounded-full text-[11px] font-bold grid place-items-center ${x.alert ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>{x.count}</span> : null}
                  </button>
                ))}
              </div>

              {open && (
              <div key={open} className="scroll-mb-28 rounded-2xl ring-1 ring-slate-200 p-3.5 sm:p-4" data-testid="resumen-detalle" id="resumen-detalle">
                {open === 'consulta' && last && (<>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="bg-night-900 text-white font-mono text-xs font-bold px-2.5 py-1 rounded-full">{last.date}</span>
                    <div className="flex gap-2">
                      <button onClick={() => setPrintState({ open: true, consultation: last, tab: 'prescription' })} className="h-9 px-3 rounded-full ring-1 ring-slate-200 text-xs font-semibold flex items-center gap-1 hover:bg-slate-50"><Printer size={14} /> Receta</button>
                      <button onClick={() => startConsult(last)} className="h-9 px-3 rounded-full ring-1 ring-slate-200 text-xs font-semibold flex items-center gap-1 hover:bg-slate-50"><Pencil size={14} /> Editar</button>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-slate-100 pt-3"><ConsultationSummary record={last} labsInTable={collectLabColumns(patient).length > 0} /></div>
                </>)}
                {open === 'antecedentes' && (patient.antecedents || patient.structuredAntecedents.length > 0 || hasClinicalData(patient) ? (
                  <ProblemsPanel patient={patient}
                    onChange={list => onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, structuredAntecedents: list, updatedAt: new Date().toISOString() } : p)))} />
                ) : (
                  <p className="text-sm text-slate-500">Sin antecedentes cargados. <button onClick={() => setFormModal({ open: true, patient })} className="font-semibold text-teal-700">Completar</button></p>
                ))}
                {open === 'historia' && <Timeline patient={patient} onOpen={r => {
                  if (r.kind === 'internacion') { const a = (patient.admissions || []).find(x => String(x.id) === r.id); return a && onOpenHospital && (() => onOpenHospital({ tab: 'internados', patientId: patient.id, admissionId: a.id })); }
                  const to = ({ consulta: 'consultas', laboratorio: 'laboratorio', documento: 'fotos', estetica: 'estetica' } as Record<string, PatientTabId>)[r.kind];
                  if (to && tabs.some(t => t.id === to)) return () => setPatientTab(to);
                  return r.kind === 'cirugia' ? () => setSummaryOpen('cirugias') : undefined;
                }} />}
                {open === 'pendientes' && <PendingStudies patient={patient}
                  onMarkDone={key => onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, pendingDone: [...(p.pendingDone || []), key], updatedAt: new Date().toISOString() } : p)))} />}
                {open === 'internacion' && (
                  <div className="text-xs text-indigo-950 space-y-2">
                    {(patient.admissions || []).map(a => (
                      <div key={String(a.id)} className="flex flex-wrap items-center gap-2">
                        <span>🛏 {a.sanatorium || 'Internación'} — ingreso {a.date}{a.status === 'active' ? ' (INTERNADO)' : a.discharge ? ` — alta ${a.discharge.date}` : ''}: {finalDiagnoses(a).join('; ') || 'sin diagnóstico'}</span>
                        {onOpenHospital && <button onClick={() => onOpenHospital({ tab: 'internados', patientId: patient.id, admissionId: a.id })} className="font-bold text-indigo-700 underline">abrir</button>}
                      </div>
                    ))}
                    {(patient.urgencies || []).map(u => (
                      <div key={String(u.id)}>🚑 Urgencia {u.date}: {u.diagnosis || u.motive || 'sin diagnóstico'}</div>
                    ))}
                    {(patient.preopEvaluations || []).map(e => (
                      <div key={String(e.id)} className="flex flex-wrap items-center gap-2">
                        <span>📋 Pre-quirúrgico {e.date}: {e.procedure || 'procedimiento sin especificar'}{e.asa ? ` · ASA ${e.asa}` : ''}{e.rcri ? ` · Lee ${e.rcri}` : ''}{e.surgicalRisk ? ` · riesgo ${e.surgicalRisk}` : ''}</span>
                        <button onClick={() => setPreopPrint(e.id)} className="font-bold text-indigo-700 underline">imprimir</button>
                        <button onClick={() => setPreop({ value: e, isNew: false })} className="font-bold text-indigo-700 underline">editar</button>
                      </div>
                    ))}
                    {onOpenHospital && <button onClick={() => onOpenHospital({ tab: 'internados' })} className="h-10 px-4 rounded-full text-sm font-bold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-50">Ir a Internación</button>}
                  </div>
                )}
                {open === 'estudios' && (
                  <ul className="text-sm text-slate-700 divide-y divide-slate-100">
                    {results.map(({ date, x }, i) => (
                      <li key={i} className="py-1.5"><b>{date}</b> — {x.type}: {x.content.length > 160 ? <details className="inline"><summary className="inline cursor-pointer">{x.content.slice(0, 160)}…</summary> {x.content.slice(160)}</details> : x.content}
                        {isLab(x.type) && hasLabs && <button type="button" onClick={() => setPatientTab('laboratorio')} className="ml-2 font-semibold text-teal-700">Ver gráficos</button>}</li>))}
                  </ul>
                )}
                {open === 'cirugias' && <SurgeriesPanel patient={patient} allPatients={patients} onSave={saveSurgeries} notify={notify} />}
                {open === 'previa' && intake && (<>
                  <p className="text-xs font-semibold text-slate-500 mb-2">{new Date(intake.receivedAt).toLocaleDateString()}</p>
                  <IntakeSummary a={intake} />
                </>)}
                {open === 'ia' && <PatientInsights patient={patient} notify={notify} />}
              </div>
              )}
            </div>
            );
          })()}
        </div>

        {tab === 'laboratorio' && <LabEvolutionPanel patient={patient} onSave={saveLabResults} onSaveTargets={saveTargets} notify={notify} onReadPhoto={() => setLabRead({})} />}
        {tab === 'seguimiento' && <HomeLogPanel patient={patient} onSave={saveHomeLog} onRead={() => setHomeRead(true)} />}
        {tab === 'seguimiento' && <ProgramsPanel patient={patient} onSave={saveFollowups} onSavePrograms={savePrograms} notify={notify} />}
        {tab === 'especialidad' && <SpecialtyFormsPanel patient={patient} onSave={saveSpecForms} notify={notify} />}
        {tab === 'fotos' && <AttachmentsPanel patient={patient} onChange={saveAttachments} notify={notify} showAll title="Fotos y estudios del paciente" onReadLab={a => setLabRead({ attachments: [a] })} />}
        {tab === 'estetica' && <AestheticPanel patient={patient} allPatients={patients} onSavePackages={savePackages} onOpenDoc={id => setPrintState({ open: true, consultation: null, tab: 'otros', template: id })} onSave={saveAesthetic} onSaveAttachments={saveAttachments} notify={notify} />}

        {tab === 'consultas' && (<>
        {patient.history.length === 0 ? (
          <div className="text-center py-10 bg-white rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm">Sin consultas registradas.</div>
        ) : (
          <div className="space-y-3">
            {patient.history.map(r => (
              <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="bg-slate-900 text-white font-mono text-xs font-bold px-2.5 py-0.5 rounded">{r.date}</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setPrintState({ open: true, consultation: r, tab: 'prescription' })} className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 hover:bg-slate-50"><Printer size={13} /> Imprimir</button>
                    <button onClick={() => startConsult(r)} className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 hover:bg-slate-50"><Pencil size={13} /> Editar</button>
                    <button onClick={() => deleteConsultation(r)} className="px-2 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50" title="Eliminar consulta"><Trash2 size={13} /></button>
                  </div>
                </div>
                <div className="mt-3 border-t border-slate-100 pt-3"><ConsultationSummary record={r} /></div>
              </div>
            ))}
          </div>
        )}
        </>)}
        {patientForm}
        {printModal}
        {labReadModal}
        {homeReadModal}
        {showPapers && <PatientPapersModal patient={patient} onClose={() => setShowPapers(false)} />}
        {showPackage && <HomePackageModal patient={patient} onClose={() => setShowPackage(false)} />}
        {preopModals}
      </div>
    );
  }

  // ---------- CONSULTA ----------
  if (!draft) return null;
  const v = draft.vitals;
  const recs = patient ? recurrences(patient.history, draft.diagnoses, draft.date, draft.id) : [];
  const vitalField = (k: keyof VitalSigns, label: string, unit = '') => (
    <div>
      <label className={labelCls}>{label}{unit && <span className="font-normal text-slate-400"> {unit}</span>}</label>
      <input className={inputCls} value={(v[k] as string) || ''} onChange={e => setVital(k, e.target.value)} inputMode="decimal" />
    </div>
  );

  // ----- Pasos -----
  const filled = (...x: unknown[]) => x.some(t => String(t ?? '').trim());
  const count = (l?: unknown[]) => { const n = (l || []).filter(x => !(x as { deleted?: boolean }).deleted).length; return n ? String(n) : ''; };
  const panels = specialty ? specialtyInfo(specialty)!.panels : (['spec', 'aesthetic', 'programs'] as const).filter(x => showsPanel(profile, x));
  const sheets = { spec: panels.includes('spec') && hasSpecForms(profile, patient), aesthetic: panels.includes('aesthetic'), programs: panels.includes('programs') };
  const hasSheet = sheets.spec || sheets.aesthetic || sheets.programs;
  const rxAlerts = conflicts.length + drugAlerts.length;
  const toConfirm = draft.activeAntecedents.filter(a => antStatus(a) === 'pendiente').length;
  const meds = draft.medications.filter(m => m.drug.trim());
  const steps: StepInfo[] = [
    { id: 'contexto', label: 'Antes de empezar' },
    ...(hasSheet ? [{ id: 'ficha' as const, label: 'Mi especialidad' }] : []),
    { id: 'motivo', label: 'Motivo', done: filled(draft.motive, draft.hpi) },
    { id: 'examen', label: 'Signos y examen', done: filled(draft.physicalExam, ...Object.values(v)), alert: alerts.length },
    { id: 'diagnostico', label: 'Diagnóstico y estudios', done: draft.diagnoses.length > 0 || draft.studyRequests.some(x => x.content.trim()) },
    { id: 'tratamiento', label: 'Tratamiento', done: meds.length > 0 || filled(draft.goals, draft.nextVisit), alert: rxAlerts },
    { id: 'cierre', label: 'Guardar y documentos' },
  ];
  const summaryOf: Partial<Record<StepId, string>> = {
    motivo: draft.motive || draft.hpi,
    examen: [v.bp_systolic && `PA ${v.bp_systolic}/${v.bp_diastolic}`, v.pulse && `FC ${v.pulse}`, v.temp && `${v.temp} °C`, draft.physicalExam].filter(Boolean).join(' · '),
    diagnostico: draft.diagnoses.map(d => d.name).join(', '),
    tratamiento: meds.map(m => m.drug).join(', ') || draft.goals,
  };
  const stepProps = (id: StepId, title: string) => ({
    id, title, open: !folded[id], onToggle: () => setFolded(f => ({ ...f, [id]: !f[id] })), summary: summaryOf[id], alert: steps.find(x => x.id === id)?.alert,
  });
  const previous = copyFromPrevious(patient, draft);
  const sayNoAllergies = () => onSavePatients(patients.map(p => (p.id === patient.id ? { ...p, allergies: tr('Niega alergias'), updatedAt: new Date().toISOString() } : p)));
  const place = placeSettings(profile, draft.placeId);
  const feeNote = [listPlaces(profile).find(p => p.id === draft.placeId)?.name, place.kind === 'publico' ? '' : place.coverages.find(c => c.id === draft.coverageId)?.name, draft.consultationFee].filter(Boolean).join(' · ');
  const docBtn = 'min-h-11 px-4 rounded-full text-sm font-semibold ring-1 ring-slate-300 bg-white text-slate-800 hover:bg-slate-50 flex items-center gap-1.5';
  const docMain = 'min-h-11 px-5 rounded-full text-sm font-bold bg-teal-600 hover:bg-teal-800 text-white flex items-center gap-1.5';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-8">
      <datalist id="dl-drugs">{pyDrugs.names.map(d => <option key={d} value={d} />)}</datalist>
      {draft.medications.map((m, i) => { const d = pyDrugs.find(m.drug); return d ? <datalist key={i} id={`dl-conc-${i}`}>{d.forms.map((f, k) => <option key={k} value={f.conc}>{f.pres}</option>)}</datalist> : null; })}
      <datalist id="dl-pres">{PRESENTATIONS.map(d => <option key={d} value={d} />)}</datalist>

      <ConsultBar patient={patient} date={draft.date} editing={draft.id !== null} state={dirty ? 'sin guardar' : draft.id !== null ? 'guardada' : 'nueva'}
        steps={steps} current={step} onStep={openStep} onBack={leaveConsult} onSave={() => saveConsult()} />

      <div className="grid lg:grid-cols-[200px_minmax(0,1fr)] gap-6 pt-4">
        <StepIndex steps={steps} current={step} onStep={openStep} />
        <div className="min-w-0 space-y-6">
          <Step {...stepProps('contexto', 'Antes de empezar')}>
            {specs.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Atiende hoy como" data-testid="especialidad-hoy">
                <span className="text-xs font-bold text-slate-600 mr-1">Atiende hoy como</span>
                {specs.map(id => (
                  <button key={id} type="button" aria-pressed={specialty === id} onClick={() => { setSpecToday(id); try { localStorage.setItem(SPEC_TODAY, id); } catch { /* sin almacenamiento */ } patchDraft({ specialty: id }); }}
                    className={`min-h-10 px-3.5 rounded-full text-[13px] font-semibold ring-1 ${specialty === id ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white text-slate-700 ring-slate-300'}`}>{specialtyInfo(id)?.label}</button>
                ))}
              </div>
            )}
            <div className="[&>*]:mt-0"><AllergyLine patient={patient} onEdit={() => setFormModal({ open: true, patient })} onNone={sayNoAllergies} /></div>
            <ConsultContext patient={patient} copyDate={previous.date} onCopy={previous.items.length ? () => setCopying(previous.items) : undefined} onHistory={() => setDrawerOpen(true)}
              onOpenAdmission={onOpenHospital ? id => { if (!dirty || window.confirm('Tiene cambios sin guardar en esta consulta. ¿Salir de todos modos?\n(El borrador queda guardado automáticamente en este navegador.)')) onOpenHospital({ tab: 'internados', patientId: patient.id, admissionId: id }); } : undefined} />
            {(patient.admissions || []).some(a => a.status !== 'active') && (
              <p className="text-xs text-slate-600">
                <b>Internaciones previas:</b>{' '}
                {(patient.admissions || []).filter(a => a.status !== 'active').slice(0, 3).map(a => `${a.date}: ${(a.discharge?.diagnoses?.length ? a.discharge.diagnoses : a.diagnoses).join('; ') || 's/d'}`).join(' · ')}
              </p>
            )}
          </Step>

          {hasSheet && (
            <Step {...stepProps('ficha', 'Ficha de mi especialidad')}>
              {sheets.spec && <SpecialtyFormsPanel patient={patient} onSave={saveSpecForms} notify={notify} />}
              {sheets.aesthetic && <Fold title="Ficha estética" note={count(patient.aesthetic)}><AestheticPanel patient={patient} allPatients={patients} onSavePackages={savePackages} onOpenDoc={id => setPrintState({ open: true, consultation: null, tab: 'otros', template: id })} onSave={saveAesthetic} onSaveAttachments={saveAttachments} notify={notify} /></Fold>}
              {sheets.programs && <Fold title="Seguimiento por enfermedad" note={activePrograms(patient).map(a => a.def.title).join(', ')}><ProgramsPanel patient={patient} onSave={saveFollowups} onSavePrograms={savePrograms} notify={notify} /></Fold>}
            </Step>
          )}

          <Step {...stepProps('motivo', 'Motivo y enfermedad actual')}>
            <div data-dictation className="scroll-mt-[170px] lg:scroll-mt-[130px]"><ConsultDictation patient={patient} onApply={applyDictation} notify={notify} startOpen={initialAction === 'dictate'} /></div>
            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div><div className="flex items-center justify-between gap-2"><label className={labelCls} htmlFor="c-motive">Motivo de consulta</label>{dictBtn('motive', 'Motivo de consulta')}</div><input className={inputCls} id="c-motive" value={draft.motive} onChange={e => patchDraft({ motive: e.target.value })} /></div>
              <div><div className="flex flex-wrap items-center gap-2 mb-1"><label className={labelCls + ' mr-auto'} htmlFor="c-hpi">Enfermedad actual</label>{phraseBtn('hpi')}{dictBtn('hpi', 'Enfermedad actual')}</div><textarea rows={4} className={inputCls} id="c-hpi" value={draft.hpi} onChange={e => patchDraft({ hpi: e.target.value })} /></div>
            </section>
          </Step>

          <Step {...stepProps('examen', 'Signos vitales y examen')}>
            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {vitalField('bp_systolic', 'PA sistólica', 'mmHg')}
                {vitalField('bp_diastolic', 'PA diastólica', 'mmHg')}
                {vitalField('pulse', 'FC', 'lpm')}
                {vitalField('respRate', 'FR', 'rpm')}
                {vitalField('temp', 'Temp', '°C')}
                {vitalField('satO2', 'SatO₂', '%')}
                {vitalField('glycemia', 'Glucemia', 'mg/dl')}
                {vitalField('weight', 'Peso', 'kg')}
                {vitalField('height', 'Talla', 'cm')}
                {vitalField('abdCircumference', 'Circ. abdominal', 'cm')}
              </div>
              {bmi && <p className="text-xs text-slate-600">IMC: <b>{bmi}</b></p>}
              {alerts.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg px-3 py-2 text-xs">
                  <b className="flex items-center gap-1"><AlertCircle size={14} /> Valores fuera de rango:</b>
                  <ul className="list-disc ml-5">{alerts.map(a => <li key={a}>{a}</li>)}</ul>
                </div>
              )}
              <div><div className="flex flex-wrap items-center gap-2 mb-1"><label className={labelCls + ' mr-auto'} htmlFor="c-physicalExam">Examen físico</label>{phraseBtn('physicalExam')}{dictBtn('physicalExam', 'Examen físico')}</div><textarea rows={4} className={inputCls} id="c-physicalExam" value={draft.physicalExam} onChange={e => patchDraft({ physicalExam: e.target.value })} /></div>
            </section>

            {(() => {
              const pn = patientNow() || patient;
              const dxObes = draft.diagnoses.some(d => /^(E66|E88\.8|R73)/i.test(d.code || ''));
              const show = draft.metabolic || dxObes || (parseFloat(bmi) >= 30);
              if (!show) return null;
              if (!draft.metabolic) return (
                <button type="button" onClick={() => patchDraft({ metabolic: carryValues(patient, 'obes') })} className="w-full text-left bg-lime-50 border border-lime-300 text-lime-900 rounded-xl px-4 py-2.5 text-sm font-bold">
                  + Control metabólico y de peso (remedio, dosis, efectos, dieta)
                </button>
              );
              return <MetabolicConsultBlock patient={pn} date={displayToIso(draft.date) || new Date().toISOString().slice(0, 10)} value={draft.metabolic}
                prescribed={draft.medications.map(m => m.drug).filter(Boolean)} onChange={v => patchDraft({ metabolic: v, metabolicTouched: true })} />;
            })()}
            <EncounterDataEditor value={draft.research} onChange={r => patchDraft({ research: r })}
              weight={draft.vitals.weight} height={draft.vitals.height} respRate={draft.vitals.respRate} systolic={draft.vitals.bp_systolic} />
          </Step>

          <Step {...stepProps('diagnostico', 'Diagnóstico y estudios')}>
            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-slate-900 text-sm">Resultados de estudios</h3>
                <button type="button" onClick={() => setLabRead({ attachDate: draft.date, toConsult: true })} className="sm:ml-auto text-xs font-bold text-white bg-night-900 hover:bg-night-800 rounded-full px-3 py-1.5 flex items-center gap-1"><Camera size={14} /> Foto del laboratorio</button>
                <button type="button" onClick={() => setHomeRead(true)} className="text-xs font-bold text-teal-800 ring-1 ring-teal-300 bg-teal-50 hover:bg-teal-100 rounded-full px-3 py-1.5 flex items-center gap-1" data-testid="foto-control-casa"><Camera size={14} /> Foto del control en casa</button>
                <button type="button" onClick={() => patchDraft({ studyResults: [...(draft.studyResults || []), { id: Date.now() + (draft.studyResults || []).length, type: STUDY_TYPES[0], content: '' }] })} className="text-xs font-bold text-teal-700 flex items-center gap-1"><Plus size={14} /> Agregar resultado</button>
              </div>
              <p className="text-[11px] text-slate-500">Resultados que trae el paciente (laboratorio, imágenes, etc.). Quedan como antecedente y figuran en el resumen de consultas anteriores.</p>
              {(draft.studyResults || []).map((s, i) => (
                <div key={s.id} className="grid grid-cols-12 gap-2">
                  <select className={inputCls + ' col-span-12 sm:col-span-3'} value={s.type} onChange={e => patchDraft({ studyResults: draft.studyResults.map((x, idx) => (idx === i ? { ...x, type: e.target.value } : x)) })}>
                    {STUDY_TYPES.map(t => <option key={t}>{t}</option>)}
                  </select>
                  <textarea rows={2} className={inputCls + ' col-span-11 sm:col-span-8'} placeholder="Resultado del estudio (fecha, valores, conclusión)" value={s.content} onChange={e => patchDraft({ studyResults: draft.studyResults.map((x, idx) => (idx === i ? { ...x, content: e.target.value } : x)) })} />
                  <button type="button" onClick={() => patchDraft({ studyResults: draft.studyResults.filter((_, idx) => idx !== i) })} className="col-span-1 text-red-500 hover:text-red-700"><Trash2 size={16} /></button>
                </div>
              ))}
            </section>

            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2"><Stethoscope size={16} className="text-teal-600" /> Diagnósticos nuevos de esta consulta</h3>
              <p className="text-[11px] text-slate-500">Solo los diagnósticos de hoy. Marque en cada uno si es agudo o crónico / antecedente importante (Vitafolio lo sugiere por el código). Al guardar, lo crónico pasa a «Antecedentes activos» con los medicamentos que marque en la receta; lo agudo queda en esta consulta y se ve en las consultas anteriores.</p>
              <Cie10Search onAdd={addDiagnosis} learned={learned} onLearn={learn} />
              {frequent.dx.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="dx-frecuentes">
                  <span className="text-[11px] font-bold text-slate-500">Mis frecuentes:</span>
                  {frequent.dx.filter(d => !draft.diagnoses.some(x => x.code === d.code && norm(x.name) === norm(d.name))).map(d => (
                    <button key={`${d.code}${d.name}`} type="button" onClick={() => addDiagnosis(d)} className="px-2.5 py-1 rounded-full bg-white ring-1 ring-slate-300 hover:ring-blue-400 text-[11px] font-semibold text-slate-700 flex items-center gap-1"><Plus size={11} /> {d.code ? `${d.code} ` : ''}{d.name}</button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {draft.diagnoses.map((d, i) => (
                  <span key={i} className="bg-red-50 text-red-700 border border-red-200 text-xs font-semibold pl-2.5 pr-1 py-1 rounded-full flex flex-wrap items-center gap-1.5">
                    {d.code ? `${d.code} - ` : ''}{d.name}
                    <span className="inline-flex rounded-full border border-red-200 overflow-hidden text-[10px] font-bold" role="group" aria-label={`¿${d.name} es agudo o crónico?`}>
                      {([[false, 'Agudo'], [true, 'Crónico / antecedente']] as const).map(([v, l]) => (
                        <button key={l} type="button" aria-pressed={dxIsChronic(d) === v} title={v ? 'Queda fijo en antecedentes activos' : 'Queda solo en esta consulta'}
                          onClick={() => patchDraft({ diagnoses: draft.diagnoses.map((x, idx) => (idx === i ? { ...x, chronic: v } : x)) })}
                          className={'px-2 py-0.5 ' + (dxIsChronic(d) === v ? 'bg-red-600 text-white' : 'bg-white text-red-700 hover:bg-red-50')}>{l}</button>
                      ))}
                    </span>
                    <button type="button" aria-label={`Quitar ${d.name}`} onClick={() => patchDraft({ diagnoses: draft.diagnoses.filter((_, idx) => idx !== i) })}><X size={12} /></button>
                  </span>
                ))}
              </div>
              {recs.map(r => (
                <div key={r.key} className={`rounded-lg px-3 py-2 text-xs border ${r.alert ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                  <b className="flex items-center gap-1">{r.alert && <AlertTriangle size={14} />} {r.code ? `${r.code} - ` : ''}{r.name}: {r.total}ª vez en los últimos 12 meses</b>
                  <ul className="list-disc ml-5">{r.previous.map((e, i) => <li key={i}>{e.date}{e.days ? ` — tratamiento de ${e.days} días` : ' — sin duración de tratamiento registrada'}</li>)}</ul>
                  {r.alert && <p className="mt-1 font-semibold">Con 3 o más episodios en un año conviene evaluar la causa y el riesgo de enfermedad crónica o recurrente.</p>}
                </div>
              ))}
            </section>
            <Fold title="Antecedentes" testid="antecedentes-consulta" note={[`${draft.activeAntecedents.filter(a => a.name.trim() && isStandingAntecedent(a)).length} activos`, toConfirm ? `${toConfirm} por confirmar` : ''].filter(Boolean).join(' · ')}>
            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="font-bold text-slate-900 text-sm">Antecedentes activos</h3>
              <p className="text-[11px] text-slate-500">Las enfermedades crónicas que usted diagnostica pasan solas a esta lista. Lo agudo queda en las consultas anteriores. El punto verde indica que está en tratamiento; el detalle (tiempo, medicación, cumplimiento) está debajo de la receta.</p>
              <AntecedentsEditor view="chips" value={draft.activeAntecedents} onChange={v => patchDraft({ activeAntecedents: v })} learned={learned} onLearn={learn} />
            </section>
            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3" data-testid="antecedentes-detalle">
              <h3 className="font-bold text-slate-900 text-sm">Antecedentes: tiempo y tratamiento</h3>
              <p className="text-[11px] text-slate-500">Para cada antecedente: tiempo de evolución, qué toma y si cumple. Lo que marque en la receta «¿Para qué es?» se carga solo al guardar. Cambie el estado si fue algo pasajero o ya está resuelto.</p>
              <AntecedentsEditor view="details" value={draft.activeAntecedents} onChange={v => patchDraft({ activeAntecedents: v })} />
            </section>
            <BaselineEditor value={draft.baseline ?? patient.baseline} antecedents={draft.activeAntecedents} age={patientAgeYears(patient)} origin={patient.origin}
              onChange={(b, ants) => patchDraft(ants ? { baseline: b, activeAntecedents: ants } : { baseline: b })} />
            </Fold>
            <AiPanel state={ai} onRun={consultAi} runLabel="Consultar IA con toda la consulta" notify={notify} externalCase={externalCase}
              onAddDx={(code, name) => addDiagnosis({ code, name })} onAddStudy={aiAddStudy} onAddMed={aiAddMed} />

            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-sm">Solicitud de estudios</h3>
                <button type="button" onClick={() => patchDraft({ studyRequests: [...draft.studyRequests, { id: Date.now() + draft.studyRequests.length, type: STUDY_TYPES[0], content: '' }] })} className="text-xs font-bold text-teal-700 flex items-center gap-1"><Plus size={14} /> Agregar estudio</button>
              </div>
              {draft.studyRequests.map((s, i) => (
                <div key={s.id} className="grid grid-cols-12 gap-2">
                  <select className={inputCls + ' col-span-12 sm:col-span-3'} value={s.type} onChange={e => updateStudy(i, { type: e.target.value })}>
                    {STUDY_TYPES.map(t => <option key={t}>{t}</option>)}
                  </select>
                  <textarea rows={2} className={inputCls + ' col-span-11 sm:col-span-8'} placeholder="Detalle del estudio solicitado" value={s.content} onChange={e => updateStudy(i, { content: e.target.value })} />
                  <button type="button" onClick={() => patchDraft({ studyRequests: draft.studyRequests.filter((_, idx) => idx !== i) })} className="col-span-1 text-red-500 hover:text-red-700"><Trash2 size={16} /></button>
                </div>
              ))}
            </section>
            <Fold title="Fotos y archivos de hoy" note={count((patient.attachments || []).filter(a => a.date === draft.date))}>
            <AttachmentsPanel patient={patient} onChange={saveAttachments} notify={notify} date={draft.date} onReadLab={a => setLabRead({ attachments: [a], attachDate: draft.date, toConsult: true })} />
            </Fold>
          </Step>

          <Step {...stepProps('tratamiento', 'Tratamiento e indicaciones')}>
            <section id="consulta-receta" className="scroll-mt-[170px] lg:scroll-mt-[130px] bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2"><Pill size={16} className="text-teal-600" /> Receta</h3>
                <button type="button" onClick={() => patchDraft({ medications: [...draft.medications, emptyMed()] })} className="text-xs font-bold text-teal-700 flex items-center gap-1"><Plus size={14} /> Agregar medicamento</button>
              </div>
              {frequent.meds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="med-frecuentes">
                  <span className="text-[11px] font-bold text-slate-500">Mis frecuentes:</span>
                  {frequent.meds.filter(m => !draft.medications.some(x => norm(x.drug) === norm(m.drug) && norm(x.conc || '') === norm(m.conc || ''))).map(m => (
                    <button key={`${m.drug}${m.conc}`} type="button" title={[m.dose, m.freq, m.duration].filter(Boolean).join(', ')}
                      onClick={() => patchDraft({ medications: [...draft.medications.filter(x => x.drug.trim()), { ...JSON.parse(JSON.stringify(m)), boxes: m.boxes || '1', forDx: undefined }] })}
                      className="px-2.5 py-1 rounded-full bg-white ring-1 ring-slate-300 hover:ring-blue-400 text-[11px] font-semibold text-slate-700 flex items-center gap-1"><Plus size={11} /> {m.drug} {m.conc}</button>
                  ))}
                </div>
              )}
              {drugAlerts.length > 0 && (
                <div className="space-y-1.5" data-testid="avisos-receta">
                  {drugAlerts.map((a, i) => (
                    <div key={i} className={`rounded-lg px-3 py-2 text-xs border ${a.sev === 'grave' ? 'bg-red-50 border-red-300 text-red-900' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
                      <b className="flex items-center gap-1"><AlertTriangle size={14} /> {a.sev === 'grave' ? 'Interacción grave' : 'Atención'}: {a.title}</b>
                      <span>{a.text}</span>
                    </div>
                  ))}
                  <p className="text-[10px] text-slate-400">Avisos de ayuda con las interacciones más comunes; no reemplazan su criterio.</p>
                </div>
              )}
              {(['fuerte', 'suave'] as const).map(level => {
                const list = conflicts.filter(c => c.level === level);
                return list.length > 0 && (
                  <div key={level} data-testid={`alergia-${level}`} className={`border rounded-lg px-3 py-2 text-xs ${level === 'fuerte' ? 'bg-red-50 border-red-300 text-red-800' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
                    <b className="flex items-center gap-1"><AlertTriangle size={14} /> {level === 'fuerte' ? 'Posible conflicto con alergias del paciente:' : 'Revisar por las alergias del paciente:'}</b>
                    <ul className="list-disc ml-5">{list.map(c => <li key={c.text}>{c.text}</li>)}</ul>
                  </div>
                );
              })}
              {meds.length > 0 && allergyState(patient.allergies) === 'si' && <p className="text-xs text-slate-500">El aviso de alergia no cubre todo: que no aparezca no significa que el remedio sea seguro.</p>}
              {draft.medications.length === 0 && <p className="text-xs text-slate-500">Sin medicamentos. También puede copiar los de una consulta anterior.</p>}
              {draft.medications.map((m, i) => (
                <div key={i} className="border border-slate-200 rounded-lg p-3 bg-slate-50/60">
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    <div className="col-span-2 sm:col-span-2"><label className={labelCls}>Medicamento</label><input list="dl-drugs" className={inputCls} value={m.drug} onChange={e => { const drug = e.target.value; const d = pyDrugs.find(drug); const patch: Partial<Medication> = { drug }; if (d && d.forms.length === 1 && !m.conc) { patch.conc = d.forms[0].conc; if (d.forms[0].pres) patch.presentation = d.forms[0].pres; } updateMed(i, patch); }} /></div>
                    <div><label className={labelCls}>Concentración</label><input list={`dl-conc-${i}`} className={inputCls} placeholder="500 mg" value={m.conc} onChange={e => { const conc = e.target.value; const f = pyDrugs.find(m.drug)?.forms.find(x => x.conc === conc); updateMed(i, f?.pres ? { conc, presentation: f.pres } : { conc }); }} /></div>
                    <div><label className={labelCls}>Presentación</label><input list="dl-pres" className={inputCls} value={m.presentation} onChange={e => updateMed(i, { presentation: e.target.value })} /></div>
                    <div><label className={labelCls}>Cajas</label>
                      <div className="flex gap-1">
                        {['1', '2', '3'].map(n => <button key={n} type="button" aria-pressed={m.boxes === n} onClick={() => updateMed(i, { boxes: m.boxes === n ? '' : n })} className={'h-9 w-9 rounded-lg border text-sm font-bold ' + (m.boxes === n ? 'bg-night-900 border-night-900 text-white' : 'bg-white border-slate-300 text-slate-700')}>{n}</button>)}
                        <input inputMode="numeric" aria-label="Cajas" className={inputCls + ' w-12 px-1 text-center'} value={m.boxes && !['1', '2', '3'].includes(m.boxes) ? m.boxes : ''} placeholder="+" onChange={e => updateMed(i, { boxes: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
                      </div>
                    </div>
                    <div><label className={labelCls}>Dosis</label><input className={inputCls} placeholder="1 comp" value={m.dose} onChange={e => updateMed(i, { dose: e.target.value })} /></div>
                    <div className="sm:col-span-2"><label className={labelCls}>Frecuencia</label><input className={inputCls} placeholder="cada 8 horas" value={m.freq} onChange={e => updateMed(i, { freq: e.target.value })} /></div>
                    <div className="sm:col-span-3"><label className={labelCls}>Duración</label><input className={inputCls} placeholder="7 días" value={m.duration} onChange={e => updateMed(i, { duration: e.target.value })} /></div>
                    <div className="flex items-end justify-end"><button type="button" onClick={() => patchDraft({ medications: draft.medications.filter((_, idx) => idx !== i) })} className="text-red-500 hover:text-red-700 p-2"><Trash2 size={18} /></button></div>
                  </div>
                  {dxOptions.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Para qué diagnóstico es ${m.drug || 'este medicamento'}`}>
                      <span className="text-[11px] font-bold text-slate-500">¿Para qué es?</span>
                      {dxOptions.map(o => {
                        const on = (m.forDx || []).includes(o.key);
                        return (
                          <button key={o.key} type="button" aria-pressed={on} onClick={() => updateMed(i, { forDx: on ? (m.forDx || []).filter(k => k !== o.key) : [...(m.forDx || []), o.key] })}
                            className={'px-2 py-0.5 rounded-full border text-[11px] font-semibold flex items-center gap-1 ' + (on ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50')}>
                            {on ? <Check size={11} /> : <Plus size={11} />} {o.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
              {draft.medications.some(m => m.drug.trim()) && dxOptions.length > 1 && <p className="text-[11px] text-slate-500">Marque a qué diagnóstico corresponde cada medicamento: así queda en sus antecedentes ("vértigo en tratamiento con betahistina") y lo ve la IA. No sale en la receta impresa.</p>}
            </section>

            <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div><div className="flex flex-wrap items-center gap-2 mb-1"><label className={labelCls + ' mr-auto'} htmlFor="c-goals">Indicaciones / recomendaciones al paciente</label>{phraseBtn('goals')}{dictBtn('goals', 'Indicaciones')}</div><textarea rows={3} className={inputCls} id="c-goals" value={draft.goals} onChange={e => patchDraft({ goals: e.target.value })} /></div>
              <div>
                <label className={labelCls} htmlFor="c-next">Próxima visita</label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {NEXT_VISIT.map(([label, iso]) => { const d = iso(todayIso()); return (
                    <button key={label} type="button" aria-pressed={draft.nextVisit === d} onClick={() => patchDraft({ nextVisit: draft.nextVisit === d ? '' : d })}
                      className={`min-h-10 px-3.5 rounded-full text-[13px] font-semibold ring-1 ${draft.nextVisit === d ? 'bg-night-900 text-white ring-night-900' : 'bg-white text-slate-700 ring-slate-300 hover:ring-teal-400'}`}>{label}</button>
                  ); })}
                  <input id="c-next" type="date" className={inputCls + ' w-auto! flex-1 min-w-[10rem] max-w-[14rem]'} value={draft.nextVisit} onChange={e => patchDraft({ nextVisit: e.target.value })} />
                </div>
              </div>
            </section>
          </Step>

          <Step {...stepProps('cierre', 'Guardar y documentos')}>
            <Fold title="Atención y cobro" testid="cobro-consulta" note={feeNote}>
              <BillingSection draft={draft} profile={profile} onPatch={patchDraft} />
            </Fold>
            <div className="bg-white rounded-xl ring-1 ring-slate-200 p-4 space-y-3" data-testid="documentos-consulta">
              <p className="text-sm text-slate-600">Cada botón guarda la consulta y abre la hoja para revisarla antes de imprimir o enviar.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={saveAndPrint} className={docMain}><Printer size={17} /> Guardar e imprimir receta</button>
                <button type="button" onClick={() => saveAndOpen('studies')} className={docBtn}><FlaskConical size={16} /> Pedido de estudios</button>
                <button type="button" onClick={() => saveAndOpen('summary')} className={docBtn}><FileText size={16} /> Resumen de consulta</button>
                <button type="button" onClick={() => saveAndOpen('otros', 'reposo')} className={docBtn}><FileText size={16} /> Reposo y otros</button>
                <button type="button" onClick={dischargeFromConsult} className={docBtn} title="Guarda la consulta e imprime el alta con indicaciones, medicación y estudios"><Check size={16} /> Alta</button>
                <button type="button" onClick={admitFromConsult} className={docBtn} title="Guarda la consulta y prepara la internación con estos datos"><BedDouble size={16} /> Internación</button>
              </div>
              <p className="text-sm text-slate-600 pt-1">Estos se preparan con lo escrito, sin guardar todavía la consulta.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setShowPackage(true)} className={docBtn} title="Resumen, remedios con horario, metas y controles en casa en un solo PDF" data-testid="paquete-consulta"><House size={16} /> Preparar paquete para el paciente</button>
                <button type="button" onClick={openReferral} className={docBtn} title="Pedido de interconsulta a otra especialidad, con resumen del caso (con o sin IA)" data-testid="interconsulta-consulta"><Send size={16} /> Interconsulta</button>
                <button type="button" onClick={openPreop} className={docBtn} title="Se completa sola con los antecedentes, signos vitales, examen físico, laboratorio y remedios de esta consulta" data-testid="preop-consulta"><ClipboardCheck size={16} /> Pre-quirúrgico</button>
                <button type="button" onClick={() => { const r = previewRecord(); if (r) setPrintState({ open: true, consultation: r, tab: 'prescription' }); }} className={docBtn}><Printer size={16} /> Vista previa</button>
                <MedicalAiMenu externalCase={externalCase} notify={notify} />
              </div>
            </div>
          </Step>
        </div>
      </div>

      {copying && <CopyPreviousModal items={copying} onClose={() => setCopying(null)} onConfirm={applyCopy} />}
      {patientForm}

      <PreviousConsultationsDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        patient={patient}
        onCopyMedications={handleCopyPreviousMedications}
        onCopyGoals={(g: string) => patchDraft({ goals: draft.goals ? draft.goals + '\n' + g : g })}
      />
      {printModal}
      {labReadModal}
      {homeReadModal}
      {showPapers && <PatientPapersModal patient={patient} consult={cleanDraft(draft)} onClose={() => setShowPapers(false)} />}
      {showPackage && patient && <HomePackageModal patient={patient} consult={cleanDraft(draft)} onClose={() => setShowPackage(false)} />}
        {preopModals}
    </div>
  );
};


/** Lugar, consulta/control, cobertura y precio de la consulta. */
const BillingSection: React.FC<{ draft: ConsultationDraft; profile: DoctorProfile; onPatch: (p: Partial<ConsultationDraft>) => void }> = ({ draft, profile, onPatch }) => {
  const ps = placeSettings(profile, draft.placeId);
  const isPublic = ps.kind === 'publico';
  const cov = ps.coverages.find(c => c.id === draft.coverageId);
  const change = (patch: Partial<Pick<ConsultationDraft, 'placeId' | 'visitType' | 'coverageId' | 'modality'>>) => {
    const next = { placeId: draft.placeId, visitType: draft.visitType, modality: draft.modality || 'presencial', coverageId: draft.coverageId, ...patch };
    if (patch.placeId !== undefined) {
      const nps = placeSettings(profile, next.placeId);
      if (!nps.coverages.some(c => c.id === next.coverageId)) next.coverageId = nps.coverages[0]?.id || '';
    }
    onPatch({ ...next, consultationFee: feeFor(profile, next.placeId, next.coverageId, next.visitType, next.modality) });
  };
  const [adding, setAdding] = useState(false);
  const [nw, setNw] = useState({ name: '', consult: '', control: '', day: '', later: true });
  const addInsurer = () => {
    const name = nw.name.trim();
    if (!name) return;
    const existing = ps.coverages.find(c => c.name.trim().toLowerCase() === name.toLowerCase());
    if (existing) { change({ coverageId: existing.id }); setAdding(false); return; }
    const c: Coverage = { id: newId('ins'), name, consult: parseGs(nw.consult), control: parseGs(nw.control), inpatientDay: parseGs(nw.day), paysLater: nw.later };
    window.dispatchEvent(new CustomEvent('careapp:add-insurer', { detail: c }));
    const fee = coverageFee(c, draft.visitType, draft.modality || 'presencial');
    onPatch({ coverageId: c.id, consultationFee: fee ? moneyNumber(fee) : '' });
    setAdding(false);
    setNw({ name: '', consult: '', control: '', day: '', later: true });
  };
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <h3 className="font-bold text-slate-900 text-sm">Atención y cobro</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className={labelCls}>Lugar</label>
          <select className={inputCls} value={draft.placeId} onChange={e => change({ placeId: e.target.value })}>
            {listPlaces(profile).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Tipo</label>
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
            {(['consulta', 'control'] as const).map(t => (
              <button key={t} type="button" onClick={() => change({ visitType: t })} className={`py-1.5 rounded-md text-xs font-bold capitalize ${draft.visitType === t ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`}>{t}</button>
            ))}
          </div>
        </div>
        <div>
          <label className={labelCls}>Modalidad</label>
          <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
            {MODALITIES.map(([m, label]) => (
              <button key={m} type="button" onClick={() => change({ modality: m })} className={`py-1.5 rounded-md text-xs font-bold ${(draft.modality || 'presencial') === m ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500'}`}>{label}</button>
            ))}
          </div>
        </div>
        {isPublic ? (
          <div className="self-end pb-1 text-xs text-slate-500 space-y-1">
            <p>Lugar público: queda registrado como atendido, sin cobro.</p>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('careapp:place-private', { detail: draft.placeId }))} className="font-bold text-teal-700 hover:underline">Este lugar es privado: cobrar aquí</button>
          </div>
        ) : (
          <p className="text-xs text-slate-500 self-end pb-2">{cov ? <>Cobra: <b className="text-slate-800">{cov.name}</b>{cov.paysLater ? ' (paga después)' : ''}</> : 'Elija abajo: Particular o el seguro.'}</p>
        )}
      </div>
      {!isPublic ? (
        <div data-testid="cobertura">
          <label className={labelCls}>¿Particular o seguro?</label>
          <div className="flex flex-wrap gap-2">
            {ps.coverages.map(c => (
              <button key={c.id} type="button" onClick={() => change({ coverageId: c.id })}
                className={`h-10 px-4 rounded-full text-sm font-semibold ring-1 ${draft.coverageId === c.id ? 'bg-teal-600 text-white ring-teal-600' : 'bg-white text-slate-700 ring-slate-300 hover:ring-teal-400'}`}>
                {c.name || 'Sin nombre'}
              </button>
            ))}
            <button type="button" onClick={() => setAdding(a => !a)} className="h-10 px-4 rounded-full text-sm font-semibold ring-1 ring-dashed ring-emerald-400 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-1"><Plus size={14} /> Agregar seguro</button>
          </div>
          {adding ? (
            <div className="mt-3 border border-emerald-300 bg-emerald-50/60 rounded-xl p-3 space-y-2" data-testid="nuevo-seguro">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="col-span-2 sm:col-span-1"><label className={labelCls}>Seguro</label><input className={inputCls} value={nw.name} onChange={e => setNw({ ...nw, name: e.target.value })} placeholder="Ej.: UNIMED" autoFocus /></div>
                <div><label className={labelCls}>Consulta</label><input className={inputCls} inputMode="numeric" value={nw.consult} onChange={e => setNw({ ...nw, consult: e.target.value })} /></div>
                <div><label className={labelCls}>Control</label><input className={inputCls} inputMode="numeric" value={nw.control} onChange={e => setNw({ ...nw, control: e.target.value })} /></div>
                <div><label className={labelCls}>Internación por día</label><input className={inputCls} inputMode="numeric" value={nw.day} onChange={e => setNw({ ...nw, day: e.target.value })} /></div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" className="accent-teal-700 h-4 w-4" checked={nw.later} onChange={e => setNw({ ...nw, later: e.target.checked })} /> El seguro paga después (queda en Cobros de seguros hasta que pague)</label>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">Queda guardado en Configuración → Seguros y precios, para todas sus consultas.</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setAdding(false)} className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-600">Cancelar</button>
                  <button type="button" onClick={addInsurer} disabled={!nw.name.trim()} className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-50">Guardar seguro</button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {!isPublic ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div><label className={labelCls}>Honorarios {draft.visitType} (Gs.)</label><input className={inputCls} value={draft.consultationFee} onChange={e => onPatch({ consultationFee: e.target.value })} inputMode="numeric" /></div>
          <div><label className={labelCls}>Procedimientos (Gs.)</label><input className={inputCls} value={draft.proceduresFee} onChange={e => onPatch({ proceduresFee: e.target.value })} inputMode="numeric" /></div>
          {cov?.paysLater ? (
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 self-end">{cov.name} paga después: esta consulta queda en la planilla de cobros{draft.paidAt ? ` (pagada el ${draft.paidAt.split('-').reverse().join('/')})` : ''}.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};

export default ClinicalApp;
