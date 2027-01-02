import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle,
  BedDouble, Brain, ClipboardCheck, Plus, Printer, Pencil, Trash2, LogOut, RotateCcw, ArrowLeft, FileText, Search, Syringe, Droplets, Send, CalendarPlus, Camera,
} from 'lucide-react';
import { rxAlerts } from '../utils/rxAlerts';
import { openCalculator } from './CalculatorsPanel';
import type { Attachment, Patient, StructuredAntecedent } from '../types/clinical';
import { applyListEdit } from '../utils/episodes';
import { dischargePatient, entryFor, saveEntryIn } from '../utils/inpatientSheets';
import { InpatientReadModal } from './InpatientReadModal';
import { InpatientTasks, VitalsTrend } from './InpatientBoard';
import { inpatientTasks, missingDays, vitalsByDay } from '../utils/inpatientBoard';
import { patientAgeLabel, patientAgeYears } from '../types/clinical';
import type { Admission, AdmissionEntry, DayOrders, DischargeInfo, Evolution, PreopEvaluation } from '../types/hospital';
import { emptyEntry, emptyOrders } from '../types/hospital';
import { useDoctor } from '../config/doctor';
import { findInsurer, formatGs, todayWorkplace } from '../config/practice';
import { admissionRef, institutionPlace, preopRef, todayRef, withPreopPlace } from '../config/letterhead';
import { ddi, parseDmy, safeFileName, todayStr } from '../utils/format';
import { EntryModal, OrdersModal, cloneOrders, ordersCount } from './OrdersEditor';
import type { AdmissionWhen } from './OrdersEditor';
import { DocumentModal } from './DocumentModal';
import { ModalShell, PatientPicker, newId, norm, inputCls } from './HospitalShared';
import { PreopEditor, newPreopFor } from './PreopEditor';
import {
  AdmissionEditor, DischargeEditor, EvolutionEditor,
  newAdmission, newDischargeFor, newEvolutionFor, previousEvolution, admissionDateLocked,
} from './InpatientEditors';
import { AiPanel, runClinicalAi } from './AiPanel';
import { anonymize } from './ConsultDictation';
import type { AiState, AiMed } from './AiPanel';
import { bumpDictationScope } from '../services/speech';
import type { EngineId } from '../services/aiEngines';
import { PendingProblems } from './ProblemsPanel';
import { BaselineEditor } from './BaselineEditor';
import { AttachmentsPanel } from './AttachmentsPanel';
import { LabReadModal, dropAttachments } from './LabReadModal';
import { logAccess } from '../services/accessLog';
import { applyPreopToPatient } from '../data/preopAuto';
import type { PreopSource } from '../data/preopAuto';
import { buildAdmissionDossier, EXTERNAL_ASK } from '../utils/aiDossier';
import { genderLabel } from '../utils/format';
import { ClinicalDocument } from './documents/ClinicalDocument';
import { PrintMenuModal } from './PrintMenuModal';
import { licenseGate } from '../services/license';

/** Consentimiento de cirugía que conviene abrir según la especialidad del médico. */
const SURGERY_CONSENT: Record<string, string> = { cirugia: 'consentimiento-cirugia-general', plastica: 'consentimiento-cirugia-plastica', obstetricia: 'consentimiento-gineco', gastro: 'consentimiento-endoscopia' };
import { ReferralModal } from './ReferralModal';
import { contextFromAdmission } from '../data/referralSummary';
import { ConstanciaDocument, EntryDocument, EpicrisisDocument, EvolutionDocument, OrdersDocument, PreopDocument } from './documents/HospitalDocuments';

export interface HospitalFocus {
  tab?: 'internados' | 'preop';
  patientId?: string;
  admissionId?: number | string;
  openEntry?: boolean; // abrir la historia de ingreso apenas se entra
}

type Tab = 'internados' | 'preop';

type PrintReq = {
  patientId: string;
  admissionId?: number | string;
  evolutionId?: number | string;
  dayKey?: string; // 'entry' o id de evolución
  preopId?: number | string;
  tab: string;
};

type Editing =
  | { kind: 'admission'; patientId: string; value: Admission; isNew: boolean }
  | { kind: 'evolution'; patientId: string; admissionId: number | string; value: Evolution; isNew: boolean }
  | { kind: 'entry'; patientId: string; admissionId: number | string; value: AdmissionEntry }
  | { kind: 'orders'; patientId: string; admissionId: number | string; dayKey: string; value: DayOrders }
  | { kind: 'discharge'; patientId: string; admissionId: number | string; value: DischargeInfo }
  | { kind: 'preop'; patientId: string; value: PreopEvaluation; isNew: boolean };

type Props = {
  patients: Patient[];
  onSavePatients: (list: Patient[]) => void;
  notify: (m: string, t?: 'info' | 'success' | 'error') => void;
  focus?: HospitalFocus | null;
};

const dmyKey = (s: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || '');
  return m ? `${m[3]}${m[2]}${m[1]}` : '0';
};

export const HospitalModule: React.FC<Props> = ({ patients, onSavePatients, notify, focus }) => {
  const [labRead, setLabRead] = useState<{ pid: string; date: string; admissionId: string | number; attachments?: Attachment[] } | null>(null);
  /** Lectura con IA de las hojas en papel. `draft`: internación nueva que se crea recién al guardar. */
  const [sheetRead, setSheetRead] = useState<{ pid: string; admissionId?: number | string; draft?: Admission } | null>(null);
  const labPatient = labRead ? patients.find(x => x.id === labRead.pid) : undefined;
  const profile = useDoctor();
  // La evaluación pre-quirúrgica ya no es una pestaña aparte: está dentro de cada internación (y de la consulta).
  const [tab, setTab] = useState<Tab>('internados');
  const [openAdm, setOpenAdm] = useState<{ patientId: string; admissionId: number | string } | null>(
    focus?.patientId && focus?.admissionId ? { patientId: focus.patientId, admissionId: focus.admissionId } : null
  );
  const [selDay, setSelDay] = useState<string | null>(null);
  const [moreActions, setMoreActions] = useState(false); // en el celular, los documentos y demás acciones van plegados
  useEffect(() => {
    if (!openAdm) return;
    const pp = patients.find(x => x.id === openAdm.patientId);
    if (pp) logAccess('Abrió internación', { patientId: pp.id, patient: pp.fullName });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAdm?.patientId, openAdm?.admissionId]);
  useEffect(() => () => bumpDictationScope(), [openAdm?.patientId, openAdm?.admissionId]);
  const [q, setQ] = useState('');
  const [picking, setPicking] = useState<Tab | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [printReq, setPrintReq] = useState<PrintReq | null>(null);
  const [aiAdm, setAiAdm] = useState<{ patientId: string; admissionId: number | string; dayKey: string; state: AiState } | null>(null);
  const [confirmDel, setConfirmDel] = useState<null | { label: string; run: () => void }>(null);
  // Consentimientos / documentos y derivaciones desde internación o pre-quirúrgico
  const [docsFor, setDocsFor] = useState<{ patientId: string; dx: string[]; tpl: string; motive?: string; admissionId?: number | string; preopId?: number | string } | null>(null);
  const [referFor, setReferFor] = useState<{ pid: string; admissionId: number | string } | null>(null);

  const byId = (id: string) => patients.find(p => p.id === id);

  useEffect(() => {
    if (focus?.openEntry && focus.patientId && focus.admissionId) {
      const p = patients.find(x => x.id === focus.patientId);
      const a = p?.admissions?.find(x => x.id === focus.admissionId);
      if (p && a) {
        setSelDay('entry');
        setEditing({ kind: 'entry', patientId: p.id, admissionId: a.id, value: entryFor(p, a) });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (patientId: string, fn: (p: Patient) => Patient) => {
    onSavePatients(patients.map(p => (p.id === patientId ? { ...fn(p), updatedAt: new Date().toISOString() } : p)));
  };

  /** Deja fijo en la internación el membrete elegido al imprimir. */
  const rememberAdmissionPlace = (patientId: string, admissionId: number | string, placeId: string) =>
    update(patientId, p => ({ ...p, admissions: (p.admissions || []).map(a => (a.id === admissionId ? { ...a, placeId, editedAt: new Date().toISOString() } : a)) }));

  const addPatientIfNew = (p: Patient): Patient[] => (patients.some(x => x.id === p.id) ? patients : [...patients, p]);

  // ---------------- listas ----------------
  const allAdmissions = useMemo(() => {
    const out: Array<{ p: Patient; a: Admission }> = [];
    patients.forEach(p => (p.admissions || []).forEach(a => out.push({ p, a })));
    return out.sort((x, y) => dmyKey(y.a.date).localeCompare(dmyKey(x.a.date)));
  }, [patients]);
  const allPreops = useMemo(() => {
    const out: Array<{ p: Patient; e: PreopEvaluation }> = [];
    patients.forEach(p => (p.preopEvaluations || []).forEach(e => out.push({ p, e })));
    return out.sort((x, y) => dmyKey(y.e.date).localeCompare(dmyKey(x.e.date)));
  }, [patients]);

  const s = norm(q.trim());
  const match = (p: Patient) => !s || p.id.toLowerCase().includes(s) || norm(p.fullName).includes(s);

  // ---------------- acciones ----------------
  const startPick = (t: Tab) => { const why = licenseGate(patients.length); if (why) { notify(why, 'error'); return; } setPicking(t); };

  const onPicked = (t: Tab, p: Patient, isCreate: boolean) => {
    if (isCreate) onSavePatients(addPatientIfNew(p));
    setPicking(null);
    const fresh = isCreate ? p : byId(p.id) || p;
    if (t === 'internados') {
      // Sugerencia a la vista en el formulario: la institución donde atiende hoy; si no, la de la última internación.
      const last = (fresh.admissions || [])[0] || allAdmissions[0]?.a;
      const place = institutionPlace(profile, todayWorkplace()) || (last ? { sanatorium: last.sanatorium, placeId: last.placeId } : null);
      const active = (fresh.admissions || []).find(a => a.status === 'active');
      if (active) {
        notify('Este paciente ya tiene una internación activa; se abre esa.', 'info');
        setOpenAdm({ patientId: fresh.id, admissionId: active.id });
        return;
      }
      setEditing({ kind: 'admission', patientId: fresh.id, value: newAdmission(place), isNew: true });
    } else if (t === 'preop') {
      setEditing({ kind: 'preop', patientId: fresh.id, value: newPreopFor(fresh), isNew: true });
    }
  };

  const saveAdmission = (patientId: string, a: Admission, isNew: boolean) => {
    update(patientId, p => {
      const list = p.admissions || [];
      return { ...p, admissions: isNew ? [a, ...list] : list.map(x => (x.id === a.id ? { ...x, ...a, evolutions: x.evolutions, tasks: x.tasks, discharge: x.discharge, status: x.status } : x)) };
    });
    notify(isNew ? 'Internación registrada. Complete la historia de ingreso.' : 'Datos de ingreso actualizados.', 'success');
    if (isNew) {
      setOpenAdm({ patientId, admissionId: a.id });
      setSelDay('entry');
      setEditing({ kind: 'entry', patientId, admissionId: a.id, value: entryFor(byId(patientId), a) });
    } else setEditing(null);
  };

  const saveEntry = (patientId: string, admissionId: number | string, en: AdmissionEntry, when: AdmissionWhen, opened: AdmissionEntry) => {
    // La fecha de ingreso solo se cambia si todavía no pasaron los 7 días.
    update(patientId, p => saveEntryIn(p, admissionId, en, opened, a => (admissionDateLocked(a) ? {} : { date: when.date, time: when.time })));
    setEditing(null);
    notify('Historia de ingreso guardada.', 'success');
  };

  const ordersOf = (a: Admission, key: string): DayOrders | undefined => (key === 'entry' ? a.entryOrders : a.evolutions.find(e => String(e.id) === key)?.orders);

  const saveOrders = (patientId: string, admissionId: number | string, key: string, o: DayOrders) => {
    update(patientId, p => ({
      ...p,
      admissions: (p.admissions || []).map(a => {
        if (a.id !== admissionId) return a;
        if (key === 'entry') return { ...a, entryOrders: o, editedAt: new Date().toISOString() };
        return { ...a, evolutions: a.evolutions.map(e => (String(e.id) === key ? { ...e, orders: o } : e)), editedAt: new Date().toISOString() };
      }),
    }));
    setEditing(null);
    notify('Indicaciones guardadas.', 'success');
  };

  /** Días de la internación en orden: ingreso (día 1) + una evolución por día. */
  const daysOf = (a: Admission) => {
    const evs = [...a.evolutions].sort((x, y) => (dmyKey(x.date) + (x.time || '')).localeCompare(dmyKey(y.date) + (y.time || '')));
    return [{ key: 'entry', date: a.date, n: 0, evo: undefined as Evolution | undefined }, ...evs.map(e => ({ key: String(e.id), date: e.date, n: ddi(a.date, e.date) ?? 0, evo: e as Evolution | undefined }))];
  };

  // ---------------- IA de la internación ----------------
  const runAdmissionAi = async (p: Patient, a: Admission, dayKey: string, engine?: EngineId) => {
    setAiAdm({ patientId: p.id, admissionId: a.id, dayKey, state: { loading: true, analysis: null } });
    const dossier = anonymize(buildAdmissionDossier(p, a), p);
    const state = await runClinicalAi('admission', { gender: genderLabel(p.gender), age: patientAgeLabel(p) }, dossier, engine);
    setAiAdm(cur => (cur && cur.admissionId === a.id ? { ...cur, state } : cur));
  };
  const aiPatch = (patientId: string, admissionId: number | string, dayKey: string, fn: (a: Admission) => Admission) =>
    update(patientId, p => ({ ...p, admissions: (p.admissions || []).map(a => (a.id === admissionId ? { ...fn(a), editedAt: new Date().toISOString() } : a)) }));
  const aiAddMed = (patientId: string, admissionId: number | string, dayKey: string, m: AiMed) => {
    const med = { id: newId(), drug: m.drug, dose: [m.conc, m.dose].filter(Boolean).join(' '), route: m.route || '', freq: m.freq, note: [m.duration && `por ${m.duration}`, 'sugerida por IA: revisar'].filter(Boolean).join(' · ') };
    aiPatch(patientId, admissionId, dayKey, a => {
      const base = (o?: DayOrders): DayOrders => ({ ...(o || emptyOrders()), meds: [...((o || emptyOrders()).meds || []), med] });
      if (dayKey === 'entry') return { ...a, entryOrders: base(a.entryOrders) };
      return { ...a, evolutions: a.evolutions.map(e => (String(e.id) === dayKey ? { ...e, orders: base(e.orders) } : e)) };
    });
    notify('Medicamento agregado a las indicaciones del día. Revise dosis y vía.', 'info');
  };
  const aiAddDx = (patientId: string, admissionId: number | string, dayKey: string, code: string, name: string) => {
    const label = code ? `${name} (${code})` : name;
    aiPatch(patientId, admissionId, dayKey, a => {
      if (dayKey === 'entry') return { ...a, entry: a.entry ? { ...a.entry, diagnoses: [...(a.entry.diagnoses || []), label] } : a.entry, diagnoses: [...a.diagnoses, label] };
      return { ...a, evolutions: a.evolutions.map(e => (String(e.id) === dayKey ? { ...e, diagnoses: [...(e.diagnoses || []), label] } : e)) };
    });
    notify('Diagnóstico agregado al día seleccionado.', 'info');
  };
  const aiAddStudy = (patientId: string, admissionId: number | string, dayKey: string, type: string, content: string) => {
    const add = (plan: string) => (plan ? plan + '\n' : '') + `Solicitar ${type}: ${content}`;
    aiPatch(patientId, admissionId, dayKey, a => {
      if (dayKey === 'entry') return a.entry ? { ...a, entry: { ...a.entry, plan: add(a.entry.plan || '') } } : a;
      return { ...a, evolutions: a.evolutions.map(e => (String(e.id) === dayKey ? { ...e, plan: add(e.plan || '') } : e)) };
    });
    notify('Estudio agregado al plan del día seleccionado.', 'info');
  };

  const startNextDay = (p: Patient, a: Admission) => {
    const days = daysOf(a);
    const last = days[days.length - 1];
    let date = todayStr();
    if (dmyKey(date) <= dmyKey(last.date)) {
      const d = parseDmy(last.date);
      date = d ? todayStr(new Date(d.getTime() + 86400000)) : date;
    }
    startDay(p, a, date, true);
  };

  /** Primer día de la internación (desde el ingreso hasta hoy o el alta) que todavía no tiene evolución. */
  const firstMissingDay = (a: Admission): string => missingDays(a)[0] || (a.status === 'discharged' && a.discharge?.date) || todayStr();

  /** Cambios en los pendientes: se guardan solos y no cuentan como edición de la historia. */
  const changeTasks = (patientId: string, admissionId: number | string) => (fn: (a: Admission) => Admission) =>
    update(patientId, p => ({ ...p, admissions: (p.admissions || []).map(a => (a.id === admissionId ? fn(a) : a)) }));

  /** Nueva evolución en una fecha dada (por defecto el siguiente día; también días anteriores que faltaron). */
  const startDay = (p: Patient, a: Admission, date: string, fromLast = false) => {
    const days = daysOf(a);
    // indicaciones: las del último día anterior a esa fecha (o las del ingreso)
    const before = days.filter(d => d.key === 'entry' || dmyKey(d.date) <= dmyKey(date));
    const base = fromLast ? days[days.length - 1] : before[before.length - 1] || days[0];
    const prevOrders = ordersOf(a, base.key);
    const evo: Evolution = { ...newEvolutionFor(a, date), orders: cloneOrders(prevOrders) };
    // la evolución anterior para arrastrar datos es la última guardada antes de esa fecha (si es el día siguiente, la última aunque sea de hoy)
    const prevEvo = fromLast ? previousEvolution(a) : previousEvolution(a, date);
    if (prevEvo) Object.assign(evo, { vitals: { ...prevEvo.vitals }, systems: { ...prevEvo.systems }, diagnoses: [...prevEvo.diagnoses], corticoids: prevEvo.corticoids, antibiotics: prevEvo.antibiotics, immunization: prevEvo.immunization });
    setEditing({ kind: 'evolution', patientId: p.id, admissionId: a.id, value: evo, isNew: true });
  };

  const saveEvolution = (patientId: string, admissionId: number | string, e: Evolution, isNew: boolean) => {
    update(patientId, p => ({
      ...p,
      admissions: (p.admissions || []).map(a => {
        if (a.id !== admissionId) return a;
        const evs = isNew ? [e, ...a.evolutions] : a.evolutions.map(x => (x.id === e.id ? e : x));
        evs.sort((x, y) => (dmyKey(y.date) + (y.time || '')).localeCompare(dmyKey(x.date) + (x.time || '')));
        return { ...a, evolutions: evs, diagnoses: a.diagnoses.length ? a.diagnoses : e.diagnoses, editedAt: new Date().toISOString() };
      }),
    }));
    setEditing(null);
    setSelDay(String(e.id));
    notify('Evolución guardada.', 'success');
  };

  const saveDischarge = (patientId: string, admissionId: number | string, d: DischargeInfo) => {
    update(patientId, p => dischargePatient(p, admissionId, d));
    setEditing(null);
    notify('Alta registrada. Quedó guardada en la ficha del paciente.', 'success');
  };

  const savePreop = (patientId: string, e: PreopEvaluation, isNew: boolean, ants: StructuredAntecedent[], opened: StructuredAntecedent[]) => {
    // Lo escrito en la hoja queda en la ficha: antecedentes, cirugías, alergias, grupo sanguíneo y tratamientos.
    update(patientId, p => applyPreopToPatient(p, e, isNew, applyListEdit(p.structuredAntecedents || [], opened, ants)));
    setEditing(null);
    notify('Evaluación pre-quirúrgica guardada. Los datos pasaron a la ficha del paciente.', 'success');
  };

  /** Evaluación pre-quirúrgica desde la internación: toma los signos y el examen del día elegido. */
  const preopFromAdmission = (p: Patient, a: Admission, dayKey: string): PreopEvaluation => {
    const evo = dayKey === 'entry' ? undefined : a.evolutions.find(e => String(e.id) === dayKey) || [...a.evolutions].sort((x, y) => dmyKey(y.date).localeCompare(dmyKey(x.date)))[0];
    const en = a.entry;
    const ev = evo?.vitals;
    const env = en?.vitals;
    const vit = { pa: ev?.pa || env?.pa || '', pulse: ev?.pulse || env?.pulse || '', fr: ev?.fr || env?.fr || '', temp: ev?.temp || env?.temp || '', sat: ev?.so2 || env?.so2 || '', glu: ev?.hgt || env?.hgt || '', weight: env?.weight || '', height: en?.research?.height || '' };
    // De qué día es cada signo: el de la evolución elegida o, si ahí falta, el del ingreso.
    const day = evo ? vitalsByDay(a).find(d => d.key === String(evo.id)) : undefined;
    const evoVals = { pa: ev?.pa, pulse: ev?.pulse, fr: ev?.fr, temp: ev?.temp, sat: ev?.so2, glu: ev?.hgt } as Record<string, string | undefined>;
    const vitalsOrigin = Object.fromEntries(Object.entries(vit).filter(([, v]) => v.trim()).map(([k]) => [k, evo && evoVals[k]?.trim()
      ? { date: evo.date, from: 'evolucion' as const, ...(day?.copiedFrom ? { copiedFrom: day.copiedFrom } : {}) }
      : { date: a.date, from: 'ingreso' as const }]));
    const lastOrders = evo?.orders || a.entryOrders;
    const studies = [
      ...(en ? [{ type: 'Imágenes', content: en.imaging }, { type: 'Laboratorio', content: en.labs }] : []),
      ...a.evolutions.map(x => ({ type: 'Imágenes', content: x.imaging })),
    ].filter(x => x.content && x.content.trim());
    const src: PreopSource = {
      from: 'internacion', admissionId: a.id, vitals: vit, vitalsOrigin,
      systems: evo?.systems && Object.values(evo.systems).some(v => v && v.trim()) ? evo.systems : en?.systems,
      examText: en?.exam, studies,
      meds: (lastOrders?.meds || []).map(m => m.drug).filter(Boolean),
      diagnosis: (evo?.diagnoses?.length ? evo.diagnoses : a.diagnoses).join('; '),
    };
    return newPreopFor(p, src);
  };

  const reopen = (patientId: string, admissionId: number | string) => {
    update(patientId, p => ({
      ...p,
      admissions: (p.admissions || []).map(a => (a.id === admissionId ? { ...a, status: 'active' as const, editedAt: new Date().toISOString() } : a)),
    }));
    notify('Internación reabierta (los datos del alta se conservan).', 'info');
  };

  const askDelete = (label: string, run: () => void) => setConfirmDel({ label, run });

  // ---------------- vistas ----------------
  const badge = (txt: string, cls: string) => <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cls}`}>{txt}</span>;

  const personLine = (p: Patient) => (
    <span><b>{p.fullName}</b> <span className="text-slate-500">· C.I. {p.id}{patientAgeLabel(p) ? ` · ${patientAgeLabel(p)} años` : ''}</span></span>
  );

  const openPatient = openAdm ? byId(openAdm.patientId) : undefined;
  const openAdmission = openPatient?.admissions?.find(a => a.id === openAdm?.admissionId);

  const renderAdmissionDetail = (p: Patient, a: Admission) => {
    const days = daysOf(a);
    const sel = days.find(d => d.key === selDay) || days[days.length - 1];
    const idx = days.findIndex(d => d.key === sel.key);
    const selOrders = ordersOf(a, sel.key);
    const prevDay = idx > 0 ? days[idx - 1] : undefined;
    const prevOrders = prevDay ? ordersOf(a, prevDay.key) : undefined;
    const active = a.status === 'active';
    const missing = active ? missingDays(a) : [];
    const todayDay = active ? ddi(a.date, todayStr()) : null;
    // Honorarios de internación: días desde el ingreso hasta el alta (o hoy) × lo que paga el seguro por día.
    const insurer = findInsurer(profile, a.insurance);
    const billDays = Math.max(1, ddi(a.date, a.discharge?.date || todayStr()) ?? 1);
    const card = 'bg-white border border-slate-200 rounded-xl p-4 space-y-2';
    const btn = 'text-xs font-bold px-3 py-1.5 rounded-lg border flex items-center gap-1.5';
    return (
      <div className="space-y-4">
        <button onClick={() => setOpenAdm(null)} className="text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1"><ArrowLeft size={14} /> Volver a la lista</button>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-base">{personLine(p)}</div>
              <div className="text-xs text-slate-600 mt-1">
                {a.sanatorium || 'Sin sanatorio'}{a.room ? ` · Hab. ${a.room}` : ''}{a.insurance ? ` · ${a.insurance}` : ''}{a.registry ? ` · Reg. ${a.registry}` : ''} · Ingreso: {a.date} {a.time}{todayDay !== null ? ` · Hoy es el día ${todayDay}` : ''}
              </div>
              <div className="text-xs text-slate-700 mt-1"><b>Diagnósticos:</b> {a.diagnoses.join('; ') || '—'}</div>
              {insurer?.inpatientDay ? (
                <div className="text-xs text-teal-800 bg-teal-50 rounded-lg px-2 py-1 mt-1 inline-block">
                  <b>Honorarios {insurer.name}:</b> {billDays} {billDays === 1 ? 'día' : 'días'} × {formatGs(insurer.inpatientDay)} = <b>{formatGs(billDays * insurer.inpatientDay)}</b>{active ? ' (hasta hoy)' : ''}
                </div>
              ) : null}
              {p.allergies ? <div className="text-xs text-red-700 font-bold mt-1">Alergias: {p.allergies}</div> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {active ? badge('INTERNADO', 'bg-emerald-100 text-emerald-800') : badge(`ALTA ${a.discharge?.date || ''}`, 'bg-slate-200 text-slate-700')}
              <button onClick={() => setEditing({ kind: 'admission', patientId: p.id, value: a, isNew: false })} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Pencil size={13} /> {admissionDateLocked(a) ? 'Editar datos' : 'Editar datos y fecha de ingreso'}</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            {active ? (
              <>
                <button onClick={() => startNextDay(p, a)} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5"><Plus size={14} /> Seguir otro día de internación</button>
                <button onClick={() => startDay(p, a, firstMissingDay(a))} className={btn + ' bg-white border-indigo-300 text-indigo-700'} title="Cargar la evolución de un día que quedó sin cargar (elija la fecha)"><CalendarPlus size={14} /> Evolución de otra fecha</button>
                <button onClick={() => setEditing({ kind: 'discharge', patientId: p.id, admissionId: a.id, value: a.discharge || newDischargeFor(a) })} className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5"><LogOut size={14} /> Alta</button>
              </>
            ) : (
              <>
                <button onClick={() => setEditing({ kind: 'discharge', patientId: p.id, admissionId: a.id, value: a.discharge || newDischargeFor(a) })} className={btn + ' bg-white border-slate-300 text-slate-700'}><Pencil size={14} /> Editar alta / epicrisis</button>
                <button onClick={() => reopen(p.id, a.id)} className={btn + ' bg-white border-slate-300 text-slate-700'}><RotateCcw size={14} /> Reabrir internación</button>
              </>
            )}
            <button onClick={() => setSheetRead({ pid: p.id, admissionId: a.id })} className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5" title="Saque foto a las hojas en papel (o pegue el texto) y la IA rellena el ingreso, los días, las indicaciones, el laboratorio y el alta" data-testid="fotos-internacion"><Camera size={14} /> Foto de fichas → rellenar</button>
            <button type="button" onClick={() => setMoreActions(!moreActions)} aria-expanded={moreActions} className={btn + ' md:hidden bg-white border-slate-300 text-slate-700'}>{moreActions ? 'Menos' : 'Documentos y más'}</button>
            <div className={moreActions ? 'contents' : 'hidden md:contents'}>
            <button onClick={() => runAdmissionAi(p, a, sel.key)} className="bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5" title="Analiza toda la internación: ingreso, evoluciones, laboratorios, signos vitales, indicaciones y antecedentes"><Brain size={14} /> IA: evaluar la internación</button>
            <button onClick={() => setPrintReq({ patientId: p.id, admissionId: a.id, tab: 'constancia' })} className={btn + ' bg-white border-slate-300 text-slate-700'}><FileText size={14} /> Constancia de internación</button>
            <button onClick={() => setDocsFor({ patientId: p.id, dx: a.diagnoses?.length ? a.diagnoses : a.reason ? [a.reason] : [], tpl: 'consentimiento-internacion', motive: a.reason, admissionId: a.id })} className={btn + ' bg-white border-slate-300 text-slate-700'} title="Consentimientos (internación, cirugía, procedimientos), protocolo quirúrgico, certificados"><FileText size={14} /> Consentimientos y documentos</button>
            <button onClick={() => setReferFor({ pid: p.id, admissionId: a.id })} className={btn + ' bg-white border-slate-300 text-slate-700'} title="Pedido de interconsulta o derivación a otra especialidad"><Send size={14} /> Interconsulta</button>
            <button onClick={() => setEditing({ kind: 'preop', patientId: p.id, value: preopFromAdmission(p, a, sel.key), isNew: true })} className={btn + ' bg-white border-indigo-300 text-indigo-700'} title="Se completa sola con los antecedentes, signos vitales, examen físico y laboratorio del paciente" data-testid="preop-internacion"><ClipboardCheck size={14} /> Evaluación pre-quirúrgica</button>
            {a.discharge ? <button onClick={() => setPrintReq({ patientId: p.id, admissionId: a.id, tab: 'epicrisis' })} className={btn + ' bg-white border-slate-300 text-slate-700'}><Printer size={14} /> Epicrisis / órdenes de alta</button> : null}
            <button
              onClick={() => askDelete(`la internación de ${p.fullName} del ${a.date} (con todos sus días)`, () => {
                update(p.id, x => ({ ...x, admissions: (x.admissions || []).filter(y => y.id !== a.id) }));
                setOpenAdm(null);
              })}
              className="ml-auto text-xs font-bold text-red-600 hover:text-red-800 flex items-center gap-1"
            ><Trash2 size={13} /> Eliminar internación</button>
            </div>
          </div>
        </div>

        <PendingProblems patient={p} only={String(a.id)} onChange={list => update(p.id, x => ({ ...x, structuredAntecedents: list }))} />

        {missing.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-900 flex flex-wrap items-center gap-2" data-testid="dias-sin-evolucion">
            <AlertTriangle size={14} /> <b>Sin evolución:</b>
            {missing.slice(0, 6).map(d => <button key={d} type="button" onClick={() => startDay(p, a, d)} title="Escribir la evolución de este día" className="min-h-10 px-3 rounded-lg bg-white border border-amber-300 font-bold">{d === todayStr() ? 'Hoy' : d.slice(0, 5)}</button>)}
            {missing.length > 6 ? <span>{`y ${missing.length - 6} días más`}</span> : null}
          </div>
        )}

        {/* Selector de días */}
        <div className="bg-slate-900 rounded-xl p-2 flex items-center gap-2 overflow-x-auto">
          <button disabled={idx <= 0} onClick={() => setSelDay(days[idx - 1].key)} className="px-2 py-1.5 rounded-lg text-white disabled:opacity-30" title="Día anterior">◀</button>
          {days.map(d => (
            <button key={d.key} onClick={() => setSelDay(d.key)} className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold ${d.key === sel.key ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-300 hover:text-white'}`}>
              Día {d.n ?? '?'} · {d.date.slice(0, 5)}
            </button>
          ))}
          <button disabled={idx >= days.length - 1} onClick={() => setSelDay(days[idx + 1].key)} className="px-2 py-1.5 rounded-lg text-white disabled:opacity-30" title="Día siguiente">▶</button>
        </div>

        <h3 className="text-sm font-bold text-slate-800">Día {sel.n ?? '?'} — {sel.date}{sel.key === 'entry' ? ' (ingreso)' : ''}</h3>

        <div className="grid lg:grid-cols-2 gap-4 items-start" data-testid="tablero-internado">
        <div className="space-y-4 min-w-0">
        {sel.key === 'entry' ? (
          <div className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm text-slate-800">Historia clínica de ingreso</div>
              <div className="flex gap-2">
                <button onClick={() => setEditing({ kind: 'entry', patientId: p.id, admissionId: a.id, value: entryFor(p, a) })} className={btn + ' border-indigo-300 text-indigo-700'}><Pencil size={13} /> {a.entry ? 'Editar' : 'Completar'}</button>
                {a.entry ? <button onClick={() => setPrintReq({ patientId: p.id, admissionId: a.id, dayKey: 'entry', tab: 'ingreso' })} className={btn + ' border-slate-300 text-slate-700'}><Printer size={13} /> Imprimir</button> : null}
              </div>
            </div>
            {a.entry ? (
              <div className="text-xs text-slate-600 space-y-0.5">
                <div><b>Motivo:</b> {a.entry.motive || '—'}</div>
                <div className="line-clamp-3 whitespace-pre-line"><b>Enfermedad actual:</b> {a.entry.hpi || '—'}</div>
                <div><b>Diagnósticos:</b> {a.entry.diagnoses.join('; ') || '—'}</div>
              </div>
            ) : <p className="text-xs text-amber-700">Todavía sin historia de ingreso. Pulse “Completar”.</p>}
            {a.entry?.plan?.trim() ? <div className="text-sm text-slate-700 whitespace-pre-line"><b>Plan:</b> <span data-notr>{a.entry.plan}</span></div> : null}
            <VitalsTrend admission={a} dayKey={sel.key} />
          </div>
        ) : sel.evo ? (
          <div className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm text-slate-800">Evolución del día</div>
              <div className="flex gap-2">
                <button onClick={() => setEditing({ kind: 'evolution', patientId: p.id, admissionId: a.id, value: sel.evo!, isNew: false })} className={btn + ' border-indigo-300 text-indigo-700'}><Pencil size={13} /> Editar</button>
                <button onClick={() => setPrintReq({ patientId: p.id, admissionId: a.id, dayKey: sel.key, evolutionId: sel.evo!.id, tab: 'evolucion' })} className={btn + ' border-slate-300 text-slate-700'}><Printer size={13} /> Imprimir</button>
                <button onClick={() => askDelete(`el día ${sel.n} (${sel.date}) con su evolución e indicaciones`, () => { update(p.id, x => ({ ...x, admissions: (x.admissions || []).map(y => (y.id === a.id ? { ...y, evolutions: y.evolutions.filter(z => z.id !== sel.evo!.id) } : y)) })); setSelDay(null); })} className="text-red-600 px-1"><Trash2 size={14} /></button>
              </div>
            </div>
            <div className="text-sm text-slate-700 space-y-1">
              <div><b>Diagnósticos de sala:</b> {sel.evo.diagnoses.join('; ') || '—'}</div>
              <div className="whitespace-pre-line">{sel.evo.evolution ? <span data-notr>{sel.evo.evolution}</span> : <i className="text-amber-700">Falta escribir la evolución.</i>}</div>
              {sel.evo.labs?.trim() ? <div className="whitespace-pre-line"><b>Laboratorio:</b> <span data-notr>{sel.evo.labs}</span></div> : null}
              {sel.evo.imaging?.trim() ? <div className="whitespace-pre-line"><b>Imágenes:</b> <span data-notr>{sel.evo.imaging}</span></div> : null}
              {sel.evo.plan?.trim() ? <div className="whitespace-pre-line"><b>Plan:</b> <span data-notr>{sel.evo.plan}</span></div> : null}
            </div>
            <VitalsTrend admission={a} dayKey={sel.key} />
          </div>
        ) : null}
        </div>

        <div className="space-y-4 min-w-0">
        <div className={card}><InpatientTasks admission={a} onChange={changeTasks(p.id, a.id)} /></div>
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm text-slate-800">Indicaciones del día <span className="text-xs font-normal text-slate-500">({ordersCount(selOrders)} ítems)</span></div>
            <div className="flex gap-2">
              <button onClick={() => setEditing({ kind: 'orders', patientId: p.id, admissionId: a.id, dayKey: sel.key, value: selOrders ? cloneOrders(selOrders) : prevOrders ? cloneOrders(prevOrders) : emptyOrders() })} className={btn + ' border-indigo-300 text-indigo-700'}><Pencil size={13} /> {selOrders ? 'Editar' : 'Cargar'}</button>
              {selOrders ? <button onClick={() => setPrintReq({ patientId: p.id, admissionId: a.id, dayKey: sel.key, tab: 'indicaciones' })} className={btn + ' border-slate-300 text-slate-700'}><Printer size={13} /> Imprimir</button> : null}
            </div>
          </div>
          {selOrders ? (
            <div className="text-xs text-slate-600 space-y-0.5">
              {(n => n > 0 ? <button type="button" data-testid="avisos-dia" onClick={() => setEditing({ kind: 'orders', patientId: p.id, admissionId: a.id, dayKey: sel.key, value: cloneOrders(selOrders) })} className="min-h-10 font-bold text-red-700 underline flex items-center gap-1"><AlertTriangle size={14} /> {n === 1 ? '1 aviso' : `${n} avisos`}</button> : null)(rxAlerts(p, selOrders.meds.map(m => m.drug)).count)}
              <div><b>Medicación:</b> {selOrders.meds.filter(m => m.drug).map(m => `${m.drug}${m.dose ? ' ' + m.dose : ''}${m.route ? ' ' + m.route : ''}${m.freq ? ' ' + m.freq : ''}`).join(' · ') || '—'}</div>
              <div><b>Hidratación:</b> {selOrders.hydration.filter(h => h.solution).map(h => `${h.solution}${h.volume ? ' ' + h.volume : ''}${h.rate ? ' ' + h.rate : ''}`).join(' · ') || '—'}</div>
              <div><b>Medidas generales:</b> {selOrders.general.join(' · ') || '—'}</div>
            </div>
          ) : <p className="text-xs text-amber-700">Sin indicaciones cargadas{prevOrders ? ': al pulsar “Cargar” se copian las del día anterior.' : '.'}</p>}
        </div>
        </div>
        </div>

        {a.discharge && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
            <div className="font-bold text-slate-800">Alta: {a.discharge.date} {a.discharge.time} · {a.discharge.condition}</div>
            <div><b>Diagnósticos de egreso:</b> {a.discharge.diagnoses.join('; ') || '—'}</div>
            <div><b>Medicación:</b> {a.discharge.medications.filter(m => m.drug).map(m => m.drug).join(', ') || '—'}</div>
            <div><b>Estudios posteriores:</b> {a.discharge.studyRequests.filter(s => s.content).map(s => s.content).join(' | ') || 'No solicitados'}</div>
          </div>
        )}

        {(p.preopEvaluations || []).length > 0 && listPreops(p)}

        <BaselineEditor value={p.baseline} antecedents={p.structuredAntecedents || []} age={patientAgeYears(p)} origin={p.origin}
          onChange={(b, ants) => update(p.id, x => ({ ...x, baseline: b, ...(ants ? { structuredAntecedents: ants } : {}) }))} />

        <div className="flex justify-end -mb-2">
          <button type="button" onClick={() => setLabRead({ pid: p.id, date: sel.date, admissionId: a.id })} className="text-xs font-bold text-white bg-night-900 hover:bg-night-800 rounded-full px-3 py-1.5">Foto o PDF del laboratorio → valores</button>
        </div>
        <AttachmentsPanel patient={p} admissionId={a.id} date={sel.date} notify={notify} title="Fotos y estudios de la internación"
          onChange={list => update(p.id, x => ({ ...x, attachments: list }))}
          onReadLab={att => setLabRead({ pid: p.id, date: sel.date, admissionId: a.id, attachments: [att] })} />
      </div>
    );
  };

  const listAdmissions = () => {
    const rows = allAdmissions.filter(r => match(r.p));
    const act = rows.filter(r => r.a.status === 'active');
    const done = rows.filter(r => r.a.status !== 'active').slice(0, 30);
    const Row = ({ r }: { r: { p: Patient; a: Admission } }) => (
      <button onClick={() => setOpenAdm({ patientId: r.p.id, admissionId: r.a.id })} className="w-full text-left bg-white border border-slate-200 hover:border-indigo-400 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs space-y-0.5">
          <div className="text-sm">{personLine(r.p)}</div>
          <div className="text-slate-600">{r.a.sanatorium || 'Sin sanatorio'}{r.a.room ? ` · Hab. ${r.a.room}` : ''} · Ingreso {r.a.date}{r.a.status === 'active' ? ` · Día ${ddi(r.a.date, todayStr()) ?? '—'}` : ''}</div>
          <div className="text-slate-500">{r.a.diagnoses.join('; ') || 'Sin diagnóstico'}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {r.a.status === 'active' && missingDays(r.a).includes(todayStr()) ? badge('Falta la evolución de hoy', 'bg-amber-100 text-amber-900') : null}
          {r.a.status === 'active' ? (n => (n ? badge(n === 1 ? '1 pendiente' : `${n} pendientes`, 'bg-sky-100 text-sky-900') : null))(inpatientTasks(r.a).open.length) : null}
          {badge(`${r.a.evolutions.length} evol.`, 'bg-slate-100 text-slate-600')}
          {r.a.status === 'active' ? badge('INTERNADO', 'bg-emerald-100 text-emerald-800') : badge(`Alta ${r.a.discharge?.date || ''}`, 'bg-slate-200 text-slate-700')}
        </div>
      </button>
    );
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-slate-800">Internados actualmente ({act.length})</h3>
          {act.length === 0 && <p className="text-xs text-slate-500 bg-white border border-dashed border-slate-300 rounded-xl p-4">No hay pacientes internados. Pulse “Nueva internación”.</p>}
          {act.map(r => <Row key={`${r.p.id}-${r.a.id}`} r={r} />)}
        </div>
        {done.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-800">Altas recientes</h3>
            {done.map(r => <Row key={`${r.p.id}-${r.a.id}`} r={r} />)}
          </div>
        )}
      </div>
    );
  };

  const listPreops = (only?: Patient) => {
    const rows = only ? (only.preopEvaluations || []).map(e => ({ p: only, e })) : allPreops.filter(r => match(r.p));
    return (
      <div className="space-y-2">
        {only ? <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5"><ClipboardCheck size={15} /> Evaluaciones pre-quirúrgicas</h3> : null}
        {rows.length === 0 && <p className="text-xs text-slate-500 bg-white border border-dashed border-slate-300 rounded-xl p-4">No hay evaluaciones pre-quirúrgicas guardadas.</p>}
        {rows.map(({ p, e }) => (
          <div key={`${p.id}-${e.id}`} className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs space-y-0.5">
              <div className="text-sm">{personLine(p)}</div>
              <div className="text-slate-600">{e.date} · {e.procedure || 'Procedimiento sin especificar'}</div>
              <div className="text-slate-500">{e.diagnosis || 'Sin diagnóstico'}{e.asa ? ` · ASA ${e.asa}` : ''}{e.surgicalRisk ? ` · Riesgo ${e.surgicalRisk}` : ''}</div>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => setPrintReq({ patientId: p.id, preopId: e.id, tab: 'preop' })} className="text-xs font-bold text-slate-700 flex items-center gap-1"><Printer size={13} /> Imprimir</button>
              <button onClick={() => setDocsFor({ patientId: p.id, dx: e.diagnosis ? [e.diagnosis] : [], tpl: SURGERY_CONSENT[profile.docSpecialty || ''] || 'consentimiento-procedimiento', preopId: e.id })} className="text-xs font-bold text-slate-700 flex items-center gap-1" title="Consentimiento de la cirugía, protocolo quirúrgico y otros documentos"><FileText size={13} /> Consentimiento</button>
              <button onClick={() => setEditing({ kind: 'preop', patientId: p.id, value: e, isNew: false })} className="text-xs font-bold text-indigo-700 flex items-center gap-1"><Pencil size={13} /> Editar</button>
              <button onClick={() => askDelete(`la evaluación pre-quirúrgica de ${p.fullName} (${e.date})`, () => update(p.id, x => ({ ...x, preopEvaluations: (x.preopEvaluations || []).filter(y => y.id !== e.id) })))} className="text-xs font-bold text-red-600"><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  // ---------------- impresión ----------------
  const renderPrint = () => {
    if (!printReq) return null;
    const p = byId(printReq.patientId);
    if (!p) return null;
    const close = () => setPrintReq(null);
    const a = printReq.admissionId != null ? p.admissions?.find(x => x.id === printReq.admissionId) : undefined;
    const fname = safeFileName(p.fullName);

    if (a) {
      const d = a.discharge;
      const tabs: Array<{ id: string; label: string }> = [];
      const dk = printReq.dayKey || (printReq.evolutionId != null ? String(printReq.evolutionId) : 'entry');
      const dayEvo = dk === 'entry' ? undefined : a.evolutions.find(x => String(x.id) === dk);
      const dayOrders = ordersOf(a, dk);
      const dayDate = dk === 'entry' ? a.date : dayEvo?.date || a.date;
      const dayN = ddi(a.date, dayDate) ?? '';
      if (a.entry && dk === 'entry') tabs.push({ id: 'ingreso', label: 'Historia de ingreso' });
      if (dayEvo) tabs.push({ id: 'evolucion', label: `Evolución día ${dayN}` });
      if (dayOrders) tabs.push({ id: 'indicaciones', label: `Indicaciones día ${dayN}` });
      tabs.push({ id: 'constancia', label: 'Constancia de internación' });
      if (d) {
        tabs.push({ id: 'epicrisis', label: 'Epicrisis' });
        if (d.medications.some(m => m.drug.trim())) tabs.push({ id: 'receta', label: 'Receta de alta' });
        if (d.studyRequests.some(s => s.content.trim())) tabs.push({ id: 'estudios', label: 'Órdenes de estudios' });
      }
      const active = tabs.some(t => t.id === printReq.tab) ? printReq.tab : tabs[0].id;
      const dxObjs = (d?.diagnoses || []).map(n => ({ code: '', name: n }));
      let doc: React.ReactNode = null;
      if (active === 'ingreso' && a.entry) doc = <EntryDocument patient={p} admission={a} entry={a.entry} profile={profile} />;
      else if (active === 'evolucion' && dayEvo) doc = <EvolutionDocument patient={p} admission={a} evolution={dayEvo} profile={profile} />;
      else if (active === 'indicaciones' && dayOrders) doc = <OrdersDocument patient={p} admission={a} orders={dayOrders} date={dayDate} profile={profile} />;
      else if (active === 'constancia') doc = <ConstanciaDocument patient={p} admission={a} profile={profile} />;
      else if (active === 'epicrisis') doc = <EpicrisisDocument patient={p} admission={a} profile={profile} />;
      else if (active === 'receta' && d) doc = <ClinicalDocument patient={p} mode="prescription" profile={profile} data={{ date: d.date, diagnoses: dxObjs, medications: d.medications, studyRequests: [] }} />;
      else if (active === 'estudios' && d) doc = <ClinicalDocument patient={p} mode="studies" profile={profile} data={{ date: d.date, diagnoses: dxObjs, medications: [], studyRequests: d.studyRequests }} />;
      const names: Record<string, string> = { ingreso: 'Historia_ingreso', indicaciones: 'Indicaciones', evolucion: 'Evolucion', constancia: 'Constancia_internacion', epicrisis: 'Epicrisis', receta: 'Receta_alta', estudios: 'Ordenes_estudios' };
      return (
        <DocumentModal
          title="Documentos de internación" subtitle={p.fullName} onClose={close}
          tabs={tabs} activeTab={active} onTab={id => setPrintReq({ ...printReq, tab: id })}
          document={doc} fileTitle={`${names[active] || 'Documento'}_${fname}`}
          sendTo={{ name: p.fullName, phone: p.phone, what: ({ ingreso: 'su historia de ingreso', indicaciones: 'sus indicaciones', evolucion: 'su evolución', constancia: 'su constancia de internación', epicrisis: 'su epicrisis', receta: 'su receta de alta', estudios: 'su orden de estudios' } as Record<string, string>)[active] }}
          place={admissionRef(a)} onRememberPlace={id => rememberAdmissionPlace(p.id, a.id, id)}
        />
      );
    }
    if (printReq.preopId != null) {
      const e = p.preopEvaluations?.find(x => x.id === printReq.preopId);
      if (!e) return null;
      return <DocumentModal title="Evaluación pre-quirúrgica" subtitle={p.fullName} onClose={close} document={<PreopDocument patient={p} data={e} profile={profile} />} place={preopRef(p, e)} onRememberPlace={id => update(p.id, x => withPreopPlace(x, e.id, id))} fileTitle={`Evaluacion_prequirurgica_${fname}`} sendTo={{ name: p.fullName, phone: p.phone, what: 'su evaluación pre-quirúrgica' }} />;
    }
    return null;
  };

  // ---------------- editores ----------------
  const attachFor = (patientId: string) => ({ notify, onChange: (list: Attachment[]) => update(patientId, x => ({ ...x, attachments: list })) });
  const renderEditor = () => {
    if (!editing) return null;
    const p = byId(editing.patientId);
    if (!p) return null;
    const close = () => setEditing(null);
    if (editing.kind === 'admission')
      return <AdmissionEditor patient={p} initial={editing.value} isNew={editing.isNew} onClose={close} onSave={a => saveAdmission(p.id, a, editing.isNew)}
        onPhotos={editing.isNew ? () => { setSheetRead({ pid: p.id, draft: { ...editing.value, sanatorium: '', placeId: undefined, ...institutionPlace(profile, todayWorkplace()) } }); setEditing(null); } : undefined} />;
    if (editing.kind === 'evolution') {
      const adm = p.admissions?.find(a => a.id === editing.admissionId);
      if (!adm) return null;
      return (
        <EvolutionEditor
          patient={p} admission={adm} initial={editing.value} isNew={editing.isNew} onClose={close} attach={attachFor(p.id)} onTasks={changeTasks(p.id, adm.id)}
          onSave={e => saveEvolution(p.id, adm.id, e, editing.isNew)}
          onPrint={e => { saveEvolution(p.id, adm.id, e, editing.isNew); setPrintReq({ patientId: p.id, admissionId: adm.id, dayKey: String(e.id), evolutionId: e.id, tab: 'evolucion' }); }}
        />
      );
    }
    if (editing.kind === 'entry') {
      const adm = p.admissions?.find(a => a.id === editing.admissionId);
      if (!adm) return null;
      return (
        <EntryModal
          patient={p} admission={adm} initial={editing.value} onClose={close} attach={attachFor(p.id)}
          onSave={(en, w) => saveEntry(p.id, adm.id, en, w, editing.value)}
          onPrint={(en, w) => { saveEntry(p.id, adm.id, en, w, editing.value); setPrintReq({ patientId: p.id, admissionId: adm.id, dayKey: 'entry', tab: 'ingreso' }); }}
        />
      );
    }
    if (editing.kind === 'orders') {
      const adm = p.admissions?.find(a => a.id === editing.admissionId);
      if (!adm) return null;
      const dd = daysOf(adm);
      const i = dd.findIndex(d => d.key === editing.dayKey);
      const prev = i > 0 ? dd[i - 1] : undefined;
      return (
        <OrdersModal
          patient={p} title="Indicaciones médicas" dayLabel={`Día ${dd[i]?.n ?? ''} · ${dd[i]?.date || ''}`} initial={editing.value}
          previous={prev ? ordersOf(adm, prev.key) : undefined} previousLabel={prev ? `día ${prev.n}` : undefined}
          onClose={close}
          onSave={o => saveOrders(p.id, adm.id, editing.dayKey, o)}
          onPrint={o => { saveOrders(p.id, adm.id, editing.dayKey, o); setPrintReq({ patientId: p.id, admissionId: adm.id, dayKey: editing.dayKey, tab: 'indicaciones' }); }}
        />
      );
    }
    if (editing.kind === 'discharge') {
      const adm = p.admissions?.find(a => a.id === editing.admissionId);
      if (!adm) return null;
      return (
        <DischargeEditor
          patient={p} admission={adm} initial={editing.value} onClose={close}
          onSave={d => saveDischarge(p.id, adm.id, d)}
          onPrint={d => { saveDischarge(p.id, adm.id, d); setPrintReq({ patientId: p.id, admissionId: adm.id, tab: 'epicrisis' }); }}
        />
      );
    }
    if (editing.kind === 'preop')
      return (
        <PreopEditor
          patient={p} initial={editing.value} isNew={editing.isNew} onClose={close}
          onSave={(e, ants, opened) => savePreop(p.id, e, editing.isNew, ants, opened)}
          onPrint={(e, ants, opened) => { savePreop(p.id, e, editing.isNew, ants, opened); setPrintReq({ patientId: p.id, preopId: e.id, tab: 'preop' }); }}
        />
      );
    return null;
  };

  const tabBtn = (id: Tab, label: string, icon: React.ReactNode, n: number) => (
    <button
      onClick={() => { setTab(id); setOpenAdm(null); }}
      className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 ${tab === id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'}`}
    >{icon} {label} <span className={`text-[10px] px-1.5 rounded-full ${tab === id ? 'bg-indigo-500' : 'bg-slate-100'}`}>{n}</span></button>
  );

  const newLabel = tab === 'internados' ? 'Nueva internación' : tab === 'preop' ? 'Nueva evaluación pre-quirúrgica' : 'Nueva evaluación pre-quirúrgica';

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-4">
      {labRead && labPatient && (
        <LabReadModal patient={labPatient} notify={notify} attachments={labRead.attachments} attachDate={labRead.date} admissionId={labRead.admissionId}
          onClose={() => setLabRead(null)}
          onSave={r => update(labPatient.id, x => ({ ...x, labResults: [...(x.labResults || []), r.result], attachments: [...dropAttachments(x.attachments, r.removedIds), ...r.attachments] }))} />
      )}
      {(() => {
        const sp = sheetRead ? byId(sheetRead.pid) : undefined;
        const sa = sheetRead?.draft || sp?.admissions?.find(x => x.id === sheetRead?.admissionId);
        return sheetRead && sp && sa ? (
          <InpatientReadModal patient={sp} admission={sa} isNew={!!sheetRead.draft} notify={notify} onClose={() => setSheetRead(null)}
            onSave={fn => { update(sp.id, fn); setOpenAdm({ patientId: sp.id, admissionId: sa.id }); setSelDay(null); setSheetRead(null); }} />
        ) : null;
      })()}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Internación</h1>
          <p className="text-xs text-slate-500">Todo queda en la ficha del paciente y se ve en las consultas posteriores.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => openCalculator('infusiones')} className="bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 text-xs font-bold px-3 py-2.5 rounded-xl flex items-center gap-1.5" title="Inotrópicos, vasoactivos e insulina"><Syringe size={15} /> Goteos</button>
          <button onClick={() => openCalculator('sodio-adrogue')} className="bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 text-xs font-bold px-3 py-2.5 rounded-xl flex items-center gap-1.5" title="Corrección de sodio, potasio, bicarbonato e hidratación"><Droplets size={15} /> Electrolitos</button>
        {!(tab === 'internados' && openAdmission) && (
          <button onClick={() => startPick(tab)} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5"><Plus size={15} /> {newLabel}</button>
        )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabBtn('internados', 'Internados', <BedDouble size={14} />, allAdmissions.filter(r => r.a.status === 'active').length)}
      </div>
      <p className="text-[11px] text-slate-500">La evaluación pre-quirúrgica se hace dentro de cada internación o de la consulta (botón «Evaluación pre-quirúrgica»), y se completa sola con lo que ya está en la ficha.</p>

      {!(tab === 'internados' && openAdmission) && (
        <div className="space-y-2">
          <div className="relative max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={inputCls + ' pl-9'} placeholder="Buscar paciente por C.I. o nombre" value={q} onChange={e => setQ(e.target.value)} />
          </div>
          {q.trim().length >= 2 && (
            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 space-y-1.5 max-w-3xl">
              <div className="text-[11px] font-bold text-indigo-900">Pacientes registrados que coinciden (toque para {tab === 'internados' ? 'internar' : 'hacer evaluación pre-quirúrgica'}):</div>
              {patients.filter(match).slice(0, 6).map(p => (
                <button key={p.id} onClick={() => { setQ(''); onPicked(tab, p, false); }} className="w-full text-left bg-white border border-indigo-200 hover:border-indigo-500 rounded-lg px-3 py-2 text-sm">
                  {personLine(p)} <span className="text-xs font-bold text-indigo-700 float-right">{newLabel} →</span>
                </button>
              ))}
              {patients.filter(match).length === 0 && <p className="text-xs text-slate-600">No hay pacientes registrados con ese dato. Use “{newLabel}” para registrarlo.</p>}
            </div>
          )}
          <p className="text-[11px] text-slate-500">Lo que escribe aquí también filtra la lista de abajo.</p>
        </div>
      )}

      {tab === 'internados' && (openAdmission && openPatient ? renderAdmissionDetail(openPatient, openAdmission) : listAdmissions())}
      {tab === 'preop' && listPreops()}

      {picking && (
        <ModalShell title={newLabel} onClose={() => setPicking(null)}>
          <PatientPicker patients={patients} onPick={p => onPicked(picking, p, false)} onCreate={p => onPicked(picking, p, true)} />
          <p className="text-[11px] text-slate-500 mt-3">Los diagnósticos, alergias y antecedentes ya cargados del paciente se completan solos.</p>
        </ModalShell>
      )}

      {aiAdm && (() => {
        const ap = byId(aiAdm.patientId);
        const aa = ap?.admissions?.find(x => x.id === aiAdm.admissionId);
        if (!ap || !aa) return null;
        const dayN = aiAdm.dayKey === 'entry' ? 0 : ddi(aa.date, aa.evolutions.find(e => String(e.id) === aiAdm.dayKey)?.date) ?? '?';
        return (
          <ModalShell wide title="IA: evaluación de la internación" onClose={() => setAiAdm(null)}>
            <p className="text-xs text-slate-600 bg-white border rounded-lg p-2">Se analiza <b>toda</b> la internación (ingreso, cada evolución, signos vitales, laboratorios, imágenes, diagnósticos, indicaciones y antecedentes). Los botones <b>Agregar</b> cargan en el <b>día {dayN}</b> seleccionado: medicación → indicaciones, diagnósticos → diagnósticos del día, estudios → plan.</p>
            <AiPanel state={aiAdm.state} onRun={engine => runAdmissionAi(ap, aa, aiAdm.dayKey, engine)}
              externalCase={() => {
                const age = patientAgeLabel(ap);
                const head = `Paciente ${genderLabel(ap.gender).toLowerCase()}${age ? `, ${age} años` : ''}, internado (Paraguay).\n`;
                return (head + anonymize(buildAdmissionDossier(ap, aa), ap)).slice(0, 9000) + EXTERNAL_ASK.replace('1) Impresión: 1 línea.', '1) Evolución (mejora, igual o empeora) e impresión: 1 línea.');
              }} runLabel="Volver a analizar" notify={notify}
              addMedLabel="+ Indicaciones" addStudyLabel="+ Plan"
              onAddDx={(c, n) => aiAddDx(ap.id, aa.id, aiAdm.dayKey, c, n)}
              onAddStudy={(t, c) => aiAddStudy(ap.id, aa.id, aiAdm.dayKey, t, c)}
              onAddMed={m => aiAddMed(ap.id, aa.id, aiAdm.dayKey, m)} />
          </ModalShell>
        );
      })()}

      {renderEditor()}
      {renderPrint()}

      {docsFor && (() => {
        const p = patients.find(x => x.id === docsFor.patientId);
        if (!p) return null;
        const a = (p.admissions || []).find(x => x.id === docsFor.admissionId);
        const e = (p.preopEvaluations || []).find(x => x.id === docsFor.preopId);
        return <PrintMenuModal isOpen onClose={() => setDocsFor(null)} patient={p} consultation={docsFor.dx.length || docsFor.motive ? { diagnoses: docsFor.dx.map(name => ({ code: '', name })), motive: docsFor.motive || '' } : null} initialTab="otros" initialTemplate={docsFor.tpl} place={a ? admissionRef(a) : e ? preopRef(p, e) : todayRef()}
          onRememberPlace={a ? id => rememberAdmissionPlace(p.id, a.id, id) : e ? id => update(p.id, x => withPreopPlace(x, e.id, id)) : undefined} />;
      })()}
      {referFor && (() => {
        const p = patients.find(x => x.id === referFor.pid);
        const a = p?.admissions?.find(x => x.id === referFor.admissionId);
        return p && a ? <ReferralModal patient={p} context={contextFromAdmission(p, a)} place={admissionRef(a)} onRememberPlace={id => rememberAdmissionPlace(p.id, a.id, id)} notify={notify} onClose={() => setReferFor(null)} /> : null;
      })()}
      {confirmDel && (
        <ModalShell
          title="Confirmar eliminación" onClose={() => setConfirmDel(null)}
          footer={
            <>
              <button onClick={() => setConfirmDel(null)} className="px-4 py-2 text-xs font-bold text-slate-600">Cancelar</button>
              <button onClick={() => { confirmDel.run(); setConfirmDel(null); notify('Eliminado.', 'info'); }} className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-2 rounded-lg">Sí, eliminar</button>
            </>
          }
        >
          <p className="text-sm text-slate-700">¿Eliminar {confirmDel.label}? Esta acción no se puede deshacer (salvo restaurando un respaldo).</p>
        </ModalShell>
      )}
    </div>
  );
};

